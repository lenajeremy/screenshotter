// Boards in the Studio: the open board, what's selected, undo, and keeping in step with the board
// on disk, which agents change too (their changes show up within a second, as steps you can undo).
import { useEffect, useReducer, useRef } from "preact/hooks";
import { OpError, PLACEMENT, applyOps, expandOps, followersIndexOf, pxValue, rootOf } from "./board-core.js";
import { shapeInBox } from "./shapes.js";
import { S, api, fail, set, toast } from "./store.js";

/** The left panel's width as last dragged, if it was. */
function savedLeftWidth() {
  try {
    const w = Number(localStorage.getItem("board:left-w"));
    return w >= LEFT_MIN && w <= LEFT_MAX ? w : null;
  } catch {
    return null;
  }
}
function savedShowLabels() {
  try {
    return localStorage.getItem("board:show-labels") !== "0";
  } catch {
    return true;
  }
}
/** How narrow and how wide the left panel can be dragged. */
export const LEFT_MIN = 240;
export const LEFT_MAX = 560;

export const B = {
  id: null,
  board: null,
  /** The page on show. */
  page: null,
  /** Selected layers, in the order picked. */
  sel: [],
  hover: null,
  /** move, hand, frame, rect, text */
  tool: "move",
  /** The canvas camera: screen = world × z + (x, y). */
  view: { x: 80, y: 80, z: 0.5 },
  /** The text layer being typed in. */
  editing: null,
  /** Active Figma-style Vector Edit Mode session, or null. */
  vecEdit: null,
  /** Active Pencil freehand stroke being drawn on the canvas, or null. */
  pencilDraft: null,
  /** Whether the Version History panel is open on the right. */
  historyOpen: false,
  /** When true, opens the "Save checkpoint" inline form inside Version History. */
  historySaving: false,
  /** Read-only snapshot being previewed ({ entry, liveBoard, livePage }), or null. */
  versionPreview: null,
  renaming: null,
  past: [],
  future: [],
  /** Layers open in the layer list. */
  open: new Set(),
  /** Artboards an agent is working on right now. */
  working: [],
  leftOpen: true,
  rightOpen: true,
  /** Show top-level frame names on the canvas (persisted in localStorage; colliding labels still auto-hide). */
  showLabels: savedShowLabels(),
  /** The width the left panel was dragged to (kept on this Mac), or null for the usual 248. */
  leftW: savedLeftWidth(),
  /** An insertion line or a drop target while dragging. */
  drop: null,
  guides: [],
  /** What's being dragged on the canvas: move, resize, scale, marquee, draw, pan, spacing. */
  dragging: null,
  /** Active flex padding/gap handle being dragged on the canvas, or null. */
  spacing: null,
  /** Active corner-radius handle being dragged on the canvas, or null. */
  radius: null,
  /** Active Smart Selection gap/reorder drag state on the canvas, or null. */
  smart: null,
  /** Transient canvas highlight when hovering Margin / Padding / Border / Pin controls in the inspector. */
  inspectHover: null,
  /** How much the selection is being scaled right now (the Scale tool), or null. */
  scaling: null,
  /** The point of the selection that stays put when the Scale panel scales it: [0, 0] its top left. */
  scaleFrom: [0, 0],
  /** The board's comments and the agents who worked on it, kept apart from the design (and its undo). */
  comments: { rev: 0, threads: [], agents: {} },
  /** The comment thread open by its pin, or a new comment being written (its anchor). */
  thread: null,
  draft: null,
  showResolved: false,
  /** Changes when the comments or the board's agents do (from the server's poll answer). */
  talk: "",
  /** Live team sync state when this board belongs to a team, else null. */
  live: null,
  /** Live teammates currently in this team board room. */
  peers: [],
  /** Transiently true while arrow-key nudging so selection chrome fades out of the way. */
  nudging: false,
  /** Active on-canvas selection AI prompt ({ ids, anchor }) or null. */
  aiPrompt: null,
  /** Active in-app interactive Play Mode session ({ startId, openedAt }) or null. */
  play: null,
  /** Brief drop-settle confirmation highlight on a frame receiving reparented layers ({ id, at }). */
  dropFlash: null,
  /** Contextual cue when undo/redo modifies layers currently off-screen ({ kind, label, ids, pageId, pageName, at }). */
  undoCue: null,
  /** Monotonic counter bumped only when page/node hierarchy (or mask/hidden) changes. */
  treeVer: 0,
  /** Root artboard IDs touched by the most recent edit, or null when global/structural. */
  lastEditRoots: null,
};

// Each component that draws from the board, and the keys of B it doesn't draw from (null: it
// draws from all of them). A frame in which only those keys changed (the view while panning, the
// layer under the pointer) leaves it alone: the panels don't redraw 60 times a second for nothing.
const listeners = new Map();
let frame = 0;
/** What changed since the last frame: every key (a change made to B directly), or these keys. */
let changedAll = false;
const changed = new Set();
let previewTouchedTree = false;
/** Redraw at the next frame. `keys` names what changed; without it, anything may have. */
export function notify(keys) {
  if (!keys && previewTouchedTree && !B.dragging) {
    previewTouchedTree = false;
    B.treeVer++;
    B.lastEditRoots = null;
  }
  if (keys) for (const k of keys) changed.add(k);
  else changedAll = true;
  if (!frame) frame = requestAnimationFrame(redraw);
}
function redraw() {
  frame = 0;
  const all = changedAll;
  const keys = [...changed];
  changedAll = false;
  changed.clear();
  for (const [l, ignore] of listeners) if (all || !ignore || keys.some((k) => !ignore.has(k))) l();
}
/**
 * Redraw what's waiting in this frame instead of the next. For code that already runs at the start of a frame
 * and moves a layer itself, so the selection box is drawn together with the layer and not a frame behind it.
 */
export function redrawNow() {
  if (!frame) return;
  cancelAnimationFrame(frame);
  redraw();
}
export function toggleShowLabels() {
  const next = !B.showLabels;
  try {
    localStorage.setItem("board:show-labels", next ? "1" : "0");
  } catch {}
  bset({ showLabels: next });
}

export function bset(patch) {
  const p = typeof patch === "function" ? patch(B) : patch;
  if (p && "board" in p && p.board !== B.board) {
    B.treeVer++;
    B.lastEditRoots = null;
  }
  Object.assign(B, p);
  // bset({}) asks for a redraw of everything (something outside B changed).
  const keys = Object.keys(p ?? {});
  notify(keys.length ? keys : undefined);
}
/**
 * What (nearly) only the canvas draws from, changing many times a second as the pointer moves:
 * keys of B, and "words", the words picked in a text being typed in (for the inspector).
 */
