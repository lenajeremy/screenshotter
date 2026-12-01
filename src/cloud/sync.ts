/**
 * Live online board sync: keeps one WebSocket per open Personal or Team board against the
 * collaboration server, streams remote edits, cursors and synced comment updates to Studio UI
 * over local WebSocket (/studio-live) and SSE (/api/cloud/live/stream), mirrors them to the local
 * WAL cache for fast MCP calls, and durably queues & rebases offline Studio/MCP edits until acked.
 */
import { randomBytes } from "node:crypto";
import { copyFileSync, existsSync, watch, type FSWatcher } from "node:fs";
import type http from "node:http";
import { applySyncedCommentEvent, getComments, writeSyncedComments, type CommentMessage } from "../board/comments.js";
import { newId, type Board, type Op } from "../board/core.js";
import { rebaseAndApplyOps, type HlcStamp } from "../board/crdt.js";
import {
  SCRATCHPAD,
  appendPendingSync,
  applyRemoteOpsToDisk,
  commentsFile,
  drainSyncOutbox,
  getBoard,
  getSyncMeta,
  readPendingSync,
  setSyncMeta,
  syncDir,
  writePendingSync,
  writeSyncedBoard,
  type PendingSyncBatch,
} from "../board/store.js";
import { scheduleBoardThumb } from "../board/thumbs.js";
import {
  CloudError,
  authToken,
  cloudFetch,
  createCloudComment,
  fetchCloudBoard,
  fetchCloudComments,
  replyCloudComment,
  resolveCloudComment,
  rewriteOpsAssets,
  serverUrl,
  uploadLocalBoard,
  type BoardAccessInfo,
  type BoardShareSettings,
} from "./client.js";

export interface LivePeer {
  id: string;
  user: { id: string; name: string; email: string; image?: string | null };
  color: string;
  agent?: string;
  canEdit?: boolean;
}

export interface PeerPresence {
  page?: string;
  cursor?: { x: number; y: number } | null;
  selection?: string[];
  viewport?: { x: number; y: number; zoom: number; w?: number; h?: number };
  tool?: string;
}

type ConnectionStatus = "connecting" | "connected" | "reconnecting" | "offline";

interface OutboundBatch extends PendingSyncBatch {
  sent?: boolean;
  uploading?: boolean;
}

export type LiveEventListener = (event: Record<string, unknown>) => void;

interface LiveRoom {
  boardId: string;
  teamId: string | null;
  ownerId?: string | null;
  teamName?: string;
  role?: string;
  access?: BoardAccessInfo;
  share?: BoardShareSettings;
  baseUrl: string;
  syncedRev: number;
  status: ConnectionStatus;
  you: LivePeer | null;
  peers: Map<string, { peer: LivePeer; presence?: PeerPresence }>;
  ws: WebSocket | null;
  subscribers: Set<http.ServerResponse>;
  listeners: Set<LiveEventListener>;
  outbound: OutboundBatch[];
  lastPresence?: PeerPresence;
  reconnectTimer?: NodeJS.Timeout;
  idleTimer?: NodeJS.Timeout;
  outboxTimer?: NodeJS.Timeout;
  pingTimer?: NodeJS.Timeout;
  reconnectAttempt: number;
  closed: boolean;
  drainingOutbox: boolean;
}

const rooms = new Map<string, LiveRoom>();
const syncClientId = `studio-${randomBytes(4).toString("hex")}`;
let lastHlcTs = 0;
let lastHlcSeq = 0;

function nextHlc(): HlcStamp {
  const now = Date.now();
  if (now > lastHlcTs) {
    lastHlcTs = now;
    lastHlcSeq = 0;
  } else {
    lastHlcSeq += 1;
  }
  return { ts: lastHlcTs, seq: lastHlcSeq, client: syncClientId };
}

// Single shared fs.watch on .studio/boards/.sync/ so external MCP disk outbox writes flush instantly (~1ms)
// instead of burning CPU polling disk every 160ms.
let outboxWatcher: FSWatcher | null = null;
let outboxWatcherDir = "";

