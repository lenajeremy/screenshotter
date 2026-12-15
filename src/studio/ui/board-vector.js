// Figma-style Vector Editing, Pen (P), Pencil (⇧P), Bend (⇧B), Paint Bucket (B),
// Convert-to-Path, and PathKit Boolean Operations for Glassine's board editor.
import { ancestors, newId, pxValue, round, splitSvgOps, subtree } from "./board-core.js";
import { B, CANVAS_ONLY, bset, commit, currentPage, node, notify, onBoard, preview, select, useBoard } from "./board-state.js";
import {
  addSegment,
  addVertex,
  bendSegment,
  cloneNetwork,
  closestPointOnNetwork,
  createNetwork,
  deleteSegments,
  deleteVertices,
  dist,
  evalCubic,
  getSegment,
  getVertex,
  hasClosedLoop,
  incidentSegments,
  insertVertexOnSegment,
  isStraightSegment,
  joinVertices,
  len,
  moveHandle,
  networkBounds,
  networkToSvgPath,
  parseSvgToNetwork,
  r2,
  reverseNetwork,
  segmentPoints,
  setVertexMirror,
  shapeToNetwork,
  simplifyAndFitFreehand,
  snapAngle45,
  toggleClosePath,
  toggleVertexSmooth,
} from "./board-vector-math.js";
import { html } from "./controls.js";
import { Icon } from "./icons.js";
import { openMenu } from "./menu.js";
import { api, fail, toast } from "./store.js";

const EDITABLE_TAGS = new Set(["path", "rect", "circle", "ellipse", "line", "polyline", "polygon"]);
const CLEAR_SHAPE_ATTRS = { x: null, y: null, width: null, height: null, rx: null, ry: null, cx: null, cy: null, r: null, x1: null, y1: null, x2: null, y2: null, points: null };

let bridge = null;
/** Connected once by board-canvas.js so board-vector has no circular import with the canvas. */
export function registerCanvasBridge(b) {
  bridge = b;
}

let vecCounter = 0;

// =============================================================================================
// Helpers: coordinate space, colors, finding editable paths

export function svgOwnerOf(id) {
  let cur = node(id);
  while (cur) {
    if (cur.type === "svg") return cur.id;
    cur = cur.parent ? node(cur.parent) : null;
  }
  return null;
}

export function isVectorEditable(id) {
  const n = node(id);
  if (!n || n.locked || n.hidden) return false;
  if (n.type === "vector") return EDITABLE_TAGS.has(String(n.tag ?? "").toLowerCase());
  if (n.type === "svg") return true;
  return false;
}

/** Pick a crisp visible default stroke color based on the background behind `(clientX, clientY)`. */
function defaultStrokeColor(into) {
  if (into) {
    const el = bridge?.elOf(into);
    const bg = el ? getComputedStyle(el).backgroundColor : "";
    const m = /^rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/.exec(bg);
    if (m && (m[4] === undefined || parseFloat(m[4]) > 0.25)) {
      const lum = (0.299 * +m[1] + 0.587 * +m[2] + 0.114 * +m[3]) / 255;
      return lum < 0.45 ? "#f4f4f6" : "#111111";
    }
  }
  const light = document.documentElement.dataset.theme === "light";
  return light ? "#111111" : "#f4f4f6";
}

function parseViewBox(attrs, fallbackW = 100, fallbackH = 100) {
  const parts = String(attrs?.viewBox ?? "")
    .trim()
    .split(/[\s,]+/)
    .map(Number);
  if (parts.length === 4 && parts.every(Number.isFinite) && parts[2] > 0 && parts[3] > 0) {
    return { x: parts[0], y: parts[1], w: parts[2], h: parts[3] };
  }
  return { x: 0, y: 0, w: Math.max(1, fallbackW), h: Math.max(1, fallbackH) };
}

let vecTransformCache = null;

/** Screen <-> SVG-local coordinate mapper for the currently edited vector part. */
export function vecTransform(ve = B.vecEdit) {
  const canvas = bridge?.canvasEl?.current;
  if (!ve || !canvas) return null;
  const partEl = bridge.elOf(ve.id);
  const svgWrap = bridge.elOf(ve.svgId);
  const v = B.view;
  const nRef = B.board?.nodes[ve.id] ?? null;
  const sRef = B.board?.nodes[ve.svgId] ?? null;
  if (
    !B.dragging &&
    vecTransformCache &&
    vecTransformCache.id === ve.id &&
    vecTransformCache.svgId === ve.svgId &&
    vecTransformCache.partEl === partEl &&
    vecTransformCache.svgWrap === svgWrap &&
    vecTransformCache.nRef === nRef &&
    vecTransformCache.sRef === sRef &&
    vecTransformCache.vx === v.x &&
    vecTransformCache.vy === v.y &&
    vecTransformCache.vz === v.z
  ) {
    return vecTransformCache.tr;
  }
  const cr = bridge.getCanvasRect ? bridge.getCanvasRect() : canvas.getBoundingClientRect();
  const svgEl = partEl?.ownerSVGElement ?? svgWrap?.querySelector?.("svg") ?? null;
  const ctm = partEl?.getScreenCTM?.() ?? svgEl?.getScreenCTM?.();
  // Chromium paints an <svg> at its box's place rounded to whole px of the board (before the zoom),
  // while getScreenCTM is exact: zoomed in on a vector, the drawing and its outline parted by up to
  // half a px times the zoom (13 px at 30×). The outline follows where the drawing is painted.
  const snap = paintSnap(ve.svgId);
  let tr;
  if (ctm && Number.isFinite(ctm.a) && Math.abs(ctm.a * ctm.d - ctm.b * ctm.c) > 1e-8) {
    const M = new DOMMatrix([ctm.a, ctm.b, ctm.c, ctm.d, ctm.e, ctm.f]);
    const inv = M.inverse();
    const scale = Math.max(1e-4, Math.hypot(ctm.a, ctm.b));
    tr = {
      scale,
      toScreen(lx, ly) {
        const p = new DOMPoint(lx, ly).matrixTransform(M);
        return { x: p.x - cr.left + snap.x, y: p.y - cr.top + snap.y };
      },
      toLocal(clientX, clientY) {
        const p = new DOMPoint(clientX - snap.x, clientY - snap.y).matrixTransform(inv);
        return { x: p.x, y: p.y };
      },
    };
  } else {
    // Fallback from worldBox + viewBox before first DOM paint
    const wb = bridge.worldBox(ve.svgId);
    const sn = node(ve.svgId);
    if (!wb || !sn) return null;
    const vb = parseViewBox(sn.attrs, wb.width, wb.height);
    const sx = (wb.width / vb.w) * B.view.z;
    const sy = (wb.height / vb.h) * B.view.z;
    const ox = wb.x * B.view.z + B.view.x;
    const oy = wb.y * B.view.z + B.view.y;
    tr = {
      scale: Math.max(1e-4, Math.hypot(sx, 0)),
      toScreen(lx, ly) {
        return { x: ox + (lx - vb.x) * sx + snap.x, y: oy + (ly - vb.y) * sy + snap.y };
      },
      toLocal(clientX, clientY) {
        return { x: vb.x + (clientX - cr.left - ox - snap.x) / sx, y: vb.y + (clientY - cr.top - oy - snap.y) / sy };
      },
    };
  }
  vecTransformCache = { id: ve.id, svgId: ve.svgId, partEl, svgWrap, nRef, sRef, vx: v.x, vy: v.y, vz: v.z, tr };
  return tr;
}

/**
 * How far (screen px) Chromium moves an <svg>'s drawing from its exact place: its box is painted at
 * whole px of the board, so the drawing sits up to half a board px off, times the zoom.
 */
function paintSnap(svgId) {
  const wb = bridge?.worldBox?.(svgId);
  if (!wb || !Number.isFinite(wb.x) || !Number.isFinite(wb.y)) return { x: 0, y: 0 };
  const z = B.view.z;
  return { x: (Math.round(wb.x) - wb.x) * z, y: (Math.round(wb.y) - wb.y) * z };
}

function findFirstEditablePart(svgId) {
  for (const id of subtree(B.board, svgId)) {
    const n = node(id);
    if (n?.type === "vector" && !n.hidden && !n.locked && EDITABLE_TAGS.has(String(n.tag ?? "").toLowerCase())) {
      return id;
    }
  }
  return null;
}

// =============================================================================================
// Syncing Vector Edit Mode with Undo / Redo

onBoard(() => {
  const ve = B.vecEdit;
  if (!ve || !B.board) return;
  const n = node(ve.id);
  if (!n || !node(ve.svgId)) {
    B.vecEdit = null;
    return;
  }
  const curD = n.tag === "path" ? String(n.attrs?.d ?? "") : networkToSvgPath(shapeToNetwork(n.tag, n.attrs ?? {}));
  if (curD !== ve.lastD) {
    ve.net = n.tag === "path" ? parseSvgToNetwork(curD) : shapeToNetwork(n.tag, n.attrs ?? {});
    ve.lastD = curD;
    // Prune stale selections
    const validV = new Set(ve.net.vertices.map((v) => v.id));
    const validS = new Set(ve.net.segments.map((s) => s.id));
    ve.selVerts = new Set([...ve.selVerts].filter((id) => validV.has(id)));
    ve.selSegs = new Set([...ve.selSegs].filter((id) => validS.has(id)));
    if (ve.activeVert && !validV.has(ve.activeVert)) {
      ve.activeVert = null;
      ve.outHandle = null;
    }
  }
});

// =============================================================================================
// Entering, committing, and exiting Vector Edit Mode