export const CANVAS_ONLY = ["view", "hover", "guides", "drop", "dropFlash", "undoCue", "spacing", "radius", "smart", "inspectHover", "words", "presence", "peers", "following", "vecHover", "pencilDraft", "nudging", "aiPrompt", "preview"];

let dropFlashTimer = 0;
/** Flash a brief ~240ms settle confirmation on a container frame that just received dropped layers. */
export function flashDrop(id) {
  if (!id || !B.board?.nodes[id]) return;
  clearTimeout(dropFlashTimer);
  B.dropFlash = { id, at: Date.now() };
  notify(["dropFlash"]);
  dropFlashTimer = setTimeout(() => {
    dropFlashTimer = 0;
    if (B.dropFlash) {
      B.dropFlash = null;
      notify(["dropFlash"]);
    }
  }, 260);
}

let undoCueTimer = 0;
/** Show or clear a transient off-screen undo/redo cue pill with a Jump action. */
export function setUndoCue(cue) {
  clearTimeout(undoCueTimer);
  undoCueTimer = 0;
  B.undoCue = cue || null;
  notify(["undoCue"]);
  if (cue) {
    undoCueTimer = setTimeout(() => {
      undoCueTimer = 0;
      if (B.undoCue === cue) {
        B.undoCue = null;
        notify(["undoCue"]);
      }
    }, 3800);
  }
}

let historyStepHook = null;
/** Register a canvas-level observer invoked before/after undo/redo steps with affected node IDs. */
export function setHistoryStepHook(hook) {
  historyStepHook = hook;
}

let nudgeHideTimer = 0;
/** Briefly fade selection bounds & handles while arrow-key nudging (Figma-style pixel alignment). */
export function pulseNudge() {
  clearTimeout(nudgeHideTimer);
  if (!B.nudging) {
    B.nudging = true;
    notify(["nudging"]);
  }
  nudgeHideTimer = setTimeout(() => {
    nudgeHideTimer = 0;
    if (B.nudging) {
      B.nudging = false;
      notify(["nudging"]);
    }
  }, 450);
}

/** Immediately restore selection chrome after arrow-key nudging (e.g. on pointer move). */
export function clearNudge() {
  if (!B.nudging && !nudgeHideTimer) return;
  clearTimeout(nudgeHideTimer);
  nudgeHideTimer = 0;
  if (B.nudging) {
    B.nudging = false;
    notify(["nudging"]);
  }
}
/**
 * Redraw the calling component whenever the board changes, except for changes to only the keys it
 * says it `ignore`s.
 */
export function useBoard(ignore) {
  const [, force] = useReducer((n) => n + 1, 0);
  useEffect(() => {
    listeners.set(force, ignore ? new Set(ignore) : null);
    return () => listeners.delete(force);
  }, []);
  return B;
}

/** Redraw the calling component only when `pick(B)` gives something else (the zoom shown as a percentage, say). */
export function useBoardPick(pick) {
  const [, force] = useReducer((n) => n + 1, 0);
  const fn = useRef(pick);
  fn.current = pick;
  const last = useRef();
  last.current = pick(B);
  useEffect(() => onBoard(() => fn.current(B) !== last.current && force()), []);
  return last.current;
}

/** Call `fn` (at most once a frame) whenever the board changes, for code outside components. Returns how to stop. */
export function onBoard(fn, ignore) {
  listeners.set(fn, ignore ? new Set(ignore) : null);
  return () => listeners.delete(fn);
}

export const node = (id) => B.board?.nodes[id];
export const currentPage = () => B.board?.pages.find((p) => p.id === B.page) ?? B.board?.pages[0];

// ---------------------------------------------------------------------------------------------
// Shapes: a vector layer made from one of Screenshotter's shapes is drawn again whenever its
// settings or its size change, in the same step (so exports and agents see what the canvas shows).

let measure = () => null;
/** The canvas tells the board how big a layer is drawn (for a shape whose size isn't in px). */
export const useMeasure = (fn) => (measure = fn);

function withShapes(board, ops) {
  return ops.map((op) => {
    if (op.op === "add") {
      let changed = false;
      const nodes = { ...op.nodes };
      for (const [id, n] of Object.entries(nodes)) {
        if (!n.shape || n.svg) continue;
        nodes[id] = { ...n, svg: shapeInBox(n.shape, pxValue(n.style.width) ?? 120, pxValue(n.style.height) ?? 120) };
        changed = true;
      }
      return changed ? { ...op, nodes } : op;
    }
    if (op.op !== "set") return op;
    const n = board.nodes[op.id];
    const shape = op.shape === undefined ? n?.shape : op.shape;
    if (!shape || !n) return op;
    if (op.shape === undefined && !op.replaceStyle && !(op.style && ("width" in op.style || "height" in op.style))) return op;
    const style = op.replaceStyle ? { ...op.replaceStyle } : { ...n.style, ...Object.fromEntries(Object.entries(op.style ?? {}).filter(([, v]) => v != null)) };
    const box = measure(op.id);
    return { ...op, svg: shapeInBox(shape, pxValue(style.width) ?? box?.width ?? 120, pxValue(style.height) ?? box?.height ?? 120) };
  });
}

// ---------------------------------------------------------------------------------------------
// Changes: applied here at once, then sent to the board on disk in order.

const HISTORY = 100;
let lastKey = null;
let lastAt = 0;

/**
 * Working out what a change means for components goes over every layer, twice: too slow to do at each
 * step of a drag. A run of changes to the styles of layers that no copy follows doesn't need it, once
 * any copy those layers are in has noted that they're its own now. Which layers nothing follows is
 * found at the run's first step, and kept for as long as nobody else changes the board.
 */
let run = null;
const onlyStyle = (op) => op.op === "set" && op.style && Object.keys(op).every((k) => k === "op" || k === "id" || k === "style");
function unfollowed(board, ops, key) {
  if (!key || !ops.every(onlyStyle)) return null;
  if (run?.key === key && run.nodes === board.nodes && ops.every((op) => run.ids.has(op.id))) return run.ids;
  const ids = new Set(ops.map((op) => op.id));
  const fol = followersIndexOf(board.nodes);
  for (const id of ids) if (fol.has(id)) return null;
  return ids;
}

function opsAffectTree(ops) {
  if (!ops?.length) return false;
  for (let i = 0; i < ops.length; i++) {
    const op = ops[i];
    if (!op) continue;
    if (op.op === "set") {
      if ("mask" in op || "hidden" in op) return true;
      continue;
    }
    if (op.op === "rename" || op.op === "setPage" || op.op === "token" || op.op === "font" || op.op === "shader") continue;
    return true;
  }
  return false;
}

