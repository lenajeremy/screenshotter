/**
 * Boards on disk: each one a JSON file in the library (.studio/boards/<id>.json). The Studio and
 * agents (the MCP server, another process) both change them, so every change is a list of steps
 * applied to the latest file under a lock: neither overwrites what the other just did.
 */
import { createHash, randomBytes } from "node:crypto";
import { appendFileSync, closeSync, copyFileSync, existsSync, mkdirSync, openSync, promises as fsp, readdirSync, readFileSync, readSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { ensureDir, resolveUserPath } from "../util/files.js";
import { LOCAL_REF, fromFileRef, portablePath as portable } from "../util/platform.js";
import { libraryFolder } from "../util/files.js";
import { applyOps, emptyBoard, expandOps, followersIndexOf, mapCssUrls, mapSvgImages, newId, pxValue, reconcileOps, sizeWord, svgImageAttrs, upgradeBoard, type Board, type BoardNode, type Op } from "./core.js";
import { attachAnchors, rebaseAndApplyOps, type HlcStamp } from "./crdt.js";
import { deleteBoardHistory } from "./versions.js";

const dir = () => ensureDir(path.join(libraryFolder(), ".studio", "boards"));
export const boardFile = (id: string) => path.join(dir(), `${id}.json`);
export const boardWalFile = (id: string) => path.join(dir(), `${id}.wal.jsonl`);
export const boardThumb = (id: string) => path.join(dir(), `${id}.jpg`);
export const assetDir = () => ensureDir(path.join(dir(), "assets"));
export const syncDir = () => ensureDir(path.join(dir(), ".sync"));
export const syncMetaFile = (id: string) => path.join(syncDir(), `${id}.json`);
export const syncOutboxFile = (id: string) => path.join(syncDir(), `${id}.outbox.jsonl`);
export const syncPendingFile = (id: string) => path.join(syncDir(), `${id}.pending.jsonl`);
export const validBoardId = (id: unknown): id is string => typeof id === "string" && /^[a-z0-9]{6,32}$/.test(id);

export interface SyncMeta {
  boardId: string;
  teamId: string | null;
  ownerId?: string | null;
  scope?: "personal" | "team";
  teamName?: string;
  serverUrl: string;
  syncedRev: number;
}

/** Durable outbound op batch kept on disk until acknowledged by the collaboration server (offline-safe). */
export interface PendingSyncBatch {
  id: string;
  ops: Op[];
  agent?: string;
  baseRev: number;
  hlc: HlcStamp;
  createdAt: string;
}

export function getSyncMeta(id: string): SyncMeta | null {
  if (!validBoardId(id)) return null;
  try {
    const raw = readFileSync(syncMetaFile(id), "utf8");
    const m = JSON.parse(raw) as SyncMeta;
    if (!m || typeof m.boardId !== "string") return null;
    const teamId = typeof m.teamId === "string" && m.teamId ? m.teamId : null;
    return { ...m, teamId, scope: teamId ? "team" : "personal" };
  } catch {
    return null;
  }
}

export function setSyncMeta(meta: SyncMeta): void {
  const f = syncMetaFile(meta.boardId);
  const tmp = `${f}.${process.pid}.tmp`;
  const normalized: SyncMeta = {
    ...meta,
    teamId: meta.teamId || null,
    scope: meta.teamId ? "team" : "personal",
  };
  writeFileSync(tmp, JSON.stringify(normalized));
  renameSync(tmp, f);
}

export function clearSyncMeta(id: string): void {
  if (!validBoardId(id)) return;
  rmSync(syncMetaFile(id), { force: true });
  rmSync(syncOutboxFile(id), { force: true });
  rmSync(syncPendingFile(id), { force: true });
}

export function readPendingSync(id: string): PendingSyncBatch[] {
  if (!validBoardId(id)) return [];
  const file = syncPendingFile(id);
  if (!existsSync(file)) return [];
  try {
    const raw = readFileSync(file, "utf8");
    const out: PendingSyncBatch[] = [];
    for (const line of raw.split("\n")) {
      if (!line.trim()) continue;
      try {
        const b = JSON.parse(line) as PendingSyncBatch;
        if (b && typeof b.id === "string" && Array.isArray(b.ops) && b.ops.length) out.push(b);
      } catch {
        // Ignore torn trailing line.
      }
    }
    return out;
  } catch {
    return [];
  }
}

export function appendPendingSync(id: string, batch: PendingSyncBatch): void {
  if (!validBoardId(id)) return;
  const file = syncPendingFile(id);
  withFileLock(file, () => {
    appendFileSync(file, `${JSON.stringify(batch)}\n`);
  });
}

export function writePendingSync(id: string, batches: PendingSyncBatch[]): void {
  if (!validBoardId(id)) return;
  const file = syncPendingFile(id);
  withFileLock(file, () => {
    if (!batches.length) {
      rmSync(file, { force: true });
      return;
    }
    const tmp = `${file}.${process.pid}.${randomBytes(3).toString("hex")}.tmp`;
    writeFileSync(tmp, batches.map((b) => JSON.stringify(b)).join("\n") + "\n");
    renameSync(tmp, file);
  });
}

export type BoardChangeListener = (info: {
  id: string;
  board: Board;
  applied: Op[];
  by: "agent" | "studio";
  onlyWorking: boolean;
  agentName?: string;
}) => void;

let boardChangeHook: BoardChangeListener | null = null;
/** Register a process-local hook notified immediately after every `changeBoard()` commit (used by MCP bridge push). */
export function setBoardChangeHook(fn: BoardChangeListener | null): void {
  boardChangeHook = fn;
}

export const isSyncedBoard = (id: string): boolean => getSyncMeta(id) !== null;
export const isTeamBoard = (id: string): boolean => Boolean(getSyncMeta(id)?.teamId);

/** A board's file that's there but can't be read (cut short, edited by hand, not a board). */
export class DamagedBoard extends Error {
  constructor(readonly id: string) {
    super(`The board ${id} can't be read: its file is damaged (${boardFile(id)}).`);
  }
}

interface FileStamp {
  ino: number;
  size: number;
  mtimeMs: number;
}

interface BoardCacheEntry {
  base: FileStamp;
  wal: FileStamp | null;
  walEntries: number;
  board: Board;
}

interface WalEntry {
  rev: number;
  ops: Op[];
  by?: "agent" | "studio";
  updatedAt?: string;
  onlyWorking?: boolean;
}

const WAL_MIN_BYTES = 64 * 1024;       // Boards >= 64 KB use append-only WAL instead of full-file JSON rewrite on every edit.
const WAL_MAX_ENTRIES = 64;            // Trigger immediate async compaction when WAL exceeds 64 entries.
const WAL_MAX_BYTES = 512 * 1024;      // Or when WAL exceeds 512 KB.
const WAL_SYNC_FLUSH_ENTRIES = 160;    // Safety valve if async compaction falls far behind under heavy load.
const COMPACT_DEBOUNCE_MS = 1800;      // Debounce full JSON compaction after edit bursts settle.

const boardCache = new Map<string, BoardCacheEntry>();
const compactTimers = new Map<string, ReturnType<typeof setTimeout>>();
const compacting = new Set<string>();
const compactAgain = new Set<string>();
const dirtyPaths = new Map<string, { file: string; wal: string; id: string }>();

function statStamp(p: string): FileStamp | null {
  try {
    const s = statSync(p);
    return { ino: s.ino, size: s.size, mtimeMs: s.mtimeMs };
  } catch {
    return null;
  }
}

function sameStamp(a: FileStamp | null, b: FileStamp | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return a.ino === b.ino && a.size === b.size && a.mtimeMs === b.mtimeMs;
}

function readSlice(file: string, offset: number, length: number): Buffer {
  if (length <= 0) return Buffer.alloc(0);
  const fd = openSync(file, "r");
  try {
    const buf = Buffer.allocUnsafe(length);
    let total = 0;
    while (total < length) {
      const n = readSync(fd, buf, total, length - total, offset + total);
      if (n <= 0) break;
      total += n;
    }
    return total === length ? buf : buf.subarray(0, total);
  } finally {
    closeSync(fd);
  }
}

function shallowForApply(board: Board): Board {
  return {
    ...board,
    ...(board.fonts ? { fonts: board.fonts.slice() } : {}),
    ...(board.shaders ? { shaders: board.shaders.slice() } : {}),
  };
}

function applyWalBuffer(initial: Board, buf: Buffer): { board: Board; applied: number } {
  if (!buf.length) return { board: initial, applied: 0 };
  const text = buf.toString("utf8");
  let board = initial;
  let applied = 0;
  for (const line of text.split("\n")) {
    if (!line.trim()) continue;
    let entry: WalEntry;
    try {
      entry = JSON.parse(line) as WalEntry;
    } catch {
      // Torn trailing line from an interrupted write — ignore safely.
      continue;
    }
    if (!entry || !Array.isArray(entry.ops)) continue;
    // Skip design entries already baked into the base snapshot (idempotent crash recovery).
    if (!entry.onlyWorking && typeof entry.rev === "number" && entry.rev <= board.rev) continue;
    try {
      const res = applyOps(shallowForApply(board), entry.ops);
      board = entry.onlyWorking
        ? res.board
        : {
            ...res.board,
            rev: typeof entry.rev === "number" ? Math.max(board.rev + 1, entry.rev) : board.rev + 1,
            updatedAt: entry.updatedAt || board.updatedAt,
            ...(entry.by ? { by: entry.by } : {}),
          };
      applied++;
    } catch {
      // Ignore stale/out-of-date WAL entries safely.
    }
  }
  return { board, applied };
}

function readByPath(id: string, file: string, wal: string): Board | undefined {
  const baseStamp = statStamp(file);
  if (!baseStamp) {
    boardCache.delete(file);
    return undefined;
  }
  const walStamp = statStamp(wal);
  const cached = boardCache.get(file);

  // Fast path 1: neither base JSON nor WAL changed -> instant in-memory hit.
  if (cached && sameStamp(cached.base, baseStamp) && sameStamp(cached.wal, walStamp)) {
    return cached.board;
  }

  // Fast path 2: base JSON untouched and WAL only grew (e.g. external MCP process appended) -> replay only the new tail bytes.
  if (cached && sameStamp(cached.base, baseStamp) && walStamp) {
    const prevSize = cached.wal && cached.wal.ino === walStamp.ino ? cached.wal.size : 0;
    if (walStamp.size >= prevSize && (cached.wal === null || cached.wal.ino === walStamp.ino)) {
      try {
        const delta = readSlice(wal, prevSize, walStamp.size - prevSize);
        const replayed = applyWalBuffer(cached.board, delta);
        boardCache.set(file, {
          base: baseStamp,
          wal: walStamp,
          walEntries: cached.walEntries + replayed.applied,
          board: replayed.board,
        });
        return replayed.board;
      } catch {
        // Fall through to full read if WAL rotated concurrently.
      }
    }
  }

  let text: string;
  try {
    text = readFileSync(file, "utf8");
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") {
      boardCache.delete(file);
      return undefined;
    }
    throw e;
  }
  let baseBoard: Board | undefined;
  try {
    const b = JSON.parse(text) as Board;
    if (b && typeof b === "object" && Array.isArray(b.pages) && b.nodes && typeof b.nodes === "object") baseBoard = upgradeBoard(b);
  } catch {
    // Falls through to the error below.
  }
  if (!baseBoard) {
    boardCache.delete(file);
    throw new DamagedBoard(id);
  }

  let board = baseBoard;
  let walEntries = 0;
  let finalWalStamp = walStamp;
  if (walStamp && walStamp.size > 0) {
    try {
      const walBuf = readFileSync(wal);
      const replayed = applyWalBuffer(baseBoard, walBuf);
      board = replayed.board;
      walEntries = replayed.applied;
      finalWalStamp = statStamp(wal);
    } catch {
      finalWalStamp = statStamp(wal);
    }
  }
  boardCache.set(file, { base: baseStamp, wal: finalWalStamp, walEntries, board });
  return board;
}