export function enterVectorEdit(targetId, { subTool = "move", createdByPen = false } = {}) {
  if (!targetId || !B.board) return false;
  let n = node(targetId);
  if (!n || n.locked) return false;

  let partId = targetId;
  let svgId = null;

  if (n.type === "svg") {
    svgId = n.id;
    // Single-piece SVG or parametric shape: split into editable vector layers first
    if (n.svg) {
      const splitOps = splitSvgOps(B.board, n.id);
      if (!splitOps.length) {
        toast({ kind: "info", title: "Nothing editable inside this vector", timeout: 3000 });
        return false;
      }
      const ops = n.shape ? [{ op: "set", id: n.id, shape: null }, ...splitOps] : splitOps;
      if (commit(ops, { label: "Edit vector" }) === false) return false;
    }
    partId = findFirstEditablePart(svgId);
    if (!partId) {
      toast({ kind: "info", title: "No editable path inside this vector", timeout: 3000 });
      return false;
    }
  } else if (n.type === "vector") {
    if (!EDITABLE_TAGS.has(String(n.tag ?? "").toLowerCase())) return false;
    svgId = svgOwnerOf(n.id);
    if (!svgId) return false;
  } else {
    return false;
  }

  const part = node(partId);
  const net = shapeToNetwork(part.tag, part.attrs ?? {});
  const lastD = part.tag === "path" ? String(part.attrs?.d ?? "") : networkToSvgPath(net);
  const ve = {
    id: partId,
    svgId,
    net,
    subTool,
    selVerts: new Set(),
    selSegs: new Set(),
    activeVert: null,
    outHandle: null,
    hover: null,
    pointerLocal: null,
    snapGuides: [],
    marquee: null,
    lastD,
    lastFill: part.attrs?.fill && part.attrs.fill !== "none" ? part.attrs.fill : null,
    createdByPen,
  };
  bset({ vecEdit: ve, hover: null, sel: [partId], tool: subTool === "pen" ? "pen" : "move" });
  return true;
}

/** Build the op to write `ve.net` to the edited path node. */
function pathWriteOp(ve, net = ve.net) {
  const n = node(ve.id);
  const d = networkToSvgPath(net);
  const patch = n?.tag && n.tag !== "path" ? { ...CLEAR_SHAPE_ATTRS, d } : { d };
  return { op: "set", id: ve.id, tag: "path", attrs: patch, _d: d };
}

export function commitVectorNet(label = "Edit path", { key = null } = {}) {
  const ve = B.vecEdit;
  if (!ve) return false;
  const op = pathWriteOp(ve);
  ve.lastD = op._d;
  const { _d, ...clean } = op;
  void _d;
  return commit([clean], { label, key });
}

function previewVectorNet(base, ve) {
  const op = pathWriteOp(ve);
  ve.lastD = op._d;
  const { _d, ...clean } = op;
  void _d;
  preview(base, [clean]);
}

/**
 * Exit Vector Edit Mode.
 * - Cleans up empty 0-segment Pen starts.
 * - Tightly refits solo-path SVG viewBox & CSS box so selection handles hug the edited path cleanly!
 */
export function exitVectorEdit({ nextTool = "move" } = {}) {
  const ve = B.vecEdit;
  if (!ve) return;
  const svgNode = node(ve.svgId);
  const partNode = node(ve.id);

  // Clear edit mode first so refit/selection doesn't trigger re-parse loops
  B.vecEdit = null;

  if (!svgNode || !partNode) {
    bset({ tool: nextTool });
    return;
  }

  // Empty 0-segment Pen layer -> discard cleanly
  if (ve.createdByPen && ve.net.segments.length === 0) {
    commit([{ op: "delete", ids: [ve.svgId] }], { label: "Cancel path" });
    bset({ tool: nextTool, sel: [] });
    return;
  }

  // Refit solo-path SVG containers tightly around the final curve bounds
  const isSolo =
    svgNode.type === "svg" &&
    !svgNode.defs &&
    Array.isArray(svgNode.children) &&
    svgNode.children.length === 1 &&
    svgNode.children[0] === ve.id &&
    !partNode.attrs?.transform &&
    ve.net.segments.length > 0;

  if (isSolo) {
    // Re-parse final d so expanded corner radii are included in exact bounds
    const finalD = networkToSvgPath(ve.net);
    const baked = parseSvgToNetwork(finalD);
    const nb = networkBounds(baked);
    const vb = parseViewBox(svgNode.attrs, pxValue(svgNode.style.width) ?? 100, pxValue(svgNode.style.height) ?? 100);
    const cssW = pxValue(svgNode.style.width) ?? bridge?.worldBox(ve.svgId)?.width ?? vb.w;
    const cssH = pxValue(svgNode.style.height) ?? bridge?.worldBox(ve.svgId)?.height ?? vb.h;
    const sx = cssW / vb.w;
    const sy = cssH / vb.h;

    const newW = Math.max(1, r2(nb.width));
    const newH = Math.max(1, r2(nb.height));
    const needsRefit =
      Math.abs(nb.x - vb.x) > 0.5 ||
      Math.abs(nb.y - vb.y) > 0.5 ||
      Math.abs(newW - vb.w) > 0.5 ||
      Math.abs(newH - vb.h) > 0.5;

    if (needsRefit && Number.isFinite(sx) && Number.isFinite(sy) && sx > 0 && sy > 0) {
      const shifted = cloneNetwork(baked);
      for (const v of shifted.vertices) {
        v.x -= nb.x;
        v.y -= nb.y;
      }
      const shiftedD = networkToSvgPath(shifted);
      const newCssW = Math.max(1, round(newW * sx, 1));
      const newCssH = Math.max(1, round(newH * sy, 1));
      const stylePatch = {
        width: `${newCssW}px`,
        height: `${newCssH}px`,
        overflow: "visible",
      };
      const hasAbs = !svgNode.parent || svgNode.style.position === "absolute" || svgNode.style.position === "fixed";
      if (hasAbs && bridge?.placeOf) {
        const at = bridge.placeOf(ve.svgId);
        stylePatch.left = `${round(at.left + (nb.x - vb.x) * sx, 1)}px`;
        stylePatch.top = `${round(at.top + (nb.y - vb.y) * sy, 1)}px`;
      }
      commit(
        [
          { op: "set", id: ve.svgId, attrs: { viewBox: `0 0 ${newW} ${newH}` }, style: stylePatch },
          { op: "set", id: ve.id, tag: "path", attrs: { ...CLEAR_SHAPE_ATTRS, d: shiftedD } },
        ],
        { label: "Fit vector bounds" },
      );
    }
  }

  select(isSolo ? ve.svgId : ve.id);
  bset({ tool: nextTool });
}

export function setVecSubTool(subTool) {
  if (!B.vecEdit) return;
  B.vecEdit.subTool = subTool;
  if (subTool !== "pen") {
    B.vecEdit.activeVert = null;
    B.vecEdit.outHandle = null;
  }
  B.vecEdit.hover = null;
  B.vecEdit.snapGuides = [];
  bset({ tool: subTool === "pen" ? "pen" : "move" });
}

// =============================================================================================
// Pen Tool (P): Starting a new path from outside Vector Edit Mode

/** Place a new SVG + Path layer at exact world point `(at.x, at.y)` (even inside flex/grid artboards). */
function placeVectorAt(svgNode, pathNode, into, at, label) {
  const ops = [];
  if (!into) {
    Object.assign(svgNode.style, { left: `${round(at.x, 1)}px`, top: `${round(at.y, 1)}px` });
    ops.push({ op: "add", nodes: { [svgNode.id]: svgNode, [pathNode.id]: pathNode }, ids: [svgNode.id], parent: null, page: currentPage().id });
  } else {
    const fb = bridge.worldBox(into);
    const pel = bridge.elOf(into);
    const cs = pel ? getComputedStyle(pel) : null;
    const bl = cs ? parseFloat(cs.borderLeftWidth) || 0 : 0;
    const bt = cs ? parseFloat(cs.borderTopWidth) || 0 : 0;
    svgNode.parent = into;
    Object.assign(svgNode.style, {
      position: "absolute",
      left: `${round(at.x - (fb?.x ?? 0) - bl, 1)}px`,
      top: `${round(at.y - (fb?.y ?? 0) - bt, 1)}px`,
    });
    if (!node(into)?.style?.position) ops.push({ op: "set", id: into, style: { position: "relative" } });
    ops.push({ op: "add", nodes: { [svgNode.id]: svgNode, [pathNode.id]: pathNode }, ids: [svgNode.id], parent: into });
  }
  return commit(ops, { label }) !== false;
}

export function startPen(e) {
  if (!bridge) return;
  const w0 = bridge.toWorld(e.clientX, e.clientY);
  const into = bridge.frameAt(e.clientX, e.clientY);
  const stroke = defaultStrokeColor(into);

  const svgId = newId();
  const pathId = newId();
  const svgNode = {
    id: svgId,
    type: "svg",
    name: `Vector ${++vecCounter}`,
    parent: null,
    attrs: { viewBox: "0 0 100 100" },
    style: { width: "100px", height: "100px", overflow: "visible", flexShrink: "0" },
    children: [pathId],
  };
  const pathNode = {
    id: pathId,
    type: "vector",
    tag: "path",
    name: "Path",
    parent: svgId,
    attrs: { d: "", fill: "none", stroke, "stroke-width": "2", "stroke-linecap": "round", "stroke-linejoin": "round" },
    style: {},
  };

  // Place SVG container so local (0,0) aligns right under the clicked world point
  if (!placeVectorAt(svgNode, pathNode, into, { x: round(w0.x, 1), y: round(w0.y, 1) }, "Draw vector")) return;
  const net = createNetwork();
  const v0 = addVertex(net, 0, 0);
  const ve = {
    id: pathId,
    svgId,
    net,
    subTool: "pen",
    selVerts: new Set([v0.id]),
    selSegs: new Set(),
    activeVert: v0.id,
    outHandle: null,
    hover: null,
    pointerLocal: { x: 0, y: 0 },
    snapGuides: [],
    marquee: null,
    lastD: "",
    lastFill: null,
    createdByPen: true,
  };
  bset({ vecEdit: ve, sel: [pathId], tool: "pen" });

  // Allow dragging immediately on the very first anchor to pull out an outgoing Bezier handle!
  let anchor = { x: v0.x, y: v0.y };
  let lastLocal = { x: 0, y: 0 };
  bridge.drag(e, {
    threshold: 3,
    kind: "vec",
    autoPan: true,
    move: (ev) => {
      const tr = vecTransform(ve);
      if (!tr) return;
      const cur = tr.toLocal(ev.clientX, ev.clientY);
      if (bridge.isSpaceDown?.()) {
        anchor.x += cur.x - lastLocal.x;
        anchor.y += cur.y - lastLocal.y;
        v0.x = anchor.x;
        v0.y = anchor.y;
        lastLocal = cur;
        notify(["vecHover"]);
        return;
      }
      lastLocal = cur;
      const p = ev.shiftKey ? snapAngle45(v0.x, v0.y, cur.x, cur.y) : cur;
      ve.outHandle = { x: p.x - v0.x, y: p.y - v0.y };
      v0.mirror = ev.altKey ? "none" : "angle-and-length";
      ve.pointerLocal = p;
      notify(["vecHover"]);
    },
    up: () => notify(["vecHover"]),
  });
}

