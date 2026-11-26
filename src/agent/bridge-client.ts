/**
 * MCP-process-side singleton WebSocket bridge client.
 *
 * Lives strictly for the lifetime of this MCP stdio server process (which equals the host
 * coding agent's lifetime). Guarantees at most ONE WebSocket connection back to Glassine Studio
 * (`ws://127.0.0.1:<port>/agent-bridge`), keyed by `bridge:<process.pid>`.
 *
 * Wake-up strategies when Glassine pushes a comment over the WebSocket:
 *   1. If the agent is actively waiting inside `board_wait_comments`, resolve it immediately.
 *   2. If the host supports Claude Code Channels (`claude/channel`), emit
 *      `notifications/claude/channel` over stdio to wake the live Claude session instantly.
 *   3. Otherwise, hold the payload in an in-process pending queue so the next `board_*` call
 *      (or Studio's direct CLI fallback for Codex/Antigravity/opencode) delivers it cleanly.
 */
import { execFile } from "node:child_process";
import { readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import WebSocket from "ws";
import { studioEndpoint } from "../util/studio.js";
import { AGENT_CODENAMES, type BridgeAgentKind, type BridgeDeliveryPayload, type BridgeNamedBy } from "./bridge.js";

const runExec = promisify(execFile);

export interface QueuedBridgeDelivery extends BridgeDeliveryPayload {
  receivedAt: string;
}

interface Waiter {
  boardId?: string;
  resolve: (items: QueuedBridgeDelivery[]) => void;
  timer: NodeJS.Timeout;
}

const connectionId = `bridge:${process.pid}`;
const localFallbackCodename = AGENT_CODENAMES[process.pid % AGENT_CODENAMES.length];
let mcpServer: McpServer | null = null;
let clientName = "";
let clientVersion = "";
let agentKind: BridgeAgentKind = "agent";
let explicitName: string | null = null;
let sessionName: string | null = null;
let studioAssignedName: string | null = null;
let userRenamedByStudio = false;
let supportsChannelPush = false;

let sessionDiscoveryPromise: Promise<void> | null = null;
let claudeSessionFile: string | null = null;
let sessionPollTimer: NodeJS.Timeout | null = null;
let welcomeWaiters: Array<() => void> = [];

let ws: WebSocket | null = null;
let connectedPort: number | null = null;
let isConnected = false;
let closed = false;
let reconnectTimer: NodeJS.Timeout | null = null;
let connectPromise: Promise<boolean> | null = null;

const attachedBoards = new Set<string>();
const pendingQueue: QueuedBridgeDelivery[] = [];
const waiters: Waiter[] = [];

const GENERIC_SESSION_NAMES = new Set(["0", "1", "2", "main", "default", "claude", "claude code", "codex", "opencode", "antigravity", "agent"]);

/** Reject raw UUIDs / hex session hashes / auto-generated pane IDs so unnamed sessions get clean codenames. */
function isUsableSessionName(s: string): boolean {
  if (!s || GENERIC_SESSION_NAMES.has(s.toLowerCase())) return false;
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)) return false;
  if (/^[0-9a-f]{12,}$/i.test(s)) return false;
  if (/^(?:session|sess|conv|thread|pane|win)[-_:]?[0-9a-f-]{8,}$/i.test(s)) return false;
  return true;
}

function sanitizeName(raw: unknown): string {
  return String(raw ?? "")
    .replace(/^@+/, "")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 48);
}

/** Read Claude Code's per-PID session record (~/.claude/sessions/<pid>.json) if present. */
function readClaudeSessionName(file: string): string | null {
  try {
    const s = JSON.parse(readFileSync(file, "utf8")) as { name?: unknown };
    const clean = sanitizeName(s?.name);
    return isUsableSessionName(clean) ? clean : null;
  } catch {
    return null;
  }
}