function ensureOutboxWatcher() {
  const dirPath = syncDir();
  if (outboxWatcher && outboxWatcherDir === dirPath) return;
  stopOutboxWatcher();
  try {
    outboxWatcherDir = dirPath;
    outboxWatcher = watch(dirPath, (_ev, filename) => {
      if (!filename) return;
      const m = /^([a-z0-9]{6,32})\.outbox\.jsonl$/.exec(String(filename));
      if (m) triggerOutboxDrain(m[1]);
    });
    outboxWatcher.on("error", () => stopOutboxWatcher());
    outboxWatcher.unref?.();
  } catch {
    outboxWatcher = null;
  }
}

function stopOutboxWatcher() {
  if (outboxWatcher) {
    try {
      outboxWatcher.close();
    } catch {}
    outboxWatcher = null;
    outboxWatcherDir = "";
  }
}

function hasSubscribers(room: LiveRoom): boolean {
  return room.subscribers.size > 0 || room.listeners.size > 0;
}

function emit(room: LiveRoom, event: Record<string, unknown>) {
  if (room.subscribers.size) {
    const payload = `data: ${JSON.stringify(event)}\n\n`;
    for (const res of [...room.subscribers]) {
      try {
        res.write(payload);
      } catch {
        room.subscribers.delete(res);
      }
    }
  }
  if (room.listeners.size) {
    for (const fn of [...room.listeners]) {
      try {
        fn(event);
      } catch {
        room.listeners.delete(fn);
      }
    }
  }
}

export function roomState(room: LiveRoom) {
  return {
    boardId: room.boardId,
    teamId: room.teamId,
    ownerId: room.ownerId ?? null,
    scope: room.teamId ? "team" : "personal",
    teamName: room.teamName,
    role: room.role,
    access: room.access,
    share: room.share,
    status: room.status,
    rev: room.syncedRev,
    pendingCount: room.outbound.length,
    you: room.you,
    peers: [...room.peers.values()].map((p) => ({ ...p.peer, presence: p.presence })),
  };
}

function toPersisted(batches: OutboundBatch[]): PendingSyncBatch[] {
  return batches.map(({ id, ops, agent, baseRev, hlc, createdAt }) => ({
    id,
    ops,
    ...(agent ? { agent } : {}),
    baseRev,
    hlc,
    createdAt,
  }));
}

/**
 * Rebase a list of unacknowledged local batches on top of an authoritative server `baseBoard`.
 * Returns the merged optimistic board plus the surviving rebased batches.
 */
function rebasePendingOntoBoard(
  baseBoard: Board,
  batches: OutboundBatch[],
  serverRev: number,
): { board: Board; surviving: OutboundBatch[] } {
  let cur = baseBoard;
  const surviving: OutboundBatch[] = [];
  for (const batch of batches) {
    try {
      const res = rebaseAndApplyOps(cur, batch.ops, { concurrent: true, recordClocks: false });
      if (!res.applied.length) continue;
      cur = { ...res.board, rev: cur.rev + 1, updatedAt: batch.createdAt || cur.updatedAt };
      surviving.push({
        ...batch,
        ops: res.applied,
        baseRev: serverRev,
        sent: false,
      });
    } catch {
      // Unrecoverable offline batch: drop cleanly so remaining edits still sync.
    }
  }
  return { board: cur, surviving };
}

