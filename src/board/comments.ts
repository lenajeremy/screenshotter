/**
 * Human-first comments on a board: threads pinned to a layer or a region of an artboard.
 *
 * Synced boards mirror comments from Postgres + /live WebSockets into the hidden local cache
 * (comments/<id>.json) so MCP tools (`board_comments`) always see the latest human & agent
 * conversation instantly.
 *
 * Sending comments to an agent is strictly local to THIS user's own agents:
 *   1. Live external agent processes connected over Glassine's singleton WS bridge: woken by
 *      `board_wait_comments`, Claude Code's background `board_listen` task, a Claude Code channel
 *      (only when the session was started with one), or Codex's and opencode's own commands; else
 *      queued until the agent's next Glassine tool call (bridge-client.ts).
 *   2. Locally installed coding CLIs (Claude Code, Codex, Antigravity, opencode) dispatched
 *      directly via Glassine's built-in runner (`src/agent/chat.ts`).
 */
import { readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { connectedBridgeAgents, dispatchToBridgeAgent, getBridgeAgent, kindDisplayLabel } from "../agent/bridge.js";
import { newId, pageOf, plainText, rootOf, round, subtree, type Board, type BoardAgent } from "./core.js";
import { changeBoard, commentsFile, getBoard, validBoardId, withFileLock } from "./store.js";

export interface CommentAnchor {
  page: string;
  /** The artboard it's on. */
  artboard: string;
  /** The layer it's pinned to (the artboard itself, or a layer inside it). */
  layer?: string;
  /** Or a region of the artboard, in the artboard's own coordinates, and the layers inside it. */
  rect?: { x: number; y: number; width: number; height: number };
  layers?: string[];
  /** Where on the layer the pin sits, as fractions of its box. */
  at?: { x: number; y: number };
  /** The layers' names when the comment was made, for when they've gone. */
  names: Record<string, string>;
}

export type DeliveryStatus = "sending" | "delivered" | "queued" | "failed";

export interface Delivery {
  status: DeliveryStatus;
  via?: "channel" | "wait" | "task" | "codex" | "opencode" | "queue" | "cli";
  error?: string;
  at: string;
  /** The local bridge connectionId or chat threadId it went to. */
  session?: string;
  chatThread?: string;
}

export interface CommentMessage {
  id: string;
  /** "person", a userId, or an agent's key. */
  by: string;
  authorKind?: "user" | "agent";
  authorUserId?: string | null;
  authorName?: string;
  authorEmail?: string | null;
  authorImage?: string | null;
  agentKey?: string | null;
  agentKind?: string | null;
  /** Human user IDs @mentioned in this message. */
  mentions?: string[];
  /** Legacy agent display name. */
  name?: string;
  text: string;
  createdAt: string;
  updatedAt?: string | null;
  /** Local agents this user explicitly dispatched this comment to (never triggers teammates' agents). */
  to?: string[];
  /** Local delivery status per agent key. */
  delivery?: Record<string, Delivery>;
  /** Legacy draft flag (human-first comments post immediately with pending unset/false). */
  pending?: boolean;
  /** Batch id when multiple comments were dispatched together. */
  batch?: string;
}

export interface CommentThread {
  id: string;
  anchor: CommentAnchor;
  createdBy?: string | null;
  createdByName?: string;
  createdByEmail?: string | null;
  createdByImage?: string | null;
  messages: CommentMessage[];
  resolved?: { at: string; by: string; byName?: string | null };
  createdAt: string;
  updatedAt: string;
}

export interface BoardComments {
  rev: number;
  threads: CommentThread[];
}

const MAX_TEXT = 8000;

function read(id: string): BoardComments {
  let text: string;
  try {
    text = readFileSync(commentsFile(id), "utf8");
  } catch {
    return { rev: 0, threads: [] };
  }
  try {
    const c = JSON.parse(text);
    if (Array.isArray(c?.threads)) return { rev: Number(c.rev) || 0, threads: c.threads };
  } catch {}
  try {
    renameSync(commentsFile(id), `${commentsFile(id)}.damaged-${new Date().toISOString().replace(/[:.]/g, "-")}`);
  } catch {}
  return { rev: 0, threads: [] };
}

export function getComments(id: unknown): BoardComments {
  if (!validBoardId(id)) throw new Error("Unknown board");
  return read(id);
}

/** Change a board's comments under their lock; every change goes up a revision, so the Studio sees it. */
export function changeComments<T>(id: string, fn: (c: BoardComments) => T): { comments: BoardComments; result: T } {
  if (!validBoardId(id)) throw new Error("Unknown board");
  const file = commentsFile(id);
  return withFileLock(file, () => {
    const c = read(id);
    const result = fn(c);
    c.rev += 1;
    const tmp = `${file}.${process.pid}.tmp`;
    writeFileSync(tmp, JSON.stringify(c));
    renameSync(tmp, file);
    return { comments: c, result };
  });
}

function normalizeSyncedThread(raw: any, prev?: CommentThread): CommentThread {
  const prevMsgs = new Map((prev?.messages ?? []).map((m) => [m.id, m]));
  const messages: CommentMessage[] = (Array.isArray(raw.messages) ? raw.messages : []).map((m: any) => {
    const old = prevMsgs.get(m.id);
    const isAgent = m.authorKind === "agent";
    return {
      id: m.id,
      by: isAgent ? m.agentKey || m.by || "agent" : m.authorUserId || m.by || "person",
      authorKind: isAgent ? "agent" : "user",
      authorUserId: m.authorUserId ?? null,
      authorName: m.authorName || m.name || (isAgent ? "Agent" : "Member"),
      authorEmail: m.authorEmail ?? null,
      authorImage: m.authorImage ?? null,
      agentKey: m.agentKey ?? null,
      agentKind: m.agentKind ?? null,
      ...(Array.isArray(m.mentions) && m.mentions.length ? { mentions: m.mentions } : {}),
      name: m.authorName || m.name,
      text: m.text,
      createdAt: m.createdAt,
      updatedAt: m.updatedAt ?? null,
      // Preserve local-only agent dispatch metadata (never synced to other teammates).
      ...(old?.to?.length ? { to: old.to } : {}),
      ...(old?.delivery ? { delivery: old.delivery } : {}),
      ...(old?.batch ? { batch: old.batch } : {}),
    };
  });
  return {
    id: raw.id,
    anchor: raw.anchor,
    createdBy: raw.createdBy ?? null,
    createdByName: raw.createdByName || messages[0]?.authorName || "Member",
    createdByEmail: raw.createdByEmail ?? null,
    createdByImage: raw.createdByImage ?? null,
    messages,
    ...(raw.resolved ? { resolved: raw.resolved } : {}),
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

/** Overwrite the hidden local comments cache from the server while preserving local delivery receipts. */
export function writeSyncedComments(boardId: string, data: { rev: number; threads: any[] }): BoardComments {
  if (!validBoardId(boardId)) throw new Error("Unknown board");
  const file = commentsFile(boardId);
  return withFileLock(file, () => {
    const prev = read(boardId);
    const prevMap = new Map(prev.threads.map((t) => [t.id, t]));
    const threads = (data.threads ?? []).map((t) => normalizeSyncedThread(t, prevMap.get(t.id)));
    const next: BoardComments = { rev: Math.max(prev.rev, Number(data.rev) || 0), threads };
    const tmp = `${file}.${process.pid}.tmp`;
    writeFileSync(tmp, JSON.stringify(next));
    renameSync(tmp, file);
    return next;
  });
}

/** Merge a single live WebSocket comment event (`t: "comments"`) into the local comments cache. */
export function applySyncedCommentEvent(boardId: string, event: { action?: string; rev?: number; thread?: any; threadId?: string }): BoardComments {
  if (!validBoardId(boardId)) throw new Error("Unknown board");
  const file = commentsFile(boardId);
  return withFileLock(file, () => {
    const c = read(boardId);
    if (event.action === "deleted" && event.threadId) {
      c.threads = c.threads.filter((t) => t.id !== event.threadId);
    } else if (event.thread?.id) {
      const idx = c.threads.findIndex((t) => t.id === event.thread.id);
      const merged = normalizeSyncedThread(event.thread, idx >= 0 ? c.threads[idx] : undefined);
      if (idx >= 0) c.threads[idx] = merged;
      else c.threads.push(merged);
    }
    c.rev = Math.max(c.rev + 1, Number(event.rev) || 0);
    const tmp = `${file}.${process.pid}.tmp`;
    writeFileSync(tmp, JSON.stringify(c));
    renameSync(tmp, file);
    return c;
  });
}

const threadIn = (c: BoardComments, id: string) => {
  const t = c.threads.find((x) => x.id === id);
  if (!t) throw new Error(`There's no comment ${id} on this board (it may have been deleted). board_comments lists them.`);
  return t;
};

const cleanText = (text: unknown) => {
  const t = String(text ?? "").replace(/\r\n?/g, "\n").trim();
  if (!t) throw new Error("Write something first.");
  return t.slice(0, MAX_TEXT);
};

export const isHumanMessage = (m: CommentMessage): boolean => {
  if (m.authorKind) return m.authorKind === "user";
  return m.by === "person";
};

// ---------------------------------------------------------------------------------------------
// Anchors

export interface AnchorInput {
  layer?: string;
  artboard?: string;
  rect?: { x: number; y: number; width: number; height: number };
  layers?: string[];
  at?: { x: number; y: number };
}

const finite = (n: unknown) => typeof n === "number" && Number.isFinite(n);

/** An anchor checked against the board: the layer (or artboard and region) must be on it. */
export function anchorFor(board: Board, a: AnchorInput): CommentAnchor {
  const names: Record<string, string> = {};
  const name = (id: string) => (names[id] = board.nodes[id]?.name ?? id);
  if (a.layer) {
    if (!board.nodes[a.layer]) throw new Error(`There's no layer ${a.layer} on this board.`);
    const artboard = rootOf(board, a.layer);
    name(a.layer);
    name(artboard);
    const at = a.at && finite(a.at.x) && finite(a.at.y) ? { x: round(Math.min(1, Math.max(0, a.at.x)), 4), y: round(Math.min(1, Math.max(0, a.at.y)), 4) } : undefined;
    return { page: pageOf(board, artboard)?.id ?? board.pages[0].id, artboard, layer: a.layer, ...(at ? { at } : {}), names };
  }
  const r = a.rect;
  if (!a.artboard || !board.nodes[a.artboard] || !r || ![r.x, r.y, r.width, r.height].every(finite)) throw new Error("A comment goes on a layer, or on a region (an artboard and a rect in it).");
  const artboard = rootOf(board, a.artboard);
  const inside = new Set(subtree(board, artboard));
  const layers = [...new Set(a.layers ?? [])].filter((id) => inside.has(id)).slice(0, 40);
  name(artboard);
  for (const id of layers) name(id);
  const rect = { x: Math.round(r.x), y: Math.round(r.y), width: Math.max(1, Math.round(r.width)), height: Math.max(1, Math.round(r.height)) };
  return { page: pageOf(board, artboard)?.id ?? board.pages[0].id, artboard, rect, layers, names };
}

const layerRef = (board: Board, a: CommentAnchor, id: string) => {
  const n = board.nodes[id];
  return n ? `"${n.name}" (#${id})` : `"${a.names[id] ?? id}" (#${id}, deleted since)`;
};

/** What a comment is on, in words, with every layer's id. */
export function describeAnchor(board: Board, a: CommentAnchor): string {
  const art = layerRef(board, a, a.artboard);
  if (a.layer && a.layer !== a.artboard) {
    const n = board.nodes[a.layer];
    const what = n ? (n.type === "text" ? `the text ${layerRef(board, a, a.layer)}, which says "${plainText(n.text).slice(0, 80)}"` : `the layer ${layerRef(board, a, a.layer)}`) : `the layer ${layerRef(board, a, a.layer)}`;
    return `${what}, on the artboard ${art}`;
  }
  if (a.layer) return `the artboard ${art} as a whole`;
  const r = a.rect!;
  const layers = a.layers ?? [];
  const covering = layers.length ? `, covering ${layers.slice(0, 8).map((id) => layerRef(board, a, id)).join(", ")}${layers.length > 8 ? ` and ${layers.length - 8} more` : ""}` : "";
  return `a region of the artboard ${art} (x ${r.x}, y ${r.y}, ${r.width}×${r.height} in the artboard's coordinates)${covering}`;
}

// ---------------------------------------------------------------------------------------------
// Threads

let lastAt = 0;
const now = () => {
  lastAt = Math.max(Date.now(), lastAt + 1);
  return new Date(lastAt).toISOString();
};

export interface Post {
  text: string;
  /** "person", a userId, or an agent's key. */
  by: string;
  authorKind?: "user" | "agent";
  authorUserId?: string | null;
  authorName?: string;
  authorEmail?: string | null;
  authorImage?: string | null;
  agentKind?: string | null;
  name?: string;
  /** Human user IDs @mentioned in this comment. */
  mentions?: string[];
  /** Optional actively connected local agents (`bridge:<pid>`) to dispatch to. Empty = pure human comment. */
  to?: string[];
  /** Legacy batching flag (human-first comments default to immediate post). */
  pending?: boolean;
}

/** Only agents with an active local WebSocket bridge connection may be tagged or dispatched to. */
const activeAgentKeys = (keys: string[] | undefined) =>
  [...new Set(keys ?? [])].filter((k) => Boolean(getBridgeAgent(k)));

function message(board: Board, p: Post): CommentMessage {
  const at = now();
  const human = p.authorKind ? p.authorKind === "user" : p.by === "person";
  const to = human ? activeAgentKeys(p.to) : [];
  const mentions = human && p.mentions?.length ? [...new Set(p.mentions)] : [];
  const pending = human && Boolean(p.pending);
  return {
    id: newId(10),
    by: p.by,
    authorKind: human ? "user" : "agent",
    ...(p.authorUserId ? { authorUserId: p.authorUserId } : {}),
    ...(p.authorName || p.name ? { authorName: (p.authorName || p.name)!.slice(0, 80), name: (p.authorName || p.name)!.slice(0, 80) } : {}),
    ...(p.authorEmail ? { authorEmail: p.authorEmail } : {}),
    ...(p.authorImage ? { authorImage: p.authorImage } : {}),
    ...(!human ? { agentKey: p.by, ...(p.agentKind ? { agentKind: p.agentKind } : {}) } : {}),
    ...(mentions.length ? { mentions } : {}),
    text: cleanText(p.text),
    createdAt: at,
    ...(to.length ? { to } : {}),
    ...(pending ? { pending: true } : to.length ? { delivery: Object.fromEntries(to.map((k) => [k, { status: "sending" as const, at }])) } : {}),
  };
}

export function startThread(boardId: string, anchor: AnchorInput, p: Post) {
  const board = getBoard(boardId);
  const a = anchorFor(board, anchor);
  // Human-first: only attach `to` if the caller explicitly specified agent targets (never auto-force an agent).
  const m = message(board, p);
  const at = m.createdAt;
  const thread: CommentThread = {
    id: newId(10),
    anchor: a,
    ...(p.authorUserId ? { createdBy: p.authorUserId } : {}),
    ...(p.authorName ? { createdByName: p.authorName } : {}),
    ...(p.authorEmail ? { createdByEmail: p.authorEmail } : {}),
    ...(p.authorImage ? { createdByImage: p.authorImage } : {}),
    messages: [m],
    createdAt: at,
    updatedAt: at,
  };
  const { comments } = changeComments(boardId, (c) => c.threads.push(thread));
  return { thread, message: m, rev: comments.rev };
}

export function reply(boardId: string, threadId: string, p: Post) {
  const board = getBoard(boardId);
  threadIn(read(boardId), threadId);
  const m = message(board, p);
  const { comments, result } = changeComments(boardId, (c) => {
    const t = threadIn(c, threadId);
    t.messages.push(m);
    t.updatedAt = m.createdAt;
    delete t.resolved;
    return t;
  });
  return { thread: result, message: m, rev: comments.rev };
}

// ---------------------------------------------------------------------------------------------
// Own actively connected local agents: the singleton WS bridge only

export interface LocalAgentOption {
  key: string;
  name: string;
  kind: string;
  kindLabel: string;
  namedBy: string;
  folder: string;
  source: "bridge";
  state: string;
  wakeMode: "task" | "channel" | "codex" | "opencode" | "wait";
  attachedToBoard: boolean;
}

/** Register actively connected local bridge agents on `board.agents` so comments display their names. */
export async function bringIn(boardId: string, keys: string[] | undefined): Promise<void> {
  const board = getBoard(boardId);
  const want = [...new Set(keys ?? [])].filter((k) => {
    const conn = getBridgeAgent(k);
    if (!conn) return false;
    const prev = board.agents?.[k];
    return !prev || prev.name !== conn.name || prev.kind !== conn.kind;
  });
  if (!want.length) return;
  const at = now();
  const ops: Array<{ op: "agent"; agent: Omit<BoardAgent, "artboards" | "firstAt" | "lastAt">; at: string }> = [];

  for (const key of want) {
    const conn = getBridgeAgent(key);
    if (conn) {
      ops.push({ op: "agent", agent: { key: conn.connectionId, session: conn.connectionId, kind: conn.kind, name: conn.name, cwd: conn.cwd }, at });
    }
  }
  if (ops.length) changeBoard(boardId, ops, "studio", undefined, { expand: false });
}

/**
 * Only THIS user's own local agents that currently have an ACTIVE WebSocket bridge connection.
 * Offline/historical agents and disconnected CLIs are excluded — you can only tag active agents.
 */
export async function agentsNow(boardId: string): Promise<{
  states: Record<string, string>;
  others: LocalAgentOption[];
  bridge: LocalAgentOption[];
}> {
  const liveBridge = connectedBridgeAgents(boardId);

  const bridgeOptions: LocalAgentOption[] = liveBridge.map((a) => ({
    key: a.connectionId,
    name: a.name,
    kind: a.kind,
    kindLabel: a.kindLabel || kindDisplayLabel(a.kind),
    namedBy: a.namedBy,
    folder: a.cwd ? path.basename(a.cwd) : "",
    source: "bridge",
    state: a.state === "listening" ? "listening" : a.state === "working" ? "busy" : "connected",
    wakeMode: a.capabilities.wakeMode,
    attachedToBoard: a.boards.includes(boardId),
  }));

  const states: Record<string, string> = {};
  for (const b of bridgeOptions) states[b.key] = b.state;

  return { states, others: bridgeOptions, bridge: bridgeOptions };
}

export function setResolved(boardId: string, threadId: string, resolved: boolean, by: string, byName?: string) {
  const { comments, result } = changeComments(boardId, (c) => {
    const t = threadIn(c, threadId);
    if (resolved) t.resolved = { at: now(), by, ...(byName ? { byName } : {}) };
    else delete t.resolved;
    t.updatedAt = now();
    return t;
  });
  return { thread: result, rev: comments.rev };
}

export function remove(boardId: string, threadId: string, messageId?: string) {
  const { comments } = changeComments(boardId, (c) => {
    const t = threadIn(c, threadId);
    const i = messageId ? t.messages.findIndex((m) => m.id === messageId) : 0;
    if (i < 0) throw new Error("That reply isn't in the thread any more.");
    if (i === 0) c.threads = c.threads.filter((x) => x !== t);
    else t.messages.splice(i, 1);
  });
  return { rev: comments.rev };
}

export function editMessage(boardId: string, threadId: string, messageId: string, text: string, to?: string[]) {
  getBoard(boardId);
  const words = cleanText(text);
  const keys = to && activeAgentKeys(to);
  const { comments, result } = changeComments(boardId, (c) => {
    const t = threadIn(c, threadId);
    const m = t.messages.find((x) => x.id === messageId);
    if (!m) throw new Error("That comment isn't there any more.");
    m.text = words;
    m.updatedAt = now();
    if (keys?.length) m.to = keys;
    else if (keys) delete m.to;
    t.updatedAt = m.updatedAt;
    return t;
  });
  return { thread: result, rev: comments.rev };
}

// ---------------------------------------------------------------------------------------------
// Pending (kept for batch-send UX) & Dispatching any comment to your own actively connected agent

export function pendingOf(c: BoardComments): Array<{ thread: CommentThread; message: CommentMessage }> {
  return c.threads
    .flatMap((thread) => thread.messages.filter((m) => m.pending).map((message) => ({ thread, message })))
    .sort((a, b) => a.message.createdAt.localeCompare(b.message.createdAt));
}

export function sentOnly(c: BoardComments): BoardComments {
  return { ...c, threads: c.threads.map((t) => ({ ...t, messages: t.messages.filter((m) => !m.pending) })).filter((t) => t.messages.length) };
}

export const editPending = editMessage;

export function sendPending(boardId: string, to: string[]) {
  getBoard(boardId);
  const others = activeAgentKeys(to);
  const batch = newId(10);
  const { comments, result } = changeComments(boardId, (c) => {
    const at = now();
    const order = new Map(pendingOf(c).map((x, i) => [x.message.id, i]));
    const base = Date.parse(at);
    const sent: CommentMessage[] = [];
    for (const t of c.threads) {
      const waiting = t.messages.filter((m) => m.pending);
      if (!waiting.length) continue;
      t.messages = [...t.messages.filter((m) => !m.pending), ...waiting];
      for (const m of waiting) {
        const keys = activeAgentKeys(m.to).length ? activeAgentKeys(m.to) : others;
        if (!keys.length) throw new Error("Pick an actively connected local agent to send these comments to.");
        delete m.pending;
        Object.assign(m, { createdAt: new Date(base + (order.get(m.id) ?? 0)).toISOString(), batch, to: keys, delivery: Object.fromEntries(keys.map((k) => [k, { status: "sending" as const, at }])) });
        sent.push(m);
      }
      t.updatedAt = at;
      delete t.resolved;
    }
    if (!sent.length) throw new Error("There's nothing waiting to be sent.");
    return { count: sent.length, agents: [...new Set(sent.flatMap((m) => m.to ?? []))] };
  });
  return { batch, rev: comments.rev, ...result };
}

/** Mark already-posted human comment thread(s) as being dispatched to YOUR OWN actively connected local agent(s). */
export function markThreadsForDispatch(boardId: string, threadIds: string[], agentKeys: string[]) {
  getBoard(boardId);
  const keys = activeAgentKeys(agentKeys);
  if (!keys.length) throw new Error("That agent doesn't have an active connection right now.");
  const batch = newId(10);
  const at = now();
  const { comments, result } = changeComments(boardId, (c) => {
    const dispatched: Array<{ threadId: string; messageId: string }> = [];
    for (const tid of [...new Set(threadIds)]) {
      const t = c.threads.find((x) => x.id === tid);
      if (!t || !t.messages.length) continue;
      const target = [...t.messages].reverse().find(isHumanMessage) ?? t.messages[t.messages.length - 1];
      target.to = [...new Set([...(target.to ?? []), ...keys])];
      target.batch = batch;
      target.delivery = { ...(target.delivery ?? {}), ...Object.fromEntries(keys.map((k) => [k, { status: "sending" as const, at }])) };
      t.updatedAt = at;
      dispatched.push({ threadId: t.id, messageId: target.id });
    }
    if (!dispatched.length) throw new Error("No comment threads selected to send.");
    return { dispatched, agents: keys };
  });
  return { batch, rev: comments.rev, ...result };
}

export function markBatchSending(boardId: string, batch: string, keys: string[]): string[] {
  return changeComments(boardId, (c) => {
    const ids: string[] = [];
    for (const t of c.threads)
      for (const m of t.messages) {
        if (m.batch !== batch) continue;
        const again = keys.filter((k) => m.to?.includes(k) && !["delivered", "queued"].includes(m.delivery?.[k]?.status ?? ""));
        if (!again.length) continue;
        m.delivery = { ...(m.delivery ?? {}), ...Object.fromEntries(again.map((k) => [k, { status: "sending" as const, at: now() }])) };
        ids.push(m.id);
      }
    return ids;
  }).result;
}

// ---------------------------------------------------------------------------------------------
// Formatting & Delivering comments to YOUR OWN local agents (WS Bridge -> Direct CLI fallback)

const quote = (text: string) =>
  text
    .split("\n")
    .map((l) => `> ${l}`)
    .join("\n");

const short = (text: string, n = 220) => {
  const t = text.replace(/\s+/g, " ").trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
};

function authorFor(board: Board, m: CommentMessage, to: string): string {
  if (isHumanMessage(m)) return m.authorName || "The user";
  if (m.by === to) return "You";
  return board.agents?.[m.by]?.name ?? m.authorName ?? m.name ?? "Another agent";
}

export function messageFor(board: Board, thread: CommentThread, m: CommentMessage, to: string): string {
  const appName = process.env.SCREENSHOTTER_PRODUCT_NAME || process.env.SCREENSHOTTER_APP_NAME || "Glassine";
  const first = thread.messages[0]?.id === m.id;
  const who = authorFor(board, m, to);
  const where = `the board "${board.name}" (id ${board.id})`;
  const lines = [
    first ? `(From ${appName}) ${who} left a comment on ${where}, comment ${thread.id}:` : `(From ${appName}) ${who} replied on comment ${thread.id}, on ${where}:`,
    "",
    quote(m.text),
    "",
  ];
  const earlier = thread.messages.slice(0, thread.messages.findIndex((x) => x.id === m.id)).filter((x) => !x.pending).slice(-4);
  if (earlier.length) {
    lines.push("The thread before this:", ...earlier.map((x) => `- ${authorFor(board, x, to)}: ${short(x.text)}`), "");
  }
  lines.push(
    `It's on ${describeAnchor(board, thread.anchor)}.`,
    "",
    `Answer in the thread with MCP tool board_comment { board: "${board.id}", comment: "${thread.id}", reply: "…" }. If the comment asks for a change, make it on the board (board_read, board_edit, board_write_html), inspect it with board_screenshot, then reply saying what you changed.`,
  );
  return lines.join("\n");
}

export function batchMessageFor(board: Board, items: Array<{ thread: CommentThread; message: CommentMessage }>, to: string): string {
  const appName = process.env.SCREENSHOTTER_PRODUCT_NAME || process.env.SCREENSHOTTER_APP_NAME || "Glassine";
  const groups = new Map<string, { thread: CommentThread; messages: CommentMessage[] }>();
  for (const i of items) {
    const g = groups.get(i.thread.id) ?? groups.set(i.thread.id, { thread: i.thread, messages: [] }).get(i.thread.id)!;
    g.messages.push(i.message);
  }
  const list = [...groups.values()];
  const n = list.length;
  const lines = [
    `(From ${appName}) Comments sent to you on board "${board.name}" (id ${board.id}) — ${n === 1 ? "1 thread" : `${n} threads`} to handle:`,
    "",
  ];
  const indent = (text: string) => text.split("\n").map((l) => `   ${l}`);
  list.forEach(({ thread, messages }, k) => {
    const at = thread.messages.findIndex((x) => x.id === messages[0].id);
    const first = at === 0;
    lines.push(`${k + 1}. ${first ? "Comment" : "Reply on comment"} ${thread.id}, on ${describeAnchor(board, thread.anchor)}.`);
    const earlier = thread.messages.slice(0, Math.max(0, at)).filter((x) => !x.pending).slice(-4);
    if (earlier.length) lines.push("   The thread before it:", ...earlier.map((x) => `   - ${authorFor(board, x, to)}: ${short(x.text)}`));
    messages.forEach((m, j) => lines.push(...(j ? ["   >"] : []), ...indent(`${authorFor(board, m, to)}: ${m.text}`)));
    lines.push("");
  });
  const replies = list
    .slice(0, 2)
    .map(({ thread }) => `{ comment: "${thread.id}", reply: "…" }`)
    .join(", ");
  lines.push(
    `For each: make the requested change on the board (board_read, board_edit, board_write_html), check with board_screenshot, then reply in each thread with board_comment { board: "${board.id}", replies: [${replies}${n > 2 ? ", …" : ""}] }.`,
  );
  return lines.join("\n");
}

/**
 * Deliver a formatted prompt strictly to an ACTIVELY CONNECTED local agent over its singleton WS bridge.
 * Offline/disconnected agents are never targeted or silently spawned.
 */
async function sendToLocalAgent(
  board: Board,
  key: string,
  deliveryId: string,
  prompt: string,
  threads: Array<{ id: string; on: string; text: string }>,
): Promise<Delivery> {
  const at = now();
  const boardAgent = board.agents?.[key];
  // Strict per-connection targeting: never silently reroute to a different Claude Code / Codex process.
  const live = getBridgeAgent(key) ?? (boardAgent?.session ? getBridgeAgent(boardAgent.session) : null);
  if (!live) {
    return {
      status: "failed",
      error: "That agent doesn't have an active connection right now.",
      at,
    };
  }
  const res = await dispatchToBridgeAgent(live.connectionId, {
    deliveryId,
    boardId: board.id,
    boardName: board.name,
    prompt,
    threads,
  });
  if (res.status === "delivered") {
    return { status: "delivered", via: res.via, session: live.connectionId, at };
  }
  if (res.status === "queued") {
    return { status: "queued", via: "queue", session: live.connectionId, at };
  }
  return {
    status: "failed",
    error: res.error || "Couldn't reach that connected agent.",
    session: live.connectionId,
    at,
  };
}

export async function deliver(boardId: string, threadId: string, messageId: string, only?: string[]): Promise<void> {
  const thread = read(boardId).threads.find((t) => t.id === threadId);
  const m = thread?.messages.find((x) => x.id === messageId);
  if (!thread || !m?.to?.length) return;
  const keys = only?.length ? m.to.filter((k) => only.includes(k)) : m.to;
  if (!keys.length) return;
  const results: Record<string, Delivery> = {};
  try {
    const board = getBoard(boardId);
    for (const key of keys) {
      const prompt = messageFor(board, thread, m, key);
      results[key] = await sendToLocalAgent(board, key, `msg-${m.id}-${key}`, prompt, [
        { id: thread.id, on: describeAnchor(board, thread.anchor), text: m.text },
      ]);
    }
  } catch (e) {
    for (const key of keys) results[key] ??= { status: "failed", error: (e as Error).message, at: now() };
  }
  try {
    changeComments(boardId, (c) => {
      const t = c.threads.find((x) => x.id === threadId);
      const mm = t?.messages.find((x) => x.id === messageId);
      if (mm) mm.delivery = { ...(mm.delivery ?? {}), ...results };
    });
  } catch {}
}

export async function deliverBatch(boardId: string, batch: string, only?: { agents?: string[]; messages?: string[] }): Promise<void> {
  const items = read(boardId)
    .threads.flatMap((thread) =>
      thread.messages
        .filter((m) => m.batch === batch && (!only?.messages || only.messages.includes(m.id)))
        .map((message) => ({ thread, message })),
    )
    .sort((a, b) => a.message.createdAt.localeCompare(b.message.createdAt));
  const keys = [...new Set(items.flatMap((i) => i.message.to ?? []))].filter((k) => !only?.agents || only.agents.includes(k));
  if (!keys.length) return;
  const results: Record<string, Record<string, Delivery>> = {};
  const note = (key: string, d: Delivery) => {
    for (const i of items) if (i.message.to?.includes(key)) (results[i.message.id] ??= {})[key] ??= d;
  };
  try {
    const board = getBoard(boardId);
    for (const key of keys) {
      const mine = items.filter((i) => i.message.to?.includes(key));
      const prompt = mine.length === 1 ? messageFor(board, mine[0].thread, mine[0].message, key) : batchMessageFor(board, mine, key);
      const summary = mine.map((i) => ({ id: i.thread.id, on: describeAnchor(board, i.thread.anchor), text: i.message.text }));
      const delivery = await sendToLocalAgent(board, key, `batch-${batch}-${key}`, prompt, summary);
      note(key, delivery);
    }
  } catch (e) {
    for (const key of keys) note(key, { status: "failed", error: (e as Error).message, at: now() });
  }
  try {
    changeComments(boardId, (c) => {
      for (const t of c.threads)
        for (const m of t.messages) if (results[m.id]) m.delivery = { ...(m.delivery ?? {}), ...results[m.id] };
    });
  } catch {}
}

export function markSending(boardId: string, threadId: string, messageId: string, keys: string[]) {
  return changeComments(boardId, (c) => {
    const m = threadIn(c, threadId).messages.find((x) => x.id === messageId);
    if (!m) throw new Error("That reply isn't in the thread any more.");
    const want = keys.filter((k) => m.to?.includes(k));
    m.delivery = { ...(m.delivery ?? {}), ...Object.fromEntries(want.map((k) => [k, { status: "sending" as const, at: now() }])) };
    return want;
  }).result;
}

// ---------------------------------------------------------------------------------------------
// For agents: threads as an agent reads them

export function keysOf(board: Board, me: { key: string; session?: string }): Set<string> {
  const keys = new Set([me.key]);
  for (const a of Object.values(board.agents ?? {})) if (me.session && a.session === me.session) keys.add(a.key);
  return keys;
}

export function threadForAgent(board: Board, t: CommentThread, mine: Set<string>) {
  const whose = (m: CommentMessage) => (isHumanMessage(m) ? m.authorName || "user" : mine.has(m.by) ? "you" : board.agents?.[m.by]?.name ?? m.authorName ?? m.name ?? "another agent");
  const lastFromMe = [...t.messages].reverse().findIndex((m) => mine.has(m.by));
  const after = lastFromMe < 0 ? t.messages : t.messages.slice(t.messages.length - lastFromMe);
  return {
    comment: t.id,
    on: describeAnchor(board, t.anchor),
    anchor: { artboard: t.anchor.artboard, ...(t.anchor.layer ? { layer: t.anchor.layer } : {}), ...(t.anchor.rect ? { rect: t.anchor.rect, layers: t.anchor.layers } : {}) },
    ...(t.resolved ? { resolved: true } : {}),
    waitingOnYou: !t.resolved && after.some((m) => isHumanMessage(m) && (!m.to?.length || m.to.some((k) => mine.has(k)))),
    messages: t.messages.map((m) => ({
      id: m.id,
      from: whose(m),
      text: m.text,
      at: m.createdAt,
      ...(m.to?.length ? { to: m.to.map((k) => (mine.has(k) ? "you" : board.agents?.[k]?.name ?? k)) } : {}),
    })),
  };
}
