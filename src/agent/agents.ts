/**
 * The coding agents the app can talk to, on the person's own subscriptions: Claude Code, Codex,
 * opencode and Antigravity (agy), each run headless for one turn of a chat, with Screenshotter's
 * MCP server (this engine) as its tools. What each prints is read into one shape: the session to
 * resume next time, words as they're written, and the tools it used.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { libraryFolder } from "../util/files.js";
import { IS_WIN } from "../util/platform.js";

export type AgentId = "claude" | "codex" | "opencode" | "agy";

export const AGENTS: Record<AgentId, { label: string; bin: string }> = {
  claude: { label: "Claude Code", bin: "claude" },
  codex: { label: "Codex", bin: "codex" },
  opencode: { label: "opencode", bin: "opencode" },
  agy: { label: "Antigravity", bin: "agy" },
};
export const AGENT_IDS = Object.keys(AGENTS) as AgentId[];

/** Windows: a program's file, most direct first (npm installs a .cmd beside a shell script of the same name). */
const WIN_EXTS = [".exe", ".cmd", ".bat", ".com"];

/** Where a program is: on the PATH, or where its installer usually puts it. */
export function findBin(bin: string): string | undefined {
  const home = os.homedir();
  if (IS_WIN) {
    const appData = process.env.APPDATA || path.join(home, "AppData", "Roaming");
    const local = process.env.LOCALAPPDATA || path.join(home, "AppData", "Local");
    const dirs = [
      ...(process.env.PATH ?? "").split(";"),
      path.join(home, ".local", "bin"),
      path.join(appData, "npm"),
      path.join(home, ".bun", "bin"),
      path.join(home, ".opencode", "bin"),
      path.join(home, "scoop", "shims"),
      path.join(home, ".claude", "local"),
      path.join(local, "Programs", "Antigravity", "bin"),
    ].filter(Boolean);
    for (const d of dirs) for (const ext of WIN_EXTS) if (existsSync(path.join(d, bin + ext))) return path.join(d, bin + ext);
    return undefined;
  }
  const dirs = [
    ...(process.env.PATH ?? "").split(":"),
    path.join(home, ".local/bin"),
    "/opt/homebrew/bin",
    "/usr/local/bin",
    path.join(home, ".npm-global/bin"),
    path.join(home, ".bun/bin"),
    path.join(home, ".opencode/bin"),
    path.join(home, ".claude/local"),
    "/Applications/Antigravity.app/Contents/Resources/app/bin",
  ].filter(Boolean);
  for (const d of dirs) {
    const p = path.join(d, bin);
    if (existsSync(p)) return p;
  }
  return undefined;
}

/** The agents on this computer, in the order they're offered. */
export function installedAgents(): { id: AgentId; label: string; path: string }[] {
  return AGENT_IDS.flatMap((id) => {
    const p = findBin(AGENTS[id].bin);
    return p ? [{ id, label: AGENTS[id].label, path: p }] : [];
  });
}

/**
 * How to start a program with these arguments. On Windows a .cmd or .bat (npm's shims, Antigravity's
 * launcher) can only run through cmd.exe, which can't pass an argument with a line break in it (and
 * every prompt has them) and reads & | ^ % in the person's words as its own. So the batch file is
 * read instead, and the program it starts is run directly: npm's `node …\cli.js`, or the app and
 * script a VS Code-style launcher names, with the variables it sets.
 */
export function launchFor(bin: string, args: string[]): { command: string; args: string[]; env: Record<string, string> } {
  if (!IS_WIN || !/\.(cmd|bat)$/i.test(bin)) return { command: bin, args, env: {} };
  const shim = readBatchLauncher(bin, readFileSync(bin, "utf8"));
  if (!shim) throw new Error(`${path.basename(bin)} is a batch file that can't be run directly. Reinstall the agent (npm install -g, or its own installer) and try again.`);
  return { ...shim, args: [...shim.args, ...args] };
}

