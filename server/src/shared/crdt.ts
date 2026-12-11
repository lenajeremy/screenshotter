// Copied from src/board/crdt.ts by scripts/shared.mjs: change it there.
/**
 * Shared conflict-resolution primitives for Glassine's op-log sync engine:
 *   - Hybrid Logical Clock (HLC) stamps for deterministic Last-Write-Wins (LWW) ordering
 *   - Per-node, per-property LWW merging (`set` style keys, attrs, fields, `replaceStyle`, `token`, `rename`, `setPage`)
 *   - Anchor-relative child ordering (`afterId`) so concurrent `add`/`move` ops preserve sibling order
 *   - Surgical op rebasing (`rebaseAndApplyOps`) so a conflict on one layer (e.g. concurrent delete)
 *     never rejects or discards valid edits to other layers in the same batch.
 */
import { ancestors, applyOps, canHold, subtree, type Board, type BoardNode, type Op, type Style } from "./core.js";

/** Deterministic Lamport-wall clock stamp for per-property Last-Write-Wins tie-breaking. */
export interface HlcStamp {
  /** Millisecond timestamp (clamped near server wall clock to resist client clock skew). */
  ts: number;
  /** Monotonic tie-breaker counter within the same millisecond. */
  seq?: number;
  /** Stable peer/client identifier for deterministic total ordering when ts & seq match. */
  client: string;
}

/** Per-room / per-session map from property key (e.g. `node:n1:style.left`) to winning HLC stamp. */
export type PropertyClockMap = Map<string, HlcStamp>;

export interface RebaseOptions {
  /** Per-property LWW clock map (mutated when `recordClocks !== false`). */
  clocks?: PropertyClockMap;
  /** Clock stamp for the incoming batch. */
  stamp?: HlcStamp;
  /** Set of node IDs known to have been deleted in this session (enables remove-wins). */
  deletedNodes?: Set<string>;
  /** True when the client's batch was based on an older revision than `input.rev` (concurrent edit / offline replay). */
  concurrent?: boolean;
  /** Whether winning writes should update `clocks` and `deletedNodes` (default true). */
  recordClocks?: boolean;
}

export interface RebaseResult {
  board: Board;
  /** The exact effective operations that were applied after LWW filtering and conflict rebasing. */
  applied: Op[];
  /** Number of ops completely dropped due to concurrent delete-wins or losing LWW. */
  dropped: number;
  /** True if any op was modified, pruned, or dropped during conflict resolution. */
  rebased: boolean;
}

const SET_FIELD_KEYS = [
  "name",
  "tag",
  "text",
  "src",
  "poster",
  "video",
  "svg",
  "defs",
  "shape",
  "hidden",
  "locked",
  "isComponent",
  "isComponentSet",
  "variantProps",
  "variantOrder",
  "instanceOf",
  "master",
  "overrides",
  "mask",
  "shader",
  "effects",
  "interactions",
] as const;

/** Total order on HLC stamps: returns > 0 if `a` wins over `b`, < 0 if `b` wins, 0 if identical. */
export function compareHlc(a: HlcStamp, b: HlcStamp): number {
  if (a.ts !== b.ts) return a.ts - b.ts;
  const sa = a.seq ?? 0;
  const sb = b.seq ?? 0;
  if (sa !== sb) return sa - sb;
  return a.client < b.client ? -1 : a.client > b.client ? 1 : 0;
}

/** Clamp an untrusted client timestamp within `maxSkewMs` of `now` so a misconfigured clock cannot hijack LWW. */
export function normalizeStamp(raw: { ts?: unknown; seq?: unknown; client?: unknown } | undefined, fallbackClient: string, now = Date.now(), maxSkewMs = 60_000): HlcStamp {
  const client = typeof raw?.client === "string" && raw.client.trim() ? raw.client.trim().slice(0, 64) : fallbackClient;
  const rawTs = typeof raw?.ts === "number" && Number.isFinite(raw.ts) ? Math.round(raw.ts) : now;
  const ts = Math.max(now - maxSkewMs, Math.min(now + maxSkewMs, rawTs));
  const seq = typeof raw?.seq === "number" && Number.isInteger(raw.seq) && raw.seq >= 0 ? raw.seq : 0;
  return { ts, seq, client };
}

