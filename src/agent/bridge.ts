/**
 * Studio-side WebSocket hub for local MCP agent processes (/agent-bridge).
 *
 * Each local coding agent (Claude Code, Codex, Antigravity, opencode) spawns
 * one MCP stdio process, which maintains ONE idempotent, process-bound WebSocket connection back
 * here. When the agent process dies, its stdio pipe closes, the MCP process exits, and the
 * WebSocket closes automatically — immediately removing the agent from Studio's live list.
 *
 * Strictly local to this user's machine: other team members can never reach or trigger these agents.
 */
import type http from "node:http";
import type { Duplex } from "node:stream";
import { WebSocket, WebSocketServer } from "ws";

export type BridgeAgentKind = "claude" | "codex" | "opencode" | "agy" | "agent";
export type BridgeAgentState = "idle" | "working" | "listening";
export type BridgeNamedBy = "auto" | "session" | "explicit" | "user";

const KIND_LABELS: Record<BridgeAgentKind, string> = {
  claude: "Claude Code",
  codex: "Codex",
  opencode: "opencode",
  agy: "Antigravity",
  agent: "Agent",
};

export function kindDisplayLabel(kind: string | undefined): string {
  return KIND_LABELS[cleanKind(kind)] ?? "Agent";
}

/** Short, distinct, easy-to-@mention codenames assigned automatically when an agent is unnamed. */
export const AGENT_CODENAMES = [
  "Amber",
  "Cedar",
  "Flint",
  "Nova",
  "Sage",
  "Birch",
  "Coral",
  "Ember",
  "Fern",
  "Gale",
  "Harbor",
  "Iris",
  "Jasper",
  "Kestrel",
  "Lark",
  "Maple",
  "Onyx",
  "Pine",
  "Quartz",
  "River",
  "Slate",
  "Thistle",
  "Umber",
  "Vale",
  "Willow",
  "Wren",
  "Zephyr",
  "Alder",
  "Beryl",
  "Clover",
  "Dune",
  "Frost",
  "Grove",
  "Hazel",
  "Indigo",
  "Juniper",
  "Lichen",
  "Moss",
  "Opal",
  "Pebble",
  "Reed",
  "Saffron",
  "Tide",
  "Vesper",
] as const;

const GENERIC_HARNESS_NAMES = new Set(["agent", "an agent", "claude", "claude code", "claude-code", "codex", "opencode", "antigravity", "agy", "cursor", "windsurf", "zed", "vs code", "vscode", "gemini"]);

export type BridgeWakeMode = "task" | "channel" | "codex" | "opencode" | "wait";

export interface BridgeCapabilities {
  channelPush: boolean;
  waitTool: boolean;
  /** How a comment reaches the agent right now (bridge-client.ts `wakeMode`). */
  wakeMode: BridgeWakeMode;
}

const WAKE_MODES: BridgeWakeMode[] = ["task", "channel", "codex", "opencode", "wait"];
const capabilitiesOf = (c: any): BridgeCapabilities => ({
  channelPush: Boolean(c?.channelPush),
  waitTool: c?.waitTool !== false,
  wakeMode: WAKE_MODES.includes(c?.wakeMode) ? c.wakeMode : c?.channelPush ? "channel" : "wait",
});

export interface ConnectedBridgeAgent {
  connectionId: string;
  pid: number;
  kind: BridgeAgentKind;
  kindLabel: string;
  name: string;
  namedBy: BridgeNamedBy;
  client: string;
  cwd: string;
  boards: string[];
  capabilities: BridgeCapabilities;
  state: BridgeAgentState;
  connectedAt: string;
  lastSeenAt: string;
}

interface LiveConnection {
  ws: WebSocket;
  info: ConnectedBridgeAgent;
  boardSet: Set<string>;
  alive: boolean;
}

export interface BridgeDeliveryPayload {
  deliveryId: string;
  boardId: string;
  boardName: string;
  prompt: string;
  threads: Array<{ id: string; on: string; text: string }>;
}

