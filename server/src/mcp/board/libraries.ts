/**
 * Design Systems for the tools, on the server: the published ones, through the server's own library
 * routes (libraries.ts), as the app's libraries.ts does with a copy on disk.
 */
import { api } from "../context.js";
import {
  applyLibraryUpdateOps,
  diffLibraryUpdate,
  disableLibraryOps,
  enableLibraryOps,
  libraryContentHash,
  packageBoardLibrary,
  type Board,
  type BoardLibraryMeta,
  type LibraryPackage,
  type LibrarySummary,
  type LibraryUpdateDiff,
  type Op,
} from "./core.js";
import { changeBoard, getBoard, validBoardId } from "./store.js";

const route = (id: string) => `/api/libraries/${encodeURIComponent(id)}`;

export async function listAllLibraries(opts: { teamId?: string | null } = {}): Promise<LibrarySummary[]> {
  const { libraries } = await api<{ libraries: LibrarySummary[] }>(`/api/libraries${opts.teamId ? `?teamId=${encodeURIComponent(opts.teamId)}` : ""}`);
  return libraries.sort((a, b) => Number(Boolean(b.isDefault)) - Number(Boolean(a.isDefault)) || String(b.publishedAt).localeCompare(String(a.publishedAt)));
}

export async function resolveLibraryPackage(id: string): Promise<LibraryPackage | null> {
  if (!validBoardId(id)) return null;
  try {
    return (await api<{ library: LibraryPackage }>(route(id))).library;
  } catch (e) {
    // Unpublished, or not this person's to see: the board keeps the copy it has.
    if ([403, 404].includes((e as { status?: number }).status ?? 0)) return null;
    throw e;
  }
}

async function packageOf(id: string): Promise<LibraryPackage> {
  const pkg = await resolveLibraryPackage(id);
  if (!pkg) throw new Error("That Design System couldn't be found.");
  return pkg;
}

/** A team's board is its team's; anyone else's is personal. The server decides which when it's published. */
export async function publishBoardAsLibrary(boardId: string, opts: { scope?: "personal" | "team"; isDefault?: boolean } = {}): Promise<{ pkg: LibraryPackage; board: Board }> {
  const board = getBoard(boardId);
  const isDefault = opts.isDefault ?? Boolean(board.library?.isDefault);
  const draft = packageBoardLibrary(board, { version: (board.library?.publishedVersion ?? 0) + 1, scope: opts.scope ?? "personal", isDefault });
  const { library } = await api<{ library: LibrarySummary }>(`${route(boardId)}/publish`, { body: { isDefault, package: draft } });
  const pkg: LibraryPackage = { ...draft, version: library.version, publishedAt: library.publishedAt, scope: library.scope, ...(library.teamId ? { teamId: library.teamId } : {}), ...(library.teamName ? { teamName: library.teamName } : {}), isDefault: Boolean(library.isDefault) };
  const meta: BoardLibraryMeta = {
    publishedVersion: pkg.version,
    publishedAt: pkg.publishedAt,
    scope: pkg.scope,
    ...(pkg.teamId ? { teamId: pkg.teamId } : {}),
    ...(isDefault ? { isDefault: true } : {}),
    publishedHash: libraryContentHash(board),
  };
  return { pkg, board: changeBoard(boardId, [{ op: "libraryMeta", meta }], "studio").board };
}

export async function unpublishBoardAsLibrary(boardId: string): Promise<Board | null> {
  await api(route(boardId), { method: "DELETE" });
  return changeBoard(boardId, [{ op: "libraryMeta", meta: null }], "studio").board;
}

export async function setBoardLibraryDefault(boardId: string, isDefault: boolean): Promise<LibrarySummary | null> {
  const { library } = await api<{ library: LibrarySummary }>(route(boardId), { method: "PATCH", body: { isDefault } });
  const b = getBoard(boardId);
  if (b.library) changeBoard(boardId, [{ op: "libraryMeta", meta: { ...b.library, isDefault } }], "studio");
  return library;
}

export async function checkBoardLibraryUpdates(board: Board): Promise<LibraryUpdateDiff[]> {
  const diffs: LibraryUpdateDiff[] = [];
  for (const link of board.libraries ?? []) {
    const pkg = await resolveLibraryPackage(link.id);
    const diff = pkg && diffLibraryUpdate(board, pkg);
    if (diff?.hasChanges) diffs.push(diff);
  }
  return diffs;
}

const changed = (boardId: string, ops: Op[]): Board => (ops.length ? changeBoard(boardId, ops, "agent").board : getBoard(boardId));

export async function enableLibraryOnBoard(boardId: string, libraryId: string, _by?: unknown): Promise<{ board: Board; ops: Op[]; pkg: LibraryPackage }> {
  if (boardId === libraryId) throw new Error("A Design System board already has its own styles and components.");
  const pkg = await packageOf(libraryId);
  const ops = enableLibraryOps(getBoard(boardId), pkg);
  return { board: changed(boardId, ops), ops, pkg };
}

export function disableLibraryOnBoard(boardId: string, libraryId: string, _by?: unknown): { board: Board; ops: Op[] } {
  const ops = disableLibraryOps(getBoard(boardId), libraryId);
  return { board: changed(boardId, ops), ops };
}

export async function updateLibraryOnBoard(boardId: string, libraryId: string, opts: { tokens?: boolean; fonts?: boolean; shaders?: boolean; components?: string[]; by?: unknown } = {}): Promise<{ board: Board; ops: Op[]; diff: LibraryUpdateDiff }> {
  const pkg = await packageOf(libraryId);
  const board = getBoard(boardId);
  const diff = diffLibraryUpdate(board, pkg);
  const ops = applyLibraryUpdateOps(board, pkg, opts);
  return { board: changed(boardId, ops), ops, diff };
}

/** The server gives a new board its default Design Systems as it makes it: here, only their names. */
export async function applyDefaultLibrariesToNewBoard(boardId: string, _o?: unknown): Promise<string[]> {
  return (getBoard(boardId).libraries ?? []).map((l) => l.name);
}