function rootsAffectedByOps(board, ops) {
  if (!board || !ops?.length || ops.length > 64) return null;
  const roots = new Set();
  for (let i = 0; i < ops.length; i++) {
    const op = ops[i];
    if (!op) continue;
    if (op.op === "set") {
      if (board.nodes[op.id]) roots.add(rootOf(board, op.id));
      continue;
    }
    if (op.op === "move") {
      if (board.nodes[op.id]) roots.add(rootOf(board, op.id));
      if (op.parent && board.nodes[op.parent]) roots.add(rootOf(board, op.parent));
      continue;
    }
    if (op.op === "add") {
      if (op.parent && board.nodes[op.parent]) roots.add(rootOf(board, op.parent));
      else if (Array.isArray(op.ids)) for (const id of op.ids) if (board.nodes[id]) roots.add(rootOf(board, id));
      continue;
    }
    return null;
  }
  return roots;
}
/** Whether a layer is in no copy, or its copy has already noted all this changes (where a copy itself sits isn't noted). */
const noted = (n, { style, svg }) => n && (!n.master || ((svg === undefined || n.overrides?.includes("svg")) && Object.keys(style).every((k) => n.overrides?.includes(`style.${k}`) || (n.instanceOf && PLACEMENT.includes(k)))));

/**
 * Change the board. `key` merges a run of changes to the same thing (a number being scrubbed, a
 * colour being dragged) into one step of undo.
 */
export function commit(ops, { key = null, label } = {}) {
  if (!B.board || !ops.length) return;
  if (B.versionPreview) {
    toast({ kind: "info", icon: "history", title: "Viewing an older version", text: "Restore this version or click Done to make changes.", timeout: 3200 });
    return false;
  }
  let res;
  try {
    // Shapes are drawn to their new size, and components' copies follow, in the same step.
    const board = B.board;
    const alone = unfollowed(board, ops, key);
    ops = withShapes(board, ops);
    const plain = alone && ops.every((op) => noted(board.nodes[op.id], op));
    if (!plain) ops = expandOps(board, ops);
    res = applyOps(board, ops);
    run = alone && { key, nodes: res.board.nodes, ids: alone };
  } catch (e) {
    if (e instanceof OpError) toast({ kind: "info", title: "That can't be done here", text: e.message, timeout: 7000 });
    else fail(e, "Couldn't change the board");
    return false;
  }
  const now = Date.now();
  const top = B.past[B.past.length - 1];
  if (key && key === lastKey && top && now - lastAt < 1500) {
    B.past[B.past.length - 1] = { ops: [...top.ops, ...ops], inverse: [...res.inverse, ...top.inverse], label: top.label };
  } else {
    B.past.push({ ops, inverse: res.inverse, label });
    if (B.past.length > HISTORY) B.past.shift();
  }
  lastKey = key;
  lastAt = now;
  B.future = [];
  if (opsAffectTree(ops) || previewTouchedTree) {
    previewTouchedTree = false;
    B.treeVer++;
  }
  B.lastEditRoots = rootsAffectedByOps(res.board, ops);
  B.board = res.board;
  if (B.undoCue) setUndoCue(null);
  const prevSel = B.sel;
  const prevHover = B.hover;
  const prevEdit = B.editing;
  const prevVec = B.vecEdit;
  const prevPage = B.page;
  keepSelection();
  const keys = ["board", "past", "future"];
  if (B.sel !== prevSel) keys.push("sel");
  if (B.hover !== prevHover) keys.push("hover");
  if (B.editing !== prevEdit) keys.push("editing");
  if (B.vecEdit !== prevVec) keys.push("vecEdit");
  if (B.page !== prevPage) keys.push("page");
  notify(keys);
  // A run of changes to one thing (a number scrubbed, a colour dragged) is saved a few times a
  // second, not at every step of the pointer.
  send(ops, { gather: Boolean(key) });
  scheduleIdleAutoVersion();
  return true;
}

// Automatically capture an idle version snapshot 3 minutes after a burst of edits.
let idleVerTimer = 0;
function scheduleIdleAutoVersion() {
  clearTimeout(idleVerTimer);
  const bid = B.id;
  if (!bid) return;
  idleVerTimer = setTimeout(() => {
    idleVerTimer = 0;
    if (B.id === bid && !B.versionPreview && !saving()) {
      api("/api/board/versions/auto", { id: bid, idle: true }).catch(() => undefined);
    }
  }, 3 * 60 * 1000);
}

/** Show a change without keeping it (a drag in progress): `commit` the final one from `base`. */
export function preview(base, ops) {
  try {
    const shaped = withShapes(base, ops);
    const expanded = expandOps(base, shaped);
    const nextBoard = applyOps(base, expanded).board;
    if (opsAffectTree(expanded)) {
      previewTouchedTree = true;
      B.treeVer++;
    }
    B.lastEditRoots = rootsAffectedByOps(nextBoard, expanded);
    B.board = nextBoard;
    notify(["preview", "guides", "drop"]);
  } catch {
    // A move that isn't possible yet (into itself): keep showing the last good one.
  }
}

export function undo() {
  if (B.versionPreview) return;
  step(B.past, B.future, "inverse", "ops");
}
export function redo() {
  if (B.versionPreview) return;
  step(B.future, B.past, "ops", "inverse");
}
function analyzeHistoryOps(opsToApply, opsOpposite, boardBefore) {
  const moveIds = new Set();
  const addIds = new Set();
  const setIds = new Set();
  const parents = new Set();
  for (const op of opsToApply ?? []) {
    if (!op || typeof op !== "object") continue;
    if (op.op === "move") {
      if (typeof op.id === "string") {
        moveIds.add(op.id);
        const prevP = boardBefore?.nodes[op.id]?.parent;
        if (prevP) parents.add(prevP);
      }
      if (typeof op.parent === "string") parents.add(op.parent);
    } else if (op.op === "add") {
      if (Array.isArray(op.ids)) for (const x of op.ids) if (typeof x === "string") addIds.add(x);
      if (typeof op.parent === "string") parents.add(op.parent);
    } else if (op.op === "set") {
      if (typeof op.id === "string") setIds.add(op.id);
    }
  }
  for (const op of opsOpposite ?? []) {
    if (!op || typeof op !== "object") continue;
    if ((op.op === "move" || op.op === "add") && typeof op.parent === "string") parents.add(op.parent);
  }
  const primary = moveIds.size || addIds.size ? new Set([...moveIds, ...addIds]) : setIds;
  // Exclude primary nodes themselves from related parent context list.
  for (const id of primary) parents.delete(id);
  return {
    primaryIds: [...primary],
    relatedParentIds: [...parents],
    hasMove: moveIds.size > 0,
  };
}