/** The board on disk; undefined when there's no file, DamagedBoard when there's one that can't be read. */
function read(id: string): Board | undefined {
  return readByPath(id, boardFile(id), boardWalFile(id));
}

function cancelCompaction(file: string) {
  const t = compactTimers.get(file);
  if (t) {
    clearTimeout(t);
    compactTimers.delete(file);
  }
  compactAgain.delete(file);
  dirtyPaths.delete(file);
}

function scheduleCompaction(file: string, wal: string, id: string, delayMs: number) {
  const existing = compactTimers.get(file);
  if (existing) clearTimeout(existing);
  const timer = setTimeout(() => {
    compactTimers.delete(file);
    void compactFileAsync(file, wal, id);
  }, delayMs);
  timer.unref?.();
  compactTimers.set(file, timer);
}

/**
 * Compact a board's WAL into its main .json file without blocking concurrent edits:
 *   1. Brief lock (~0.05ms) captures current in-memory snapshot + base stamp + exact WAL byte offset.
 *   2. Heavy JSON.stringify + async disk write runs completely OUTSIDE the lock.
 *   3. Brief lock (~0.1ms) verifies base is unchanged, atomically swaps .json, and trims WAL to only any post-snapshot tail bytes.
 */
async function compactFileAsync(file: string, wal: string, id: string): Promise<void> {
  if (compacting.has(file)) {
    compactAgain.add(file);
    return;
  }
  compacting.add(file);
  try {
    let snap: Board | undefined;
    let baseBefore: FileStamp | null = null;
    let snapWalBytes = 0;
    try {
      withFileLock(file, () => {
        baseBefore = statStamp(file);
        const walBefore = statStamp(wal);
        if (!baseBefore || !walBefore || walBefore.size === 0) {
          dirtyPaths.delete(file);
          return;
        }
        snap = readByPath(id, file, wal);
        snapWalBytes = walBefore.size;
      });
    } catch {
      return;
    }
    if (!snap || !baseBefore) return;

    const tmp = `${file}.${process.pid}.${randomBytes(3).toString("hex")}.compact.tmp`;
    try {
      await fsp.writeFile(tmp, JSON.stringify(snap), "utf8");
    } catch {
      rmSync(tmp, { force: true });
      return;
    }

    let stillHasTail = false;
    try {
      withFileLock(file, () => {
        const baseNow = statStamp(file);
        if (!baseNow || !sameStamp(baseNow, baseBefore)) {
          rmSync(tmp, { force: true });
          return;
        }
        const walNow = statStamp(wal);
        let tail: Buffer = Buffer.alloc(0);
        if (walNow && walNow.size > snapWalBytes) {
          tail = readSlice(wal, snapWalBytes, walNow.size - snapWalBytes);
        }
        renameSync(tmp, file);
        if (tail.length > 0) {
          const walTmp = `${wal}.${process.pid}.${randomBytes(3).toString("hex")}.tmp`;
          writeFileSync(walTmp, tail);
          renameSync(walTmp, wal);
          stillHasTail = true;
        } else {
          rmSync(wal, { force: true });
          dirtyPaths.delete(file);
        }
        const newBaseStamp = statStamp(file);
        const newWalStamp = tail.length > 0 ? statStamp(wal) : null;
        if (newBaseStamp && snap) {
          const updated = tail.length > 0 ? applyWalBuffer(snap, tail) : { board: snap, applied: 0 };
          boardCache.set(file, {
            base: newBaseStamp,
            wal: newWalStamp,
            walEntries: updated.applied,
            board: updated.board,
          });
        } else {
          boardCache.delete(file);
        }
      });
    } catch {
      rmSync(tmp, { force: true });
    }

    if (stillHasTail) {
      dirtyPaths.set(file, { file, wal, id });
      scheduleCompaction(file, wal, id, COMPACT_DEBOUNCE_MS);
    }
  } finally {
    compacting.delete(file);
    if (compactAgain.delete(file)) {
      scheduleCompaction(file, wal, id, 100);
    }
  }
}

