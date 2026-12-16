/**
 * The design guide's files on the server: the skills come with it (server/skills, copied from the
 * repo's by scripts/shared.mjs), the library is its own (/design, from the bucket), and what each
 * connected app has read is remembered apart.
 */
import { existsSync } from "node:fs";
import { mkdir, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ctx } from "../context.js";
import { cacheDir } from "../util/files.js";

const here = path.dirname(fileURLToPath(import.meta.url));

/** server/skills, from src/mcp/board or dist/mcp/board. */
export function guideDir(): string {
  const dir = path.resolve(here, "../../../skills");
  if (!existsSync(path.join(dir, "designer", "SKILL.md"))) throw new Error("The design guide isn't on this server.");
  return dir;
}

export interface GuideSession {
  opened: boolean;
  lastSkill: string | null;
  lastFolder: string | null;
  listed: boolean;
}
const sessions = new Map<string, GuideSession & { at: number }>();
const MAX_SESSIONS = 2000;
/** Read longer ago than this, it was most likely another conversation. */
const SESSION_MS = 60 * 60_000;

/**
 * What this person's app read last. `opened` is always true: requests don't know which conversation
 * they're from, so the nudge to read the guide is in the server's instructions, not on a result.
 */
export function guideSession(): GuideSession {
  const c = ctx();
  const key = `${c.user.id}\n${c.agent.key}`;
  const now = Date.now();
  const known = sessions.get(key);
  const s = known && now - known.at < SESSION_MS ? known : { opened: true, lastSkill: null, lastFolder: null, listed: false, at: now };
  s.at = now;
  sessions.delete(key);
  sessions.set(key, s);
  if (sessions.size > MAX_SESSIONS) sessions.delete(sessions.keys().next().value!);
  return s;
}

export async function fetchLibraryFile(rel: string): Promise<string | null> {
  const parts = rel.split("/");
  if (parts.some((p) => !p || p === "." || p === ".." || /[\0\\]/.test(p))) return null;
  const file = path.join(cacheDir("design-library"), ...parts);
  if (existsSync(file)) return file;
  const res = await ctx().api(`/design/${parts.map(encodeURIComponent).join("/")}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`The design library couldn't send ${rel} (${res.status}). Try again in a minute.`);
  const bytes = Buffer.from(await res.arrayBuffer());
  await mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Math.random().toString(36).slice(2)}.part`;
  await writeFile(tmp, bytes);
  await rename(tmp, file);
  return file;
}

export const libraryRef = (rel: string, _file: string) => `${ctx().baseUrl}/design/${rel.split("/").map(encodeURIComponent).join("/")}`;
export const scriptPlace = (_file: string) => "(This script runs on a computer, not from here: read it for the method.)\n\n";

/** The list of what Glassine can do, without what needs the person's computer (see LEFT_OUT in tools.ts). */
export const capabilitiesHere = (list: string): string =>
  list
    .split("\n")
    .filter((l) => !l.includes("board_import_"))
    .join("\n")
    .replace("Your own files and URLs are copied onto the board.", "Pictures on the web are copied onto the board from their address.")
    .replace("## Bringing work in, checking it, handing it over", "## Checking work, handing it over");