// =============================================================================================
// Pencil Tool (⇧P): Freehand smooth curve drawing

export function startPencil(e) {
  if (!bridge) return;
  if (B.vecEdit) exitVectorEdit({ nextTool: "pencil" });
  const w0 = bridge.toWorld(e.clientX, e.clientY);
  const into = bridge.frameAt(e.clientX, e.clientY);
  const stroke = defaultStrokeColor(into);
  const pts = [{ x: w0.x, y: w0.y }];
  const draft = { points: pts, into, stroke, closed: false };
  B.pencilDraft = draft;
  notify(["pencilDraft"]);

  bridge.drag(e, {
    threshold: 2,
    kind: "draw",
    autoPan: true,
    move: (ev) => {
      const cur = bridge.toWorld(ev.clientX, ev.clientY);
      if (ev.shiftKey) {
        const snapped = snapAngle45(w0.x, w0.y, cur.x, cur.y);
        draft.points = [pts[0], snapped];
        draft.closed = false;
      } else {
        const prev = pts[pts.length - 1];
        if (dist(prev.x, prev.y, cur.x, cur.y) >= 1.8 / B.view.z) {
          pts.push({ x: cur.x, y: cur.y });
        }
        draft.points = pts;
        draft.closed = pts.length > 10 && dist(pts[0].x, pts[0].y, cur.x, cur.y) * B.view.z <= 14;
      }
      notify(["pencilDraft"]);
    },
    cancel: () => {
      B.pencilDraft = null;
      notify(["pencilDraft"]);
    },
    up: (ev, moved) => {
      const finalPts = draft.points.slice();
      const closed = draft.closed;
      B.pencilDraft = null;
      notify(["pencilDraft"]);
      if (!moved || finalPts.length < 2) return;

      const tol = Math.max(1.2, Math.min(6, 2.4 / B.view.z));
      const net = simplifyAndFitFreehand(finalPts, { tolerance: tol, closed });
      if (!net.segments.length) return;

      const nb = networkBounds(net);
      const w = Math.max(1, r2(nb.width));
      const h = Math.max(1, r2(nb.height));
      for (const v of net.vertices) {
        v.x -= nb.x;
        v.y -= nb.y;
      }
      const d = networkToSvgPath(net);
      const svgId = newId();
      const pathId = newId();
      const svgNode = {
        id: svgId,
        type: "svg",
        name: `Pencil ${++vecCounter}`,
        parent: null,
        attrs: { viewBox: `0 0 ${w} ${h}` },
        style: { width: `${Math.max(1, round(w, 1))}px`, height: `${Math.max(1, round(h, 1))}px`, overflow: "visible", flexShrink: "0" },
        children: [pathId],
      };
      const pathNode = {
        id: pathId,
        type: "vector",
        tag: "path",
        name: "Path",
        parent: svgId,
        attrs: { d, fill: "none", stroke, "stroke-width": "2", "stroke-linecap": "round", "stroke-linejoin": "round" },
        style: {},
      };
      if (placeVectorAt(svgNode, pathNode, into, { x: round(nb.x, 1), y: round(nb.y, 1) }, "Pencil stroke")) {
        select(svgId);
      }
      // Keep Pencil tool active so you can sketch consecutive strokes fluidly
      bset({ tool: "pencil" });
    },
  });
}

// =============================================================================================
// Hit Testing & Smart Alignment inside Vector Edit Mode

/** Handles currently displayed & interactive on the canvas. */
function visibleHandles(ve) {
  const out = [];
  const net = ve.net;
  const showV = new Set(ve.selVerts);
  if (ve.activeVert) showV.add(ve.activeVert);
  for (const sid of ve.selSegs) {
    const s = getSegment(net, sid);
    if (s) {
      showV.add(s.a);
      showV.add(s.b);
    }
  }
  for (const seg of net.segments) {
    const va = getVertex(net, seg.a);
    const vb = getVertex(net, seg.b);
    if (!va || !vb) continue;
    if ((showV.has(seg.a) || ve.selSegs.has(seg.id)) && len(seg.ta.x, seg.ta.y) > 0.25) {
      out.push({ segId: seg.id, end: "a", vid: seg.a, ax: va.x, ay: va.y, hx: va.x + seg.ta.x, hy: va.y + seg.ta.y });
    }
    if ((showV.has(seg.b) || ve.selSegs.has(seg.id)) && len(seg.tb.x, seg.tb.y) > 0.25) {
      out.push({ segId: seg.id, end: "b", vid: seg.b, ax: vb.x, ay: vb.y, hx: vb.x + seg.tb.x, hy: vb.y + seg.tb.y });
    }
  }
  return out;
}

function hitTestVector(ve, tr, clientX, clientY) {
  const local = tr.toLocal(clientX, clientY);
  const vTol = 9 / tr.scale;
  const hTol = 9 / tr.scale;
  const sTol = 7 / tr.scale;

  // 1. Handles (Move & Bend tools)
  if (ve.subTool === "move" || ve.subTool === "bend") {
    let bestH = null;
    for (const h of visibleHandles(ve)) {
      const d = dist(local.x, local.y, h.hx, h.hy);
      if (d <= hTol && (!bestH || d < bestH.d)) bestH = { ...h, d };
    }
    if (bestH) return { kind: "handle", ...bestH, local };
  }

  // 2. Vertices
  let bestV = null;
  for (const v of ve.net.vertices) {
    const d = dist(local.x, local.y, v.x, v.y);
    if (d <= vTol && (!bestV || d < bestV.d)) bestV = { vid: v.id, v, d };
  }
  if (bestV) {
    if (ve.subTool === "pen" && ve.activeVert) {
      if (bestV.vid === ve.activeVert && ve.outHandle && len(ve.outHandle.x, ve.outHandle.y) > 0.5) {
        return { kind: "retract", vid: bestV.vid, x: bestV.v.x, y: bestV.v.y, local };
      }
      if (bestV.vid !== ve.activeVert) {
        return { kind: "close", vid: bestV.vid, x: bestV.v.x, y: bestV.v.y, local };
      }
    }
    return { kind: "vertex", vid: bestV.vid, x: bestV.v.x, y: bestV.v.y, local };
  }

  // 3. Segments
  const segHit = closestPointOnNetwork(ve.net, local.x, local.y);
  if (segHit && segHit.dist <= sTol) {
    return { kind: ve.subTool === "pen" ? "insert" : "segment", ...segHit, local };
  }

  return { kind: "empty", local };
}

function snapPointToVertices(net, x, y, excludeIds, scale) {
  const tol = 6 / scale;
  let sx = x;
  let sy = y;
  const guides = [];
  let bestDx = tol;
  let matchX = null;
  let bestDy = tol;
  let matchY = null;
  for (const v of net.vertices) {
    if (excludeIds.has(v.id)) continue;
    const dx = Math.abs(v.x - x);
    if (dx <= bestDx) {
      bestDx = dx;
      matchX = v;
    }
    const dy = Math.abs(v.y - y);
    if (dy <= bestDy) {
      bestDy = dy;
      matchY = v;
    }
  }
  if (matchX) {
    sx = matchX.x;
    guides.push({ x1: matchX.x, y1: matchX.y, x2: sx, y2: matchY ? matchY.y : sy });
  }
  if (matchY) {
    sy = matchY.y;
    guides.push({ x1: matchY.x, y1: matchY.y, x2: sx, y2: sy });
  }
  return { x: sx, y: sy, guides };
}

// =============================================================================================
// Pointer Handlers inside Vector Edit Mode

let vecMoveRaf = 0;
let vecMovePending = null;
function flushVecPointerMove() {
  vecMoveRaf = 0;
  const ev = vecMovePending;
  vecMovePending = null;
  const ve = B.vecEdit;
  if (!ev || !ve || B.dragging) return;
  const tr = vecTransform(ve);
  if (!tr) return;
  const hit = hitTestVector(ve, tr, ev.clientX, ev.clientY);
  ve.hover = hit.kind === "empty" ? null : hit;

  let pt = hit.local;
  let guides = [];
  if (ve.subTool === "pen") {
    if (hit.kind === "close" || hit.kind === "vertex" || hit.kind === "retract") {
      pt = { x: hit.x, y: hit.y };
    } else if (hit.kind === "insert") {
      pt = { x: hit.x, y: hit.y };
    } else {
      const anchor = ve.activeVert ? getVertex(ve.net, ve.activeVert) : null;
      if (ev.shiftKey && anchor) pt = snapAngle45(anchor.x, anchor.y, pt.x, pt.y);
      if (!ev.metaKey) {
        const sn = snapPointToVertices(ve.net, pt.x, pt.y, new Set(), tr.scale);
        pt = { x: sn.x, y: sn.y };
        guides = sn.guides;
      }
    }
  }
  ve.pointerLocal = pt;
  ve.snapGuides = guides;
  notify(["vecHover"]);
}

export function vecPointerMove(e) {
  const ve = B.vecEdit;
  if (!ve || B.dragging) return false;
  vecMovePending = { clientX: e.clientX, clientY: e.clientY, shiftKey: e.shiftKey, metaKey: e.metaKey };
  if (!vecMoveRaf) vecMoveRaf = requestAnimationFrame(flushVecPointerMove);
  return true;
}

export function vecDblClick(e) {
  const ve = B.vecEdit;
  if (!ve) return false;
  const tr = vecTransform(ve);
  if (!tr) return true;
  const hit = hitTestVector(ve, tr, e.clientX, e.clientY);
  if (hit.kind === "vertex") {
    toggleVertexSmooth(ve.net, hit.vid);
    commitVectorNet("Toggle smooth point");
    notify();
    return true;
  }
  if (hit.kind === "empty") {
    exitVectorEdit();
    return true;
  }
  return true;
}