function flushPathSync(file: string, wal: string, id: string): void {
  const t = compactTimers.get(file);
  if (t) {
    clearTimeout(t);
    compactTimers.delete(file);
  }
  compactAgain.delete(file);
  dirtyPaths.delete(file);
  if (!existsSync(file) || !existsSync(wal)) return;
  try {
    withFileLock(file, () => {
      if (!existsSync(file) || !existsSync(wal)) return;
      const b = readByPath(id, file, wal);
      if (!b) return;
      const tmp = `${file}.${process.pid}.${randomBytes(3).toString("hex")}.tmp`;
      writeFileSync(tmp, JSON.stringify(b));
      renameSync(tmp, file);
      rmSync(wal, { force: true });
      const baseStamp = statStamp(file);
      if (baseStamp) boardCache.set(file, { base: baseStamp, wal: null, walEntries: 0, board: b });
      else boardCache.delete(file);
    });
  } catch {
    // WAL stays intact on disk and will be replayed cleanly on the next open.
  }
}

/** Synchronously compact a single board's WAL into its base JSON file if pending. */
export function flushBoardSnapshot(id: string): void {
  if (!validBoardId(id)) return;
  flushPathSync(boardFile(id), boardWalFile(id), id);
}

/** Synchronously compact every board in this process that has uncompacted WAL edits (called on Studio shutdown). */
export function flushBoardSnapshots(): void {
  for (const entry of [...dirtyPaths.values()]) flushPathSync(entry.file, entry.wal, entry.id);
}

