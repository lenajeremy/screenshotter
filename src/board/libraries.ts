/**
 * Shared Design Systems (Libraries) store:
 *   - Persists published LibraryPackage snapshots locally under .studio/libraries/<boardId>.json
 *     so solo users work 100% offline and team libraries stay cached locally for instant canvas & MCP use.
 *   - Syncs with Glassine Cloud (/api/libraries) when signed in so teams share company-wide Design Systems
 *     (and default-on-new-boards) across every member and AI agent.
 */
import { existsSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { ensureDir, libraryFolder } from "../util/files.js";
import {
  applyLibraryUpdateOps,
  diffLibraryUpdate,
  disableLibraryOps,
  enableLibraryOps,
  libraryContentHash,
  packageBoardLibrary,
  summarizeLibraryPackage,
  type Board,
  type BoardLibraryMeta,
  type LibraryPackage,
  type LibrarySummary,
  type LibraryUpdateDiff,
  type Op,
} from "./core.js";
import { boardFile, changeBoard, getBoard, getSyncMeta, validBoardId } from "./store.js";
import {
  authToken,
  cloudSupportsLibraries,
  ensureLibraryPackageAssets,
  fetchCloudLibrary,
  listCloudLibraries,
  patchCloudLibrary,
  publishCloudLibrary,
  rewriteLibraryPackageAssets,
  unpublishCloudLibrary,
  uploadLocalBoard,
} from "../cloud/client.js";

const libDir = () => ensureDir(path.join(libraryFolder(), ".studio", "libraries"));
const libFile = (id: string) => path.join(libDir(), `${id}.json`);
const defaultsFile = () => path.join(libDir(), "defaults.json");
const boardExists = (id: string) => validBoardId(id) && existsSync(boardFile(id));

const cloudEnabled = () => Boolean(authToken()) && process.env.SCREENSHOTTER_NO_ACCOUNT !== "1";

function writeJsonAtomic(file: string, data: unknown): void {
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  writeFileSync(tmp, JSON.stringify(data));
  renameSync(tmp, file);
}

/** Personal default library IDs stored locally (works offline too). */
export function personalDefaultLibraryIds(): string[] {
  const f = defaultsFile();
  if (!existsSync(f)) return [];
  try {
    const parsed = JSON.parse(readFileSync(f, "utf8")) as { personal?: unknown };
    return Array.isArray(parsed?.personal) ? parsed.personal.filter((x): x is string => typeof x === "string" && validBoardId(x)) : [];
  } catch {
    return [];
  }
}

export function setPersonalDefaultLibrary(id: string, isDefault: boolean): void {
  const cur = new Set(personalDefaultLibraryIds());
  if (isDefault) cur.add(id);
  else cur.delete(id);
  writeJsonAtomic(defaultsFile(), { personal: [...cur] });
}

const localLibCache = new Map<string, { mtimeMs: number; size: number; pkg: LibraryPackage; summary: LibrarySummary }>();

function readLocalLibraryEntry(id: string): { pkg: LibraryPackage; summary: LibrarySummary } | null {
  if (!validBoardId(id)) return null;
  const f = libFile(id);
  if (!existsSync(f)) {
    localLibCache.delete(id);
    return null;
  }
  try {
    const st = statSync(f);
    const cached = localLibCache.get(id);
    if (cached && cached.mtimeMs === st.mtimeMs && cached.size === st.size) {
      return cached;
    }
    const pkg = JSON.parse(readFileSync(f, "utf8")) as LibraryPackage;
    if (!pkg || typeof pkg.id !== "string" || !Array.isArray(pkg.tokens)) return null;
    const entry = { mtimeMs: st.mtimeMs, size: st.size, pkg, summary: summarizeLibraryPackage(pkg) };
    localLibCache.set(id, entry);
    return entry;
  } catch {
    localLibCache.delete(id);
    return null;
  }
}

export function getLocalLibrary(id: string): LibraryPackage | null {
  return readLocalLibraryEntry(id)?.pkg ?? null;
}

export function saveLocalLibrary(pkg: LibraryPackage): void {
  if (!validBoardId(pkg.id)) return;
  const f = libFile(pkg.id);
  writeJsonAtomic(f, pkg);
  try {
    const st = statSync(f);
    localLibCache.set(pkg.id, { mtimeMs: st.mtimeMs, size: st.size, pkg, summary: summarizeLibraryPackage(pkg) });
  } catch {
    localLibCache.delete(pkg.id);
  }
}

export function deleteLocalLibrary(id: string): void {
  if (!validBoardId(id)) return;
  localLibCache.delete(id);
  rmSync(libFile(id), { force: true });
  setPersonalDefaultLibrary(id, false);
}

export function listLocalLibraries(): LibrarySummary[] {
  const d = libDir();
  const defaults = new Set(personalDefaultLibraryIds());
  const out: LibrarySummary[] = [];
  for (const name of readdirSync(d)) {
    if (!name.endsWith(".json") || name === "defaults.json") continue;
    const id = name.slice(0, -5);
    if (!validBoardId(id)) continue;
    const entry = readLocalLibraryEntry(id);
    if (!entry) continue;
    const pkg = entry.pkg;
    // Skip deleted or unpublished local personal boards so stale library files never linger.
    if (pkg.scope === "personal") {
      if (!boardExists(id) && !cloudEnabled()) continue;
      if (boardExists(id)) {
        try {
          if (!getBoard(id).library) continue;
        } catch {
          continue;
        }
      }
    }
    const sum = pkg.scope === "personal" && defaults.has(pkg.id) && !entry.summary.isDefault ? { ...entry.summary, isDefault: true } : entry.summary;
    out.push(sum);
  }
  return out.sort((a, b) => String(b.publishedAt).localeCompare(String(a.publishedAt)));
}

/**
 * List all Design Systems available to the user (local personal/cached + cloud personal & team).
 * Merges by board ID, keeping the newest version when both local cache and cloud exist.
 */
export async function listAllLibraries(opts: { teamId?: string | null; includeCloud?: boolean } = {}): Promise<LibrarySummary[]> {
  const byId = new Map<string, LibrarySummary>();
  for (const loc of listLocalLibraries()) {
    if (opts.teamId && loc.scope === "team" && loc.teamId !== opts.teamId) continue;
    byId.set(loc.id, loc);
  }
  if (opts.includeCloud !== false && cloudEnabled() && (await cloudSupportsLibraries())) {
    try {
      const remote = await listCloudLibraries();
      for (const r of remote) {
        if (opts.teamId && r.scope === "team" && r.teamId !== opts.teamId) continue;
        const prev = byId.get(r.id);
        if (!prev || r.version >= prev.version) byId.set(r.id, r);
      }
    } catch {
      // Offline or transient cloud error: fall back cleanly to local libraries.
    }
  }
  return [...byId.values()].sort((a, b) => {
    // Team libraries for the active team first, then default libraries, then most recently published.
    if (opts.teamId) {
      const aMatch = a.teamId === opts.teamId ? 1 : 0;
      const bMatch = b.teamId === opts.teamId ? 1 : 0;
      if (aMatch !== bMatch) return bMatch - aMatch;
    }
    const aDef = a.isDefault ? 1 : 0;
    const bDef = b.isDefault ? 1 : 0;
    if (aDef !== bDef) return bDef - aDef;
    return String(b.publishedAt).localeCompare(String(a.publishedAt));
  });
}

/** Fetch the latest full LibraryPackage by board ID (cloud-first when online, caching locally + assets). */
export async function resolveLibraryPackage(id: string, opts: { preferLocal?: boolean } = {}): Promise<LibraryPackage | null> {
  if (!validBoardId(id)) return null;
  const local = getLocalLibrary(id);
  if (!opts.preferLocal && cloudEnabled() && (await cloudSupportsLibraries())) {
    try {
      const remote = await fetchCloudLibrary(id);
      if (remote && (!local || remote.version >= local.version)) {
        await ensureLibraryPackageAssets(remote).catch(() => {});
        saveLocalLibrary(remote);
        return remote;
      }
    } catch {
      // Fall back cleanly to local cache when offline.
    }
  }
  return local;
}

/** Publish (or publish a new version of) a board as a Personal or Team Design System. */
export async function publishBoardAsLibrary(
  boardId: string,
  opts: { scope?: "personal" | "team"; isDefault?: boolean; publishedBy?: string } = {},
): Promise<{ pkg: LibraryPackage; board: Board }> {
  const board = getBoard(boardId);
  const sync = getSyncMeta(boardId);
  const scope: "personal" | "team" = sync?.teamId ? "team" : opts.scope ?? board.library?.scope ?? "personal";
  if (scope === "team" && !sync?.teamId) {
    throw new Error("Move this board into a team first to publish it as a Team Design System.");
  }
  const existingLocal = getLocalLibrary(boardId);
  const prevVer = board.library ? Math.max(board.library.publishedVersion, existingLocal?.version ?? 0) : 0;
  const nextVer = prevVer + 1;
  const isDefault = opts.isDefault ?? Boolean(board.library?.isDefault ?? false);
  let pkg = packageBoardLibrary(board, {
    version: nextVer,
    scope,
    ...(sync?.teamId ? { teamId: sync.teamId } : {}),
    ...(sync?.teamName ? { teamName: sync.teamName } : {}),
    isDefault,
    publishedBy: opts.publishedBy,
  });

  const supportsCloud = cloudEnabled() && (await cloudSupportsLibraries());
  if (scope === "team" && !supportsCloud) {
    throw new Error("Your Glassine cloud server needs an update before team Design Systems can sync across teammates.");
  }
  if (supportsCloud && (sync || scope === "team")) {
    // Ensure board exists online before publishing to /api/libraries/:id/publish.
    if (!sync && scope === "personal") {
      try {
        await uploadLocalBoard(boardId);
      } catch {}
    }
    const target = sync?.teamId ? sync.teamId : { teamId: null, boardId };
    try {
      const uploadedPkg = await rewriteLibraryPackageAssets(target, pkg);
      const published = await publishCloudLibrary(boardId, uploadedPkg, isDefault);
      pkg = {
        ...uploadedPkg,
        version: published.version,
        publishedAt: published.publishedAt,
        ...(published.teamName ? { teamName: published.teamName } : {}),
        isDefault: Boolean(published.isDefault),
      };
    } catch (e) {
      if (scope === "team") throw e;
      // Personal board offline: keep local publish working cleanly.
    }
  }

  saveLocalLibrary(pkg);
  if (scope === "personal") setPersonalDefaultLibrary(boardId, isDefault);

  const meta: BoardLibraryMeta = {
    publishedVersion: pkg.version,
    publishedAt: pkg.publishedAt,
    scope,
    ...(pkg.teamId ? { teamId: pkg.teamId } : {}),
    ...(isDefault ? { isDefault: true } : {}),
    publishedHash: libraryContentHash(board),
  };
  const updatedBoard = changeBoard(boardId, [{ op: "libraryMeta", meta }], "studio").board;
  return { pkg, board: updatedBoard };
}

/** Unpublish a board as a Design System (leaves the board itself untouched). */
export async function unpublishBoardAsLibrary(boardId: string): Promise<Board | null> {
  if (cloudEnabled() && (await cloudSupportsLibraries())) {
    await unpublishCloudLibrary(boardId).catch(() => {});
  }
  deleteLocalLibrary(boardId);
  if (!boardExists(boardId)) return null;
  return changeBoard(boardId, [{ op: "libraryMeta", meta: null }], "studio").board;
}

/** Toggle whether a published Design System is enabled by default on new boards. */
export async function setBoardLibraryDefault(boardId: string, isDefault: boolean): Promise<LibrarySummary | null> {
  const pkg = await resolveLibraryPackage(boardId);
  if (!pkg) throw new Error("Publish this board as a Design System first.");
  const supportsCloud = cloudEnabled() && (await cloudSupportsLibraries());
  if (pkg.scope === "team" && !supportsCloud) {
    throw new Error("Your Glassine cloud server needs an update before team Design Systems can sync across teammates.");
  }
  if (supportsCloud) {
    try {
      await patchCloudLibrary(boardId, { isDefault });
    } catch (e) {
      if (pkg.scope === "team") throw e;
    }
  }
  const nextPkg: LibraryPackage = { ...pkg, isDefault };
  saveLocalLibrary(nextPkg);
  if (pkg.scope === "personal") setPersonalDefaultLibrary(boardId, isDefault);
  if (boardExists(boardId)) {
    const b = getBoard(boardId);
    if (b.library) {
      changeBoard(boardId, [{ op: "libraryMeta", meta: { ...b.library, isDefault } }], "studio");
    }
  }
  return summarizeLibraryPackage(nextPkg);
}

/** Check every Design System enabled on `board` for available updates. */
export async function checkBoardLibraryUpdates(board: Board): Promise<LibraryUpdateDiff[]> {
  if (!board.libraries?.length) return [];
  const diffs: LibraryUpdateDiff[] = [];
  for (const link of board.libraries) {
    const pkg = await resolveLibraryPackage(link.id);
    if (!pkg) continue;
    const diff = diffLibraryUpdate(board, pkg);
    if (diff.hasChanges) diffs.push(diff);
  }
  return diffs;
}

/** Enable a published Design System on a board (commits ops via `changeBoard`). */
export async function enableLibraryOnBoard(
  boardId: string,
  libraryId: string,
  by: "studio" | "agent" = "studio",
): Promise<{ board: Board; ops: Op[]; pkg: LibraryPackage }> {
  if (boardId === libraryId) throw new Error("A Design System board already has its own styles and components.");
  const pkg = await resolveLibraryPackage(libraryId);
  if (!pkg) throw new Error("That Design System couldn't be found.");
  const board = getBoard(boardId);
  const ops = enableLibraryOps(board, pkg);
  if (!ops.length) return { board, ops: [], pkg };
  const next = changeBoard(boardId, ops, by).board;
  return { board: next, ops, pkg };
}

/** Disable a Design System on a board safely (commits ops via `changeBoard`). */
export function disableLibraryOnBoard(
  boardId: string,
  libraryId: string,
  by: "studio" | "agent" = "studio",
): { board: Board; ops: Op[] } {
  const board = getBoard(boardId);
  const ops = disableLibraryOps(board, libraryId);
  if (!ops.length) return { board, ops: [] };
  const next = changeBoard(boardId, ops, by).board;
  return { board: next, ops };
}

/** Pull and apply updates from a newer published version of a Design System onto `board`. */
export async function updateLibraryOnBoard(
  boardId: string,
  libraryId: string,
  opts: { tokens?: boolean; fonts?: boolean; shaders?: boolean; components?: string[]; by?: "studio" | "agent" } = {},
): Promise<{ board: Board; ops: Op[]; diff: LibraryUpdateDiff }> {
  const pkg = await resolveLibraryPackage(libraryId);
  if (!pkg) throw new Error("That Design System couldn't be found.");
  const board = getBoard(boardId);
  const diff = diffLibraryUpdate(board, pkg);
  const ops = applyLibraryUpdateOps(board, pkg, opts);
  if (!ops.length) return { board, ops: [], diff };
  const next = changeBoard(boardId, ops, opts.by ?? "studio").board;
  return { board: next, ops, diff };
}

/** Automatically enable any default Personal or Team Design Systems on a freshly created board. */
export async function applyDefaultLibrariesToNewBoard(
  boardId: string,
  opts: { teamId?: string | null; by?: "studio" | "agent"; onOps?: (ops: Op[]) => void } = {},
): Promise<string[]> {
  const enabledNames: string[] = [];
  const all = await listAllLibraries({ teamId: opts.teamId ?? null });
  const defaults = all.filter((l) => {
    if (!l.isDefault || l.id === boardId) return false;
    if (opts.teamId) return l.scope === "team" && l.teamId === opts.teamId;
    return l.scope === "personal";
  });
  for (const d of defaults) {
    try {
      const board = getBoard(boardId);
      if (board.libraries?.some((x) => x.id === d.id)) continue;
      const enabled = await enableLibraryOnBoard(boardId, d.id, opts.by ?? "studio");
      if (enabled.ops.length) opts.onOps?.(enabled.ops);
      enabledNames.push(d.name);
    } catch {
      // Never block new board creation if a default library fails to attach.
    }
  }
  return enabledNames;
}

/** Check whether a published Design System board has unpublished changes relative to its last published hash. */
export function hasUnpublishedLibraryChanges(board: Board): boolean {
  if (!board.library) return false;
  return board.library.publishedHash !== libraryContentHash(board);
}