function step(from, to, use, other) {
  while (from.length) {
    const entry = from.pop();
    if (!entry || !B.board) return;
    // Figma-style undoable selection: recover a dropped or changed selection with ⌘Z without touching the board.
    if (entry.kind === "sel") {
      const target = (use === "inverse" ? entry.before : entry.after).filter((id) => B.board.nodes[id]);
      const sameSel = target.join() === B.sel.join();
      const targetPage = entry.page && B.board.pages.some((p) => p.id === entry.page) ? entry.page : B.page;
      if (sameSel && targetPage === B.page) continue;
      to.push(entry);
      if (targetPage !== B.page) B.page = targetPage;
      select(target, { record: false });
      return;
    }
    try {
      const opsToApply = entry[use];
      const opsOpposite = entry[other];
      const info = analyzeHistoryOps(opsToApply, opsOpposite, B.board);
      const beforeBoxes = historyStepHook?.before?.(info.primaryIds) ?? [];
      const res = applyOps(B.board, opsToApply);
      if (opsAffectTree(opsToApply)) B.treeVer++;
      B.lastEditRoots = rootsAffectedByOps(res.board, opsToApply);
      B.board = res.board;
      to.push(entry);
      lastKey = null;
      keepSelection();
      notify();
      send(opsToApply);
      const primaryIds = info.primaryIds.filter((id) => B.board.nodes[id]);
      const parentSet = new Set(info.relatedParentIds);
      if (info.hasMove) {
        for (const id of primaryIds) {
          const p = B.board.nodes[id]?.parent;
          if (p) parentSet.add(p);
        }
      }
      const relatedParentIds = [...parentSet].filter((id) => B.board.nodes[id] && !primaryIds.includes(id));
      const sameParentIds = !info.hasMove && entry.label === "Move"
        ? [...new Set(primaryIds.map((id) => B.board.nodes[id]?.parent).filter((p) => p && B.board.nodes[p] && !primaryIds.includes(p)))]
        : [];
      historyStepHook?.after?.({
        kind: use === "inverse" ? "undo" : "redo",
        label: entry.label || "edit",
        primaryIds,
        relatedParentIds,
        sameParentIds,
        beforeBoxes,
        hasMove: info.hasMove || entry.label === "Move",
      });
    } catch (e) {
      // The layers it was about have gone (an agent deleted them): that step can't be undone.
      if (e instanceof OpError) {
        toast({ kind: "err", title: "Couldn't undo that", text: "What it changed isn't on the board any more." });
        notify();
      } else throw e;
    }
    void other;
    return;
  }
}

function keepSelection() {
  const b = B.board;
  const sel = B.sel.filter((id) => b.nodes[id]);
  if (sel.length !== B.sel.length) B.sel = sel;
  if (B.hover && !b.nodes[B.hover]) B.hover = null;
  if (B.editing && !b.nodes[B.editing]) B.editing = null;
  if (B.vecEdit && (!b.nodes[B.vecEdit.id] || !b.nodes[B.vecEdit.svgId])) B.vecEdit = null;
  if (!b.pages.some((p) => p.id === B.page)) B.page = b.pages[0]?.id ?? null;
}

// ---------------------------------------------------------------------------------------------
// The board on disk

/**
 * Changes waiting to be saved, each with the board it was made on: opening another board while
 * one is still saving mustn't send the rest to the new one.
 */
let queue = [];
let sending = false;
let mineUntil = 0;
const TAB_ID = Math.random().toString(36).slice(2, 10);
/** A save held back for a moment while a run of changes goes on. */
let gathering = 0;
const GATHER_MS = 120;

function send(ops, { gather = false } = {}) {
  if (!B.id || !ops.length) return;
  const last = queue[queue.length - 1];
  // Never added to the one on its way: it may be sent again as it was.
  if (last && last.id === B.id && !last.out) last.ops.push(...ops);
  else queue.push({ id: B.id, ops: [...ops], tries: 0 });
  // Scrubbing or dragging a colour changes the board at every event: the steps go out together,
  // GATHER_MS after the first, rather than a save (a read and a write of the whole board by the
  // engine) for each. Anything else goes at once, and takes what was gathered with it.
  if (gather) {
    gathering ||= setTimeout(() => {
      gathering = 0;
      flush();
    }, GATHER_MS);
    return;
  }
  clearTimeout(gathering);
  gathering = 0;
  flush();
}

/** What's still to be saved on the open board (only unsent entries when re-layering over fresh disk state). */
const pendingHere = () => queue.filter((q) => q.id === B.id && !q.out).flatMap((q) => q.ops);

/** Saves that didn't reach the engine (it's restarting, say) are tried again for about half a minute. */
const RETRIES = [500, 1000, 2000, 4000, 8000, 15000];

/** Post steps to the engine. An error says whether to try again: the engine couldn't be reached, rather than refused them. */
async function postOps(body) {
  let res;
  try {
    res = await fetch("/api/board/ops", { method: "POST", headers: { "x-screenshotter": "studio", "Content-Type": "application/json" }, body: JSON.stringify({ ...body, client: TAB_ID }) });
  } catch {
    throw Object.assign(new Error("Lost connection to the Screenshotter engine."), { retry: true });
  }
  const data = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
  if (!res.ok || data?.error) throw Object.assign(new Error(data?.error || `HTTP ${res.status}`), { retry: res.status >= 502 });
  return data;
}

async function flush() {
  if (sending || !queue.length) return;
  sending = true;
  const item = queue[0];
  item.out = true;
  const { id, ops } = item;
  try {
    const r = await postOps({ id, ops, base: id === B.id ? B.board?.rev : undefined });
    queue.shift();
    if (id === B.id) {
      if (r.stale) await reload({ quiet: true, fromFlush: true });
      else if (B.board) B.board = { ...B.board, rev: r.rev, updatedAt: r.updatedAt };
      mineUntil = Date.now() + 400;
    }
  } catch (e) {
    if (e.retry && item.tries < RETRIES.length) {
      // Kept first in line (what comes after depends on it) and sent again in a moment.
      setTimeout(() => ((sending = false), flush()), RETRIES[item.tries++]);
      return;
    }
    // Refused, or the engine stayed away: this and every later change to that board are lost.
    const lost = queue.filter((q) => q.id === id);
    queue = queue.filter((q) => q.id !== id);
    fail(e, lost.length > 1 || ops.length > 1 ? "Couldn't save your last changes to the board" : "Couldn't save that change to the board");
    // Start again from what's on disk rather than drift from it.
    if (id === B.id) {
      forget(lost.flatMap((q) => q.ops));
      await reload({ quiet: true, fromFlush: true }).catch(() => undefined);
    }
  }
  sending = false;
  // What was gathered meanwhile waits for its moment; anything else goes now.
  if (queue.length && !gathering) flush();
}

/**
 * Changes that never reached the board leave undo: undoing one would undo something that isn't
 * there. Redo goes too, since it was made on top of them.
 */
function forget(ops) {
  const gone = new Set(ops);
  B.past = B.past.filter((e) => e.kind === "sel" || (!e.ops.some((o) => gone.has(o)) && !e.inverse.some((o) => gone.has(o))));
  B.future = [];
  lastKey = null;
}

