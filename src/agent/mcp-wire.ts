/**
 * Glassine's MCP server on stdin/stdout, for both protocol eras: `serveStdio` answers an agent on
 * the 2025 handshake (`initialize`) or on revision 2026-07-28 (`server/discover`, the client's
 * details on every request). On top of what the SDK does, this reads the messages as they arrive:
 *
 * - who the agent is: `initialize`'s clientInfo, or `_meta["io.modelcontextprotocol/clientInfo"]`
 *   on 2026-07-28, where there's no handshake to hook;
 * - the agent's own session, from what its tool calls carry: Codex's `_meta.threadId`, opencode's
 *   `_meta["ai.opencode/sessionID"]`. Glassine uses it to wake that session through the harness's
 *   own command (bridge-client.ts);
 * - `board_listen` as an MCP task. Claude Code (on 2026-07-28, with the tasks extension in the
 *   request's client capabilities) gets a task back at once and keeps it running in the background;
 *   a comment completes it, and Claude starts on it even when it was idle. The SDK has no tasks
 *   support, so the task answer, `tasks/get` and `tasks/cancel` are answered here, in the shapes
 *   Claude Code documents (code.claude.com/docs/en/mcp, "MCP tasks for server authors").
 */
import type { McpServer } from "@modelcontextprotocol/server";
import { serveStdio, StdioServerTransport } from "@modelcontextprotocol/server/stdio";
import { cancelListenTask, listenTask, noteHostSession, noteTasksSupported, startListenTask } from "./bridge-client.js";

const TASKS_EXT = "io.modelcontextprotocol/tasks";
const CLIENT_INFO = "io.modelcontextprotocol/clientInfo";
const CLIENT_CAPS = "io.modelcontextprotocol/clientCapabilities";
/** How often Claude Code asks after a listening task (it clamps to 250–30000 ms). */
const POLL_MS = 2000;

type Json = Record<string, any>;

export function serveOverStdio(factory: () => McpServer, onClient: (info: { name?: string; version?: string }) => void) {
  const transport = new StdioServerTransport();
  serveStdio(factory, { transport });
  const inner = transport.onmessage;
  let known = false;
  const reply = (id: unknown, result: Json) => transport.send({ jsonrpc: "2.0", id, result } as never);
  const fail = (id: unknown, code: number, message: string) => transport.send({ jsonrpc: "2.0", id, error: { code, message } } as never);

  transport.onmessage = (message) => {
    const m = message as Json;
    const params: Json = m.params ?? {};
    const meta: Json = params._meta ?? {};
    if (!known) {
      const info = m.method === "initialize" ? params.clientInfo : meta[CLIENT_INFO];
      if (info?.name) {
        known = true;
        onClient({ name: info.name, version: info.version });
      }
    }
    if (meta[CLIENT_CAPS]?.extensions?.[TASKS_EXT]) noteTasksSupported();
    if (m.method === "tools/call") {
      if (typeof meta.threadId === "string") noteHostSession("codex", meta.threadId);
      if (typeof meta["ai.opencode/sessionID"] === "string") noteHostSession("opencode", meta["ai.opencode/sessionID"]);
      if (params.name === "board_listen" && meta[CLIENT_CAPS]?.extensions?.[TASKS_EXT]) {
        const task = startListenTask(typeof params.arguments?.board === "string" ? params.arguments.board : undefined);
        void reply(m.id, { resultType: "task", ...taskFields(task), statusMessage: "Listening for comments from Glassine" });
        return;
      }
    }
    if (m.method === "tasks/get") {
      const task = listenTask(String(params.taskId ?? ""));
      if (!task) return void fail(m.id, -32602, "There's no such task.");
      void reply(m.id, {
        resultType: "complete",
        ...taskFields(task),
        ...(task.status === "working" ? { statusMessage: "Listening for comments from Glassine" } : {}),
        ...(task.result ? { result: task.result } : {}),
      });
      return;
    }
    if (m.method === "tasks/cancel") {
      const task = cancelListenTask(String(params.taskId ?? ""));
      if (!task) return void fail(m.id, -32602, "There's no such task.");
      void reply(m.id, { resultType: "complete", ...taskFields(task) });
      return;
    }
    inner?.(message);
  };
  return transport;
}

function taskFields(t: { id: string; status: string; createdAt: string; updatedAt: string }) {
  return { taskId: t.id, status: t.status, createdAt: t.createdAt, lastUpdatedAt: t.updatedAt, ttlMs: null, pollIntervalMs: POLL_MS };
}
