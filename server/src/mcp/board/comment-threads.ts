// Copied from src/board/comment-threads.ts by server/scripts/shared.mjs: change it there.
/**
 * Comment threads themselves: what they're made of, what they're pinned to, and how an agent reads
 * them. Nothing here keeps them: the app does on disk (comments.ts), and Glassine's server in
 * Postgres (server/src/mcp/board/comments.ts).
 */
import { newId, pageOf, plainText, rootOf, round, subtree, type Board } from "./core.js";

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

/** A thread as the server sends it, keeping what only this computer knows about it (`prev`). */
export function normalizeSyncedThread(raw: any, prev?: CommentThread): CommentThread {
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

export const threadIn = (c: BoardComments, id: string) => {
  const t = c.threads.find((x) => x.id === id);
  if (!t) throw new Error(`There's no comment ${id} on this board (it may have been deleted). board_comments lists them.`);
  return t;
};

export const cleanText = (text: unknown) => {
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
/** The time, never the same twice, so messages keep their order. */
export const now = () => {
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

/** A message as it's kept. `to`: which of the agents it names are connected (agents' own messages go to nobody). */
export function newMessage(p: Post, connected: (keys: string[] | undefined) => string[] = () => []): CommentMessage {
  const at = now();
  const human = p.authorKind ? p.authorKind === "user" : p.by === "person";
  const to = human ? connected(p.to) : [];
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

/** A new thread on a layer or a region, with its first message. */
export function newThread(board: Board, anchor: AnchorInput, m: CommentMessage, p: Post): CommentThread {
  const at = m.createdAt;
  return {
    id: newId(10),
    anchor: anchorFor(board, anchor),
    ...(p.authorUserId ? { createdBy: p.authorUserId } : {}),
    ...(p.authorName ? { createdByName: p.authorName } : {}),
    ...(p.authorEmail ? { createdByEmail: p.authorEmail } : {}),
    ...(p.authorImage ? { createdByImage: p.authorImage } : {}),
    messages: [m],
    createdAt: at,
    updatedAt: at,
  };
}

/** Put an answer in its thread; a resolved one opens again. */
export function addReply(c: BoardComments, threadId: string, m: CommentMessage): CommentThread {
  const t = threadIn(c, threadId);
  t.messages.push(m);
  t.updatedAt = m.createdAt;
  delete t.resolved;
  return t;
}

export function sentOnly(c: BoardComments): BoardComments {
  return { ...c, threads: c.threads.map((t) => ({ ...t, messages: t.messages.filter((m) => !m.pending) })).filter((t) => t.messages.length) };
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