export const saving = () => sending || queue.length > 0;

/** Resolves once every change made so far is saved (or given up on), or after `ms`: the app waits for it before quitting. */
export function saved(ms = 8000) {
  const until = Date.now() + ms;
  return new Promise((done) => {
    const check = () => (!saving() || Date.now() > until ? done() : setTimeout(check, 50));
    check();
  });
}

// The window closing with changes still waiting: they go out as it closes, as far as the browser lets a page send then.
addEventListener("pagehide", () => {
  for (const q of queue) {
    if (q.out) continue;
    fetch("/api/board/ops", { method: "POST", keepalive: true, headers: { "x-screenshotter": "studio", "Content-Type": "application/json" }, body: JSON.stringify({ id: q.id, ops: q.ops }) }).catch(() => undefined);
  }
  queue = queue.filter((q) => q.out);
});

/** Refresh the currently open board from disk without tearing down its live socket or undo stack. */
export async function reloadBoard() {
  await reload({ quiet: true });
}

/** Load the board from disk. An agent's change becomes a step you can undo. */
async function reload({ quiet = false, agent = false, fromFlush = false } = {}) {
  if (!B.id || B.versionPreview) return;
  const targetId = B.id;
  // Wait for any in-flight save to land before fetching disk state so we don't re-apply already-committed ops.
  if (!fromFlush && sending) {
    const end = Date.now() + 3000;
    while (sending && B.id === targetId && Date.now() < end) await new Promise((r) => setTimeout(r, 25));
  }
  if (B.id !== targetId || B.versionPreview) return;
  const fresh = await api(`/api/board?id=${encodeURIComponent(targetId)}`);
  if (fresh.id !== B.id || B.versionPreview) return;
  delete fresh._team;
  // Changes not sent yet go on top of it.
  let board = fresh;
  const pending = pendingHere();
  if (pending.length) {
    try {
      board = applyOps(fresh, pending).board;
    } catch {
      // Someone else changed the same layers meanwhile: what's still waiting can't go on top of it.
      const lost = queue.filter((q) => q.id === B.id && !q.out);
      queue = queue.filter((q) => q.id !== B.id || q.out);
      forget(lost.flatMap((q) => q.ops));
      toast({ kind: "info", title: "Some changes weren't saved", text: "An agent changed the same layers at the same moment, so the board shows their version.", timeout: 8000 });
    }
  }
  if (agent && B.board) {
    const before = B.board;
    B.past.push({
      ops: [{ op: "replace", pages: board.pages, nodes: board.nodes, tokens: board.tokens, name: board.name, shaders: board.shaders ?? [], fonts: board.fonts ?? [] }],
      inverse: [{ op: "replace", pages: before.pages, nodes: before.nodes, tokens: before.tokens, name: before.name, shaders: before.shaders ?? [], fonts: before.fonts ?? [] }],
      label: "An agent's change",
    });
    if (B.past.length > HISTORY) B.past.shift();
    B.future = [];
    lastKey = null;
  }
  B.treeVer++;
  B.lastEditRoots = null;
  B.board = board;
  keepSelection();
  notify();
  if (!quiet && agent) set({});
}

/** Told (before, after, { initial }) whenever the comments are loaded again. */
export const commentListeners = new Set();

let commentReq = 0;
let commentsLoadedFor = null;
/** The board's comments and agents, which change apart from the design: the person's, or an agent's answer. */
export async function loadComments() {
  const id = B.id;
  if (!id) return;
  const seq = ++commentReq;
  try {
    const c = await api(`/api/board/comments?id=${encodeURIComponent(id)}`);
    if (id !== B.id || seq !== commentReq) return;
    const before = B.comments;
    const initial = commentsLoadedFor !== id;
    commentsLoadedFor = id;
    const thread = B.thread && !c.threads.some((t) => t.id === B.thread) ? null : B.thread;
    bset({ comments: { rev: c.rev, threads: c.threads ?? [], agents: c.agents ?? {} }, thread });
    for (const l of commentListeners) l(before, B.comments, { initial });
  } catch {
    // The board went, or the engine is restarting: the next poll tries again.
  }
}

let poll = 0;
let lastHiddenPoll = 0;
let lastWsFallbackPoll = 0;
function startPolling() {
  clearInterval(poll);
  poll = setInterval(async () => {
    if (!B.id || saving() || B.versionPreview || Date.now() < mineUntil) return;
    const now = Date.now();
    // When /studio-live WS is active, relax /api/board/rev to a 3s calm safety net (comments & non-bridge scripts).
    if (liveWsOpen && document.visibilityState === "visible") {
      if (now - lastWsFallbackPoll < 3000) return;
      lastWsFallbackPoll = now;
    }
    // When the window is in the background, still poll calmly every ~2.5s so comment replies
    // and agent updates trigger native desktop notifications.
    if (document.visibilityState !== "visible") {
      if (now - lastHiddenPoll < 2500) return;
      lastHiddenPoll = now;
    }
    const polledId = B.id;
    try {
      const r = await api(`/api/board/rev?id=${encodeURIComponent(polledId)}`);
      if (B.id !== polledId || B.versionPreview) return;
      const working = r.working ?? [];
      if (working.join() !== B.working.join()) bset({ working });
      // The agents' latest moves, for their cursors: redrawn only when one moves.
      const presence = r.presence ?? [];
      const moved = presence.map((p) => `${p.key}@${p.at}:${p.state ?? ''}`).join();
      if (moved !== B.presenceAt) {
        B.presenceAt = moved;
        bset({ presence });
      }
      if (r.talk !== undefined && r.talk !== B.talk) {
        B.talk = r.talk;
        loadComments();
      }
      if (B.board && r.rev !== B.board.rev && !saving()) await reload({ agent: r.by === "agent" });
    } catch {
      // The board was deleted, or the engine is restarting: try again next time.
    }
  }, 700);
}

// ---------------------------------------------------------------------------------------------
// Local bidirectional WebSocket (/studio-live): carries zero-HTTP 60fps presence, cloud live
// sync events, AND instant local MCP agent op deltas (for both synced and local-only boards).

let liveWs = null;
let liveWsOpen = false;
let liveWsBoardId = null;
let liveReconnectTimer = 0;
let liveReconnectAttempt = 0;
let presenceDraft = {};
let presenceTimer = 0;

function stopLiveStream() {
  liveWsBoardId = null;
  liveWsOpen = false;
  clearTimeout(liveReconnectTimer);
  liveReconnectTimer = 0;
  liveReconnectAttempt = 0;
  if (liveWs) {
    try {
      liveWs.close();
    } catch {}
    liveWs = null;
  }
  clearTimeout(presenceTimer);
  presenceTimer = 0;
  presenceDraft = {};
}

