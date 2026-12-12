#!/usr/bin/env tsx
/**
 * End-to-end verification of Phase 1's Zero-Agentman Singleton WebSocket Agent Bridge
 * and human-first comments:
 *   1. Studio writes its library + port into studio.json and attaches /agent-bridge.
 *   2. Real MCP stdio child (Claude Code) declares experimental["claude/channel"],
 *      auto-connects its singleton WS, and remains strictly idempotent across repeated
 *      board_connect & board_* tool calls (never > 1 connection per process).
 *   3. Human-first comment posts immediately without Agentman, then dispatches over WS
 *      and wakes Claude Code via `notifications/claude/channel`.
 *   4. Killing the MCP process immediately tears down the WS connection (process-bound).
 *   5. Non-channel MCP child (Codex) receives comments instantly via `board_wait_comments`.
 */
import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";

const tmp = mkdtempSync(path.join(os.tmpdir(), "glassine-bridge-test-"));
const studioFile = path.join(tmp, "studio.json");
process.env.SCREENSHOTTER_OUTPUT_DIR = tmp;
process.env.SCREENSHOTTER_STUDIO_FILE = studioFile;
process.env.SCREENSHOTTER_NO_ACCOUNT = "1";
// Agents name themselves from Claude Code's session records or tmux: clear both, so the session
// this runs in (if any) doesn't lend them its name.
process.env.CLAUDE_CONFIG_DIR = path.join(tmp, "claude-home");
delete process.env.TMUX;
delete process.env.TMUX_PANE;

// A stand-in for the `claude` command: the MCP server looks at the Claude Code process above it to
// see whether it was started with Glassine as a channel. It runs the server as its child.
const bin = path.join(tmp, "bin");
mkdirSync(bin);
const fakeClaude = path.join(bin, "claude");
writeFileSync(
  fakeClaude,
  `#!${process.execPath}\nconst { spawn } = require("node:child_process");\nconst c = spawn(process.execPath, [${JSON.stringify(path.resolve("dist/index.js"))}], { stdio: "inherit" });\nc.on("exit", (code) => process.exit(code ?? 1));\nprocess.on("SIGTERM", () => c.kill("SIGTERM"));\n`,
);
chmodSync(fakeClaude, 0o755);
const fakeAgy = path.join(bin, "agy");
writeFileSync(fakeAgy, readFileSync(fakeClaude, "utf8"));
chmodSync(fakeAgy, 0o755);
// Antigravity's MCP config, as Glassine finds it (its own entry: Node running this server).
const agyConfig = path.join(tmp, "agy-mcp_config.json");
process.env.GLASSINE_AGY_MCP_CONFIG = agyConfig;
const CHANNEL = ["--dangerously-load-development-channels", "server:screenshotter"];
// Stand-ins for the codex and opencode commands: they keep what they're asked and answer as the real ones do.
const harnessCalls = path.join(tmp, "harness-calls.jsonl");
const fakeHarness = (name: string, answer: string) => {
  const f = path.join(bin, `fake-${name}`);
  writeFileSync(f, `#!${process.execPath}\nrequire("node:fs").appendFileSync(${JSON.stringify(harnessCalls)}, JSON.stringify({ cmd: ${JSON.stringify(name)}, args: process.argv.slice(2) }) + "\\n");\nprocess.stdout.write(${JSON.stringify(answer)});\n`);
  chmodSync(f, 0o755);
  return f;
};
process.env.GLASSINE_CODEX_BIN = fakeHarness("codex", "Queued message m1 for thread thread-123.\n");
process.env.GLASSINE_OPENCODE_BIN = fakeHarness("opencode", '{"data":{"id":"msg_1","type":"synthetic","payload":{"text":"…"}}}');
const callsOf = (cmd: string) => {
  try {
    return readFileSync(harnessCalls, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)).filter((c) => c.cmd === cmd);
  } catch {
    return [];
  }
};

const { startStudio } = await import("../src/studio/server.js");
const { channelFlagOn } = await import("../src/agent/bridge-client.js");
const { createBoard, changeBoard } = await import("../src/board/store.js");

let failed = 0;
const check = (ok: unknown, what: string) => {
  console.log(`${ok ? "PASS" : "FAIL"} ${what}`);
  if (!ok) failed++;
};

const studio = await startStudio(0, false);
const port = (studio.address() as AddressInfo).port;
const base = `http://127.0.0.1:${port}`;

const note = JSON.parse(readFileSync(studioFile, "utf8")) as { folder: string; port: number };
check(note.port === port && path.resolve(note.folder) === path.resolve(tmp), `Studio writes folder & bridge port (${port}) to studio.json`);

