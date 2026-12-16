/**
 * Boards for the tools, on the server: the live boards themselves (live.ts), where the app's
 * store.ts has files. Same names, same answers. A tool can only reach boards opened for its call
 * (ctx().seats, after the person's access was checked), and changes go to everyone on the board.
 */
import { createHash } from "node:crypto";
import { ctx, type McpContext } from "../context.js";
import { resolveChange } from "./change.js";
import { mapCssUrls, mapSvgImages, pxValue, rootOf, svgImageAttrs, type Board, type BoardNode, type Op } from "./core.js";
import { boardFacts, type BoardSummary } from "./summary.js";

export const validBoardId = (id: unknown): id is string => typeof id === "string" && /^[a-z0-9_-]{4,32}$/i.test(id);

/** The boards open in this call. (board_list has its own answer: see ../tools.ts.) */
export const listBoards = (): BoardSummary[] => [...ctx().seats.values()].map((s) => boardFacts(s.board()));
export const summarizeBoard = boardFacts;

export function getBoard(id: unknown): Board {
  const seat = ctx().seats.get(String(id));
  if (!seat) throw new Error(`There's no board "${String(id).slice(0, 80)}" that you can open. board_list shows them.`);
  return seat.board();
}

/** A board by whatever the call called it: those were all found before the tool ran (../tools.ts). */
export const findBoard = (ref: string): Board => getBoard(ctx().names.get(ref) ?? ref);

export function createBoard(_name: string | undefined, _by: string): Board {
  throw new Error("The server makes boards itself: see ../tools.ts.");
}
export function scratchPage(_name: string | undefined, _by: string): { board: Board; page: { id: string; name: string } } {
  throw new Error("The scratchpad is on the person's computer. Make a board with board_create.");
}

/** Every board here is online. */
export const isSyncedBoard = (_id: string): boolean => true;

/** Who's at work shows as a person's cursor does (see `point`), so nothing on the board says so. */
export const workingNow = (_working: Board["working"]): string[] => [];

export type BoardChangeListener = (info: { id: string; board: Board; applied: Op[]; by: "agent" | "studio"; onlyWorking: boolean; agentName?: string }) => void;
let hook: BoardChangeListener | null = null;
export function setBoardChangeHook(fn: BoardChangeListener | null): void {
  hook = fn;
}

export interface Changed {
  board: Board;
  inverse: Op[];
  applied: Op[];
  stale: boolean;
  repaired?: boolean;
}

const aboutTheAgent = (o: Op) => o.op === "working" || o.op === "agent";

export function changeBoard(id: string, ops: Op[], by: "agent" | "studio", _base?: number, { expand = true } = {}): Changed {
  const c = ctx();
  const seat = c.seats.get(id);
  if (!seat) throw new Error("Unknown board");
  for (const o of ops) if (o.op === "agent" && o.touch?.ids.length) point(c, id, o.touch.ids);
  // Who's working where isn't part of a board's document online: only its layers are.
  const real = ops.filter((o) => !aboutTheAgent(o));
  if (!real.length) return { board: seat.board(), inverse: [], applied: [], stale: false };
  if (!seat.canEdit) throw new Error("You can look at this board but not change it: its owner hasn't given this person editing.");
  const { inverse, applied } = resolveChange(seat.board(), real, expand);
  const board = seat.change(applied);
  hook?.({ id, board, applied, by, onlyWorking: false, agentName: c.agent.name });
  return { board, inverse, applied, stale: false };
}

/** Show the agent's cursor at the layers it just touched, to whoever has the board open. */
function point(c: McpContext, id: string, ids: string[]): void {
  const seat = c.seats.get(id)!;
  const b = seat.board();
  const there = ids.filter((x) => b.nodes[x]);
  if (!there.length) return;
  let x = 0;
  let y = 0;
  // From the layer up to its artboard: where each one that has a place of its own is.
  for (let n: BoardNode | undefined = b.nodes[there[0]]; n; n = n.parent ? b.nodes[n.parent] : undefined) {
    x += pxValue(n.style.left) ?? 0;
    y += pxValue(n.style.top) ?? 0;
  }
  const root = rootOf(b, there[0]);
  const page = b.pages.find((p) => p.children.includes(root));
  seat.point({ ...(page ? { page: page.id } : {}), cursor: { x: Math.round(x + 24), y: Math.round(y + 24) }, selection: there });
}

// ---------------------------------------------------------------------------------------------
// Pictures. On a computer, a picture's file is copied into the library; here it's on the web, made
// by a tool in this call (and already kept with the board), or not reachable at all.

const ONLINE = /^(https?:|data:|blob:|\/api\/)/i;
const onComputer = (src: string) => `${src.slice(0, 120)}: a file on a computer can't be reached from here. Use a picture's web address, unsplash:<words>, or board_generate_image.`;

export function adoptImage(src: string): { src: string; warning?: string } {
  const s = src.trim();
  if (!s || ONLINE.test(s) || /^#/.test(s)) return { src: s };
  const c = ctx();
  const bytes = c.memory.get(s);
  const at = bytes && c.kept.get(createHash("sha1").update(bytes).digest("hex"));
  if (at) return { src: at };
  return { src: "", warning: onComputer(s) };
}

export function adoptCssPictures(style: Record<string, string | null | undefined>, warnings: string[] = []): void {
  for (const [k, v] of Object.entries(style)) if (typeof v === "string" && /url\(/i.test(v)) style[k] = mapCssUrls(v, adopting(warnings));
}

const adopting = (warnings: string[]) => (src: string) => {
  const a = adoptImage(src);
  if (a.warning) warnings.push(a.warning);
  return a.src;
};

/** New layers' pictures, made ones the board can show. What can't be reached is left empty, and said. */
export function adoptImages(nodes: Record<string, BoardNode>, warnings: string[] = []): Record<string, BoardNode> {
  const adopt = adopting(warnings);
  for (const n of Object.values(nodes)) {
    if (n.type === "image" || n.type === "video") {
      if (n.src) n.src = adopt(n.src);
      if (n.poster) n.poster = adopt(n.poster);
    }
    if (n.type === "svg" || n.type === "vector") {
      if (n.attrs) n.attrs = svgImageAttrs(n.tag, n.attrs, adopt);
      for (const k of ["svg", "defs", "text"] as const) if (n[k]) n[k] = mapSvgImages(n[k]!, adopt);
    }
    adoptCssPictures(n.style, warnings);
  }
  return nodes;
}
