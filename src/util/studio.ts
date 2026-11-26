/**
 * Where the Studio keeps its library and local HTTP/WebSocket bridge port.
 * The Studio writes this note on startup so external MCP server processes (spawned by
 * Claude Code, Codex, Antigravity, opencode) can find the same library folder and open
 * their singleton process-bound WebSocket back to Studio without needing Agentman.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { outputRoot } from "./files.js";

const noteFile = () => process.env.SCREENSHOTTER_STUDIO_FILE || path.join(os.homedir(), "Library", "Application Support", "Screenshotter", "studio.json");

export interface StudioEndpoint {
  folder: string;
  port?: number;
  pid?: number;
  at?: string;
}

/** Called by the Studio when it starts. */
export function noteStudioFolder(folder: string, port?: number) {
  try {
    const file = noteFile();
    mkdirSync(path.dirname(file), { recursive: true });
    const data: StudioEndpoint = {
      folder: path.resolve(folder),
      ...(port && Number.isInteger(port) ? { port } : {}),
      pid: process.pid,
      at: new Date().toISOString(),
    };
    writeFileSync(file, JSON.stringify(data, null, 2));
  } catch {
    // Not being able to leave the note only means agents use their own output folder.
  }
}

/** Read the last Studio note (folder + local bridge port). */
export function studioEndpoint(): StudioEndpoint | null {
  const envPort = Number(process.env.SCREENSHOTTER_STUDIO_PORT ?? 0);
  try {
    const raw = JSON.parse(readFileSync(noteFile(), "utf8")) as Partial<StudioEndpoint>;
    const folder = raw.folder && existsSync(raw.folder) ? raw.folder : outputRoot();
    const port = envPort > 0 ? envPort : Number.isInteger(raw.port) ? raw.port : undefined;
    return { folder, port, pid: raw.pid, at: raw.at };
  } catch {
    if (envPort > 0) return { folder: outputRoot(), port: envPort };
    return null;
  }
}

/** The folder of the Studio last opened on this Mac, else this process's own output folder. */
export function studioFolder(): string {
  try {
    const { folder } = JSON.parse(readFileSync(noteFile(), "utf8")) as { folder?: string };
    if (folder && existsSync(folder)) return folder;
  } catch {
    // No Studio has run yet.
  }
  return outputRoot();
}