export function vecPointerDown(e) {
  const ve = B.vecEdit;
  if (!ve || !bridge) return false;
  const tr = vecTransform(ve);
  if (!tr) return true;
  const hit = hitTestVector(ve, tr, e.clientX, e.clientY);
  const cmd = e.metaKey || e.ctrlKey;

  // Paint Bucket (B): toggle fill on/off
  if (ve.subTool === "bucket") {
    const n = node(ve.id);
    if (!n) return true;
    const curFill = n.attrs?.fill ?? "";
    const hasFill = Boolean(curFill && curFill !== "none");
    if (hasFill) {
      ve.lastFill = curFill;
      commit([{ op: "set", id: ve.id, attrs: { fill: "none" } }], { label: "Remove fill" });
    } else {
      const nextFill = ve.lastFill || "#d9d9de";
      commit([{ op: "set", id: ve.id, attrs: { fill: nextFill } }], { label: "Fill path" });
    }
    return true;
  }

  // ⌘-click vertex (any subtool) -> toggle smooth/sharp
  if (cmd && hit.kind === "vertex") {
    toggleVertexSmooth(ve.net, hit.vid);
    ve.selVerts = new Set([hit.vid]);
    ve.selSegs = new Set();
    commitVectorNet("Toggle smooth point");
    notify();
    return true;
  }

  // Bend tool (⇧B) OR ⌘-drag segment in Move/Pen -> warp curve directly
  if ((ve.subTool === "bend" || cmd) && (hit.kind === "segment" || hit.kind === "insert")) {
    return startBendDrag(e, ve, tr, hit.segId, hit.t);
  }
  if (ve.subTool === "bend" && hit.kind === "vertex") {
    toggleVertexSmooth(ve.net, hit.vid);
    ve.selVerts = new Set([hit.vid]);
    ve.selSegs = new Set();
    commitVectorNet("Toggle smooth point");
    notify();
    return true;
  }

  // Handle drag (Move & Bend)
  if (hit.kind === "handle") {
    return startHandleDrag(e, ve, tr, hit);
  }

  // Pen subTool
  if (ve.subTool === "pen") {
    return handlePenDown(e, ve, tr, hit);
  }

  // Move subTool
  if (hit.kind === "vertex") {
    if (e.shiftKey) {
      const next = new Set(ve.selVerts);
      if (next.has(hit.vid)) next.delete(hit.vid);
      else next.add(hit.vid);
      ve.selVerts = next;
      ve.selSegs = new Set();
      notify();
      return true;
    }
    if (!ve.selVerts.has(hit.vid)) {
      ve.selVerts = new Set([hit.vid]);
      ve.selSegs = new Set();
      notify();
    }
    return startVertexDrag(e, ve, tr, [...ve.selVerts], hit.vid);
  }

  if (hit.kind === "segment") {
    const seg = getSegment(ve.net, hit.segId);
    if (!seg) return true;
    if (e.shiftKey) {
      const next = new Set(ve.selSegs);
      if (next.has(seg.id)) next.delete(seg.id);
      else next.add(seg.id);
      ve.selSegs = next;
      notify();
      return true;
    }
    ve.selSegs = new Set([seg.id]);
    ve.selVerts = new Set([seg.a, seg.b]);
    notify();
    return startVertexDrag(e, ve, tr, [seg.a, seg.b], seg.a);
  }

  // Empty canvas in Move/Bend -> marquee select vertices
  return startVectorMarquee(e, ve, tr);
}

function handlePenDown(e, ve, tr, hit) {
  // 1. Clicking active anchor retracts its outgoing handle
  if (hit.kind === "retract") {
    ve.outHandle = null;
    const v = getVertex(ve.net, hit.vid);
    if (v) v.mirror = "none";
    notify(["vecHover"]);
    return true;
  }

  // 2. Clicking on an existing segment inserts a De Casteljau split vertex
  if (hit.kind === "insert") {
    const newIdV = insertVertexOnSegment(ve.net, hit.segId, hit.t);
    if (newIdV) {
      ve.selVerts = new Set([newIdV]);
      ve.selSegs = new Set();
      ve.activeVert = null;
      ve.outHandle = null;
      commitVectorNet("Add point");
      notify();
    }
    return true;
  }

  // 3. Clicking an existing vertex: close loop / connect network OR branch from it
  if (hit.kind === "close" || hit.kind === "vertex") {
    const targetV = getVertex(ve.net, hit.vid);
    if (!targetV) return true;
    if (ve.activeVert && ve.activeVert !== targetV.id) {
      const base = B.board;
      const baseNet = cloneNetwork(ve.net);
      const ta = ve.outHandle ? { ...ve.outHandle } : { x: 0, y: 0 };
      const seg = addSegment(ve.net, ve.activeVert, targetV.id, ta, { x: 0, y: 0 });
      ve.selVerts = new Set([targetV.id]);
      ve.selSegs = new Set([seg.id]);
      previewVectorNet(base, ve);

      // Dragging on close pulls smooth handles symmetrically on the closed vertex!
      const incAtTarget = incidentSegments(ve.net, targetV.id).find((x) => x.seg.id !== seg.id);
      bridge.drag(e, {
        threshold: 3,
        kind: "vec",
        autoPan: true,
        move: (ev) => {
          const curTr = vecTransform(ve) || tr;
          const cur = curTr.toLocal(ev.clientX, ev.clientY);
          const p = ev.shiftKey ? snapAngle45(targetV.x, targetV.y, cur.x, cur.y) : cur;
          const dx = p.x - targetV.x;
          const dy = p.y - targetV.y;
          seg.tb = { x: -dx, y: -dy };
          if (!ev.altKey && incAtTarget) {
            if (incAtTarget.end === "a") incAtTarget.seg.ta = { x: dx, y: dy };
            else incAtTarget.seg.tb = { x: dx, y: dy };
            targetV.mirror = "angle-and-length";
          } else {
            targetV.mirror = "none";
          }
          previewVectorNet(base, ve);
        },
        cancel: () => {
          ve.net = baseNet;
          B.board = base;
          notify();
        },
        up: () => {
          ve.activeVert = null;
          ve.outHandle = null;
          B.board = base;
          commitVectorNet("Close path");
          notify();
        },
      });
      return true;
    }
    // Not currently chaining: branch from this vertex (Vector Network!)
    ve.activeVert = targetV.id;
    ve.outHandle = null;
    ve.selVerts = new Set([targetV.id]);
    ve.selSegs = new Set();
    notify();
    return true;
  }

  // 4. Empty space: place new vertex (and connect from activeVert if set)
  const base = B.board;
  const baseNet = cloneNetwork(ve.net);
  let pt = hit.local;
  const anchor = ve.activeVert ? getVertex(ve.net, ve.activeVert) : null;
  if (e.shiftKey && anchor) pt = snapAngle45(anchor.x, anchor.y, pt.x, pt.y);
  if (!e.metaKey) {
    const sn = snapPointToVertices(ve.net, pt.x, pt.y, new Set(), tr.scale);
    pt = { x: sn.x, y: sn.y };
  }

  const vNew = addVertex(ve.net, pt.x, pt.y);
  let seg = null;
  if (ve.activeVert) {
    const ta = ve.outHandle ? { ...ve.outHandle } : { x: 0, y: 0 };
    seg = addSegment(ve.net, ve.activeVert, vNew.id, ta, { x: 0, y: 0 });
  }
  ve.activeVert = vNew.id;
  ve.outHandle = null;
  ve.selVerts = new Set([vNew.id]);
  ve.selSegs = seg ? new Set([seg.id]) : new Set();
  ve.snapGuides = [];
  previewVectorNet(base, ve);

  let lastLocal = { ...pt };
  bridge.drag(e, {
    threshold: 3,
    kind: "vec",
    autoPan: true,
    move: (ev) => {
      const curTr = vecTransform(ve) || tr;
      const cur = curTr.toLocal(ev.clientX, ev.clientY);
      // Holding Space slides the anchor itself while keeping current handles intact!
      if (bridge.isSpaceDown?.()) {
        vNew.x += cur.x - lastLocal.x;
        vNew.y += cur.y - lastLocal.y;
        lastLocal = cur;
        previewVectorNet(base, ve);
        return;
      }
      lastLocal = cur;
      const p = ev.shiftKey ? snapAngle45(vNew.x, vNew.y, cur.x, cur.y) : cur;
      const dx = p.x - vNew.x;
      const dy = p.y - vNew.y;
      ve.outHandle = { x: dx, y: dy };
      if (seg && !ev.altKey) {
        seg.tb = { x: -dx, y: -dy };
        vNew.mirror = "angle-and-length";
      } else if (ev.altKey) {
        vNew.mirror = "none";
      }
      ve.pointerLocal = p;
      previewVectorNet(base, ve);
    },
    cancel: () => {
      ve.net = baseNet;
      B.board = base;
      notify();
    },
    up: () => {
      B.board = base;
      commitVectorNet("Add point");
      notify();
    },
  });
  return true;
}

function startVertexDrag(e, ve, tr, vertIds, primaryId) {
  const base = B.board;
  const baseNet = cloneNetwork(ve.net);
  const startLocal = tr.toLocal(e.clientX, e.clientY);
  const starts = new Map(vertIds.map((id) => {
    const v = getVertex(ve.net, id);
    return [id, v ? { x: v.x, y: v.y } : null];
  }));
  const exclude = new Set(vertIds);
  const p0 = starts.get(primaryId);

  bridge.drag(e, {
    threshold: 2,
    kind: "vec",
    autoPan: true,
    move: (ev) => {
      const curTr = vecTransform(ve) || tr;
      const cur = curTr.toLocal(ev.clientX, ev.clientY);
      let dx = cur.x - startLocal.x;
      let dy = cur.y - startLocal.y;
      if (ev.shiftKey) {
        const sn = snapAngle45(0, 0, dx, dy);
        dx = sn.x;
        dy = sn.y;
      }
      let guides = [];
      if (!ev.metaKey && p0) {
        const sn = snapPointToVertices(ve.net, p0.x + dx, p0.y + dy, exclude, curTr.scale);
        dx = sn.x - p0.x;
        dy = sn.y - p0.y;
        guides = sn.guides;
      }
      for (const id of vertIds) {
        const s = starts.get(id);
        const v = getVertex(ve.net, id);
        if (s && v) {
          v.x = s.x + dx;
          v.y = s.y + dy;
        }
      }
      ve.snapGuides = guides;
      previewVectorNet(base, ve);
    },
    cancel: () => {
      ve.snapGuides = [];
      ve.net = baseNet;
      B.board = base;
      notify();
    },
    up: (ev, moved) => {
      ve.snapGuides = [];
      if (!moved) return notify();
      B.board = base;
      commitVectorNet("Move points");
      notify();
    },
  });
  return true;
}