/** Discover the host agent's real session name (Claude Code /rename, tmux session) without Agentman. */
async function discoverHostSession(): Promise<void> {
  if (explicitName) return;
  const envName = sanitizeName(process.env.GLASSINE_AGENT_NAME);
  if (envName) {
    explicitName = envName;
    return;
  }
  const claudeHome = process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), ".claude");
  const sessionDir = path.join(claudeHome, "sessions");

  // 1. Walk ancestor PIDs to find a Claude Code session file (supports live /rename updates).
  try {
    const { stdout } = await runExec("ps", ["-axo", "pid=,ppid=,comm="], { timeout: 1500, maxBuffer: 4 * 1024 * 1024 });
    const table = new Map<number, { ppid: number; comm: string }>();
    for (const line of stdout.split("\n")) {
      const m = /^\s*(\d+)\s+(\d+)\s+(.*)$/.exec(line);
      if (m) table.set(Number(m[1]), { ppid: Number(m[2]), comm: m[3].trim() });
    }
    let pid = process.ppid;
    for (let i = 0; i < 32 && pid > 1; i++) {
      const candidate = path.join(sessionDir, `${pid}.json`);
      try {
        const raw = JSON.parse(readFileSync(candidate, "utf8")) as { sessionId?: string; name?: string };
        if (typeof raw?.sessionId === "string" && raw.sessionId) {
          claudeSessionFile = candidate;
          const nm = readClaudeSessionName(candidate);
          if (nm) sessionName = nm;
          break;
        }
      } catch {}
      const p = table.get(pid);
      if (!p) break;
      pid = p.ppid;
    }
  } catch {
    // Fallback: check direct parent PID only.
    const candidate = path.join(sessionDir, `${process.ppid}.json`);
    const nm = readClaudeSessionName(candidate);
    if (nm) {
      claudeSessionFile = candidate;
      sessionName = nm;
    }
  }

  // 2. If still unnamed, check tmux session name when running inside tmux.
  if (!sessionName && process.env.TMUX && process.env.TMUX_PANE) {
    try {
      const { stdout } = await runExec("tmux", ["display-message", "-p", "-t", process.env.TMUX_PANE, "#S"], { timeout: 1200 });
      const raw = stdout.trim().replace(/^agentman-[a-z-]+-/, "");
      const clean = sanitizeName(raw);
      if (isUsableSessionName(clean)) sessionName = clean;
    } catch {}
  }
}

function ensureSessionDiscovery(): Promise<void> {
  sessionDiscoveryPromise ??= discoverHostSession().catch(() => undefined);
  return sessionDiscoveryPromise;
}

function refreshClaudeSessionName() {
  if (!claudeSessionFile || explicitName || userRenamedByStudio) return;
  const next = readClaudeSessionName(claudeSessionFile);
  if (next && next !== sessionName) {
    sessionName = next;
    if (ws && ws.readyState === WebSocket.OPEN) sendHello();
  }
}

function startSessionPoll() {
  if (sessionPollTimer) return;
  sessionPollTimer = setInterval(refreshClaudeSessionName, 5000);
  sessionPollTimer.unref?.();
}

function currentNamedBy(): BridgeNamedBy {
  if (userRenamedByStudio) return "user";
  if (explicitName) return "explicit";
  if (sessionName) return "session";
  return "auto";
}

function effectiveAgentName(): string {
  if (userRenamedByStudio && studioAssignedName) return studioAssignedName;
  if (studioAssignedName) return studioAssignedName;
  if (explicitName) return explicitName;
  if (sessionName) return sessionName;
  return localFallbackCodename;
}

export function detectBridgeKind(name: string | undefined): BridgeAgentKind {
  const c = (name ?? "").toLowerCase();
  if (c.includes("claude")) return "claude";
  if (c.includes("codex") || c.includes("openai")) return "codex";
  if (c.includes("opencode")) return "opencode";
  if (c.includes("antigravity") || c.includes("agy") || c.includes("gemini")) return "agy";
  return "agent";
}

export function bridgeConnectionId(): string {
  return connectionId;
}