export interface BridgeDeliveryResult {
  status: "delivered" | "queued" | "failed";
  via?: "channel" | "wait" | "task" | "codex" | "opencode" | "queue";
  error?: string;
}

interface PendingAck {
  resolve: (r: BridgeDeliveryResult) => void;
  timer: NodeJS.Timeout;
}

export interface BridgeBoardOpsEvent {
  connectionId: string;
  boardId: string;
  rev: number;
  ops: unknown[];
  onlyWorking?: boolean;
  agent?: string;
  working?: string[];
  presence?: unknown[];
}

export type BridgeBoardOpsListener = (ev: BridgeBoardOpsEvent) => void;

let wss: WebSocketServer | null = null;
let heartbeat: NodeJS.Timeout | null = null;
let boardOpsListener: BridgeBoardOpsListener | null = null;
const byId = new Map<string, LiveConnection>();
const byPid = new Map<number, LiveConnection>();
const pendingAcks = new Map<string, PendingAck>();

export function setBridgeBoardOpsListener(fn: BridgeBoardOpsListener | null): void {
  boardOpsListener = fn;
}

const VALID_KINDS = new Set<BridgeAgentKind>(["claude", "codex", "opencode", "agy", "agent"]);
const VALID_STATES = new Set<BridgeAgentState>(["idle", "working", "listening"]);
const VALID_NAMED_BY = new Set<BridgeNamedBy>(["auto", "session", "explicit", "user"]);

function cleanKind(k: unknown): BridgeAgentKind {
  const s = String(k ?? "").toLowerCase();
  if (s === "antigravity") return "agy";
  return VALID_KINDS.has(s as BridgeAgentKind) ? (s as BridgeAgentKind) : "agent";
}

function cleanNamedBy(v: unknown): BridgeNamedBy {
  return VALID_NAMED_BY.has(v as BridgeNamedBy) ? (v as BridgeNamedBy) : "auto";
}

function sanitizeAgentName(raw: unknown): string {
  return String(raw ?? "")
    .replace(/^@+/, "")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 48);
}

/** Pick a unique @mentionable agent name across all currently connected live bridge agents. */
function pickUniqueAgentName(requested: string | undefined, namedBy: BridgeNamedBy, excludeConnId?: string): string {
  const taken = new Set<string>();
  for (const c of byId.values()) {
    if (c.info.connectionId !== excludeConnId) taken.add(c.info.name.toLowerCase());
  }
  const clean = sanitizeAgentName(requested);
  const usable = clean && (namedBy !== "auto" || !GENERIC_HARNESS_NAMES.has(clean.toLowerCase()));
  if (usable) {
    if (!taken.has(clean.toLowerCase())) return clean;
    for (let n = 2; n < 1000; n++) {
      const candidate = `${clean}-${n}`;
      if (!taken.has(candidate.toLowerCase())) return candidate;
    }
  }
  for (const codename of AGENT_CODENAMES) {
    if (!taken.has(codename.toLowerCase())) return codename;
  }
  for (let n = 2; n < 1000; n++) {
    for (const codename of AGENT_CODENAMES) {
      const candidate = `${codename}-${n}`;
      if (!taken.has(candidate.toLowerCase())) return candidate;
    }
  }
  return `Agent-${Date.now().toString(36).slice(-4)}`;
}

function snapshotOf(conn: LiveConnection): ConnectedBridgeAgent {
  return {
    ...conn.info,
    boards: [...conn.boardSet],
    capabilities: { ...conn.info.capabilities },
  };
}

function removeConnection(conn: LiveConnection) {
  if (byId.get(conn.info.connectionId) === conn) byId.delete(conn.info.connectionId);
  if (byPid.get(conn.info.pid) === conn) byPid.delete(conn.info.pid);
}