/** A damaged board's file moved out of the way (kept beside the others, not listed), so it can be recovered. */
function setAside(id: string): string {
  const file = boardFile(id);
  const kept = `${file}.damaged-${new Date().toISOString().replace(/[:.]/g, "-")}`;
  renameSync(file, kept);
  rmSync(boardWalFile(id), { force: true });
  cancelCompaction(file);
  boardCache.delete(file);
  return kept;
}

function write(b: Board) {
  const file = boardFile(b.id);
  const wal = boardWalFile(b.id);
  const tmp = `${file}.${process.pid}.${randomBytes(3).toString("hex")}.tmp`;
  writeFileSync(tmp, JSON.stringify(b));
  renameSync(tmp, file);
  rmSync(wal, { force: true });
  cancelCompaction(file);
  const baseStamp = statStamp(file);
  if (baseStamp) boardCache.set(file, { base: baseStamp, wal: null, walEntries: 0, board: b });
  else boardCache.delete(file);
}

function commitChange(id: string, next: Board, entry: WalEntry) {
  const file = boardFile(id);
  const wal = boardWalFile(id);
  const cached = boardCache.get(file);
  const baseSize = cached?.base.size ?? statStamp(file)?.size ?? 0;
  const hasReplace = entry.ops.some((o) => o.op === "replace");
  const curEntries = cached?.walEntries ?? 0;

  if (baseSize < WAL_MIN_BYTES || hasReplace || curEntries >= WAL_SYNC_FLUSH_ENTRIES) {
    write(next);
    return;
  }

  appendFileSync(wal, `${JSON.stringify(entry)}\n`);
  const baseStamp = cached?.base ?? statStamp(file);
  const walStamp = statStamp(wal);
  const walEntries = curEntries + 1;
  if (baseStamp) boardCache.set(file, { base: baseStamp, wal: walStamp, walEntries, board: next });
  else boardCache.delete(file);

  dirtyPaths.set(file, { file, wal, id });
  const largeBoard = baseSize >= 2 * 1024 * 1024;
  const maxEntries = largeBoard ? Math.max(WAL_MAX_ENTRIES, 128) : WAL_MAX_ENTRIES;
  const maxBytes = largeBoard ? Math.max(WAL_MAX_BYTES, 2 * 1024 * 1024) : WAL_MAX_BYTES;
  const debounceMs = largeBoard ? 10_000 : COMPACT_DEBOUNCE_MS;
  const immediate = walEntries >= maxEntries || (walStamp?.size ?? 0) >= maxBytes;
  scheduleCompaction(file, wal, id, immediate ? 0 : debounceMs);
}

const pause = (ms: number) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

/** Run `fn` holding the board's lock. */
const withLock = <T>(id: string, fn: () => T): T => withFileLock(boardFile(id), fn);

const alive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === "EPERM";
  }
};
const ownerOf = (lock: string) => {
  try {
    return readFileSync(path.join(lock, "owner"), "utf8");
  } catch {
    return undefined;
  }
};

/**
 * A lock left behind: its process has gone, or it was never finished being taken (no owner after
 * a few seconds), or it's been held far longer than any change takes. A slow change by a live
 * process keeps its lock.
 */
function staleLock(lock: string): string | false {
  let age: number;
  try {
    age = Date.now() - statSync(lock).mtimeMs;
  } catch {
    return false;
  }
  const owner = ownerOf(lock);
  if (owner === undefined) return age > 5000 ? "" : false;
  const pid = Number(owner.split(":")[0]);
  return !Number.isInteger(pid) || !alive(pid) || age > 60_000 ? owner : false;
}

/**
 * Run `fn` holding a file's lock: a folder only one process can make at a time, with its owner
 * (process and a random tag) written inside, so a stale one is told from a slow one and only its
 * owner removes it.
 */