// Seed a board with one artboard so comments can anchor to it.
const board = createBoard("Bridge Test Board", "studio");
changeBoard(
  board.id,
  [
    {
      op: "add",
      page: board.pages[0].id,
      parent: null,
      ids: ["hero1"],
      nodes: {
        hero1: { id: "hero1", type: "frame", name: "Hero", parent: null, children: [], style: { width: "1200px", height: "800px", left: "0px", top: "0px" } },
      },
    },
  ],
  "studio",
);

async function api(p: string, body?: unknown) {
  const r = await fetch(base + p, {
    method: body !== undefined ? "POST" : "GET",
    headers: body !== undefined ? { "Content-Type": "application/json", "X-Screenshotter": "studio" } : {},
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  return { status: r.status, json: await r.json() };
}

class McpHarness {
  proc: ChildProcessWithoutNullStreams;
  private seq = 1;
  private buf = "";
  private pending = new Map<number, { resolve: (v: any) => void; reject: (e: Error) => void }>();
  notifications: Array<{ method: string; params?: any }> = [];
  private notifWaiters: Array<{ test: (n: any) => boolean; resolve: (n: any) => void }> = [];

  /** `claude`: started under the stand-in `claude` (or `launcher`) command with these flags (else straight from Node). */
  constructor(envExtra: Record<string, string | undefined> = {}, claude?: string[], launcher = fakeClaude, opts?: { cwd?: string }) {
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      SCREENSHOTTER_OUTPUT_DIR: tmp,
      SCREENSHOTTER_STUDIO_FILE: studioFile,
      SCREENSHOTTER_NO_ACCOUNT: "1",
    };
    for (const [k, v] of Object.entries(envExtra)) {
      if (v === undefined) delete env[k];
      else env[k] = v;
    }
    this.proc = spawn(claude ? launcher : process.execPath, claude ?? [path.resolve("dist/index.js")], {
      cwd: opts?.cwd,
      env,
      stdio: ["pipe", "pipe", "pipe"],
    });
    this.proc.stdout.setEncoding("utf8");
    this.proc.stdout.on("data", (chunk: string) => {
      this.buf += chunk;
      for (let i = this.buf.indexOf("\n"); i >= 0; i = this.buf.indexOf("\n")) {
        const line = this.buf.slice(0, i).trim();
        this.buf = this.buf.slice(i + 1);
        if (!line) continue;
        let msg: any;
        try {
          msg = JSON.parse(line);
        } catch {
          continue;
        }
        if (typeof msg.id === "number" && this.pending.has(msg.id)) {
          const p = this.pending.get(msg.id)!;
          this.pending.delete(msg.id);
          if (msg.error) p.reject(new Error(msg.error.message || JSON.stringify(msg.error)));
          else p.resolve(msg.result);
        } else if (typeof msg.method === "string") {
          this.notifications.push(msg);
          for (const w of this.notifWaiters.splice(0)) {
            if (w.test(msg)) w.resolve(msg);
            else this.notifWaiters.push(w);
          }
        }
      }
    });
  }

  /** Sent with every request on protocol revision 2026-07-28 (Claude Code's envelope). */
  meta: Record<string, unknown> | null = null;

  request(method: string, params: Record<string, unknown> = {}): Promise<any> {
    if (this.meta) params = { ...params, _meta: { ...this.meta, ...((params._meta as object) ?? {}) } };
    const id = this.seq++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.proc.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`);
    });
  }

  notify(method: string, params: Record<string, unknown> = {}) {
    this.proc.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", method, params })}\n`);
  }

  waitNotification(test: (n: any) => boolean, ms = 5000): Promise<any> {
    const hit = this.notifications.find(test);
    if (hit) return Promise.resolve(hit);
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("Timed out waiting for MCP notification")), ms);
      this.notifWaiters.push({
        test,
        resolve: (n) => {
          clearTimeout(timer);
          resolve(n);
        },
      });
    });
  }

  async init(name: string, version = "2.1.80") {
    const res = await this.request("initialize", {
      protocolVersion: "2024-11-05",
      capabilities: {},
      clientInfo: { name, version },
    });
    this.notify("notifications/initialized", {});
    return res;
  }

  /** Revision 2026-07-28, as Claude Code opens it: no initialize; who it is and what it can do on every request. */
  async initModern(name: string, version = "2.1.332", tasks = true) {
    this.meta = {
      "io.modelcontextprotocol/protocolVersion": "2026-07-28",
      "io.modelcontextprotocol/clientInfo": { name, version },
      "io.modelcontextprotocol/clientCapabilities": { ...(tasks ? { extensions: { "io.modelcontextprotocol/tasks": {} } } : {}) },
    };
    return this.request("server/discover", {});
  }

  async callTool(name: string, args: Record<string, unknown> = {}, meta?: Record<string, unknown>) {
    const res = await this.request("tools/call", { name, arguments: args, ...(meta ? { _meta: meta } : {}) });
    // Glassine's notes (a reminder to listen, comments that came while busy) go before the answer.
    const txt = (res?.content ?? []).find((c: any) => !/^(Glassine: |New from the person in Glassine)/.test(String(c.text)))?.text ?? "";
    try {
      return JSON.parse(txt);
    } catch {
      return txt;
    }
  }

  kill() {
    this.proc.kill("SIGKILL");
  }
}