function startHandleDrag(e, ve, tr, hit) {
  const base = B.board;
  const baseNet = cloneNetwork(ve.net);
  const v = getVertex(ve.net, hit.vid);
  if (!v) return true;

  bridge.drag(e, {
    threshold: 1,
    kind: "vec",
    autoPan: true,
    move: (ev) => {
      const curTr = vecTransform(ve) || tr;
      const cur = curTr.toLocal(ev.clientX, ev.clientY);
      const p = ev.shiftKey ? snapAngle45(v.x, v.y, cur.x, cur.y) : cur;
      // Snap handle back to 0 when dragged right onto its anchor
      const d = dist(v.x, v.y, p.x, p.y);
      const tx = d * curTr.scale < 4 ? 0 : p.x - v.x;
      const ty = d * curTr.scale < 4 ? 0 : p.y - v.y;
      moveHandle(ve.net, hit.segId, hit.end, tx, ty, { breakMirror: ev.altKey });
      previewVectorNet(base, ve);
    },
    cancel: () => {
      ve.net = baseNet;
      B.board = base;
      notify();
    },
    up: (ev, moved) => {
      if (!moved) return notify();
      B.board = base;
      commitVectorNet("Adjust curve handle");
      notify();
    },
  });
  return true;
}

function startBendDrag(e, ve, tr, segId, t) {
  const base = B.board;
  const baseNet = cloneNetwork(ve.net);
  const seg = getSegment(ve.net, segId);
  if (!seg) return true;
  const baseSeg = { ta: { ...seg.ta }, tb: { ...seg.tb } };
  ve.selSegs = new Set([segId]);
  ve.selVerts = new Set([seg.a, seg.b]);

  bridge.drag(e, {
    threshold: 1,
    kind: "vec",
    autoPan: true,
    move: (ev) => {
      const curTr = vecTransform(ve) || tr;
      const cur = curTr.toLocal(ev.clientX, ev.clientY);
      bendSegment(ve.net, segId, t, cur.x, cur.y, baseSeg);
      previewVectorNet(base, ve);
    },
    cancel: () => {
      ve.net = baseNet;
      B.board = base;
      notify();
    },
    up: (ev, moved) => {
      if (!moved) return notify();
      B.board = base;
      commitVectorNet("Bend segment");
      notify();
    },
  });
  return true;
}

function startVectorMarquee(e, ve, tr) {
  const keep = e.shiftKey ? new Set(ve.selVerts) : new Set();
  if (!e.shiftKey) {
    ve.selVerts = new Set();
    ve.selSegs = new Set();
    notify();
  }
  const startLocal = tr.toLocal(e.clientX, e.clientY);

  bridge.drag(e, {
    threshold: 3,
    kind: "marquee",
    autoPan: true,
    move: (ev) => {
      const curCr = bridge.canvasEl.current.getBoundingClientRect();
      const curTr = vecTransform(ve) || tr;
      const sp0 = curTr.toScreen(startLocal.x, startLocal.y);
      const sx1 = ev.clientX - curCr.left;
      const sy1 = ev.clientY - curCr.top;
      const r = { x: Math.min(sp0.x, sx1), y: Math.min(sp0.y, sy1), width: Math.abs(sx1 - sp0.x), height: Math.abs(sy1 - sp0.y) };
      ve.marquee = r;
      const next = new Set(keep);
      for (const v of ve.net.vertices) {
        const sp = curTr.toScreen(v.x, v.y);
        if (sp.x >= r.x && sp.x <= r.x + r.width && sp.y >= r.y && sp.y <= r.y + r.height) next.add(v.id);
      }
      ve.selVerts = next;
      ve.selSegs = new Set();
      notify(["vecHover"]);
    },
    cancel: () => {
      ve.marquee = null;
      notify(["vecHover"]);
    },
    up: () => {
      ve.marquee = null;
      notify();
    },
  });
  return true;
}

// =============================================================================================
// Keyboard & Inspector Commands inside Vector Edit Mode

export function vecDeleteSelection({ heal = false } = {}) {
  const ve = B.vecEdit;
  if (!ve) return false;
  if (ve.selVerts.size) {
    deleteVertices(ve.net, [...ve.selVerts], { heal });
    ve.selVerts = new Set();
    ve.selSegs = new Set();
    ve.activeVert = null;
    ve.outHandle = null;
    commitVectorNet(heal ? "Delete and heal" : "Delete points");
    notify();
    return true;
  }
  if (ve.selSegs.size) {
    deleteSegments(ve.net, [...ve.selSegs]);
    ve.selSegs = new Set();
    commitVectorNet("Delete segment");
    notify();
    return true;
  }
  return false;
}

export function vecJoinSelection() {
  const ve = B.vecEdit;
  if (!ve) return false;
  const ids = [...ve.selVerts];
  if (ids.length < 2) {
    toast({ kind: "info", title: "Select 2 or more points to join", timeout: 2600 });
    return false;
  }
  if (!joinVertices(ve.net, ids)) {
    toast({ kind: "info", title: "Those points are already connected", timeout: 2400 });
    return false;
  }
  commitVectorNet("Join selection");
  notify();
  return true;
}

export function vecSelectAll() {
  const ve = B.vecEdit;
  if (!ve) return false;
  ve.selVerts = new Set(ve.net.vertices.map((v) => v.id));
  ve.selSegs = new Set(ve.net.segments.map((s) => s.id));
  notify();
  return true;
}

export function vecNudge(dx, dy) {
  const ve = B.vecEdit;
  if (!ve || !ve.selVerts.size) return false;
  const tr = vecTransform(ve);
  const scale = tr ? tr.scale / B.view.z : 1;
  const lx = dx / (scale || 1);
  const ly = dy / (scale || 1);
  for (const id of ve.selVerts) {
    const v = getVertex(ve.net, id);
    if (v) {
      v.x += lx;
      v.y += ly;
    }
  }
  commitVectorNet("Nudge points", { key: `vecnudge:${ve.id}` });
  notify();
  return true;
}

export function vecSetMirror(mode) {
  const ve = B.vecEdit;
  if (!ve || !ve.selVerts.size) return;
  for (const id of ve.selVerts) setVertexMirror(ve.net, id, mode);
  commitVectorNet("Handle mirroring");
  notify();
}

export function vecSetCornerRadius(radius) {
  const ve = B.vecEdit;
  if (!ve || !ve.selVerts.size) return;
  const r = Math.max(0, Number(radius) || 0);
  for (const id of ve.selVerts) {
    const v = getVertex(ve.net, id);
    if (v) v.radius = r;
  }
  commitVectorNet("Corner radius", { key: `vecrad:${ve.id}:${[...ve.selVerts].join()}` });
  notify();
}

export function vecSetVertexCoord(axis, value) {
  const ve = B.vecEdit;
  if (!ve || ve.selVerts.size !== 1 || !Number.isFinite(value)) return;
  const v = getVertex(ve.net, [...ve.selVerts][0]);
  if (!v) return;
  v[axis] = value;
  commitVectorNet("Move point", { key: `veccoord:${axis}:${v.id}` });
  notify();
}

export function vecToggleSmoothSelected() {
  const ve = B.vecEdit;
  if (!ve || !ve.selVerts.size) return;
  for (const id of ve.selVerts) toggleVertexSmooth(ve.net, id);
  commitVectorNet("Smooth points");
  notify();
}

export function vecToggleClose() {
  const ve = B.vecEdit;
  if (!ve) return;
  toggleClosePath(ve.net);
  commitVectorNet(hasClosedLoop(ve.net) ? "Close path" : "Open path");
  notify();
}

export function vecReverse() {
  const ve = B.vecEdit;
  if (!ve) return;
  reverseNetwork(ve.net);
  commitVectorNet("Reverse path");
  notify();
}

export function openVectorMenu(x, y) {
  const ve = B.vecEdit;
  if (!ve) return;
  const hasV = ve.selVerts.size > 0;
  const hasS = ve.selSegs.size > 0;
  const closed = hasClosedLoop(ve.net);
  openMenu(x, y, [
    hasV && { label: "Smooth / sharp point", icon: "bend", kbd: "⌘-click", run: vecToggleSmoothSelected },
    hasV && { label: "Mirror angle & length", icon: "mirrorBoth", run: () => vecSetMirror("angle-and-length") },
    hasV && { label: "Mirror angle", icon: "mirrorAngle", run: () => vecSetMirror("angle") },
    hasV && { label: "No mirroring", icon: "mirrorNone", run: () => vecSetMirror("none") },
    ve.selVerts.size >= 2 && "-",
    ve.selVerts.size >= 2 && { label: "Join selection", icon: "joinPath", kbd: "⌘J", run: vecJoinSelection },
    hasV && "-",
    hasV && { label: "Delete and heal", icon: "scissors", kbd: "⇧⌫", run: () => vecDeleteSelection({ heal: true }) },
    (hasV || hasS) && { label: "Delete", icon: "trash", kbd: "⌫", danger: true, run: () => vecDeleteSelection({ heal: false }) },
    "-",
    { label: closed ? "Open path" : "Close path", icon: "closePath", run: vecToggleClose },
    { label: "Reverse path", icon: "reversePath", run: vecReverse },
    { label: "Select all points", icon: "layers", kbd: "⌘A", run: vecSelectAll },
    "-",
    { label: "Done editing", icon: "check", kbd: "↵", run: () => exitVectorEdit() },
  ]);
}