export function withFileLock<T>(file: string, fn: () => T): T {
  const lock = `${file}.lock`;
  const me = `${process.pid}:${randomBytes(6).toString("hex")}`;
  const start = Date.now();
  for (;;) {
    try {
      mkdirSync(lock);
      writeFileSync(path.join(lock, "owner"), me);
      break;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e;
      const stale = staleLock(lock);
      if (stale !== false) {
        // Moved aside in one step, so of two processes clearing it only one does. If what was
        // moved isn't the lock judged stale (it was replaced meanwhile), it goes back.
        const aside = `${lock}.stale-${me.replace(":", "-")}`;
        try {
          renameSync(lock, aside);
          if ((ownerOf(aside) ?? "") !== stale) renameSync(aside, lock);
          else rmSync(aside, { recursive: true, force: true });
        } catch {
          // Someone else cleared it first.
        }
        continue;
      }
      if (Date.now() - start > 8000) throw new Error("The board is busy; try again in a moment.");
      pause(6);
    }
  }
  try {
    return fn();
  } finally {
    if (ownerOf(lock) === me) rmSync(lock, { recursive: true, force: true });
  }
}

export interface BoardSummary {
  id: string;
  name: string;
  rev: number;
  createdAt: string;
  updatedAt: string;
  by?: "agent" | "studio";
  pages: Array<{ id: string; name: string; artboards: Array<{ id: string; name: string; width: string; height: string; x: number; y: number }> }>;
  layers: number;
  /** Its thumbnail, once rendered, and when it was drawn. */
  thumb?: string;
  thumbAt?: number;
  /** Artboards an agent wrote to in the last minute. */
  working: string[];
  /** Its file is there but can't be read: it can be deleted, or the file recovered by hand. */
  damaged?: boolean;
  file?: string;
  /** Set when this board is synced online (personal or team) on the collaboration server. */
  synced?: boolean;
  scope?: "personal" | "team";
  teamId?: string;
  teamName?: string;
  /** Set when this board is published as a reusable Design System (library). */
  isLibrary?: boolean;
  libraryVersion?: number;
  libraryDefault?: boolean;
}

export const WORKING_MS = 60_000;

export function summarizeBoard(b: Board): BoardSummary {
  const thumb = boardThumb(b.id);
  const now = Date.now();
  const sync = getSyncMeta(b.id);
  return {
    id: b.id,
    name: b.name,
    rev: b.rev,
    createdAt: b.createdAt,
    updatedAt: b.updatedAt,
    by: b.by,
    pages: b.pages.map((p) => ({
      id: p.id,
      name: p.name,
      artboards: p.children
        .filter((id) => b.nodes[id])
        .map((id) => ({ id, name: b.nodes[id].name, width: sizeWord(b, id, "width"), height: sizeWord(b, id, "height"), x: pxValue(b.nodes[id].style.left) ?? 0, y: pxValue(b.nodes[id].style.top) ?? 0 })),
    })),
    layers: Object.keys(b.nodes).length,
    thumb: existsSync(thumb) ? thumb : undefined,
    thumbAt: existsSync(thumb) ? statSync(thumb).mtimeMs : undefined,
    working: workingNow(b.working, now),
    ...(sync ? { synced: true, scope: sync.teamId ? "team" : "personal", ...(sync.teamId ? { teamId: sync.teamId } : {}), ...(sync.teamName ? { teamName: sync.teamName } : {}) } : {}),
    ...(b.library ? { isLibrary: true, libraryVersion: b.library.publishedVersion, ...(b.library.isDefault ? { libraryDefault: true } : {}) } : {}),
  };
}

/** The artboards an agent said it's working on within the last minute. */
export const workingNow = (working: Board["working"], now = Date.now()): string[] =>
  Object.entries(working ?? {})
    .filter(([, at]) => now - Date.parse(at) < WORKING_MS)
    .map(([id]) => id);

/** The person's scratchpad: one board that's always there for trying things out, a page per try. */
export const SCRATCHPAD = "scratchpad";

/** "scratchpad", "my scratchpad", "Scratch pad"…: what the person or an agent calls it. */
export const isScratchpad = (ref: unknown) => typeof ref === "string" && /^(my\s+|the\s+)?scratch\s*pad$/i.test(ref.trim());

/** The scratchpad, made the first time anyone asks for it. */
export function scratchpad(): Board {
  const had = readOrAside(SCRATCHPAD);
  if (had) return had;
  return withLock(SCRATCHPAD, () => {
    const now = readOrAside(SCRATCHPAD);
    if (now) return now;
    const b: Board = { ...emptyBoard(SCRATCHPAD, "Scratchpad", new Date().toISOString()), by: "studio" };
    write(b);
    return b;
  });
}

/** The scratchpad is always there: a damaged one is kept aside (to recover) and a fresh one made, never written over. */
function readOrAside(id: string): Board | undefined {
  try {
    return read(id);
  } catch (e) {
    if (!(e instanceof DamagedBoard)) throw e;
    console.error(`${e.message} It was kept as ${setAside(id)}; a new one takes its place.`);
    return undefined;
  }
}

/** A fresh page on the scratchpad for one try, named for it (the first page, while it's still empty and unnamed). */
export function scratchPage(name: string | undefined, by: "agent" | "studio"): { board: Board; page: { id: string; name: string } } {
  const b = scratchpad();
  const title = name?.trim().slice(0, 80) || `Try ${b.pages.length + 1}`;
  const first = b.pages[0];
  if (b.pages.length === 1 && !first.children.length && first.name === "Page 1") {
    return { board: changeBoard(SCRATCHPAD, [{ op: "setPage", id: first.id, name: title }], by).board, page: { id: first.id, name: title } };
  }
  const id = newId();
  return { board: changeBoard(SCRATCHPAD, [{ op: "addPage", page: { id, name: title, children: [] } }], by).board, page: { id, name: title } };
}

