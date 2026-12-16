// Copied from src/board/summary.ts by server/scripts/shared.mjs: change it there.
/**
 * What a list of boards says about each one, from the board alone. Where it's kept adds the rest: the
 * app its thumbnail and sync (store.ts), Glassine's server nothing (server/src/mcp/board/store.ts).
 */
import { pxValue, sizeWord, type Board } from "./core.js";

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

/** The artboards an agent said it's working on within the last minute. */
export const workingNow = (working: Board["working"], now = Date.now()): string[] =>
  Object.entries(working ?? {})
    .filter(([, at]) => now - Date.parse(at) < WORKING_MS)
    .map(([id]) => id);

export function boardFacts(b: Board): BoardSummary {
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
    working: workingNow(b.working),
    ...(b.library ? { isLibrary: true, libraryVersion: b.library.publishedVersion, ...(b.library.isDefault ? { libraryDefault: true } : {}) } : {}),
  };
}