/** Open an online board (Personal or Team): fetch snapshot + comments, rebase any offline edits, and connect live. */
export async function openCloudBoard(boardId: string, teamName?: string): Promise<{ board: Board; live: ReturnType<typeof roomState> }> {
  const existing = getSyncMeta(boardId);
  const pending = readPendingSync(boardId);
  const base = serverUrl();

  try {
    const fetched = await fetchCloudBoard(boardId);
    const name = teamName || existing?.teamName;
    const serverBoard: Board = { ...fetched.doc, id: fetched.id, name: fetched.name, rev: fetched.rev };
    setSyncMeta({
      boardId: fetched.id,
      teamId: fetched.teamId ?? null,
      ownerId: fetched.ownerId ?? null,
      scope: fetched.teamId ? "team" : "personal",
      teamName: name,
      serverUrl: base,
      syncedRev: fetched.rev,
    });

    let displayBoard = serverBoard;
    if (pending.length) {
      const rebased = rebasePendingOntoBoard(serverBoard, pending, fetched.rev);
      displayBoard = rebased.board;
      writePendingSync(fetched.id, toPersisted(rebased.surviving));
    }
    writeSyncedBoard(displayBoard);
    scheduleBoardThumb(fetched.id, 300);

    // Hydrate synced comments in the background so local MCP tools see them immediately.
    void fetchCloudComments(fetched.id)
      .then((c) => writeSyncedComments(fetched.id, c))
      .catch(() => undefined);

    const room = ensureRoom(fetched.id, fetched.teamId ?? null, fetched.ownerId ?? null, name, fetched.role, fetched.rev, fetched.access, fetched.share);
    // Sync room.outbound in case room was already alive in memory before openCloudBoard ran.
    if (pending.length) {
      room.outbound = readPendingSync(fetched.id).map((b) => ({ ...b, sent: false }));
      flushOutbound(room);
    }
    return { board: displayBoard, live: roomState(room) };
  } catch (e) {
    // Offline-first fallback: if the server is unreachable (network / 5xx) and we have a local cache, open locally!
    const isAuthOrGone = e instanceof CloudError && e.status > 0 && e.status < 500;
    if (isAuthOrGone || !existing) throw e;
    const localBoard = getBoard(boardId);
    const room = ensureRoom(
      existing.boardId,
      existing.teamId ?? null,
      existing.ownerId ?? null,
      teamName || existing.teamName,
      undefined,
      existing.syncedRev,
    );
    room.status = "offline";
    return { board: localBoard, live: roomState(room) };
  }
}

export const openTeamBoard = openCloudBoard;

type OnlineResult = { online: boolean; board?: Board; live?: ReturnType<typeof roomState> };
const goingOnline = new Map<string, Promise<OnlineResult>>();

/**
 * A board that's only on this Mac goes online when you open it in the Studio, signed in: a personal
 * board under the same id, with its files and comments, then live. Agents' own calls never do this,
 * so what they make stays on this Mac until you open it. The scratchpad stays local (everyone's has
 * the same id). Signed out or offline it stays local, and tries again the next time it's opened.
 */
export function bringBoardOnline(id: string): Promise<OnlineResult> {
  const had = goingOnline.get(id);
  if (had) return had;
  const run = (async (): Promise<OnlineResult> => {
    if (id === SCRATCHPAD || !authToken() || process.env.SCREENSHOTTER_NO_ACCOUNT === "1") return { online: false };
    if (!getSyncMeta(id)) {
      getBoard(id);
      const started = Date.now();
      const { rev } = await uploadLocalBoard(id);
      await copyCommentsUp(id);
      console.log(`[cloud] board ${id} is online (revision ${rev}, ${Date.now() - started} ms)`);
    }
    const room = ensureSyncedRoom(id);
    return { online: true, board: getBoard(id), live: room ? roomState(room) : undefined };
  })().finally(() => goingOnline.delete(id));
  goingOnline.set(id, run);
  return run;
}

/**
 * The board's comments, copied to its new online copy: same threads, agents' messages still theirs.
 * Opening an online board replaces its comments with the server's, so if the server won't take them
 * (commenting needs a paid plan) they're kept beside the board as <id>.local.json.
 */