async function waitFor(fn: () => Promise<boolean>, ms = 4000): Promise<boolean> {
  const start = Date.now();
  while (Date.now() - start < ms) {
    if (await fn()) return true;
    await new Promise((r) => setTimeout(r, 80));
  }
  return false;
}

// 1. Two Claude Code MCP processes simultaneously: distinct unique names, experimental claude/channel, idempotency, push-wake.
// 0. Reading the flag off Claude Code's command line.
const ours = new Set(["screenshotter", "glassine"]);
check(
  channelFlagOn("/Users/a/.local/bin/claude --dangerously-load-development-channels server:screenshotter --resume abc", ours) &&
    channelFlagOn("node /usr/local/bin/claude --dangerously-load-development-channels=server:glassine", ours) &&
    channelFlagOn("claude --channels plugin:telegram@official --dangerously-load-development-channels server:other server:screenshotter", ours) &&
    !channelFlagOn("claude --resume abc", ours) &&
    !channelFlagOn("claude --channels plugin:telegram@official", ours) &&
    !channelFlagOn("claude --dangerously-load-development-channels server:webhook", ours) &&
    !channelFlagOn("claude --resume server:screenshotter", ours),
  "Channel push is on only when Claude Code was started with this server as a channel",
);

const claude = new McpHarness({}, CHANNEL);
const initRes = await claude.init("claude-code", "2.1.80");
check(Boolean(initRes?.capabilities?.experimental?.["claude/channel"]), "MCP server advertises experimental claude/channel push-wake capability");

const autoConnected = await waitFor(async () => {
  const r = await api("/api/agents-connected");
  return r.json.agents?.some((a: any) => a.bridge);
});
check(autoConnected, "Claude Code MCP process auto-connects its singleton WS bridge on initialize");

// Repeated board_connect + board_read must remain strictly 1 connection for this PID.
const c1 = await claude.callTool("board_connect", { board: board.id });
const c2 = await claude.callTool("board_connect", { board: board.id });
await claude.callTool("board_read", { board: board.id, what: "overview" });
const connectedList = (await api("/api/agents-connected")).json.agents.filter((a: any) => a.bridge);
check(
  c1.connected === true && c2.connectionId === c1.connectionId && c1.wakeMode === "channel" && connectedList.length === 1 && c1.name === "Amber",
  `Idempotent singleton bridge keeps 1 connection (${c1.connectionId}) with clean codename "${c1.name}" (not generic "Claude Code" or UUID)`,
);

// Second simultaneous Claude Code process gets its own distinct codename ("Cedar"), never colliding with the first!
const claude2 = new McpHarness({}, CHANNEL);
await claude2.init("claude-code", "2.1.80");
const cSecond = await claude2.callTool("board_connect", { board: board.id });
const twoConnected = (await api("/api/agents-connected")).json.agents.filter((a: any) => a.bridge);
check(
  twoConnected.length === 2 && cSecond.name === "Cedar" && cSecond.name !== c1.name,
  `Second simultaneous Claude Code gets its own unique codename ("${cSecond.name}" != "${c1.name}")`,
);

// Explicit rename via board_connect({ name }) updates the agent's live name cleanly.
const cNamed = await claude2.callTool("board_connect", { board: board.id, name: "hero-designer" });
check(cNamed.name === "hero-designer", `board_connect({ name }) sets agent's live name to "${cNamed.name}"`);

// Inline Studio rename via POST /api/bridge/rename updates Studio AND pushes the new name to the MCP process.
const renamed = await api("/api/bridge/rename", { connectionId: c1.connectionId, name: "pricing-ui", boardId: board.id });
await new Promise((r) => setTimeout(r, 150));
const c1AfterRename = await claude.callTool("board_connect", { board: board.id });
check(
  renamed.status === 200 && renamed.json.agent?.name === "pricing-ui" && c1AfterRename.name === "pricing-ui",
  `Studio rename updates both Studio and MCP process identity to "${c1AfterRename.name}"`,
);

// 2. Human-first comment posts immediately with zero Agentman.
const humanPost = await api("/api/board/comment", {
  do: "new",
  id: board.id,
  anchor: { layer: "hero1", at: { x: 0.5, y: 0.5 } },
  text: "Make the hero headline 64px and add more top padding.",
});
check(humanPost.status === 200 && humanPost.json.thread?.id && !humanPost.json.thread.messages[0].pending, "Human-first comment posts immediately without requiring an agent or Agentman");

