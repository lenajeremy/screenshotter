/**
 * Live boards over WebSockets: one room per open Personal or Team board.
 *
 * Editors send board operations (`t: "ops"`), applied serially in revision order and broadcast to
 * everyone in the room. Signed-in viewers on shared boards can join to receive live edits, live
 * cursors (`t: "presence"`), and live comment updates (`t: "comments"`), while `t: "ops"` is
 * rejected for read-only viewers.
 *
 * Agents that reach a board over MCP (/mcp: ChatGPT, Claude) take a seat here too, without a
 * connection of their own (`seat`): their changes go the same way, and people see them at work.
 *
 * Connect to /live?board=ID[&since=REV] with an Authorization: Bearer header (desktop engine),
 * or with ?ticket= from POST /api/live/ticket (browser).
 */
import { randomBytes } from "node:crypto";
import type http from "node:http";
import type { Duplex } from "node:stream";
import type pg from "pg";
import { WebSocket, WebSocketServer } from "ws";
import type { Auth } from "./auth.js";
import { HttpError, sessionOf, type Session } from "./boards.js";
import { AccessError, accessForBoard } from "./entitlements.js";
import { applyOps, type Board, type Op } from "./shared/core.js";
import { normalizeStamp, rebaseAndApplyOps, type PropertyClockMap } from "./shared/crdt.js";
import { context, ROOT_CONTEXT, type Span } from "@opentelemetry/api";
import { measure, traced, untraced, watchLive } from "./telemetry.js";

/** Server → client. */
export type Down =
  | { t: "welcome"; board: string; rev: number; canEdit: boolean; you: Peer; peers: Peer[]; doc?: Board; changes?: Change[] }
  | { t: "ops"; rev: number; ops: Op[]; by: string; agent?: string }
  | { t: "ack"; id: string; rev: number; rebased?: boolean; ops?: Op[] }
  | { t: "reject"; id: string; rev: number; reason: string }
  | { t: "joined"; peer: Peer }
  | { t: "left"; peer: string }
  | { t: "presence"; peer: string; p: Presence }
  | { t: "comments"; action: string; rev: number; thread?: unknown; message?: unknown; threadId?: string }
  | { t: "resync"; reason: string }
  | { t: "error"; reason: string };
/** Client → server. */
export type Up =
  | { t: "ops"; id: string; ops: Op[]; agent?: string; baseRev?: number; hlc?: { ts?: number; seq?: number; client?: string } }
  | { t: "presence"; p: Presence }
  | { t: "ping" };

export interface Peer {
  /** This connection (one person can have the board open twice). */
  id: string;
  user: { id: string; name: string; email: string; image?: string | null };
  color: string;
  agent?: string;
  canEdit?: boolean;
}
export interface Presence {
  page?: string;
  cursor?: { x: number; y: number } | null;
  selection?: string[];
  viewport?: { x: number; y: number; zoom: number; w?: number; h?: number };
  tool?: string;
}
export interface Change {
  rev: number;
  ops: Op[];
  by: string;
  agent?: string;
}

interface Client {
  /** None for an agent seated by the server itself (see `seat`). */
  ws?: WebSocket;
  peer: Peer;
  canEdit: boolean;
  presence?: Presence;
  alive: boolean;
}
interface Room {
  id: string;
  teamId: string | null;
  ownerId: string | null;
  doc: Board;
  rev: number;
  savedRev: number;
  clients: Set<Client>;
  /** Lightweight `board_changes` inserts stay strictly ordered per room. */
  changeQueue: Promise<void>;
  /** Full-board JSONB snapshots run off the hot op-relay & join path so multi-MB writes never stall live edits. */
  snapshotInFlight: Promise<void> | null;
  snapshotDirty: boolean;
  /** Per-property Last-Write-Wins clock map for surgical concurrent edit merging. */
  clocks: PropertyClockMap;
  /** Node IDs deleted during this room session (enables remove-wins over stale concurrent edits). */
  deletedNodes: Set<string>;
  /** Bounded recent batch ID map for idempotent ack on duplicate retries after reconnect. */
  seenBatchIds: Map<string, { rev: number; rebased?: boolean; ops?: Op[] }>;
  saveTimer?: NodeJS.Timeout;
  closeTimer?: NodeJS.Timeout;
  broken?: boolean;
  replacing?: boolean;
}