export function bridgeIdentity(): { key: string; name: string; kind: BridgeAgentKind; client: string; cwd: string; wakeMode: "channel" | "wait" } {
  syncClientVersionFromServer();
  refreshClaudeSessionName();
  return {
    key: connectionId,
    name: effectiveAgentName(),
    kind: agentKind,
    client: clientName,
    cwd: process.cwd(),
    wakeMode: supportsChannelPush ? "channel" : "wait",
  };
}

/** Explicitly name (or rename) this agent process (e.g. from `board_connect({ name })`). */
export async function setBridgeAgentName(name: string, boardId?: string): Promise<string> {
  const clean = sanitizeName(name);
  if (!clean) return effectiveAgentName();
  explicitName = clean;
  userRenamedByStudio = false;
  studioAssignedName = null;
  const connected = await ensureBridgeConnected(boardId);
  if (connected && ws && ws.readyState === WebSocket.OPEN) {
    await new Promise<void>((resolve) => {
      const t = setTimeout(resolve, 1000);
      t.unref?.();
      welcomeWaiters.push(() => {
        clearTimeout(t);
        resolve();
      });
      sendHello();
    });
  }
  return effectiveAgentName();
}

/** Wire the MCP server instance & client identity once MCP initialization completes. */
export function configureBridgeClient(opts: { server?: McpServer; clientName?: string; clientVersion?: string; forceChannelPush?: boolean }) {
  if (opts.server) mcpServer = opts.server;
  let updated = false;
  if (typeof opts.clientName === "string" && opts.clientName) {
    clientName = opts.clientName;
    agentKind = detectBridgeKind(clientName);
    supportsChannelPush = opts.forceChannelPush ?? agentKind === "claude";
    updated = true;
  }
  if (typeof opts.clientVersion === "string" && opts.clientVersion) {
    clientVersion = opts.clientVersion;
    updated = true;
  }
  if (process.env.GLASSINE_AGENT_CHANNEL_PUSH === "1") supportsChannelPush = true;
  if (process.env.GLASSINE_AGENT_CHANNEL_PUSH === "0") supportsChannelPush = false;
  const envName = sanitizeName(process.env.GLASSINE_AGENT_NAME);
  if (envName && envName !== explicitName) {
    explicitName = envName;
    updated = true;
  }
  if (process.env.SCREENSHOTTER_AGENT_IDENTITY) {
    try {
      const id = JSON.parse(process.env.SCREENSHOTTER_AGENT_IDENTITY) as { name?: string; kind?: string };
      const clean = sanitizeName(id.name);
      if (clean && !GENERIC_SESSION_NAMES.has(clean.toLowerCase())) explicitName = clean;
      if (id.kind) agentKind = detectBridgeKind(id.kind);
      updated = true;
    } catch {}
  }
  if (updated && ws && ws.readyState === WebSocket.OPEN) sendHello();
}

function syncClientVersionFromServer() {
  if (clientName || !mcpServer) return;
  const info = mcpServer.server.getClientVersion?.();
  if (info?.name) configureBridgeClient({ clientName: info.name, clientVersion: info.version });
}

function sendJson(msg: Record<string, unknown>): boolean {
  if (!ws || ws.readyState !== WebSocket.OPEN) return false;
  try {
    ws.send(JSON.stringify(msg));
    return true;
  } catch {
    return false;
  }
}

function sendHello() {
  syncClientVersionFromServer();
  refreshClaudeSessionName();
  const namedBy = currentNamedBy();
  const outboundName = namedBy === "explicit" ? explicitName ?? "" : namedBy === "session" ? sessionName ?? "" : "";
  sendJson({
    t: "hello",
    connectionId,
    pid: process.pid,
    kind: agentKind,
    name: outboundName,
    namedBy,
    client: clientName ? `${clientName}${clientVersion ? `/${clientVersion}` : ""}` : "",
    cwd: process.cwd(),
    boards: [...attachedBoards],
    capabilities: {
      channelPush: supportsChannelPush,
      waitTool: true,
    },
  });
}

function scheduleReconnect() {
  if (closed || reconnectTimer) return;
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    if (!closed) void ensureBridgeConnected();
  }, 3000);
  reconnectTimer.unref?.();
}