// 3. Dispatch comment to our own live Claude Code agent -> instant notifications/claude/channel wake (ONLY to that agent)!
const wakePromise = claude.waitNotification((n) => n.method === "notifications/claude/channel");
const disp = await api("/api/board/comment", {
  do: "dispatch",
  id: board.id,
  threads: [humanPost.json.thread.id],
  to: [c1.connectionId],
});
const notif = await wakePromise;
check(
  disp.status === 200 &&
    notif?.params?.meta?.board === board.id &&
    String(notif?.params?.content ?? "").includes("Make the hero headline 64px") &&
    claude2.notifications.filter((n) => n.method === "notifications/claude/channel").length === 0,
  "Dispatching a comment wakes ONLY the targeted Claude Code agent over its singleton WS via notifications/claude/channel",
);

// Wait briefly for delivery receipt to persist on the message.
const receiptOk = await waitFor(async () => {
  const c = (await api(`/api/board/comments?id=${board.id}`)).json;
  const msg = c.threads?.[0]?.messages?.[0];
  return msg?.delivery?.[c1.connectionId]?.status === "delivered" && msg?.delivery?.[c1.connectionId]?.via === "channel";
});
check(receiptOk, "Studio records delivered (via: channel) receipt on the comment");

// Agent replies via board_comment using its renamed name ("pricing-ui").
const replyRes = await claude.callTool("board_comment", {
  board: board.id,
  comment: humanPost.json.thread.id,
  reply: "Updated hero headline to 64px with extra padding.",
});
const afterReply = (await api(`/api/board/comments?id=${board.id}`)).json;
check(
  replyRes.messages === 2 && afterReply.threads?.[0]?.messages?.[1]?.authorName === "pricing-ui" && afterReply.threads?.[0]?.messages?.[1]?.agentKind === "claude",
  "Claude Code replies directly into the thread under its individual agent name (pricing-ui)",
);

// 4. Killing agent #1 removes ONLY agent #1 and NEVER reroutes its dispatches to agent #2 (even though both are Claude Code).
claude.kill();
const claude1Gone = await waitFor(async () => {
  const r = await api("/api/agents-connected");
  return r.json.agents.filter((a: any) => a.bridge).length === 1 && r.json.agents[0].connectionId === cSecond.connectionId;
});
check(claude1Gone, "Killing agent #1 immediately removes it while keeping agent #2 connected");

const staleDispatch = await api("/api/board/comment", {
  do: "dispatch",
  id: board.id,
  threads: [humanPost.json.thread.id],
  to: [c1.connectionId],
});
check(
  staleDispatch.status >= 400 && claude2.notifications.filter((n) => n.method === "notifications/claude/channel").length === 0,
  "Disconnected agent #1 cannot be dispatched to and never silently reroutes to sibling Claude Code agent #2",
);

claude2.kill();
const claudeGone = await waitFor(async () => {
  const r = await api("/api/agents-connected");
  return r.json.agents.filter((a: any) => a.bridge).length === 0;
});
const afterKillAgents = (await api(`/api/board/agents?id=${board.id}`)).json;
check(
  claudeGone && afterKillAgents.bridge?.length === 0 && afterKillAgents.others?.length === 0,
  "After all agents disconnect, taggable list is empty (active-connection-only rule)",
);

// 5. Non-channel agent (Codex) receives comments instantly via board_wait_comments.
const codex = new McpHarness();
await codex.init("codex-cli", "1.0.0");
const codexConnected = await waitFor(async () => {
  const r = await api("/api/agents-connected");
  return r.json.agents?.some((a: any) => a.bridge && a.connectionId === `bridge:${codex.proc.pid}`);
});
const codexConnId = `bridge:${codex.proc.pid}`;
check(codexConnected, "Codex MCP process auto-connects its singleton WS bridge");

const waitPromise = codex.callTool("board_wait_comments", { board: board.id, timeoutSeconds: 10 });
// Wait until Codex transitions to listening state on the bridge.
await waitFor(async () => {
  const r = await api("/api/agents-connected");
  return r.json.agents?.some((a: any) => a.connectionId === codexConnId && a.state === "listening");
});
const humanPost2 = await api("/api/board/comment", {
  do: "new",
  id: board.id,
  anchor: { layer: "hero1" },
  text: "Switch hero background to warm cream.",
  to: [codexConnId],
});
const waited = await waitPromise;
check(
  humanPost2.status === 200 && waited?.received?.length === 1 && String(waited.received[0].prompt).includes("Switch hero background to warm cream"),
  "Codex wakes immediately via board_wait_comments when a comment is dispatched over the WS bridge",
);

codex.kill();
const codexGone = await waitFor(async () => (await api("/api/agents-connected")).json.agents.filter((a: any) => a.bridge).length === 0);
check(codexGone, "Killing Codex immediately removes its WS connection too");