/** Send our live cursor, selection or page to teammates on the open synced board (zero-HTTP over WS). */
export function sendLivePresence(patch, { immediate = false } = {}) {
  if (!B.id || !B.live) return;
  presenceDraft = { ...presenceDraft, ...patch };
  const fire = () => {
    presenceTimer = 0;
    if (!B.id || !B.live) return;
    const p = { ...presenceDraft, page: B.page, selection: B.sel };
    if (liveWs && liveWs.readyState === WebSocket.OPEN && liveWsBoardId === B.id) {
      try {
        liveWs.send(JSON.stringify({ t: "presence", p }));
        return;
      } catch {}
    }
    fetch("/api/cloud/live/presence", {
      method: "POST",
      headers: { "x-screenshotter": "studio", "Content-Type": "application/json" },
      body: JSON.stringify({ id: B.id, p }),
    }).catch(() => undefined);
  };
  if (immediate) {
    clearTimeout(presenceTimer);
    fire();
  } else if (!presenceTimer) {
    // 33ms (~30fps) smooth cursor push over local WS without creating any HTTP requests.
    presenceTimer = setTimeout(fire, liveWsOpen ? 33 : 55);
  }
}

function handleLiveMessage(boardId, m) {
  if (B.id !== boardId || !m) return;
  if (m.t === "local_ready") return;
  if (m.t === "studio_ops") {
    if (m.client === TAB_ID || !B.board || B.versionPreview || !Array.isArray(m.ops)) return;
    if (typeof m.rev === "number" && m.rev <= B.board.rev) return;
    try {
      const res = applyOps(B.board, m.ops);
      if (opsAffectTree(m.ops)) B.treeVer++;
      B.lastEditRoots = rootsAffectedByOps(res.board, m.ops);
      B.board = { ...res.board, rev: Math.max(B.board.rev + 1, m.rev ?? B.board.rev + 1), updatedAt: m.updatedAt || new Date().toISOString() };
      keepSelection();
      notify();
    } catch {
      void reload({ quiet: true });
    }
    return;
  }
  if (m.t === "mcp_ops") {
    if (Array.isArray(m.working) && m.working.join() !== B.working.join()) bset({ working: m.working });
    if (Array.isArray(m.presence)) {
      const moved = m.presence.map((p) => `${p.key}@${p.at}:${p.state ?? ""}`).join();
      if (moved !== B.presenceAt) {
        B.presenceAt = moved;
        bset({ presence: m.presence });
      }
    }
    if (m.onlyWorking || !B.board || B.versionPreview || !Array.isArray(m.ops)) return;
    if (typeof m.rev === "number" && m.rev <= B.board.rev) return;
    const designOps = m.ops.filter((o) => o && o.op !== "working" && o.op !== "agent");
    if (!designOps.length) return;
    try {
      const res = applyOps(B.board, designOps);
      B.past.push({
        ops: designOps,
        inverse: res.inverse,
        label: m.agent ? `${m.agent}'s change` : "An agent's change",
      });
      if (B.past.length > HISTORY) B.past.shift();
      B.future = [];
      lastKey = null;
      if (opsAffectTree(designOps)) B.treeVer++;
      B.lastEditRoots = rootsAffectedByOps(res.board, designOps);
      B.board = { ...res.board, rev: Math.max(B.board.rev + 1, m.rev ?? B.board.rev + 1), updatedAt: new Date().toISOString() };
      keepSelection();
      notify();
      set({});
    } catch {
      reload({ agent: true });
    }
    return;
  }
  if (m.t === "state" || m.t === "welcome") {
    B.live = {
      teamId: m.teamId ?? B.live?.teamId ?? "",
      teamName: m.teamName || B.live?.teamName || "",
      scope: m.scope || B.live?.scope || (m.teamId ? "team" : "personal"),
      access: m.access ?? B.live?.access,
      share: m.share ?? B.live?.share,
      status: m.status || "connected",
      pendingCount: typeof m.pendingCount === "number" ? m.pendingCount : B.live?.pendingCount ?? 0,
      you: m.you ?? B.live?.you ?? null,
    };
    B.peers = Array.isArray(m.peers) ? m.peers : [];
    if (m.board && !B.versionPreview) {
      B.treeVer++;
      B.lastEditRoots = null;
      B.board = m.board;
      keepSelection();
      notify();
    } else {
      notify(["live", "peers"]);
    }
    if (m.status === "connected" || m.t === "welcome") sendLivePresence({ page: B.page, selection: B.sel }, { immediate: true });
  } else if (m.t === "comments") {
    loadComments();
  } else if (m.t === "status") {
    if (B.live) {
      B.live = {
        ...B.live,
        status: m.status ?? B.live.status,
        ...(typeof m.pendingCount === "number" ? { pendingCount: m.pendingCount } : {}),
      };
    }
    notify(["live"]);
  } else if (m.t === "ops") {
    if (!B.board || B.versionPreview || !Array.isArray(m.ops)) return;
    try {
      const res = applyOps(B.board, m.ops);
      if (opsAffectTree(m.ops)) B.treeVer++;
      B.lastEditRoots = rootsAffectedByOps(res.board, m.ops);
      B.board = { ...res.board, rev: Math.max(B.board.rev + 1, m.rev ?? B.board.rev + 1), updatedAt: m.updatedAt || new Date().toISOString() };
      keepSelection();
      notify();
    } catch {
      reload({ quiet: true });
    }
  } else if (m.t === "ack") {
    if (B.live && typeof m.pendingCount === "number") {
      B.live = { ...B.live, pendingCount: m.pendingCount };
      notify(["live"]);
    }
    if (B.board && !B.versionPreview && typeof m.rev === "number" && m.rev > B.board.rev) {
      // An ack for an external agent batch when our canvas is still behind means we missed its live ops:
      // reload from disk rather than silently advancing B.board.rev past unapplied changes.
      if (m.agent) void reload({ agent: true });
      else B.board = { ...B.board, rev: m.rev };
    }
  } else if (m.t === "reject" || m.t === "sync") {
    if (B.live && typeof m.pendingCount === "number") B.live = { ...B.live, pendingCount: m.pendingCount };
    if (m.board && !B.versionPreview) {
      B.treeVer++;
      B.lastEditRoots = null;
      B.board = m.board;
      B.future = [];
      keepSelection();
      notify();
    }
    if (m.t === "reject") toast({ kind: "info", title: "Board updated", text: m.reason || "A change conflicted with a teammate's edit.", timeout: 6000 });
  } else if (m.t === "joined" && m.peer) {
    B.peers = [...B.peers.filter((p) => p.id !== m.peer.id), m.peer];
    notify(["peers"]);
  } else if (m.t === "left" && m.peer) {
    B.peers = B.peers.filter((p) => p.id !== m.peer);
    if (B.following === `peer:${m.peer}`) B.following = null;
    notify(["peers", "following"]);
  } else if (m.t === "presence" && m.peer && m.p) {
    B.peers = B.peers.map((p) => (p.id === m.peer ? { ...p, presence: m.p } : p));
    notify(["peers"]);
  }
}

