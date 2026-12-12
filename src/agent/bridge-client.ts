/**
 * MCP-process-side singleton WebSocket bridge client.
 *
 * Lives strictly for the lifetime of this MCP stdio server process (which equals the host
 * coding agent's lifetime). Guarantees at most ONE WebSocket connection back to Glassine Studio
 * (`ws://127.0.0.1:<port>/agent-bridge`), keyed by `bridge:<process.pid>`.
 *
 * How a comment from Glassine reaches the agent, in order (each only when the one before can't):
 *   1. The agent is waiting inside `board_wait_comments`: that call returns with it.
 *   2. `board_listen` is running in the background, and returns with the comment: in Claude Code as
 *      an MCP task (mcp-wire.ts), in Antigravity as a tool call agy runs in the background (its
 *      mcp_config.json says so, see `checkAgyListen`). Either way the agent starts on it, idle or not.
 *   3. This Claude Code session was started with this server as a channel
 *      (`claude --dangerously-load-development-channels server:<name>`): a
 *      `notifications/claude/channel`. Only when the flag is on its command line (`channelFlagOn`):
 *      Claude Code drops channel messages from servers it wasn't started with, without a word.
 *   4. Codex or opencode: the harness's own command puts it in the agent's chat and starts a turn
 *      when idle (`codex queue`, `opencode api session.synthetic`), for the session its tool calls
 *      named (mcp-wire.ts).
 *   5. Otherwise it waits in an in-process queue: the agent's next Glassine tool call of any kind
 *      returns it (mcp.ts `guard`), and Studio shows it as queued.
 */
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFileSync, realpathSync, renameSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import type { McpServer } from "@modelcontextprotocol/server";
import WebSocket from "ws";
import { studioEndpoint } from "../util/studio.js";
import { processTable } from "../util/processes.js";
import { IS_WIN } from "../util/platform.js";
import { findBin, launchFor } from "./agents.js";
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
let welcomeWaiters: Array<{ minSeq: number; resolve: () => void }> = [];
let helloSeq = 0;

let ws: WebSocket | null = null;
let connectedPort: number | null = null;
let isConnected = false;
let isWelcomed = false;
let closed = false;
let reconnectTimer: NodeJS.Timeout | null = null;
let connectPromise: Promise<boolean> | null = null;

const attachedBoards = new Set<string>();
const pendingBoardOps: Array<Record<string, unknown>> = [];
const pendingQueue: QueuedBridgeDelivery[] = [];
const waiters: Waiter[] = [];

const GENERIC_SESSION_NAMES = new Set(["0", "1", "2", "main", "default", "claude", "claude code", "codex", "opencode", "antigravity", "agent"]);

/** Reject raw UUIDs / hex session hashes / auto-generated pane IDs so unnamed sessions get clean codenames. */
function isUsableSessionName(s: string): boolean {
  if (!s || GENERIC_SESSION_NAMES.has(s.toLowerCase())) return false;
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)) return false;
  if (/^[0-9a-f]{12,}$/i.test(s)) return false;
  if (/^(?:session|sess|conv|thread|pane|win|resume)[-_:]?[0-9a-f-]{8,}$/i.test(s)) return false;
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

/** Discover the host agent's real session name (Claude Code /rename, tmux session). */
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
    const table = await processTable(1500);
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
      // A pane named "<launcher>-<kind>-<id>" by a session launcher: the id part is the name.
      const raw = stdout.trim().replace(/^[a-z]+-(?:claude|codex|opencode|antigravity|agy)-/, "");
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

export type WakeMode = "task" | "channel" | "codex" | "opencode" | "wait";

/** How a comment would reach this agent right now (see the order at the top). */
export function wakeMode(): WakeMode {
  if (listenTasks.size && [...listenTasks.values()].some((t) => t.status === "working")) return "task";
  if (supportsChannelPush) return "channel";
  if (hostSession) return hostSession.kind;
  return "wait";
}