// 6. Claude Code started without the channel: Claude Code would drop a channel message without a
// word, so it isn't sent. The comment is queued, shown as queued, and comes with the agent's next
// Glassine tool call, whatever it is.
const plain = new McpHarness({}, []);
await plain.init("claude-code", "2.1.80");
const plainConn = await plain.callTool("board_connect", { board: board.id });
check(plainConn.wakeMode === "wait", `Claude Code started without the channel isn't treated as one (wakeMode ${plainConn.wakeMode})`);
const humanPost3 = await api("/api/board/comment", {
  do: "new",
  id: board.id,
  anchor: { layer: "hero1" },
  text: "Tighten the hero's line height.",
  to: [plainConn.connectionId],
});
const queuedReceipt = await waitFor(async () => {
  const c = (await api(`/api/board/comments?id=${board.id}`)).json;
  const t = c.threads?.find((x: any) => x.id === humanPost3.json.thread?.id);
  return t?.messages?.[0]?.delivery?.[plainConn.connectionId]?.status === "queued";
});
check(
  humanPost3.status === 200 && queuedReceipt && !plain.notifications.some((n) => n.method === "notifications/claude/channel"),
  "Without the channel, the comment is recorded as queued and no channel message is sent",
);
const nextStep = await plain.request("tools/call", { name: "board_read", arguments: { board: board.id, what: "overview" } });
const said = (nextStep?.content ?? []).map((c: any) => c.text ?? "").join("\n");
const again = await plain.request("tools/call", { name: "board_read", arguments: { board: board.id, what: "overview" } });
check(
  said.includes("Tighten the hero's line height.") && said.includes("board_comment") && !(again?.content ?? []).some((c: any) => String(c.text).includes("Tighten the hero")),
  "The queued comment comes with the agent's next tool call (board_read here), once",
);
check(String(nextStep?.content?.[0]?.text).includes("Tighten the hero's line height."), "It comes first in that result, so a long result (cut or saved to a file by the agent) can't hide it");
plain.kill();

// 7. Claude Code on protocol revision 2026-07-28 with the tasks extension: board_listen comes back
// as a task at once, and a comment completes it (Claude starts on it even when idle).
const modern = new McpHarness({}, []);
const discovered = await modern.initModern("claude-code");
check(discovered?.serverInfo?.name === "screenshotter" || Boolean(discovered?.capabilities), "A Claude Code client on revision 2026-07-28 is served (server/discover)");
const mConnRaw = await modern.request("tools/call", { name: "board_connect", arguments: { board: board.id } });
const mConn = JSON.parse(mConnRaw.content.find((c: any) => !String(c.text).startsWith("Glassine: ")).text);
check(String(mConnRaw?.content?.[0]?.text).includes("call board_listen once now"), "Claude Code that isn't listening is told to call board_listen, first in its first tool's result");
const mRead = await modern.request("tools/call", { name: "board_read", arguments: { board: board.id, what: "overview" } });
const mFinish = await modern.request("tools/call", { name: "board_done", arguments: { board: board.id } });
check(
  !JSON.stringify(mRead).includes("board_listen") && String(mFinish?.content?.[0]?.text).includes("Call board_listen now, before you finish"),
  "Not again on every call, but again at board_done (it's about to go idle) while it still isn't listening",
);
const mStart = await modern.request("tools/call", { name: "board_listen", arguments: { board: board.id } });
check(mStart?.resultType === "task" && mStart.status === "working" && typeof mStart.taskId === "string" && mStart.pollIntervalMs >= 250, `board_listen answers with a running task (${mStart?.resultType} ${mStart?.status})`);
const mWorking = await modern.request("tasks/get", { taskId: mStart.taskId });
check(mWorking?.resultType === "complete" && mWorking.status === "working" && !mWorking.result, "tasks/get says it's still listening");
const viaTask = await waitFor(async () => (await api("/api/agents-connected")).json.agents?.some((a: any) => a.connectionId === mConn.connectionId && a.state === "listening"));
check(viaTask, "Studio shows the agent as listening");
const mFinishListening = await modern.request("tools/call", { name: "board_done", arguments: { board: board.id } });
check(!JSON.stringify(mFinishListening).includes("board_listen"), "No reminder at board_done once it's listening");
const humanPost4 = await api("/api/board/comment", { do: "new", id: board.id, anchor: { layer: "hero1" }, text: "Add a subtle shadow to the hero card.", to: [mConn.connectionId] });
const taskDone = await waitFor(async () => (await modern.request("tasks/get", { taskId: mStart.taskId }))?.status === "completed");
const mDone = await modern.request("tasks/get", { taskId: mStart.taskId });
const mText = (mDone?.result?.content ?? []).map((c: any) => c.text).join("\n");
const receipt4 = await waitFor(async () => {
  const c = (await api(`/api/board/comments?id=${board.id}`)).json;
  return c.threads?.find((x: any) => x.id === humanPost4.json.thread?.id)?.messages?.[0]?.delivery?.[mConn.connectionId]?.via === "task";
});
check(
  taskDone && mText.includes("Add a subtle shadow to the hero card.") && mText.includes("board_comment") && mText.includes("call board_listen again") && receipt4,
  "A comment completes the listening task with the comment and how to reply, and Studio records it as delivered (via: task)",
);
// A comment that arrives between listens waits, and the next board_listen returns it at once.
const humanPost5 = await api("/api/board/comment", { do: "new", id: board.id, anchor: { layer: "hero1" }, text: "Round the corners to 24px.", to: [mConn.connectionId] });
await waitFor(async () => {
  const c = (await api(`/api/board/comments?id=${board.id}`)).json;
  return c.threads?.find((x: any) => x.id === humanPost5.json.thread?.id)?.messages?.[0]?.delivery?.[mConn.connectionId]?.status === "queued";
});
const mAgain = await modern.request("tools/call", { name: "board_listen", arguments: { board: board.id } });
const mAgainGot = await modern.request("tasks/get", { taskId: mAgain.taskId });
check(mAgain?.resultType === "task" && mAgainGot?.status === "completed" && JSON.stringify(mAgainGot.result).includes("Round the corners to 24px."), "A comment sent between listens comes with the next board_listen");
const mCancel = await modern.request("tools/call", { name: "board_listen", arguments: {} });
const cancelled = await modern.request("tasks/cancel", { taskId: mCancel.taskId });
const unknown = await modern.request("tasks/get", { taskId: "no-such-task" }).then(() => null, (e: Error) => e.message);
check(cancelled?.status === "cancelled" && Boolean(unknown), `A listening task can be cancelled, and an unknown task is an error (${unknown})`);
modern.kill();