async function copyCommentsUp(id: string) {
  const { threads } = getComments(id);
  if (!threads.length) return;
  const agentOf = (m: CommentMessage) => {
    const agent = m.authorKind ? m.authorKind === "agent" : m.by !== "person" && !m.authorUserId;
    if (!agent) return undefined;
    return { key: (m.agentKey || m.by || "agent").slice(0, 120), name: (m.authorName || m.name || "Agent").slice(0, 120), ...(m.agentKind ? { kind: m.agentKind.slice(0, 60) } : {}) };
  };
  try {
    for (const t of [...threads].sort((a, b) => a.createdAt.localeCompare(b.createdAt))) {
      const [first, ...replies] = t.messages.filter((m) => m.text?.trim());
      if (!first) continue;
      await createCloudComment(id, { id: t.id, anchor: t.anchor, text: first.text, mentions: first.mentions, agent: agentOf(first) });
      for (const m of replies) await replyCloudComment(id, t.id, { id: m.id, text: m.text, mentions: m.mentions, agent: agentOf(m) });
      if (t.resolved) await resolveCloudComment(id, t.id, true);
    }
    writeSyncedComments(id, await fetchCloudComments(id));
  } catch (e) {
    const file = commentsFile(id);
    if (existsSync(file)) copyFileSync(file, file.replace(/\.json$/, ".local.json"));
    console.error(`[cloud] board ${id}'s comments didn't all go online (kept in ${id}.local.json):`, (e as Error).message);
  }
}

/** Ensure a live WebSocket room exists for a synced board (Personal or Team). */
export function ensureSyncedRoom(boardId: string): LiveRoom | null {
  const existing = rooms.get(boardId);
  if (existing && !existing.closed) return existing;
  const meta = getSyncMeta(boardId);
  if (!meta) return null;
  // Even without authToken (or while offline), keep a room if there are pending edits or local cache so edits queue cleanly.
  if (!authToken() && !readPendingSync(boardId).length) return null;
  return ensureRoom(meta.boardId, meta.teamId ?? null, meta.ownerId ?? null, meta.teamName, undefined, meta.syncedRev);
}

function ensureRoom(
  boardId: string,
  teamId: string | null,
  ownerId: string | null,
  teamName: string | undefined,
  role: string | undefined,
  syncedRev: number,
  access?: BoardAccessInfo,
  share?: BoardShareSettings,
): LiveRoom {
  const had = rooms.get(boardId);
  if (had && !had.closed) {
    if (teamName) had.teamName = teamName;
    if (role) had.role = role;
    if (access) had.access = access;
    if (share) had.share = share;
    if (had.idleTimer) {
      clearTimeout(had.idleTimer);
      had.idleTimer = undefined;
    }
    return had;
  }
  const persisted = readPendingSync(boardId);
  const room: LiveRoom = {
    boardId,
    teamId,
    ownerId,
    teamName,
    role,
    access,
    share,
    baseUrl: serverUrl(),
    syncedRev,
    status: "connecting",
    you: null,
    peers: new Map(),
    ws: null,
    subscribers: new Set(),
    listeners: new Set(),
    outbound: persisted.map((b) => ({ ...b, sent: false })),
    reconnectAttempt: 0,
    closed: false,
    drainingOutbox: false,
  };
  rooms.set(boardId, room);
  ensureOutboxWatcher();
  // Calm 2000ms fallback sweep (primary MCP outbox drain is instant via /agent-bridge push + fs.watch).
  room.outboxTimer = setInterval(() => void drainOutbox(room), 2000);
  room.outboxTimer.unref?.();
  room.pingTimer = setInterval(() => {
    for (const res of [...room.subscribers]) {
      try {
        res.write(": keepalive\n\n");
      } catch {
        room.subscribers.delete(res);
      }
    }
    if (room.ws && room.ws.readyState === WebSocket.OPEN) {
      try {
        room.ws.send(JSON.stringify({ t: "ping" }));
      } catch {}
    }
  }, 20_000);
  room.pingTimer.unref?.();
  void drainOutbox(room);
  void connectRoom(room);
  return room;
}