/** Every board, newest first, with the scratchpad (made if it isn't yet) always at the top. */
export function listBoards(): BoardSummary[] {
  scratchpad();
  const out: BoardSummary[] = [];
  for (const f of readdirSync(dir())) {
    const id = f.slice(0, -5);
    if (!f.endsWith(".json") || !validBoardId(id)) continue;
    try {
      const b = read(id);
      if (b) out.push(summarizeBoard(b));
    } catch {
      // One that can't be read is listed as that, so it doesn't just vanish (and can be deleted).
      out.push(damagedSummary(id));
    }
  }
  return out.sort((a, b) => Number(b.id === SCRATCHPAD) - Number(a.id === SCRATCHPAD) || b.updatedAt.localeCompare(a.updatedAt));
}

function damagedSummary(id: string): BoardSummary {
  const at = (() => {
    try {
      return statSync(boardFile(id)).mtime.toISOString();
    } catch {
      return new Date(0).toISOString();
    }
  })();
  return { id, name: `Damaged board (${id})`, rev: 0, createdAt: at, updatedAt: at, pages: [], layers: 0, working: [], damaged: true, file: boardFile(id) };
}

export function getBoard(id: unknown): Board {
  if (!validBoardId(id)) throw new Error("Unknown board");
  if (id === SCRATCHPAD) return scratchpad();
  const b = read(id);
  if (!b) throw new Error("That board doesn't exist (it may have been deleted).");
  return b;
}

/** A board by id, or by name: the exact name, else the only one containing the words. */
export function findBoard(ref: string): Board {
  if (ref === SCRATCHPAD || isScratchpad(ref)) return scratchpad();
  if (validBoardId(ref) && existsSync(boardFile(ref))) return getBoard(ref);
  const q = ref.trim().toLowerCase();
  const all = listBoards().filter((x) => !x.damaged);
  const exact = all.filter((x) => x.name.toLowerCase() === q);
  const hits = exact.length ? exact : all.filter((x) => x.name.toLowerCase().includes(q));
  if (hits.length === 1) return getBoard(hits[0].id);
  if (!hits.length) throw new Error(`No board is called "${ref}". board_list shows them.`);
  throw new Error(`Several boards match "${ref}": ${hits.map((h) => `${h.name} (${h.id})`).join(", ")}. Give the id.`);
}

export function createBoard(name: string | undefined, by: "agent" | "studio"): Board {
  const id = newId(12);
  const now = new Date().toISOString();
  const b = { ...emptyBoard(id, name?.trim() || "Untitled board", now), by };
  write(b);
  return b;
}

export interface Changed {
  board: Board;
  inverse: Op[];
  /** Operations actually applied (after component expansion and reconciliation), for live sync. */
  applied: Op[];
  /** Someone else changed the board since `base`: the caller should load it again. */
  stale: boolean;
  /** Copies were brought in line with their components in the same save (load it again too). */
  repaired?: boolean;
}

/**
 * Apply steps to the board on disk, as one change. Components' copies follow (`expand`), unless the
 * steps already include that (the Studio works it out as it shows the change).
 */
export function changeBoard(id: string, ops: Op[], by: "agent" | "studio", base?: number, { expand = true, reconcile = false } = {}): Changed {
  if (!validBoardId(id)) throw new Error("Unknown board");
  let hookPayload: Parameters<BoardChangeListener>[0] | null = null;
  const result = withLock(id, () => {
    const current = read(id);
    if (!current) throw new Error("That board doesn't exist (it may have been deleted).");
    const expanded = expand ? expandOps(current, ops) : ops;
    const anchored = attachAnchors(current, expanded);
    let { board, inverse } = applyOps(shallowForApply(current), anchored);
    // Materialize `place: true` adds with the exact coordinates computed above so synced peers and
    // the collaboration server never recompute a diverging freeSpot.
    let applied: Op[] = anchored.map((op) => {
      if (op.op !== "add" || !op.place || op.parent) return op;
      const nodes: Record<string, BoardNode> = { ...op.nodes };
      for (const nid of op.ids) {
        const placed = board.nodes[nid];
        if (placed && nodes[nid]) nodes[nid] = { ...nodes[nid], style: { ...placed.style } };
      }
      const { place: _drop, ...rest } = op;
      return { ...rest, nodes };
    });
    // Steps worked out elsewhere (the Studio's, its copies already followed) may predate a copy
    // someone else placed meanwhile: only run reconcile when the base revision is actually stale!
    const stale = base !== undefined && base !== current.rev;
    let repaired = false;
    if (reconcile && stale && followersIndexOf(board.nodes).size > 0) {
      const fix = reconcileOps(board);
      if (fix.length) {
        const r = applyOps(shallowForApply(board), fix);
        board = r.board;
        inverse = [...r.inverse, ...inverse];
        applied = [...applied, ...fix];
        repaired = true;
      }
    }
    // Who is working where is bookkeeping, not a change to the design: the revision stays.
    const onlyWorking = ops.every((o) => o.op === "working" || o.op === "agent");
    const updatedAt = new Date().toISOString();
    const next: Board = onlyWorking ? board : { ...board, rev: current.rev + 1, updatedAt, by };
    commitChange(id, next, {
      rev: next.rev,
      ops: applied,
      ...(onlyWorking ? { onlyWorking: true } : { by, updatedAt }),
    });
    const agentStep = ops.find((o): o is Extract<Op, { op: "agent" }> => o.op === "agent");
    const agentName =
      by === "agent"
        ? agentStep?.agent?.name || Object.values(next.agents ?? {}).sort((a, b) => b.lastAt.localeCompare(a.lastAt))[0]?.name || "Agent"
        : undefined;
    // An agent (MCP, another process) changed a synced online board (personal or team): queue ops for Studio to push live.
    if (by === "agent" && !onlyWorking && isSyncedBoard(id)) {
      const designOps = applied.filter((o) => o.op !== "working" && o.op !== "agent");
      if (designOps.length) {
        appendFileSync(syncOutboxFile(id), `${JSON.stringify({ rev: next.rev, ops: designOps, agent: agentName })}\n`);
      }
    }
    if (boardChangeHook) {
      hookPayload = { id, board: next, applied, by, onlyWorking, ...(agentName ? { agentName } : {}) };
    }
    return { board: next, inverse, applied, stale, repaired };
  });
  if (hookPayload && boardChangeHook) {
    try {
      boardChangeHook(hookPayload);
    } catch {}
  }
  return result;
}