/** Attach the local `/agent-bridge` WebSocket endpoint to Studio's HTTP server. */
export function attachAgentBridge(server: http.Server): void {
  closeAgentBridge();
  wss = new WebSocketServer({ noServer: true, maxPayload: 4 * 1024 * 1024 });

  server.on("upgrade", (req: http.IncomingMessage, socket: Duplex, head: Buffer) => {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    if (url.pathname !== "/agent-bridge") return;
    // Only accept loopback connections from this machine.
    const addr = req.socket.remoteAddress ?? "";
    if (addr && addr !== "127.0.0.1" && addr !== "::1" && addr !== "::ffff:127.0.0.1") {
      socket.write("HTTP/1.1 403 Forbidden\r\nConnection: close\r\nContent-Length: 0\r\n\r\n");
      socket.destroy();
      return;
    }
    wss!.handleUpgrade(req, socket, head, (ws) => handleSocket(ws));
  });

  heartbeat = setInterval(() => {
    for (const conn of [...byId.values()]) {
      if (!conn.alive) {
        removeConnection(conn);
        try {
          conn.ws.terminate();
        } catch {}
        continue;
      }
      conn.alive = false;
      try {
        conn.ws.ping();
      } catch {
        removeConnection(conn);
      }
    }
  }, 20_000);
  heartbeat.unref?.();
}

