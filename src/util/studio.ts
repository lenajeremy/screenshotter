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

/** Candidate studio.json files when running as an external MCP server without explicit SCREENSHOTTER_STUDIO_FILE. */
function candidateNoteFiles(): string[] {
  if (process.env.SCREENSHOTTER_STUDIO_FILE) return [process.env.SCREENSHOTTER_STUDIO_FILE];
  const base = path.join(os.homedir(), "Library", "Application Support");
  return [
    path.join(base, "Glassine", "studio.json"),
    path.join(base, "Glassine Dev", "studio.json"),
    path.join(base, "Screenshotter", "studio.json"),
  ];
}

function readMostRecentStudioNote(): Partial<StudioEndpoint> | null {
  let best: { data: Partial<StudioEndpoint>; score: number } | null = null;
  for (const file of candidateNoteFiles()) {
    try {
      const raw = JSON.parse(readFileSync(file, "utf8")) as Partial<StudioEndpoint>;
      if (!raw.folder || !existsSync(raw.folder)) continue;
      const t = raw.at ? Date.parse(raw.at) : 0;
      const score = Number.isFinite(t) ? t : 0;
      if (!best || score > best.score) best = { data: raw, score };
    } catch {}
  }
  return best?.data ?? null;
}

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
  const raw = readMostRecentStudioNote();
  if (raw) {
    const folder = raw.folder && existsSync(raw.folder) ? raw.folder : outputRoot();
    const port = envPort > 0 ? envPort : Number.isInteger(raw.port) ? raw.port : undefined;
    return { folder, port, pid: raw.pid, at: raw.at };
  }
  if (envPort > 0) return { folder: outputRoot(), port: envPort };
  return null;
}

/** The folder of the Studio last opened on this Mac, else this process's own output folder. */
export function studioFolder(): string {
  const raw = readMostRecentStudioNote();
  if (raw?.folder && existsSync(raw.folder)) return raw.folder;
  return outputRoot();
}
