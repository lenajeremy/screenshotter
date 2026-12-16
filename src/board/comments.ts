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
import {
  addReply,
  cleanText,
  describeAnchor,
  isHumanMessage,
  newMessage,
  newThread,
  normalizeSyncedThread,
  now,
  threadIn,
  type AnchorInput,
  type BoardComments,
  type CommentMessage,
  type CommentThread,
  type Delivery,
  type Post,
} from "./comment-threads.js";
import { newId, type Board, type BoardAgent } from "./core.js";
import { changeBoard, commentsFile, getBoard, validBoardId, withFileLock } from "./store.js";

export { anchorFor, describeAnchor, isHumanMessage, keysOf, sentOnly, threadForAgent } from "./comment-threads.js";
export type { AnchorInput, BoardComments, CommentAnchor, CommentMessage, CommentThread, Delivery, DeliveryStatus, Post } from "./comment-threads.js";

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

/** Only agents with an active local WebSocket bridge connection may be tagged or dispatched to. */
const activeAgentKeys = (keys: string[] | undefined) =>
  [...new Set(keys ?? [])].filter((k) => Boolean(getBridgeAgent(k)));

export function startThread(boardId: string, anchor: AnchorInput, p: Post) {
  const board = getBoard(boardId);
  // Human-first: only attach `to` if the caller explicitly specified agent targets (never auto-force an agent).
  const thread = newThread(board, anchor, newMessage(p, activeAgentKeys), p);
  const { comments } = changeComments(boardId, (c) => c.threads.push(thread));
  return { thread, message: thread.messages[0], rev: comments.rev };
}

export function reply(boardId: string, threadId: string, p: Post) {
  getBoard(boardId);
  threadIn(read(boardId), threadId);
  const m = newMessage(p, activeAgentKeys);
  const { comments, result } = changeComments(boardId, (c) => addReply(c, threadId, m));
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