/**
 * Link a board that was only on this Mac to the online copy just uploaded from it (same id), if
 * nothing changed it since revision `uploadedRev` was read. Under the board's lock, so every change,
 * yours or an agent's, either made it into the upload or comes after the link and is sent on like
 * any change to an online board. False: it changed meanwhile, upload again.
 */
export function linkOnlineBoard(meta: SyncMeta, uploadedRev: number): boolean {
  if (!validBoardId(meta.boardId)) throw new Error("Unknown board");
  return withLock(meta.boardId, () => {
    const cur = read(meta.boardId);
    if (cur?.rev !== uploadedRev) return false;
    // Align local disk rev to the server's initial rev so welcome snapshots and rev-polls never
    // drop server updates when a heavily edited local board (e.g. rev=50) goes online at rev=1.
    if (cur.rev !== meta.syncedRev) write({ ...cur, rev: meta.syncedRev });
    setSyncMeta(meta);
    return true;
  });
}

/** Write a synced board snapshot received from the collaboration server under its file lock. */
export function writeSyncedBoard(board: Board, opts?: { preserveLocalLibraries?: boolean }): Board {
  if (!validBoardId(board.id)) throw new Error("Unknown board");
  return withLock(board.id, () => {
    let next = upgradeBoard(board);
    if (opts?.preserveLocalLibraries) {
      let cur: Board | undefined;
      try {
        cur = read(board.id);
      } catch {}
      if (cur) {
        const merged: Board = { ...next };
        if (!merged.library && cur.library) merged.library = { ...cur.library };
        if (!merged.libraries?.length && cur.libraries?.length) merged.libraries = cur.libraries.map((l) => ({ ...l }));
        if ((!merged.libraryNodes || !Object.keys(merged.libraryNodes).length) && cur.libraryNodes && Object.keys(cur.libraryNodes).length) {
          merged.libraryNodes = { ...cur.libraryNodes };
        }
        // Older cloud servers strip libraryId from tokens/fonts/shaders: restore local provenance.
        const tokLib = new Map(cur.tokens.filter((t) => t.libraryId).map((t) => [t.name, t.libraryId!]));
        if (tokLib.size) {
          merged.tokens = merged.tokens.map((t) => (!t.libraryId && tokLib.has(t.name) ? { ...t, libraryId: tokLib.get(t.name) } : t));
        }
        const fontLib = new Map((cur.fonts ?? []).filter((f) => f.libraryId).map((f) => [`${f.family}:${f.weight ?? ""}:${f.style ?? ""}`, f.libraryId!]));
        if (fontLib.size && merged.fonts?.length) {
          merged.fonts = merged.fonts.map((f) => {
            const k = `${f.family}:${f.weight ?? ""}:${f.style ?? ""}`;
            return !f.libraryId && fontLib.has(k) ? { ...f, libraryId: fontLib.get(k) } : f;
          });
        }
        const shaderLib = new Map((cur.shaders ?? []).filter((s) => s.libraryId).map((s) => [s.name, s.libraryId!]));
        if (shaderLib.size && merged.shaders?.length) {
          merged.shaders = merged.shaders.map((s) => (!s.libraryId && shaderLib.has(s.name) ? { ...s, libraryId: shaderLib.get(s.name) } : s));
        }
        next = merged;
      }
    }
    write(next);
    return next;
  });
}

/** Apply remote team operations received over WebSockets to the local file without queuing them back out. */
export function applyRemoteOpsToDisk(id: string, ops: Op[], serverRev: number): Board {
  if (!validBoardId(id)) throw new Error("Unknown board");
  return withLock(id, () => {
    const current = read(id);
    if (!current) throw new Error("That board doesn't exist.");
    const res = rebaseAndApplyOps(shallowForApply(current), ops, { concurrent: true, recordClocks: false });
    const updatedAt = new Date().toISOString();
    const next: Board = { ...res.board, rev: Math.max(current.rev + 1, serverRev), updatedAt, by: "studio" };
    if (res.applied.length || next.rev !== current.rev) {
      commitChange(id, next, { rev: next.rev, ops: res.applied, by: "studio", updatedAt });
    }
    return next;
  });
}