/** Keyboard dispatcher while in Vector Edit Mode. Returns true if handled. */
export function vecOnKey(e) {
  const ve = B.vecEdit;
  if (!ve) return false;
  const m = e.metaKey || e.ctrlKey;
  const k = e.key.toLowerCase();
  const take = () => {
    e.preventDefault();
    e.stopPropagation();
  };

  if (m && k === "a") return take(), vecSelectAll(), true;
  if (m && k === "j") return take(), vecJoinSelection(), true;
  if (m) return false; // Let undo/redo/zoom/etc. flow to board.js!

  if (k === "enter") return take(), exitVectorEdit(), true;
  if (k === "escape") {
    take();
    if (ve.subTool === "pen" && ve.activeVert) {
      ve.activeVert = null;
      ve.outHandle = null;
      ve.snapGuides = [];
      notify(["vecHover"]);
      return true;
    }
    exitVectorEdit();
    return true;
  }
  if (k === "backspace" || k === "delete") return take(), vecDeleteSelection({ heal: e.shiftKey }), true;
  if (k === "v" && !e.shiftKey && !e.altKey) return take(), setVecSubTool("move"), true;
  if (k === "p" && !e.shiftKey && !e.altKey) return take(), setVecSubTool("pen"), true;
  if (k === "b" && e.shiftKey && !e.altKey) return take(), setVecSubTool("bend"), true;
  if (k === "b" && !e.shiftKey && !e.altKey) return take(), setVecSubTool("bucket"), true;
  if (k === "p" && e.shiftKey && !e.altKey) return take(), exitVectorEdit({ nextTool: "pencil" }), true;

  const step = e.shiftKey ? 10 : 1;
  if (k === "arrowleft") return take(), vecNudge(-step, 0), true;
  if (k === "arrowright") return take(), vecNudge(step, 0), true;
  if (k === "arrowup") return take(), vecNudge(0, -step), true;
  if (k === "arrowdown") return take(), vecNudge(0, step), true;
  return false;
}

// =============================================================================================
// Convert Frame / Rectangle -> Editable Vector Path

export function convertFrameToPath(id) {
  const n = node(id);
  if (!n || n.type !== "frame" || !bridge) return false;
  const box = bridge.worldBox(id);
  if (!box || box.width < 1 || box.height < 1) return false;
  const w = round(box.width, 1);
  const h = round(box.height, 1);
  const rx = Math.min(pxValue(n.style.borderRadius) ?? 0, w / 2, h / 2);
  const net = shapeToNetwork("rect", { x: "0", y: "0", width: String(w), height: String(h), rx: String(rx) });
  const d = networkToSvgPath(net);

  const el = bridge.elOf(id);
  const cs = el ? getComputedStyle(el) : null;
  const fill = n.style.backgroundColor || (cs && cs.backgroundColor !== "rgba(0, 0, 0, 0)" ? cs.backgroundColor : "none");
  const borderW = pxValue(n.style.borderWidth) ?? (cs ? parseFloat(cs.borderTopWidth) || 0 : 0);
  const stroke = borderW > 0 ? n.style.borderColor || cs?.borderTopColor || "none" : "none";

  const svgId = newId();
  const pathId = newId();
  const parent = n.parent ?? null;
  const page = parent ? undefined : currentPage().id;
  const sibs = parent ? node(parent)?.children ?? [] : currentPage().children;
  const index = Math.max(0, sibs.indexOf(id));

  const style = {
    width: `${w}px`,
    height: `${h}px`,
    overflow: "visible",
    ...(n.style.position ? { position: n.style.position } : {}),
    ...(n.style.left !== undefined ? { left: n.style.left } : {}),
    ...(n.style.top !== undefined ? { top: n.style.top } : {}),
    ...(n.style.opacity !== undefined ? { opacity: n.style.opacity } : {}),
    ...(n.style.flexShrink !== undefined ? { flexShrink: n.style.flexShrink } : {}),
  };
  const svgNode = { id: svgId, type: "svg", name: n.name, parent, attrs: { viewBox: `0 0 ${w} ${h}` }, style, children: [pathId] };
  const pathNode = {
    id: pathId,
    type: "vector",
    tag: "path",
    name: "Path",
    parent: svgId,
    attrs: {
      d,
      fill,
      ...(stroke !== "none" ? { stroke, "stroke-width": String(borderW) } : {}),
    },
    style: {},
  };

  if (commit([{ op: "add", nodes: { [svgId]: svgNode, [pathId]: pathNode }, ids: [svgId], parent, page, index }, { op: "delete", ids: [id] }], { label: "Convert to path" }) === false) {
    return false;
  }
  return enterVectorEdit(pathId);
}

// =============================================================================================
// Boolean Operations (Union, Subtract, Intersect, Exclude) via Skia PathKit

/** Extract a world-space SVG path string + fillRule + primary paint from any frame, svg, or vector node. */
function extractWorldPath(id) {
  const n = node(id);
  if (!n || !bridge) return null;
  const el = bridge.elOf(id);
  if (!el) return null;

  if (n.type === "frame") {
    const box = bridge.worldBox(id);
    if (!box || box.width <= 0 || box.height <= 0) return null;
    const cs = getComputedStyle(el);
    const lw = el.offsetWidth || box.width;
    const lh = el.offsetHeight || box.height;
    const rx = Math.min(parseFloat(cs.borderTopLeftRadius) || 0, lw / 2, lh / 2);
    // Build cumulative 2x2 linear transform from `.bd-world` down to `el` so rotated/flipped/scaled
    // frames produce exact world-space outlines rather than axis-aligned bounding rectangles.
    let mat = new DOMMatrix();
    const chain = [];
    let cur = el;
    while (cur && !cur.classList?.contains("bd-world")) {
      chain.push(cur);
      cur = cur.parentElement;
    }
    chain.reverse();
    for (const cEl of chain) {
      const ccs = cEl === el ? cs : getComputedStyle(cEl);
      if (ccs.rotate && ccs.rotate !== "none") {
        const deg = parseFloat(ccs.rotate);
        if (Number.isFinite(deg)) mat = mat.rotate(deg);
      }
      if (ccs.scale && ccs.scale !== "none") {
        const parts = ccs.scale.trim().split(/\s+/).map(Number);
        if (Number.isFinite(parts[0])) mat = mat.scale(parts[0], Number.isFinite(parts[1]) ? parts[1] : parts[0]);
      }
      if (ccs.transform && ccs.transform !== "none") {
        try {
          const t = new DOMMatrix(ccs.transform);
          mat = mat.multiply(new DOMMatrix([t.a, t.b, t.c, t.d, 0, 0]));
        } catch {}
      }
    }
    const isId = Math.abs(mat.a - 1) < 1e-4 && Math.abs(mat.b) < 1e-4 && Math.abs(mat.c) < 1e-4 && Math.abs(mat.d - 1) < 1e-4;
    let net;
    if (isId) {
      net = shapeToNetwork("rect", { x: String(box.x), y: String(box.y), width: String(box.width), height: String(box.height), rx: String(rx) });
    } else {
      const localNet = shapeToNetwork("rect", { x: "0", y: "0", width: String(lw), height: String(lh), rx: String(rx) });
      const cx = box.x + box.width / 2;
      const cy = box.y + box.height / 2;
      const mapPt = (lx, ly) => {
        const dx = lx - lw / 2;
        const dy = ly - lh / 2;
        return { x: cx + mat.a * dx + mat.c * dy, y: cy + mat.b * dx + mat.d * dy };
      };
      net = cloneNetwork(localNet);
      const origVerts = new Map(localNet.vertices.map((v) => [v.id, v]));
      for (const v of net.vertices) {
        const w = mapPt(v.x, v.y);
        v.x = w.x;
        v.y = w.y;
      }
      const wVerts = new Map(net.vertices.map((v) => [v.id, v]));
      for (const seg of net.segments) {
        const oa = origVerts.get(seg.a), ob = origVerts.get(seg.b);
        const wa = wVerts.get(seg.a), wb = wVerts.get(seg.b);
        if (oa && wa && len(seg.ta.x, seg.ta.y) > 1e-4) {
          const p1 = mapPt(oa.x + seg.ta.x, oa.y + seg.ta.y);
          seg.ta = { x: p1.x - wa.x, y: p1.y - wa.y };
        }
        if (ob && wb && len(seg.tb.x, seg.tb.y) > 1e-4) {
          const p2 = mapPt(ob.x + seg.tb.x, ob.y + seg.tb.y);
          seg.tb = { x: p2.x - wb.x, y: p2.y - wb.y };
        }
      }
    }
    const fill = n.style.backgroundColor || (cs.backgroundColor !== "rgba(0, 0, 0, 0)" ? cs.backgroundColor : "#d9d9de");
    const bw = parseFloat(cs.borderTopWidth) || 0;
    const stroke = bw > 0 ? n.style.borderColor || cs.borderTopColor : null;
    return {
      d: networkToSvgPath(net),
      fillRule: "nonzero",
      paint: { fill, ...(stroke ? { stroke, "stroke-width": String(bw) } : {}) },
    };
  }

  const mapSvgElemToWorldD = (domEl) => {
    const tag = domEl.tagName?.toLowerCase?.();
    if (!EDITABLE_TAGS.has(tag)) return null;
    const attrs = {};
    for (const a of domEl.attributes ?? []) attrs[a.name] = a.value;
    const net = shapeToNetwork(tag, attrs);
    if (!net.segments.length) return null;
    const ctm = domEl.getScreenCTM?.();
    if (!ctm) return null;
    const M = new DOMMatrix([ctm.a, ctm.b, ctm.c, ctm.d, ctm.e, ctm.f]);
    const ptToWorld = (lx, ly) => {
      const sp = new DOMPoint(lx, ly).matrixTransform(M);
      return bridge.toWorld(sp.x, sp.y);
    };
    const worldNet = cloneNetwork(net);
    const origVerts = new Map(net.vertices.map((v) => [v.id, v]));
    for (const v of worldNet.vertices) {
      const w = ptToWorld(v.x, v.y);
      v.x = w.x;
      v.y = w.y;
    }
    const worldVerts = new Map(worldNet.vertices.map((v) => [v.id, v]));
    for (const seg of worldNet.segments) {
      const oa = origVerts.get(seg.a);
      const ob = origVerts.get(seg.b);
      const wa = worldVerts.get(seg.a);
      const wb = worldVerts.get(seg.b);
      if (oa && wa && len(seg.ta.x, seg.ta.y) > 1e-4) {
        const p1 = ptToWorld(oa.x + seg.ta.x, oa.y + seg.ta.y);
        seg.ta = { x: p1.x - wa.x, y: p1.y - wa.y };
      }
      if (ob && wb && len(seg.tb.x, seg.tb.y) > 1e-4) {
        const p2 = ptToWorld(ob.x + seg.tb.x, ob.y + seg.tb.y);
        seg.tb = { x: p2.x - wb.x, y: p2.y - wb.y };
      }
    }
    const cs = getComputedStyle(domEl);
    return {
      d: networkToSvgPath(worldNet),
      fillRule: domEl.getAttribute("fill-rule") || cs.fillRule || "nonzero",
      paint: {
        fill: domEl.getAttribute("fill") || (cs.fill && cs.fill !== "none" ? cs.fill : "#d9d9de"),
        ...(domEl.getAttribute("stroke") && domEl.getAttribute("stroke") !== "none"
          ? { stroke: domEl.getAttribute("stroke"), "stroke-width": domEl.getAttribute("stroke-width") || "1" }
          : {}),
      },
    };
  };

  if (n.type === "vector") return mapSvgElemToWorldD(el);
  if (n.type === "svg") {
    const geomEls = [...el.querySelectorAll("path, rect, circle, ellipse, polygon")].filter((g) => !g.closest("defs, clipPath, mask"));
    const mapped = geomEls.map(mapSvgElemToWorldD).filter(Boolean);
    if (!mapped.length) return null;
    return {
      d: mapped.map((m) => m.d).join(" "),
      fillRule: mapped[0].fillRule,
      paint: mapped[0].paint,
    };
  }
  return null;
}