async function connectRoom(room: LiveRoom) {
  if (room.closed) return;
  const tok = authToken();
  if (!tok) {
    room.status = "offline";
    emit(room, { t: "status", status: room.status, pendingCount: room.outbound.length });
    return;
  }
  room.status = room.reconnectAttempt > 0 ? "reconnecting" : "connecting";
  emit(room, { t: "status", status: room.status, pendingCount: room.outbound.length });

  try {
    const { ticket } = await cloudFetch<{ ticket: string }>("/api/live/ticket", {
      method: "POST",
      body: { board: room.boardId },
      token: tok,
      base: room.baseUrl,
    });
    if (room.closed) return;
    const wsBase = room.baseUrl.replace(/^http/i, "ws");
    const wsUrl = `${wsBase}/live?board=${encodeURIComponent(room.boardId)}&since=${room.syncedRev}&ticket=${encodeURIComponent(ticket)}`;
    const ws = new WebSocket(wsUrl);
    room.ws = ws;

    ws.addEventListener("open", () => {
      if (room.ws !== ws || room.closed) return;
      room.reconnectAttempt = 0;
    });

    ws.addEventListener("message", (ev) => {
      if (room.ws !== ws || room.closed) return;
      let msg: any;
      try {
        msg = JSON.parse(String(ev.data));
      } catch {
        return;
      }
      void handleServerMessage(room, msg);
    });

    ws.addEventListener("close", () => {
      if (room.ws !== ws) return;
      room.ws = null;
      for (const b of room.outbound) b.sent = false;
      if (!room.closed) scheduleReconnect(room);
    });

    ws.addEventListener("error", () => {});
  } catch {
    if (!room.closed) scheduleReconnect(room);
  }
}

function scheduleReconnect(room: LiveRoom) {
  if (room.closed || room.reconnectTimer) return;
  room.status = room.reconnectAttempt >= 2 ? "offline" : "reconnecting";
  emit(room, { t: "status", status: room.status, pendingCount: room.outbound.length });
  const delay = Math.min(15_000, 1000 * 2 ** Math.min(room.reconnectAttempt, 4));
  room.reconnectAttempt += 1;
  room.reconnectTimer = setTimeout(() => {
    room.reconnectTimer = undefined;
    void connectRoom(room);
  }, delay);
  room.reconnectTimer.unref?.();
}

function syncMetaOf(room: LiveRoom) {
  return {
    boardId: room.boardId,
    teamId: room.teamId,
    ownerId: room.ownerId ?? null,
    scope: (room.teamId ? "team" : "personal") as "personal" | "team",
    teamName: room.teamName,
    serverUrl: room.baseUrl,
    syncedRev: room.syncedRev,
  };
}