/**
 * Annotate `add` and `move` ops with `afterId` (the sibling ID right before `op.index`, or `null`
 * for index 0) using the local `board` state BEFORE applying them. On concurrent rebase, `afterId`
 * lets the server preserve relative sibling order even when peers inserted/removed earlier siblings.
 */
export function attachAnchors(board: Board, ops: Op[]): Op[] {
  const defaultPage = board.pages[0]?.id ?? "";
  const lists = new Map<string, string[]>();
  const loc = new Map<string, { parent: string | null; page?: string }>();

  const listKey = (parent: string | null, page?: string) => (parent ? `n:${parent}` : `p:${page ?? defaultPage}`);
  const getList = (parent: string | null, page?: string): string[] => {
    const key = listKey(parent, page);
    let arr = lists.get(key);
    if (!arr) {
      arr = parent
        ? (board.nodes[parent]?.children ?? []).slice()
        : (board.pages.find((p) => p.id === (page ?? defaultPage))?.children ?? []).slice();
      lists.set(key, arr);
    }
    return arr;
  };
  const getLoc = (id: string): { parent: string | null; page?: string } | null => {
    if (loc.has(id)) return loc.get(id)!;
    const n = board.nodes[id];
    if (!n) return null;
    if (n.parent) return { parent: n.parent };
    const pg = board.pages.find((p) => p.children.includes(id));
    return { parent: null, page: pg?.id ?? defaultPage };
  };
  const detachFromShadow = (id: string) => {
    const cur = getLoc(id);
    if (!cur) return cur;
    const arr = getList(cur.parent, cur.page);
    const i = arr.indexOf(id);
    if (i >= 0) arr.splice(i, 1);
    return cur;
  };

  return ops.map((op) => {
    if (op.op === "add") {
      const pageId = op.parent ? undefined : op.page ?? defaultPage;
      const list = getList(op.parent, pageId);
      let nextOp: Extract<Op, { op: "add" }> = op;
      if (op.index !== undefined && op.afterId === undefined) {
        if (op.index <= 0) nextOp = { ...op, afterId: null };
        else if (op.index <= list.length) nextOp = { ...op, afterId: list[op.index - 1] ?? null };
      }
      // Advance shadow sibling lists so subsequent ops in the same batch anchor accurately.
      const at = op.index === undefined || op.index < 0 || op.index > list.length ? list.length : op.index;
      list.splice(at, 0, ...op.ids);
      for (const [nid, node] of Object.entries(op.nodes)) {
        if (node.children) lists.set(`n:${nid}`, node.children.slice());
        loc.set(nid, op.ids.includes(nid) ? { parent: op.parent, ...(pageId ? { page: pageId } : {}) } : { parent: node.parent });
      }
      return nextOp;
    }
    if (op.op === "move") {
      const prev = detachFromShadow(op.id);
      const pageId = op.parent ? undefined : op.page ?? prev?.page ?? defaultPage;
      const siblings = getList(op.parent, pageId);
      let nextOp: Extract<Op, { op: "move" }> = op;
      if (op.index !== undefined && op.afterId === undefined) {
        if (op.index <= 0) nextOp = { ...op, afterId: null };
        else if (op.index <= siblings.length) nextOp = { ...op, afterId: siblings[op.index - 1] ?? null };
      }
      const at = op.index === undefined || op.index < 0 || op.index > siblings.length ? siblings.length : op.index;
      siblings.splice(at, 0, op.id);
      loc.set(op.id, { parent: op.parent, ...(pageId ? { page: pageId } : {}) });
      return nextOp;
    }
    if (op.op === "delete") {
      for (const id of op.ids) detachFromShadow(id);
      return op;
    }
    return op;
  });
}