// 8. Codex and opencode: Glassine wakes the session their tool calls named, with the harness's own command.
const codexQ = new McpHarness({}, []);
await codexQ.init("codex-mcp-client", "0.172.0");
const qConn = await codexQ.callTool("board_connect", { board: board.id }, { threadId: "thread-123", sessionId: "thread-123" });
const qListen = await codexQ.callTool("board_listen", { board: board.id });
const humanPost6 = await api("/api/board/comment", { do: "new", id: board.id, anchor: { layer: "hero1" }, text: "Make the CTA lime.", to: [qConn.connectionId] });
const queuedToCodex = await waitFor(async () => callsOf("codex").some((c) => c.args.join(" ").includes("Make the CTA lime.")));
const codexCall = callsOf("codex").at(-1)?.args ?? [];
const receipt6 = await waitFor(async () => {
  const c = (await api(`/api/board/comments?id=${board.id}`)).json;
  return c.threads?.find((x: any) => x.id === humanPost6.json.thread?.id)?.messages?.[0]?.delivery?.[qConn.connectionId]?.via === "codex";
});
check(
  queuedToCodex && codexCall[0] === "queue" && codexCall[codexCall.indexOf("--thread") + 1] === "thread-123" && receipt6 && String(qListen).includes("Codex's queue"),
  "Codex: the comment goes to its session with `codex queue --thread <its thread>`, recorded as delivered (via: codex)",
);
codexQ.kill();

const oc = new McpHarness({}, []);
await oc.init("opencode", "2.2.0");
const ocConn = await oc.callTool("board_connect", { board: board.id }, { "ai.opencode/sessionID": "ses_abc123" });
const humanPost7 = await api("/api/board/comment", { do: "new", id: board.id, anchor: { layer: "hero1" }, text: "Tighten the card padding.", to: [ocConn.connectionId] });
const toOpencode = await waitFor(async () => callsOf("opencode").some((c) => c.args.join(" ").includes("Tighten the card padding.")));
const ocCall = callsOf("opencode").at(-1)?.args ?? [];
const receipt7 = await waitFor(async () => {
  const c = (await api(`/api/board/comments?id=${board.id}`)).json;
  return c.threads?.find((x: any) => x.id === humanPost7.json.thread?.id)?.messages?.[0]?.delivery?.[ocConn.connectionId]?.via === "opencode";
});
check(
  toOpencode && ocCall.slice(0, 3).join(" ") === "api session.synthetic --param" && ocCall[3] === "sessionID=ses_abc123" && JSON.parse(ocCall[5]).text.includes("Tighten the card padding.") && receipt7,
  "opencode: the comment goes to its session with `opencode api session.synthetic`, recorded as delivered (via: opencode)",
);
oc.kill();

