/**
 * Live online board sync: keeps one WebSocket per open Personal or Team board against the
 * collaboration server, streams remote edits, cursors and synced comment updates to Studio UI
 * over SSE, mirrors them to the hidden local cache for fast local MCP calls, and pushes local
 * Studio & MCP edits back up live.
 */
import type http from "node:http";
import { applySyncedCommentEvent, writeSyncedComments } from "../board/comments.js";
import { newId, type Board, type Op } from "../board/core.js";
import { applyRemoteOpsToDisk, drainSyncOutbox, getSyncMeta, setSyncMeta, writeSyncedBoard } from "../board/store.js";
import { scheduleBoardThumb } from "../board/thumbs.js";
import { authToken, cloudFetch, fetchCloudBoard, fetchCloudComments, rewriteOpsAssets, serverUrl, type BoardAccessInfo, type BoardShareSettings } from "./client.js";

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

interface OutboundBatch {
  id: string;
  ops: Op[];
  agent?: string;
  sent?: boolean;
}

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

function emit(room: LiveRoom, event: Record<string, unknown>) {
  const payload = `data: ${JSON.stringify(event)}\n\n`;
  for (const res of [...room.subscribers]) {
    try {
      res.write(payload);
    } catch {
      room.subscribers.delete(res);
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
    you: room.you,
    peers: [...room.peers.values()].map((p) => ({ ...p.peer, presence: p.presence })),
  };
}

/** Open an online board (Personal or Team): fetch snapshot + comments, cache locally for MCP, and connect live. */
export async function openCloudBoard(boardId: string, teamName?: string): Promise<{ board: Board; live: ReturnType<typeof roomState> }> {
  const fetched = await fetchCloudBoard(boardId);
  const existing = getSyncMeta(boardId);
  const name = teamName || existing?.teamName;
  const base = serverUrl();
  const board: Board = { ...fetched.doc, id: fetched.id, name: fetched.name, rev: fetched.rev };
  setSyncMeta({
    boardId: fetched.id,
    teamId: fetched.teamId ?? null,
    ownerId: fetched.ownerId ?? null,
    scope: fetched.teamId ? "team" : "personal",
    teamName: name,
    serverUrl: base,
    syncedRev: fetched.rev,
  });
  writeSyncedBoard(board);
  scheduleBoardThumb(fetched.id, 300);

  // Hydrate synced comments in the background so local MCP tools see them immediately.
  void fetchCloudComments(fetched.id)
    .then((c) => writeSyncedComments(fetched.id, c))
    .catch(() => undefined);

  const room = ensureRoom(fetched.id, fetched.teamId ?? null, fetched.ownerId ?? null, name, fetched.role, fetched.rev, fetched.access, fetched.share);
  return { board, live: roomState(room) };
}

export const openTeamBoard = openCloudBoard;

/** Ensure a live WebSocket room exists for a synced board (Personal or Team). */
export function ensureSyncedRoom(boardId: string): LiveRoom | null {
  const existing = rooms.get(boardId);
  if (existing && !existing.closed) return existing;
  const meta = getSyncMeta(boardId);
  if (!meta || !authToken()) return null;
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
    outbound: [],
    reconnectAttempt: 0,
    closed: false,
    drainingOutbox: false,
  };
  rooms.set(boardId, room);
  room.outboxTimer = setInterval(() => void drainOutbox(room), 160);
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
  void connectRoom(room);
  return room;
}

async function connectRoom(room: LiveRoom) {
  if (room.closed) return;
  const tok = authToken();
  if (!tok) {
    room.status = "offline";
    emit(room, { t: "status", status: room.status });
    return;
  }
  room.status = room.reconnectAttempt > 0 ? "reconnecting" : "connecting";
  emit(room, { t: "status", status: room.status });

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
  room.status = "reconnecting";
  emit(room, { t: "status", status: room.status });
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
        const doc: Board = { ...msg.doc, id: room.boardId, rev: msg.rev };
        room.syncedRev = msg.rev;
        setSyncMeta(syncMetaOf(room));
        writeSyncedBoard(doc);
        emit(room, { t: "welcome", ...roomState(room), board: doc });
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
      flushOutbound(room);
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
      if (idx >= 0) room.outbound.splice(idx, 1);
      if (typeof msg.rev === "number" && msg.rev > room.syncedRev) {
        room.syncedRev = msg.rev;
        setSyncMeta(syncMetaOf(room));
      }
      emit(room, { t: "ack", id: msg.id, rev: msg.rev });
      flushOutbound(room);
      break;
    }
    case "reject": {
      const idx = room.outbound.findIndex((b) => b.id === msg.id);
      if (idx >= 0) room.outbound.splice(idx, 1);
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
    const board: Board = { ...fetched.doc, id: fetched.id, name: fetched.name, rev: fetched.rev };
    room.syncedRev = fetched.rev;
    if (fetched.access) room.access = fetched.access;
    if (fetched.share) room.share = fetched.share;
    setSyncMeta(syncMetaOf(room));
    writeSyncedBoard(board);
    emit(room, { t: rejectReason ? "reject" : "sync", reason: rejectReason, rev: fetched.rev, board });
  } catch {}
}

function flushOutbound(room: LiveRoom) {
  if (!room.ws || room.ws.readyState !== WebSocket.OPEN) return;
  for (const batch of room.outbound) {
    if (batch.sent) continue;
    batch.sent = true;
    try {
      room.ws.send(JSON.stringify({ t: "ops", id: batch.id, ops: batch.ops, ...(batch.agent ? { agent: batch.agent } : {}) }));
    } catch {
      batch.sent = false;
      break;
    }
  }
}

/** Push operations made in Studio (or by a local MCP agent) up to the collaboration server. */
export async function pushSyncedOps(boardId: string, ops: Op[], agent?: string): Promise<void> {
  const clean = ops.filter((o) => o.op !== "working" && o.op !== "agent");
  if (!clean.length) return;
  const room = ensureSyncedRoom(boardId);
  if (!room) return;
  const rewritten = await rewriteOpsAssets({ teamId: room.teamId, boardId: room.boardId }, clean);
  room.outbound.push({ id: newId(10), ops: rewritten, ...(agent ? { agent } : {}) });
  flushOutbound(room);
}

export const pushTeamOps = pushSyncedOps;

/** Drain operations written to disk by external MCP agents and forward them live. */
async function drainOutbox(room: LiveRoom) {
  if (room.drainingOutbox || room.closed) return;
  room.drainingOutbox = true;
  try {
    const entries = drainSyncOutbox(room.boardId);
    for (const e of entries) {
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

/** Subscribe a Studio UI tab to live updates for a synced board (Personal or Team) over SSE. */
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
    if (!room.subscribers.size && !room.closed) {
      room.idleTimer = setTimeout(() => {
        if (!room.subscribers.size) closeLiveRoom(boardId);
      }, 60_000);
      room.idleTimer.unref?.();
    }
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
  try {
    room.ws?.close(1000, "closed");
  } catch {}
}

export function closeAllLiveRooms(): void {
  for (const id of [...rooms.keys()]) closeLiveRoom(id);
}
