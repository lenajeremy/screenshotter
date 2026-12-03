/**
 * Every process on this computer with its parent and program name, for walking up from this one
 * (which agent started this MCP server?). `ps` on macOS and Linux; on Windows, PowerShell's
 * Win32_Process list, which is slower to start, so it gets longer.
 */
import { run } from "./exec.js";
import { IS_WIN } from "./platform.js";

export type ProcessTable = Map<number, { ppid: number; comm: string }>;

/** `commandLines`: each process's whole command line (program and arguments) instead of its name. */
export async function processTable(timeoutMs = 3000, commandLines = false): Promise<ProcessTable> {
  const table: ProcessTable = new Map();
  const { stdout } = IS_WIN
    ? await run(
        "powershell.exe",
        ["-NoProfile", "-NonInteractive", "-Command", `Get-CimInstance Win32_Process | ForEach-Object { "$($_.ProcessId) $($_.ParentProcessId) $($_.${commandLines ? "CommandLine" : "Name"})" }`],
        { timeoutMs: Math.max(timeoutMs, 8000) },
      )
    : await run("ps", ["-axo", `pid=,ppid=,${commandLines ? "args" : "comm"}=`], { timeoutMs });
  for (const line of stdout.split(/\r?\n/)) {
    const m = /^\s*(\d+)\s+(\d+)\s+(.*)$/.exec(line);
    if (m) table.set(Number(m[1]), { ppid: Number(m[2]), comm: m[3].trim() });
  }
  return table;
}