function resolveAnchorIndex(siblings: string[], index: number | undefined, afterId: string | null | undefined): { index: number | undefined; adjusted: boolean } {
  if (afterId === undefined) {
    if (index === undefined) return { index: undefined, adjusted: false };
    const clamped = Math.max(0, Math.min(siblings.length, index));
    return { index: clamped, adjusted: clamped !== index };
  }
  if (afterId === null) {
    return { index: 0, adjusted: index !== 0 };
  }
  const pos = siblings.indexOf(afterId);
  if (pos >= 0) {
    const resolved = pos + 1;
    return { index: resolved, adjusted: index !== resolved };
  }
  if (index === undefined) return { index: undefined, adjusted: false };
  const clamped = Math.max(0, Math.min(siblings.length, index));
  return { index: clamped, adjusted: clamped !== index };
}

function shallowForApply(board: Board): Board {
  return {
    ...board,
    ...(board.fonts ? { fonts: board.fonts.slice() } : {}),
    ...(board.shaders ? { shaders: board.shaders.slice() } : {}),
    ...(board.library ? { library: { ...board.library } } : {}),
    ...(board.libraries ? { libraries: board.libraries.map((l) => ({ ...l })) } : {}),
    ...(board.libraryNodes ? { libraryNodes: { ...board.libraryNodes } } : {}),
  };
}

/**
 * Rebase and apply a batch of operations against `input` using per-property LWW and surgical
 * conflict resolution:
 *   - Non-concurrent invalid operations (e.g. editing a layer that never existed when `concurrent` is false)
 *     still throw `OpError` via `applyOps` so malformed edits are cleanly rejected.
 *   - Concurrent / offline conflicts resolve per-property (LWW) and per-op (remove-wins over edits to
 *     deleted nodes, idempotent duplicate deletes/adds, anchor-relative sibling ordering) without
 *     discarding unrelated valid edits in the batch.
 */