export function bridgeIdentity(): { key: string; name: string; kind: BridgeAgentKind; client: string; cwd: string; wakeMode: WakeMode } {
  syncClientVersionFromServer();
  refreshClaudeSessionName();
  return {
    key: connectionId,
    name: effectiveAgentName(),
    kind: agentKind,
    client: clientName,
    cwd: process.cwd(),
    wakeMode: wakeMode(),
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
      const targetSeq = sendHello();
      const t = setTimeout(resolve, 1000);
      t.unref?.();
      welcomeWaiters.push({
        minSeq: targetSeq,
        resolve: () => {
          clearTimeout(t);
          resolve();
        },
      });
    });
  }
  return effectiveAgentName();
}

/**
 * Whether Claude Code was started with this server as a channel. Its command line is the only
 * place that says so: `--dangerously-load-development-channels server:<name>` (or `--channels`),
 * where <name> is what this server is called in the agent's MCP config.
 */
export function channelFlagOn(commandLine: string, ourNames: Set<string>): boolean {
  const words = commandLine.split(/\s+/);
  for (let i = 0; i < words.length; i++) {
    if (words[i] !== "--channels" && words[i] !== "--dangerously-load-development-channels" && !/^--(dangerously-load-development-)?channels=/.test(words[i])) continue;
    const values = words[i].includes("=") ? [words[i].slice(words[i].indexOf("=") + 1)] : [];
    for (let j = i + 1; j < words.length && !words[j].startsWith("-"); j++) values.push(words[j]);
    for (const v of values.flatMap((x) => x.split(","))) {
      const m = /^server:(.+)$/.exec(v.replace(/^["']|["']$/g, ""));
      if (m && ourNames.has(m[1].toLowerCase())) return true;
    }
  }
  return false;
}

/** What this server is called in Claude Code's MCP config (user, project and .mcp.json entries that run it). */
function ourServerNames(): Set<string> {
  const names = new Set(["screenshotter", "glassine"]);
  const script = process.argv[1] ? path.resolve(process.argv[1]) : "";
  const isUs = (name: string, entry: unknown) => {
    const said = JSON.stringify(entry ?? "").toLowerCase();
    return /screenshotter|glassine/.test(name.toLowerCase()) || (script && said.includes(script.toLowerCase())) || /glassine|screenshotter/.test(said);
  };
  const take = (servers: unknown) => {
    if (servers && typeof servers === "object") for (const [name, entry] of Object.entries(servers)) if (isUs(name, entry)) names.add(name.toLowerCase());
  };
  const claudeHome = process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), ".claude");
  for (const file of [path.join(os.homedir(), ".claude.json"), path.join(claudeHome, ".claude.json")]) {
    try {
      const cfg = JSON.parse(readFileSync(file, "utf8")) as { mcpServers?: unknown; projects?: Record<string, { mcpServers?: unknown }> };
      take(cfg.mcpServers);
      for (const [dir, project] of Object.entries(cfg.projects ?? {})) if (path.resolve(dir) === path.resolve(process.cwd())) take(project?.mcpServers);
    } catch {}
  }
  try {
    take((JSON.parse(readFileSync(path.join(process.cwd(), ".mcp.json"), "utf8")) as { mcpServers?: unknown }).mcpServers);
  } catch {}
  return names;
}

let channelCheck: Promise<void> | null = null;

/** Look up the Claude Code process above this one and turn channel push on if it was started with us as a channel. */
function checkChannel(): Promise<void> {
  channelCheck ??= (async () => {
    try {
      // Command lines, from ps (macOS, Linux) or Windows' process list.
      const table = await processTable(2000, true);
      const names = ourServerNames();
      let pid = process.ppid;
      for (let i = 0; i < 32 && pid > 1; i++) {
        const p = table.get(pid);
        if (!p) break;
        // Windows quotes a program's path ("C:\…\claude.exe" …): the words are read without the quotes.
        const args = p.comm.replace(/"/g, "");
        // The native binary (…/claude, …\claude.exe), or Node running the npm one (node …/claude, …/claude-code/cli.js).
        const [exe = "", script = ""] = args.split(/\s+/);
        const claudeName = /(^|[\\/])claude(\.exe)?$/i;
        const isClaude = claudeName.test(exe) || (/(^|[\\/])node(\.exe)?$/i.test(exe) && claudeName.test(script)) || /@anthropic-ai[\\/]claude-code|claude-code[\\/]cli\.js/i.test(args);
        if (isClaude) {
          const on = channelFlagOn(args, names);
          if (process.env.GLASSINE_AGENT_CHANNEL_PUSH !== "0" && process.env.GLASSINE_AGENT_CHANNEL_PUSH !== "1") supportsChannelPush = on;
          if (ws && ws.readyState === WebSocket.OPEN) sendHello();
          return;
        }
        pid = p.ppid;
      }
    } catch {}
  })();
  return channelCheck;
}

/** Wire the MCP server instance & client identity once MCP initialization completes. */
export function configureBridgeClient(opts: { server?: McpServer; clientName?: string; clientVersion?: string; forceChannelPush?: boolean }) {
  if (opts.server) mcpServer = opts.server;
  let updated = false;
  if (typeof opts.clientName === "string" && opts.clientName) {
    clientName = opts.clientName;
    agentKind = detectBridgeKind(clientName);
    supportsChannelPush = opts.forceChannelPush ?? false;
    if (opts.forceChannelPush === undefined && agentKind === "claude") checkChannel();
    if (agentKind === "agy" && !process.env.SCREENSHOTTER_AGENT_IDENTITY) void checkAgyListen();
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

function sendHello(): number {
  syncClientVersionFromServer();
  refreshClaudeSessionName();
  const seq = ++helloSeq;
  const namedBy = currentNamedBy();
  const outboundName = namedBy === "explicit" ? explicitName ?? "" : namedBy === "session" ? sessionName ?? "" : "";
  sendJson({
    t: "hello",
    seq,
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
      wakeMode: wakeMode(),
    },
  });
  return seq;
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

  // Strategy 2: a background `board_listen` (Claude Code's task, Antigravity's call) returns with it.
  const task = [...listenTasks.values()].find((t) => t.status === "working" && (!t.boardId || t.boardId === payload.boardId));
  if (task) {
    completeListenTask(task, [item]);
    sendJson({ t: "ack", deliveryId: payload.deliveryId, status: "delivered", via: "task" });
    return;
  }

  // Strategy 3: Native MCP push-wake via Claude Code Channels (`notifications/claude/channel`),
  // only when this session was started with us as a channel (else Claude Code drops it silently).
  if (channelCheck) await channelCheck;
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

  // Strategy 4: Codex or opencode, through the harness's own command.
  const woke = await wakeHostSession(payload.prompt);
  if (woke) {
    sendJson({ t: "ack", deliveryId: payload.deliveryId, status: "delivered", via: woke });
    return;
  }

  // Strategy 5: Queue for the agent's next Glassine tool call (mcp.ts returns it with any result).
  pendingQueue.push(item);
  if (pendingQueue.length > 50) pendingQueue.shift();
  sendJson({ t: "ack", deliveryId: payload.deliveryId, status: "queued", via: "queue" });
}

// ---------------------------------------------------------------------------------------------
// Claude Code: `board_listen` as a background MCP task (mcp-wire.ts answers the protocol).

export interface ListenTask {
  id: string;
  boardId?: string;
  status: "working" | "completed" | "cancelled";
  createdAt: string;
  updatedAt: string;
  result?: { content: Array<{ type: "text"; text: string }> };
  /** Antigravity's `board_listen` call is waiting on this task (`untilListenTaskDone`). */
  onDone?: () => void;
}

function settle(t: ListenTask) {
  const done = t.onDone;
  t.onDone = undefined;
  done?.();
}

const listenTasks = new Map<string, ListenTask>();
let tasksSupported = false;

/** The agent's requests carry the MCP tasks extension: `board_listen` can run in the background. */
export function noteTasksSupported() {
  tasksSupported = true;
}
export function clientSupportsTasks(): boolean {
  return tasksSupported;
}
export function isListening(): boolean {
  return [...listenTasks.values()].some((t) => t.status === "working");
}

/** A new listening task; comments already waiting complete it at once. */
export function startListenTask(boardId?: string): ListenTask {
  const at = new Date().toISOString();
  const task: ListenTask = { id: `glassine-listen-${randomUUID()}`, ...(boardId ? { boardId } : {}), status: "working", createdAt: at, updatedAt: at };
  // One listener at a time: an older one still running is done (it would never hear anything).
  for (const t of listenTasks.values())
    if (t.status === "working") {
      Object.assign(t, { status: "cancelled", updatedAt: at });
      settle(t);
    }
  listenTasks.set(task.id, task);
  prune();
  void ensureBridgeConnected(boardId);
  const waiting = drainQueuedBridgeComments(boardId);
  if (waiting.length) completeListenTask(task, waiting);
  else sendJson({ t: "state", state: "listening" });
  sendHello();
  return task;
}

export function listenTask(id: string): ListenTask | undefined {
  return listenTasks.get(id);
}

export function cancelListenTask(id: string): ListenTask | undefined {
  const t = listenTasks.get(id);
  if (t?.status === "working") {
    Object.assign(t, { status: "cancelled", updatedAt: new Date().toISOString() });
    settle(t);
    if (!isListening()) sendJson({ t: "state", state: "idle" });
  }
  return t;
}

/** Until the task is done: a comment came, or the agent cancelled the call (`signal`). */
export function untilListenTaskDone(task: ListenTask, signal?: AbortSignal): Promise<ListenTask> {
  if (task.status !== "working") return Promise.resolve(task);
  return new Promise((resolve) => {
    const abort = () => cancelListenTask(task.id);
    task.onDone = () => {
      signal?.removeEventListener("abort", abort);
      resolve(task);
    };
    if (signal?.aborted) abort();
    else signal?.addEventListener("abort", abort, { once: true });
  });
}

function completeListenTask(task: ListenTask, items: QueuedBridgeDelivery[]) {
  const again = `When you've handled ${items.length === 1 ? "it" : "them"} and replied, call board_listen again so the next comment reaches you.`;
  task.status = "completed";
  task.updatedAt = new Date().toISOString();
  task.result = { content: [{ type: "text", text: `${items.map((i) => i.prompt).join("\n\n---\n\n")}\n\n${again}` }] };
  settle(task);
  if (!isListening()) sendJson({ t: "state", state: "idle" });
  sendHello();
}

/** Finished tasks stay answerable for an hour (Claude Code may ask again after reconnecting). */
function prune() {
  const old = Date.now() - 60 * 60_000;
  for (const [id, t] of listenTasks) if (t.status !== "working" && Date.parse(t.updatedAt) < old) listenTasks.delete(id);
}

// ---------------------------------------------------------------------------------------------
// Antigravity: `board_listen` as a tool call agy runs in the background. agy does that for a tool
// whose entry in its mcp_config.json says `"tools": {"board_listen": {"background": "always"}}`:
// the agent ends its turn while the call waits, and when the call returns (a comment came), agy
// starts a turn with the result, idle or not. agy ends any tool call after 3 minutes unless the
// server's entry says `"timeoutSeconds": -1` (an ended call wakes the agent too, for nothing), so
// that's needed as well. agy reads the file when a session starts, so what counts is what it said
// when this server started (agy starts its servers with the session). When Glassine's entry lacks
// either, Glassine adds them, for the person's next agy session (a timeout set by hand is kept).
// One-shot runs (`agy -p`, `agy acp`) wait for their background calls before finishing, so there
// `board_listen` never waits (Glassine's own chat runs agy that way).

export interface AgyListen {
  /** board_listen waits in the background in this session. */
  background: boolean;
  /** What Glassine found in agy's config: the setting already there, added now (from the next session), or no entry of Glassine's. */
  config: "on" | "added" | "missing" | "unreadable";
  headless: boolean;
  file: string;
}

let agyCheck: Promise<AgyListen> | null = null;
let agyBackground = false;

export function agyMcpConfigPath(): string {
  return process.env.GLASSINE_AGY_MCP_CONFIG || path.join(os.homedir(), ".gemini", "config", "mcp_config.json");
}

/** This session runs board_listen in the background (known once `checkAgyListen` has answered). */
export function listensInBackground(): boolean {
  return agyBackground;
}

export function checkAgyListen(): Promise<AgyListen> {
  agyCheck ??= (async () => {
    const file = agyMcpConfigPath();
    const config = agyListenConfig(file);
    const headless = await agyHeadless();
    agyBackground = config === "on" && !headless;
    if (agyBackground && ws && ws.readyState === WebSocket.OPEN) sendHello();
    return { background: agyBackground, config, headless, file };
  })();
  return agyCheck;
}

/** Whether Glassine's entries in agy's config run board_listen in the background; adds it when not. */
function agyListenConfig(file: string): AgyListen["config"] {
  let raw: string;
  let cfg: { mcpServers?: Record<string, { command?: unknown; args?: unknown; timeoutSeconds?: unknown; tools?: Record<string, Record<string, unknown>> }> };
  try {
    raw = readFileSync(file, "utf8");
    cfg = JSON.parse(raw);
  } catch {
    return "unreadable";
  }
  const ours = Object.values(cfg.mcpServers ?? {}).filter((e) => runsThisServer(e));
  if (!ours.length) return "missing";
  // No deadline, or one long enough that an idle agent is woken for nothing at most hourly.
  const untimed = (e: (typeof ours)[number]) => e.timeoutSeconds === -1 || (typeof e.timeoutSeconds === "number" && e.timeoutSeconds >= 3600);
  const listening = (e: (typeof ours)[number]) => e.tools?.board_listen?.background === "always" && untimed(e);
  if (ours.every(listening)) return "on";
  if (ours.some((e) => e.timeoutSeconds !== undefined && !untimed(e))) return "missing";
  for (const e of ours) {
    e.timeoutSeconds ??= -1;
    e.tools = { ...(e.tools ?? {}), board_listen: { ...(e.tools?.board_listen ?? {}), background: "always" } };
  }
  try {
    const indent = /^\{\r?\n(\t| +)"/.exec(raw)?.[1] ?? 2;
    const tmp = `${file}.glassine-${process.pid}`;
    writeFileSync(tmp, JSON.stringify(cfg, null, indent) + (raw.endsWith("\n") ? "\n" : ""));
    renameSync(tmp, file);
    return "added";
  } catch {
    return "unreadable";
  }
}

/** A server entry that starts this server: node running this script, or the app's `<app> mcp`. */
function runsThisServer(e: { command?: unknown; args?: unknown } | undefined): boolean {
  if (!e || typeof e.command !== "string") return false;
  const args = Array.isArray(e.args) ? e.args.map(String) : [];
  const real = (p: string) => {
    try {
      return realpathSync(p);
    } catch {
      return p;
    }
  };
  const script = process.argv[1] ? real(process.argv[1]) : "";
  if (script && args.some((a) => real(a) === script)) return true;
  // The app: `<app> mcp` starts this engine with the app's own binary (desktop/main.js).
  return args[0] === "mcp" && real(e.command) === real(process.execPath);
}

/** The agy that started this server is a one-shot run: `agy -p …`, `agy --print=…` or `agy acp`. */
async function agyHeadless(): Promise<boolean> {
  try {
    const table = await processTable(2000, true);
    let pid = process.ppid;
    for (let i = 0; i < 8 && pid > 1; i++) {
      const p = table.get(pid);
      if (!p) break;
      const args = p.comm.replace(/"/g, "");
      if (/(^|[\\/])(agy|antigravity)(\.exe)?(\s|$)/i.test(args)) return /(^|\s)(-p|--print|--prompt)(=|\s|$)|(^|\s)acp(\s|$)/.test(args);
      pid = p.ppid;
    }
  } catch {}
  return false;
}

// ---------------------------------------------------------------------------------------------
// Codex and opencode: the session this agent's tool calls named, woken with the harness's command.

let hostSession: { kind: "codex" | "opencode"; id: string } | null = null;

export function noteHostSession(kind: "codex" | "opencode", id: string) {
  if (!/^[\w.:-]{1,200}$/.test(id) || (hostSession?.kind === kind && hostSession.id === id)) return;
  const first = !hostSession;
  hostSession = { kind, id };
  if (first && ws && ws.readyState === WebSocket.OPEN) sendHello();
}

/**
 * Where a harness's command is: the test override, else PATH and the usual install places (on
 * Windows, where npm installs a .cmd launcher, the places findBin knows).
 */
function harnessCommand(name: "codex" | "opencode"): string[] {
  const override = process.env[name === "codex" ? "GLASSINE_CODEX_BIN" : "GLASSINE_OPENCODE_BIN"];
  if (override) return [override];
  if (IS_WIN) {
    const found = findBin(name);
    return found ? [found] : [];
  }
  return [name, `/opt/homebrew/bin/${name}`, `/usr/local/bin/${name}`, path.join(os.homedir(), ".local", "bin", name)];
}

/** Put the comment in the agent's chat with its harness's own command; the harness says how it went. */
async function wakeHostSession(prompt: string): Promise<"codex" | "opencode" | null> {
  const host = hostSession;
  if (!host) return null;
  const args =
    host.kind === "codex"
      ? ["queue", "--thread", host.id, "--message", prompt]
      : ["api", "session.synthetic", "--param", `sessionID=${host.id}`, "-d", JSON.stringify({ text: prompt })];
  for (const cmd of harnessCommand(host.kind)) {
    try {
      // A Windows .cmd launcher is read and its program run directly: cmd.exe can't pass the
      // comment's line breaks, and would read & | ^ % in it as its own.
      const launch = launchFor(cmd, args);
      const { stdout } = await runExec(launch.command, launch.args, { timeout: 20_000, maxBuffer: 4 * 1024 * 1024, env: { ...process.env, ...launch.env }, windowsHide: true });
      // Codex: "Queued message … for thread …". opencode: the message it admitted, as JSON.
      const ok = host.kind === "codex" ? /queued message/i.test(stdout) : /"type"\s*:\s*"synthetic"/.test(stdout);
      return ok ? host.kind : null;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENOENT") continue;
      return null;
    }
  }
  return null;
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

  if (ws && ws.readyState === WebSocket.OPEN && isWelcomed && connectedPort === port) {
    if (isNewBoard && boardId) sendJson({ t: "attach", boardId });
    return Promise.resolve(true);
  }
  if (ws && (ws.readyState === WebSocket.CONNECTING || (ws.readyState === WebSocket.OPEN && !isWelcomed)) && connectedPort === port && connectPromise) {
    return connectPromise;
  }

  // Close stale socket if Studio moved to a different port.
  if (ws) {
    try {
      ws.close();
    } catch {}
    ws = null;
    isConnected = false;
    isWelcomed = false;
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
        isWelcomed = true;
        if (typeof msg.name === "string" && msg.name.trim()) {
          studioAssignedName = msg.name.trim();
          if (msg.namedBy === "user") userRenamedByStudio = true;
        }
        clearTimeout(timeout);
        const ackSeq = typeof msg.seq === "number" ? msg.seq : Infinity;
        for (let i = welcomeWaiters.length - 1; i >= 0; i--) {
          if (ackSeq >= welcomeWaiters[i].minSeq) {
            const [w] = welcomeWaiters.splice(i, 1);
            w.resolve();
          }
        }
        for (const queued of pendingBoardOps.splice(0)) sendJson(queued);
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
        isWelcomed = false;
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
  const msg = {
    t: "board_ops",
    boardId: payload.boardId,
    rev: payload.rev,
    ops: payload.ops,
    onlyWorking: Boolean(payload.onlyWorking),
    agent: payload.agent || effectiveAgentName(),
    ...(payload.working ? { working: payload.working } : {}),
    ...(payload.presence ? { presence: payload.presence } : {}),
  };
  if (!isBridgeConnected() || !isWelcomed) {
    pendingBoardOps.push(msg);
    if (pendingBoardOps.length > 64) pendingBoardOps.shift();
    void ensureBridgeConnected(payload.boardId);
    return false;
  }
  return sendJson(msg);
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
  for (const w of welcomeWaiters.splice(0)) w.resolve();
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
