// Copied from src/board/change.ts by server/scripts/shared.mjs: change it there.
/**
 * Steps asked for, worked out against a board: what a change does before anyone stores it. The app
 * keeps the result on disk (store.ts); Glassine's server puts it in the live board
 * (server/src/mcp/board/store.ts). Both must come to the same steps, so it's here once.
 */
import { applyOps, expandOps, type Board, type BoardNode, type Op } from "./core.js";
import { attachAnchors } from "./crdt.js";

/** A copy of a board that applying steps can write to without touching the original. */
export function shallowForApply(board: Board): Board {
  return {
    ...board,
    ...(board.fonts ? { fonts: board.fonts.slice() } : {}),
    ...(board.shaders ? { shaders: board.shaders.slice() } : {}),
  };
}

/** Steps applied to `current`, with what undoes them and the exact steps to send to everyone else. */
export function resolveChange(current: Board, ops: Op[], expand = true): { board: Board; inverse: Op[]; applied: Op[] } {
  // Components' copies follow their component.
  const anchored = attachAnchors(current, expand ? expandOps(current, ops) : ops);
  const { board, inverse } = applyOps(shallowForApply(current), anchored);
  // Materialize `place: true` adds with the exact coordinates computed above so synced peers and
  // the collaboration server never recompute a diverging freeSpot.
  const applied: Op[] = anchored.map((op) => {
    if (op.op !== "add" || !op.place || op.parent) return op;
    const nodes: Record<string, BoardNode> = { ...op.nodes };
    for (const nid of op.ids) {
      const placed = board.nodes[nid];
      if (placed && nodes[nid]) nodes[nid] = { ...nodes[nid], style: { ...placed.style } };
    }
    const { place: _drop, ...rest } = op;
    return { ...rest, nodes };
  });
  return { board, inverse, applied };
}