/** What a Windows batch launcher runs with its arguments (`… %*`), or undefined if it can't be told. */
export function readBatchLauncher(file: string, text: string): { command: string; args: string[]; env: Record<string, string> } | undefined {
  const dir = path.win32.dirname(file);
  const expand = (s: string) => path.win32.normalize(s.replace(/%~dp0\\?|%dp0%\\?/gi, `${dir}\\`));
  const lines = text.split(/\r?\n/).map((l) => l.trim().replace(/^@/, ""));
  const runLine = [...lines].reverse().find((l) => /%\*/.test(l) && !/^(rem|::)/i.test(l));
  if (!runLine) return undefined;
  const tokens = [...runLine.slice(0, runLine.indexOf("%*")).matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  const env: Record<string, string> = {};
  for (const l of lines) {
    const m = /^set\s+"?([A-Za-z][\w]*)=([^"%]*)"?\s*$/i.exec(l);
    if (m && m[2]) env[m[1]] = m[2];
  }
  // npm's and pnpm's shims start Node ("%_prog%", node.exe beside it, or a bare `node`) with a script.
  const scriptAt = tokens.findIndex((t) => /\.[cm]?js$/i.test(t));
  const prog = tokens[0];
  const runsNode = scriptAt >= 0 && (scriptAt === 0 || /^%_prog%$|node(\.exe)?$/i.test(prog));
  if (runsNode) {
    const beside = path.win32.join(dir, "node.exe");
    const node = existsSync(beside) ? beside : findBin("node");
    const script = expand(tokens[scriptAt]);
    // No Node on this PC: the app's own (Electron run as Node) runs the script.
    if (!node) return { command: process.execPath, args: [script, ...tokens.slice(scriptAt + 1).map(expand)], env: { ELECTRON_RUN_AS_NODE: "1" } };
    return { command: node, args: [script, ...tokens.slice(scriptAt + 1).map(expand)], env: {} };
  }
  if (!prog || /%/.test(prog.replace(/%~dp0|%dp0%/gi, ""))) return undefined;
  return { command: expand(prog), args: tokens.slice(1).map(expand), env };
}

/** This engine as an MCP server: the same Node (or packaged Electron-as-Node), the built entry beside this file. */
function mcpServer(identity: { key: string; name: string; kind: string }) {
  const here = fileURLToPath(import.meta.url);
  const entry = here.endsWith(".ts") ? path.resolve(path.dirname(here), "../../dist/index.js") : path.resolve(path.dirname(here), "../index.js");
  const env: Record<string, string> = {
    SCREENSHOTTER_OUTPUT_DIR: libraryFolder(),
    SCREENSHOTTER_PIN_LIBRARY: "1",
    SCREENSHOTTER_AGENT_IDENTITY: JSON.stringify(identity),
  };
  // Inside a packaged Electron .app, process.execPath is the app binary — child MCP servers spawned
  // with an isolated env (Codex, opencode, Antigravity) MUST receive ELECTRON_RUN_AS_NODE=1 or the
  // binary launches a GUI window instead of running the stdio MCP server.
  if (process.env.ELECTRON_RUN_AS_NODE || /\.app\/Contents\/MacOS\/[^/]+$/.test(process.execPath)) {
    env.ELECTRON_RUN_AS_NODE = "1";
  }
  for (const k of [
    "SCREENSHOTTER_STUDIO_FILE",
    "SCREENSHOTTER_CHROME_PATH",
    "SCREENSHOTTER_CACHE_DIR",
    "SCREENSHOTTER_APP_NAME",
    "SCREENSHOTTER_PRODUCT_NAME",
    "SCREENSHOTTER_SERVER_URL",
    "GLASSINE_SERVER_URL",
    "GLASSINE_AUTH_TOKEN",
    "FIGMA_TOKEN",
    "UNSPLASH_ACCESS_KEY",
    "SCREENSHOTTER_NO_KEYCHAIN",
    "SCREENSHOTTER_NO_ACCOUNT",
  ]) {
    if (process.env[k]) env[k] = process.env[k]!;
  }
  return { command: process.execPath, args: [entry], env };
}