async function handleDelivery(payload: BridgeDeliveryPayload) {
  const item: QueuedBridgeDelivery = { ...payload, receivedAt: new Date().toISOString() };

  // Strategy 1: If the agent is actively awaiting `board_wait_comments`, wake it immediately.
  const idx = waiters.findIndex((w) => !w.boardId || w.boardId === payload.boardId);
  if (idx >= 0) {
    const [w] = waiters.splice(idx, 1);
    clearTimeout(w.timer);
    sendJson({ t: "ack", deliveryId: payload.deliveryId, status: "delivered", via: "wait" });
    w.resolve([item]);
    if (!waiters.length) sendJson({ t: "state", state: "idle" });
    return;
  }

  // Strategy 2: Native MCP push-wake via Claude Code Channels (`notifications/claude/channel`).
  if (supportsChannelPush && mcpServer) {
    try {
      await mcpServer.server.notification({
        method: "notifications/claude/channel",
        params: {
          content: payload.prompt,
          meta: {
            source: "glassine",
            board: payload.boardId,
            boardName: payload.boardName,
            threads: payload.threads.map((t) => t.id).join(","),
          },
        },
      });
      sendJson({ t: "ack", deliveryId: payload.deliveryId, status: "delivered", via: "channel" });
      return;
    } catch (e) {
      // Fall through to queue if channel notification failed.
      pendingQueue.push(item);
      sendJson({ t: "ack", deliveryId: payload.deliveryId, status: "queued", via: "queue", error: (e as Error).message });
      return;
    }
  }

  // Strategy 3: Queue for next board tool call (and Studio may also fall back to direct CLI run).
  pendingQueue.push(item);
  if (pendingQueue.length > 50) pendingQueue.shift();
  sendJson({ t: "ack", deliveryId: payload.deliveryId, status: "queued", via: "queue" });
}

/**
 * Idempotently ensure THIS MCP process has its single WebSocket connected to Studio.
 * Calling this repeatedly never creates duplicate sockets — it only attaches `boardId` if new.
 */
export function ensureBridgeConnected(boardId?: string): Promise<boolean> {
  if (closed) return Promise.resolve(false);
  // Skip inside in-app one-shot chat runs (which Studio already orchestrates directly via chat.ts).
  if (process.env.SCREENSHOTTER_PIN_LIBRARY === "1" && process.env.GLASSINE_BRIDGE_FORCE !== "1") {
    return Promise.resolve(false);
  }
  const isNewBoard = Boolean(boardId && !attachedBoards.has(boardId));
  if (boardId) attachedBoards.add(boardId);

  const ep = studioEndpoint();
  const port = ep?.port;
  if (!port) return Promise.resolve(false);

  if (ws && ws.readyState === WebSocket.OPEN && connectedPort === port) {
    if (isNewBoard && boardId) sendJson({ t: "attach", boardId });
    return Promise.resolve(true);
  }
  if (ws && ws.readyState === WebSocket.CONNECTING && connectedPort === port && connectPromise) {
    return connectPromise;
  }

  // Close stale socket if Studio moved to a different port.
  if (ws) {
    try {
      ws.close();
    } catch {}
    ws = null;
    isConnected = false;
  }

  connectedPort = port;
  const sock = new WebSocket(`ws://127.0.0.1:${port}/agent-bridge`);
  ws = sock;

  connectPromise = new Promise<boolean>((resolve) => {
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      connectPromise = null;
      resolve(ok);
    };
    const timeout = setTimeout(() => finish(false), 2500);
    timeout.unref?.();

    sock.on("open", () => {
      if (ws !== sock || closed) return finish(false);
      isConnected = true;
      void ensureSessionDiscovery().finally(() => {
        if (ws === sock && sock.readyState === WebSocket.OPEN) {
          sendHello();
          startSessionPoll();
        }
      });
    });

    sock.on("message", (raw) => {
      let msg: any;
      try {
        msg = JSON.parse(String(raw));
      } catch {
        return;
      }
      if (msg.t === "welcome") {
        if (typeof msg.name === "string" && msg.name.trim()) {
          studioAssignedName = msg.name.trim();
          if (msg.namedBy === "user") userRenamedByStudio = true;
        }
        clearTimeout(timeout);
        for (const w of welcomeWaiters.splice(0)) w();
        finish(true);
        return;
      }
      if (msg.t === "rename" && typeof msg.name === "string" && msg.name.trim()) {
        studioAssignedName = msg.name.trim();
        userRenamedByStudio = true;
        return;
      }
      if (msg.t === "deliver" && typeof msg.deliveryId === "string" && typeof msg.prompt === "string") {
        void handleDelivery(msg as BridgeDeliveryPayload);
      }
    });

    sock.on("close", () => {
      clearTimeout(timeout);
      if (ws === sock) {
        ws = null;
        isConnected = false;
      }
      finish(false);
      if (!closed) scheduleReconnect();
    });

    sock.on("error", () => {
      clearTimeout(timeout);
      finish(false);
    });
  });

  return connectPromise;
}