// 9. Antigravity: board_listen waits in the background when Glassine's entry in agy's mcp_config.json
// says so (agy then starts a turn when it returns). Glassine adds the setting when it's missing.
const ourEntry = { command: process.execPath, args: [path.resolve("dist/index.js")] };
const nudgeIn = (r: any) => (r?.content ?? []).some((c: any) => String(c.text).includes("call board_listen once now"));
writeFileSync(agyConfig, JSON.stringify({ mcpServers: { paper: { command: "/usr/local/bin/paper", args: ["mcp"] } } }, null, 2) + "\n");
const agyNone = new McpHarness({}, []);
await agyNone.init("antigravity-client", "v1.0.0");
const noneListen = await agyNone.callTool("board_listen", {});
const noneRead = await agyNone.request("tools/call", { name: "board_read", arguments: { board: board.id, what: "overview" } });
check(
  String(noneListen).includes(`"background": "always"`) && String(noneListen).includes(`"timeoutSeconds": -1`) && String(noneListen).includes(agyConfig) && !nudgeIn(noneRead) && !readFileSync(agyConfig, "utf8").includes("board_listen"),
  "Antigravity without an entry of Glassine's: board_listen says what setting it needs, leaves the file alone, no nudge",
);
agyNone.kill();

writeFileSync(agyConfig, JSON.stringify({ mcpServers: { glassine: { ...ourEntry, tools: { board_read: { eager: true } } }, paper: { command: "/usr/local/bin/paper", args: ["mcp"] } } }, null, 2) + "\n");
const agyOff = new McpHarness({}, []);
await agyOff.init("antigravity-client", "v1.0.0");
const offListen = await agyOff.callTool("board_listen", {});
const written = JSON.parse(readFileSync(agyConfig, "utf8"));
check(
  String(offListen).includes("has just set Antigravity to run board_listen in the background") &&
    written.mcpServers.glassine.tools.board_listen?.background === "always" &&
    written.mcpServers.glassine.timeoutSeconds === -1 &&
    written.mcpServers.glassine.tools.board_read?.eager === true &&
    !written.mcpServers.paper.tools &&
    readFileSync(agyConfig, "utf8").startsWith('{\n  "mcpServers"'),
  "Antigravity with Glassine's entry but not the setting: Glassine adds it (only to its own entry), and says it starts with a new session",
);
agyOff.kill();

const shortTimeout = JSON.parse(readFileSync(agyConfig, "utf8"));
shortTimeout.mcpServers.glassine.timeoutSeconds = 120;
writeFileSync(agyConfig, JSON.stringify(shortTimeout, null, 2) + "\n");
const agyShort = new McpHarness({}, []);
await agyShort.init("antigravity-client", "v1.0.0");
const shortListen = await Promise.race([agyShort.callTool("board_listen", {}), new Promise((r) => setTimeout(() => r("(still waiting)"), 4000))]);
check(String(shortListen).includes(`"timeoutSeconds": -1`) && JSON.parse(readFileSync(agyConfig, "utf8")).mcpServers.glassine.timeoutSeconds === 120, "A timeout set by hand under an hour is kept, and board_listen doesn't wait (agy would end it and wake the agent)");
agyShort.kill();
shortTimeout.mcpServers.glassine.timeoutSeconds = -1;
writeFileSync(agyConfig, JSON.stringify(shortTimeout, null, 2) + "\n");