function handleSocket(ws: WebSocket) {
  let conn: LiveConnection | null = null;

  ws.on("pong", () => {
    if (conn) {
      conn.alive = true;
      conn.info.lastSeenAt = new Date().toISOString();
    }
  });

  ws.on("message", (raw) => {
    let msg: any;
    try {
      msg = JSON.parse(String(raw));
    } catch {
      return;
    }
    const nowIso = new Date().toISOString();

    if (msg.t === "hello") {
      const pid = Number(msg.pid);
      if (!Number.isInteger(pid) || pid <= 0) {
        ws.close(4000, "Valid process pid required");
        return;
      }
      const connectionId = `bridge:${pid}`;
      // Idempotency: enforce strictly ONE connection per agent process PID.
      const prev = byPid.get(pid);
      if (prev && prev.ws !== ws) {
        removeConnection(prev);
        try {
          prev.ws.close(4001, "Replaced by newer connection from same process");
        } catch {}
      }

      const boards = new Set<string>(Array.isArray(msg.boards) ? msg.boards.filter((x: unknown): x is string => typeof x === "string" && x.length > 0) : []);
      const kind = cleanKind(msg.kind);
      const incomingNamedBy = cleanNamedBy(msg.namedBy);
      const requestedName = sanitizeAgentName(msg.name);

      if (conn && conn.info.pid === pid) {
        // Re-hello on the same socket: merge boards & update metadata idempotently.
        for (const b of boards) conn.boardSet.add(b);
        if (typeof msg.client === "string") conn.info.client = msg.client.slice(0, 120);
        if (typeof msg.cwd === "string") conn.info.cwd = msg.cwd.slice(0, 500);
        conn.info.kind = kind;
        conn.info.kindLabel = kindDisplayLabel(kind);
        // Preserve user/Studio rename unless the agent explicitly calls board_connect({ name }).
        const canUpdateName =
          (incomingNamedBy === "explicit" && Boolean(requestedName)) ||
          (incomingNamedBy === "session" && Boolean(requestedName) && conn.info.namedBy !== "user" && conn.info.namedBy !== "explicit");
        if (canUpdateName && requestedName.toLowerCase() !== conn.info.name.toLowerCase()) {
          conn.info.name = pickUniqueAgentName(requestedName, incomingNamedBy, connectionId);
          conn.info.namedBy = incomingNamedBy;
        }
        conn.info.capabilities = capabilitiesOf(msg.capabilities);
        conn.info.lastSeenAt = nowIso;
        conn.alive = true;
      } else {
        const useRequested = (incomingNamedBy === "explicit" || incomingNamedBy === "session") && Boolean(requestedName);
        const namedBy: BridgeNamedBy = useRequested ? incomingNamedBy : "auto";
        const assignedName = pickUniqueAgentName(useRequested ? requestedName : undefined, namedBy, connectionId);
        conn = {
          ws,
          boardSet: boards,
          alive: true,
          info: {
            connectionId,
            pid,
            kind,
            kindLabel: kindDisplayLabel(kind),
            name: assignedName,
            namedBy,
            client: String(msg.client ?? "").slice(0, 120),
            cwd: String(msg.cwd ?? "").slice(0, 500),
            boards: [...boards],
            capabilities: capabilitiesOf(msg.capabilities),
            state: "idle",
            connectedAt: nowIso,
            lastSeenAt: nowIso,
          },
        };
        byId.set(connectionId, conn);
        byPid.set(pid, conn);
      }
      ws.send(JSON.stringify({ t: "welcome", ...(typeof msg.seq === "number" ? { seq: msg.seq } : {}), connectionId, name: conn.info.name, namedBy: conn.info.namedBy, idempotent: true }));
      return;
    }

    if (!conn) return;
    conn.alive = true;
    conn.info.lastSeenAt = nowIso;

    if (msg.t === "attach" && typeof msg.boardId === "string" && msg.boardId) {
      conn.boardSet.add(msg.boardId);
      return;
    }
    if (msg.t === "board_ops" && typeof msg.boardId === "string" && msg.boardId && Array.isArray(msg.ops)) {
      conn.boardSet.add(msg.boardId);
      if (boardOpsListener) {
        try {
          boardOpsListener({
            connectionId: conn.info.connectionId,
            boardId: msg.boardId,
            rev: typeof msg.rev === "number" ? msg.rev : 0,
            ops: msg.ops,
            onlyWorking: Boolean(msg.onlyWorking),
            agent: typeof msg.agent === "string" ? msg.agent : conn.info.name,
            working: Array.isArray(msg.working) ? msg.working : undefined,
            presence: Array.isArray(msg.presence) ? msg.presence : undefined,
          });
        } catch {}
      }
      return;
    }
    if (msg.t === "state" && VALID_STATES.has(msg.state)) {
      conn.info.state = msg.state;
      return;
    }
    if (msg.t === "ping") {
      ws.send(JSON.stringify({ t: "pong" }));
      return;
    }
    if (msg.t === "ack" && typeof msg.deliveryId === "string") {
      const waiter = pendingAcks.get(msg.deliveryId);
      if (waiter) {
        pendingAcks.delete(msg.deliveryId);
        clearTimeout(waiter.timer);
        const status = msg.status === "delivered" || msg.status === "queued" ? msg.status : "failed";
        waiter.resolve({
          status,
          ...(["channel", "wait", "task", "codex", "opencode", "queue"].includes(msg.via) ? { via: msg.via } : {}),
          ...(typeof msg.error === "string" ? { error: msg.error } : {}),
        });
      }
    }
  });

  ws.on("close", () => {
    if (conn) removeConnection(conn);
  });
  ws.on("error", () => {
    if (conn) removeConnection(conn);
  });
}

/** All currently alive local MCP agent processes connected over the singleton WS bridge. */
export function connectedBridgeAgents(boardId?: string): ConnectedBridgeAgent[] {
  const list = [...byId.values()].map(snapshotOf);
  if (boardId) {
    // Prefer agents attached to this board first, then other live local agents.
    return list.sort((a, b) => {
      const aHit = a.boards.includes(boardId) ? 1 : 0;
      const bHit = b.boards.includes(boardId) ? 1 : 0;
      if (aHit !== bHit) return bHit - aHit;
      return b.lastSeenAt.localeCompare(a.lastSeenAt);
    });
  }
  return list.sort((a, b) => b.lastSeenAt.localeCompare(a.lastSeenAt));
}

export function getBridgeAgent(connectionId: string): ConnectedBridgeAgent | null {
  const conn = byId.get(connectionId);
  return conn ? snapshotOf(conn) : null;
}

