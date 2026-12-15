/**
 * Board Version History: hybrid named checkpoints, automatic idle/agent milestones,
 * and gzipped board JSON snapshots stored in .studio/boards/.history/<boardId>/.
 *
 * Referenced images & assets remain deduplicated in .studio/boards/assets/, so snapshots stay
 * tiny (~15-30 KB gzipped) and restoring is always non-destructive (backs up current state first).
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import * as fsp from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { gunzipSync, gzip, gzipSync } from "node:zlib";
import { ensureDir, libraryFolder } from "../util/files.js";
import { newId, upgradeBoard, type Board } from "./core.js";
import { boardFile, boardWalFile, getBoard, validBoardId, withFileLock } from "./store.js";

const gzipAsync = promisify(gzip);
/** In-memory cache of the latest saved snapshot metadata per board so hot saves skip disk reads. */
const topSnapCache = new Map<string, { rev: number; at: number }>();
const autoSnapInFlight = new Set<string>();

export type VersionKind = "manual" | "auto" | "agent" | "restore";

export interface VersionEntry {
  id: string;
  rev: number;
  kind: VersionKind;
  label?: string;
  note?: string;
  by: string;
  agent?: string;
  createdAt: string;
  pages: number;
  layers: number;
  bytes: number;
}

const AUTO_MIN_INTERVAL_MS = 10 * 60 * 1000; // 10 minutes between auto-snapshots
const AUTO_MIN_REV_DELTA = 25; // or every 25 revisions
const MAX_RECENT_AUTO = 30; // keep up to 30 auto-snapshots within 24h
const MAX_TOTAL_AUTO = 60; // cap total auto-snapshots after daily thinning

const historyRoot = () => ensureDir(path.join(libraryFolder(), ".studio", "boards", ".history"));
export const boardHistoryDir = (boardId: string) => path.join(historyRoot(), boardId);
const indexFile = (boardId: string) => path.join(boardHistoryDir(boardId), "index.json");
const snapFile = (boardId: string, versionId: string) => path.join(boardHistoryDir(boardId), `${versionId}.json.gz`);
const withHistoryLock = <T>(boardId: string, fn: () => T): T => {
  ensureDir(boardHistoryDir(boardId));
  return withFileLock(indexFile(boardId), fn);
};

const validVersionId = (id: unknown): id is string => typeof id === "string" && /^[a-z0-9]{6,32}$/i.test(id);

function readIndex(boardId: string): VersionEntry[] {
  const f = indexFile(boardId);
  if (!existsSync(f)) return [];
  try {
    const parsed = JSON.parse(readFileSync(f, "utf8"));
    return Array.isArray(parsed) ? (parsed as VersionEntry[]) : [];
  } catch {
    return [];
  }
}