// The setting was there when this session started: board_listen waits until a comment comes.
const agyOn = new McpHarness({}, []);
await agyOn.init("antigravity-client", "v1.0.0");
const onConnRaw = await agyOn.request("tools/call", { name: "board_connect", arguments: { board: board.id } });
const onConn = JSON.parse(onConnRaw.content.find((c: any) => !String(c.text).startsWith("Glassine: ")).text);
const onRead = await agyOn.request("tools/call", { name: "board_read", arguments: { board: board.id, what: "overview" } });
check(nudgeIn(onConnRaw) && String(onConnRaw.content[0].text).includes("call board_listen once now") && !nudgeIn(onRead), "Antigravity with the setting is nudged once to call board_listen, first in the result");
let onReturned: any = null;
const onListen = agyOn.request("tools/call", { name: "board_listen", arguments: { board: board.id } }).then((r) => (onReturned = r));
const onListening = await waitFor(async () => (await api("/api/agents-connected")).json.agents?.some((a: any) => a.connectionId === onConn.connectionId && a.state === "listening" && a.wakeMode === "task"));
const onAgain = await agyOn.callTool("board_listen", {});
check(onListening && onReturned === null && String(onAgain).includes("already listening"), "board_listen waits (Studio shows the agent listening), and a second call while it waits says so without ending the first");
const humanPost8 = await api("/api/board/comment", { do: "new", id: board.id, anchor: { layer: "hero1" }, text: "Swap the hero image for the night one.", to: [onConn.connectionId] });
await Promise.race([onListen, new Promise((r) => setTimeout(r, 5000))]);
const onText = (onReturned?.content ?? []).map((c: any) => c.text).join("\n");
const receipt8 = await waitFor(async () => {
  const c = (await api(`/api/board/comments?id=${board.id}`)).json;
  return c.threads?.find((x: any) => x.id === humanPost8.json.thread?.id)?.messages?.[0]?.delivery?.[onConn.connectionId]?.via === "task";
});
check(
  onText.includes("Swap the hero image for the night one.") && onText.includes("call board_listen again") && receipt8,
  "A comment returns the waiting board_listen with the comment and how to reply, recorded as delivered (via: task)",
);
// agy stopping the call (its /tasks, or the person cancelling) stops the listening.
const cancelId = 9000;
agyOn.proc.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id: cancelId, method: "tools/call", params: { name: "board_listen", arguments: {} } })}\n`);
await waitFor(async () => (await api("/api/agents-connected")).json.agents?.some((a: any) => a.connectionId === onConn.connectionId && a.state === "listening"));
agyOn.notify("notifications/cancelled", { requestId: cancelId, reason: "Stopped by the person" });
const stopped = await waitFor(async () => (await api("/api/agents-connected")).json.agents?.some((a: any) => a.connectionId === onConn.connectionId && a.state !== "listening"));
check(stopped, "Cancelling the waiting board_listen stops the listening");
agyOn.kill();

// A one-shot run (`agy -p`, as Glassine's own chat runs it) would wait for the call before finishing: no waiting there.
const agyPrint = new McpHarness({}, ["--print=Make the hero darker", "--output-format", "stream-json"], fakeAgy);
await agyPrint.init("antigravity-client", "v1.0.0");
const printListen = await Promise.race([agyPrint.callTool("board_listen", {}), new Promise((r) => setTimeout(() => r("(still waiting)"), 4000))]);
check(String(printListen).includes("can't run board_listen in the background"), `A one-shot agy -p run gets board_listen's answer at once (${String(printListen).slice(0, 60)})`);
agyPrint.kill();

// 10. Launching the MCP server in a project directory without SCREENSHOTTER_OUTPUT_DIR writes its
// agent presence file to Studio's library (never <project>/screenshots/.studio/agents) and removes it on exit.
{
  const projectDir = path.join(tmp, "sample-project");
  mkdirSync(projectDir, { recursive: true });
  const projAgent = new McpHarness({ SCREENSHOTTER_OUTPUT_DIR: undefined }, undefined, fakeClaude, { cwd: projectDir });
  await projAgent.init("antigravity-client", "v1.0.0");
  const pidFile = path.join(tmp, ".studio", "agents", `${projAgent.proc.pid}.json`);
  const inStudio = await waitFor(async () => existsSync(pidFile));
  const cleanBeforeExit = readdirSync(projectDir).length === 0;
  const exited = new Promise<void>((resolve) => projAgent.proc.once("exit", () => resolve()));
  projAgent.proc.stdin.end();
  await Promise.race([exited, new Promise((r) => setTimeout(r, 3000))]);
  projAgent.kill();
  const removedOnExit = await waitFor(async () => !existsSync(pidFile));
  check(
    inStudio && cleanBeforeExit && removedOnExit && readdirSync(projectDir).length === 0,
    "MCP server in a project directory writes agent presence in Studio's library, cleans it on exit, and creates no files in the project",
  );
  // Even without studio.json yet (before Studio has ever opened), never create screenshots/ in the project.
  const fakeHome = path.join(tmp, "fake-home");
  mkdirSync(fakeHome, { recursive: true });
  const noStudioAgent = new McpHarness(
    { SCREENSHOTTER_OUTPUT_DIR: undefined, SCREENSHOTTER_STUDIO_FILE: path.join(tmp, "missing-studio.json"), HOME: fakeHome, USERPROFILE: fakeHome },
    undefined,
    fakeClaude,
    { cwd: projectDir },
  );
  await noStudioAgent.init("antigravity-client", "v1.0.0");
  const fallbackPid = path.join(fakeHome, "Pictures", "Glassine", ".studio", "agents", `${noStudioAgent.proc.pid}.json`);
  const inFallback = await waitFor(async () => existsSync(fallbackPid));
  const exited2 = new Promise<void>((resolve) => noStudioAgent.proc.once("exit", () => resolve()));
  noStudioAgent.proc.stdin.end();
  await Promise.race([exited2, new Promise((r) => setTimeout(r, 3000))]);
  noStudioAgent.kill();
  const removedFallback = await waitFor(async () => !existsSync(fallbackPid));
  check(
    inFallback && removedFallback && readdirSync(projectDir).length === 0,
    "Without studio.json, MCP server falls back to ~/Pictures/Glassine instead of creating screenshots/ in the project",
  );
}

studio.close();
rmSync(tmp, { recursive: true, force: true });
if (failed) {
  console.log(`${failed} failed`);
  process.exit(1);
}
console.log("All passed");
process.exit(0);
