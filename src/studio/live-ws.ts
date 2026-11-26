/**
 * Studio UI <-> Local Engine bidirectional WebSocket hub (/studio-live?board=<id>).
 *
 * Replaces 55ms HTTP POST presence loops + one-way SSE + 700ms rev-poll lag with a single
 * low-latency loopback WebSocket per open board:
 *   - UI → Engine: `{ t: "presence", p }` relays directly into `sendLivePresence` (zero HTTP overhead).
 *   - Engine → UI: forwards all cloud live events (`welcome`, `state`, `ops`, `ack`, `reject`, `sync`,
 *     `joined`, `left`, `presence`, `comments`, `status`) PLUS instant local MCP agent commits
 *     (`mcp_ops`) pushed over `/agent-bridge`.
 */
import type http from "node:http";
import type { Duplex } from "node:stream";
import { WebSocket, WebSocketServer } from "ws";
import { validBoardId } from "../board/store.js";
import { sendLivePresence, subscribeLiveEvents, type PeerPresence } from "../cloud/sync.js";

interface StudioSocket {
  ws: WebSocket;
  boardId: string;
  alive: boolean;
  unsubCloud: (() => void) | null;
}

let wss: WebSocketServer | null = null;
let heartbeat: NodeJS.Timeout | null = null;
const byBoard = new Map<string, Set<StudioSocket>>();

function addSocket(s: StudioSocket) {
  let set = byBoard.get(s.boardId);
  if (!set) {
    set = new Set();
    byBoard.set(s.boardId, set);
  }
  set.add(s);
}

function removeSocket(s: StudioSocket) {
  if (s.unsubCloud) {
    try {
      s.unsubCloud();
    } catch {}
    s.unsubCloud = null;
  }
  const set = byBoard.get(s.boardId);
  if (set) {
    set.delete(s);
    if (!set.size) byBoard.delete(s.boardId);
  }
}

function sendJson(ws: WebSocket, msg: Record<string, unknown>) {
  if (ws.readyState !== WebSocket.OPEN) return;
  try {
    ws.send(JSON.stringify(msg));
  } catch {}
}

/** Attach the local `/studio-live` WebSocket endpoint to Studio's HTTP server. */
export function attachStudioLiveWs(server: http.Server): void {
  closeStudioLiveWs();
  wss = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024 * 1024 });

  server.on("upgrade", (req: http.IncomingMessage, socket: Duplex, head: Buffer) => {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    if (url.pathname !== "/studio-live") return;
    const addr = req.socket.remoteAddress ?? "";
    if (addr && addr !== "127.0.0.1" && addr !== "::1" && addr !== "::ffff:127.0.0.1") {
      socket.write("HTTP/1.1 403 Forbidden\r\nConnection: close\r\nContent-Length: 0\r\n\r\n");
      socket.destroy();
      return;
    }
    const boardId = url.searchParams.get("board") ?? "";
    if (!validBoardId(boardId)) {
      socket.write("HTTP/1.1 400 Bad Request\r\nConnection: close\r\nContent-Length: 0\r\n\r\n");
      socket.destroy();
      return;
    }
    wss!.handleUpgrade(req, socket, head, (ws) => handleSocket(ws, boardId));
  });

  heartbeat = setInterval(() => {
    for (const set of byBoard.values()) {
      for (const s of [...set]) {
        if (!s.alive) {
          removeSocket(s);
          try {
            s.ws.terminate();
          } catch {}
          continue;
        }
        s.alive = false;
        try {
          s.ws.ping();
        } catch {
          removeSocket(s);
        }
      }
    }
  }, 25_000);
  heartbeat.unref?.();
}

function handleSocket(ws: WebSocket, boardId: string) {
  const client: StudioSocket = { ws, boardId, alive: true, unsubCloud: null };
  addSocket(client);

  // Subscribe to cloud live room events if this board is synced online; local-only boards still stay connected for MCP push.
  const unsub = subscribeLiveEvents(boardId, (ev) => sendJson(ws, ev));
  if (unsub) {
    client.unsubCloud = unsub;
  } else {
    sendJson(ws, { t: "local_ready", boardId });
  }

  ws.on("pong", () => {
    client.alive = true;
  });

  ws.on("message", (raw) => {
    client.alive = true;
    let msg: any;
    try {
      msg = JSON.parse(String(raw));
    } catch {
      return;
    }
    if (msg.t === "presence" && msg.p && typeof msg.p === "object") {
      sendLivePresence(boardId, msg.p as PeerPresence);
      return;
    }
    if (msg.t === "ping") {
      sendJson(ws, { t: "pong" });
      return;
    }
    // Allow upgrading a local board socket to cloud live immediately after a board is moved/synced online.
    if (msg.t === "sync_attach" && !client.unsubCloud) {
      const nextUnsub = subscribeLiveEvents(boardId, (ev) => sendJson(ws, ev));
      if (nextUnsub) client.unsubCloud = nextUnsub;
    }
  });

  ws.on("close", () => removeSocket(client));
  ws.on("error", () => removeSocket(client));
}

/** Broadcast a local engine event (e.g. instant MCP agent edit) to every Studio UI tab viewing `boardId`. */
export function broadcastLocalBoardEvent(boardId: string, event: Record<string, unknown>): void {
  const set = byBoard.get(boardId);
  if (!set || !set.size) return;
  const payload = JSON.stringify(event);
  for (const s of [...set]) {
    if (s.ws.readyState === WebSocket.OPEN) {
      try {
        s.ws.send(payload);
      } catch {
        removeSocket(s);
      }
    }
  }
}

export function closeStudioLiveWs(): void {
  if (heartbeat) {
    clearInterval(heartbeat);
    heartbeat = null;
  }
  for (const set of byBoard.values()) {
    for (const s of [...set]) {
      removeSocket(s);
      try {
        s.ws.close(1001, "Studio closing");
      } catch {}
    }
  }
  byBoard.clear();
  if (wss) {
    try {
      wss.close();
    } catch {}
    wss = null;
  }
}