function writeIndex(boardId: string, entries: VersionEntry[]) {
  const dir = ensureDir(boardHistoryDir(boardId));
  const f = path.join(dir, "index.json");
  const tmp = `${f}.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify(entries, null, 2));
  renameSync(tmp, f);
}

/** Strip transient live-cursor/working state before snapshotting a board (no deep clone needed for JSON.stringify). */
function cleanSnapshot(board: Board): Board {
  return {
    ...board,
    working: {},
  };
}

/** Prune old auto-snapshots while ALWAYS keeping manual, agent, and restore milestones forever. */
function pruneAutoSnapshots(boardId: string, entries: VersionEntry[]): VersionEntry[] {
  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;
  const kept: VersionEntry[] = [];
  const dropped: string[] = [];
  let recentAuto = 0;
  let totalAuto = 0;
  const seenDays = new Set<string>();

  for (const e of entries) {
    if (e.kind !== "auto") {
      kept.push(e);
      continue;
    }
    const age = now - Date.parse(e.createdAt);
    if (age <= dayMs) {
      if (recentAuto < MAX_RECENT_AUTO && totalAuto < MAX_TOTAL_AUTO) {
        recentAuto++;
        totalAuto++;
        kept.push(e);
      } else {
        dropped.push(e.id);
      }
    } else if (age <= 30 * dayMs && totalAuto < MAX_TOTAL_AUTO) {
      const dayKey = e.createdAt.slice(0, 10);
      if (!seenDays.has(dayKey)) {
        seenDays.add(dayKey);
        totalAuto++;
        kept.push(e);
      } else {
        dropped.push(e.id);
      }
    } else {
      dropped.push(e.id);
    }
  }

  for (const id of dropped) rmSync(snapFile(boardId, id), { force: true });
  return kept;
}

/** List all saved versions for a board, newest first. */
export function listVersions(boardId: string): VersionEntry[] {
  if (!validBoardId(boardId)) throw new Error("Unknown board");
  return readIndex(boardId);
}

export interface SaveVersionOptions {
  kind?: VersionKind;
  label?: string;
  note?: string;
  by?: string;
  agent?: string;
  /** Save even if the latest version already captures this exact `rev`. */
  force?: boolean;
}

/** Capture a gzipped snapshot of the current board state. */
export function saveVersion(boardId: string, opts: SaveVersionOptions = {}): VersionEntry {
  if (!validBoardId(boardId)) throw new Error("Unknown board");
  return withHistoryLock(boardId, () => {
    const board = getBoard(boardId);
    const entries = readIndex(boardId);
    const kind: VersionKind = opts.kind ?? "manual";
    const label = opts.label?.trim() || undefined;
    const note = opts.note?.trim() || undefined;

    // If an identical rev is already at the top and this isn't a forced/stronger milestone, reuse/upgrade it
    const top = entries[0];
    if (!opts.force && top && top.rev === board.rev) {
      if (kind === "auto") return top;
      if (top.kind === "auto" && (kind === "manual" || kind === "agent" || kind === "restore")) {
        const upgraded: VersionEntry = {
          ...top,
          kind,
          label: label ?? top.label,
          note: note ?? top.note,
          by: opts.by || top.by,
          agent: opts.agent ?? top.agent,
        };
        entries[0] = upgraded;
        writeIndex(boardId, entries);
        return upgraded;
      }
    }

    const dir = ensureDir(boardHistoryDir(boardId));
    mkdirSync(dir, { recursive: true });
    const id = newId(12);
    const gz = gzipSync(Buffer.from(JSON.stringify(cleanSnapshot(board)), "utf8"), { level: 6 });
    const file = snapFile(boardId, id);
    const tmp = `${file}.${process.pid}.tmp`;
    writeFileSync(tmp, gz);
    renameSync(tmp, file);

    const entry: VersionEntry = {
      id,
      rev: board.rev,
      kind,
      ...(label ? { label } : {}),
      ...(note ? { note } : {}),
      by: opts.by || (board.by === "agent" ? "Agent" : "You"),
      ...(opts.agent ? { agent: opts.agent } : {}),
      createdAt: new Date().toISOString(),
      pages: board.pages.length,
      layers: Object.keys(board.nodes).length,
      bytes: gz.length,
    };

    const next = pruneAutoSnapshots(boardId, [entry, ...entries]);
    writeIndex(boardId, next);
    topSnapCache.set(boardId, { rev: entry.rev, at: Date.parse(entry.createdAt) || Date.now() });
    return entry;
  });
}

function getCachedTop(boardId: string): { rev: number; at: number } | null {
  const hit = topSnapCache.get(boardId);
  if (hit) return hit;
  const top = readIndex(boardId)[0];
  if (!top) return null;
  const meta = { rev: top.rev, at: Date.parse(top.createdAt) || 0 };
  topSnapCache.set(boardId, meta);
  return meta;
}

/**
 * Create an automatic snapshot if the board has meaningfully changed since the last saved version.
 * When `idle` is true (user paused or closed the board), snapshots any unsaved revision immediately.
 */
export function maybeAutoSnapshot(boardId: string, { idle = false, by = "You" } = {}): VersionEntry | null {
  if (!validBoardId(boardId)) return null;
  try {
    const board = getBoard(boardId);
    if (board.rev === 0 && Object.keys(board.nodes).length === 0) return null;
    const top = getCachedTop(boardId);
    if (top && top.rev === board.rev) return null;
    if (!idle && top) {
      const elapsed = Date.now() - top.at;
      const delta = Math.abs(board.rev - top.rev);
      if (elapsed < AUTO_MIN_INTERVAL_MS && delta < AUTO_MIN_REV_DELTA) return null;
    }
    return saveVersion(boardId, { kind: "auto", by });
  } catch {
    return null;
  }
}

/**
 * Non-blocking automatic snapshot for hot Studio saves: checks the in-memory rev cache in O(1),
 * compresses on libuv's worker pool (`gzipAsync`), and writes off the HTTP response path so large
 * 20 MB boards never freeze `/api/board/ops`.
 */
export function scheduleAutoSnapshot(boardId: string, { idle = false, by = "You", board }: { idle?: boolean; by?: string; board?: Board } = {}): void {
  if (!validBoardId(boardId) || autoSnapInFlight.has(boardId)) return;
  try {
    const b = board ?? getBoard(boardId);
    if (b.rev === 0 && Object.keys(b.nodes).length === 0) return;
    const top = getCachedTop(boardId);
    if (top && top.rev === b.rev) return;
    if (!idle && top) {
      const elapsed = Date.now() - top.at;
      const delta = Math.abs(b.rev - top.rev);
      if (elapsed < AUTO_MIN_INTERVAL_MS && delta < AUTO_MIN_REV_DELTA) return;
    }
    autoSnapInFlight.add(boardId);
    const snapBoard = cleanSnapshot(b);
    const rev = b.rev;
    const pages = b.pages.length;
    const layers = Object.keys(b.nodes).length;
    const author = by || (b.by === "agent" ? "Agent" : "You");
    const level = layers >= 4000 ? 3 : 6;
    setImmediate(async () => {
      try {
        const dir = ensureDir(boardHistoryDir(boardId));
        await fsp.mkdir(dir, { recursive: true });
        const id = newId(12);
        const buf = Buffer.from(JSON.stringify(snapBoard), "utf8");
        const gz = await gzipAsync(buf, { level });
        const file = snapFile(boardId, id);
        const tmp = `${file}.${process.pid}.tmp`;
        await fsp.writeFile(tmp, gz);
        await fsp.rename(tmp, file);
        withHistoryLock(boardId, () => {
          const entries = readIndex(boardId);
          if (entries[0]?.rev === rev) {
            rmSync(file, { force: true });
            topSnapCache.set(boardId, { rev: entries[0].rev, at: Date.parse(entries[0].createdAt) || Date.now() });
            return;
          }
          const createdAt = new Date().toISOString();
          const entry: VersionEntry = { id, rev, kind: "auto", by: author, createdAt, pages, layers, bytes: gz.length };
          const next = pruneAutoSnapshots(boardId, [entry, ...entries]);
          writeIndex(boardId, next);
          topSnapCache.set(boardId, { rev, at: Date.parse(createdAt) || Date.now() });
        });
      } catch {
        // Best-effort background auto-snapshot
      } finally {
        autoSnapInFlight.delete(boardId);
      }
    });
  } catch {
    // Best-effort
  }
}

/** Read a saved version's metadata and full upgraded Board snapshot. */
export function getVersionSnapshot(boardId: string, versionId: string): { entry: VersionEntry; board: Board } {
  if (!validBoardId(boardId)) throw new Error("Unknown board");
  if (!validVersionId(versionId)) throw new Error("Unknown version");
  const entries = readIndex(boardId);
  const entry = entries.find((e) => e.id === versionId);
  if (!entry) throw new Error("That version doesn't exist.");
  const f = snapFile(boardId, versionId);
  if (!existsSync(f)) throw new Error("That version's snapshot file is missing.");
  const raw = gunzipSync(readFileSync(f)).toString("utf8");
  const board = upgradeBoard(JSON.parse(raw) as Board);
  return { entry, board };
}

/** Rename or annotate a version (naming an auto-save promotes it to a permanent manual checkpoint!). */
export function updateVersion(boardId: string, versionId: string, patch: { label?: string; note?: string }): VersionEntry {
  if (!validBoardId(boardId)) throw new Error("Unknown board");
  if (!validVersionId(versionId)) throw new Error("Unknown version");
  return withHistoryLock(boardId, () => {
    const entries = readIndex(boardId);
    const idx = entries.findIndex((e) => e.id === versionId);
    if (idx < 0) throw new Error("That version doesn't exist.");
    const cur = entries[idx];
    const label = patch.label !== undefined ? patch.label.trim() || undefined : cur.label;
    const note = patch.note !== undefined ? patch.note.trim() || undefined : cur.note;
    const updated: VersionEntry = {
      ...cur,
      kind: cur.kind === "auto" && (label || note) ? "manual" : cur.kind,
      label,
      note,
    };
    if (!updated.label) delete updated.label;
    if (!updated.note) delete updated.note;
    entries[idx] = updated;
    writeIndex(boardId, entries);
    return updated;
  });
}

/** Delete a saved version snapshot. */
export function deleteVersion(boardId: string, versionId: string): { deleted: string } {
  if (!validBoardId(boardId)) throw new Error("Unknown board");
  if (!validVersionId(versionId)) throw new Error("Unknown version");
  return withHistoryLock(boardId, () => {
    const entries = readIndex(boardId);
    const next = entries.filter((e) => e.id !== versionId);
    if (next.length === entries.length) throw new Error("That version doesn't exist.");
    writeIndex(boardId, next);
    rmSync(snapFile(boardId, versionId), { force: true });
    return { deleted: versionId };
  });
}

/**
 * Non-destructively restore a board to a saved version:
 * 1. Saves a permanent backup of the current live board ("Before restore") unless already snapshotted.
 * 2. Writes the restored snapshot's contents onto the live board with `rev = current.rev + 1`.
 */
export function restoreVersion(
  boardId: string,
  versionId: string,
  { by = "You" } = {},
): { board: Board; backup: VersionEntry | null; restored: VersionEntry } {
  if (!validBoardId(boardId)) throw new Error("Unknown board");
  const { entry, board: snap } = getVersionSnapshot(boardId, versionId);

  // 1. Auto-backup current state before overwriting
  const currentBefore = getBoard(boardId);
  const existingTop = readIndex(boardId)[0];
  let backup: VersionEntry | null = null;
  if (!existingTop || existingTop.rev !== currentBefore.rev) {
    backup = saveVersion(boardId, {
      kind: "restore",
      label: `Before restoring ${entry.label || `v${entry.rev}`}`,
      by,
      force: true,
    });
  }

  // 2. Write restored contents as a new forward revision under the board lock
  const nextBoard = withFileLock(boardFile(boardId), () => {
    const live = getBoard(boardId);
    const next: Board = {
      ...live,
      name: snap.name || live.name,
      pages: structuredClone(snap.pages),
      nodes: structuredClone(snap.nodes),
      tokens: structuredClone(snap.tokens ?? []),
      fonts: snap.fonts ? structuredClone(snap.fonts) : live.fonts,
      shaders: snap.shaders ? structuredClone(snap.shaders) : undefined,
      rev: live.rev + 1,
      updatedAt: new Date().toISOString(),
      by: by === "Agent" ? "agent" : "studio",
    };
    const f = boardFile(boardId);
    const tmp = `${f}.${process.pid}.tmp`;
    writeFileSync(tmp, JSON.stringify(next));
    renameSync(tmp, f);
    rmSync(boardWalFile(boardId), { force: true });
    return next;
  });

  // 3. Record a milestone noting the restore point
  const restored = saveVersion(boardId, {
    kind: "restore",
    label: `Restored ${entry.label || `version from ${new Date(entry.createdAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`}`,
    by,
    force: true,
  });

  return { board: nextBoard, backup, restored };
}

/** Create a brand-new independent local board from any board snapshot (local or cloud version). */
export function createBoardFromSnapshot(snap: Board, name?: string, fallbackSuffix = " (version copy)"): Board {
  const now = new Date().toISOString();
  const id = newId(12);
  const copy: Board = {
    ...structuredClone(snap),
    id,
    name: name?.trim() || `${snap.name || "Untitled board"}${fallbackSuffix}`,
    rev: 0,
    createdAt: now,
    updatedAt: now,
    by: "studio",
    working: {},
    agents: {},
  };
  const f = boardFile(id);
  const tmp = `${f}.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify(copy));
  renameSync(tmp, f);
  return copy;
}

/** Duplicate any historical version into a brand-new independent board. */
export function duplicateVersionAsBoard(boardId: string, versionId: string, name?: string): Board {
  const { entry, board: snap } = getVersionSnapshot(boardId, versionId);
  const suffix = entry.label ? ` (${entry.label})` : " (version copy)";
  return createBoardFromSnapshot(snap, name, suffix);
}

/** Remove all version history files for a deleted board. */
export function deleteBoardHistory(boardId: string): void {
  if (!validBoardId(boardId)) return;
  const dir = boardHistoryDir(boardId);
  if (existsSync(dir)) rmSync(dir, { recursive: true, force: true });
}

/** Ensure orphaned lock/tmp files don't linger (helper for tests/diagnostics). */
export function historyDiskBytes(boardId: string): number {
  const dir = boardHistoryDir(boardId);
  if (!existsSync(dir)) return 0;
  let total = 0;
  for (const f of readdirSync(dir)) {
    if (!f.endsWith(".json.gz")) continue;
    try {
      total += readFileSync(path.join(dir, f)).length;
    } catch {}
  }
  return total;
}
