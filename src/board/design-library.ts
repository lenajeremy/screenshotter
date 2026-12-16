/**
 * Where the design guide's files are and what an agent has read of it, apart from design-guide.ts
 * because Glassine's server has its own (server/src/mcp/board/design-library.ts): there the library
 * is in its bucket, and many people's agents read the guide at once.
 */
import { existsSync } from "node:fs";
import { mkdir, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DEFAULT_SERVER_URL } from "../cloud/client.js";
import { cacheDir } from "../util/files.js";

const here = path.dirname(fileURLToPath(import.meta.url));

/** Where the skills are: dist/skills beside the built engine, or the repo's skills/ when run from source. */
export function guideDir(): string {
  const dirs = [process.env.GLASSINE_DESIGN_GUIDE_DIR, path.resolve(here, "../skills"), path.resolve(here, "../../skills")].filter(Boolean) as string[];
  for (const d of dirs) if (existsSync(path.join(d, "designer", "SKILL.md"))) return d;
  throw new Error("Glassine's design guide isn't installed with this copy of Glassine.");
}

/** What the agent has read of the guide. */
export interface GuideSession {
  /** It has opened the guide in this session (board_create and board_write_html stop pointing at it). */
  opened: boolean;
  /** The skill read last, for a bare "references/…" path, which each of them has. */
  lastSkill: string | null;
  /** The folder of the file read last, for a link to a file beside it ("critic.md"). */
  lastFolder: string | null;
  /** It has been given the list of what Glassine can do (skills/glassine.md). */
  listed: boolean;
}
const session: GuideSession = { opened: false, lastSkill: null, lastFolder: null, listed: false };
/** This agent's reading (an engine serves one agent). */
export const guideSession = (): GuideSession => session;

/** Where the library is fetched from: Glassine's own server (GLASSINE_DESIGN_ORIGIN for tests). */
const origin = () => (process.env.GLASSINE_DESIGN_ORIGIN || DEFAULT_SERVER_URL).replace(/\/$/, "");

/** A file of the library, from the cache or Glassine's server; null when the library hasn't got it. */
export async function fetchLibraryFile(rel: string): Promise<string | null> {
  const file = path.join(process.env.GLASSINE_DESIGN_CACHE || cacheDir("design-library"), ...rel.split("/"));
  if (existsSync(file)) return file;
  let res: Response;
  try {
    res = await fetch(`${origin()}/design/${rel.split("/").map(encodeURIComponent).join("/")}`, { signal: AbortSignal.timeout(60_000) });
  } catch (e) {
    throw new Error(`Couldn't reach Glassine's server for the design library (${(e as Error).message}). The skills themselves work offline; their pictures need the internet the first time.`);
  }
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Glassine's server couldn't send ${rel} from the design library (${res.status}). Try again in a minute.`);
  const bytes = Buffer.from(await res.arrayBuffer());
  await mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.part`;
  await writeFile(tmp, bytes);
  await rename(tmp, file);
  return file;
}

/** What an agent puts in an <img src> to place a file of the library on a board. */
export const libraryRef = (_rel: string, file: string) => file;
/** Where a script of the guide can be run from, if the agent can reach it. */
export const scriptPlace = (file: string) => `(This script is at ${file}: run it from there.)\n\n`;

/** The list of what Glassine can do, as it is here: all of it, on a computer. */
export const capabilitiesHere = (list: string): string => list;