export function canBooleanSelection(ids = B.sel) {
  const valid = ids.filter((id) => {
    const n = node(id);
    return n && !n.locked && (n.type === "frame" || n.type === "svg" || n.type === "vector");
  });
  return valid.length >= 2;
}

const BOOL_LABELS = { union: "Union", subtract: "Subtract", intersect: "Intersect", exclude: "Exclude" };

export async function runBooleanSelection(op) {
  if (!bridge || !B.board) return false;
  if (B.vecEdit) exitVectorEdit();
  // Filter to outermost selected boolean-capable layers, ordered bottom -> top (paint/stack order, Figma style!)
  const raw = B.sel.filter((id) => {
    const n = node(id);
    return n && !n.locked && (n.type === "frame" || n.type === "svg" || n.type === "vector");
  });
  const ids = raw.filter((id) => !ancestors(B.board, id).some((a) => raw.includes(a)));
  if (ids.length < 2) {
    toast({ kind: "info", title: "Select 2 or more shapes to combine", timeout: 2600 });
    return false;
  }

  // Sort by z-order (bottom layer first so Subtract cuts top shapes out of the bottom shape, just like Figma!)
  const firstParent = node(ids[0])?.parent ?? null;
  const orderList = firstParent ? node(firstParent)?.children ?? [] : currentPage().children;
  const ordered = [...ids].sort((a, b) => {
    const ia = orderList.indexOf(a);
    const ib = orderList.indexOf(b);
    return (ia < 0 ? 1e9 : ia) - (ib < 0 ? 1e9 : ib);
  });

  const extracted = ordered.map((id) => ({ id, data: extractWorldPath(id) })).filter((x) => x.data?.d);
  if (extracted.length < 2) {
    toast({ kind: "info", title: "Those layers have no vector outline to combine", timeout: 3000 });
    return false;
  }

  let res;
  try {
    res = await api("/api/board/boolean", {
      op,
      paths: extracted.map((x) => ({ d: x.data.d, fillRule: x.data.fillRule })),
    });
  } catch (e) {
    fail(e, `Couldn't run ${BOOL_LABELS[op] ?? op}`);
    return false;
  }

  if (!res?.d?.trim()) {
    toast({ kind: "info", title: `${BOOL_LABELS[op]} produced an empty shape`, timeout: 2800 });
    return false;
  }

  const net = parseSvgToNetwork(res.d);
  const nb = networkBounds(net);
  if (nb.width < 0.1 && nb.height < 0.1) {
    toast({ kind: "info", title: `${BOOL_LABELS[op]} produced an empty shape`, timeout: 2800 });
    return false;
  }

  const w = Math.max(1, r2(nb.width));
  const h = Math.max(1, r2(nb.height));
  for (const v of net.vertices) {
    v.x -= nb.x;
    v.y -= nb.y;
  }
  const localD = networkToSvgPath(net);
  const basePaint = extracted[0].data.paint;
  const baseNode = node(extracted[0].id);
  const sameParent = ordered.every((id) => (node(id)?.parent ?? null) === (baseNode?.parent ?? null));
  const targetParent = sameParent && baseNode?.type !== "vector" ? baseNode.parent ?? null : baseNode?.type === "vector" ? node(svgOwnerOf(baseNode.id))?.parent ?? null : null;
  const page = targetParent ? undefined : currentPage().id;

  const svgId = newId();
  const pathId = newId();
  const posStyle = targetParent
    ? (() => {
        const pb = bridge.worldBox(targetParent);
        const pel = bridge.elOf(targetParent);
        const cs = pel ? getComputedStyle(pel) : null;
        const bl = cs ? parseFloat(cs.borderLeftWidth) || 0 : 0;
        const bt = cs ? parseFloat(cs.borderTopWidth) || 0 : 0;
        return { position: "absolute", left: `${round(nb.x - pb.x - bl, 1)}px`, top: `${round(nb.y - pb.y - bt, 1)}px` };
      })()
    : { left: `${round(nb.x, 1)}px`, top: `${round(nb.y, 1)}px` };

  const svgNode = {
    id: svgId,
    type: "svg",
    name: BOOL_LABELS[op] ?? "Boolean",
    parent: targetParent,
    attrs: { viewBox: `0 0 ${w} ${h}` },
    style: { ...posStyle, width: `${round(w, 1)}px`, height: `${round(h, 1)}px`, overflow: "visible", flexShrink: "0" },
    children: [pathId],
  };
  const pathNode = {
    id: pathId,
    type: "vector",
    tag: "path",
    name: "Path",
    parent: svgId,
    attrs: {
      d: localD,
      fill: basePaint.fill || "#d9d9de",
      ...(res.fillRule === "evenodd" ? { "fill-rule": "evenodd" } : {}),
      ...(basePaint.stroke ? { stroke: basePaint.stroke, "stroke-width": basePaint["stroke-width"] ?? "1" } : {}),
    },
    style: {},
  };

  const ops = [];
  if (targetParent && !node(targetParent)?.style?.position) ops.push({ op: "set", id: targetParent, style: { position: "relative" } });
  const sibs = targetParent ? node(targetParent)?.children ?? [] : currentPage().children;
  const insertAt = Math.min(...ordered.map((id) => sibs.indexOf(id)).filter((i) => i >= 0));
  ops.push({
    op: "add",
    nodes: { [svgId]: svgNode, [pathId]: pathNode },
    ids: [svgId],
    parent: targetParent,
    page,
    index: Number.isFinite(insertAt) ? insertAt : undefined,
  });
  // Clean up any `<svg>` container whose entire child list is being consumed by this boolean op.
  const delSet = new Set(ordered);
  for (const id of ordered) {
    const owner = node(id)?.type === "vector" ? svgOwnerOf(id) : null;
    if (!owner || owner === targetParent || delSet.has(owner)) continue;
    const ownerNode = node(owner);
    if (ownerNode?.type === "svg" && (ownerNode.children ?? []).length && (ownerNode.children ?? []).every((c) => delSet.has(c))) {
      delSet.add(owner);
    }
  }
  const toDelete = [...delSet].filter((id) => !ancestors(B.board, id).some((a) => delSet.has(a)));
  ops.push({ op: "delete", ids: toDelete });

  if (commit(ops, { label: BOOL_LABELS[op] ?? "Boolean" }) === false) return false;
  select(svgId);
  return true;
}

// =============================================================================================
// Canvas Overlay: crisp screen-space SVG for Vector Edit Mode & Pencil live stroke

const VEC_OV_SKIPS = ["hover", "guides", "drop", "dropFlash", "undoCue", "spacing", "radius", "smart", "inspectHover", "words", "presence", "peers", "following", "nudging", "aiPrompt", "open", "past", "future", "comments", "thread", "draft", "showResolved", "live", "working", "renaming", "leftOpen", "rightOpen", "leftW", "leftTab", "rightTab", "designView", "historyOpen", "historySaving", "showLabels", "scaleFrom", "scaling", "play"];