/** Read and clear any ops written by external MCP agents for a synced team board. */
export function drainSyncOutbox(id: string): Array<{ rev?: number; ops: Op[]; agent?: string }> {
  if (!validBoardId(id)) return [];
  const file = syncOutboxFile(id);
  if (!existsSync(file)) return [];
  return withLock(id, () => {
    if (!existsSync(file)) return [];
    const raw = readFileSync(file, "utf8");
    rmSync(file, { force: true });
    const out: Array<{ rev?: number; ops: Op[]; agent?: string }> = [];
    for (const line of raw.split("\n")) {
      if (!line.trim()) continue;
      try {
        const parsed = JSON.parse(line) as { rev?: number; ops?: Op[]; agent?: string };
        if (Array.isArray(parsed.ops) && parsed.ops.length) out.push({ ...(typeof parsed.rev === "number" ? { rev: parsed.rev } : {}), ops: parsed.ops, agent: parsed.agent });
      } catch {}
    }
    return out;
  });
}

export function deleteBoard(id: unknown) {
  if (!validBoardId(id)) throw new Error("Unknown board");
  if (id === SCRATCHPAD) throw new Error("The scratchpad is always there: delete its pages instead.");
  // Under the board's lock: a change being saved meanwhile would otherwise write it back.
  withLock(id, () => {
    const file = boardFile(id);
    cancelCompaction(file);
    boardCache.delete(file);
    rmSync(file, { force: true });
    rmSync(boardWalFile(id), { force: true });
    rmSync(boardThumb(id), { force: true });
  });
  clearSyncMeta(id);
  rmSync(commentsFile(id), { force: true });
  deleteBoardHistory(id);
}

/** A board's comments live beside it (comments/<id>.json), apart from the design and its undo. */
export const commentsFile = (id: string) => path.join(ensureDir(path.join(dir(), "comments")), `${id}.json`);

export function duplicateBoard(id: unknown): Board {
  const b = getBoard(id);
  const now = new Date().toISOString();
  // The agents (and the comments that go to them) stay with the original; a duplicate isn't published as a library yet.
  const copy: Board = { ...structuredClone(b), id: newId(12), name: `${b.name} copy`, rev: 0, createdAt: now, updatedAt: now, by: "studio", working: {}, agents: {} };
  delete copy.library;
  write(copy);
  return copy;
}

/**
 * Pictures from outside the library are copied in (by their contents, so the same one is kept once),
 * so a board still shows them after the original moves. URLs and data: URIs are left as they are.
 */
export function adoptImages(nodes: Record<string, BoardNode>, warnings: string[] = []): Record<string, BoardNode> {
  const lib = path.resolve(libraryFolder());
  for (const n of Object.values(nodes)) {
    if ((n.type !== "image" && n.type !== "video") || !n.src) continue;
    const adopted = adoptImage(n.src, lib);
    if (adopted.warning) warnings.push(adopted.warning);
    n.src = adopted.src;
    if (n.type === "video" && n.poster) n.poster = adoptImage(n.poster, lib).src;
  }
  for (const n of Object.values(nodes)) adoptCssPictures(n.style, warnings, lib);
  // A vector's pictures (<image href="/path">) too: the Studio serves only the library's files.
  const svgPicture = (src: string) => {
    if (!LOCAL_REF.test(src)) return src;
    const adopted = adoptImage(src, lib);
    if (adopted.warning) warnings.push(`There's no picture at ${src}: the vector's <image> shows nothing.`);
    return adopted.src;
  };
  for (const n of Object.values(nodes)) {
    if (n.type !== "svg" && n.type !== "vector") continue;
    if (n.attrs) n.attrs = svgImageAttrs(n.tag, n.attrs, svgPicture);
    for (const k of ["svg", "defs", "text"] as const) if (n[k]) n[k] = mapSvgImages(n[k]!, svgPicture);
  }
  return nodes;
}

/** A local file in CSS (url(/path), url(~/path), url(file://…)): a picture to copy into the library. */
const LOCAL_URL = /url\(\s*['"]?(\/|~|file:|[a-z]:[\\/]|\\\\)/i;

/**
 * Pictures that CSS points at (a background-image, say) copied into the library like image layers'
 * are, so the Studio can show them (it serves only the library's files).
 */
export function adoptCssPictures(style: Record<string, string | null | undefined>, warnings: string[] = [], lib = path.resolve(libraryFolder())) {
  for (const [k, v] of Object.entries(style)) {
    if (typeof v !== "string" || !LOCAL_URL.test(v)) continue;
    style[k] = mapCssUrls(v, (src) => {
      if (!LOCAL_REF.test(src)) return src;
      const adopted = adoptImage(src, lib);
      if (adopted.warning) warnings.push(adopted.warning);
      return adopted.src;
    });
  }
}

export function adoptImage(src: string, lib = path.resolve(libraryFolder())): { src: string; warning?: string } {
  if (/^(https?:|data:|blob:)/i.test(src)) return { src };
  const file = resolveUserPath(fromFileRef(src));
  if (!existsSync(file)) return { src, warning: `There's no picture at ${src}: its image layer is empty.` };
  if (file.startsWith(lib + path.sep)) return { src: portable(file) };
  const ext = path.extname(file).toLowerCase() || ".png";
  // A big file (a video) is known by where it is, its size and when it changed, not read whole to be hashed.
  const st = statSync(file);
  const hash = createHash("sha1")
    .update(st.size > 64 * 1024 * 1024 ? `${file}:${st.size}:${st.mtimeMs}` : readFileSync(file))
    .digest("hex")
    .slice(0, 16);
  const out = path.join(assetDir(), `${hash}${ext}`);
  if (!existsSync(out)) copyFileSync(file, out);
  return { src: portable(out) };
}
