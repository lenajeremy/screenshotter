/**
 * Who a tool is running for, and what it has open. The app's tools (board/mcp.ts) were written for
 * one person's computer: they find boards, files and the agent's name by asking modules beside them.
 * On the server those modules ask here, and each request has its own answers (AsyncLocalStorage), so
 * two people's tools running at once never see each other's.
 */
import { AsyncLocalStorage } from "node:async_hooks";
import { createHash } from "node:crypto";
import type { Session } from "../boards.js";
import type { Files } from "../files.js";
import type { Seat } from "../live.js";
import type { BoardComments } from "./board/comment-threads.js";

export interface McpContext {
  user: Session["user"];
  /** The app that's asking ("Claude", "ChatGPT"), as the board shows it. */
  agent: { key: string; kind: string; name: string };
  /** Where people open boards: https://glassine.thesunset.live. */
  baseUrl: string;
  files: Files;
  /** The boards this call may use, opened before the tool runs. */
  seats: Map<string, Seat>;
  /** What the call calls them (a name, a link): the board's id. */
  names: Map<string, string>;
  /** The board the call is about: pictures it makes are kept with it. */
  boardId?: string;
  comments: Map<string, BoardComments>;
  /** Files the tools "write": they live and die with the request, and never touch the disk. */
  memory: Map<string, Buffer>;
  /** Pictures already kept with a board, by their bytes' hash: their address on it. */
  kept: Map<string, string>;
  /** The server's own API, as this person. */
  api(path: string, init?: RequestInit): Promise<Response>;
  signal?: AbortSignal;
}

const store = new AsyncLocalStorage<McpContext>();

export const runIn = <T>(ctx: McpContext, fn: () => T): T => store.run(ctx, fn);

export function ctx(): McpContext {
  const c = store.getStore();
  if (!c) throw new Error("This only runs for a connected app's request.");
  return c;
}

/** Ask the server's own API, as this person; its refusals become the tool's. */
export async function api<T = any>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await ctx().api(path, {
    method: init.method ?? (init.body === undefined ? "GET" : "POST"),
    ...(init.body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(init.body) }),
  });
  const data = (await res.json().catch(() => null)) as any;
  if (!res.ok) throw Object.assign(new Error(data?.error || `Glassine couldn't do that (${res.status}).`), { status: res.status });
  return data as T;
}

/** Keep a picture with the board the call is about. Returns its address on the board. */
export async function keepPicture(bytes: Buffer, mime: string): Promise<string> {
  const c = ctx();
  if (!c.boardId) throw new Error("There's no board to keep that picture with.");
  const hash = createHash("sha1").update(bytes).digest("hex");
  const had = c.kept.get(hash);
  if (had) return had;
  const res = await c.api(`/api/boards/${c.boardId}/assets`, { method: "POST", headers: { "Content-Type": mime }, body: new Uint8Array(bytes) });
  const data = (await res.json().catch(() => null)) as { url?: string; error?: string } | null;
  if (!res.ok || !data?.url) throw new Error(data?.error || `The picture couldn't be kept (${res.status}).`);
  c.kept.set(hash, data.url);
  return data.url;
}