export function isBridgeConnected(): boolean {
  return isConnected && Boolean(ws && ws.readyState === WebSocket.OPEN);
}

/** Push a committed local MCP board change immediately to Studio over the singleton WS bridge. */
export function notifyBridgeBoardOps(payload: {
  boardId: string;
  rev: number;
  ops: unknown[];
  onlyWorking?: boolean;
  agent?: string;
  working?: string[];
  presence?: unknown[];
}): boolean {
  if (!payload.boardId) return false;
  attachedBoards.add(payload.boardId);
  if (!isBridgeConnected()) {
    void ensureBridgeConnected(payload.boardId);
    return false;
  }
  return sendJson({
    t: "board_ops",
    boardId: payload.boardId,
    rev: payload.rev,
    ops: payload.ops,
    onlyWorking: Boolean(payload.onlyWorking),
    agent: payload.agent || effectiveAgentName(),
    ...(payload.working ? { working: payload.working } : {}),
    ...(payload.presence ? { presence: payload.presence } : {}),
  });
}

/** Drain any queued comment deliveries waiting for this MCP process. */
export function drainQueuedBridgeComments(boardId?: string): QueuedBridgeDelivery[] {
  if (!pendingQueue.length) return [];
  if (!boardId) return pendingQueue.splice(0);
  const matched: QueuedBridgeDelivery[] = [];
  for (let i = pendingQueue.length - 1; i >= 0; i--) {
    if (pendingQueue[i].boardId === boardId) matched.unshift(...pendingQueue.splice(i, 1));
  }
  return matched;
}

/** Wait on the singleton WS for incoming comments (used by `board_wait_comments`). */
export async function waitForBridgeComments(boardId?: string, timeoutSeconds = 60): Promise<QueuedBridgeDelivery[]> {
  await ensureBridgeConnected(boardId);
  const queued = drainQueuedBridgeComments(boardId);
  if (queued.length) return queued;
  const ms = Math.max(1000, Math.min(300_000, Math.round(timeoutSeconds * 1000)));
  sendJson({ t: "state", state: "listening" });
  return new Promise((resolve) => {
    const waiter: Waiter = {
      boardId,
      resolve,
      timer: setTimeout(() => {
        const i = waiters.indexOf(waiter);
        if (i >= 0) waiters.splice(i, 1);
        if (!waiters.length) sendJson({ t: "state", state: "idle" });
        resolve([]);
      }, ms),
    };
    waiters.push(waiter);
  });
}

/** Close the singleton WebSocket cleanly when this MCP process exits. */
export function closeBridgeClient(): void {
  closed = true;
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  if (sessionPollTimer) {
    clearInterval(sessionPollTimer);
    sessionPollTimer = null;
  }
  for (const w of welcomeWaiters.splice(0)) w();
  for (const w of waiters.splice(0)) {
    clearTimeout(w.timer);
    w.resolve([]);
  }
  if (ws) {
    try {
      ws.close(1000, "Agent exiting");
    } catch {}
    ws = null;
  }
  isConnected = false;
}