export function rebaseAndApplyOps(input: Board, ops: Op[], opts: RebaseOptions = {}): RebaseResult {
  const clocks = opts.clocks;
  const stamp = opts.stamp;
  const deletedNodes = opts.deletedNodes;
  const concurrent = Boolean(opts.concurrent);
  const record = opts.recordClocks !== false;

  const canWrite = (key: string): boolean => {
    if (!clocks || !stamp) return true;
    const prev = clocks.get(key);
    if (!prev) return true;
    return compareHlc(stamp, prev) >= 0;
  };
  const markWritten = (keys: string[]) => {
    if (!record || !clocks || !stamp) return;
    for (const k of keys) {
      const prev = clocks.get(k);
      if (!prev || compareHlc(stamp, prev) >= 0) clocks.set(k, stamp);
    }
  };
  const isDeleted = (id: string) => Boolean(deletedNodes?.has(id));

  let board = input;
  const applied: Op[] = [];
  let dropped = 0;
  let rebased = false;

  for (const op of ops) {
    switch (op.op) {
      case "set": {
        const n = board.nodes[op.id];
        if (!n) {
          if (concurrent || isDeleted(op.id)) {
            dropped++;
            rebased = true;
            continue;
          }
          // Non-concurrent edit to a non-existent layer -> let applyOps throw OpError.
          applyOps(shallowForApply(board), [op]);
          continue;
        }

        const nextOp: Extract<Op, { op: "set" }> = { op: "set", id: op.id, ...(op.sync ? { sync: true } : {}) };
        const keysWritten: string[] = [];
        let hasChange = false;
        let opModified = false;

        if (op.replaceStyle) {
          const merged: Style = {};
          const allKeys = new Set([...Object.keys(n.style), ...Object.keys(op.replaceStyle)]);
          for (const k of allKeys) {
            const ck = `node:${op.id}:style.${k}`;
            if (!canWrite(ck)) {
              // Preserve the newer concurrent value for this specific style property.
              if (n.style[k] !== undefined) merged[k] = n.style[k];
              opModified = true;
            } else {
              if (op.replaceStyle[k] !== undefined) merged[k] = op.replaceStyle[k];
              keysWritten.push(ck);
            }
          }
          nextOp.replaceStyle = merged;
          hasChange = true;
        }

        if (op.style) {
          const kept: Record<string, string | null> = {};
          let keptCount = 0;
          for (const [k, v] of Object.entries(op.style)) {
            const ck = `node:${op.id}:style.${k}`;
            if (canWrite(ck)) {
              kept[k] = v;
              keysWritten.push(ck);
              keptCount++;
            } else {
              opModified = true;
            }
          }
          if (keptCount > 0) {
            nextOp.style = kept;
            hasChange = true;
          }
        }

        if (op.attrs) {
          const kept: Record<string, string | null> = {};
          let keptCount = 0;
          for (const [k, v] of Object.entries(op.attrs)) {
            const ck = `node:${op.id}:attrs.${k}`;
            if (canWrite(ck)) {
              kept[k] = v;
              keysWritten.push(ck);
              keptCount++;
            } else {
              opModified = true;
            }
          }
          if (keptCount > 0) {
            nextOp.attrs = kept;
            hasChange = true;
          }
        }

        for (const k of SET_FIELD_KEYS) {
          if (op[k] === undefined) continue;
          const ck = `node:${op.id}:${k}`;
          if (canWrite(ck)) {
            (nextOp as Record<string, unknown>)[k] = op[k];
            keysWritten.push(ck);
            hasChange = true;
          } else {
            opModified = true;
          }
        }

        if (!hasChange) {
          dropped++;
          rebased = true;
          continue;
        }

        board = applyOps(shallowForApply(board), [nextOp]).board;
        markWritten(keysWritten);
        applied.push(nextOp);
        if (opModified) rebased = true;
        break;
      }

      case "add": {
        if (op.parent && !board.nodes[op.parent]) {
          if (concurrent || isDeleted(op.parent)) {
            dropped++;
            rebased = true;
            continue;
          }
          applyOps(shallowForApply(board), [op]);
          continue;
        }

        // Filter out root IDs already present on the board when replaying concurrently.
        let ids = op.ids;
        let nodes = op.nodes;
        let opModified = false;
        if (concurrent) {
          const freshIds = ids.filter((id) => !board.nodes[id]);
          if (freshIds.length !== ids.length) {
            opModified = true;
            ids = freshIds;
            if (!ids.length) {
              dropped++;
              rebased = true;
              continue;
            }
            const nextNodes: Record<string, BoardNode> = {};
            for (const [k, v] of Object.entries(nodes)) {
              if (!board.nodes[k]) nextNodes[k] = v;
            }
            nodes = nextNodes;
          }
        }

        let page = op.page;
        if (!op.parent && page && !board.pages.some((p) => p.id === page)) {
          if (concurrent && board.pages.length) {
            page = board.pages[0].id;
            opModified = true;
          }
        }

        const siblings = op.parent
          ? (board.nodes[op.parent]?.children ?? [])
          : (board.pages.find((p) => p.id === (page ?? board.pages[0]?.id))?.children ?? []);
        const idxRes = resolveAnchorIndex(siblings, op.index, concurrent ? op.afterId : undefined);
        if (idxRes.adjusted) opModified = true;

        const nextOp: Extract<Op, { op: "add" }> = {
          ...op,
          ids,
          nodes,
          ...(page !== undefined ? { page } : {}),
          ...(idxRes.index !== undefined ? { index: idxRes.index } : {}),
        };
        delete nextOp.afterId;

        board = applyOps(shallowForApply(board), [nextOp]).board;
        // Record initial clocks for newly created nodes so stale edits cannot overwrite fresh nodes.
        if (record && clocks && stamp) {
          const keys: string[] = [];
          for (const [nid, node] of Object.entries(nodes)) {
            deletedNodes?.delete(nid);
            keys.push(`node:${nid}:parent`, `node:${nid}:name`);
            if (node.text !== undefined) keys.push(`node:${nid}:text`);
            for (const sk of Object.keys(node.style ?? {})) keys.push(`node:${nid}:style.${sk}`);
          }
          markWritten(keys);
        }
        applied.push(nextOp);
        if (opModified) rebased = true;
        break;
      }

      case "delete": {
        const existing = op.ids.filter((id) => Boolean(board.nodes[id]));
        if (!existing.length && (concurrent || op.ids.every((id) => isDeleted(id)))) {
          dropped++;
          rebased = true;
          continue;
        }
        const doomed: string[] = [];
        for (const id of existing) doomed.push(...subtree(board, id));
        const nextOp: Extract<Op, { op: "delete" }> = existing.length === op.ids.length ? op : { ...op, ids: existing };
        board = applyOps(shallowForApply(board), [nextOp]).board;
        if (record && deletedNodes) {
          for (const id of doomed) deletedNodes.add(id);
        }
        applied.push(nextOp);
        if (existing.length !== op.ids.length) rebased = true;
        break;
      }

      case "move": {
        const n = board.nodes[op.id];
        if (!n) {
          if (concurrent || isDeleted(op.id)) {
            dropped++;
            rebased = true;
            continue;
          }
          applyOps(shallowForApply(board), [op]);
          continue;
        }
        if (op.parent && !board.nodes[op.parent]) {
          if (concurrent || isDeleted(op.parent)) {
            dropped++;
            rebased = true;
            continue;
          }
          applyOps(shallowForApply(board), [op]);
          continue;
        }
        if (op.parent && (op.parent === op.id || ancestors(board, op.parent).includes(op.id))) {
          if (concurrent) {
            dropped++;
            rebased = true;
            continue;
          }
          applyOps(shallowForApply(board), [op]);
          continue;
        }
        if (op.parent && !canHold(board.nodes[op.parent], n)) {
          if (concurrent) {
            dropped++;
            rebased = true;
            continue;
          }
          applyOps(shallowForApply(board), [op]);
          continue;
        }

        const parentKey = `node:${op.id}:parent`;
        if (!canWrite(parentKey)) {
          dropped++;
          rebased = true;
          continue;
        }

        let page = op.page;
        let opModified = false;
        if (!op.parent && page && !board.pages.some((p) => p.id === page)) {
          if (concurrent && board.pages.length) {
            page = board.pages[0].id;
            opModified = true;
          }
        }

        const targetPageId = op.parent ? undefined : page ?? board.pages.find((p) => p.children.includes(op.id))?.id ?? board.pages[0]?.id;
        const rawSiblings = op.parent
          ? (board.nodes[op.parent]?.children ?? [])
          : (board.pages.find((p) => p.id === targetPageId)?.children ?? []);
        const siblings = rawSiblings.filter((x) => x !== op.id);
        const idxRes = resolveAnchorIndex(siblings, op.index, concurrent ? op.afterId : undefined);
        if (idxRes.adjusted) opModified = true;

        const nextOp: Extract<Op, { op: "move" }> = {
          ...op,
          ...(page !== undefined ? { page } : {}),
          ...(idxRes.index !== undefined ? { index: idxRes.index } : {}),
        };
        delete nextOp.afterId;

        board = applyOps(shallowForApply(board), [nextOp]).board;
        markWritten([parentKey]);
        applied.push(nextOp);
        if (opModified) rebased = true;
        break;
      }

      case "addPage": {
        if (concurrent && board.pages.some((p) => p.id === op.page.id)) {
          dropped++;
          rebased = true;
          continue;
        }
        board = applyOps(shallowForApply(board), [op]).board;
        markWritten([`page:${op.page.id}:name`]);
        applied.push(op);
        break;
      }

      case "setPage": {
        if (!board.pages.some((p) => p.id === op.id)) {
          if (concurrent) {
            dropped++;
            rebased = true;
            continue;
          }
          applyOps(shallowForApply(board), [op]);
          continue;
        }
        const key = `page:${op.id}:name`;
        if (!canWrite(key)) {
          dropped++;
          rebased = true;
          continue;
        }
        board = applyOps(shallowForApply(board), [op]).board;
        markWritten([key]);
        applied.push(op);
        break;
      }

      case "deletePage": {
        if (concurrent && (board.pages.length <= 1 || !board.pages.some((p) => p.id === op.id))) {
          dropped++;
          rebased = true;
          continue;
        }
        const pg = board.pages.find((p) => p.id === op.id);
        const doomed: string[] = [];
        if (pg) for (const r of pg.children) if (board.nodes[r]) doomed.push(...subtree(board, r));
        board = applyOps(shallowForApply(board), [op]).board;
        if (record && deletedNodes) for (const id of doomed) deletedNodes.add(id);
        applied.push(op);
        break;
      }

      case "movePage": {
        if (concurrent && !board.pages.some((p) => p.id === op.id)) {
          dropped++;
          rebased = true;
          continue;
        }
        const key = `page:${op.id}:order`;
        if (!canWrite(key)) {
          dropped++;
          rebased = true;
          continue;
        }
        board = applyOps(shallowForApply(board), [op]).board;
        markWritten([key]);
        applied.push(op);
        break;
      }

      case "token": {
        const name = op.name.startsWith("--") ? op.name : `--${op.name}`;
        const key = `token:${name}`;
        if (!canWrite(key)) {
          dropped++;
          rebased = true;
          continue;
        }
        board = applyOps(shallowForApply(board), [op]).board;
        markWritten([key]);
        applied.push(op);
        break;
      }

      case "rename": {
        const key = "board:name";
        if (!canWrite(key)) {
          dropped++;
          rebased = true;
          continue;
        }
        board = applyOps(shallowForApply(board), [op]).board;
        markWritten([key]);
        applied.push(op);
        break;
      }

      case "libraryMeta": {
        const key = "board:libraryMeta";
        if (!canWrite(key)) {
          dropped++;
          rebased = true;
          continue;
        }
        board = applyOps(shallowForApply(board), [op]).board;
        markWritten([key]);
        applied.push(op);
        break;
      }

      case "libraryLink": {
        const key = `library:${op.id}`;
        if (!canWrite(key)) {
          dropped++;
          rebased = true;
          continue;
        }
        board = applyOps(shallowForApply(board), [op]).board;
        markWritten([key]);
        applied.push(op);
        break;
      }

      case "libraryNodes": {
        const kept: Record<string, BoardNode | null> = {};
        const writtenKeys: string[] = [];
        let keptCount = 0;
        let mod = false;
        for (const [nid, val] of Object.entries(op.nodes ?? {})) {
          const key = `libnode:${nid}`;
          if (canWrite(key)) {
            kept[nid] = val;
            writtenKeys.push(key);
            keptCount++;
          } else {
            mod = true;
          }
        }
        if (!keptCount) {
          dropped++;
          rebased = true;
          continue;
        }
        const nextOp: Extract<Op, { op: "libraryNodes" }> = { op: "libraryNodes", nodes: kept };
        board = applyOps(shallowForApply(board), [nextOp]).board;
        markWritten(writtenKeys);
        applied.push(nextOp);
        if (mod) rebased = true;
        break;
      }

      default: {
        try {
          board = applyOps(shallowForApply(board), [op]).board;
          applied.push(op);
        } catch (e) {
          if (concurrent) {
            dropped++;
            rebased = true;
          } else {
            throw e;
          }
        }
        break;
      }
    }
  }

  return { board, applied, dropped, rebased };
}