function openStudioSocket(boardId) {
  if (B.id !== boardId || liveWsBoardId !== boardId) return;
  const proto = location.protocol === "https:" ? "wss:" : "ws:";
  const sock = new WebSocket(`${proto}//${location.host}/studio-live?board=${encodeURIComponent(boardId)}`);
  liveWs = sock;
  sock.onopen = () => {
    if (liveWs !== sock || B.id !== boardId) return;
    liveWsOpen = true;
    liveReconnectAttempt = 0;
  };
  sock.onmessage = (ev) => {
    if (liveWs !== sock || B.id !== boardId) return;
    let m;
    try {
      m = JSON.parse(ev.data);
    } catch {
      return;
    }
    handleLiveMessage(boardId, m);
  };
  sock.onclose = () => {
    if (liveWs !== sock) return;
    liveWs = null;
    liveWsOpen = false;
    if (B.id === boardId && liveWsBoardId === boardId) {
      if (B.live) {
        B.live = { ...B.live, status: "reconnecting" };
        notify(["live"]);
      }
      const delay = Math.min(5000, 500 * 2 ** Math.min(liveReconnectAttempt++, 3));
      liveReconnectTimer = setTimeout(() => {
        liveReconnectTimer = 0;
        openStudioSocket(boardId);
      }, delay);
    }
  };
  sock.onerror = () => {};
}

function connectLive(boardId, teamInfo) {
  stopLiveStream();
  liveWsBoardId = boardId;
  if (teamInfo) {
    B.live = {
      teamId: teamInfo?.teamId ?? "",
      teamName: teamInfo?.teamName ?? "",
      scope: teamInfo?.scope ?? (teamInfo?.teamId ? "team" : "personal"),
      status: teamInfo?.status || "connecting",
      pendingCount: teamInfo?.pendingCount ?? 0,
      you: teamInfo?.you ?? null,
    };
  } else {
    B.live = null;
  }
  B.peers = [];
  openStudioSocket(boardId);
}

/** The boards open as tabs along the top, in the order they were opened; remembered between launches. */
function saveTabs(tabs) {
  set({ tabs });
  try {
    localStorage.setItem("board:tabs", JSON.stringify(tabs));
  } catch {}
}
export function noteTab(id, name) {
  const tabs = S.tabs ?? [];
  const i = tabs.findIndex((t) => t.id === id);
  if (i >= 0 && tabs[i].name === name) return;
  saveTabs(i < 0 ? [...tabs, { id, name }] : tabs.map((t, j) => (j === i ? { id, name } : t)));
}
export function dropTab(id) {
  saveTabs((S.tabs ?? []).filter((t) => t.id !== id));
}
export function restoreTabs() {
  try {
    const tabs = JSON.parse(localStorage.getItem("board:tabs") ?? "[]");
    if (Array.isArray(tabs)) set({ tabs: tabs.filter((t) => t && typeof t.id === "string").map((t) => ({ id: t.id, name: String(t.name ?? "Board") })) });
  } catch {}
}

function hydrateBoard(board, teamInfo) {
  const id = board.id;
  noteTab(id, board.name);
  const remembered = rememberedView(id);
  const clean = { ...board };
  const team = teamInfo || clean._team || null;
  delete clean._team;
  Object.assign(B, {
    id,
    board: clean,
    page: remembered?.page && clean.pages.some((p) => p.id === remembered.page) ? remembered.page : clean.pages[0]?.id,
    sel: [],
    hover: null,
    editing: null,
    vecEdit: null,
    pencilDraft: null,
    renaming: null,
    past: [],
    future: [],
    tool: "move",
    working: [],
    drop: null,
    guides: [],
    open: new Set(),
    comments: { rev: 0, threads: [], agents: clean.agents ?? {} },
    thread: null,
    draft: null,
    talk: "",
    presence: [],
    presenceAt: "",
    peers: [],
    live: null,
    following: null,
    historyOpen: false,
    historySaving: false,
    versionPreview: null,
    nudging: false,
    aiPrompt: null,
    play: null,
    treeVer: B.treeVer + 1,
    lastEditRoots: null,
  });
  if (remembered?.view) B.view = remembered.view;
  else B.view = { ...B.view, fitPending: true };
  set({ boardId: id });
  try {
    localStorage.setItem("board:last", id);
  } catch {}
  commentsLoadedFor = null;
  startPolling();
  loadComments();
  // Always open /studio-live so both synced boards (cloud WS + 60fps presence) and local boards (instant MCP push) stream live.
  connectLive(id, team);
  notify();
}

// ---------------------------------------------------------------------------------------------
// Opening and closing

let switching = 0;

export async function openBoard(id) {
  const mine = ++switching;
  try {
    const board = await api(`/api/board?id=${encodeURIComponent(id)}`);
    if (mine !== switching) return;
    // From another board (a new tab): close that one first, without showing Home in between.
    if (B.id && B.id !== board.id) closeBoard({ keepScreen: true });
    hydrateBoard(board, board._team);
    if (!board._team) void bringOnline(board.id);
  } catch (e) {
    if (mine !== switching) return;
    // A board that's gone (deleted, or its team left) leaves the tabs too.
    dropTab(id);
    fail(e, "Couldn't open the board");
  }
}

export function openTeamBoardResult(res) {
  if (!res?.board) return;
  ++switching;
  if (B.id && B.id !== res.board.id) closeBoard({ keepScreen: true });
  hydrateBoard(res.board, res.live);
}

export async function openTeamBoard(id, teamName) {
  const mine = ++switching;
  try {
    const res = await api("/api/cloud/boards/open", { id, teamName });
    if (mine !== switching) return;
    if (B.id && B.id !== res.board.id) closeBoard({ keepScreen: true });
    hydrateBoard(res.board, res.live);
  } catch (e) {
    if (mine !== switching) return;
    fail(e, "Couldn't open the team board");
  }
}

/**
 * Swap the open board for another. The next board is loaded first, then the two change places in one
 * step, so nothing (Home) shows in between. Only the latest of several quick switches wins.
 */
export async function switchBoard(id) {
  if (!B.id) return openBoard(id);
  const mine = ++switching;
  let board;
  try {
    board = await api(`/api/board?id=${encodeURIComponent(id)}`);
  } catch (e) {
    if (mine !== switching) return;
    dropTab(id);
    fail(e, "Couldn't open the board");
    return;
  }
  if (mine !== switching) return;
  closeBoard({ keepScreen: true });
  hydrateBoard(board, board._team);
  if (!board._team) void bringOnline(board.id);
}