export interface RunSpec {
  agent: AgentId;
  bin: string;
  /** What the person wrote. */
  prompt: string;
  /** Full context about the board and how to work (system prompt for Claude, first-turn prefix for others). */
  context: string;
  /** Compact note about the current page and selection, prepended on resumed turns for agents without a per-turn system prompt. */
  turnContext?: string;
  session?: string;
  /** The chat's own folder: agents keep their sessions by folder, so it stays the same. */
  cwd: string;
  identity: { key: string; name: string; kind: string };
}

const toml = (s: string) => JSON.stringify(s);

/** Screenshotter's MCP tools (the ones an agent may use without asking). */
export const BOARD_TOOLS = ["board_list", "board_create", "board_page", "board_tokens", "board_read", "board_write_html", "board_edit", "board_generate_image", "board_screenshot", "board_export", "board_import_website", "board_import_figma", "board_comment", "board_comments", "board_done"];

/** Unique workspace MCP server name for Antigravity so it never collides with a user's global screenshotter/glassine server. */
const AGY_MCP_SERVER = "glassine_canvas";

/** The command line for one turn. */
export function commandFor(o: RunSpec): { args: string[] } {
  mkdirSync(o.cwd, { recursive: true });
  const server = mcpServer(o.identity);
  const first = `${o.context}\n\n${o.prompt}`;
  const resumed = o.turnContext ? `${o.turnContext}\n\n${o.prompt}` : o.prompt;
  const promptForTurn = o.session ? resumed : first;
  switch (o.agent) {
    case "claude":
      return {
        args: [
          "-p",
          "--output-format",
          "stream-json",
          "--verbose",
          "--include-partial-messages",
          "--strict-mcp-config",
          "--mcp-config",
          JSON.stringify({ mcpServers: { screenshotter: { type: "stdio", ...server } } }),
          "--allowedTools",
          "mcp__screenshotter",
          "--append-system-prompt",
          o.context,
          ...(o.session ? ["--resume", o.session] : []),
          "--",
          o.prompt,
        ],
      };
    case "codex": {
      const cfg = [
        `mcp_servers.screenshotter.command=${toml(server.command)}`,
        `mcp_servers.screenshotter.args=[${server.args.map(toml).join(",")}]`,
        `mcp_servers.screenshotter.env={${Object.entries(server.env)
          .map(([k, v]) => `${k}=${toml(v)}`)
          .join(",")}}`,
        `mcp_servers.screenshotter.enabled=true`,
        `mcp_servers.screenshotter.startup_timeout_sec=30`,
        `mcp_servers.screenshotter.tool_timeout_sec=180`,
        // Its own board tools need no asking; anything else stays read-only.
        `mcp_servers.screenshotter.default_tools_approval_mode="approve"`,
        `sandbox_mode="read-only"`,
        `approval_policy="never"`,
      ].flatMap((c) => ["-c", c]);
      // Note: `codex exec resume` rejects `-s` / `--sandbox`, so sandbox_mode is passed via `-c` above.
      // `--trust` allows the stdio MCP server outside the workspace sandbox on both new and resumed turns.
      const common = ["--json", "--skip-git-repo-check", "--trust", ...cfg];
      return {
        args: o.session
          ? ["exec", "resume", ...common, "--all", "--", o.session, resumed]
          : ["exec", ...common, "-C", o.cwd, "--", first],
      };
    }
    case "opencode": {
      // Its MCP servers come from the folder's own config, kept beside the chat.
      // Write both opencode.json and opencode.jsonc so any global `~/.config/opencode/opencode.jsonc`
      // entry for `screenshotter` is cleanly overridden by this live app/library instance.
      const ocConfig = JSON.stringify(
        {
          $schema: "https://opencode.ai/config.json",
          mcp: {
            screenshotter: { type: "local", command: [server.command, ...server.args], environment: server.env, enabled: true },
          },
        },
        null,
        2,
      );
      writeFileSync(path.join(o.cwd, "opencode.json"), ocConfig);
      writeFileSync(path.join(o.cwd, "opencode.jsonc"), ocConfig);
      // `--standalone` MUST precede `run` (top-level global flag) so opencode starts a private
      // server in `cwd` instead of connecting to the shared background service.
      return { args: ["--standalone", "run", "--format", "json", "--auto", ...(o.session ? ["--session", o.session] : []), "--", promptForTurn] };
    }
    case "agy": {
      // Configure this workspace's own MCP server in `<cwd>/.agents/mcp_config.json` with a
      // dedicated server name so it never collides with a global server and always points at the
      // active app/library. Mark board tools eager so Antigravity can call them on turn 1 without
      // reading schema files from disk first.
      const agyDir = path.join(o.cwd, ".agents");
      mkdirSync(agyDir, { recursive: true });
      const tools = Object.fromEntries(BOARD_TOOLS.map((t) => [t, { eager: true }]));
      writeFileSync(
        path.join(agyDir, "mcp_config.json"),
        JSON.stringify({ mcpServers: { [AGY_MCP_SERVER]: { command: server.command, args: server.args, env: server.env, tools } } }, null, 2),
      );
      const allow = [`mcp(${AGY_MCP_SERVER}/*)`, "mcp(screenshotter/*)"];
      return {
        args: [
          `--print=${promptForTurn}`,
          "--output-format",
          "stream-json",
          "--disable-slash-commands",
          "--settings",
          JSON.stringify({ permissions: { allow } }),
          ...(o.session ? ["--conversation", o.session] : []),
        ],
      };
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Reading what they print

export type AgentEvent =
  | { kind: "session"; id: string }
  /** Words as they come: `part` says which run of words (a new one starts after a tool). */
  | { kind: "text"; part: string; delta?: string; text?: string }
  | { kind: "tool"; id: string; name: string; input?: unknown }
  /** Non-fatal notice (e.g. a transient reconnect); promoted to error only if the turn fails. */
  | { kind: "warn"; message: string }
  | { kind: "done" }
  | { kind: "error"; message: string };

/** Strip any agent-specific MCP prefix down to the bare board tool name. */
const MCP_PREFIX = /^(?:mcp__(?:screenshotter|glassine_canvas)__|mcp_(?:screenshotter|glassine_canvas)_|(?:screenshotter|glassine_canvas)[_.:]+)/i;

/** One line of output, as events. `state` carries what a reader needs between lines. */
export function readLine(agent: AgentId, line: string, state: Record<string, unknown>): AgentEvent[] {
  let j: any;
  try {
    j = JSON.parse(line);
  } catch {
    return [];
  }
  const out: AgentEvent[] = [];
  if (agent === "claude") {
    if (j.session_id && !state.session) {
      state.session = j.session_id;
      out.push({ kind: "session", id: j.session_id });
    }
    if (j.type === "stream_event") {
      const e = j.event ?? {};
      if (e.type === "message_start") state.msg = e.message?.id ?? String(Math.random());
      if (e.type === "content_block_delta" && e.delta?.type === "text_delta") {
        state.streamed = true;
        out.push({ kind: "text", part: `${state.msg}:${e.index ?? 0}`, delta: e.delta.text });
      }
    } else if (j.type === "assistant" && !j.is_api_error_message) {
      const id = j.message?.id ?? "m";
      (j.message?.content ?? []).forEach((c: any, i: number) => {
        if (c.type === "tool_use") out.push({ kind: "tool", id: c.id ?? `${id}:${i}`, name: c.name, input: c.input });
        // Words not already streamed (partial messages off): the whole run at once.
        else if (c.type === "text" && c.text && !state.streamed) out.push({ kind: "text", part: `${id}:${i}`, text: c.text });
      });
    } else if (j.type === "result") {
      out.push(j.is_error || j.subtype !== "success" ? { kind: "error", message: String(j.result || j.subtype || "The agent stopped.") } : { kind: "done" });
    }
  } else if (agent === "codex") {
    if (j.type === "thread.started" && j.thread_id) {
      state.session = j.thread_id;
      out.push({ kind: "session", id: j.thread_id });
    }
    const it = j.item;
    if (it && (j.type === "item.started" || j.type === "item.updated" || j.type === "item.completed")) {
      const tools = (state.tools as Set<string> | undefined) ?? ((state.tools = new Set<string>()) as Set<string>);
      if (it.type === "agent_message" && (j.type === "item.updated" || j.type === "item.completed") && it.text != null) {
        out.push({ kind: "text", part: it.id ?? "m", text: String(it.text) });
      } else if (it.type === "mcp_tool_call" && !tools.has(it.id)) {
        tools.add(it.id);
        out.push({ kind: "tool", id: it.id ?? String(Math.random()), name: it.tool ?? it.name ?? "tool", input: it.arguments });
      } else if (it.type === "command_execution" && !tools.has(it.id)) {
        tools.add(it.id);
        out.push({ kind: "tool", id: it.id ?? String(Math.random()), name: "shell", input: it.command });
      } else if (it.type === "web_search" && !tools.has(it.id)) {
        tools.add(it.id);
        out.push({ kind: "tool", id: it.id ?? String(Math.random()), name: "web_search" });
      }
    }
    if (j.type === "turn.completed") out.push({ kind: "done" });
    if (j.type === "turn.failed") out.push({ kind: "error", message: String(j.error?.message ?? j.message ?? "Codex stopped.") });
    else if (j.type === "error") {
      // Codex emits transient reconnect/startup notices as `type: "error"` while continuing the turn;
      // treat them as warnings so they don't abort a turn that succeeds, and surface them if it fails.
      const msg = String(j.error?.message ?? j.message ?? "").trim();
      if (msg) out.push({ kind: "warn", message: msg });
    }
  } else if (agent === "opencode") {
    if (j.sessionID && !state.session) {
      state.session = j.sessionID;
      out.push({ kind: "session", id: j.sessionID });
    }
    const p = j.part ?? {};
    if (j.type === "text" && p.text != null) out.push({ kind: "text", part: p.id ?? p.partID ?? "t", text: p.text });
    else if (p.type === "tool" || j.type === "tool_use" || j.type === "tool") {
      const tid = String(p.id ?? p.partID ?? p.callID ?? `${j.timestamp ?? ""}:${p.tool ?? p.name ?? ""}`);
      const tools = (state.tools as Set<string> | undefined) ?? ((state.tools = new Set<string>()) as Set<string>);
      if (!tools.has(tid)) {
        tools.add(tid);
        const inp = p.state?.input ?? p.input ?? {};
        // Internal reads of opencode's own spilled tool-output files aren't meaningful user steps.
        if (p.tool === "read" && /\/opencode\/tool-output\//.test(String(inp.path ?? inp.filePath ?? ""))) return out;
        // opencode calls MCP tools from code (its execute tool) or directly as glassine_canvas_<tool> / screenshotter_<tool>.
        if (p.tool === "execute") {
          const code = String(inp.code ?? "");
          const calls = [...code.matchAll(/tools\.(?:glassine_canvas|screenshotter)\.(\w+)|tools\[["'](?:glassine_canvas|screenshotter)["']\]\[["'](\w+)["']\]/g)].map((m) => m[1] ?? m[2]);
          if (!calls.length) return out;
          calls.forEach((name, idx) => out.push({ kind: "tool", id: idx ? `${tid}:${idx}` : tid, name, input: inp }));
        } else {
          out.push({ kind: "tool", id: tid, name: p.tool ?? p.name ?? "tool", input: inp });
        }
      }
    } else if (j.type === "error") out.push({ kind: "error", message: String(j.error?.data?.message ?? j.error?.message ?? j.message ?? "opencode stopped.") });
  } else if (agent === "agy") {
    const sid = j.conversation_id ?? j.step_update?.conversation_id ?? j.result?.conversation_id;
    if (sid && !state.session) {
      state.session = sid;
      out.push({ kind: "session", id: sid });
    }
    const s = j.step_update;
    if (s) {
      const step = `step${s.step_index}`;
      if (s.step_type === "agent_response") {
        if (s.text_delta) {
          state.hasText = true;
          out.push({ kind: "text", part: step, delta: s.text_delta });
        }
      } else if (s.step_type === "tool") {
        const tools = (state.tools as Set<string> | undefined) ?? ((state.tools = new Set<string>()) as Set<string>);
        if (!tools.has(step)) {
          tools.add(step);
          const params = s.tool_info?.parameters ?? {};
          // Reading its own notes on a server's tools is how it finds them: not a step to show.
          if (s.tool_name === "read_file" && /antigravity-cli\/mcp\//.test(String(params.Path ?? ""))) return out;
          const rawName = s.tool_name === "call_mcp_tool" ? (params.ToolName ?? "tool") : (s.tool_name ?? "tool");
          const input = s.tool_name === "call_mcp_tool" ? params.Arguments : params;
          out.push({ kind: "tool", id: step, name: String(rawName), input });
        }
      }
    }
    if (j.event === "result" && j.result) {
      if (/SUCCESS/i.test(j.result.status ?? "")) {
        if (!state.hasText && typeof j.result.response === "string" && j.result.response.trim()) {
          out.push({ kind: "text", part: "result", text: j.result.response });
        }
        out.push({ kind: "done" });
      } else {
        out.push({ kind: "error", message: String(j.result.error ?? j.result.status ?? "Antigravity stopped.") });
      }
    }
  }
  return out;
}

/** What a tool did, in a few words for the chat. */
export function toolLabel(name: string, input?: any): string {
  const n = name.replace(MCP_PREFIX, "");
  const what = (s?: string) => (s ? ` ${s}` : "");
  switch (n) {
    case "board_read":
      return "Read the board";
    case "board_write_html":
      return "Wrote layers";
    case "board_edit":
      return `Changed ${Array.isArray(input?.changes) && input.changes.length > 1 ? `${input.changes.length} things` : "layers"}`;
    case "board_generate_image":
      return "Generated an image";
    case "board_screenshot":
      return "Looked at it";
    case "board_export":
      return "Exported images";
    case "board_import_website":
      return `Brought in${what(input?.url)}`;
    case "board_import_figma":
      return "Brought in a Figma file";
    case "board_create":
      return "Made a board";
    case "board_page":
      return input?.action === "delete" ? "Deleted a page" : input?.action === "rename" ? "Renamed a page" : "Added a page";
    case "board_tokens":
      return input?.tokens?.length ? "Updated design tokens" : "Read design tokens";
    case "board_components":
      return input?.component ? `Read component ${input.component}` : "Listed components";
    case "board_list":
      return "Listed the boards";
    case "board_comment":
    case "board_comments":
      return "Read the comments";
    case "board_done":
      return "Finished";
    case "shell":
    case "bash":
    case "run_command":
      return "Ran a command";
    case "ToolSearch":
    case "TodoWrite":
    case "list_mcp_resources":
    case "list_mcp_resource_templates":
    case "list_resources":
      return "";
    case "web_search":
    case "WebSearch":
    case "search_web":
      return "Searched the web";
    case "WebFetch":
      return "Read a web page";
    case "Read":
    case "read":
    case "read_file":
      return "Read a file";
    default:
      return `Used ${n.replace(/_/g, " ")}`;
  }
}