export function VectorOverlay() {
  const b = useBoard(VEC_OV_SKIPS);
  const ve = b.vecEdit;
  const pencil = b.pencilDraft;
  const canvas = bridge?.canvasEl?.current;
  if (!canvas || (!ve && !pencil)) return null;

  // 1. Live Pencil freehand stroke preview
  if (pencil && pencil.points.length >= 2) {
    const { x: vx, y: vy, z } = b.view;
    const ptsStr = pencil.points.map((p) => `${r2(p.x * z + vx)},${r2(p.y * z + vy)}`).join(" ");
    const p0 = { x: pencil.points[0].x * z + vx, y: pencil.points[0].y * z + vy };
    return html`<svg class="bd-vec-ov" aria-hidden="true">
      <polyline class="bd-vec-pencil" points=${ptsStr} />
      ${pencil.closed && html`<circle class="bd-vec-close-ring" cx=${p0.x} cy=${p0.y} r="6.5" />`}
    </svg>`;
  }

  if (!ve) return null;
  const tr = vecTransform(ve);
  if (!tr) return null;

  const net = ve.net;
  const handles = visibleHandles(ve);

  const segPathD = (seg) => {
    const pts = segmentPoints(net, seg);
    if (!pts) return "";
    const [s0, s1, s2, s3] = pts.map((p) => tr.toScreen(p.x, p.y));
    if (isStraightSegment(seg)) return `M${r2(s0.x)} ${r2(s0.y)} L${r2(s3.x)} ${r2(s3.y)}`;
    return `M${r2(s0.x)} ${r2(s0.y)} C${r2(s1.x)} ${r2(s1.y)} ${r2(s2.x)} ${r2(s2.y)} ${r2(s3.x)} ${r2(s3.y)}`;
  };

  // Rubber-band curve preview in Pen subTool
  let rubberD = null;
  let outHandleLine = null;
  if (ve.subTool === "pen" && ve.activeVert) {
    const av = getVertex(net, ve.activeVert);
    if (av) {
      const aSc = tr.toScreen(av.x, av.y);
      if (ve.outHandle && len(ve.outHandle.x, ve.outHandle.y) > 0.25) {
        const hSc = tr.toScreen(av.x + ve.outHandle.x, av.y + ve.outHandle.y);
        outHandleLine = { ax: aSc.x, ay: aSc.y, hx: hSc.x, hy: hSc.y };
      }
      if (ve.pointerLocal && !b.dragging) {
        const pSc = tr.toScreen(ve.pointerLocal.x, ve.pointerLocal.y);
        if (ve.outHandle && len(ve.outHandle.x, ve.outHandle.y) > 0.25) {
          const c1 = tr.toScreen(av.x + ve.outHandle.x, av.y + ve.outHandle.y);
          rubberD = `M${r2(aSc.x)} ${r2(aSc.y)} C${r2(c1.x)} ${r2(c1.y)} ${r2(pSc.x)} ${r2(pSc.y)} ${r2(pSc.x)} ${r2(pSc.y)}`;
        } else {
          rubberD = `M${r2(aSc.x)} ${r2(aSc.y)} L${r2(pSc.x)} ${r2(pSc.y)}`;
        }
      }
    }
  }

  return html`<svg class="bd-vec-ov" data-vec-mode=${ve.subTool} aria-hidden="true">
    ${ve.snapGuides.map((g, i) => {
      const p1 = tr.toScreen(g.x1, g.y1);
      const p2 = tr.toScreen(g.x2, g.y2);
      return html`<line key=${"sg" + i} class="bd-vec-snap" x1=${p1.x} y1=${p1.y} x2=${p2.x} y2=${p2.y} />`;
    })}
    ${net.segments.map((seg) => {
      const selected = ve.selSegs.has(seg.id);
      const hovered = (ve.hover?.kind === "segment" || ve.hover?.kind === "insert") && ve.hover.segId === seg.id;
      return html`<path key=${"s" + seg.id} class="bd-vec-seg ${selected ? "on" : ""} ${hovered ? "hov" : ""}" d=${segPathD(seg)} />`;
    })}
    ${rubberD && html`<path class="bd-vec-rubber" d=${rubberD} />`}
    ${handles.map((h) => {
      const a = tr.toScreen(h.ax, h.ay);
      const p = tr.toScreen(h.hx, h.hy);
      const hov = ve.hover?.kind === "handle" && ve.hover.segId === h.segId && ve.hover.end === h.end;
      return html`<g key=${`h-${h.segId}-${h.end}`}>
        <line class="bd-vec-hline" x1=${a.x} y1=${a.y} x2=${p.x} y2=${p.y} />
        <rect class="bd-vec-handle ${hov ? "hov" : ""}" x=${p.x - 3.5} y=${p.y - 3.5} width="7" height="7" transform=${`rotate(45 ${p.x} ${p.y})`} />
      </g>`;
    })}
    ${outHandleLine && html`<g>
      <line class="bd-vec-hline" x1=${outHandleLine.ax} y1=${outHandleLine.ay} x2=${outHandleLine.hx} y2=${outHandleLine.hy} />
      <rect class="bd-vec-handle" x=${outHandleLine.hx - 3.5} y=${outHandleLine.hy - 3.5} width="7" height="7" transform=${`rotate(45 ${outHandleLine.hx} ${outHandleLine.hy})`} />
    </g>`}
    ${ve.hover?.kind === "insert" && (() => {
      const p = tr.toScreen(ve.hover.x, ve.hover.y);
      return html`<g class="bd-vec-insert">
        <circle cx=${p.x} cy=${p.y} r="5.5" />
        <path d=${`M${p.x - 2.6} ${p.y} H${p.x + 2.6} M${p.x} ${p.y - 2.6} V${p.y + 2.6}`} />
      </g>`;
    })()}
    ${net.vertices.map((v) => {
      const p = tr.toScreen(v.x, v.y);
      const selected = ve.selVerts.has(v.id);
      const active = ve.activeVert === v.id;
      const hovered = (ve.hover?.kind === "vertex" || ve.hover?.kind === "close" || ve.hover?.kind === "retract") && ve.hover.vid === v.id;
      const closing = ve.hover?.kind === "close" && ve.hover.vid === v.id;
      return html`<g key=${"v" + v.id}>
        ${closing && html`<circle class="bd-vec-close-ring" cx=${p.x} cy=${p.y} r="8" />`}
        <circle class="bd-vec-pt ${selected ? "on" : ""} ${active ? "active" : ""} ${hovered ? "hov" : ""}" cx=${p.x} cy=${p.y} r=${selected || hovered ? 4.5 : 4} />
      </g>`;
    })}
    ${ve.marquee && html`<rect class="bd-vec-marquee" x=${ve.marquee.x} y=${ve.marquee.y} width=${ve.marquee.width} height=${ve.marquee.height} />`}
  </svg>`;
}

// =============================================================================================
// Shape tools (Ellipse O, Line L, Arrow ⇧L, Star) -> native editable SVG + Path layers

const SHAPE_LABEL = { ellipse: "Ellipse", line: "Line", arrow: "Arrow", star: "Star" };

export function createVectorShape(kind, { x, y, width, height, p0, p1, into }) {
  if (!bridge) return null;
  let net;
  let fill = "#d9d9de";
  let stroke = null;
  let strokeWidth = "2";
  let ox = x;
  let oy = y;

  if (kind === "ellipse") {
    const w = Math.max(1, width);
    const h = Math.max(1, height);
    net = shapeToNetwork("ellipse", { cx: String(w / 2), cy: String(h / 2), rx: String(w / 2), ry: String(h / 2) });
  } else if (kind === "star") {
    const w = Math.max(1, width);
    const h = Math.max(1, height);
    const cx = w / 2;
    const cy = h / 2;
    const rx = w / 2;
    const ry = h / 2;
    const pts = [];
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const k = i % 2 === 0 ? 1 : 0.42;
      pts.push(`${r2(cx + Math.cos(a) * rx * k)},${r2(cy + Math.sin(a) * ry * k)}`);
    }
    net = shapeToNetwork("polygon", { points: pts.join(" ") });
  } else if (kind === "line" || kind === "arrow") {
    fill = "none";
    stroke = defaultStrokeColor(into);
    const sx = p0 ? p0.x : x;
    const sy = p0 ? p0.y : y;
    const ex = p1 ? p1.x : x + Math.max(1, width);
    const ey = p1 ? p1.y : y;
    net = createNetwork();
    const v0 = addVertex(net, sx, sy);
    const v1 = addVertex(net, ex, ey);
    addSegment(net, v0.id, v1.id);
    if (kind === "arrow") {
      const ang = Math.atan2(ey - sy, ex - sx);
      const headLen = Math.max(10, Math.min(22, dist(sx, sy, ex, ey) * 0.22));
      const spread = 0.48;
      const vl = addVertex(net, ex - Math.cos(ang - spread) * headLen, ey - Math.sin(ang - spread) * headLen);
      const vr = addVertex(net, ex - Math.cos(ang + spread) * headLen, ey - Math.sin(ang + spread) * headLen);
      addSegment(net, vl.id, v1.id);
      addSegment(net, vr.id, v1.id);
    }
    const nb = networkBounds(net);
    ox = nb.x;
    oy = nb.y;
    for (const v of net.vertices) {
      v.x -= nb.x;
      v.y -= nb.y;
    }
  } else {
    return null;
  }

  const nb = networkBounds(net);
  const vw = Math.max(1, r2(nb.width));
  const vh = Math.max(1, r2(nb.height));
  const d = networkToSvgPath(net);
  const svgId = newId();
  const pathId = newId();
  const svgNode = {
    id: svgId,
    type: "svg",
    name: `${SHAPE_LABEL[kind] ?? "Vector"} ${++vecCounter}`,
    parent: null,
    attrs: { viewBox: `0 0 ${vw} ${vh}` },
    style: { width: `${Math.max(1, round(vw, 1))}px`, height: `${Math.max(1, round(vh, 1))}px`, overflow: "visible", flexShrink: "0" },
    children: [pathId],
  };
  const pathNode = {
    id: pathId,
    type: "vector",
    tag: "path",
    name: "Path",
    parent: svgId,
    attrs: {
      d,
      fill,
      ...(stroke ? { stroke, "stroke-width": strokeWidth, "stroke-linecap": "round", "stroke-linejoin": "round" } : {}),
    },
    style: {},
  };
  if (placeVectorAt(svgNode, pathNode, into, { x: round(ox, 1), y: round(oy, 1) }, `Draw ${SHAPE_LABEL[kind]?.toLowerCase() ?? "shape"}`)) {
    select(svgId);
    return svgId;
  }
  return null;
}

// =============================================================================================
// Contextual Vector Edit Mode Floating Toolbar (replaces normal tool dock while editing a path)

const VEC_TOOLS = [
  { id: "move", icon: "pointer", label: "Move", key: "V" },
  { id: "pen", icon: "penNib", label: "Pen", key: "P" },
  { id: "bend", icon: "bend", label: "Bend", key: "⇧B or ⌘" },
  { id: "bucket", icon: "bucket", label: "Fill", key: "B" },
];

function vecHintFor(ve) {
  if (ve.subTool === "pen") {
    return ve.activeVert
      ? { tag: "Pen", text: "Click for corner · Drag for curve · Click start to close · ↵ Done" }
      : { tag: "Pen", text: "Click edge to insert point · Click point to branch · V Move · ↵ Done" };
  }
  if (ve.subTool === "bend") return { tag: "Bend", text: "Drag any edge to curve · Click a point to toggle smooth/sharp" };
  if (ve.subTool === "bucket") return { tag: "Fill", text: "Click inside the shape to toggle fill on or off" };
  return { tag: "Edit path", text: "Drag points or ◆ handles · ⌘-drag edge to bend · ⇧⌫ delete & heal" };
}

export function VectorDock() {
  const b = useBoard(CANVAS_ONLY);
  const ve = b.vecEdit;
  if (!ve) return null;
  const hint = vecHintFor(ve);
  return html`<div class="bd-dock">
    <div class="bd-dock-hint" role="status" aria-live="polite">
      <span class="bd-hint-tag">${hint.tag}</span>
      <span class="bd-hint-txt">${hint.text}</span>
    </div>
    <div class="bd-tools bd-vec-dock" role="toolbar" aria-label="Vector editing tools">
      ${VEC_TOOLS.map((t) => html`<button class="icon-btn bd-tbtn ${ve.subTool === t.id ? "on" : ""}" data-vec-tool=${t.id} title=${`${t.label} (${t.key})`} aria-pressed=${ve.subTool === t.id}
        onClick=${() => setVecSubTool(t.id)}><${Icon} n=${t.icon} s=${18} w=${1.5} /></button>`)}
      <span class="bd-dock-sep"></span>
      <button class="btn primary sm bd-vec-done" data-vec-done="1" title="Finish editing vector (Enter)" onClick=${() => exitVectorEdit()}>Done</button>
    </div>
  </div>`;
}