async function handleServerMessage(room: LiveRoom, msg: any) {
  switch (msg.t) {
    case "welcome": {
      room.status = "connected";
      room.you = msg.you ?? null;
      room.peers.clear();
      for (const p of msg.peers ?? []) room.peers.set(p.id, { peer: p });

      if (msg.doc) {
        const serverDoc: Board = { ...msg.doc, id: room.boardId, rev: msg.rev };
        room.syncedRev = msg.rev;
        setSyncMeta(syncMetaOf(room));
        let finalDoc = serverDoc;
        if (room.outbound.length) {
          const rebased = rebasePendingOntoBoard(serverDoc, room.outbound, msg.rev);
          finalDoc = rebased.board;
          room.outbound = rebased.surviving;
          writePendingSync(room.boardId, toPersisted(room.outbound));
        }
        writeSyncedBoard(finalDoc);
        emit(room, { t: "welcome", ...roomState(room), board: finalDoc });
      } else if (Array.isArray(msg.changes) && msg.changes.length) {
        let board: Board | null = null;
        try {
          for (const ch of msg.changes) {
            board = applyRemoteOpsToDisk(room.boardId, ch.ops, ch.rev);
            room.syncedRev = ch.rev;
          }
          setSyncMeta(syncMetaOf(room));
          emit(room, { t: "welcome", ...roomState(room), ...(board ? { board } : {}) });
        } catch {
          await resyncFromServer(room);
        }
      } else {
        room.syncedRev = msg.rev ?? room.syncedRev;
        setSyncMeta(syncMetaOf(room));
        emit(room, { t: "welcome", ...roomState(room) });
      }
      if (room.lastPresence) sendLivePresence(room.boardId, room.lastPresence);
      void flushOutbound(room);
      break;
    }
    case "ops": {
      try {
        const board = applyRemoteOpsToDisk(room.boardId, msg.ops, msg.rev);
        room.syncedRev = msg.rev;
        setSyncMeta(syncMetaOf(room));
        scheduleBoardThumb(room.boardId, 1200);
        emit(room, { t: "ops", rev: msg.rev, ops: msg.ops, by: msg.by, agent: msg.agent, updatedAt: board.updatedAt });
      } catch {
        await resyncFromServer(room);
      }
      break;
    }
    case "comments": {
      try {
        applySyncedCommentEvent(room.boardId, msg);
      } catch {}
      emit(room, msg);
      break;
    }
    case "ack": {
      const idx = room.outbound.findIndex((b) => b.id === msg.id);
      const acked = idx >= 0 ? room.outbound[idx] : undefined;
      if (idx >= 0) {
        room.outbound.splice(idx, 1);
        writePendingSync(room.boardId, toPersisted(room.outbound));
      }
      if (typeof msg.rev === "number" && msg.rev > room.syncedRev) {
        room.syncedRev = msg.rev;
        setSyncMeta(syncMetaOf(room));
      }
      // If the server resolved a concurrent conflict (rebased or reordered), converge local disk with winning ops.
      if (Array.isArray(msg.ops) && msg.ops.length) {
        try {
          applyRemoteOpsToDisk(room.boardId, msg.ops, msg.rev ?? room.syncedRev);
        } catch {}
      }
      emit(room, {
        t: "ack",
        id: msg.id,
        rev: msg.rev,
        ...(acked?.agent ? { agent: acked.agent } : {}),
        ...(msg.rebased ? { rebased: true } : {}),
        ...(Array.isArray(msg.ops) ? { ops: msg.ops } : {}),
        pendingCount: room.outbound.length,
      });
      void flushOutbound(room);
      break;
    }
    case "reject": {
      const idx = room.outbound.findIndex((b) => b.id === msg.id);
      if (idx >= 0) {
        room.outbound.splice(idx, 1);
        writePendingSync(room.boardId, toPersisted(room.outbound));
      }
      await resyncFromServer(room, msg.reason || "A change conflicted with another edit.");
      break;
    }
    case "joined": {
      if (msg.peer) {
        room.peers.set(msg.peer.id, { peer: msg.peer });
        emit(room, { t: "joined", peer: msg.peer });
      }
      break;
    }
    case "left": {
      if (msg.peer) {
        room.peers.delete(msg.peer);
        emit(room, { t: "left", peer: msg.peer });
      }
      break;
    }
    case "presence": {
      if (msg.peer && msg.p) {
        const entry = room.peers.get(msg.peer);
        if (entry) entry.presence = msg.p;
        emit(room, { t: "presence", peer: msg.peer, p: msg.p });
      }
      break;
    }
    case "resync": {
      await resyncFromServer(room);
      break;
    }
  }
}

async function resyncFromServer(room: LiveRoom, rejectReason?: string) {
  try {
    const fetched = await fetchCloudBoard(room.boardId);
    const serverBoard: Board = { ...fetched.doc, id: fetched.id, name: fetched.name, rev: fetched.rev };
    room.syncedRev = fetched.rev;
    if (fetched.access) room.access = fetched.access;
    if (fetched.share) room.share = fetched.share;
    setSyncMeta(syncMetaOf(room));

    let displayBoard = serverBoard;
    if (room.outbound.length) {
      const rebased = rebasePendingOntoBoard(serverBoard, room.outbound, fetched.rev);
      displayBoard = rebased.board;
      room.outbound = rebased.surviving;
      writePendingSync(room.boardId, toPersisted(room.outbound));
    }
    writeSyncedBoard(displayBoard);
    emit(room, { t: rejectReason ? "reject" : "sync", reason: rejectReason, rev: fetched.rev, board: displayBoard, pendingCount: room.outbound.length });
    if (room.outbound.length) void flushOutbound(room);
  } catch {}
}

