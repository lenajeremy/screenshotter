/**
 * The board tools a connected app gets: the app's own (board/mcp.ts, copied from it), with what only
 * makes sense on a person's computer left out or done another way. Each call first finds the boards
 * it names, checks this person may use them that way, and takes a seat on each; the tool then runs
 * as it does in the app, and its answer waits until what it changed is kept.
 */
import { randomUUID } from "node:crypto";
import { rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { CallToolResult, McpServer } from "@modelcontextprotocol/server";
import type pg from "pg";
import { z } from "zod";
import { HttpError } from "../boards.js";
import { AccessError, accessForBoard, type BoardAccess } from "../entitlements.js";
import type { Seat } from "../live.js";
import { measure } from "../telemetry.js";
import { allowanceOf, NotAllowed, returnCall, spendCall } from "./allowance.js";
import { BOARD_INSTRUCTIONS, registerBoardTools } from "./board/mcp.js";
import { drawLayers } from "./board/render.js";
import { getBoard, validBoardId } from "./board/store.js";
import { writeSyncedComments } from "./board/comments.js";
import { api, ctx } from "./context.js";
import { previewBase64 } from "./util/image.js";
import { fileNameOf } from "./util/files.js";

export interface ToolServices {
  pool: pg.Pool;
  /** Tool calls a month each person has. */
  callsPerMonth: number;
  seat(boardId: string): Promise<Seat>;
  /** A link to a picture anyone who has it can open for a week. */
  share(bytes: Buffer, mime: string, name: string): Promise<string>;
}

/** What each tool does to boards, for the app to know when to ask the person first. */
interface Offer {
  reads?: boolean;
  /** It can take away or replace what's there (a version of the board is kept, and people can undo it). */
  replaces?: boolean;
  needs?: "inspect" | "export";
}
const OFFERED: Record<string, Offer> = {
  board_page: { replaces: true },
  board_tokens: { replaces: true, needs: "inspect" },
  board_components: { reads: true, needs: "inspect" },
  board_read: { reads: true, needs: "inspect" },
  board_write_html: { replaces: true },
  board_edit: { replaces: true },
  board_screenshot: { reads: true },
  board_done: {},
  board_design_guide: { reads: true },
  board_comments: { reads: true },
  board_comment: {},
  board_generate_image: {},
};
/** The app's tools that need the person's computer, or have a server version below. */
export const LEFT_OUT = ["board_list", "board_create", "board_export", "board_connect", "board_listen", "board_wait_comments", "board_import_website", "board_import_figma"];

const hints = (o: Offer) => ({ readOnlyHint: Boolean(o.reads), destructiveHint: Boolean(o.replaces), idempotentHint: Boolean(o.reads), openWorldHint: false });
const text = (v: unknown) => ({ type: "text" as const, text: typeof v === "string" ? v : JSON.stringify(v, null, 2) });

/** The app's words for where it runs ("the Studio"), said as someone in ChatGPT would know it. */
export const say = (s: string) =>
  s
    .replace(/\b(in|on) the person's Studio\b/g, "$1 Glassine")
    .replace(/\b(?:the |Glassine )?Studio(?=\b)(?!:)/g, "Glassine")
    .replace(/Default: every artboard on the first page, in a folder named after the board\./g, "Default: every artboard on the first page.")
    .replace(/ or local image file path\b/g, "")
    .replace(/through Glassine's image studio API, save it to the library, and place/g, "and place");

const boardLink = (id: string) => `${ctx().baseUrl}/b/${id}`;
const BoardRef = z.string().describe("The board: its id (from board_list or board_create), its link, or its name.");

// ---------------------------------------------------------------------------------------------
// Boards this person has

interface Listed {
  id: string;
  name: string;
  where: string;
  teamId?: string;
  updatedAt: string;
  artboards: number;
  isLibrary?: boolean;
}

async function boardsOf(): Promise<Listed[]> {
  const r = await api<{ personal: any[]; sharedWithMe: any[]; teamBoards: any[] }>("/api/boards?previews=0");
  const row = (b: any, where: string): Listed => ({
    id: b.id,
    name: b.name,
    where,
    ...(b.teamId ? { teamId: b.teamId } : {}),
    updatedAt: b.updatedAt,
    artboards: b.artboardCount,
    ...(b.isLibrary ? { isLibrary: true } : {}),
  });
  return [...r.personal.map((b) => row(b, "Personal")), ...r.teamBoards.map((b) => row(b, b.teamName)), ...r.sharedWithMe.map((b) => row(b, `Shared by ${b.ownerName || b.ownerEmail || "someone"}`))].sort((a, b) =>
    String(b.updatedAt).localeCompare(String(a.updatedAt)),
  );
}

/** The board someone means: its id, its link, or its name (whole, or part of one when only one has it). */
async function resolveBoard(s: ToolServices, ref: string): Promise<{ id: string; access: BoardAccess }> {
  const said = ref.trim();
  const id = /\/b\/([a-z0-9_-]{4,32})(?:[/?#]|$)/i.exec(said)?.[1] ?? said;
  const { user } = ctx();
  if (validBoardId(id)) {
    try {
      return { id, access: await accessForBoard(s.pool, user.id, id) };
    } catch (e) {
      if (!(e instanceof AccessError)) throw e;
    }
  }
  const all = await boardsOf();
  const low = said.toLowerCase();
  const whole = all.filter((b) => b.name.trim().toLowerCase() === low);
  const hits = whole.length ? whole : all.filter((b) => low && b.name.toLowerCase().includes(low));
  if (hits.length === 1) return { id: hits[0].id, access: await accessForBoard(s.pool, user.id, hits[0].id) };
  if (hits.length) throw new Error(`Several boards match "${said}": ${hits.slice(0, 8).map((b) => `${b.name} (${b.id}, ${b.where})`).join("; ")}. Give the id.`);
  if (/^(my\s+|the\s+)?scratch\s*pad$/i.test(said)) throw new Error("The scratchpad is on the person's computer, so it can't be reached from here. Use a board that's online (board_list), or make one with board_create.");
  throw new Error(`There's no online board called "${said.slice(0, 120)}". board_list shows the ones you can open. (A board kept only on a computer has to be moved online in Glassine first.)`);
}

const may = (access: BoardAccess, needs: Offer["needs"], name: string) => {
  if (needs === "inspect" && !access.canInspect) throw new Error(`${name} is shared to look at only: its owner hasn't allowed reading its layers. board_screenshot shows it.`);
  if (needs === "export" && !access.canExport) throw new Error(`${name}'s owner hasn't allowed exporting it.`);
};

async function openBoard(s: ToolServices, ref: string, needs?: Offer["needs"]): Promise<string> {
  const { id, access } = await resolveBoard(s, ref);
  may(access, needs, access.board.name);
  const c = ctx();
  if (!c.seats.has(id)) c.seats.set(id, await s.seat(id));
  c.names.set(ref, id);
  return id;
}

/** Boards named inside a call: { fromBoard } in board_edit, and <clone from="…" board="…"> in HTML. */
export function otherBoards(args: unknown): string[] {
  const found = new Set<string>();
  const walk = (v: unknown, key?: string) => {
    if (typeof v === "string") {
      if (key === "fromBoard" && v.trim()) found.add(v);
      else if (/<clone\b/i.test(v)) for (const [tag] of v.matchAll(/<clone\b(?:"[^"]*"|'[^']*'|[^'">])*>/gi)) {
        const m = /\sboard\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(tag);
        const ref = (m?.[1] ?? m?.[2])?.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
        if (ref?.trim()) found.add(ref);
      }
    } else if (Array.isArray(v)) v.forEach((x) => walk(x));
    else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) walk(x, k);
  };
  walk(args);
  return [...found].slice(0, 12);
}

// ---------------------------------------------------------------------------------------------
// Around every call

const MAX_PICTURE = 600 * 1024;

/** A big PNG becomes a JPEG: apps cut off or refuse answers over about a megabyte. */
async function lighter(result: CallToolResult): Promise<CallToolResult> {
  for (const part of result.content) {
    if (part.type !== "image" || part.data.length * 0.75 < MAX_PICTURE) continue;
    const file = path.join(tmpdir(), `glassine-${randomUUID()}.png`);
    try {
      await writeFile(file, Buffer.from(part.data, "base64"));
      part.data = await previewBase64(file, 2400);
      part.mimeType = "image/jpeg";
    } finally {
      await rm(file, { force: true });
    }
  }
  return result;
}

/** Run a call: count it (unless it's `free`), do it, and say in words what went wrong if it did. */
async function run(s: ToolServices, name: string, work: () => Promise<CallToolResult>, free = false): Promise<CallToolResult> {
  const start = performance.now();
  const { user, agent, baseUrl } = ctx();
  let result: CallToolResult;
  let refused = false;
  let spent = false;
  try {
    if (!free) {
      await spendCall(s.pool, user.id, s.callsPerMonth, agent.name, baseUrl);
      spent = true;
    }
    result = await work();
    // What was changed is kept before the app is told it's done.
    for (const seat of ctx().seats.values()) await seat.kept();
  } catch (e) {
    refused = e instanceof NotAllowed;
    const expected = refused || e instanceof HttpError || e instanceof AccessError || (e instanceof Error && e.constructor === Error);
    if (!expected) {
      console.error(`[mcp] ${name}`, e);
      if (spent) await returnCall(s.pool, user.id).catch(() => undefined);
    }
    result = { isError: true, content: [text(expected ? (e as Error).message : "Something went wrong on Glassine's server. Try that again.")] };
  }
  const attrs = { tool: name, app: ctx().agent.kind, result: refused ? "refused" : result.isError ? "failed" : "ok" };
  measure.mcpCalls.add(1, attrs);
  measure.mcpDuration.record((performance.now() - start) / 1000, attrs);
  return result;
}

/** What a tool needs read before it runs, because the app's version of it has it beside it. */
async function prepare(s: ToolServices, name: string, args: any): Promise<any> {
  const c = ctx();
  if (name === "board_comments") {
    // "Only those sent to you" is for agents on a computer: here they're all worth seeing.
    args = { ...args, all: args.all ?? true };
    if (!args.board) {
      const ids = (await boardsOf()).map((b) => b.id);
      const r = await s.pool.query<{ id: string }>(
        `select board_id as id from board_comments where board_id = any($1::text[]) ${args.resolved ? "" : "and resolved_at is null"} group by board_id order by max(updated_at) desc limit 12`,
        [ids],
      );
      for (const { id } of r.rows) await openBoard(s, id);
    }
  }
  if (name === "board_comment" && c.boardId) writeSyncedComments(c.boardId, await api(`/api/boards/${c.boardId}/comments`));
  if (name === "board_generate_image" && args.reference && c.boardId) {
    const src = getBoard(c.boardId).nodes[args.reference]?.src;
    if (!src) throw new Error(`There's no picture layer ${args.reference} on this board to work from. \`reference\` is an image layer's id.`);
    const { bytes, mime } = await pictureOf(src);
    const file = `/made/reference-${randomUUID()}.${mime === "image/jpeg" ? "jpg" : mime === "image/webp" ? "webp" : "png"}`;
    c.memory.set(file, bytes);
    args = { ...args, reference: file };
  }
  return args;
}

async function pictureOf(src: string): Promise<{ bytes: Buffer; mime: string }> {
  if (src.startsWith("/api/")) {
    const res = await ctx().api(src);
    if (!res.ok) throw new Error("That layer's picture couldn't be read.");
    return { bytes: Buffer.from(await res.arrayBuffer()), mime: (res.headers.get("content-type") ?? "").split(";")[0] };
  }
  const data = /^data:(image\/[\w+.-]+);base64,(.+)$/s.exec(src);
  if (data) return { bytes: Buffer.from(data[2], "base64"), mime: data[1] };
  const { safeFetch } = await import("./render/safe-fetch.js");
  const got = await safeFetch(src);
  if (got.status !== 200) throw new Error("That layer's picture couldn't be read.");
  return { bytes: got.body, mime: (got.headers["content-type"] ?? "").split(";")[0].trim() };
}

export function registerTools(server: McpServer, s: ToolServices): void {
  // The app's tools, each given what it needs before it runs.
  const through = {
    registerTool(name: string, config: any, handler: (args: any, extra: any) => Promise<CallToolResult>) {
      const offer = OFFERED[name];
      if (!offer) return;
      const board = config.inputSchema.shape.board;
      const inputSchema = board ? config.inputSchema.extend({ board: board.safeParse(undefined).success ? BoardRef.optional() : BoardRef }) : config.inputSchema;
      server.registerTool(name, { ...config, description: describe(name, say(config.description)), inputSchema, annotations: hints(offer) }, ((args: any, extra: any) =>
        run(s, name, async () => {
          const c = ctx();
          if (args.board) c.boardId = await openBoard(s, args.board, offer.needs);
          for (const ref of otherBoards(args)) await openBoard(s, ref, "inspect");
          const result = await handler(await prepare(s, name, args), extra);
          if (name === "board_done" && !result.isError) result.content.push(text(`The board: ${boardLink(c.boardId!)}`));
          return lighter(result);
        })) as any);
    },
  };
  registerBoardTools(through as unknown as McpServer);

  server.registerTool(
    "board_list",
    {
      title: "List boards",
      description: "The person's online boards, newest change first: their own, their teams', and ones shared with them, each with its link. Pass `search` to find one by its name. Boards kept only on their computer aren't here.",
      inputSchema: z.object({ search: z.string().max(200).optional().describe("Part of a board's or a team's name.") }),
      annotations: hints({ reads: true }),
    },
    (a) =>
      run(s, "board_list", async () => {
        const q = a.search?.trim().toLowerCase();
        const found = (await boardsOf()).filter((b) => !q || b.name.toLowerCase().includes(q) || b.where.toLowerCase().includes(q));
        const shown = found.slice(0, 60);
        return {
          content: [
            text(
              found.length
                ? { boards: shown.map(({ teamId: _t, ...b }) => ({ ...b, link: boardLink(b.id) })), ...(found.length > shown.length ? { more: `${found.length - shown.length} older ones: pass \`search\` to find one.` } : {}) }
                : q
                  ? `No board or team has "${a.search}" in its name.`
                  : "There are no online boards yet. board_create makes one.",
            ),
          ],
        };
      }),
  );

  server.registerTool(
    "board_create",
    {
      title: "Make a board",
      description: "Make a new, empty board online, in the person's own boards or one of their teams'. Returns its id, its first page and its link: give the person the link, so they can watch you work on it. Then add artboards with board_write_html.",
      inputSchema: z.object({
        name: z.string().trim().min(1).max(120).describe('What it\'s for, e.g. "Onboarding flow".'),
        team: z.string().max(200).optional().describe("A team's name or id, to make it there for everyone in the team. Default: the person's own boards."),
      }),
      annotations: hints({}),
    },
    (a) =>
      run(s, "board_create", async () => {
        let at = "/api/boards";
        if (a.team?.trim()) {
          const { teams } = await api<{ teams: Array<{ id: string; name: string }> }>("/api/me");
          const said = a.team.trim().toLowerCase();
          const team = teams.find((t) => t.id === a.team || t.name.toLowerCase() === said);
          if (!team) throw new Error(`They aren't in a team called "${a.team}".${teams.length ? ` Their teams: ${teams.map((t) => t.name).join(", ")}.` : " They aren't in any team."}`);
          at = `/api/teams/${encodeURIComponent(team.id)}/boards`;
        }
        const made = await api<{ id: string }>(at, { body: { name: a.name } });
        await openBoard(s, made.id);
        const b = getBoard(made.id);
        const systems = (b.libraries ?? []).map((l) => l.name);
        return {
          content: [
            text({
              id: b.id,
              name: b.name,
              link: boardLink(b.id),
              page: b.pages[0],
              ...(systems.length ? { designSystems: systems } : {}),
              note: systems.length
                ? "It has the person's Design System on it: call board_components and board_tokens before writing, and use its styles and components."
                : "Empty. Add an artboard with board_write_html (no target).",
            }),
          ],
        };
      }),
  );

  server.registerTool(
    "board_export",
    {
      title: "Export layers as images",
      description: "Make PNG or JPEG files of layers (usually artboards) at 1×, 2× or 3×, and get a link to each that the person can open or save for a week. Default: every artboard on the first page.",
      inputSchema: z.object({
        board: BoardRef,
        nodes: z.array(z.string()).max(12).optional().describe("Layers to export. Default: the page's artboards (up to 12)."),
        page: z.string().optional().describe("A page's id. Default: the first."),
        scale: z.number().min(0.5).max(3).optional().describe("Default 2."),
        format: z.enum(["png", "jpeg"]).optional().describe("Default png."),
      }),
      annotations: hints({ reads: true }),
    },
    (a) =>
      run(s, "board_export", async () => {
        const id = await openBoard(s, a.board, "export");
        const b = getBoard(id);
        const page = a.page ? b.pages.find((p) => p.id === a.page) : b.pages[0];
        const all = a.nodes?.length ? a.nodes : (page?.children ?? []);
        const ids = all.slice(0, 12);
        if (!ids.length) throw new Error("There's nothing to export: the page is empty.");
        const format = a.format ?? "png";
        const { images } = await drawLayers(b, ids, { scale: a.scale ?? 2, format, transparent: format === "png" });
        const files = [];
        for (const n of ids) {
          if (!images[n]) continue;
          const name = `${fileNameOf(b.nodes[n].name)}.${format === "jpeg" ? "jpg" : "png"}`;
          files.push({ layer: n, name, link: await s.share(images[n], `image/${format}`, name) });
        }
        return { content: [text({ files, ...(all.length > ids.length ? { more: `${all.length - ids.length} more artboards: pass \`nodes\` for them.` } : {}), note: "Anyone with a link can open the picture for a week." })] };
      }),
  );

  // Who's signed in: which of someone's accounts this is, and their teams for board_create. ChatGPT
  // also calls it to name the connection ("openai/profile").
  server.registerTool(
    "board_account",
    {
      title: "Who's signed in",
      description: "The person whose boards these are: their name, email address, plan and teams, and how many of this month's tool calls are used. Asking doesn't use one.",
      inputSchema: z.object({}),
      outputSchema: z.object({ id: z.string(), name: z.string().optional(), email: z.string().optional(), plan: z.string(), toolCalls: z.object({ used: z.number(), limit: z.number(), resetsAt: z.string() }), teams: z.array(z.object({ id: z.string(), name: z.string() })) }),
      annotations: hints({ reads: true }),
      _meta: { "openai/profile": true },
    },
    () =>
      run(s, "board_account", async () => {
        const { user } = ctx();
        const [{ teams }, a] = await Promise.all([api<{ teams: Array<{ id: string; name: string }> }>("/api/me"), allowanceOf(s.pool, user.id, s.callsPerMonth)]);
        const who = { id: user.id, ...(user.name ? { name: user.name } : {}), email: user.email, plan: a.plan, toolCalls: { used: a.used, limit: a.limit, resetsAt: a.resetsAt }, teams: teams.map((t) => ({ id: t.id, name: t.name })) };
        return { content: [text(who)], structuredContent: who };
      }, true) as any,
  );
}

/** Where the app's description says something that isn't so here. */
function describe(name: string, d: string): string {
  if (name === "board_comments") return "Comments on boards: threads pinned to a layer or a part of an artboard, each with what it's on (layer names and ids), its messages and whether it's waiting on an answer. Default: the open ones on the 12 boards commented on last; pass `board` for one board. Answer with board_comment; only people resolve threads.";
  if (name === "board_done") return "Call when you've finished with a board. If you changed it, this saves a version in its history, named by `summary`, that the person can go back to. Returns the board's link to give them.";
  return d;
}

/** The start stands on its own: ChatGPT reads the first 512 characters to decide when to use Glassine. */
export function instructions(baseUrl: string): string {
  const first = `Glassine is the person's design canvas: online boards of real HTML and CSS layers that change in front of them, and their team, as you work. Find a board with board_list or make one with board_create, see what's on it with board_read, add designs with board_write_html, change them with board_edit, and look at the result with board_screenshot. Call board_done when you finish, and give the person the board's link: ${baseUrl}/b/<board id>.`;
  const rest = BOARD_INSTRUCTIONS.split("\n")
    .slice(1)
    .filter((l) => !l.startsWith("- Comments:"))
    .map((l) => l.replace(" (scratchpad: true adds a scratchpad page)", "").replace("board_import_website, board_import_figma (.fig or URL). ", ""))
    .join("\n");
  return `${first}\n\nHow to work on boards:\n${say(rest)}\n- Comments: when the person asks about feedback, read it with board_comments, make the changes, and answer each thread with board_comment. Never resolve threads: only people do.\n- Pictures: use web addresses (https://…), unsplash:<words> or board_generate_image. Files on a computer can't be reached from here.`;
}