/**
 * A board that's only on this Mac (an agent made it) goes online when you open it, under the same id,
 * so the agent carries on and its changes sync. The board stays as it is on screen: it just turns
 * live, keeping your selection, history and view. Signed out or offline, it stays on this Mac.
 */
async function bringOnline(id) {
  try {
    const res = await api("/api/cloud/boards/online", { id });
    if (!res?.online || B.id !== id || B.versionPreview) return;
    const teamInfo = res.live ?? { scope: "personal" };
    if (liveWs && liveWs.readyState === WebSocket.OPEN && liveWsBoardId === id) {
      B.live = {
        teamId: teamInfo?.teamId ?? "",
        teamName: teamInfo?.teamName ?? "",
        scope: teamInfo?.scope ?? (teamInfo?.teamId ? "team" : "personal"),
        status: teamInfo?.status || "connecting",
        pendingCount: teamInfo?.pendingCount ?? 0,
        you: teamInfo?.you ?? null,
      };
      try {
        liveWs.send(JSON.stringify({ t: "sync_attach" }));
      } catch {
        connectLive(id, teamInfo);
      }
    } else {
      connectLive(id, teamInfo);
    }
    await reload({ quiet: true });
    notify();
  } catch {
    // It tries again the next time it's opened.
  }
}

export function closeBoard({ toLibrary = true, keepScreen = false } = {}) {
  if (!keepScreen) ++switching;
  const closingId = B.id;
  const wasLive = Boolean(B.live);
  clearTimeout(idleVerTimer);
  idleVerTimer = 0;
  if (closingId && !B.versionPreview) api("/api/board/versions/auto", { id: closingId, idle: true }).catch(() => undefined);
  rememberView();
  clearInterval(poll);
  stopLiveStream();
  if (closingId && wasLive) api("/api/cloud/boards/close", { id: closingId }).catch(() => undefined);
  Object.assign(B, { id: null, board: null, sel: [], editing: null, vecEdit: null, pencilDraft: null, historyOpen: false, historySaving: false, versionPreview: null, nudging: false, aiPrompt: null, play: null, past: [], future: [], thread: null, draft: null, comments: { rev: 0, threads: [], agents: {} }, live: null, peers: [] });
  // keepScreen: another board takes its place straight away (switchBoard), so Home never shows.
  if (keepScreen) return;
  try {
    localStorage.removeItem("board:last");
  } catch {}
  set({ boardId: null });
}

export async function newBoard(name) {
  try {
    const b = await api("/api/board/new", { name });
    await openBoard(b.id);
    // A new board starts with the agent's chat open: that's the quickest way to something on it.
    if (B.id === b.id) bset({ rightTab: "agent" });
    return b;
  } catch (e) {
    fail(e, "Couldn't make a board");
  }
}

function rememberedView(id) {
  try {
    return JSON.parse(localStorage.getItem(`board:view:${id}`) ?? "null");
  } catch {
    return null;
  }
}
export function rememberView() {
  if (!B.id) return;
  try {
    const { x, y, z } = B.view;
    localStorage.setItem(`board:view:${B.id}`, JSON.stringify({ view: { x, y, z }, page: B.page }));
  } catch {}
}
addEventListener("pagehide", rememberView);

// ---------------------------------------------------------------------------------------------
// Selection helpers

const MAX_SEL_UNDO = 40;
let lastSelUndoAt = 0;

/** Push a single selection checkpoint onto undo history (used by marquee & select). */
export function recordSelectionUndo(before, after, page = B.page) {
  if (!B.board || !before.length || before.join() === after.join()) return;
  const now = Date.now();
  const top = B.past[B.past.length - 1];
  if (top?.kind === "sel" && before.length === 1 && after.length === 1 && top.before.length === 1 && now - lastSelUndoAt < 350) {
    top.after = after.slice();
  } else {
    B.past.push({ kind: "sel", before: before.slice(), after: after.slice(), page });
    let selCount = 0;
    for (const e of B.past) if (e.kind === "sel") selCount++;
    while (selCount > MAX_SEL_UNDO) {
      const idx = B.past.findIndex((e) => e.kind === "sel");
      if (idx < 0) break;
      B.past.splice(idx, 1);
      selCount--;
    }
    if (B.past.length > HISTORY + MAX_SEL_UNDO) B.past.shift();
  }
  lastSelUndoAt = now;
}

export function select(ids, { add = false, toggle = false, record = true } = {}) {
  const prev = B.sel.slice();
  let sel = Array.isArray(ids) ? ids : ids ? [ids] : [];
  if (toggle) {
    const now = new Set(B.sel);
    for (const id of sel) now.has(id) ? now.delete(id) : now.add(id);
    sel = [...now];
  } else if (add) sel = [...new Set([...B.sel, ...sel])];

  // Record meaningful selection changes in undo history so a misclick never destroys a careful selection.
  if (record) recordSelectionUndo(prev, sel, B.page);

  // Show where a selected layer is in the list (only clone `B.open` when a new ancestor actually opens).
  let open = B.open;
  let openChanged = false;
  for (let i = 0; i < sel.length; i++) {
    let n = node(sel[i]);
    while (n?.parent) {
      if (!open.has(n.parent)) {
        if (!openChanged) {
          open = new Set(B.open);
          openChanged = true;
        }
        open.add(n.parent);
      }
      n = node(n.parent);
    }
  }
  const keepVec = B.vecEdit && (sel.includes(B.vecEdit.id) || sel.includes(B.vecEdit.svgId));
  const keepAi = B.aiPrompt && sel.length > 0 && B.aiPrompt.ids.join() === sel.join();
  const nextEditing = B.editing && sel.includes(B.editing) ? B.editing : null;
  const nextVec = keepVec ? B.vecEdit : null;
  const nextAi = keepAi ? B.aiPrompt : null;
  const sameSel = prev.length === sel.length && prev.every((x, i) => x === sel[i]);
  const patch = {};
  if (!sameSel) patch.sel = sel;
  if (nextEditing !== B.editing) patch.editing = nextEditing;
  if (nextVec !== B.vecEdit) patch.vecEdit = nextVec;
  if (nextAi !== B.aiPrompt) patch.aiPrompt = nextAi;
  if (openChanged) patch.open = open;
  if (Object.keys(patch).length) bset(patch);
  if (B.live && !sameSel) sendLivePresence({ selection: sel, page: B.page }, { immediate: true });
}

/** The artboards the selection is on (or all of the page's when nothing is selected). */
export function selectedArtboards() {
  const page = currentPage();
  if (!page) return [];
  if (!B.sel.length) return page.children.slice();
  return [...new Set(B.sel.map((id) => rootOf(B.board, id)))];
}

export { S };