async function flushOutbound(room: LiveRoom) {
  if (!room.ws || room.ws.readyState !== WebSocket.OPEN) return;
  // Strict FIFO: never let a later batch (e.g. moving an imported artboard) leapfrog an earlier
  // batch that is still uploading its assets.
  for (;;) {
    const batch = room.outbound.find((b) => !b.sent);
    if (!batch || batch.uploading) return;
    batch.uploading = true;
    try {
      // Rewrite any local file references lazily right before sending (supports offline image pastes & imports).
      const rewritten = await rewriteOpsAssets({ teamId: room.teamId, boardId: room.boardId }, batch.ops);
      batch.ops = rewritten;
    } catch {
      // Still offline or asset upload failed temporarily — retry on next reconnect/flush.
      batch.uploading = false;
      return;
    }
    batch.uploading = false;
    if (!room.ws || room.ws.readyState !== WebSocket.OPEN || !room.outbound.includes(batch)) return;
    batch.sent = true;
    try {
      room.ws.send(
        JSON.stringify({
          t: "ops",
          id: batch.id,
          ops: batch.ops,
          baseRev: batch.baseRev,
          hlc: batch.hlc,
          ...(batch.agent ? { agent: batch.agent } : {}),
        }),
      );
    } catch {
      batch.sent = false;
      return;
    }
  }
}

/** Push operations made in Studio (or by a local MCP agent) durably to disk & live to the collaboration server. */
export async function pushSyncedOps(boardId: string, ops: Op[], agent?: string): Promise<void> {
  const clean = ops.filter((o) => o.op !== "working" && o.op !== "agent");
  if (!clean.length) return;
  const meta = getSyncMeta(boardId);
  if (!meta) return;
  const room = ensureSyncedRoom(boardId);

  // Enqueue synchronously BEFORE any async asset upload so follow-up edits (e.g. dragging a
  // freshly imported site) can never overtake the batch that added the layers.
  const batch: OutboundBatch = {
    id: newId(10),
    ops: clean,
    ...(agent ? { agent } : {}),
    baseRev: room ? room.syncedRev : meta.syncedRev,
    hlc: nextHlc(),
    createdAt: new Date().toISOString(),
  };

  // Persist durably BEFORE sending over the socket so edits survive disconnects & restarts.
  appendPendingSync(boardId, toPersisted([batch])[0]);
  if (room) {
    room.outbound.push(batch);
    emit(room, { t: "status", status: room.status, pendingCount: room.outbound.length });
    void flushOutbound(room);
  }
}

export const pushTeamOps = pushSyncedOps;

/**
 * Until the server has every edit made so far to an online board, agents' ones on disk included
 * (or `timeoutMs` passes, e.g. offline): a version the server saves next is then of what the
 * person sees. True when nothing is left to send.
 */
export async function settleBoardSync(boardId: string, timeoutMs = 5000): Promise<boolean> {
  const room = rooms.get(boardId) ?? ensureSyncedRoom(boardId);
  if (!room || room.closed) return false;
  const end = Date.now() + timeoutMs;
  const pause = () => new Promise((r) => setTimeout(r, 40));
  while (room.drainingOutbox && Date.now() < end) await pause();
  await drainOutbox(room);
  void flushOutbound(room);
  while (room.outbound.length && Date.now() < end) await pause();
  return room.outbound.length === 0;
}

/** Immediately trigger an outbox drain for a board (called by /agent-bridge push & fs.watch). */
export function triggerOutboxDrain(boardId: string): void {
  const room = rooms.get(boardId) ?? ensureSyncedRoom(boardId);
  if (room && !room.closed) void drainOutbox(room);
}