/** Rename a currently connected local agent from Studio and notify its MCP process immediately. */
export function renameBridgeAgent(connectionId: string, name: string): ConnectedBridgeAgent {
  const conn = byId.get(connectionId);
  if (!conn || conn.ws.readyState !== WebSocket.OPEN) {
    throw new Error("That agent is no longer connected.");
  }
  const clean = sanitizeAgentName(name);
  if (!clean) throw new Error("Give the agent a name.");
  const unique = pickUniqueAgentName(clean, "user", connectionId);
  conn.info.name = unique;
  conn.info.namedBy = "user";
  conn.info.lastSeenAt = new Date().toISOString();
  try {
    conn.ws.send(JSON.stringify({ t: "rename", name: unique }));
  } catch {}
  return snapshotOf(conn);
}

/** Find the best connected local bridge agent matching a key, kind, or board. */
export function matchBridgeAgent(opts: { key?: string; kind?: string; boardId?: string; cwd?: string }): ConnectedBridgeAgent | null {
  if (opts.key) {
    const direct = byId.get(opts.key);
    if (direct && direct.ws.readyState === WebSocket.OPEN) return snapshotOf(direct);
    // Never silently reroute a specific process-bound `bridge:<pid>` key to a different agent.
    if (opts.key.startsWith("bridge:")) return null;
  }
  const kind = opts.kind ? cleanKind(opts.kind) : undefined;
  const open = [...byId.values()].filter((c) => c.ws.readyState === WebSocket.OPEN);
  if (!open.length) return null;
  const score = (c: LiveConnection) => {
    let s = 0;
    if (kind && c.info.kind === kind) s += 100;
    if (opts.boardId && c.boardSet.has(opts.boardId)) s += 40;
    if (opts.cwd && c.info.cwd && c.info.cwd === opts.cwd) s += 20;
    if (c.info.state === "listening") s += 15;
    if (c.info.capabilities.channelPush) s += 10;
    return s;
  };
  const ranked = open
    .map((c) => ({ c, s: score(c) }))
    .filter((x) => !kind || x.c.info.kind === kind)
    .sort((a, b) => b.s - a.s || b.c.info.lastSeenAt.localeCompare(a.c.info.lastSeenAt));
  return ranked[0] ? snapshotOf(ranked[0].c) : null;
}

/** Push a comment payload over the singleton WebSocket to a live local agent and await its delivery ack. */
export function dispatchToBridgeAgent(connectionId: string, payload: BridgeDeliveryPayload, timeoutMs = 10_000): Promise<BridgeDeliveryResult> {
  const conn = byId.get(connectionId);
  if (!conn || conn.ws.readyState !== WebSocket.OPEN) {
    return Promise.resolve({ status: "failed", error: "That agent is no longer connected." });
  }
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      pendingAcks.delete(payload.deliveryId);
      resolve({ status: "failed", error: "The agent didn't acknowledge the message in time." });
    }, timeoutMs);
    timer.unref?.();
    pendingAcks.set(payload.deliveryId, { resolve, timer });
    try {
      conn.ws.send(JSON.stringify({ t: "deliver", ...payload }));
    } catch (e) {
      pendingAcks.delete(payload.deliveryId);
      clearTimeout(timer);
      resolve({ status: "failed", error: (e as Error).message });
    }
  });
}

export function closeAgentBridge(): void {
  if (heartbeat) {
    clearInterval(heartbeat);
    heartbeat = null;
  }
  for (const [, waiter] of pendingAcks) {
    clearTimeout(waiter.timer);
    waiter.resolve({ status: "failed", error: "Studio closed." });
  }
  pendingAcks.clear();
  for (const conn of byId.values()) {
    try {
      conn.ws.close(1001, "Studio closing");
    } catch {}
  }
  byId.clear();
  byPid.clear();
  if (wss) {
    try {
      wss.close();
    } catch {}
    wss = null;
  }
}
