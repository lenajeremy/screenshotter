/**
 * Where the Studio keeps its library and local HTTP/WebSocket bridge port.
 * The Studio writes this note on startup so external MCP server processes (spawned by
 * Claude Code, Codex, Antigravity, opencode) can find the same library folder and open
 * their singleton process-bound WebSocket back to Studio.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { libraryFolder, outputRoot } from "./files.js";
import { appDataDir } from "./platform.js";

const noteFile = () => process.env.SCREENSHOTTER_STUDIO_FILE || path.join(appDataDir(), "Screenshotter", "studio.json");

/** Candidate studio.json files when running as an external MCP server without explicit SCREENSHOTTER_STUDIO_FILE. */
function candidateNoteFiles(): string[] {
  if (process.env.SCREENSHOTTER_STUDIO_FILE) return [process.env.SCREENSHOTTER_STUDIO_FILE];
  const base = appDataDir();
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

/** Default library folder when no Studio note exists yet: explicit SCREENSHOTTER_OUTPUT_DIR, else ~/Pictures/<app>. */
function defaultLibraryFolder(): string {
  if (process.env.SCREENSHOTTER_OUTPUT_DIR) return outputRoot();
  const name = (process.env.SCREENSHOTTER_APP_NAME || "Glassine").replace(/[^A-Za-z0-9 ._-]/g, "") || "Glassine";
  return path.join(os.homedir(), "Pictures", name);
}

/** Read the last Studio note (folder + local bridge port). */
export function studioEndpoint(): StudioEndpoint | null {
  const envPort = Number(process.env.SCREENSHOTTER_STUDIO_PORT ?? 0);
  const raw = readMostRecentStudioNote();
  if (raw) {
    const folder = raw.folder && existsSync(raw.folder) ? raw.folder : defaultLibraryFolder();
    const port = envPort > 0 ? envPort : Number.isInteger(raw.port) ? raw.port : undefined;
    return { folder, port, pid: raw.pid, at: raw.at };
  }
  if (envPort > 0) return { folder: defaultLibraryFolder(), port: envPort };
  return null;
}

/**
 * Ask the running Studio's local API (an agent's MCP server does, for what only the Studio can do:
 * it's signed in to the person's account). Null when no Studio is running or it doesn't answer;
 * throws with the Studio's message when it refuses.
 */
export async function studioApi<T = any>(route: string, body?: unknown, timeoutMs = 20_000): Promise<T | null> {
  const ep = studioEndpoint();
  // Only a Studio on this process's library: another one's boards aren't these.
  if (!ep?.port || path.resolve(ep.folder) !== path.resolve(libraryFolder())) return null;
  const port = ep.port;
  let res: Response;
  try {
    res = await fetch(`http://127.0.0.1:${port}${route}`, {
      method: body === undefined ? "GET" : "POST",
      headers: { "X-Screenshotter": "studio", ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    return null;
  }
  const out = (await res.json().catch(() => null)) as any;
  if (!res.ok) throw new Error(out?.error || out?.message || `Glassine said ${res.status}`);
  return out as T;
}

/** The folder of the Studio last opened on this computer, else the default Glassine library folder. */
export function studioFolder(): string {
  const raw = readMostRecentStudioNote();
  if (raw?.folder && existsSync(raw.folder)) return raw.folder;
  return defaultLibraryFolder();
}