/** Drain operations written to disk by external MCP agents and forward them live. */
async function drainOutbox(room: LiveRoom) {
  if (room.drainingOutbox || room.closed) return;
  room.drainingOutbox = true;
  try {
    const entries = drainSyncOutbox(room.boardId);
    for (const e of entries) {
      // Push to any open Studio UI tab immediately as well (deduped by rev if /agent-bridge already delivered it),
      // so a fast cloud `ack` can never advance the UI's rev past unapplied agent ops.
      let rev = e.rev;
      if (typeof rev !== "number") {
        try {
          rev = getBoard(room.boardId).rev;
        } catch {}
      }
      emit(room, {
        t: "mcp_ops",
        boardId: room.boardId,
        ...(typeof rev === "number" ? { rev } : {}),
        ops: e.ops,
        onlyWorking: false,
        ...(e.agent ? { agent: e.agent } : {}),
      });
      await pushSyncedOps(room.boardId, e.ops, e.agent);
    }
  } catch {
  } finally {
    room.drainingOutbox = false;
  }
}

export function sendLivePresence(boardId: string, p: PeerPresence): void {
  const room = rooms.get(boardId);
  if (!room || room.closed) return;
  room.lastPresence = p;
  if (room.ws && room.ws.readyState === WebSocket.OPEN) {
    try {
      room.ws.send(JSON.stringify({ t: "presence", p }));
    } catch {}
  }
}

function scheduleIdleClose(room: LiveRoom) {
  if (hasSubscribers(room) || room.closed || room.idleTimer) return;
  room.idleTimer = setTimeout(() => {
    room.idleTimer = undefined;
    // Keep the room open while un-acked offline edits are actively trying to flush.
    if (!hasSubscribers(room) && !room.outbound.length) closeLiveRoom(room.boardId);
  }, 60_000);
  room.idleTimer.unref?.();
}

/** Subscribe a Studio UI tab to live updates via local WebSocket (/studio-live). Returns unsubscribe fn or null if board is local-only. */
export function subscribeLiveEvents(boardId: string, onEvent: LiveEventListener): (() => void) | null {
  const room = ensureSyncedRoom(boardId);
  if (!room) return null;
  if (room.idleTimer) {
    clearTimeout(room.idleTimer);
    room.idleTimer = undefined;
  }
  room.listeners.add(onEvent);
  try {
    onEvent({ t: "state", ...roomState(room) });
  } catch {
    room.listeners.delete(onEvent);
  }
  return () => {
    room.listeners.delete(onEvent);
    scheduleIdleClose(room);
  };
}

/** Subscribe a Studio UI tab to live updates for a synced board (Personal or Team) over SSE (backwards-compatible). */
export function subscribeLive(boardId: string, res: http.ServerResponse): boolean {
  const room = ensureSyncedRoom(boardId);
  if (!room) return false;
  if (room.idleTimer) {
    clearTimeout(room.idleTimer);
    room.idleTimer = undefined;
  }
  res.writeHead(200, {
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
  });
  room.subscribers.add(res);
  res.write(`data: ${JSON.stringify({ t: "state", ...roomState(room) })}\n\n`);
  res.on("close", () => {
    room.subscribers.delete(res);
    scheduleIdleClose(room);
  });
  return true;
}

export function closeLiveRoom(boardId: string): void {
  const room = rooms.get(boardId);
  if (!room) return;
  room.closed = true;
  rooms.delete(boardId);
  if (room.reconnectTimer) clearTimeout(room.reconnectTimer);
  if (room.idleTimer) clearTimeout(room.idleTimer);
  if (room.outboxTimer) clearInterval(room.outboxTimer);
  if (room.pingTimer) clearInterval(room.pingTimer);
  for (const res of room.subscribers) {
    try {
      res.end();
    } catch {}
  }
  room.subscribers.clear();
  room.listeners.clear();
  try {
    room.ws?.close(1000, "closed");
  } catch {}
  if (!rooms.size) stopOutboxWatcher();
}

export function closeAllLiveRooms(): void {
  for (const id of [...rooms.keys()]) closeLiveRoom(id);
  stopOutboxWatcher();
}