const COLORS = ["#e5484d", "#f76b15", "#ffb224", "#46a758", "#12a594", "#0090ff", "#3e63dd", "#8e4ec6", "#d6409f", "#ab4aba"];
const colorOf = (s: string) => COLORS[[...s].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7) % COLORS.length];
const MAX_OPS = 5000;
const MAX_SEEN_BATCHES = 500;
const MAX_CLOCK_ENTRIES = 50_000;
const SNAPSHOT_EVERY_MS = 2000;
const CLOSE_AFTER_MS = 30_000;
/** How long an agent on the server keeps its seat after its last step, so people don't see it come and go. */
const SEAT_IDLE_MS = 120_000;

/** An agent's place on a live board, held by the server for it (mcp/). */
export interface Seat {
  readonly boardId: string;
  readonly canEdit: boolean;
  /** The board as it is now. */
  board(): Board;
  /** Put steps already worked out against `board()` on the board, and send them to everyone. */
  change(ops: Op[]): Board;
  /** Where its cursor is and what it has selected, for the people watching. */
  point(p: Presence): void;
  /** Once every change so far is kept. Throws when one couldn't be. */
  kept(): Promise<void>;
}

export function attachLive(server: http.Server, auth: Auth, pool: pg.Pool) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024 * 1024 });
  const rooms = new Map<string, Promise<Room>>();
  const settledRooms = new Map<string, Room>();
  /** One-use tickets for browsers: ticket → who, which board, until when. */
  const tickets = new Map<string, { user: Session["user"]; board: string; canEdit: boolean; until: number }>();

  const send = (c: Client, m: Down) => c.ws?.readyState === WebSocket.OPEN && c.ws.send(JSON.stringify(m));
  const others = (room: Room, from: Client | null, m: Down) => {
    const data = JSON.stringify(m);
    for (const c of room.clients) if (c !== from && c.ws?.readyState === WebSocket.OPEN) c.ws.send(data);
  };

  const load = (id: string) => traced("live board open", { "board.id": id }, (span) => loadRoom(id, span));
  async function loadRoom(id: string, span: Span): Promise<Room> {
    const r = await pool.query(`select name, team_id, owner_id, rev, doc from boards where id = $1`, [id]);
    if (!r.rows[0]) throw new HttpError(404, "There's no such board.");
    let doc: Board = r.rows[0].doc;
    const rowName: string = r.rows[0].name || doc.name;
    let rev: number = r.rows[0].rev;
    const later = await pool.query(`select rev, ops from board_changes where board_id = $1 and rev > $2 order by rev`, [id, rev]);
    span.setAttribute("board.changes_replayed", later.rows.length);
    for (const row of later.rows) {
      try {
        doc = applyOps(doc, row.ops).board;
      } catch {
        // A change that no longer applies was refused when it was made: it can't be here.
      }
      rev = row.rev;
    }
    return {
      id,
      teamId: r.rows[0].team_id ?? null,
      ownerId: r.rows[0].owner_id ?? null,
      doc: { ...doc, name: rowName || doc.name, rev },
      rev,
      savedRev: r.rows[0].rev,
      clients: new Set(),
      changeQueue: Promise.resolve(),
      snapshotInFlight: null,
      snapshotDirty: false,
      clocks: new Map(),
      deletedNodes: new Set(),
      seenBatchIds: new Map(),
    };
  }
  const open = (id: string) => {
    let p = rooms.get(id);
    if (!p) {
      p = load(id).then((room) => {
        settledRooms.set(id, room);
        return room;
      });
      rooms.set(id, p);
      p.catch(() => {
        rooms.delete(id);
        settledRooms.delete(id);
      });
    }
    return p;
  };

  /**
   * Persist the latest full-board JSONB snapshot asynchronously off `changeQueue` so heavy multi-MB
   * Postgres updates never stall live op broadcasts or incoming client joins.
   */
  function runSnapshot(room: Room): Promise<void> {
    if (room.savedRev >= room.rev || room.broken || room.replacing) return Promise.resolve();
    if (room.snapshotInFlight) {
      room.snapshotDirty = true;
      return room.snapshotInFlight;
    }
    const job = (async () => {
      do {
        room.snapshotDirty = false;
        if (room.savedRev >= room.rev || room.broken || room.replacing) break;
        const snapDoc = room.doc;
        const snapRev = room.rev;
        try {
          const json = JSON.stringify(snapDoc);
          const bytes = Buffer.byteLength(json);
          const start = performance.now();
          await traced("live board save", { "board.id": room.id, "board.rev": snapRev, "board.bytes": bytes }, () =>
            pool.query(`update boards set doc = $2, rev = $3, name = $4, updated_at = now() where id = $1 and rev < $3`, [room.id, json, snapRev, snapDoc.name]),
          );
          measure.snapshotDuration.record((performance.now() - start) / 1000);
          measure.snapshotSize.record(bytes);
          room.savedRev = Math.max(room.savedRev, snapRev);
        } catch (e) {
          measure.snapshotFailures.add(1);
          console.error("[live] snapshot", e);
          break;
        }
      } while (room.snapshotDirty && !room.broken && !room.replacing && room.savedRev < room.rev);
    })().finally(() => {
      if (room.snapshotInFlight === job) room.snapshotInFlight = null;
    });
    room.snapshotInFlight = job;
    return job;
  }

  const later = (room: Room) => {
    if (room.saveTimer) return;
    room.saveTimer = setTimeout(() => {
      room.saveTimer = undefined;
      void runSnapshot(room);
    }, SNAPSHOT_EVERY_MS);
  };

  /** Another copy of the server took this board's next revision: this room is out of date. */
  function broken(room: Room, why: string, kind: "conflict" | "failed") {
    measure.liveResyncs.add(1, { reason: kind });
    room.broken = true;
    rooms.delete(room.id);
    settledRooms.delete(room.id);
    for (const c of room.clients) send(c, { t: "resync", reason: why });
    for (const c of room.clients) c.ws?.close(1012, "resync");
  }

  function rememberBatch(room: Room, id: string, info: { rev: number; rebased?: boolean; ops?: Op[] }) {
    if (!id) return;
    room.seenBatchIds.set(id, info);
    if (room.seenBatchIds.size > MAX_SEEN_BATCHES) {
      const oldest = room.seenBatchIds.keys().next().value;
      if (oldest !== undefined) room.seenBatchIds.delete(oldest);
    }
    if (room.clocks.size > MAX_CLOCK_ENTRIES) {
      let drop = 10_000;
      for (const k of room.clocks.keys()) {
        room.clocks.delete(k);
        if (--drop <= 0) break;
      }
    }
  }

  function change(room: Room, c: Client, m: Extract<Up, { t: "ops" }>) {
    const id = String(m.id ?? "").slice(0, 100);
    if (room.broken || room.replacing) {
      measure.liveRejects.add(1, { reason: "replacing" });
      return send(c, { t: "reject", id, rev: room.rev, reason: "This board is being restored; refreshing now." });
    }
    if (!c.canEdit) {
      measure.liveRejects.add(1, { reason: "view_only" });
      return send(c, { t: "reject", id, rev: room.rev, reason: "You have view-only access to this board." });
    }
    if (id) {
      const already = room.seenBatchIds.get(id);
      if (already) {
        return send(c, { t: "ack", id, rev: already.rev, ...(already.rebased ? { rebased: true } : {}), ...(already.ops ? { ops: already.ops } : {}) });
      }
    }
    if (!Array.isArray(m.ops) || !m.ops.length || m.ops.length > MAX_OPS) {
      measure.liveRejects.add(1, { reason: "invalid" });
      return send(c, { t: "reject", id, rev: room.rev, reason: "A change needs between 1 and 5000 operations." });
    }
    const concurrent = typeof m.baseRev === "number" && Number.isInteger(m.baseRev) && m.baseRev < room.rev;
    const stamp = normalizeStamp(m.hlc, c.peer.id);
    let result: ReturnType<typeof rebaseAndApplyOps>;
    try {
      result = rebaseAndApplyOps(room.doc, m.ops, {
        clocks: room.clocks,
        stamp,
        deletedNodes: room.deletedNodes,
        concurrent,
      });
    } catch (e) {
      measure.liveRejects.add(1, { reason: "invalid" });
      return send(c, { t: "reject", id, rev: room.rev, reason: (e as Error).message });
    }
    if (!result.applied.length) {
      // Every op in the batch was cleanly superseded by concurrent delete-wins or newer LWW writes.
      rememberBatch(room, id, { rev: room.rev, rebased: true, ops: [] });
      return send(c, { t: "ack", id, rev: room.rev, rebased: true, ops: [] });
    }
    // Only echo rebased ops back when the server actually altered/dropped/reordered ops, never for
    // clean pipelined batches whose ops the sender already applied locally.
    const back = { ...(result.rebased ? { rebased: true, ops: result.applied } : {}) };
    const { rev, kept } = commit(room, c, result, m.agent);
    rememberBatch(room, id, { rev, ...back });
    void kept.then((ok) => ok && send(c, { t: "ack", id, rev, ...back }));
  }

  /**
   * Make a change that was worked out against `room.doc` the board's next revision: everyone else
   * gets it at once, and it's kept in order behind the others. `kept` says whether it was.
   */
  function commit(room: Room, c: Client, result: { board: Board; applied: Op[] }, by: string | undefined): { rev: number; kept: Promise<boolean> } {
    room.rev += 1;
    const rev = room.rev;
    room.doc = { ...result.board, rev, updatedAt: new Date().toISOString() };
    const agent = (by ?? c.peer.agent)?.slice(0, 80) || undefined;
    measure.liveChanges.add(1, { who: agent ? "agent" : "person" });
    // Relay validated delta immediately to connected peers (sub-ms server hop; DB insert persists asynchronously).
    others(room, c, { t: "ops", rev, ops: result.applied, by: c.peer.id, ...(agent ? { agent } : {}) });
    later(room);
    const kept = room.changeQueue
      .then(async () => {
        if (room.broken) return false;
        try {
          await traced("live board change", { "board.id": room.id, "board.rev": rev, "change.operations": result.applied.length, "change.who": agent ? "agent" : "person" }, () =>
            pool.query(`insert into board_changes (board_id, rev, ops, by_user, by_agent) values ($1, $2, $3, $4, $5)`, [
              room.id,
              rev,
              JSON.stringify(result.applied),
              c.peer.user.id,
              agent ?? null,
            ]),
          );
        } catch (e) {
          if ((e as { code?: string }).code === "23505") {
            broken(room, "This board changed on another server: open it again.", "conflict");
            return false;
          }
          throw e;
        }
        return true;
      })
      .catch((e) => {
        console.error("[live] change", e);
        broken(room, "The server couldn't keep a change: open the board again.", "failed");
        return false;
      });
    room.changeQueue = kept.then(() => undefined);
    return { rev, kept };
  }

  // Agents' seats, by person, agent and board.
  const seats = new Map<string, { room: Room; c: Client; timer?: NodeJS.Timeout }>();
  function leave(key: string) {
    const s = seats.get(key);
    if (!s) return;
    seats.delete(key);
    clearTimeout(s.timer);
    if (!s.room.clients.delete(s.c)) return;
    others(s.room, s.c, { t: "left", peer: s.c.peer.id });
    scheduleRoomClose(s.room);
  }

  async function seat(user: Session["user"], boardId: string, agent: string): Promise<Seat> {
    const { canEdit } = await accessForBoard(pool, user.id, boardId);
    const room = await open(boardId);
    const key = `${user.id}\n${agent}\n${boardId}`;
    let s = seats.get(key);
    if (s && (s.room !== room || !room.clients.has(s.c))) {
      leave(key);
      s = undefined;
    }
    if (!s) {
      if (room.closeTimer) (clearTimeout(room.closeTimer), (room.closeTimer = undefined));
      const peer: Peer = { id: randomBytes(6).toString("hex"), user, color: colorOf(`${user.id} ${agent}`), canEdit, agent };
      s = { room, c: { peer, canEdit, alive: true } };
      seats.set(key, s);
      room.clients.add(s.c);
      measure.liveJoins.add(1, { result: "ok", who: "agent" });
      others(room, s.c, { t: "joined", peer });
    }
    const { c } = s;
    c.canEdit = canEdit;
    clearTimeout(s.timer);
    s.timer = setTimeout(() => leave(key), SEAT_IDLE_MS);
    s.timer.unref();
    let keeping: Promise<boolean> = Promise.resolve(true);
    return {
      boardId,
      canEdit,
      board: () => room.doc,
      change(ops) {
        if (room.broken || room.replacing) throw new Error("The board is being loaded again after a change elsewhere. Try that once more.");
        if (!c.canEdit) throw new HttpError(403, "You have view-only access to this board.");
        if (!ops.length) return room.doc;
        if (ops.length > MAX_OPS) throw new HttpError(413, `That's too much at once (over ${MAX_OPS} steps). Make it in smaller pieces.`);
        const result = rebaseAndApplyOps(room.doc, ops, { clocks: room.clocks, stamp: normalizeStamp(undefined, c.peer.id), deletedNodes: room.deletedNodes, concurrent: false });
        if (!result.applied.length) return room.doc;
        const { kept } = commit(room, c, result, agent);
        keeping = keeping.then(async (before) => (await kept) && before);
        return room.doc;
      },
      point(p) {
        c.presence = cleanPresence(p);
        others(room, c, { t: "presence", peer: c.peer.id, p: c.presence });
      },
      async kept() {
        if (!(await keeping)) throw new Error("The board changed somewhere else at the same moment, so this change wasn't kept. Read the board again and make it once more.");
      },
    };
  }

  function scheduleRoomClose(room: Room) {
    if (room.clients.size || room.closeTimer || room.broken) return;
    room.closeTimer = setTimeout(() => {
      room.closeTimer = undefined;
      if (room.clients.size) return;
      rooms.delete(room.id);
      settledRooms.delete(room.id);
      void room.changeQueue.then(() => runSnapshot(room)).catch((e) => console.error("[live] snapshot", e));
    }, CLOSE_AFTER_MS);
  }

  async function join(ws: WebSocket, user: Session["user"], boardId: string, canEdit: boolean, since: number | null, agent: string | undefined) {
    let closedEarly = ws.readyState !== WebSocket.OPEN;
    ws.once("close", () => {
      closedEarly = true;
    });
    let room: Room;
    const who = agent ? "agent" : "person";
    try {
      room = await open(boardId);
    } catch (e) {
      measure.liveJoins.add(1, { result: e instanceof HttpError && e.status === 404 ? "missing" : "failed", who });
      if (ws.readyState === WebSocket.OPEN) ws.close(1011, "Couldn't open the board");
      return;
    }
    if (closedEarly || ws.readyState !== WebSocket.OPEN || room.broken) {
      scheduleRoomClose(room);
      return;
    }
    measure.liveJoins.add(1, { result: "ok", who });
    if (room.closeTimer) (clearTimeout(room.closeTimer), (room.closeTimer = undefined));
    const peer: Peer = { id: randomBytes(6).toString("hex"), user, color: colorOf(user.id), canEdit, ...(agent ? { agent } : {}) };
    const c: Client = { ws, peer, canEdit, alive: true };
    // Only wait for pending lightweight `board_changes` inserts (never blocked by heavy JSONB snapshots).
    if (since !== null) await room.changeQueue;
    let changes: Change[] | undefined;
    if (since !== null && since <= room.rev) {
      if (since === room.rev) {
        changes = [];
      } else {
        const r = await traced("live board catch-up", { "board.id": room.id, "board.since": since, "board.rev": room.rev }, () =>
          pool.query(`select rev, ops, by_user as by, by_agent as agent from board_changes where board_id = $1 and rev > $2 order by rev`, [room.id, since]),
        );
        if (r.rows.length === room.rev - since) changes = r.rows.map((x) => ({ rev: x.rev, ops: x.ops, by: x.by, ...(x.agent ? { agent: x.agent } : {}) }));
      }
    }
    if (closedEarly || ws.readyState !== WebSocket.OPEN || room.broken) {
      scheduleRoomClose(room);
      return;
    }
    room.clients.add(c);
    send(c, { t: "welcome", board: room.id, rev: room.rev, canEdit, you: peer, peers: [...room.clients].filter((x) => x !== c).map((x) => x.peer), ...(changes !== undefined ? { changes } : { doc: room.doc }) });
    for (const x of room.clients) if (x !== c && x.presence) send(c, { t: "presence", peer: x.peer.id, p: x.presence });
    others(room, c, { t: "joined", peer });

    ws.on("pong", () => (c.alive = true));
    ws.on("message", (data) => {
      let m: Up;
      try {
        m = JSON.parse(String(data));
      } catch {
        return send(c, { t: "error", reason: "That wasn't JSON." });
      }
      if (m.t === "ops") change(room, c, m);
      else if (m.t === "presence") {
        c.presence = cleanPresence(m.p);
        others(room, c, { t: "presence", peer: peer.id, p: c.presence });
      }
    });
    ws.on("close", () => {
      room.clients.delete(c);
      others(room, c, { t: "left", peer: peer.id });
      scheduleRoomClose(room);
    });
  }

  server.on("upgrade", (req: http.IncomingMessage, socket: Duplex, head: Buffer) => {
    const url = new URL(req.url ?? "/", "http://server");
    if (url.pathname !== "/live") return void socket.destroy();
    // Who it is and what they may do, as a span of the trace Pier's router started for the upgrade.
    void traced("live join", { "board.id": url.searchParams.get("board") ?? "" }, (span) => upgrade(req, socket, head, url, span), req.headers);
  });

  async function upgrade(req: http.IncomingMessage, socket: Duplex, head: Buffer, url: URL, span: Span) {
    const who = url.searchParams.get("agent") ? "agent" : "person";
    span.setAttribute("live.who", who);
    const refuse = (status: number, text: string) => {
      span.setAttribute("live.refused", status);
      measure.liveJoins.add(1, { result: status === 401 ? "unauthorized" : status === 403 ? "forbidden" : status === 404 ? "missing" : "failed", who });
      socket.write(`HTTP/1.1 ${status} ${text}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
      socket.destroy();
    };
    try {
      const boardId = url.searchParams.get("board") ?? "";
      let user: Session["user"] | null = null;
      let canEdit = false;
      const ticket = url.searchParams.get("ticket");
      if (ticket) {
        const t = tickets.get(ticket);
        tickets.delete(ticket);
        if (t && t.until > Date.now() && t.board === boardId) {
          user = t.user;
          canEdit = t.canEdit;
        }
      } else {
        const headers = new Headers();
        for (const [k, v] of Object.entries(req.headers)) if (typeof v === "string") headers.set(k, v);
        user = (await sessionOf(auth, headers))?.user ?? null;
      }
      if (!user) return refuse(401, "Unauthorized");
      const access = await accessForBoard(pool, user.id, boardId);
      canEdit = access.canEdit;
      const since = url.searchParams.has("since") ? Number(url.searchParams.get("since")) : null;
      const agent = url.searchParams.get("agent")?.slice(0, 80) || undefined;
      const signedIn = user;
      span.setAttribute("live.can_edit", canEdit);
      // The connection lives on after the span; what happens on it is traced on its own.
      wss.handleUpgrade(req, socket, head, (ws) => context.with(ROOT_CONTEXT, () => void join(ws, signedIn, boardId, canEdit, Number.isInteger(since) ? since : null, agent)));
    } catch (e) {
      const status = e instanceof HttpError || e instanceof AccessError ? e.status : 500;
      refuse(status, status === 404 ? "Not Found" : status === 403 ? "Forbidden" : "Error");
    }
  }

  // Connections that stopped answering are closed; people who lost board access are disconnected.
  const beat = setInterval(() => untraced(async () => {
    for (const p of rooms.values()) {
      const room = await p.catch(() => null);
      if (!room || room.broken) continue;
      for (const c of [...room.clients]) {
        if (!c.ws) {
          // An agent's seat: there's no connection to check, only whether it's still allowed here.
          await accessForBoard(pool, c.peer.user.id, room.id).then(
            (acc) => void (c.canEdit = acc.canEdit),
            (e) => {
              if (e instanceof AccessError) for (const [key, s] of seats) if (s.c === c) leave(key);
            },
          );
          continue;
        }
        if (c.ws.readyState !== WebSocket.OPEN) {
          room.clients.delete(c);
          others(room, c, { t: "left", peer: c.peer.id });
          scheduleRoomClose(room);
          continue;
        }
        if (!c.alive) {
          c.ws.terminate();
          continue;
        }
        c.alive = false;
        try {
          c.ws.ping();
        } catch {
          room.clients.delete(c);
          others(room, c, { t: "left", peer: c.peer.id });
          scheduleRoomClose(room);
          continue;
        }
        try {
          const acc = await accessForBoard(pool, c.peer.user.id, room.id);
          c.canEdit = acc.canEdit;
        } catch (e) {
          if (e instanceof AccessError && c.ws.readyState === WebSocket.OPEN) c.ws.close(4403, "You no longer have access to this board.");
        }
      }
    }
    const now = Date.now();
    for (const [k, t] of tickets) if (t.until < now) tickets.delete(k);
  }), 30_000);

  watchLive(() => {
    let people = 0;
    let agents = 0;
    for (const room of settledRooms.values()) for (const c of room.clients) c.peer.agent ? agents++ : people++;
    return { boards: settledRooms.size, people, agents };
  });

  return {
    /** A place on a live board for an agent the server runs tools for (mcp/): kept for two minutes after its last step. */
    seat,
    /** A one-use ticket to open a board live from a browser (valid 30 seconds). */
    async ticket(user: Session["user"], board: string) {
      const access = await accessForBoard(pool, user.id, board);
      const t = randomBytes(24).toString("base64url");
      tickets.set(t, { user, board, canEdit: access.canEdit, until: Date.now() + 30_000 });
      return t;
    },
    /** Push a comment event to every signed-in client connected to this board. */
    broadcastComments(boardId: string, event: Record<string, unknown>) {
      const p = rooms.get(boardId);
      if (!p) return;
      void p
        .then((room) => {
          others(room, null, event as Down);
        })
        .catch(() => undefined);
    },
    /** Latest in-memory state of an active live room (avoids serving stale DB snapshots during the 2s debounce window). */
    currentBoard(boardId: string): { doc: Board; rev: number; name: string } | null {
      const room = settledRooms.get(boardId);
      if (!room || room.broken) return null;
      return { doc: room.doc, rev: room.rev, name: room.doc.name };
    },
    /**
     * Atomically coordinate a whole-board replacement (version restore or `PUT /doc`) with any open
     * live room so no in-flight snapshot or op can overwrite the replaced document, then prompt every
     * connected peer to resync.
     */
    async replaceBoard<T>(
      boardId: string,
      fn: (current: { doc: Board; rev: number; name: string } | null) => Promise<{ doc: Board; rev: number; reason?: string; result: T }>,
    ): Promise<T> {
      const p = rooms.get(boardId);
      const room = p ? await p.catch(() => null) : null;
      if (!room || room.broken) {
        const out = await fn(null);
        return out.result;
      }
      if (room.saveTimer) {
        clearTimeout(room.saveTimer);
        room.saveTimer = undefined;
      }
      room.replacing = true;
      room.snapshotDirty = false;
      try {
        await room.changeQueue.catch(() => undefined);
        if (room.snapshotInFlight) await room.snapshotInFlight.catch(() => undefined);
        const out = await fn({ doc: room.doc, rev: room.rev, name: room.doc.name });
        room.doc = { ...out.doc, rev: out.rev };
        room.rev = out.rev;
        room.savedRev = out.rev;
        room.snapshotDirty = false;
        room.clocks.clear();
        room.deletedNodes.clear();
        room.seenBatchIds.clear();
        others(room, null, { t: "resync", reason: out.reason ?? "The board was updated." });
        return out.result;
      } finally {
        room.replacing = false;
      }
    },
    /** Keep an open live room's document name in sync with HTTP `PATCH /boards/:id` renames. */
    async renameBoard(boardId: string, name: string): Promise<void> {
      const p = rooms.get(boardId);
      const room = p ? await p.catch(() => null) : null;
      if (!room || room.broken) return;
      room.doc = { ...room.doc, name };
    },
    /** Tear down an active live room when a board (or its team) is deleted. */
    async closeBoard(boardId: string, reason = "This board was deleted."): Promise<void> {
      const p = rooms.get(boardId);
      rooms.delete(boardId);
      settledRooms.delete(boardId);
      const room = p ? await p.catch(() => null) : null;
      if (!room) return;
      room.broken = true;
      if (room.saveTimer) {
        clearTimeout(room.saveTimer);
        room.saveTimer = undefined;
      }
      if (room.closeTimer) {
        clearTimeout(room.closeTimer);
        room.closeTimer = undefined;
      }
      for (const c of [...room.clients]) {
        try {
          c.ws?.close(4404, reason);
        } catch {}
      }
      room.clients.clear();
    },
    /** Users currently viewing/editing this board live (used to skip redundant email digests). */
    activeUserIds(boardId: string): Set<string> {
      const out = new Set<string>();
      const room = settledRooms.get(boardId);
      if (room) for (const c of room.clients) if (c.ws) out.add(c.peer.user.id);
      return out;
    },
    /** Keep every open board and close every connection (the server is stopping: clients reconnect). */
    async close() {
      clearInterval(beat);
      for (const key of [...seats.keys()]) clearTimeout(seats.get(key)!.timer);
      seats.clear();
      for (const p of rooms.values()) {
        const room = await p.catch(() => null);
        if (!room) continue;
        if (room.saveTimer) clearTimeout(room.saveTimer);
        if (room.closeTimer) clearTimeout(room.closeTimer);
        await room.changeQueue.catch(() => undefined);
        await runSnapshot(room).catch((e) => console.error("[live] snapshot", e));
        for (const c of room.clients) c.ws?.close(1012, "The server is restarting");
      }
      rooms.clear();
      settledRooms.clear();
      wss.close();
    },
  };
}

function cleanPresence(p: unknown): Presence {
  const o = (p ?? {}) as Record<string, unknown>;
  const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
  const cur = o.cursor as Record<string, unknown> | null | undefined;
  const vp = o.viewport as Record<string, unknown> | undefined;
  return {
    ...(typeof o.page === "string" ? { page: o.page.slice(0, 64) } : {}),
    ...(cur === null ? { cursor: null } : cur && n(cur.x) !== undefined && n(cur.y) !== undefined ? { cursor: { x: n(cur.x)!, y: n(cur.y)! } } : {}),
    ...(Array.isArray(o.selection) ? { selection: o.selection.filter((s): s is string => typeof s === "string").slice(0, 500) } : {}),
    ...(vp && n(vp.zoom) ? { viewport: { x: n(vp.x) ?? 0, y: n(vp.y) ?? 0, zoom: n(vp.zoom)!, ...(n(vp.w) ? { w: n(vp.w) } : {}), ...(n(vp.h) ? { h: n(vp.h) } : {}) } } : {}),
    ...(typeof o.tool === "string" ? { tool: o.tool.slice(0, 32) } : {}),
  };
}
