// The board canvas: every artboard drawn as the real HTML and CSS it is, on an endless canvas you
// pan and zoom, with selection, moving, resizing and drawing new layers on top.
import { Component } from "preact";
import { Presence, PresenceBar, agentArtboards, colourOf } from "./board-presence.js";
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { addVariantOps, ancestors, applyOps, cleanAttrs, parseVariantName, variantsOf, copyTree, fontFaceCss, fontFamilies, fontLinks, inFlow, inlineHtml, spacesOf, instanceRootOf, instancesOf, instancesOfSet, isFlex, isGrid, mapCssUrls, newId, parseHtml, pxValue, rootOf, round, scaleOps, sizeWord, vectorFit, vectorTag, vectorTransform, videoSettings } from "./board-core.js";
import { loadMaskFonts, maskActive, maskCss, maskOf, maskRuns, onMaskFonts, styleText } from "./board-core.js";
import { mapSvgImages, propertiesToReset, shaderBoxStyle, svgImageAttrs } from "./board-core.js";
import { CANVAS_ONLY } from "./board-state.js";
import { B, bset, clearNudge, commit, currentPage, flashDrop, node, notify, onBoard, preview, recordSelectionUndo, redrawNow, saving, select, sendLivePresence, setHistoryStepHook, setUndoCue, useBoard, useMeasure } from "./board-state.js";
import { QuickAiOverlay } from "./board-quick-ai.js";
import { html } from "./controls.js";
import { Icon } from "./icons.js";
import { api, fileUrl, toast } from "./store.js";
import { addVariant, openLayerMenu, startTextEdit } from "./board.js";
import { CommentLayer, closeThread, layersIn, startDraft } from "./board-comments.js";
import { GridOverlay, gridAddPlace, gridDrop, gridDropOps, gridManyDrop, inGrid, intoGridStyle, leaveGridOps, patchStyle, resizeInGrid } from "./board-grid.js";
import { ShaderCanvas } from "./board-shaders.js";
import { detachElementEffects, syncElementEffects } from "./board-effects.js";
import { InteractionLines } from "./board-interactions.js";
import { VectorOverlay, createVectorShape, enterVectorEdit, isVectorEditable, openVectorMenu, registerCanvasBridge, startPen, startPencil, vecDblClick, vecPointerDown, vecPointerMove } from "./board-vector.js";

export const canvasEl = { current: null };

export const srcUrl = (src) => (!src ? "" : /^(https?:|data:|blob:|\/api\/assets\/|\/api\/boards\/[^/]+\/assets\/)/i.test(src) ? src : fileUrl(src));

// ---------------------------------------------------------------------------------------------
// Resolution-scaled image mipmaps: keep GPU decode memory tiny on image-heavy boards (like Figma
// files with hundreds of 4K PNGs), and upgrade visible images seamlessly once zooming settles.

const MIP_BUCKETS = [256, 512, 1024, 2048];
const mipRank = (w) => (w === 0 ? Infinity : w);
const neededMip = (px) => MIP_BUCKETS.find((b) => b >= px) ?? 0;
function withMip(url, w) {
  if (!w || !url) return url;
  if (!/^(\/file\?path=|\/api\/assets\/|\/api\/boards\/[^/]+\/assets\/)/i.test(url)) return url;
  if (/\.(svg|gif)(?:[?&]|$)/i.test(url)) return url;
  return `${url}${url.includes("?") ? "&" : "?"}w=${w}`;
}
/**
 * Whether a smaller copy can stand in for a layer's picture without changing how it's laid out: a
 * picture with no size of its own takes the file's (a 512 px copy would shrink it), and so does a
 * background sized `auto`.
 */
function mipSafe(n, kind) {
  const st = n.style ?? {};
  if (kind === "img") return pxValue(st.width) !== undefined && pxValue(st.height) !== undefined && !/^(none|scale-down)$/.test(st.objectFit ?? "");
  const size = (st.backgroundSize ?? "").trim();
  if (!size) return false;
  return size.split(/,(?![^(]*\))/).every((part) => !/^(auto(\s+auto)?)$/.test(part.trim()));
}
/**
 * The longest edge a layer's picture is drawn at, in screen pixels, in a box of `sw` by `sh`: more
 * than the box when it's cropped (object-fit: cover, a 250% background). `aspect` is the file's
 * width over height, once it's known; until then a cropped one is taken to be twice the box.
 */
function drawnEdge(entry, sw, sh) {
  const a = entry.aspect;
  const cover = () => {
    if (!a) return Math.max(sw, sh) * 2;
    const w = Math.max(sw, sh * a);
    return Math.max(w, w / a);
  };
  if (entry.kind === "img") return (entry.fit ?? "fill") === "cover" ? cover() : Math.max(sw, sh);
  let edge = 0;
  for (const part of (entry.size ?? "").split(/,(?![^(]*\))/)) {
    const t = part.trim();
    if (t === "cover") edge = Math.max(edge, cover());
    else if (t === "contain") edge = Math.max(edge, sw, sh);
    else {
      const [x, y] = t.split(/\s+/);
      const len = (v, box) => (!v || v === "auto" ? undefined : v.endsWith("%") ? (parseFloat(v) / 100) * box : parseFloat(v) * (B.view.z || 1));
      let w = len(x, sw), h = len(y, sh);
      if (w === undefined && h === undefined) return Infinity;
      if (w === undefined) w = a ? h * a : h * 2;
      if (h === undefined) h = a ? w / a : w * 2;
      edge = Math.max(edge, w, h);
    }
  }
  return edge || Math.max(sw, sh);
}
function initialMipFor(n) {
  const w = pxValue(n.style?.width) ?? 0;
  const h = pxValue(n.style?.height) ?? 0;
  const maxDim = Math.max(w, h);
  const dpr = typeof devicePixelRatio === "number" ? devicePixelRatio : 2;
  if (maxDim > 0 && maxDim * dpr <= 256) return 256;
  return 512;
}
/** Mounted raster image / background-image layers eligible for progressive mip upgrades. */
const mipNodes = new Map();
let mipUpgradesInFlight = 0;
const mipUpgradeQueue = [];
const pendingMipCommits = [];
let gestureUntil = 0;
let aspectSoon = 0;

function flushMipCommits() {
  if (performance.now() < gestureUntil || !pendingMipCommits.length) return;
  while (pendingMipCommits.length) {
    const job = pendingMipCommits.shift();
    const cur = mipNodes.get(job.id);
    if (cur && cur.el === job.el && cur.el.isConnected && mipRank(job.target) > mipRank(cur.mip)) {
      cur.mip = job.target;
      cur.upgrading = null;
      if (cur.kind === "img") cur.el.src = job.nextUrl;
      else cur.el.style.backgroundImage = mapCssUrls(cur.orig, (u) => withMip(srcUrl(u), job.target));
    }
  }
}

function pumpMipQueue() {
  if (performance.now() < gestureUntil) return;
  flushMipCommits();
  while (mipUpgradesInFlight < 4 && mipUpgradeQueue.length) {
    const job = mipUpgradeQueue.shift();
    if (!job) break;
    const entry = mipNodes.get(job.id);
    if (!entry || entry.el !== job.el || !entry.el.isConnected || mipRank(job.target) <= mipRank(entry.mip)) continue;
    mipUpgradesInFlight++;
    const nextUrl = job.kind === "img" ? withMip(srcUrl(job.orig), job.target) : null;
    const urls = [];
    if (nextUrl) urls.push(nextUrl);
    else mapCssUrls(job.orig, (u) => {
      const m = withMip(srcUrl(u), job.target);
      urls.push(m);
      return m;
    });
    Promise.all(
      urls.map(
        (u) =>
          new Promise((done) => {
            const im = new Image();
            im.decoding = "async";
            im.onload = () => (im.decode ? im.decode().then(done, done) : done());
            im.onerror = done;
            im.src = u;
          }),
      ),
    ).finally(() => {
      mipUpgradesInFlight--;
      // Never mutate DOM inside .bd-world mid-gesture: queue the swap until panning/pinching settles.
      pendingMipCommits.push({ id: job.id, el: job.el, target: job.target, nextUrl });
      if (performance.now() >= gestureUntil) flushMipCommits();
      pumpMipQueue();
    });
  }
}

function upgradeVisibleImages() {
  if (performance.now() < gestureUntil || !canvasEl.current) return;
  flushMipCommits();
  if (!mipNodes.size) return;
  const cr = getCanvasRect();
  if (!cr.width || !cr.height) return;
  const v = B.view;
  const dpr = typeof devicePixelRatio === "number" ? devicePixelRatio : 2;
  for (const [id, entry] of mipNodes) {
    if (entry.mip === 0 || !entry.el.isConnected) continue;
    // Skip images belonging to artboards currently in LOD or virtual placeholder mode.
    if (entry.rootId) {
      const rm = rootModes.get(entry.rootId);
      if (rm === "virtual" || rm === "lod") continue;
    }
    const wb = worldRects.get(id);
    let sx, sy, sw, sh;
    if (wb) {
      sx = wb.x * v.z + v.x;
      sy = wb.y * v.z + v.y;
      sw = wb.width * v.z;
      sh = wb.height * v.z;
    } else {
      const r = entry.el.getBoundingClientRect();
      sx = r.left - cr.left;
      sy = r.top - cr.top;
      sw = r.width;
      sh = r.height;
      // Cache measured world rect so subsequent settle checks avoid re-forcing layout.
      if (sw > 0 && sh > 0 && v.z > 0) {
        worldRects.set(id, { x: (sx - v.x) / v.z, y: (sy - v.y) / v.z, width: sw / v.z, height: sh / v.z });
      }
    }
    if (sw <= 0 || sh <= 0) continue;
    if (sx + sw < -100 || sx > cr.width + 100 || sy + sh < -100 || sy > cr.height + 100) continue;
    if (!entry.aspect) {
      if (entry.kind === "img" && entry.el.naturalWidth && entry.el.naturalHeight) entry.aspect = entry.el.naturalWidth / entry.el.naturalHeight;
      else if (entry.kind === "bg" && !entry.probing && /cover|auto/.test(entry.size ?? "")) {
        // A background's shape isn't readable from its element: the copy already loaded says.
        entry.probing = true;
        let first = "";
        mapCssUrls(entry.orig, (u) => ((first ||= withMip(srcUrl(u), entry.mip)), u));
        const im = new Image();
        im.onload = () => {
          if (im.naturalWidth && im.naturalHeight) entry.aspect = im.naturalWidth / im.naturalHeight;
          clearTimeout(aspectSoon);
          aspectSoon = setTimeout(upgradeVisibleImages, 60);
        };
        im.src = first;
      }
    }
    const target = neededMip(drawnEdge(entry, sw, sh) * dpr);
    if (mipRank(target) <= mipRank(entry.mip)) continue;
    if (entry.upgrading === target) continue;
    entry.upgrading = target;
    mipUpgradeQueue.push({ id, el: entry.el, kind: entry.kind, orig: entry.orig, target });
  }
  pumpMipQueue();
}

// ---------------------------------------------------------------------------------------------
// Where things are (O(1) element index, cached canvas rect, cached world bounds)

const nodeEls = new Map();
function bindEl(id, el) {
  if (el) nodeEls.set(id, el);
  else nodeEls.delete(id);
}

/** The element drawing a layer (O(1) map lookup). */
export const elOf = (id) => {
  const hit = nodeEls.get(id);
  return hit?.isConnected ? hit : null;
};

let canvasRect = null;
function refreshCanvasRect() {
  canvasRect = canvasEl.current?.isConnected ? canvasEl.current.getBoundingClientRect() : null;
  return canvasRect;
}
export function getCanvasRect() {
  return canvasRect ?? refreshCanvasRect() ?? { left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0 };
}

/** World-space boxes & un-transformed border-box sizes cached after layout so pan/zoom/select do zero DOM reads. */
const worldRects = new Map();
const localSizeCache = new Map();
let rootsDirty = true;

function invalidateWorldCache(onlyIds) {
  if (onlyIds) {
    for (const id of onlyIds) {
      worldRects.delete(id);
      localSizeCache.delete(id);
    }
    return;
  }
  worldRects.clear();
  localSizeCache.clear();
  rootsDirty = true;
}

function invalidateWorldCacheForRoots(board, rootSet) {
  if (!board || !rootSet?.size) {
    invalidateWorldCache();
    return;
  }
  for (const id of [...worldRects.keys()]) {
    if (!board.nodes[id] || rootSet.has(rootOf(board, id))) worldRects.delete(id);
  }
  for (const id of [...localSizeCache.keys()]) {
    if (!board.nodes[id] || rootSet.has(rootOf(board, id))) localSizeCache.delete(id);
  }
}

function measureRoots() {
  rootsDirty = false;
  const board = B.board;
  const page = currentPage();
  if (!board || !page || !canvasEl.current) return;
  const cr = refreshCanvasRect();
  const v = shown ?? B.view;
  if (!cr || !cr.width || !v.z) return;
  for (const id of page.children) {
    const n = board.nodes[id];
    if (!n || n.hidden) continue;
    const el = elOf(id);
    if (!el || el.dataset.virtual === "1" || el.dataset.lod === "1") {
      const b = rootBoxOf(board, id);
      if (b) worldRects.set(id, { x: b.x, y: b.y, width: b.width, height: b.height });
      continue;
    }
    const r = el.getBoundingClientRect();
    const box = {
      x: (r.left - cr.left - v.x) / v.z,
      y: (r.top - cr.top - v.y) / v.z,
      width: r.width / v.z,
      height: r.height / v.z,
    };
    worldRects.set(id, box);
    const explicitW = pxValue(n.style?.width) !== undefined;
    const explicitH = pxValue(n.style?.height) !== undefined;
    const hasPendingImg = (!explicitW || !explicitH) && Array.from(el.querySelectorAll("img")).some((im) => !im.complete || im.naturalWidth === 0);
    if (box.width > 0 && box.height > 0 && !hasPendingImg) knownRootBoxes.set(id, { ...box, nodeRef: n });
  }
}

// ---------------------------------------------------------------------------------------------
// Off-screen artboard virtualization + zoomed-out Bitmap LOD (Level of Detail)
//
// Multi-artboard pages with thousands to tens of thousands of layers only keep artboards near the
// viewport live in the DOM:
//   - "virtual": far off-screen artboards collapse to a single placeholder <div> (1 DOM node).
//   - "lod":     on-screen artboards zoomed tiny (<= 320 CSS px on 2x Retina) swap to a cached
//                server-rendered WebP snapshot (1 DOM node + <img>), hydrating seamlessly back to
//                live HTML/CSS DOM as soon as you zoom in, select, click, or an agent edits them.
// Transitions are deferred until gestures settle (with generous viewport & zoom hysteresis) so
// panning and pinching never pay DOM mount/unmount costs mid-frame.

const LOD_LOW_EDGE = 256;
const LOD_LOW_LONG = 768;
const LOD_HIGH_EDGE = 768;
const LOD_HIGH_LONG = 3072;
const LOD_LOW_ENTER_RATIO = 1.15;
const LOD_LOW_LEAVE_RATIO = 1.38;
const LOD_ENTER_RATIO = 1.45;
const LOD_LEAVE_RATIO = 1.75;
const LOD_MAX_ZOOM_ENTER = 0.36;
const LOD_MAX_ZOOM_LEAVE = 0.42;
const LOD_MIN_DESCENDANTS = 12;
const COLD_LIVE_NODE_BUDGET = 3600;
const VIRT_ENTER_PAD = 0.35;
const VIRT_LEAVE_PAD = 0.75;
// In zoomed-out LOD mode each artboard is only 2 DOM nodes, so a generous overscan prevents fast
// trackpad flicks from ever reaching unmounted placeholders.
const VIRT_LOD_ENTER_PAD = 0.85;
const VIRT_LOD_LEAVE_PAD = 1.45;
const MAX_PINNED_LOD_IMAGES = 260;

/** Measured world boxes of root artboards, kept across virtual/LOD transitions. */
const knownRootBoxes = new Map();
/** Two-tier server LOD metadata + client decode status: edge (256 | 768) -> Map<rootId, entry>. */
const lodTiers = new Map([
  [LOD_LOW_EDGE, new Map()],
  [LOD_HIGH_EDGE, new Map()],
]);
const lodSyncedTiers = new Set();
const lodTierGen = new Map([
  [LOD_LOW_EDGE, 0],
  [LOD_HIGH_EDGE, 0],
]);
/** Current display mode per root artboard: "live" | "lod" | "virtual". */
const rootModes = new Map();
/** Active LOD tier edge (256 | 768) per root artboard when in "lod" mode. */
const rootLodEdge = new Map();
/** Roots explicitly pinned live (e.g. double-clicked while in LOD, or targeted by fit()). */
const forceLiveRoots = new Set();
const lodWarmQueue = [];
const lodDecodeQueue = [];
const decodedLodUrls = new Set();
/** Retains decoded Image handles so Blink keeps bitmaps resident for synchronous, flicker-free swaps. */
const decodedLodImages = new Map();
let lodWarmInFlight = 0;
let lodDecodeInFlight = 0;
let lodDecodeFlushSoon = 0;
let lodMetaGen = 0;
let lodMetaSoon = 0;
let virtSoon = 0;
let lastReconcileView = null;
let lastCatchupAt = 0;
let virtListener = null;
let overlayListener = null;
let virtPageKey = "";

const lodEntry = (id, edge) => lodTiers.get(edge)?.get(id);
const boardGlobalsSig = new WeakMap();
function globalsSig(board) {
  if (!board) return "";
  let s = boardGlobalsSig.get(board);
  if (s === undefined) {
    s = JSON.stringify([board.tokens ?? [], board.fonts ?? [], board.shaders ?? []]);
    boardGlobalsSig.set(board, s);
  }
  return s;
}
function sameRootContent(a, b, boardA, boardB) {
  if (a === b) return true;
  if (!a || !b || a.type !== b.type || a.text !== b.text || a.src !== b.src || a.poster !== b.poster || a.svg !== b.svg || a.defs !== b.defs || a.mask !== b.mask || a.shader !== b.shader || a.effects !== b.effects) return false;
  const ac = a.children ?? [], bc = b.children ?? [];
  if (ac.length !== bc.length) return false;
  for (let i = 0; i < ac.length; i++) {
    if (ac[i] !== bc[i]) return false;
    // `applyOps` replaces every ancestor ref down to any edited descendant, so checking direct
    // child object identity catches edits at any depth in O(direct children) while moving the root
    // artboard (`left`/`top` only) keeps all child refs identical!
    if (boardA && boardB && boardA.nodes[ac[i]] !== boardB.nodes[bc[i]]) return false;
  }
  const as = a.style ?? {}, bs = b.style ?? {};
  const ak = Object.keys(as), bk = Object.keys(bs);
  for (const k of ak) if (k !== "left" && k !== "top" && as[k] !== bs[k]) return false;
  for (const k of bk) if (k !== "left" && k !== "top" && as[k] !== bs[k]) return false;
  return true;
}
function entryDisplayUrl(e) {
  if (!e || e.failed) return "";
  if (e.decoded && e.url) return e.url;
  return e.prevUrl || "";
}
function bestDecodedLodUrl(board, id, preferEdge) {
  const first = lodEntry(id, preferEdge);
  const fallbackEdge = preferEdge === LOD_HIGH_EDGE ? LOD_LOW_EDGE : LOD_HIGH_EDGE;
  const fallback = lodEntry(id, fallbackEdge);
  // Prefer fresh decoded tier, then fresh fallback tier, then stale-while-revalidate so dragging,
  // importing, or editing never blanks out untouched artboards while metadata re-validates.
  if (isFreshLod(board, id, first) && first.decoded) return first.url;
  if (isFreshLod(board, id, fallback) && fallback.decoded) return fallback.url;
  return entryDisplayUrl(first) || entryDisplayUrl(fallback);
}

/** Read-only virtualization & LOD telemetry for diagnostics and tests. */
export const virtStats = { active: false, totalRoots: 0, live: 0, lod: 0, virtual: 0, totalNodes: 0, liveNodes: 0 };
if (typeof window !== "undefined") window.__glassineVirt = virtStats;
// For the canvas checks: where the zoomed-out pictures stand (asked for, waiting, made), on demand.
if (typeof window !== "undefined")
  window.__glassineLod = () => ({
    queue: lodWarmQueue.length,
    inFlight: lodWarmInFlight,
    gestureLeft: Math.round(gestureUntil - performance.now()),
    dragging: B.dragging ?? null,
    fitPending: Boolean(B.view?.fitPending),
    z: B.view?.z,
    synced: [...lodSyncedTiers],
    tiers: Object.fromEntries(
      [...lodTiers].map(([edge, m]) => {
        const c = { entries: m.size, ready: 0, warming: 0, failed: 0, stale: 0 };
        for (const [id, e] of m) {
          if (e.ready) c.ready++;
          if (e.warming) c.warming++;
          if (e.failed) c.failed++;
          if (B.board && !isFreshLod(B.board, id, e)) c.stale++;
        }
        return [edge, c];
      }),
    ),
  });

let pageVirtCache = null;
const rootDescCountCache = new WeakMap();
function countSubtree(nodes, id) {
  let n = 0;
  const stack = [id];
  while (stack.length) {
    const cur = nodes[stack.pop()];
    if (!cur || cur.hidden) continue;
    n++;
    if (cur.children) for (let i = 0; i < cur.children.length; i++) stack.push(cur.children[i]);
  }
  return n;
}
function getPageVirtInfo(board, page) {
  const pageId = page?.id ?? "";
  const rootLen = page?.children.length ?? 0;
  const treeVer = B.treeVer;
  if (
    pageVirtCache &&
    pageVirtCache.pageId === pageId &&
    pageVirtCache.treeVer === treeVer &&
    pageVirtCache.rootLen === rootLen
  ) {
    return pageVirtCache;
  }
  // Mid-drag previews only tweak layout/style of existing nodes — reuse the cached subtree count
  // instead of re-walking 16,000+ nodes every drag frame.
  if (B.dragging && pageVirtCache && pageVirtCache.pageId === pageId && pageVirtCache.rootLen === rootLen) {
    return pageVirtCache;
  }
  const descCount = new Map();
  let totalNodes = 0;
  if (board && page) {
    for (const id of page.children) {
      const rn = board.nodes[id];
      let c = rn ? rootDescCountCache.get(rn) : undefined;
      if (c === undefined) {
        c = countSubtree(board.nodes, id);
        if (rn) rootDescCountCache.set(rn, c);
      }
      descCount.set(id, c);
      totalNodes += c;
    }
  }
  // Activate virtualization whenever there are many roots OR enough total layers on the page
  // (e.g. 2 tall Figma pages with 5,000+ layers each).
  const active = rootLen >= 12 || totalNodes >= 1200;
  pageVirtCache = { pageId, treeVer, rootLen, active, totalNodes, descCount };
  return pageVirtCache;
}

/** Exact (or best-known) world box for a root artboard without forcing DOM layout. */
function rootBoxOf(board, id) {
  const n = board?.nodes?.[id];
  if (!n || n.hidden) return null;
  const lx = pxValue(n.style?.left);
  const ty = pxValue(n.style?.top);
  const live = worldRects.get(id);
  const el = nodeEls.get(id);
  if (live && el?.isConnected && el.dataset.virtual !== "1" && el.dataset.lod !== "1") {
    return { x: lx ?? live.x, y: ty ?? live.y, width: live.width, height: live.height, exact: true };
  }
  // When displaying an LOD bitmap, prefer its fresh server-measured dimensions (measured after all
  // fonts & height:auto images decoded) so an LOD image is never squashed by a stale box.
  const wantEdge = rootLodEdge.get(id) ?? LOD_HIGH_EDGE;
  const fallbackEdge = wantEdge === LOD_HIGH_EDGE ? LOD_LOW_EDGE : LOD_HIGH_EDGE;
  const lodFirst = lodEntry(id, wantEdge);
  const lodFallback = lodEntry(id, fallbackEdge);
  const freshLod =
    (isFreshLod(board, id, lodFirst) && lodFirst.ready && lodFirst.width > 0 && lodFirst.height > 0 && lodFirst) ||
    (isFreshLod(board, id, lodFallback) && lodFallback.ready && lodFallback.width > 0 && lodFallback.height > 0 && lodFallback) ||
    null;
  if (freshLod && (rootModes.get(id) === "lod" || el?.dataset.lod === "1")) {
    return { x: lx ?? 0, y: ty ?? 0, width: freshLod.width, height: freshLod.height, exact: true };
  }
  const sw = pxValue(n.style?.width);
  const sh = pxValue(n.style?.height);
  const known = knownRootBoxes.get(id);
  const knownStillValid =
    known &&
    known.width > 0 &&
    known.height > 0 &&
    (sw === undefined || pxValue(known.nodeRef?.style?.width) === sw) &&
    (sh === undefined || pxValue(known.nodeRef?.style?.height) === sh);
  if (knownStillValid) {
    return { x: lx ?? known.x, y: ty ?? known.y, width: known.width, height: known.height, exact: true };
  }
  const lod = freshLod ?? (lodFirst?.width > 0 && lodFirst?.height > 0 ? lodFirst : lodFallback);
  const lodStillValid =
    lod &&
    lod.width > 0 &&
    lod.height > 0 &&
    (sw === undefined || pxValue(lod.nodeRef?.style?.width) === sw) &&
    (sh === undefined || pxValue(lod.nodeRef?.style?.height) === sh);
  if (lodStillValid) {
    return { x: lx ?? 0, y: ty ?? 0, width: lod.width, height: lod.height, exact: true };
  }
  if (sw && sw > 0 && sh && sh > 0) {
    return { x: lx ?? 0, y: ty ?? 0, width: sw, height: sh, exact: true };
  }
  const w = sw && sw > 0 ? sw : 400;
  const h = sh && sh > 0 ? sh : Math.round(w * 1.5);
  return { x: lx ?? 0, y: ty ?? 0, width: w, height: h, exact: false };
}

function resetVirtualization() {
  clearTimeout(lodMetaSoon);
  clearTimeout(virtSoon);
  clearTimeout(lodDecodeFlushSoon);
  lodMetaGen++;
  knownRootBoxes.clear();
  for (const m of lodTiers.values()) m.clear();
  lodSyncedTiers.clear();
  rootModes.clear();
  rootLodEdge.clear();
  forceLiveRoots.clear();
  lodWarmQueue.length = 0;
  lodDecodeQueue.length = 0;
  decodedLodImages.clear();
  lastReconcileView = null;
  pageVirtCache = null;
  virtPageKey = "";
}

function isFreshLod(board, id, entry) {
  if (!entry || entry.failed || B.versionPreview) return false;
  const n = board.nodes[id];
  return Boolean(n && entry.globalsSig === globalsSig(board) && sameRootContent(entry.nodeRef, n, entry.boardRef, board));
}

/** Pre-decode ready LOD WebPs off-DOM so mounting LodRoot never stalls Blink's paint/upload thread. */
function queueLodDecode(entry) {
  if (!entry || !entry.ready || !entry.url || entry.decoded || entry.decoding) return;
  if (decodedLodUrls.has(entry.url)) {
    entry.decoded = true;
    return;
  }
  entry.decoding = true;
  lodDecodeQueue.push(entry);
  pumpLodDecode();
}

function scheduleDecodeFlush() {
  if (lodDecodeFlushSoon) return;
  lodDecodeFlushSoon = setTimeout(() => {
    lodDecodeFlushSoon = 0;
    if (performance.now() >= gestureUntil && !B.dragging) reconcileArtboardModes();
    else {
      clearTimeout(virtSoon);
      virtSoon = setTimeout(() => reconcileArtboardModes(), 190);
    }
  }, 36);
}

function pumpLodDecode() {
  while (lodDecodeInFlight < 4 && lodDecodeQueue.length) {
    const entry = lodDecodeQueue.shift();
    if (!entry || !entry.url || entry.decoded) continue;
    const url = entry.url;
    const gen = lodMetaGen;
    lodDecodeInFlight++;
    const im = new Image();
    im.decoding = "async";
    const finish = (ok) => {
      lodDecodeInFlight--;
      entry.decoding = false;
      if (ok) {
        decodedLodUrls.add(url);
        decodedLodImages.set(url, im);
        if (decodedLodImages.size > MAX_PINNED_LOD_IMAGES) {
          const oldest = decodedLodImages.keys().next().value;
          if (oldest) decodedLodImages.delete(oldest);
        }
        entry.decoded = true;
        if (gen === lodMetaGen) scheduleDecodeFlush();
      }
      pumpLodDecode();
    };
    im.onload = () => (im.decode ? im.decode().then(() => finish(true), () => finish(true)) : finish(true));
    im.onerror = () => finish(false);
    im.src = url;
  }
}

function applyLodMetaItems(snapBoard, edge, items) {
  const map = lodTiers.get(edge);
  if (!map) return false;
  const gSig = globalsSig(snapBoard);
  let updated = false;
  for (const [id, item] of Object.entries(items ?? {})) {
    const n = snapBoard.nodes[id];
    if (!n) continue;
    const prev = map.get(id);
    const sameHash = prev && prev.hash === item.hash;
    const ready = Boolean(item.ready || (sameHash && prev.ready));
    const decoded = Boolean(ready && (decodedLodUrls.has(item.url) || (sameHash && prev.decoded)));
    const prevUrl = decoded ? "" : prev?.decoded && prev.url ? prev.url : prev?.prevUrl || "";
    const next = {
      hash: item.hash,
      url: item.url,
      prevUrl,
      edge,
      width: item.width ?? (sameHash ? prev.width : 0),
      height: item.height ?? (sameHash ? prev.height : 0),
      ready,
      decoded,
      decoding: Boolean(sameHash && prev.decoding && !decoded),
      warming: Boolean(sameHash && prev.warming && !item.ready),
      failed: false,
      nodeRef: n,
      boardRef: snapBoard,
      globalsSig: gSig,
    };
    map.set(id, next);
    if (next.width > 0 && next.height > 0) {
      const prevBox = knownRootBoxes.get(id);
      const curEl = nodeEls.get(id);
      const isLiveDom = Boolean(curEl?.isConnected && curEl.dataset.virtual !== "1" && curEl.dataset.lod !== "1");
      if (!prevBox || (!isLiveDom && next.ready && (Math.abs(prevBox.width - next.width) > 0.5 || Math.abs(prevBox.height - next.height) > 0.5))) {
        knownRootBoxes.set(id, { x: pxValue(n.style?.left) ?? 0, y: pxValue(n.style?.top) ?? 0, width: next.width, height: next.height, nodeRef: n });
        worldRects.delete(id);
        updated = true;
      }
    }
    if (ready && !decoded) queueLodDecode(next);
    if (!sameHash || next.ready !== Boolean(prev?.ready) || next.decoded !== Boolean(prev?.decoded)) updated = true;
  }
  return updated;
}

function syncLodMeta(board, page, edge, force = false) {
  if (!board || !page || !lodTiers.has(edge) || B.versionPreview) return;
  const info = getPageVirtInfo(board, page);
  if (!info.active) return;
  if (!force && lodSyncedTiers.has(edge)) return;
  if (saving()) {
    clearTimeout(lodMetaSoon);
    lodMetaSoon = setTimeout(() => syncLodMeta(B.board, currentPage(), edge, true), 250);
    return;
  }
  const roots = page.children.filter((id) => {
    const n = board.nodes[id];
    if (!n || n.hidden || n.type !== "frame" || (info.descCount.get(id) ?? 0) < LOD_MIN_DESCENDANTS) return false;
    // After a local edit, only re-sync roots whose content or globals actually changed.
    if (force && lodSyncedTiers.has(edge) && isFreshLod(board, id, lodEntry(id, edge))) return false;
    return true;
  });
  if (!roots.length) return;
  lodSyncedTiers.add(edge);
  const pageGen = lodMetaGen;
  const tGen = (lodTierGen.get(edge) ?? 0) + 1;
  lodTierGen.set(edge, tGen);
  const snapBoard = board;
  api("/api/board/lod/meta", { id: board.id, roots, w: edge })
    .then((res) => {
      if (pageGen !== lodMetaGen || lodTierGen.get(edge) !== tGen || !B.board || B.id !== snapBoard.id) return;
      if (applyLodMetaItems(snapBoard, edge, res.items)) {
        if (performance.now() >= gestureUntil && !B.dragging) reconcileArtboardModes();
        else {
          clearTimeout(virtSoon);
          virtSoon = setTimeout(() => reconcileArtboardModes(), 190);
        }
      }
    })
    .catch(() => {
      if (pageGen !== lodMetaGen || lodTierGen.get(edge) !== tGen || !B.board || B.id !== snapBoard.id) return;
      const map = lodTiers.get(edge);
      const gSig = globalsSig(snapBoard);
      for (const id of roots) {
        const n = snapBoard.nodes[id];
        if (!n) continue;
        map?.set(id, { hash: "", url: "", prevUrl: "", edge, width: 0, height: 0, ready: false, decoded: false, decoding: false, warming: false, failed: true, nodeRef: n, globalsSig: gSig });
      }
      reconcileArtboardModes(true);
    });
}

function queueLodWarm(id, edge, entry) {
  if (!entry || entry.ready || entry.warming || entry.failed) return;
  entry.warming = true;
  lodWarmQueue.push({ id, edge });
}

function pumpLodWarm() {
  if (performance.now() < gestureUntil || B.dragging || !B.board) return;
  while (lodWarmInFlight < 1 && lodWarmQueue.length) {
    const snapBoard = B.board;
    const pageGen = lodMetaGen;
    const firstEdge = lodWarmQueue[0]?.edge;
    const limit = firstEdge <= LOD_LOW_EDGE ? 24 : 8;
    const batch = [];
    for (let i = 0; i < lodWarmQueue.length && batch.length < limit; ) {
      if (lodWarmQueue[i].edge !== firstEdge) {
        i++;
        continue;
      }
      const { id } = lodWarmQueue.splice(i, 1)[0];
      const entry = lodEntry(id, firstEdge);
      if (entry && !entry.ready && !entry.failed && isFreshLod(snapBoard, id, entry)) batch.push(id);
    }
    if (!batch.length) continue;
    lodWarmInFlight++;
    api("/api/board/lod/warm", { id: snapBoard.id, roots: batch, w: firstEdge })
      .then((res) => {
        if (pageGen !== lodMetaGen || !B.board || B.id !== snapBoard.id) return;
        const items = res.items ?? {};
        for (const id of batch) {
          const e = lodEntry(id, firstEdge);
          if (e) e.warming = false;
          if (e && !items[id]?.ready) e.failed = true;
        }
        applyLodMetaItems(snapBoard, firstEdge, items);
        if (performance.now() >= gestureUntil && !B.dragging) reconcileArtboardModes();
        else {
          clearTimeout(virtSoon);
          virtSoon = setTimeout(() => reconcileArtboardModes(), 190);
        }
      })
      .catch(() => {
        for (const id of batch) {
          const e = lodEntry(id, firstEdge);
          if (e) (e.warming = false), (e.failed = true);
        }
      })
      .finally(() => {
        lodWarmInFlight--;
        pumpLodWarm();
      });
  }
}

function pinnedRootsFor(board) {
  const pinned = new Set(forceLiveRoots);
  if (!board) return pinned;
  // Don't synchronously hydrate dozens of LOD artboards mid-marquee drag; hydrate cleanly on release.
  if (B.dragging !== "marquee") {
    for (const id of B.sel) if (board.nodes[id]) pinned.add(rootOf(board, id));
  }
  if (B.editing && board.nodes[B.editing]) pinned.add(rootOf(board, B.editing));
  if (B.drop?.into && board.nodes[B.drop.into]) pinned.add(rootOf(board, B.drop.into));
  const anchor = B.draft ?? (B.thread && (B.comments?.threads ?? []).find((t) => t.id === B.thread));
  if (anchor?.artboard && board.nodes[anchor.artboard]) pinned.add(rootOf(board, anchor.artboard));
  if (anchor?.layer && board.nodes[anchor.layer]) pinned.add(rootOf(board, anchor.layer));
  for (const id of agentArtboards().keys()) pinned.add(id);
  return pinned;
}

/**
 * Recompute each root artboard's display mode ("live" | "lod" | "virtual"). Returns true when any
 * root's mode or displayed LOD bitmap state changed (meaning BoardCanvas should re-render).
 *
 * When `lodOnly` is true (mid-pan catchup), never mount heavy new "live" DOM subtrees mid-gesture:
 * approaching artboards enter lightweight "lod" (or stay virtual) until the gesture settles.
 */
function computeRootModes(board, page, view, { lodOnly = false } = {}) {
  const info = getPageVirtInfo(board, page);
  if (!info.active || !board || !page) {
    const had = rootModes.size > 0;
    rootModes.clear();
    Object.assign(virtStats, { active: false, totalRoots: page?.children.length ?? 0, live: page?.children.length ?? 0, lod: 0, virtual: 0, totalNodes: info.totalNodes, liveNodes: info.totalNodes });
    return had;
  }
  const cr = getCanvasRect();
  const W = cr.width || 1440;
  const H = cr.height || 900;
  const dpr = typeof devicePixelRatio === "number" ? devicePixelRatio : 2;
  const pinned = pinnedRootsFor(board);
  const lodZoom = view.z <= LOD_MAX_ZOOM_LEAVE;
  const enterPad = lodZoom ? VIRT_LOD_ENTER_PAD : VIRT_ENTER_PAD;
  const leavePad = lodZoom ? VIRT_LOD_LEAVE_PAD : VIRT_LEAVE_PAD;
  const enterL = -W * enterPad, enterR = W * (1 + enterPad);
  const enterT = -H * enterPad, enterB = H * (1 + enterPad);
  const leaveL = -W * leavePad, leaveR = W * (1 + leavePad);
  const leaveT = -H * leavePad, leaveB = H * (1 + leavePad);

  let changed = false;
  let liveCount = 0, lodCount = 0, virtCount = 0, liveNodes = 0;
  const activeIds = new Set();
  const neededTiers = new Set();
  // On massive boards (> 1.5x live node budget), zoomed-out LOD artboards go straight to LOD
  // silhouettes while their server batches render — never mounting thousands of cold DOM nodes.
  const massive = info.totalNodes > COLD_LIVE_NODE_BUDGET * 1.5;
  const LIVE_NODE_BUDGET = 6000;
  const enforceLiveBudget = info.totalNodes > LIVE_NODE_BUDGET;
  const cx = W / 2;
  const cy = H / 2;

  // Pre-sort roots when enforcing a mid-zoom live-node budget so pinned & viewport-centered artboards
  // hydrate to live DOM first, while peripheral buffer artboards stay crisp Tier-2 LOD.
  let orderedRoots = page.children;
  const rootBoxes = new Map();
  if (enforceLiveBudget) {
    const scored = [];
    for (let i = 0; i < page.children.length; i++) {
      const id = page.children[i];
      const n = board.nodes[id];
      if (!n || n.hidden) continue;
      const box = rootBoxOf(board, id);
      rootBoxes.set(id, box);
      if (pinned.has(id) || n.type !== "frame") {
        scored.push({ id, prio: 0, dist: 0 });
      } else {
        const sx = box.x * view.z + view.x;
        const sy = box.y * view.z + view.y;
        const sw = box.width * view.z;
        const sh = box.height * view.z;
        const inView = sx + sw >= 0 && sx <= W && sy + sh >= 0 && sy <= H;
        const dx = sx + sw / 2 - cx;
        const dy = sy + sh / 2 - cy;
        scored.push({ id, prio: inView ? 1 : 2, dist: dx * dx + dy * dy });
      }
    }
    scored.sort((a, b) => a.prio - b.prio || a.dist - b.dist);
    orderedRoots = scored.map((s) => s.id);
  }

  for (const id of orderedRoots) {
    const n = board.nodes[id];
    if (!n || n.hidden) continue;
    activeIds.add(id);
    const prev = rootModes.get(id);
    const prevEdge = rootLodEdge.get(id);
    const desc = info.descCount.get(id) ?? 1;
    let next = prev ?? "live";
    let nextEdge = prevEdge ?? LOD_HIGH_EDGE;

    if (pinned.has(id) || n.type !== "frame") {
      next = "live";
    } else if (B.dragging && prev) {
      // Never churn DOM mounts/unmounts mid-drag.
      next = prev;
    } else {
      const box = rootBoxes.get(id) ?? rootBoxOf(board, id);
      const sx = box.x * view.z + view.x;
      const sy = box.y * view.z + view.y;
      const sw = box.width * view.z;
      const sh = box.height * view.z;
      const inView = sx + sw >= 0 && sx <= W && sy + sh >= 0 && sy <= H;
      const wasMounted = prev === "live" || prev === "lod";
      const padL = wasMounted ? leaveL : enterL;
      const padR = wasMounted ? leaveR : enterR;
      const padT = wasMounted ? leaveT : enterT;
      const padB = wasMounted ? leaveB : enterB;
      const onScreen = sx + sw >= padL && sx <= padR && sy + sh >= padT && sy <= padB;

      if (!onScreen && (box.exact || massive || liveNodes + desc > COLD_LIVE_NODE_BUDGET)) {
        next = "virtual";
      } else {
        // Two-tier scale- and aspect-aware Bitmap LOD:
        //   - Tier 1 (w=256, maxLong=768): tiny GPU RAM (~0.6 MB/artboard) for Fit & overview zoom
        //     where dozens/hundreds of artboards are visible at once.
        //   - Tier 2 (w=768, maxLong=3072): crisp Retina mid-zoom (~9%–36%) for tall web pages
        //     where ~8–20 artboards are visible.
        const shortEdge = Math.max(1, Math.min(box.width, box.height));
        const longEdge = Math.max(1, Math.max(box.width, box.height));
        const lowScale = Math.min(1, LOD_LOW_EDGE / shortEdge, LOD_LOW_LONG / longEdge);
        const highScale = Math.min(1, LOD_HIGH_EDGE / shortEdge, LOD_HIGH_LONG / longEdge);
        const lowRatio = (view.z * dpr) / lowScale;
        const highRatio = (view.z * dpr) / highScale;
        const maxZ = prev === "lod" ? LOD_MAX_ZOOM_LEAVE : LOD_MAX_ZOOM_ENTER;
        const maxLowRatio = prev === "lod" && prevEdge === LOD_LOW_EDGE ? LOD_LOW_LEAVE_RATIO : LOD_LOW_ENTER_RATIO;
        const maxHighRatio = prev === "lod" ? LOD_LEAVE_RATIO : LOD_ENTER_RATIO;
        const st = n.style ?? {};
        const unclippedOrTransformed =
          st.overflow === "visible" ||
          st.overflowX === "visible" ||
          st.overflowY === "visible" ||
          (st.transform && st.transform !== "none") ||
          (st.rotate && st.rotate !== "none") ||
          (st.scale && st.scale !== "none");
        let wantEdge = 0;
        if (!B.versionPreview && !unclippedOrTransformed && desc >= LOD_MIN_DESCENDANTS && view.z <= maxZ) {
          if (lowRatio <= maxLowRatio) wantEdge = LOD_LOW_EDGE;
          else if (highRatio <= maxHighRatio) wantEdge = LOD_HIGH_EDGE;
        }
        if (wantEdge > 0) {
          nextEdge = wantEdge;
          if (!view.fitPending) neededTiers.add(wantEdge);
          const entry = lodEntry(id, wantEdge);
          const fresh = isFreshLod(board, id, entry);
          const hasAnyDecoded = Boolean(bestDecodedLodUrl(board, id, wantEdge));
          if (fresh) {
            if (entry.ready) {
              if (!entry.decoded) queueLodDecode(entry);
              next = hasAnyDecoded || prev === "lod" || massive || liveNodes + desc > COLD_LIVE_NODE_BUDGET ? "lod" : "live";
            } else {
              queueLodWarm(id, wantEdge, entry);
              // Keep existing decoded tier or LOD silhouette on massive boards / mid-pan;
              // small boards stay live while first LOD warms so there's zero blank flash.
              next = hasAnyDecoded || massive || prev === "lod" || lodOnly || liveNodes + desc > COLD_LIVE_NODE_BUDGET ? "lod" : "live";
            }
          } else if (hasAnyDecoded || massive || prev === "lod" || lodOnly || liveNodes + desc > COLD_LIVE_NODE_BUDGET) {
            next = "lod";
          } else {
            next = "live";
          }
        } else if (lodOnly && prev !== "live" && desc >= LOD_MIN_DESCENDANTS) {
          // Mid-pan catchup: never mount a heavy live DOM tree while fingers are moving — show the
          // cached LOD bitmap (or silhouette) immediately and hydrate cleanly when pan settles.
          nextEdge = LOD_HIGH_EDGE;
          const eHi = lodEntry(id, LOD_HIGH_EDGE);
          const eLo = lodEntry(id, LOD_LOW_EDGE);
          if (eHi?.ready && !eHi.decoded) queueLodDecode(eHi);
          else if (eLo?.ready && !eLo.decoded) queueLodDecode(eLo);
          next = "lod";
        } else if (
          enforceLiveBudget &&
          !B.versionPreview &&
          !unclippedOrTransformed &&
          desc >= LOD_MIN_DESCENDANTS &&
          ((!inView && liveNodes + desc > LIVE_NODE_BUDGET / 2) || (liveCount > 0 && liveNodes + desc > LIVE_NODE_BUDGET))
        ) {
          // Keep peripheral/overflow roots in crisp Tier-2 LOD while viewport-centered artboards stay live.
          nextEdge = LOD_HIGH_EDGE;
          if (!view.fitPending) neededTiers.add(LOD_HIGH_EDGE);
          const eHi = lodEntry(id, LOD_HIGH_EDGE);
          if (eHi && isFreshLod(board, id, eHi)) {
            if (eHi.ready) {
              if (!eHi.decoded) queueLodDecode(eHi);
            } else {
              queueLodWarm(id, LOD_HIGH_EDGE, eHi);
            }
          }
          const eLo = lodEntry(id, LOD_LOW_EDGE);
          if (eLo?.ready && !eLo.decoded) queueLodDecode(eLo);
          next = "lod";
        } else {
          next = "live";
        }
      }
    }

    if (next === "live") {
      liveCount++;
      liveNodes += desc;
    } else if (next === "lod") {
      lodCount++;
      rootLodEdge.set(id, nextEdge);
    } else {
      virtCount++;
    }

    const lodReadyKey = next === "lod" ? bestDecodedLodUrl(board, id, nextEdge) : "";
    const prevKey = rootModes.get(`lod:${id}`);
    if (prev !== next || prevKey !== lodReadyKey) {
      rootModes.set(id, next);
      rootModes.set(`lod:${id}`, lodReadyKey);
      changed = true;
    }
  }

  for (const k of [...rootModes.keys()]) {
    if (k.startsWith("lod:")) {
      if (!activeIds.has(k.slice(4))) {
        rootModes.delete(k);
        changed = true;
      }
    } else if (!activeIds.has(k)) {
      rootModes.delete(k);
      rootLodEdge.delete(k);
      changed = true;
    }
  }

  for (const edge of neededTiers) {
    if (!lodSyncedTiers.has(edge)) syncLodMeta(board, page, edge);
  }

  lastReconcileView = { x: view.x, y: view.y, z: view.z };
  Object.assign(virtStats, { active: true, totalRoots: activeIds.size, live: liveCount, lod: lodCount, virtual: virtCount, totalNodes: info.totalNodes, liveNodes });
  if (lodWarmQueue.length && !lodWarmInFlight) {
    if (performance.now() >= gestureUntil && !B.dragging) pumpLodWarm();
    else {
      clearTimeout(virtSoon);
      virtSoon = setTimeout(() => reconcileArtboardModes(), 190);
    }
  }
  return changed;
}

let virtModeAlreadyComputed = false;
function reconcileArtboardModes(force = false, opts = {}) {
  if (!force && (B.dragging || performance.now() < gestureUntil)) return;
  const page = currentPage();
  if (!B.board || !page) return;
  const changed = computeRootModes(B.board, page, B.view, opts);
  if (!opts.lodOnly) pumpLodWarm();
  if (changed) {
    virtModeAlreadyComputed = true;
    virtListener?.();
  }
}

/** Force the root artboards of `ids` into live DOM (e.g. double-click on LOD or zoom-to-selection). */
function ensureLiveRoots(ids) {
  if (!B.board || !ids?.length) return false;
  let added = false;
  for (const id of ids) {
    if (!B.board.nodes[id]) continue;
    const r = rootOf(B.board, id);
    if (!forceLiveRoots.has(r)) {
      forceLiveRoots.add(r);
      added = true;
    }
  }
  if (added) reconcileArtboardModes(true);
  return added;
}

/** A screen point (client px) on the canvas, in board units. */
export function toWorld(clientX, clientY) {
  const r = getCanvasRect();
  const { x, y, z } = B.view;
  return { x: (clientX - r.left - x) / z, y: (clientY - r.top - y) / z };
}

/** A drag moves more than what's dragged (what's inside it, what flows after it): once it ends, every box is measured again. */
let wasDragging = false;
function afterDrag() {
  if (wasDragging && !B.dragging) invalidateWorldCache();
  wasDragging = Boolean(B.dragging);
}

/** Active GPU shift-drag world boxes (id -> { x, y, width, height }) so drag reads zero DOM layout. */
const dragShiftBoxes = new Map();
/** Cached cumulative 2x2 linear matrices keyed by board.nodes reference so pan/zoom/hover do zero getComputedStyle. */
const IDENTITY_MAT = Object.freeze({ a: 1, b: 0, c: 0, d: 1 });
let matrixCacheNodes = null;
const worldMatrixCache = new Map();

/** A layer's box in board units (as drawn), or null if it isn't drawn. */
export function worldBox(id) {
  afterDrag();
  if (dragShiftBoxes.size) {
    const sb = dragShiftBoxes.get(id);
    if (sb) return sb;
  }
  const n = node(id);
  const el = elOf(id);
  if (n && !n.parent && (!el || el.dataset.virtual === "1" || el.dataset.lod === "1")) {
    const rb = rootBoxOf(B.board, id);
    return rb ? { x: rb.x, y: rb.y, width: rb.width, height: rb.height } : null;
  }
  if ((!B.dragging || (dragShiftBoxes.size > 0 && !isUnderShiftDrag(id))) && B.editing !== id) {
    const cached = worldRects.get(id);
    if (cached) return cached;
  }
  if (!el) return null;
  const r = el.getBoundingClientRect();
  const c = getCanvasRect();
  const { x, y, z } = B.view;
  const box = { x: (r.left - c.left - x) / z, y: (r.top - c.top - y) / z, width: r.width / z, height: r.height / z };
  if (!B.dragging && B.editing !== id) worldRects.set(id, box);
  return box;
}

function isUnderShiftDrag(id) {
  let cur = id;
  while (cur) {
    if (dragShiftBoxes.has(cur)) return true;
    cur = node(cur)?.parent ?? null;
  }
  return false;
}

useMeasure((id) => worldBox(id));

/** A layer's box on screen, relative to the canvas. */
export function screenBox(id) {
  afterDrag();
  if (dragShiftBoxes.size) {
    const sb = dragShiftBoxes.get(id);
    if (sb) {
      const { x, y, z } = B.view;
      return { x: sb.x * z + x, y: sb.y * z + y, width: sb.width * z, height: sb.height * z };
    }
  }
  const n = node(id);
  const el = elOf(id);
  if (n && !n.parent && (!el || el.dataset.virtual === "1" || el.dataset.lod === "1")) {
    const rb = rootBoxOf(B.board, id);
    if (!rb) return null;
    const { x, y, z } = B.view;
    return { x: rb.x * z + x, y: rb.y * z + y, width: rb.width * z, height: rb.height * z };
  }
  if ((!B.dragging || (dragShiftBoxes.size > 0 && !isUnderShiftDrag(id))) && B.editing !== id) {
    const wb = worldRects.get(id);
    if (wb) {
      const { x, y, z } = B.view;
      return { x: wb.x * z + x, y: wb.y * z + y, width: wb.width * z, height: wb.height * z };
    }
  }
  if (!el) return null;
  const r = el.getBoundingClientRect();
  const c = getCanvasRect();
  const box = { x: r.left - c.left, y: r.top - c.top, width: r.width, height: r.height };
  if (!B.dragging && B.editing !== id) {
    const { x, y, z } = B.view;
    worldRects.set(id, { x: (box.x - x) / z, y: (box.y - y) / z, width: box.width / z, height: box.height / z });
  }
  return box;
}

// ---------------------------------------------------------------------------------------------
// 2D affine transform & Oriented Bounding Box (OBB) geometry: keeps selection outlines, resize
// handles, cursors, corner radii, resizing, scaling, and nested dragging exact at ANY rotation,
// flip, CSS scale, skew, transform-origin, or rotated ancestor chain.

function parseCssRotateDeg(raw) {
  if (!raw || raw === "none") return 0;
  const m = /(-?[\d.]+)(deg|rad|grad|turn)\b/i.exec(raw);
  if (!m) return 0;
  const v = Number(m[1]);
  if (!Number.isFinite(v)) return 0;
  const u = m[2].toLowerCase();
  if (u === "rad") return (v * 180) / Math.PI;
  if (u === "turn") return v * 360;
  if (u === "grad") return v * 0.9;
  return v;
}

/** Pure 2×2 linear matrix (rotation, flip, scale, skew — zero translation) of one DOM element. */
function elementLinearMatrix(el) {
  if (!el) return new DOMMatrix();
  const cs = getComputedStyle(el);
  let m = new DOMMatrix();
  if (cs.rotate && cs.rotate !== "none") {
    const deg = parseCssRotateDeg(cs.rotate);
    if (deg) m = m.rotate(deg);
  }
  if (cs.scale && cs.scale !== "none") {
    const parts = cs.scale.trim().split(/\s+/).map(Number);
    if (Number.isFinite(parts[0])) m = m.scale(parts[0], Number.isFinite(parts[1]) ? parts[1] : parts[0]);
  }
  if (cs.transform && cs.transform !== "none") {
    try {
      const t = new DOMMatrix(cs.transform);
      m = m.multiply(new DOMMatrix([t.a, t.b, t.c, t.d, 0, 0]));
    } catch {}
  }
  return m;
}

function isIdentityLinear(m) {
  return Math.abs(m.a - 1) < 1e-4 && Math.abs(m.b) < 1e-4 && Math.abs(m.c) < 1e-4 && Math.abs(m.d - 1) < 1e-4;
}

function invertLinear(m) {
  const det = m.a * m.d - m.b * m.c;
  if (Math.abs(det) < 1e-6) return new DOMMatrix();
  return new DOMMatrix([m.d / det, -m.b / det, -m.c / det, m.a / det, 0, 0]);
}

function nodeStyleLinearMatrix(n) {
  let m = new DOMMatrix();
  if (!n?.style) return m;
  if (n.style.rotate && n.style.rotate !== "none") {
    const deg = parseCssRotateDeg(n.style.rotate);
    if (deg) m = m.rotate(deg);
  }
  if (n.style.scale && n.style.scale !== "none") {
    const parts = n.style.scale.trim().split(/\s+/).map(Number);
    if (Number.isFinite(parts[0])) m = m.scale(parts[0], Number.isFinite(parts[1]) ? parts[1] : parts[0]);
  }
  if (n.style.transform && n.style.transform !== "none") {
    try {
      const dm = new DOMMatrix(n.style.transform);
      m = m.multiply(new DOMMatrix([dm.a, dm.b, dm.c, dm.d, 0, 0]));
    } catch {}
  }
  return m;
}

function hasStyleLinearTransform(n) {
  const st = n?.style;
  if (!st) return false;
  return Boolean(
    (st.transform && st.transform !== "none") ||
    (st.rotate && st.rotate !== "none") ||
    (st.scale && st.scale !== "none"),
  );
}

/** Cumulative 2×2 linear matrix from `.bd-world` down to `id` (inclusive), cached per board.nodes ref. */
export function worldMatrixOf(id) {
  const nodes = B.board?.nodes;
  if (nodes !== matrixCacheNodes) {
    matrixCacheNodes = nodes;
    worldMatrixCache.clear();
  }
  const hit = worldMatrixCache.get(id);
  if (hit) return hit;
  const n = nodes?.[id];
  if (!n || n.type === "vector") return IDENTITY_MAT;
  const chain = [];
  let cur = id;
  let anyXform = false;
  while (cur) {
    const cn = nodes[cur];
    if (!cn) break;
    chain.push(cur);
    if (hasStyleLinearTransform(cn)) anyXform = true;
    cur = cn.parent ?? null;
  }
  if (!anyXform) {
    for (let i = 0; i < chain.length; i++) worldMatrixCache.set(chain[i], IDENTITY_MAT);
    return IDENTITY_MAT;
  }
  chain.reverse();
  let m = new DOMMatrix();
  for (const cid of chain) {
    const cn = nodes[cid];
    if (!hasStyleLinearTransform(cn)) continue;
    const el = elOf(cid);
    const lm = !dragShiftBoxes.has(cid) && el && el.dataset.lod !== "1" && el.dataset.virtual !== "1" ? elementLinearMatrix(el) : nodeStyleLinearMatrix(cn);
    if (!isIdentityLinear(lm)) m = m.multiply(lm);
  }
  const out = isIdentityLinear(m) ? IDENTITY_MAT : m;
  worldMatrixCache.set(id, out);
  return out;
}

/** Cumulative 2×2 linear matrix of `id`'s parent chain (identity for root artboards). */
export function parentMatrixOf(id) {
  const p = node(id)?.parent ?? null;
  return p ? worldMatrixOf(p) : new DOMMatrix();
}

/** Own 2×2 linear matrix of `id` relative to its parent. */
function ownMatrixOf(id) {
  const el = elOf(id);
  if (el && el.dataset.lod !== "1" && el.dataset.virtual !== "1") return elementLinearMatrix(el);
  return nodeStyleLinearMatrix(node(id));
}

/** Resolve CSS `transform-origin` into `(w, h) => { ox, oy }` in local CSS px. */
function transformOriginEval(n) {
  const raw = (n?.style?.transformOrigin ?? "").trim();
  if (!raw) return (w, h) => ({ ox: w * 0.5, oy: h * 0.5 });
  const parts = raw.split(/\s+/);
  const parseAxis = (tok, axis) => {
    if (!tok) return (size) => size * 0.5;
    const t = tok.toLowerCase();
    if (t === "center") return (size) => size * 0.5;
    if ((axis === "x" && t === "left") || (axis === "y" && t === "top")) return () => 0;
    if ((axis === "x" && t === "right") || (axis === "y" && t === "bottom")) return (size) => size;
    if (t.endsWith("%")) {
      const f = parseFloat(t) / 100;
      return Number.isFinite(f) ? (size) => size * f : (size) => size * 0.5;
    }
    const v = parseFloat(t);
    return Number.isFinite(v) ? () => v : (size) => size * 0.5;
  };
  let tx = parts[0], ty = parts[1];
  if (parts.length === 1 && /^(top|bottom)$/i.test(tx)) {
    ty = tx;
    tx = "center";
  } else if (parts.length >= 2 && (/^(top|bottom)$/i.test(tx) || /^(left|right)$/i.test(ty))) {
    [tx, ty] = [ty, tx];
  }
  const ex = parseAxis(tx, "x");
  const ey = parseAxis(ty, "y");
  return (w, h) => ({ ox: ex(w), oy: ey(h) });
}

/** True un-transformed CSS border-box size `{ width, height }` in board units (cached per layout, zero reflow on pinch/select). */
export function localSize(id) {
  const n = node(id);
  if (!n) return null;
  if (n.type === "vector") {
    const wb = worldBox(id);
    return wb ? { width: wb.width, height: wb.height } : null;
  }
  const canCache = (!B.dragging || (dragShiftBoxes.size > 0 && !isUnderShiftDrag(id))) && B.editing !== id;
  if (canCache) {
    const hit = localSizeCache.get(id);
    if (hit) return hit;
  }
  let res = null;
  const el = elOf(id);
  if (el && el.dataset.lod !== "1" && el.dataset.virtual !== "1") {
    if (el instanceof HTMLElement && (el.offsetWidth > 0 || el.offsetHeight > 0)) {
      res = { width: el.offsetWidth, height: el.offsetHeight };
    } else {
      const cs = getComputedStyle(el);
      const w = parseFloat(cs.width);
      const h = parseFloat(cs.height);
      if (Number.isFinite(w) && Number.isFinite(h) && (w > 0 || h > 0)) res = { width: w, height: h };
    }
  }
  if (!res) {
    const wb = worldBox(id);
    if (!wb) return null;
    res = {
      width: pxValue(n.style.width) ?? wb.width,
      height: pxValue(n.style.height) ?? wb.height,
    };
  }
  if (canCache) localSizeCache.set(id, res);
  return res;
}

/** Oriented Bounding Box (OBB) of a layer on screen (relative to canvas top-left). */
export function screenOBB(id) {
  const aabb = screenBox(id);
  if (!aabb) return null;
  const n = node(id);
  const z = B.view.z;
  const cx = aabb.x + aabb.width / 2;
  const cy = aabb.y + aabb.height / 2;
  if (!n || n.type === "vector") {
    return {
      aabb,
      cx,
      cy,
      lw: aabb.width / z,
      lh: aabb.height / z,
      matrix: new DOMMatrix(),
      isAxisAligned: true,
      screenPt: (u, v) => ({ x: aabb.x + u * z, y: aabb.y + v * z }),
    };
  }
  const m = worldMatrixOf(id);
  if (isIdentityLinear(m)) {
    return {
      aabb,
      cx,
      cy,
      lw: aabb.width / z,
      lh: aabb.height / z,
      matrix: m,
      isAxisAligned: true,
      screenPt: (u, v) => ({ x: aabb.x + u * z, y: aabb.y + v * z }),
    };
  }
  const sz = localSize(id);
  const lw = sz?.width ?? aabb.width / z;
  const lh = sz?.height ?? aabb.height / z;
  return {
    aabb,
    cx,
    cy,
    lw,
    lh,
    matrix: m,
    isAxisAligned: false,
    screenPt: (u, v) => {
      const du = u - lw / 2;
      const dv = v - lh / 2;
      return {
        x: cx + (m.a * du + m.c * dv) * z,
        y: cy + (m.b * du + m.d * dv) * z,
      };
    },
  };
}

/** CSS style for drawing an oriented outline box matching `obb` with constant 1px stroke weight even under CSS scale. */
function obbBoxStyle(obb) {
  if (!obb) return null;
  if (obb.isAxisAligned) {
    const r = obb.aabb;
    return { left: r.x + "px", top: r.y + "px", width: r.width + "px", height: r.height + "px" };
  }
  const m = obb.matrix;
  const z = B.view.z;
  const sx = Math.hypot(m.a, m.b);
  const sy = Math.hypot(m.c, m.d);
  if (sx < 1e-4 || sy < 1e-4) {
    const r = obb.aabb;
    return { left: r.x + "px", top: r.y + "px", width: r.width + "px", height: r.height + "px" };
  }
  const w = obb.lw * sx * z;
  const h = obb.lh * sy * z;
  return {
    left: obb.cx - w / 2 + "px",
    top: obb.cy - h / 2 + "px",
    width: w + "px",
    height: h + "px",
    transform: `matrix(${m.a / sx}, ${m.b / sx}, ${m.c / sy}, ${m.d / sy}, 0, 0)`,
    transformOrigin: "50% 50%",
  };
}

/**
 * Glide the view to another place and zoom, as a Mac app does for its zoom commands (a quick
 * ease-out). Scrolling and pinching move it directly.
 */
let glide = 0;
/** The zoom a glide is zooming out to, while it does (see the camera). */
let gliding = null;
function setView(to, animate, ms = 220) {
  cancelAnimationFrame(glide);
  gliding = null;
  if (!animate) return bset({ view: to });
  const from = { ...B.view };
  const t0 = performance.now();
  // Zooming out: drawn at the zoom it ends at from the start, so the glide only scales a picture
  // that's sharp when it lands (zooming in, it's drawn sharp again as it goes; see the camera).
  if (to.z < from.z) {
    drawAtZoom(to);
    gliding = to.z;
    applyView();
  }
  const step = (now) => {
    const t = Math.min(1, (now - t0) / ms);
    // A quick ease-out for the zoom commands; a longer glide (following an agent) eases in and out.
    const k = ms > 300 ? (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2) : 1 - (1 - t) ** 3;
    const z = from.z * (to.z / from.z) ** k;
    // The point under the middle of the canvas travels in a straight line while the zoom changes evenly.
    const c = getCanvasRect();
    const mid = (v) => ({ x: (c.width / 2 - v.x) / v.z, y: (c.height / 2 - v.y) / v.z });
    const a = mid(from);
    const b = mid(to);
    const m = { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
    bset({ view: t < 1 ? { z, x: c.width / 2 - m.x * z, y: c.height / 2 - m.y * z } : { x: to.x, y: to.y, z: to.z } });
    if (t < 1) glide = requestAnimationFrame(step);
    else (glide = 0), (gliding = null);
  };
  glide = requestAnimationFrame(step);
}

// ---------------------------------------------------------------------------------------------
// The camera: how the view reaches the screen
//
// The world (every artboard, as HTML) is drawn centered around the viewport center at a zoom of
// its own (`translate(cx, cy) scale(z) translate(-wx, -wy)`), keeping transformed coordinates near
// (0, 0) so even 256,000% zoom on a 100,000px artboard never hits fixed-point overflow.
// During a pan or pinch, .bd-camera carries the delta transform cheaply; when zooming stops,
// sharpen() commits the exact zoom to .bd-world and resets .bd-camera to `transform: none` so text
// and vectors render natively at full resolution without compositing-scale capping.

/** Zoom range: 0.2% (fits 200,000px Figma arenas) up to 256,000% (razor-sharp vectors & text). */
const MIN_ZOOM = 0.002;
const MAX_ZOOM = 2560;

/** The camera, world, pixel grid, and GPU-translated overlay elements. */
const cam = { el: null, world: null, grid: null, overlay: null, hoverEl: null };
/** The view .bd-world is currently drawn at. */
let drawn = null;
/** The view last put on screen. */
let shown = null;
/** The view Overlay() last rendered at (for zero-render pure-pan GPU translate3d & pinch DOM sync). */
let overlayDrawnView = null;
let overlayPanTimer = 0;
let overlayZoomSnap = null;
let zoomGestureActive = false;
let sharpenSoon = 0;
let tokensCacheRef = null;
let tokensCacheObj = {};
/** How far .bd-camera scales the drawn world mid-pinch before re-rasterizing .bd-world. */
const SOFTEST = 4.0;
const SMALLEST = 0.25;
const px = (v) => Math.round(v * (typeof devicePixelRatio === "number" ? devicePixelRatio : 1)) / (typeof devicePixelRatio === "number" ? devicePixelRatio : 1);

function updatePixelGrid(v) {
  const g = cam.grid;
  if (!g) return;
  if (v.z < 8) {
    if (g.style.display !== "none") g.style.display = "none";
    return;
  }
  g.style.display = "block";
  g.style.backgroundSize = `${v.z}px ${v.z}px`;
  g.style.backgroundPosition = `${((v.x % v.z) + v.z) % v.z}px ${((v.y % v.z) + v.z) % v.z}px`;
  g.style.opacity = String(Math.min(1, (v.z - 8) / 8));
}

/** Draw the world at view `v`'s exact zoom, .bd-camera carrying only the delta. */
function drawAtZoom(v) {
  if (!cam.world) return;
  const cr = getCanvasRect();
  const cx = Math.round(cr.width / 2);
  const cy = Math.round(cr.height / 2);
  const wx = (cx - v.x) / (v.z || 1);
  const wy = (cy - v.y) / (v.z || 1);
  // Center the world around the viewport at extreme zooms or on wide/tall boards (> 8,000px away
  // from origin) so coordinates stay near (0, 0) and never hit Blink's 20,480px cull rect or
  // 32-bit fixed-point LayoutUnit overflow.
  const centered = v.z < 0.5 || v.z > 64 || Math.abs(v.x) > 8000 || Math.abs(v.y) > 8000 || Math.abs(wx) > 8000 || Math.abs(wy) > 8000;
  if (centered) {
    drawn = { x: v.x, y: v.y, z: v.z, huge: true };
    cam.world.style.transform = `translate(${cx}px, ${cy}px) scale(${v.z}) translate(${-wx}px, ${-wy}px)`;
  } else {
    // Sub-pixel remainder stays on .bd-world so .bd-camera translates by whole screen pixels.
    drawn = { x: v.x - px(v.x), y: v.y - px(v.y), z: v.z, huge: false };
    cam.world.style.transform = `translate(${drawn.x}px, ${drawn.y}px) scale(${drawn.z})`;
  }
  shown = null;
}

/** Put the view on screen: the camera moved and scaled over the world as drawn. */
export function applyView() {
  if (!cam.el?.isConnected || !cam.world) return false;
  const v = B.view;
  if (shown && shown.x === v.x && shown.y === v.y && shown.z === v.z && drawn) return false;
  let s = drawn ? v.z / drawn.z : 0;
  const tx0 = drawn ? v.x - s * drawn.x : 0;
  const ty0 = drawn ? v.y - s * drawn.y : 0;
  const extreme = v.z > 64 || Math.abs(v.x) > 500_000 || Math.abs(v.y) > 500_000;
  const drifted = drawn?.huge && (Math.abs(tx0) > 16000 || Math.abs(ty0) > 16000 || (s !== 1 && (Math.abs(tx0 / (v.z || 1)) > 14000 || Math.abs(ty0 / (v.z || 1)) > 14000)));
  // A glide zooming out to where it's drawn already only grows sharper on the way.
  if (!drawn || (s > SOFTEST && drawn.z !== gliding) || s < SMALLEST || (extreme && !drawn.huge) || drifted) {
    drawAtZoom(v);
    s = 1;
  }
  shown = { x: v.x, y: v.y, z: v.z };
  const tx = v.x - s * drawn.x;
  const ty = v.y - s * drawn.y;
  gestureUntil = performance.now() + 180;
  // Keep .bd-camera GPU-promoted via translate3d without toggling will-change: transform (toggling
  // will-change on macOS Electron/Metal tears down and recreates the composited layer on pinch
  // start/stop, causing a 1-frame flash).
  cam.el.style.transform = `translate3d(${tx}px, ${ty}px, 0) scale(${s})`;
  updatePixelGrid(v);
  clearTimeout(sharpenSoon);
  clearTimeout(virtSoon);
  // Only re-rasterize .bd-world when the zoom actually changed (s !== 1), never after a pure pan.
  if (s !== 1) {
    zoomGestureActive = true;
    sharpenSoon = setTimeout(sharpen, 150);
  } else {
    sharpenSoon = setTimeout(() => {
      upgradeVisibleImages();
      // Glass that was off screen when the zoom settled, or a jump straight to this zoom.
      globalThis.BoardEffects?.onZoomSettled?.(B.view.z);
      if (B.id && picking() && pointer && !B.dragging) hoverAt(pointer.x, pointer.y, cmdDown);
    }, 220);
  }
  if (virtStats.active) {
    // Reconcile virtual/LOD artboards after the gesture settles; during a long continuous pan,
    // only hydrate lightweight LOD bitmaps (never mounting heavy live DOM trees mid-gesture, and
    // never reconciling mid-pinch so zooming stays locked at 60–120fps on the GPU compositor).
    virtSoon = setTimeout(() => reconcileArtboardModes(), 190);
    if (lastReconcileView && !B.dragging && s === 1) {
      const cr = getCanvasRect();
      const span = Math.min(cr.width || 900, cr.height || 600);
      const movedFar = Math.hypot(v.x - lastReconcileView.x, v.y - lastReconcileView.y) > span * 0.35;
      if (movedFar && performance.now() - lastCatchupAt > 140) {
        lastCatchupAt = performance.now();
        reconcileArtboardModes(true, { lodOnly: true });
      }
    }
  }
  return true;
}

/**
 * Pure-pan GPU fast path: translates .bd-camera and .bd-overlay directly via translate3d without
 * triggering Preact Overlay re-renders, DOM layout, or style recalculations on every wheel tick.
 * Falls back to normal `notify(["view"])` when crossing the label overscan margin or on settle.
 */
function panViewFast(nx, ny) {
  B.view = { x: nx, y: ny, z: B.view.z };
  applyView();
  const ov = cam.overlay;
  const presEl = B.peers?.length ? canvasEl.current?.querySelector(".bd-presence") : null;
  const canShiftOverlay =
    ov?.isConnected &&
    overlayDrawnView &&
    overlayDrawnView.z === B.view.z &&
    !B.vecEdit &&
    !B.pencilDraft &&
    !B.following &&
    !B.aiPrompt &&
    Math.abs(nx - overlayDrawnView.x) < 560 &&
    Math.abs(ny - overlayDrawnView.y) < 560;
  if (canShiftOverlay) {
    const tf = `translate3d(${nx - overlayDrawnView.x}px, ${ny - overlayDrawnView.y}px, 0)`;
    ov.style.transform = tf;
    if (cam.hoverEl?.isConnected) cam.hoverEl.style.transform = tf;
    if (presEl?.isConnected) presEl.style.transform = tf;
    clearTimeout(overlayPanTimer);
    overlayPanTimer = setTimeout(() => {
      overlayPanTimer = 0;
      if (cam.overlay?.isConnected) cam.overlay.style.transform = "";
      if (cam.hoverEl?.isConnected) cam.hoverEl.style.transform = "";
      const pe = canvasEl.current?.querySelector(".bd-presence");
      if (pe) pe.style.transform = "";
      overlayListener?.();
    }, 150);
    return;
  }
  clearTimeout(overlayPanTimer);
  overlayPanTimer = 0;
  if (ov?.isConnected && ov.style.transform) ov.style.transform = "";
  if (cam.hoverEl?.isConnected && cam.hoverEl.style.transform) cam.hoverEl.style.transform = "";
  if (presEl?.isConnected && presEl.style.transform) presEl.style.transform = "";
  notify(["view"]);
}

function formatZoomText(z) {
  const pct = z * 100;
  return pct < 1 ? `${Math.round(pct * 10) / 10}%` : `${Math.round(pct)}%`;
}

let zoomTextEl = null;

/** Build the pinch-zoom overlay snapshot lazily on the first pinch frame (zero cost on clicks/edits). */
function captureOverlayZoomSnap() {
  const ov = cam.overlay;
  const dv = overlayDrawnView;
  if (!ov?.isConnected || !dv) return null;
  const z = dv.z || 1;
  const vx = dv.x;
  const vy = dv.y;
  const labels = [];
  for (const el of ov.querySelectorAll(".bd-label[data-label]")) {
    const lid = el.dataset.label;
    const wb = worldBox(lid);
    if (wb) {
      labels.push({
        el,
        id: lid,
        x: wb.x,
        y: wb.y,
        w: wb.width,
        h: wb.height,
        estW: Number(el.dataset.estW) || 120,
        quiet: el.dataset.quiet === "1",
        working: el.classList.contains("working"),
      });
    }
  }
  const rootBoxes = [];
  const curP = currentPage();
  if (curP) {
    for (const rid of curP.children) {
      const rn = B.board?.nodes[rid];
      if (!rn || rn.hidden) continue;
      const wb = worldBox(rid);
      if (wb && wb.width > 0 && wb.height > 0) rootBoxes.push({ id: rid, x: wb.x, y: wb.y, w: wb.width, h: wb.height });
    }
  }
  const boxes = [];
  let axisAligned = true;
  let hBox = null;
  for (const el of ov.querySelectorAll(".bd-sel[data-sel-id]")) {
    const id = el.dataset.selId;
    if (!isIdentityLinear(worldMatrixOf(id))) { axisAligned = false; break; }
    const wb = worldBox(id);
    if (wb) {
      boxes.push({ el, x: wb.x, y: wb.y, w: wb.width, h: wb.height });
      if (B.sel.length === 1 && B.sel[0] === id) hBox = { x: wb.x, y: wb.y, w: wb.width, h: wb.height };
    }
  }
  for (const el of ov.querySelectorAll(".bd-parent-scope[data-scope-id]")) {
    const wb = worldBox(el.dataset.scopeId);
    if (wb) boxes.push({ el, x: wb.x, y: wb.y, w: wb.width, h: wb.height });
  }
  const grpEl = ov.querySelector(".bd-group");
  if (grpEl && B.sel.length > 1) {
    const gw = parseFloat(grpEl.style.width) / z;
    const gh = parseFloat(grpEl.style.height) / z;
    const gx = (parseFloat(grpEl.style.left) - vx) / z;
    const gy = (parseFloat(grpEl.style.top) - vy) / z;
    if (Number.isFinite(gx) && Number.isFinite(gw)) {
      hBox = { x: gx, y: gy, w: gw, h: gh };
      boxes.push({ el: grpEl, x: gx, y: gy, w: gw, h: gh });
    }
  }
  // Constraint lines & spacing overlays keep their exact boxes by converting screen px -> world coords once.
  for (const el of ov.querySelectorAll(".bd-cpin")) {
    const sx = parseFloat(el.style.left);
    const sy = parseFloat(el.style.top);
    const sw = parseFloat(el.style.width);
    const sh = parseFloat(el.style.height);
    if (Number.isFinite(sx) && Number.isFinite(sy)) {
      boxes.push({
        el,
        x: (sx - vx) / z,
        y: (sy - vy) / z,
        w: Number.isFinite(sw) ? sw / z : null,
        h: Number.isFinite(sh) ? sh / z : null,
        fixedW: el.classList.contains("v") ? sw : null,
        fixedH: el.classList.contains("h") ? sh : null,
      });
    }
  }
  // Point-anchored handles (corner-radius dots, spacing pills, comment pins, variant badges) track smoothly in world coords.
  const points = [];
  for (const el of ov.querySelectorAll(".bd-rad-h, .bd-space-h, .bd-pin, .bd-var-tag, .bd-var-add")) {
    const sx = parseFloat(el.style.left);
    const sy = parseFloat(el.style.top);
    if (Number.isFinite(sx) && Number.isFinite(sy)) {
      points.push({ el, x: (sx - vx) / z, y: (sy - vy) / z });
    }
  }
  const aiChip = ov.querySelector(".bd-ai-chip");
  const handles = [];
  for (const el of ov.querySelectorAll(".bd-handle[data-handle]")) {
    handles.push({ el, h: el.dataset.handle });
  }
  const size = ov.querySelector(".bd-size");
  const ixSvg = ov.querySelector(".bd-ix-svg");
  const hasBlockingDecor = Boolean(ov.querySelector(".bd-mask-svg, .bd-grid"));
  const sizeOwnerId = B.sel.length === 1 ? B.sel[0] : null;
  return { labels, rootBoxes, boxes, points, aiChip, handles, hBox, size, sizeBox: hBox, sizeOwnerId, ixSvg, hasBlockingDecor, axisAligned, ox: vx, oy: vy, oz: z };
}

/**
 * Pinch-zoom fast path: moves labels, selection boxes, handles, corner/spacing controls, comment
 * pins, interaction noodles, size pills, and the zoom % label directly via cached world coordinates
 * with zero Preact Overlay reconciliation or forced DOM layouts. Full Overlay reconciles once on sharpen().
 */
function pinchViewFast(k, at) {
  const c = getCanvasRect();
  if (!c.width) return;
  const { x, y, z: oz } = B.view;
  const nz = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, oz * k));
  if (nz === oz) return;
  const p = at ?? { x: c.width / 2, y: c.height / 2 };
  const nx = p.x - ((p.x - x) / oz) * nz;
  const ny = p.y - ((p.y - y) / oz) * nz;
  B.view = { x: nx, y: ny, z: nz };
  applyView();
  const ov = cam.overlay;
  const snap = (overlayZoomSnap ??= captureOverlayZoomSnap());
  const hEl = cam.hoverEl;
  const hoverItems = [];
  let hoverAxisAligned = true;
  if (hEl?.isConnected && hEl.childElementCount > 0) {
    for (let i = 0; i < hEl.children.length; i++) {
      const ch = hEl.children[i];
      const hid = ch.dataset?.hid;
      if (!hid) { hoverAxisAligned = false; break; }
      const wb = worldBox(hid);
      if (!wb) { hoverAxisAligned = false; break; }
      hoverItems.push({ el: ch, x: wb.x, y: wb.y, w: wb.width, h: wb.height });
    }
  }
  const canFast =
    ov?.isConnected &&
    snap &&
    overlayDrawnView &&
    !B.vecEdit &&
    !B.pencilDraft &&
    !B.following &&
    !B.peers?.length &&
    !B.dragging &&
    !B.aiPrompt &&
    snap.axisAligned &&
    hoverAxisAligned &&
    !snap.hasBlockingDecor &&
    Math.abs(Math.log(nz / overlayDrawnView.z)) < 1.8;
  if (!canFast) {
    if (ov?.isConnected && ov.style.transform) ov.style.transform = "";
    if (hEl?.isConnected && hEl.style.transform) hEl.style.transform = "";
    notify(["view"]);
    return;
  }
  if (ov.style.transform) ov.style.transform = "";
  if (hEl?.isConnected && hEl.style.transform) hEl.style.transform = "";
  for (let i = 0; i < hoverItems.length; i++) {
    const it = hoverItems[i];
    it.el.style.width = `${it.w * nz}px`;
    it.el.style.height = `${it.h * nz}px`;
    it.el.style.transform = `translate3d(${it.x * nz + nx}px, ${it.y * nz + ny}px, 0)`;
  }
  const placedLabels = [];
  const visRoots = [];
  if (snap.rootBoxes) {
    for (let i = 0; i < snap.rootBoxes.length; i++) {
      const rb = snap.rootBoxes[i];
      const sx = rb.x * nz + nx;
      const sy = rb.y * nz + ny;
      const sw = rb.w * nz;
      const sh = rb.h * nz;
      if (sx + sw < -120 || sx > c.width + 120 || sy + sh < -120 || sy > c.height + 120) continue;
      visRoots.push({ id: rb.id, x: sx, y: sy, width: sw, height: sh });
    }
  }
  const sizeScreenBox =
    snap.size && snap.sizeBox
      ? {
          ownerId: snap.sizeOwnerId,
          x: (snap.sizeBox.x + snap.sizeBox.w / 2) * nz + nx - 74,
          y: (snap.sizeBox.y + snap.sizeBox.h) * nz + ny + 4,
          width: 148,
          height: 26,
        }
      : null;
  for (let i = 0; i < snap.labels.length; i++) {
    const it = snap.labels[i];
    const sx = it.x * nz + nx;
    const sy = it.y * nz + ny;
    const sw = it.w * nz;
    const sh = it.h * nz;
    it.el.style.transform = `translate3d(${sx}px, ${sy - 22}px, 0)`;
    if (sx + sw < -80 || sx > c.width + 80 || sy + sh < -80 || sy - 26 > c.height + 80) continue;
    it.el.style.maxWidth = `${Math.max(40, sw)}px`;
    if (!it.working) {
      const lw = Math.min(Math.max(40, sw), it.estW);
      const lBox = { x: sx - 2, y: sy - 23, width: lw + 4, height: 22 };
      const tooSmall = sw < 44 || sh < 18;
      let collides = false;
      for (let j = 0; j < visRoots.length; j++) {
        const ob = visRoots[j];
        if (ob.id === it.id) continue;
        if (rectContains(ob, { x: sx, y: sy, width: sw, height: sh })) continue;
        if (rectsOverlap(lBox, ob)) { collides = true; break; }
      }
      if (!collides && sizeScreenBox && sizeScreenBox.ownerId !== it.id && rectsOverlap(lBox, sizeScreenBox)) collides = true;
      if (!collides) {
        for (let j = 0; j < placedLabels.length; j++) {
          if (rectsOverlap(lBox, placedLabels[j])) { collides = true; break; }
        }
      }
      const autoHide = tooSmall || it.quiet || collides;
      it.el.classList.toggle("auto-hide", autoHide);
      it.el.classList.toggle("pill", collides || it.quiet);
      if (!autoHide) placedLabels.push(lBox);
    }
  }
  for (let i = 0; i < snap.boxes.length; i++) {
    const it = snap.boxes[i];
    const sx = it.x * nz + nx;
    const sy = it.y * nz + ny;
    it.el.style.left = `${sx}px`;
    it.el.style.top = `${sy}px`;
    if (it.fixedW != null) it.el.style.width = `${it.fixedW}px`;
    else if (it.w != null) it.el.style.width = `${it.w * nz}px`;
    if (it.fixedH != null) it.el.style.height = `${it.fixedH}px`;
    else if (it.h != null) it.el.style.height = `${it.h * nz}px`;
  }
  for (let i = 0; i < snap.points.length; i++) {
    const it = snap.points[i];
    it.el.style.left = `${it.x * nz + nx}px`;
    it.el.style.top = `${it.y * nz + ny}px`;
  }
  if (snap.handles.length && snap.hBox) {
    const bx = snap.hBox.x * nz + nx;
    const by = snap.hBox.y * nz + ny;
    const bw = snap.hBox.w * nz;
    const bh = snap.hBox.h * nz;
    for (let i = 0; i < snap.handles.length; i++) {
      const { el, h } = snap.handles[i];
      if (h.length === 2) {
        el.style.left = `${h.includes("w") ? bx : bx + bw}px`;
        el.style.top = `${h.includes("n") ? by : by + bh}px`;
      } else if (h === "n" || h === "s") {
        el.style.left = `${bx + 5}px`;
        el.style.top = `${(h === "n" ? by : by + bh) - 4}px`;
        el.style.width = `${Math.max(0, bw - 10)}px`;
      } else {
        el.style.left = `${(h === "w" ? bx : bx + bw) - 4}px`;
        el.style.top = `${by + 5}px`;
        el.style.height = `${Math.max(0, bh - 10)}px`;
      }
    }
    if (snap.aiChip) {
      snap.aiChip.style.left = `${Math.max(12, Math.min(c.width - 40, bx + bw + 8))}px`;
      snap.aiChip.style.top = `${Math.max(12, Math.min(c.height - 40, by))}px`;
    }
  }
  if (snap.ixSvg) {
    const sc = nz / (snap.oz || 1);
    snap.ixSvg.style.transformOrigin = "0 0";
    snap.ixSvg.style.transform = `translate3d(${nx - snap.ox * sc}px, ${ny - snap.oy * sc}px, 0) scale(${sc})`;
  }
  if (snap.size && snap.sizeBox) {
    snap.size.style.left = `${(snap.sizeBox.x + snap.sizeBox.w / 2) * nz + nx}px`;
    snap.size.style.top = `${(snap.sizeBox.y + snap.sizeBox.h) * nz + ny + 8}px`;
  }
  if (!zoomTextEl?.isConnected) zoomTextEl = document.querySelector("[data-zoom-text]");
  if (zoomTextEl) zoomTextEl.textContent = formatZoomText(nz);
}

const camRef = (el) => {
  if (cam.el !== el) (cam.el = el), (shown = null);
};
const worldRef = (el) => {
  if (cam.world !== el) (cam.world = el), (drawn = shown = null);
};
const gridRef = (el) => {
  if (cam.grid !== el) cam.grid = el;
};

function sharpen() {
  drawn = null;
  const wasZooming = zoomGestureActive;
  zoomGestureActive = false;
  applyView();
  clearTimeout(sharpenSoon);
  gestureUntil = 0;
  upgradeVisibleImages();
  // Sharpen visible WebGL Liquid Glass elements that were previously rasterized at a lower zoom.
  globalThis.BoardEffects?.onZoomSettled?.(B.view.z);
  if (wasZooming) {
    overlayListener?.();
    notify(["view"]);
  }
  if (B.id && picking() && pointer && !B.dragging) hoverAt(pointer.x, pointer.y, cmdDown);
  if (virtStats.active) {
    // Settling zoom commits cleanly: release temporary force-live pins and reconcile right away
    // instead of waiting another 190ms for the gesture timer.
    clearTimeout(virtSoon);
    if (forceLiveRoots.size) forceLiveRoots.clear();
    if (!B.dragging) reconcileArtboardModes(true);
  }
}
// The view goes on screen at each frame it changes, without drawing the canvas's layers again.
onBoard(() => applyView());

export function zoomTo(z, at, { animate = false } = {}) {
  const c = getCanvasRect();
  if (!c.width) return;
  const nz = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));
  const p = at ?? { x: c.width / 2, y: c.height / 2 };
  const { x, y, z: oz } = B.view;
  setView({ x: p.x - ((p.x - x) / oz) * nz, y: p.y - ((p.y - y) / oz) * nz, z: nz }, animate);
}
export const zoomBy = (k, at, opts) => zoomTo(B.view.z * k, at, opts);

/** Glide a point on the board (board units) to the middle of the canvas, `dx` px to one side, at the same zoom. */
export function centerOn(p, { dx = 0 } = {}) {
  const c = getCanvasRect();
  if (!c.width) return;
  const z = B.view.z;
  setView({ z, x: c.width / 2 + dx - p.x * z, y: c.height / 2 - p.y * z }, true);
}

/**
 * Frame a box (board units) for following an agent: big enough to read what it's doing, with the
 * place around it in view. A small change is zoomed in on (up to 1.5×), a big one fitted; the view
 * only moves when the box is out of view, too small to read, or most of the canvas away from it.
 * `zoom`: the person's own zoom while following (they zoomed in to watch closely): kept, and the
 * view goes to the change at that zoom (to `focus`, the agent's cursor, when the box won't fit).
 */
let followGlideUntil = 0;
/** Whether the view is moving because it's following an agent (not because the person moved it). */
export const followGliding = () => performance.now() < followGlideUntil;
export function frameBox(box, { ms = 650, zoom, focus } = {}) {
  const c = getCanvasRect();
  if (!c.width || !box) return;
  const pad = 96, top = 56;
  const W = c.width - pad * 2, H = c.height - pad * 2 - top;
  // Show at least a third of the canvas's worth around a small layer, so its place reads too.
  const w = Math.max(box.width, (W / 1.5) * 0.34), h = Math.max(box.height, (H / 1.5) * 0.34);
  const z = zoom ? Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoom)) : Math.max(MIN_ZOOM, Math.min(1.5, W / w, H / h));
  const { x, y, z: oz } = B.view;
  const s = { left: box.x * oz + x, top: box.y * oz + y, right: (box.x + box.width) * oz + x, bottom: (box.y + box.height) * oz + y };
  const inView = s.left >= 24 && s.top >= top && s.right <= c.width - 24 && s.bottom <= c.height - 24;
  const readable = box.width * oz >= Math.min(W * 0.18, box.width * z * 0.6) || oz >= z * 0.8;
  const near = Math.hypot((s.left + s.right) / 2 - c.width / 2, (s.top + s.bottom) / 2 - c.height / 2) < Math.min(c.width, c.height) * 0.3;
  if (zoom ? inView && Math.abs(oz - z) < 0.01 : inView && readable && (near || oz >= z * 0.8)) return;
  // At the person's zoom a big change may not fit: go to where the agent's cursor is in it.
  const fits = box.width * z <= c.width - 48 && box.height * z <= c.height - top - 48;
  const p = !fits && focus ? focus : { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  followGlideUntil = performance.now() + ms + 80;
  setView({ z, x: c.width / 2 - p.x * z, y: (c.height + top) / 2 - p.y * z }, true, ms);
}

/** Fit layers (default: everything on the page) in the canvas, gliding there unless `instant`. */
export function fit(ids, { instant = false, extraBoxes = [], maxZoom = null } = {}) {
  const c = refreshCanvasRect();
  const page = currentPage();
  if (!c || !c.width || !page) return;
  const list = ids?.length ? ids : page.children;
  if (ids?.length && virtStats.active && ensureLiveRoots(ids) && ids.some((id) => !elOf(id) && B.board?.nodes[id]?.parent)) {
    requestAnimationFrame(() => fit(ids, { instant, extraBoxes, maxZoom }));
    return;
  }
  const boxes = [
    ...list
      .map((id) => worldBox(id) ?? (B.board?.nodes[id] ? rootBoxOf(B.board, rootOf(B.board, id)) : null))
      .filter(Boolean),
    ...(extraBoxes ?? []).filter((b) => b && Number.isFinite(b.x) && Number.isFinite(b.y)),
  ];
  if (!boxes.length) return setView({ x: c.width / 2 - 200, y: 120, z: 1 }, !instant);
  const minX = Math.min(...boxes.map((b) => b.x));
  const minY = Math.min(...boxes.map((b) => b.y));
  const maxX = Math.max(...boxes.map((b) => b.x + b.width));
  const maxY = Math.max(...boxes.map((b) => b.y + b.height));
  const pad = 72;
  // The tool dock floats over the bottom of the canvas (50px, 16px up): what's fitted stays clear of it.
  const foot = 82;
  // 24px above the first artboard is its name.
  const room = c.height - pad - foot - 24;
  const cap = maxZoom ?? (ids?.length ? 4 : 1);
  const z = Math.max(MIN_ZOOM, Math.min(cap, (c.width - pad * 2) / Math.max(1, maxX - minX), room / Math.max(1, maxY - minY)));
  setView({ z, x: (c.width - (maxX - minX) * z) / 2 - minX * z, y: pad + 24 + (room - (maxY - minY) * z) / 2 - minY * z }, !instant);
}

// ---------------------------------------------------------------------------------------------
// Drawing the board

/**
 * Run `look` as `deps` change, but not at every step of a run of changes (a colour or a size being
 * dragged): it goes over every layer. A change on its own, or another `key`, is looked at straight away.
 */
function useSettled(look, key, deps) {
  const last = useRef({ key: undefined, at: 0 });
  useEffect(() => {
    if (B.dragging) return;
    const go = () => {
      last.current = { key, at: performance.now() };
      look();
    };
    if (last.current.key !== key || performance.now() - last.current.at > 1000) return void go();
    const t = setTimeout(go, 150);
    return () => clearTimeout(t);
  }, deps);
}

const loaded = new Set();
function useFonts(board, page) {
  useSettled(() => {
    if (!board || !page) return;
    // The board's own typefaces (a website's, brought in with it), from the library.
    const faces = fontFaceCss(board, srcUrl);
    let own = document.getElementById("bd-fonts");
    if (faces || own) {
      own ??= Object.assign(document.createElement("style"), { id: "bd-fonts" });
      if (!own.isConnected) document.head.appendChild(own);
      if (own.textContent !== faces) {
        own.textContent = faces;
        document.fonts.ready.then(notify);
      }
    }
    for (const href of fontLinks(fontFamilies(board, page.children), board.fonts)) {
      if (loaded.has(href)) continue;
      loaded.add(href);
      const l = document.createElement("link");
      l.rel = "stylesheet";
      l.href = href;
      l.onload = () => document.fonts.ready.then(notify);
      document.head.appendChild(l);
    }
    // Looked for again only when the layers change: not at every frame of a pan or a pinch.
  }, `${board?.id} ${page?.id}`, [board?.nodes, board?.tokens, board?.fonts, page]);
}

const wholeSvgHtmlCache = new WeakMap();
function cachedWholeSvgHtml(n, overflow) {
  const hit = wholeSvgHtmlCache.get(n);
  if (hit && hit.overflow === overflow) return hit.html;
  const out = svgMarkup(mapSvgImages(n.svg, srcUrl), overflow);
  wholeSvgHtmlCache.set(n, { overflow, html: out });
  return out;
}

function svgMarkup(svg, overflow) {
  return (svg ?? "").replace(/^<svg\b/i, `<svg style="display:block;width:100%;height:100%${overflow ? `;overflow:${overflow}` : ""}"`);
}
const svgProps = (attrs) => Object.fromEntries(cleanAttrs(attrs));

/**
 * One layer, drawn as the HTML it is. A layer redraws only when it (or something inside it) changed:
 * every change gives the layers around it new objects, so an unchanged object means nothing to do.
 * Panning, zooming and dragging something else leave it alone.
 */
class Layer extends Component {
  el = null;
  mipInfo = null;
  /** The style it's drawn with now, and the one its element had at the last update. */
  drawn = null;
  settled = null;
  setRef = (el) => {
    const id = this.props.n?.id;
    if (this.el && this.el !== el) {
      detachElementEffects(this.el);
      if (id && nodeEls.get(id) === this.el) nodeEls.delete(id);
    }
    this.el = el;
    if (id && el) {
      bindEl(id, el);
      this.syncMip();
      syncElementEffects(el, this.props.n, B.board);
    } else if (id) {
      mipNodes.delete(id);
    }
  };
  syncMip() {
    const id = this.props.n?.id;
    if (!id || !this.el) return;
    if (!this.mipInfo) {
      mipNodes.delete(id);
      return;
    }
    const cur = mipNodes.get(id);
    if (cur && cur.el === this.el && cur.orig === this.mipInfo.orig && cur.kind === this.mipInfo.kind) {
      cur.fit = this.mipInfo.fit;
      cur.size = this.mipInfo.size;
      return;
    }
    const rootId = B.board ? rootOf(B.board, id) : null;
    mipNodes.set(id, { el: this.el, rootId, kind: this.mipInfo.kind, orig: this.mipInfo.orig, mip: this.mipInfo.mip, fit: this.mipInfo.fit, size: this.mipInfo.size, upgrading: null });
  }
  /** Preact sets only the properties that changed, so a shorthand that changes or goes takes the parts set after it along. */
  resetParts() {
    const was = this.settled;
    const now = this.drawn;
    this.settled = now;
    if (was === now || !now) return;
    const el = nodeEls.get(this.props.n?.id) ?? this.el;
    if (!el?.style) return;
    for (const k of propertiesToReset(was, now)) if (now[k] != null) el.style[k] = now[k];
  }
  componentDidMount() {
    this.settled = this.drawn;
  }
  componentDidUpdate() {
    this.resetParts();
    this.syncMip();
    if (this.el) syncElementEffects(this.el, this.props.n, B.board);
  }
  componentWillUnmount() {
    const id = this.props.n?.id;
    if (this.el) detachElementEffects(this.el);
    if (id) {
      if (nodeEls.get(id) === this.el) nodeEls.delete(id);
      mipNodes.delete(id);
    }
    this.el = null;
  }
  shouldComponentUpdate(next) {
    return next.n !== this.props.n || next.editing !== this.props.editing || next.root !== this.props.root || next.vecSvg !== this.props.vecSvg;
  }
  render({ n, root, editing, editingPath, vecSvg, vecPath }) {
    this.mipInfo = null;
    if (!n || n.hidden) return null;
    const id = n.id;
    const existingMip = mipNodes.get(id);
    const style = {};
    for (const [k, v] of Object.entries(n.style)) {
      if (v.includes("url(")) {
        if (k === "backgroundImage") {
          const mip = !mipSafe(n, "bg") ? 0 : existingMip && existingMip.kind === "bg" && existingMip.orig === v ? existingMip.mip : initialMipFor(n);
          let hasRaster = false;
          style[k] = mapCssUrls(v, (u) => {
            const full = srcUrl(u);
            const m = withMip(full, mip);
            if (m !== full) hasRaster = true;
            return m;
          });
          if (hasRaster || (existingMip && existingMip.kind === "bg" && existingMip.orig === v)) {
            this.mipInfo = { kind: "bg", orig: v, mip: hasRaster ? mip : 0, size: n.style.backgroundSize };
          }
        } else {
          style[k] = mapCssUrls(v, srcUrl);
        }
      } else {
        style[k] = v;
      }
    }
    if (root) style.position = "absolute";
    // A mask isn't drawn (its look masks the layers above it), but it's still there to pick; its words show faintly while typed.
    if (n.mask && maskActive(B.board, id)) style.opacity = editing === id ? "0.4" : "0";
    this.drawn = style;
    const attrs = { "data-bid": id, ...(n.isComponentSet ? { "data-comp-set": "1" } : {}), style, ref: this.setRef };
    if (n.type === "text") {
      if (editing === id) return html`<${EditableText} id=${id} style=${style} />`;
      return html`<div ...${attrs} dangerouslySetInnerHTML=${{ __html: n.text ?? "" }}></div>`;
    }
    if (n.type === "image") {
      const full = srcUrl(n.src);
      const mip = !mipSafe(n, "img") ? 0 : existingMip && existingMip.kind === "img" && existingMip.orig === n.src ? existingMip.mip : initialMipFor(n);
      const scaled = withMip(full, mip);
      if (scaled !== full || (existingMip && existingMip.kind === "img" && existingMip.orig === n.src)) {
        this.mipInfo = { kind: "img", orig: n.src, mip: scaled !== full ? mip : 0, fit: n.style.objectFit };
      }
      return html`<img ...${attrs} src=${scaled} decoding="async" alt="" draggable=${false} />`;
    }
    // Its first frame (the still) until it's played: videos don't play on their own on the canvas.
    if (n.type === "video") return html`<video ...${attrs} src=${n.src ? srcUrl(n.src) : undefined} poster=${n.poster ? srcUrl(n.poster) : undefined} preload="metadata" playsinline draggable=${false}></video>`;
    const nodes = B.board.nodes;
    if (n.type === "svg") {
      const editingHere = vecSvg === id;
      if (editingHere) style.overflow = "visible";
      // Its pictures (<image href>) load from the library as an image layer's do.
      if (n.svg) return html`<div ...${attrs} dangerouslySetInnerHTML=${{ __html: cachedWholeSvgHtml(n, editingHere ? "visible" : n.style.overflow) }}></div>`;
      // A vector in parts: each part is drawn (and picked) as its own element.
      const inner = { display: "block", width: "100%", height: "100%", ...(editingHere ? { overflow: "visible" } : n.style.overflow ? { overflow: n.style.overflow } : {}) };
      return html`<div ...${attrs}><svg ...${svgProps(n.attrs)} style=${inner}>
        ${n.defs && html`<defs dangerouslySetInnerHTML=${{ __html: mapSvgImages(n.defs, srcUrl) }}></defs>`}
        ${(n.children ?? []).map((c) => html`<${Layer} key=${c} n=${nodes[c]} editing=${editingPath?.has(c) ? editing : null} editingPath=${editingPath?.has(c) ? editingPath : null} vecSvg=${vecPath?.has(c) ? vecSvg : null} vecPath=${vecPath?.has(c) ? vecPath : null} />`)}
      </svg></div>`;
    }
    if (n.type === "vector") {
      const Tag = vectorTag(n.tag);
      const props = { ...svgProps(svgImageAttrs(Tag, n.attrs, srcUrl)), "data-bid": id, style, ref: this.setRef };
      if (Tag !== "g") return html`<${Tag} ...${props} dangerouslySetInnerHTML=${{ __html: mapSvgImages(n.text ?? "", srcUrl) }}></${Tag}>`;
      return html`<g ...${props}>${(n.children ?? []).map((c) => html`<${Layer} key=${c} n=${nodes[c]} editing=${editingPath?.has(c) ? editing : null} editingPath=${editingPath?.has(c) ? editingPath : null} vecSvg=${vecPath?.has(c) ? vecSvg : null} vecPath=${vecPath?.has(c) ? vecPath : null} />`)}</g>`;
    }
    // A shader fill: drawn by the shader runtime on a canvas behind the frame's layers (board-shaders.js).
    if (n.shader) {
      Object.assign(style, shaderBoxStyle(style));
      return html`<div ...${attrs}><${ShaderCanvas} key=${"shader:" + id} n=${n} />${layersOf(n, nodes, editing, editingPath, vecSvg, vecPath)}</div>`;
    }
    return html`<div ...${attrs}>${layersOf(n, nodes, editing, editingPath, vecSvg, vecPath)}</div>`;
  }
}

class VirtualRoot extends Component {
  el = null;
  setRef = (el) => {
    const id = this.props.n?.id;
    if (this.el && this.el !== el && id && nodeEls.get(id) === this.el) nodeEls.delete(id);
    this.el = el;
    if (id && el) bindEl(id, el);
  };
  componentWillUnmount() {
    const id = this.props.n?.id;
    if (id && nodeEls.get(id) === this.el) nodeEls.delete(id);
    this.el = null;
  }
  shouldComponentUpdate(next) {
    return next.n !== this.props.n || next.box?.x !== this.props.box?.x || next.box?.y !== this.props.box?.y || next.box?.width !== this.props.box?.width || next.box?.height !== this.props.box?.height;
  }
  render({ n, box }) {
    if (!n || n.hidden || !box) return null;
    const style = {
      position: "absolute",
      left: `${box.x}px`,
      top: `${box.y}px`,
      width: `${box.width}px`,
      height: `${box.height}px`,
      background: n.style.backgroundColor || n.style.background || "var(--panel)",
      ...(n.style.borderRadius ? { borderRadius: n.style.borderRadius } : {}),
      ...(n.style.cornerShape ? { cornerShape: n.style.cornerShape } : {}),
      ...(n.style.borderTopLeftRadius ? { borderTopLeftRadius: n.style.borderTopLeftRadius } : {}),
      ...(n.style.borderTopRightRadius ? { borderTopRightRadius: n.style.borderTopRightRadius } : {}),
      ...(n.style.borderBottomRightRadius ? { borderBottomRightRadius: n.style.borderBottomRightRadius } : {}),
      ...(n.style.borderBottomLeftRadius ? { borderBottomLeftRadius: n.style.borderBottomLeftRadius } : {}),
    };
    return html`<div class="bd-virtual" data-bid=${n.id} data-virtual="1" style=${style} ref=${this.setRef}></div>`;
  }
}

class LodRoot extends Component {
  el = null;
  lastUrl = "";
  opaqueBg = "";
  setRef = (el) => {
    const id = this.props.n?.id;
    if (this.el && this.el !== el && id && nodeEls.get(id) === this.el) nodeEls.delete(id);
    this.el = el;
    if (id && el) bindEl(id, el);
  };
  clearBackdrop = () => {
    if (this.el && this.el.style.backgroundImage) {
      this.el.style.backgroundImage = "";
      this.el.style.backgroundSize = "";
      if (this.opaqueBg) this.el.style.background = this.opaqueBg;
    }
  };
  componentWillUnmount() {
    const id = this.props.n?.id;
    if (id && nodeEls.get(id) === this.el) nodeEls.delete(id);
    this.el = null;
  }
  shouldComponentUpdate(next) {
    return (
      next.n !== this.props.n ||
      next.imgUrl !== this.props.imgUrl ||
      next.box?.x !== this.props.box?.x ||
      next.box?.y !== this.props.box?.y ||
      next.box?.width !== this.props.box?.width ||
      next.box?.height !== this.props.box?.height
    );
  }
  render({ n, box, imgUrl }) {
    if (!n || n.hidden || !box) return null;
    const prevUrl = this.lastUrl && this.lastUrl !== imgUrl ? this.lastUrl : "";
    if (imgUrl) this.lastUrl = imgUrl;
    const bg = n.style.backgroundColor || n.style.background || "";
    const opaqueBg = bg && !/transparent/i.test(bg) ? bg : "";
    this.opaqueBg = opaqueBg;
    const style = {
      position: "absolute",
      left: `${box.x}px`,
      top: `${box.y}px`,
      width: `${box.width}px`,
      height: `${box.height}px`,
      ...(imgUrl
        ? prevUrl
          ? { backgroundImage: `url("${prevUrl}")`, backgroundSize: "100% 100%", ...(n.style.backgroundColor && !/transparent/i.test(n.style.backgroundColor) ? { backgroundColor: n.style.backgroundColor } : {}) }
          : opaqueBg
            ? { background: opaqueBg }
            : {}
        : { background: bg || "var(--panel)" }),
      ...(n.style.borderRadius ? { borderRadius: n.style.borderRadius } : {}),
      ...(n.style.cornerShape ? { cornerShape: n.style.cornerShape } : {}),
      ...(n.style.borderTopLeftRadius ? { borderTopLeftRadius: n.style.borderTopLeftRadius } : {}),
      ...(n.style.borderTopRightRadius ? { borderTopRightRadius: n.style.borderTopRightRadius } : {}),
      ...(n.style.borderBottomRightRadius ? { borderBottomRightRadius: n.style.borderBottomRightRadius } : {}),
      ...(n.style.borderBottomLeftRadius ? { borderBottomLeftRadius: n.style.borderBottomLeftRadius } : {}),
      ...(n.style.boxShadow ? { boxShadow: n.style.boxShadow } : {}),
    };
    return html`<div class="bd-lod" data-bid=${n.id} data-lod="1" data-comp-set=${n.isComponentSet ? "1" : undefined} style=${style} ref=${this.setRef}>
      ${imgUrl && html`<img class="bd-lod-img" src=${imgUrl} decoding="async" onLoad=${this.clearBackdrop} alt="" draggable=${false} />`}
    </div>`;
  }
}

/** A frame's layers: those a mask masks are drawn inside the elements that mask them, as exports draw them. */
function layersOf(n, nodes, editing, editingPath, vecSvg, vecPath) {
  const kids = n.children ?? [];
  const one = (c) => html`<${Layer} key=${c} n=${nodes[c]} editing=${editingPath?.has(c) ? editing : null} editingPath=${editingPath?.has(c) ? editingPath : null} vecSvg=${vecPath?.has(c) ? vecSvg : null} vecPath=${vecPath?.has(c) ? vecPath : null} />`;
  if (!kids.some((c) => nodes[c]?.mask)) return kids.map(one);
  return maskRuns(B.board, kids).flatMap((r) => (r.mask ? [one(r.mask), html`<${MaskScope} key=${"mask:" + r.mask} mask=${r.mask} ids=${r.ids} editing=${editing} editingPath=${editingPath} vecSvg=${vecSvg} vecPath=${vecPath} />`] : r.ids.map(one)));
}

/**
 * What a mask shows: its layers in an element over the frame (so they keep their places), inside one
 * on the mask's box carrying its look as CSS (maskCss in the core). Memoized per mask node and token
 * reference so untouched masks never rebuild SVG data URLs or subscribe to global board updates.
 */
const maskCssCache = new WeakMap();
const OPAQUE_SOLID_MASK_RE = /^linear-gradient\(\s*(#[0-9a-f]{3}|#[0-9a-f]{6}|rgb\(\s*\d+[\s,]+\d+[\s,]+\d+\s*\))\s*,\s*\1\s*\)$/i;

function canvasMaskCssFor(board, maskId, fontVer) {
  const n = board?.nodes?.[maskId];
  if (!n || !maskActive(board, maskId)) return null;
  const cached = maskCssCache.get(n);
  if (cached && cached.tokens === board.tokens && cached.fontVer === fontVer) return cached.out;
  const css = maskCss(board, maskId, { src: srcUrl });
  let out = null;
  if (css) {
    let box = css.box;
    // On canvas, an opaque solid-color alpha frame mask is visually identical to clip-path: inset(0 round ...)
    // without forcing a Chromium GPU alpha-mask compositing surface.
    if (
      n.type === "frame" &&
      n.mask === "alpha" &&
      box.maskMode === "alpha" &&
      box.maskComposite === "add" &&
      typeof box.maskImage === "string" &&
      OPAQUE_SOLID_MASK_RE.test(box.maskImage)
    ) {
      box = { ...box };
      delete box.maskImage;
      delete box.maskSize;
      delete box.maskPosition;
      delete box.maskRepeat;
      delete box.maskMode;
      delete box.maskComposite;
      delete box.webkitMaskImage;
      delete box.webkitMaskSize;
      delete box.webkitMaskPosition;
      delete box.webkitMaskRepeat;
      delete box.webkitMaskComposite;
      if (!box.clipPath) {
        box.clipPath = "inset(0)";
        box.webkitClipPath = "inset(0)";
      }
    }
    out = { scope: css.scope, box };
  }
  maskCssCache.set(n, { tokens: board.tokens, fontVer, out });
  return out;
}

function MaskScope({ mask, ids, editing, editingPath, vecSvg, vecPath }) {
  const [fontVer, redraw] = useState(0);
  useEffect(() => onMaskFonts(() => redraw((k) => k + 1)), []);
  // Subscribe only to token changes (for vector/text masks referencing var(--...)).
  useEffect(() => {
    let lastTok = B.board?.tokens;
    return onBoard(() => {
      if (B.board && B.board.tokens !== lastTok) {
        lastTok = B.board.tokens;
        redraw((k) => k + 1);
      }
    }, CANVAS_ONLY);
  }, []);
  const nodes = B.board.nodes;
  const kids = ids.map((c) => html`<${Layer} key=${c} n=${nodes[c]} editing=${editingPath?.has(c) ? editing : null} editingPath=${editingPath?.has(c) ? editingPath : null} vecSvg=${vecPath?.has(c) ? vecSvg : null} vecPath=${vecPath?.has(c) ? vecPath : null} />`);
  const css = ids.length ? canvasMaskCssFor(B.board, mask, fontVer) : null;
  if (!css) return kids;
  return html`<div data-mask-scope=${mask} style=${css.scope}><div style=${css.box}>${kids}</div></div>`;
}

/** Web fonts a text mask uses, fetched into its picture (cached per root & treeVer so style edits never scan 16k nodes). */
const rootTextMaskCache = new WeakMap();
function subtreeHasTextMask(nodes, rootId) {
  const rootNode = nodes[rootId];
  if (!rootNode) return false;
  const cached = rootTextMaskCache.get(rootNode);
  if (cached !== undefined) return cached;
  let found = false;
  const stack = [rootId];
  while (stack.length) {
    const cur = nodes[stack.pop()];
    if (!cur) continue;
    if (cur.mask && cur.type === "text") {
      found = true;
      break;
    }
    if (cur.children) for (let i = 0; i < cur.children.length; i++) stack.push(cur.children[i]);
  }
  rootTextMaskCache.set(rootNode, found);
  return found;
}
function useMaskFonts(board) {
  useSettled(() => {
    if (!board) return;
    let has = false;
    for (let p = 0; p < board.pages.length && !has; p++) {
      const roots = board.pages[p].children;
      for (let i = 0; i < roots.length; i++) {
        if (subtreeHasTextMask(board.nodes, roots[i])) {
          has = true;
          break;
        }
      }
    }
    if (has) loadMaskFonts(board).catch(() => undefined);
  }, board?.id, [board?.id, B.treeVer]);
}

/** A text layer being typed in: the browser edits it; the words go back on Escape or a click away. */
function EditableText({ id, style }) {
  const ref = useRef();
  useLayoutEffect(() => {
    const el = ref.current;
    el.innerHTML = node(id)?.text ?? "";
    el.focus();
    const r = document.createRange();
    r.selectNodeContents(el);
    const s = getSelection();
    s.removeAllRanges();
    s.addRange(r);
  }, [id]);
  useEffect(() => {
    const onSel = () => {
      const s = getSelection();
      const r = s.rangeCount ? s.getRangeAt(0) : null;
      const inside = r && ref.current?.contains(r.commonAncestorContainer);
      const was = Boolean(words.range && !words.range.collapsed);
      if (inside) words.range = r.cloneRange();
      // The canvas (the text's box grows as it's typed) and the panel's bold and italic follow;
      // the layer list and the rest of the editor don't, at every key and every pointer move.
      if (Boolean(words.range && !words.range.collapsed) !== was || inside) notify(["words"]);
    };
    document.addEventListener("selectionchange", onSel);
    return () => {
      document.removeEventListener("selectionchange", onSel);
      words.range = null;
    };
  }, [id]);
  return html`<div data-bid=${id} ref=${(el) => { const prev = ref.current; ref.current = el; if (el) bindEl(id, el); else if (prev && nodeEls.get(id) === prev) nodeEls.delete(id); }} style=${{ ...style, outline: "none", cursor: "text" }} contenteditable="true" spellcheck=${false}
    onBlur=${(e) => !e.relatedTarget?.closest?.(".bd-words") && finishText(id, ref.current)}
    onPointerDown=${(e) => e.stopPropagation()}
    onKeyDown=${(e) => {
      e.stopPropagation();
      // Enter or Escape that picks a Japanese, Chinese or Korean word belongs to the input method.
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === "Escape" || (e.key === "Enter" && (e.metaKey || e.ctrlKey))) {
        e.preventDefault();
        ref.current.blur();
      } else if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        document.execCommand("insertLineBreak");
      }
    }}></div>`;
}

/** The words selected in the text being typed in, for the panel's bold, italic and colour. */
export const words = { range: null };

/** Style the selected words: bold, italic, underline, strikeThrough, or foreColor with a colour. */
export function styleWords(cmd, value) {
  const el = B.editing && elOf(B.editing);
  if (!el || !words.range) return;
  el.focus();
  const s = getSelection();
  s.removeAllRanges();
  s.addRange(words.range);
  document.execCommand("styleWithCSS", false, cmd === "foreColor");
  document.execCommand(cmd, false, value);
  if (s.rangeCount) words.range = s.getRangeAt(0).cloneRange();
  notify();
}
export const wordState = (cmd) => {
  try {
    return Boolean(words.range && !words.range.collapsed && document.queryCommandState(cmd));
  } catch {
    return false;
  }
};

export function finishText(id, el) {
  if (B.editing !== id || !el) return;
  // New lines the browser made as <div>s (including <div style="...">) become line breaks.
  const raw = el.innerHTML.replace(/<div\b[^>]*>/gi, "<br>").replace(/<\/div>/gi, "");
  const text = inlineHtml(parseHtml(raw).children, spacesOf(B.board.nodes, id)).replace(/^(<br>)+/, "");
  B.editing = null;
  if (text !== (node(id)?.text ?? "")) commit([{ op: "set", id, text: text || "Text" }], { label: "Typing" });
  else notify();
}

// ---------------------------------------------------------------------------------------------
// The canvas

const CANVAS_SKIPS = [
  ...CANVAS_ONLY.filter((k) => k !== "preview"),
  "sel",
  "open",
  "past",
  "future",
  "comments",
  "thread",
  "draft",
  "showResolved",
  "live",
  "working",
  "renaming",
  "leftOpen",
  "rightOpen",
  "leftW",
  "leftTab",
  "rightTab",
  "designView",
  "historyOpen",
  "historySaving",
  "showLabels",
  "scaleFrom",
  "scaling",
  "play",
];

export function BoardCanvas() {
  const ref = useRef();
  // The layers redraw only when design content, page, tool, or text/vector edit mode changes;
  // selection, history, and sidebars never diff the canvas tree.
  const b = useBoard(CANVAS_SKIPS);
  const [, setVirtTick] = useState(0);
  const page = currentPage();
  const prevRef = useRef({ id: null, page: null, board: null });
  useFonts(b.board, page);
  useMaskFonts(b.board);
  useLayoutEffect(() => {
    canvasEl.current = ref.current;
    const prev = prevRef.current;
    const switched = prev.id !== b.id || prev.page !== b.page;
    if (!canvasRect || switched) refreshCanvasRect();
    const globalsMutated =
      prev.board !== b.board &&
      (!prev.board ||
        !b.board ||
        prev.board.tokens !== b.board.tokens ||
        prev.board.fonts !== b.board.fonts ||
        prev.board.shaders !== b.board.shaders);
    const mutated =
      globalsMutated ||
      (prev.board !== b.board && (prev.board.nodes !== b.board.nodes || prev.board.pages !== b.board.pages));
    prevRef.current = { id: b.id, page: b.page, board: b.board };
    if (switched) {
      drawn = shown = null;
      invalidateWorldCache();
    } else if (mutated) {
      if (B.dragging) {
        // Dragging a layer: only clear cached boxes for the moved/resized layers, never all cullables.
        const touched = [];
        for (const id of B.sel) {
          touched.push(id, ...ancestors(b.board, id));
        }
        invalidateWorldCache(touched);
      } else if (!globalsMutated && B.lastEditRoots && B.lastEditRoots.size > 0 && B.lastEditRoots.size <= 4) {
        invalidateWorldCacheForRoots(b.board, B.lastEditRoots);
      } else {
        invalidateWorldCache();
      }
    }
    // A camera just made (the board opened): what's drawn over the design measures again with it.
    const moved = applyView();
    if (rootsDirty && b.board && page) measureRoots();
    if (moved) notify();
    // After BoardCanvas commits updated layer DOM styles/positions and clears stale worldRects,
    // immediately re-sync Overlay before browser paint so selection boxes never linger at old spots.
    else if (switched || mutated) overlayListener?.();
    if (switched) {
      setTimeout(upgradeVisibleImages, 260);
    } else if (mutated && !B.dragging && !B.versionPreview && getPageVirtInfo(b.board, page).active) {
      clearTimeout(lodMetaSoon);
      lodMetaSoon = setTimeout(() => {
        if (B.versionPreview) return;
        const pg = currentPage();
        for (const edge of [...lodSyncedTiers]) syncLodMeta(B.board, pg, edge, true);
      }, 750);
    }
  });
  // A board opens fitted to its first page (computed before first paint when layout is ready,
  // avoiding a wasted raster pass at the default zoom on huge 100,000px boards).
  useLayoutEffect(() => {
    if (B.view.fitPending) {
      B.view = { ...B.view, fitPending: false };
      if (ref.current?.getBoundingClientRect().width) {
        fit(undefined, { instant: true });
        applyView();
        if (B.board && page && getPageVirtInfo(B.board, page).active) {
          if (computeRootModes(B.board, page, B.view)) setVirtTick((t) => t + 1);
        }
      } else {
        requestAnimationFrame(() => fit(undefined, { instant: true }));
      }
    }
  }, [b.id, b.page]);
  useEffect(() => {
    virtListener = () => setVirtTick((t) => t + 1);
    let lastPinSig = "";
    const offPin = onBoard(() => {
      if (!virtStats.active || !B.board || B.dragging) return;
      const sig = `${B.sel.join()}|${B.thread ?? ""}|${B.draft ? 1 : 0}|${B.drop?.into ?? ""}|${B.presenceAt ?? ""}`;
      if (sig === lastPinSig) return;
      lastPinSig = sig;
      reconcileArtboardModes(true);
    }, ["view", "hover", "guides", "words", "peers", "following", "spacing", "radius", "smart", "inspectHover", "vecHover", "pencilDraft", "nudging", "aiPrompt", "dropFlash", "undoCue", "preview", "past", "future", "open"]);
    const el = ref.current;
    let ro = null;
    const onResize = () => {
      refreshCanvasRect();
      if (virtStats.active) reconcileArtboardModes();
      overlayListener?.();
    };
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(onResize);
      ro.observe(el);
    }
    window.addEventListener("resize", onResize);
    let wheelPanDx = 0;
    let wheelPanDy = 0;
    let wheelPanRaf = 0;
    let wheelZoomLog = 0;
    let wheelZoomAt = null;
    let wheelZoomRaf = 0;
    const flushWheelPan = () => {
      wheelPanRaf = 0;
      const dx = wheelPanDx;
      const dy = wheelPanDy;
      wheelPanDx = 0;
      wheelPanDy = 0;
      if (dx || dy) panViewFast(B.view.x - dx, B.view.y - dy);
    };
    const flushWheelZoom = () => {
      wheelZoomRaf = 0;
      const lg = wheelZoomLog;
      const at = wheelZoomAt;
      wheelZoomLog = 0;
      if (lg) pinchViewFast(Math.exp(lg), at);
    };
    const wheel = (e) => {
      e.preventDefault();
      cancelAnimationFrame(glide);
      gliding = null;
      gestureUntil = performance.now() + 180;
      const r = getCanvasRect();
      if (e.ctrlKey || e.metaKey) {
        if (wheelPanRaf) {
          cancelAnimationFrame(wheelPanRaf);
          flushWheelPan();
        }
        wheelZoomLog += -e.deltaY * (e.ctrlKey ? 0.01 : 0.002);
        wheelZoomAt = { x: e.clientX - r.left, y: e.clientY - r.top };
        if (!wheelZoomRaf) wheelZoomRaf = requestAnimationFrame(flushWheelZoom);
      } else {
        if (wheelZoomRaf) {
          cancelAnimationFrame(wheelZoomRaf);
          flushWheelZoom();
        }
        wheelPanDx += e.deltaX;
        wheelPanDy += e.deltaY;
        if (!wheelPanRaf) wheelPanRaf = requestAnimationFrame(flushWheelPan);
      }
    };
    // Safari's own pinch.
    let g0 = 1;
    const gs = (e) => {
      e.preventDefault();
      g0 = 1;
    };
    const gc = (e) => {
      e.preventDefault();
      const r = getCanvasRect();
      zoomBy(e.scale / g0, { x: e.clientX - r.left, y: e.clientY - r.top });
      g0 = e.scale;
    };
    el.addEventListener("wheel", wheel, { passive: false });
    el.addEventListener("gesturestart", gs);
    el.addEventListener("gesturechange", gc);
    const fonts = () => {
      invalidateWorldCache();
      notify();
    };
    document.fonts.addEventListener?.("loadingdone", fonts);
    // A picture sized by its file (including `height: auto` or `width: auto`) moves what's around it when it arrives.
    let loadedSoon = 0;
    const loaded = (e) => {
      const t = e.target;
      if (!(t instanceof HTMLImageElement) || t.classList.contains("bd-lod-img")) return;
      if (pxValue(t.style.width) !== undefined && pxValue(t.style.height) !== undefined) return;
      const rootEl = t.closest?.(".bd-world > [data-bid]");
      if (rootEl?.dataset.bid) knownRootBoxes.delete(rootEl.dataset.bid);
      clearTimeout(loadedSoon);
      loadedSoon = setTimeout(() => (invalidateWorldCache(), notify()), 50);
    };
    el.addEventListener("load", loaded, true);
    // Notify the user with a quiet off-screen cue if undo/redo changed layers outside the viewport.
    let historyCheckRaf = 0;
    const isClearlyVisible = (r, c) => {
      if (!r || r.width <= 0 || r.height <= 0) return false;
      const ix = Math.max(0, Math.min(r.x + r.width, c.width) - Math.max(r.x, 0));
      const iy = Math.max(0, Math.min(r.y + r.height, c.height) - Math.max(r.y, 0));
      if (ix <= 0 || iy <= 0) return false;
      // A tiny sliver peeking in from the viewport edge does NOT count as actually seeing the layer.
      const minW = Math.min(r.width * 0.4, 36);
      const minH = Math.min(r.height * 0.4, 36);
      if (ix < minW || iy < minH) return false;
      const areaRatio = (ix * iy) / Math.max(1, r.width * r.height);
      return areaRatio >= 0.25 || (ix >= 64 && iy >= 64);
    };
    setHistoryStepHook({
      before: (primaryIds) =>
        (primaryIds ?? [])
          .map((nid) => worldBox(nid) ?? (B.board?.nodes[nid] ? rootBoxOf(B.board, rootOf(B.board, nid)) : null))
          .filter(Boolean),
      after: ({ kind, label, primaryIds, relatedParentIds, sameParentIds, beforeBoxes, hasMove }) => {
        cancelAnimationFrame(historyCheckRaf);
        if (!primaryIds?.length) return setUndoCue(null);
        historyCheckRaf = requestAnimationFrame(() => {
          historyCheckRaf = 0;
          const board = B.board;
          const c = refreshCanvasRect();
          if (!board || !c || !c.width || !c.height) return;
          const curPage = currentPage();
          if (!curPage) return;
          const pageOfNode = (nid) => {
            const rid = rootOf(board, nid);
            return board.pages.find((p) => p.children.includes(rid)) ?? null;
          };
          const onCur = [];
          let otherPage = null;
          const onOther = [];
          for (const nid of primaryIds) {
            if (!board.nodes[nid]) continue;
            const pg = pageOfNode(nid);
            if (!pg) continue;
            if (pg.id === curPage.id) onCur.push(nid);
            else {
              otherPage ??= pg;
              if (pg.id === otherPage.id) onOther.push(nid);
            }
          }
          if (onCur.length) {
            const rectOf = (nid) => {
              let r = screenBox(nid);
              if (!r) {
                const rb = rootBoxOf(board, rootOf(board, nid));
                if (rb) r = { x: rb.x * B.view.z + B.view.x, y: rb.y * B.view.z + B.view.y, width: rb.width * B.view.z, height: rb.height * B.view.z };
              }
              return r;
            };
            const visible = onCur.every((nid) => isClearlyVisible(rectOf(nid), c));
            if (visible) return setUndoCue(null);
            // Frame the moved/edited layer(s) TOGETHER with both their source and destination frames
            // (plus pre-step world boxes for moves), so jumping reveals the entire move context at once.
            const curParents = (relatedParentIds ?? []).filter((pid) => board.nodes[pid] && pageOfNode(pid)?.id === curPage.id);
            const compactSameParents = (sameParentIds ?? []).filter((pid) => {
              if (!board.nodes[pid] || pageOfNode(pid)?.id !== curPage.id) return false;
              const wb = worldBox(pid);
              return wb && wb.width <= 1000 && wb.height <= 1000;
            });
            const jumpIds = [...new Set([...onCur, ...curParents, ...compactSameParents])];
            setUndoCue({
              kind,
              label,
              ids: onCur,
              jumpIds,
              extraBoxes: hasMove ? beforeBoxes ?? [] : [],
              pageId: curPage.id,
              pageName: null,
              at: Date.now(),
            });
          } else if (otherPage && onOther.length) {
            const otherParents = (relatedParentIds ?? []).filter((pid) => board.nodes[pid] && pageOfNode(pid)?.id === otherPage.id);
            setUndoCue({
              kind,
              label,
              ids: onOther,
              jumpIds: [...new Set([...onOther, ...otherParents])],
              extraBoxes: hasMove ? beforeBoxes ?? [] : [],
              pageId: otherPage.id,
              pageName: otherPage.name,
              at: Date.now(),
            });
          } else {
            setUndoCue(null);
          }
        });
      },
    });
    return () => {
      offPin();
      cancelAnimationFrame(historyCheckRaf);
      cancelAnimationFrame(wheelPanRaf);
      cancelAnimationFrame(wheelZoomRaf);
      clearTimeout(overlayPanTimer);
      setHistoryStepHook(null);
      virtListener = null;
      el.removeEventListener("load", loaded, true);
      clearTimeout(loadedSoon);
      ro?.disconnect();
      window.removeEventListener("resize", onResize);
      el.removeEventListener("wheel", wheel);
      el.removeEventListener("gesturestart", gs);
      el.removeEventListener("gesturechange", gc);
      document.fonts.removeEventListener?.("loadingdone", fonts);
      canvasRect = null;
      resetVirtualization();
      invalidateWorldCache();
      nodeEls.clear();
      mipNodes.clear();
      mipUpgradeQueue.length = 0;
      pendingMipCommits.length = 0;
    };
  }, []);
  // The view goes on screen before what's drawn over the design measures where things are.
  applyView();
  if (!b.board || !page) return html`<div class="bd-canvas" ref=${ref}></div>`;
  const pageKey = `${b.id}:${page.id}:${b.versionPreview?.entry?.id ?? ""}`;
  if (virtPageKey !== pageKey) {
    resetVirtualization();
    virtPageKey = pageKey;
  }
  const virtInfo = getPageVirtInfo(b.board, page);
  if (virtModeAlreadyComputed) {
    virtModeAlreadyComputed = false;
  } else if (virtInfo.active) {
    computeRootModes(b.board, page, B.view, { lodOnly: rootModes.size > 0 && performance.now() < gestureUntil });
  } else if (rootModes.size) {
    rootModes.clear();
    Object.assign(virtStats, { active: false, totalRoots: page.children.length, live: page.children.length, lod: 0, virtual: 0, totalNodes: virtInfo.totalNodes, liveNodes: virtInfo.totalNodes });
  }
  if (b.board.tokens !== tokensCacheRef) {
    tokensCacheRef = b.board.tokens;
    tokensCacheObj = Object.fromEntries(b.board.tokens.map((t) => [t.name, t.value]));
  }
  const tokens = tokensCacheObj;
  const editingPath = b.editing && b.board.nodes[b.editing] ? new Set([b.editing, ...ancestors(b.board, b.editing)]) : null;
  const vecSvgId = b.vecEdit?.svgId ?? null;
  const vecPath = vecSvgId && b.board.nodes[vecSvgId] ? new Set([vecSvgId, ...ancestors(b.board, vecSvgId)]) : null;
  return html`<div class="bd-canvas tool-${b.tool} ${b.vecEdit ? `vec-edit vec-${b.vecEdit.subTool}` : ""} ${spaceDown && (!b.dragging || b.dragging === "pan") ? "panning" : ""}" ref=${ref}
      onPointerDown=${down} onDblClick=${dblclick} onContextMenu=${contextMenu} onPointerMove=${hoverMove} onPointerLeave=${() => (cancelAnimationFrame(hoverMoveRaf), (hoverMoveRaf = 0), (hoverMovePending = null), (lastHoverKey = ""), B.hover && bset({ hover: null }), B.live && sendLivePresence({ cursor: null }, { immediate: true }))}
      onClickCapture=${(e) => e.target.closest("a") && e.preventDefault()}
      onDragOver=${(e) => e.preventDefault()} onDrop=${dropFiles}>
    <div class="bd-camera" ref=${camRef}>
      <div class="bd-world" ref=${worldRef} style=${tokens}>
        ${page.children.map((id) => {
          const n = b.board.nodes[id];
          if (!n || n.hidden) return null;
          const mode = virtInfo.active ? rootModes.get(id) ?? "live" : "live";
          if (mode === "virtual") return html`<${VirtualRoot} key=${id} n=${n} box=${rootBoxOf(b.board, id)} />`;
          if (mode === "lod") {
            const imgUrl = bestDecodedLodUrl(b.board, id, rootLodEdge.get(id) ?? LOD_HIGH_EDGE);
            return html`<${LodRoot} key=${id} n=${n} box=${rootBoxOf(b.board, id)} imgUrl=${imgUrl} />`;
          }
          return html`<${Layer} key=${id} n=${n} root editing=${editingPath?.has(id) ? b.editing : null} editingPath=${editingPath?.has(id) ? editingPath : null} vecSvg=${vecPath?.has(id) ? vecSvgId : null} vecPath=${vecPath?.has(id) ? vecPath : null} />`;
        })}
      </div>
    </div>
    <div class="bd-pxgrid" ref=${gridRef}></div>
    <${Overlay} />
    <${HoverOverlay} />
    <${Presence} />
    <${PresenceBar} />
    ${!page.children.length && html`<div class="bd-empty">
      <b>What are we making?</b>
      <button class="bd-ask" onClick=${() => (bset({ rightTab: "agent" }), setTimeout(() => document.querySelector(".ag-composer textarea")?.focus(), 80))}>
        <${Icon} n="spark" s=${16} /><span>Describe a screen to an agent…</span><kbd>↵</kbd>
      </button>
      <div class="bd-starts">
        <button onClick=${() => bset({ tool: "frame" })}><${Icon} n="frame" s=${14} />Draw a frame<kbd>F</kbd></button>
        <button onClick=${() => window.studio?.command("importWebsite")}><${Icon} n="globe" s=${14} />Import a website</button>
        <button onClick=${() => window.studio?.command("importFigma")}><${Icon} n="component" s=${14} />Import from Figma</button>
      </div>
    </div>`}
  </div>`;
}

// ---------------------------------------------------------------------------------------------
// What's drawn over the design: selection, handles, labels, guides

const HANDLES = ["n", "e", "s", "w", "nw", "ne", "se", "sw"];
const isCorner = (h) => h.length === 2;
const RESIZE_CURSORS = ["ew-resize", "nwse-resize", "ns-resize", "nesw-resize"];
function cursorForVector(vx, vy) {
  let deg = (Math.atan2(vy, vx) * 180) / Math.PI;
  deg = ((deg % 180) + 180) % 180;
  return RESIZE_CURSORS[Math.round(deg / 45) % 4];
}
/** Position a resize handle on an AABB `box` (groups) or oriented `obb` (single rotated/transformed layers). */
function handleStyle(boxOrObb, h) {
  if (boxOrObb && "aabb" in boxOrObb && !boxOrObb.isAxisAligned) {
    const obb = boxOrObb;
    const m = obb.matrix;
    const z = B.view.z;
    const u = h.includes("w") ? 0 : h.includes("e") ? obb.lw : obb.lw / 2;
    const v = h.includes("n") ? 0 : h.includes("s") ? obb.lh : obb.lh / 2;
    const pt = obb.screenPt(u, v);
    const nu = h.includes("w") ? -1 : h.includes("e") ? 1 : 0;
    const nv = h.includes("n") ? -1 : h.includes("s") ? 1 : 0;
    if (isCorner(h)) {
      const vx = m.a * nu + m.c * nv;
      const vy = m.b * nu + m.d * nv;
      const rotDeg = (Math.atan2(m.b, m.a) * 180) / Math.PI;
      return {
        left: pt.x + "px",
        top: pt.y + "px",
        transform: `rotate(${rotDeg}deg)`,
        cursor: cursorForVector(vx, vy),
      };
    }
    const isNS = h === "n" || h === "s";
    const ex = isNS ? m.a * obb.lw * z : m.c * obb.lh * z;
    const ey = isNS ? m.b * obb.lw * z : m.d * obb.lh * z;
    const len = Math.max(8, Math.hypot(ex, ey) - 10);
    const edgeDeg = (Math.atan2(ey, ex) * 180) / Math.PI;
    return {
      left: pt.x - len / 2 + "px",
      top: pt.y - 4 + "px",
      width: len + "px",
      height: "8px",
      transform: `rotate(${edgeDeg}deg)`,
      transformOrigin: "50% 50%",
      cursor: cursorForVector(-ey, ex),
    };
  }
  const box = boxOrObb?.aabb ?? boxOrObb;
  // How far each 8 px handle moves out from the edge it's on, so clicks inside the layer reach what's in it:
  // the strips along the edges leave 2 px inside, the corner squares sit on the corner unless the layer is small.
  const out = (side) => 4 - Math.min(isCorner(h) ? 4 : 2, Math.max(1, side / 6));
  const ox = out(box.width);
  const oy = out(box.height);
  if (isCorner(h)) {
    return {
      left: box.x + (h.includes("w") ? -ox : box.width + ox) + "px",
      top: box.y + (h.includes("n") ? -oy : box.height + oy) + "px",
    };
  }
  if (h === "n" || h === "s") {
    const w = Math.max(8, box.width - 10);
    return {
      left: box.x + (box.width - w) / 2 + "px",
      top: box.y + (h === "n" ? -oy : box.height + oy) - 4 + "px",
      width: w + "px",
      height: "8px",
    };
  }
  const hh = Math.max(8, box.height - 10);
  return {
    left: box.x + (h === "w" ? -ox : box.width + ox) - 4 + "px",
    top: box.y + (box.height - hh) / 2 + "px",
    width: "8px",
    height: hh + "px",
  };
}
/** The tools that pick and move layers: Move, and Scale (whose handles scale instead of resizing). */
const picking = () => B.tool === "move" || B.tool === "scale";

function sizeLabel(id, boxOrObb) {
  const z = B.view.z;
  const box = boxOrObb?.aabb ?? boxOrObb;
  if (node(id)?.type === "vector") return `${round(box.width / z, 1)} × ${round(box.height / z, 1)}`;
  const sz = localSize(id);
  const wPx = sz ? sz.width : box.width / z;
  const hPx = sz ? sz.height : box.height / z;
  const word = (axis, val) => {
    const w = sizeWord(B.board, id, axis);
    const v = Math.round(val);
    return w === "fit" ? `Hug ${v}` : w === "fill" ? `Fill ${v}` : w === "auto" ? `${v}` : /%$/.test(w) ? `${w} ${v}` : String(round(Number(w), 1)) === "NaN" ? `${v}` : w;
  };
  return `${word("width", wPx)} × ${word("height", hPx)}`;
}

/**
 * DevTools-style live canvas highlight while hovering Margin, Padding, Border side, or Edge Pin
 * controls in the inspector: shows exact visual bands or edge glows on the selected layer.
 */
function InspectHoverOverlay({ hover }) {
  const { id, kind, side = "all" } = hover ?? {};
  if (!id || !kind) return null;
  const box = screenBox(id);
  const el = elOf(id);
  if (!box || !el) return null;
  const cs = getComputedStyle(el);
  const z = B.view.z;
  const px = (v) => Math.max(0, (parseFloat(v) || 0) * z);
  const showSide = (s) => side === "all" || side === s || (side === "x" && (s === "left" || s === "right")) || (side === "y" && (s === "top" || s === "bottom"));

  if (kind === "margin") {
    const m = { top: px(cs.marginTop), right: px(cs.marginRight), bottom: px(cs.marginBottom), left: px(cs.marginLeft) };
    const bands = [
      ["top", { left: box.x - m.left, top: box.y - m.top, width: box.width + m.left + m.right, height: m.top }, Math.round(m.top / z)],
      ["bottom", { left: box.x - m.left, top: box.y + box.height, width: box.width + m.left + m.right, height: m.bottom }, Math.round(m.bottom / z)],
      ["left", { left: box.x - m.left, top: box.y, width: m.left, height: box.height }, Math.round(m.left / z)],
      ["right", { left: box.x + box.width, top: box.y, width: m.right, height: box.height }, Math.round(m.right / z)],
    ];
    return html`<div class="bd-ih-wrap" data-inspect-overlay="margin">
      ${bands.map(([s, r, val]) => r.width > 0.5 && r.height > 0.5 && html`<div key=${s} class="bd-ih-band margin ${showSide(s) ? "hi" : ""}" style=${{ left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px" }}>
        ${showSide(s) && val > 0 && Math.max(r.width, r.height) >= 18 && html`<span>${val}</span>`}
      </div>`)}
    </div>`;
  }

  if (kind === "padding") {
    const p = { top: px(cs.paddingTop), right: px(cs.paddingRight), bottom: px(cs.paddingBottom), left: px(cs.paddingLeft) };
    const bands = [
      ["top", { left: box.x, top: box.y, width: box.width, height: p.top }, Math.round(p.top / z)],
      ["bottom", { left: box.x, top: box.y + box.height - p.bottom, width: box.width, height: p.bottom }, Math.round(p.bottom / z)],
      ["left", { left: box.x, top: box.y + p.top, width: p.left, height: Math.max(0, box.height - p.top - p.bottom) }, Math.round(p.left / z)],
      ["right", { left: box.x + box.width - p.right, top: box.y + p.top, width: p.right, height: Math.max(0, box.height - p.top - p.bottom) }, Math.round(p.right / z)],
    ];
    return html`<div class="bd-ih-wrap" data-inspect-overlay="padding">
      ${bands.map(([s, r, val]) => r.width > 0.5 && r.height > 0.5 && html`<div key=${s} class="bd-ih-band padding ${showSide(s) ? "hi" : ""}" style=${{ left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px" }}>
        ${showSide(s) && val > 0 && Math.max(r.width, r.height) >= 18 && html`<span>${val}</span>`}
      </div>`)}
    </div>`;
  }

  if (kind === "border") {
    const t = 3;
    const edges = [
      ["top", { left: box.x, top: box.y - 1, width: box.width, height: t }],
      ["right", { left: box.x + box.width - t + 1, top: box.y, width: t, height: box.height }],
      ["bottom", { left: box.x, top: box.y + box.height - t + 1, width: box.width, height: t }],
      ["left", { left: box.x - 1, top: box.y, width: t, height: box.height }],
    ];
    return html`<div class="bd-ih-wrap" data-inspect-overlay="border">
      ${edges.map(([s, r]) => showSide(s) && html`<div key=${s} class="bd-ih-edge" style=${{ left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px" }}></div>`)}
    </div>`;
  }

  if (kind === "pins") {
    const n = node(id);
    const pb = n?.parent ? screenBox(n.parent) : null;
    if (!pb) return null;
    const lines = [
      ["left", { x: pb.x, y: box.y + box.height / 2, w: Math.max(0, box.x - pb.x), h: 1 }, Math.round((box.x - pb.x) / z)],
      ["right", { x: box.x + box.width, y: box.y + box.height / 2, w: Math.max(0, pb.x + pb.width - (box.x + box.width)), h: 1 }, Math.round((pb.x + pb.width - (box.x + box.width)) / z)],
      ["top", { x: box.x + box.width / 2, y: pb.y, w: 1, h: Math.max(0, box.y - pb.y) }, Math.round((box.y - pb.y) / z)],
      ["bottom", { x: box.x + box.width / 2, y: box.y + box.height, w: 1, h: Math.max(0, pb.y + pb.height - (box.y + box.height)) }, Math.round((pb.y + pb.height - (box.y + box.height)) / z)],
    ];
    return html`<div class="bd-ih-wrap" data-inspect-overlay="pins">
      ${lines.map(([s, r, val]) => showSide(s) && (r.w > 1 || r.h > 1) && html`<div key=${s} class="bd-ih-pin ${s === "left" || s === "right" ? "h" : "v"}" style=${{ left: r.x + "px", top: r.y + "px", width: Math.max(1, r.w) + "px", height: Math.max(1, r.h) + "px" }}>
        ${val >= 0 && html`<span>${val}</span>`}
      </div>`)}
    </div>`;
  }
  return null;
}

/**
 * The spacing of a selected flex frame, on the canvas: a subtle bar in the middle of each side's padding
 * (blue) and of each gap between its layers (pink). Pointing at one shades the space it sets and shows
 * its size; dragging it changes it (padding: ⌥ both sides, ⇧ all four, highlighting all changed sides).
 */
function SpacingHandles({ id, box, active }) {
  const n = node(id);
  const el = elOf(id);
  if (!n || !el || el.dataset.lod === "1" || el.dataset.virtual === "1") return null;
  const z = B.view.z;
  const cs = getComputedStyle(el);
  const px = (v) => parseFloat(v) || 0;
  const bw = { top: px(cs.borderTopWidth), right: px(cs.borderRightWidth), bottom: px(cs.borderBottomWidth), left: px(cs.borderLeftWidth) };
  const pad = { top: px(cs.paddingTop), right: px(cs.paddingRight), bottom: px(cs.paddingBottom), left: px(cs.paddingLeft) };
  const inner = { x: box.x + bw.left * z, y: box.y + bw.top * z, width: box.width - (bw.left + bw.right) * z, height: box.height - (bw.top + bw.bottom) * z };
  const spaces = [];
  const bands = {
    top: { x: inner.x, y: inner.y, width: inner.width, height: pad.top * z },
    bottom: { x: inner.x, y: inner.y + inner.height - pad.bottom * z, width: inner.width, height: pad.bottom * z },
    left: { x: inner.x, y: inner.y, width: pad.left * z, height: inner.height },
    right: { x: inner.x + inner.width - pad.right * z, y: inner.y, width: pad.right * z, height: inner.height },
  };
  for (const side of ["top", "bottom", "left", "right"]) {
    if (pad[side] * z < 8 || inner.width < 32 || inner.height < 32) continue;
    spaces.push({ key: `pad-${side}`, rect: bands[side], value: pad[side], across: side === "top" || side === "bottom" });
  }
  // Gaps between the layers in its flow (not when they're spread out, or when scaled gap is below handle threshold).
  const row = !(n.style.flexDirection ?? "row").startsWith("column");
  const spread = /space-/.test(n.style.justifyContent ?? "");
  const gap = px(row ? cs.columnGap : cs.rowGap);
  if (!spread && gap * z >= 4) {
    const kids = (n.children ?? []).filter((k) => { const kn = node(k); return kn && !kn.hidden && kn.style.position !== "absolute" && kn.style.position !== "fixed"; }).map((k) => screenBox(k)).filter(Boolean);
    const content = { x: inner.x + pad.left * z, y: inner.y + pad.top * z, width: inner.width - (pad.left + pad.right) * z, height: inner.height - (pad.top + pad.bottom) * z };
    for (let i = 0; i + 1 < kids.length; i++) {
      const a = kids[i];
      const c = kids[i + 1];
      const r = row ? { x: a.x + a.width, y: content.y, width: c.x - (a.x + a.width), height: content.height } : { x: content.x, y: a.y + a.height, width: content.width, height: c.y - (a.y + a.height) };
      // A wrapped line's first layer starts back at the beginning: that's not a gap to show.
      if ((row ? r.width : r.height) < 4 || (row ? r.width : r.height) > gap * z + 2) continue;
      spaces.push({ key: `gap-${i}`, rect: r, value: gap, across: !row, gap: true });
    }
  }
  return spaces.map((sp) => {
    const on = Boolean(active && (sp.gap ? active.which === "gap" : active.sides ? active.sides.includes(sp.key) : active.which === sp.key));
    const r = sp.rect;
    const len = sp.gap ? 14 : 16;
    const bar = sp.across ? { width: Math.min(len, Math.max(8, r.width - 8)), height: 3 } : { width: 3, height: Math.min(len, Math.max(8, r.height - 8)) };
    return html`<div key=${sp.key} class="bd-space ${sp.gap ? "gap" : "pad"} ${on ? "on" : ""}">
      <div class="bd-space-band" style=${{ left: r.x + "px", top: r.y + "px", width: r.width + "px", height: r.height + "px" }}></div>
      <div class="bd-space-h" data-space=${sp.gap ? "gap" : sp.key} title=${sp.gap ? "Drag to change the gap" : "Drag to change the padding (⌥ both sides, ⇧ all four)"} style=${{ left: r.x + r.width / 2 - bar.width / 2 + "px", top: r.y + r.height / 2 - bar.height / 2 + "px", width: bar.width + "px", height: bar.height + "px", cursor: sp.across ? "ns-resize" : "ew-resize" }}></div>
      <div class="bd-space-v" style=${{ left: r.x + r.width / 2 + "px", top: r.y + r.height / 2 + "px" }}>${Math.round(on ? active.value : sp.value)}</div>
    </div>`;
  });
}

/** Drag a spacing handle: the frame's gap, or one side of its padding (⌥ the opposite side too, ⇧ all four). */
function spaceDrag(e, id, which) {
  e.stopPropagation();
  e.preventDefault();
  const base = B.board;
  const n = node(id);
  const el = elOf(id);
  if (!n || !el) return;
  const cs = getComputedStyle(el);
  const px = (v) => parseFloat(v) || 0;
  const pad = { top: px(cs.paddingTop), right: px(cs.paddingRight), bottom: px(cs.paddingBottom), left: px(cs.paddingLeft) };
  const row = !(n.style.flexDirection ?? "row").startsWith("column");
  const gap0 = px(row ? cs.columnGap : cs.rowGap);
  const opposite = { top: "bottom", bottom: "top", left: "right", right: "left" };
  const z = B.view.z;
  const invM = invertLinear(worldMatrixOf(id));
  let ops = [];
  drag(e, {
    threshold: 0,
    kind: "spacing",
    move: (ev) => {
      const wx = (ev.clientX - e.clientX) / z;
      const wy = (ev.clientY - e.clientY) / z;
      const dx = invM.a * wx + invM.c * wy;
      const dy = invM.b * wx + invM.d * wy;
      if (which === "gap") {
        const v = Math.max(0, Math.round(gap0 + (row ? dx : dy)));
        B.spacing = { which, value: v };
        ops = [{ op: "set", id, style: { gap: `${v}px`, rowGap: null, columnGap: null } }];
      } else {
        const side = which.slice(4);
        const d = side === "top" ? dy : side === "bottom" ? -dy : side === "left" ? dx : -dx;
        const v = Math.max(0, Math.round(pad[side] + d));
        const next = { ...pad, [side]: v };
        let sides = [which];
        if (ev.shiftKey) {
          for (const k of Object.keys(next)) next[k] = v;
          sides = ["pad-top", "pad-right", "pad-bottom", "pad-left"];
        } else if (ev.altKey) {
          next[opposite[side]] = v;
          sides = [which, `pad-${opposite[side]}`];
        }
        B.spacing = { which, value: v, sides };
        ops = [{ op: "set", id, style: { padding: null, paddingTop: `${next.top}px`, paddingRight: `${next.right}px`, paddingBottom: `${next.bottom}px`, paddingLeft: `${next.left}px` } }];
      }
      preview(base, ops);
    },
    up: (ev, moved) => {
      B.spacing = null;
      if (!moved || !ops.length) {
        B.board = base;
        return notify();
      }
      B.board = base;
      commit(ops, { label: which === "gap" ? "Gap" : "Padding" });
    },
    cancel: () => {
      B.spacing = null;
      B.board = base;
      notify();
    },
  });
}

/** Subtle dashed constraint lines from a selected free child to its parent's anchored edges (as Paper shows). */
function ParentPins({ id, box }) {
  const n = node(id);
  if (!n?.parent || inFlow(B.board, id)) return null;
  const pb = screenBox(n.parent);
  if (!pb) return null;
  // Only when the layer sits inside its parent's bounds.
  if (box.x + box.width < pb.x || box.x > pb.x + pb.width || box.y + box.height < pb.y || box.y > pb.y + pb.height) return null;
  const lines = [];
  const pinRight = Boolean(n.style.right && !n.style.left);
  const pinBottom = Boolean(n.style.bottom && !n.style.top);
  const midY = box.y + box.height / 2;
  const midX = box.x + box.width / 2;
  if (pinRight) {
    const w = pb.x + pb.width - (box.x + box.width);
    if (w > 3) lines.push({ k: "r", cls: "h", x: box.x + box.width, y: midY, w, h: 1 });
  } else {
    const w = box.x - pb.x;
    if (w > 3) lines.push({ k: "l", cls: "h", x: pb.x, y: midY, w, h: 1 });
  }
  if (pinBottom) {
    const h = pb.y + pb.height - (box.y + box.height);
    if (h > 3) lines.push({ k: "b", cls: "v", x: midX, y: box.y + box.height, w: 1, h });
  } else {
    const h = box.y - pb.y;
    if (h > 3) lines.push({ k: "t", cls: "v", x: midX, y: pb.y, w: 1, h });
  }
  return lines.map((l) => html`<div key=${"pin-" + l.k} class="bd-cpin ${l.cls}" style=${{ left: l.x + "px", top: l.y + "px", width: l.w + "px", height: l.h + "px" }}></div>`);
}

const RADIUS_CORNERS = [
  { key: "tl", prop: "borderTopLeftRadius", sx: 1, sy: 1 },
  { key: "tr", prop: "borderTopRightRadius", sx: -1, sy: 1 },
  { key: "br", prop: "borderBottomRightRadius", sx: -1, sy: -1 },
  { key: "bl", prop: "borderBottomLeftRadius", sx: 1, sy: -1 },
];

/**
 * Figma-style on-canvas corner radius handles: four delicate circular dots inset inside the corners
 * of a selected frame/rectangle. Dragging adjusts all four corners; ⌥-dragging adjusts just that
 * corner; double-clicking resets to 0.
 */
function RadiusHandles({ id, obb, active }) {
  const n = node(id);
  const el = elOf(id);
  if (!n || !el || n.type !== "frame" || !obb) return null;
  const z = B.view.z;
  const sw = obb.lw * z;
  const sh = obb.lh * z;
  if (sw < 48 || sh < 48) return null;
  const cs = getComputedStyle(el);
  const maxOff = Math.max(11 / z, Math.min(obb.lw, obb.lh) / 2 - 9 / z);
  return RADIUS_CORNERS.map((c) => {
    const r = parseFloat(cs[c.prop]) || 0;
    const off = Math.max(11 / z, Math.min(r, maxOff));
    const u = c.sx > 0 ? off : obb.lw - off;
    const v = c.sy > 0 ? off : obb.lh - off;
    const pt = obb.screenPt(u, v);
    const on = Boolean(active && (active.all || active.corner === c.key));
    return html`<div key=${"rad-" + c.key} class="bd-rad ${on ? "on" : ""}">
      <div class="bd-rad-h" data-radius=${c.key} onDblClick=${(e) => resetRadius(e, id)} title="Drag to round corners (⌥ single corner, double-click to reset)" style=${{ left: pt.x + "px", top: pt.y + "px" }}></div>
      ${on && active.corner === c.key && html`<div class="bd-rad-v" style=${{ left: pt.x + "px", top: pt.y - 16 + "px" }}>${Math.round(active.value)}</div>`}
    </div>`;
  });
}

function radiusDrag(e, id, cornerKey) {
  e.stopPropagation();
  const base = B.board;
  const n = node(id);
  const el = elOf(id);
  const sz = localSize(id);
  if (!n || !el || !sz) return;
  const cDef = RADIUS_CORNERS.find((c) => c.key === cornerKey);
  if (!cDef) return;
  const cs = getComputedStyle(el);
  const r0 = Object.fromEntries(RADIUS_CORNERS.map((c) => [c.key, parseFloat(cs[c.prop]) || 0]));
  const maxR = Math.floor(Math.min(sz.width, sz.height) / 2);
  const z = B.view.z;
  const invM = invertLinear(worldMatrixOf(id));
  let ops = [];
  drag(e, {
    threshold: 1,
    kind: "radius",
    move: (ev) => {
      const wx = (ev.clientX - e.clientX) / z;
      const wy = (ev.clientY - e.clientY) / z;
      const dx = (invM.a * wx + invM.c * wy) * cDef.sx;
      const dy = (invM.b * wx + invM.d * wy) * cDef.sy;
      // Diagonal projection inward increases radius, outward decreases.
      const delta = (dx + dy) * 0.65;
      const v = Math.max(0, Math.min(maxR, Math.round(r0[cornerKey] + delta)));
      if (ev.altKey) {
        B.radius = { corner: cornerKey, value: v, all: false };
        const style = { borderRadius: null };
        for (const c of RADIUS_CORNERS) style[c.prop] = `${c.key === cornerKey ? v : Math.round(r0[c.key])}px`;
        ops = [{ op: "set", id, style }];
      } else {
        B.radius = { corner: cornerKey, value: v, all: true };
        ops = [{ op: "set", id, style: { borderRadius: v ? `${v}px` : null, borderTopLeftRadius: null, borderTopRightRadius: null, borderBottomRightRadius: null, borderBottomLeftRadius: null } }];
      }
      preview(base, ops);
    },
    up: (ev, moved) => {
      B.radius = null;
      if (!moved || !ops.length) {
        B.board = base;
        return notify();
      }
      B.board = base;
      commit(ops, { label: "Corner radius" });
    },
    cancel: () => {
      B.radius = null;
      B.board = base;
      notify();
    },
  });
}

function resetRadius(e, id) {
  e.stopPropagation();
  const n = node(id);
  if (!n || n.locked) return;
  commit([{ op: "set", id, style: { borderRadius: null, borderTopLeftRadius: null, borderTopRightRadius: null, borderBottomRightRadius: null, borderBottomLeftRadius: null } }], { label: "Corner radius" });
}

/**
 * Figma Smart Selection detector: when 2+ unlocked free siblings in the same parent are laid out
 * cleanly in a single row or column with uniform spacing (<= 2px variance), return their ordered
 * boxes and inter-item gaps so pink spacing bars and center reorder circles can be dragged on canvas.
 */
function detectSmartSelection(ids) {
  if (!ids || ids.length < 3) return null;
  const p0 = node(ids[0])?.parent ?? null;
  if (ids.some((id) => (node(id)?.parent ?? null) !== p0 || inFlow(B.board, id) || isVector(id))) return null;
  const items = ids.map((id) => ({ id, w: worldBox(id), s: screenBox(id) })).filter((o) => o.w && o.s);
  if (items.length !== ids.length) return null;
  const checkAxis = (axis) => {
    const isX = axis === "x";
    const sorted = items.slice().sort((a, b) => (isX ? a.w.x - b.w.x : a.w.y - b.w.y));
    const gaps = [];
    for (let i = 0; i + 1 < sorted.length; i++) {
      const a = sorted[i].w;
      const b = sorted[i + 1].w;
      // Cross-axis must overlap; main-axis must not overlap.
      const crossOverlap = isX ? Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y) : Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
      if (crossOverlap <= 2) return null;
      const g = isX ? b.x - (a.x + a.width) : b.y - (a.y + a.height);
      if (g < -0.5) return null;
      gaps.push(g);
    }
    const minG = Math.min(...gaps);
    const maxG = Math.max(...gaps);
    if (maxG - minG > 2.5) return null;
    const avg = gaps.reduce((sum, g) => sum + g, 0) / gaps.length;
    const screenGaps = [];
    for (let i = 0; i + 1 < sorted.length; i++) {
      const a = sorted[i].s;
      const b = sorted[i + 1].s;
      if (isX) {
        const y0 = Math.min(a.y, b.y);
        const y1 = Math.max(a.y + a.height, b.y + b.height);
        screenGaps.push({ x: a.x + a.width, y: y0, width: Math.max(0, b.x - (a.x + a.width)), height: y1 - y0 });
      } else {
        const x0 = Math.min(a.x, b.x);
        const x1 = Math.max(a.x + a.width, b.x + b.width);
        screenGaps.push({ x: x0, y: a.y + a.height, width: x1 - x0, height: Math.max(0, b.y - (a.y + a.height)) });
      }
    }
    return { axis, ordered: sorted, gap: Math.round(avg), gaps: screenGaps };
  };
  return checkAxis("x") || checkAxis("y");
}

function SmartHandles({ ids, active }) {
  const smart = detectSmartSelection(ids);
  if (!smart) return null;
  const isX = smart.axis === "x";
  return html`
    ${smart.gaps.map((r, i) => {
      const on = active?.kind === "gap";
      const bar = isX ? { width: 3, height: Math.min(18, Math.max(10, r.height * 0.28)) } : { width: Math.min(18, Math.max(10, r.width * 0.28)), height: 3 };
      return html`<div key=${"sg-" + i} class="bd-smart-gap ${on ? "on" : ""}">
        <div class="bd-smart-gap-band" style=${{ left: r.x + "px", top: r.y + "px", width: r.width + "px", height: r.height + "px" }}></div>
        <div class="bd-smart-gap-h" data-smart-gap=${i} title="Drag to adjust spacing between selected layers" style=${{ left: r.x + r.width / 2 - bar.width / 2 + "px", top: r.y + r.height / 2 - bar.height / 2 + "px", width: bar.width + "px", height: bar.height + "px", cursor: isX ? "ew-resize" : "ns-resize" }}></div>
        <div class="bd-smart-gap-v" style=${{ left: r.x + r.width / 2 + "px", top: r.y + r.height / 2 + "px" }}>${Math.round(on ? active.value : smart.gap)}</div>
      </div>`;
    })}
    ${smart.ordered.map((o, i) => {
      const on = active?.kind === "reorder" && active.id === o.id;
      return html`<div key=${"sd-" + o.id} class="bd-smart-dot ${on ? "on" : ""}" data-smart-dot=${o.id} data-smart-idx=${i} title="Drag to swap position" style=${{ left: o.s.x + o.s.width / 2 + "px", top: o.s.y + o.s.height / 2 + "px" }}></div>`;
    })}
  `;
}

function smartSpaceDrag(e, ids, gapIndex) {
  e.stopPropagation();
  e.preventDefault();
  const smart = detectSmartSelection(ids);
  if (!smart) return;
  const base = B.board;
  const isX = smart.axis === "x";
  const z = B.view.z;
  const starts = Object.fromEntries(smart.ordered.map((o) => [o.id, placeOf(o.id)]));
  const gap0 = smart.gap;
  let ops = [];
  drag(e, {
    threshold: 0,
    kind: "smart",
    move: (ev) => {
      const delta = (isX ? ev.clientX - e.clientX : ev.clientY - e.clientY) / z;
      const v = Math.max(0, Math.round(gap0 + delta));
      const dGap = v - gap0;
      const anchor = ev.altKey ? (smart.ordered.length - 1) / 2 : 0;
      ops = smart.ordered.map((o, i) => {
        const shift = Math.round((i - anchor) * dGap);
        const st = base.nodes[o.id]?.style ?? {};
        return {
          op: "set",
          id: o.id,
          style: isX
            ? { left: `${starts[o.id].left + shift}px`, ...(st.right != null ? { right: null } : {}) }
            : { top: `${starts[o.id].top + shift}px`, ...(st.bottom != null ? { bottom: null } : {}) },
        };
      });
      B.smart = { kind: "gap", value: v, index: gapIndex };
      preview(base, ops);
    },
    up: (ev, moved) => {
      B.smart = null;
      if (!moved || !ops.length) {
        B.board = base;
        return notify();
      }
      B.board = base;
      commit(ops, { label: "Spacing" });
    },
    cancel: () => {
      B.smart = null;
      B.board = base;
      notify();
    },
  });
}

function smartReorderDrag(e, ids, draggedId) {
  e.stopPropagation();
  e.preventDefault();
  const smart = detectSmartSelection(ids);
  if (!smart) return;
  const base = B.board;
  const isX = smart.axis === "x";
  const z = B.view.z;
  const starts = Object.fromEntries(smart.ordered.map((o) => [o.id, placeOf(o.id)]));
  const origOrder = smart.ordered.map((o) => o.id);
  const origIdx = origOrder.indexOf(draggedId);
  if (origIdx < 0) return;
  const firstStart = isX ? starts[origOrder[0]].left : starts[origOrder[0]].top;
  const sizes = Object.fromEntries(smart.ordered.map((o) => [o.id, isX ? o.w.width : o.w.height]));
  const c = getCanvasRect();
  let curIdx = origIdx;
  let ops = [];
  drag(e, {
    threshold: 2,
    kind: "smart",
    move: (ev) => {
      const p = isX ? ev.clientX - c.left : ev.clientY - c.top;
      let target = origOrder.length - 1;
      for (let i = 0; i < smart.ordered.length; i++) {
        const r = smart.ordered[i].s;
        if (p < (isX ? r.x + r.width / 2 : r.y + r.height / 2)) {
          target = i;
          break;
        }
      }
      curIdx = target;
      const nextOrder = origOrder.filter((x) => x !== draggedId);
      nextOrder.splice(curIdx, 0, draggedId);
      let pos = firstStart;
      ops = nextOrder.map((id) => {
        const at = Math.round(pos);
        pos += sizes[id] + smart.gap;
        const st = base.nodes[id]?.style ?? {};
        return {
          op: "set",
          id,
          style: isX
            ? { left: `${at}px`, ...(st.right != null ? { right: null } : {}) }
            : { top: `${at}px`, ...(st.bottom != null ? { bottom: null } : {}) },
        };
      });
      B.smart = { kind: "reorder", id: draggedId, to: curIdx };
      preview(base, ops);
    },
    up: (ev, moved) => {
      B.smart = null;
      if (!moved || curIdx === origIdx || !ops.length) {
        B.board = base;
        return notify();
      }
      B.board = base;
      commit(ops, { label: "Reorder" });
    },
    cancel: () => {
      B.smart = null;
      B.board = base;
      notify();
    },
  });
}

/**
 * Double-click a resize handle on canvas (as in Figma):
 * - On a Flex frame or Text layer: sets that axis (or both axes for a corner) to Hug Contents.
 * - On a Free frame with visible children: resizes that edge (or all four sides) tightly to fit its children.
 */
function hugOrFitHandle(e, id, h) {
  e.stopPropagation();
  clearTimeout(throughTimer);
  const n = node(id);
  if (!n || n.locked || isVector(id)) return;
  const doX = h.includes("e") || h.includes("w");
  const doY = h.includes("n") || h.includes("s");
  if (n.type === "text" || isFlex(n)) {
    const style = {};
    const parent = n.parent ? node(n.parent) : null;
    const parentRow = parent && isFlex(parent) && !(parent.style.flexDirection ?? "row").startsWith("column");
    if (doX) {
      style.width = null;
      if (parentRow) Object.assign(style, { flexGrow: null, flexBasis: null, flex: null });
      if (parent && !parentRow && n.style.alignSelf === "stretch") style.alignSelf = null;
    }
    if (doY) {
      style.height = null;
      if (parent && !parentRow && isFlex(parent)) Object.assign(style, { flexGrow: null, flexBasis: null, flex: null });
      if (parentRow && n.style.alignSelf === "stretch") style.alignSelf = null;
    }
    return commit([{ op: "set", id, style }], { label: "Hug contents" });
  }
  if (n.type === "frame" && !isGrid(n) && n.children?.length) {
    const fb = worldBox(id);
    const el = elOf(id);
    if (!fb || !el) return;
    const kids = n.children.filter((c) => node(c) && !node(c).hidden);
    const kBoxes = kids.map((c) => ({ id: c, b: worldBox(c) })).filter((o) => o.b);
    if (!kBoxes.length) return;
    const cs = getComputedStyle(el);
    const px = (v) => parseFloat(v) || 0;
    const bl = px(cs.borderLeftWidth), br = px(cs.borderRightWidth), bt = px(cs.borderTopWidth), bb = px(cs.borderBottomWidth);
    const minX = Math.min(...kBoxes.map((o) => o.b.x));
    const minY = Math.min(...kBoxes.map((o) => o.b.y));
    const maxX = Math.max(...kBoxes.map((o) => o.b.x + o.b.width));
    const maxY = Math.max(...kBoxes.map((o) => o.b.y + o.b.height));
    const free = !inFlow(B.board, id);
    const start = free ? placeOf(id) : null;
    const style = {};
    let dLeft = 0;
    let dTop = 0;
    const fitAll = isCorner(h);
    const newLeft = fitAll || h.includes("w") ? minX - bl : fb.x;
    const newRight = fitAll || h.includes("e") ? maxX + br : fb.x + fb.width;
    const newTop = fitAll || h.includes("n") ? minY - bt : fb.y;
    const newBottom = fitAll || h.includes("s") ? maxY + bb : fb.y + fb.height;
    if (doX) {
      dLeft = Math.round(newLeft - fb.x);
      style.width = `${Math.max(1, Math.round(newRight - newLeft))}px`;
      if (free && dLeft) style.left = `${Math.round(start.left + dLeft)}px`;
    }
    if (doY) {
      dTop = Math.round(newTop - fb.y);
      style.height = `${Math.max(1, Math.round(newBottom - newTop))}px`;
      if (free && dTop) style.top = `${Math.round(start.top + dTop)}px`;
    }
    const ops = [{ op: "set", id, style }];
    if (dLeft || dTop) {
      for (const c of kids) {
        if (inFlow(B.board, c)) continue;
        const cp = placeOf(c);
        ops.push({ op: "set", id: c, style: { left: `${Math.round(cp.left - dLeft)}px`, top: `${Math.round(cp.top - dTop)}px` } });
      }
    }
    commit(ops, { label: "Resize to fit" });
  }
}

/**
 * A component set's own marks on the canvas, while it (or one of its variants) is selected or under
 * the pointer: each variant's values just above it, where the set's padding leaves room, so the
 * variants can be told apart without the layers; and a + on the side the set grows towards, to add
 * one (after the selected variant, or at the end).
 */
function variantChrome(b, one, { busy, locked }) {
  const n = one && node(one);
  const hoverSet = !one && b.hover && node(b.hover)?.isComponentSet ? b.hover : null;
  const setId = n?.isComponentSet ? one : n?.isComponent && n.parent && node(n.parent)?.isComponentSet ? n.parent : hoverSet;
  if (!setId) return null;
  const sr = screenBox(setId);
  if (!sr) return null;
  const boxes = variantsOf(B.board, setId).map((v) => [v, screenBox(v.id)]).filter(([, r]) => r);
  const tags = boxes.map(([v, r]) => {
    // Room above: up to the set's edge, or the variant above this one.
    const above = boxes.reduce((y, [w, q]) => (w !== v && q.y + q.height <= r.y + 1 && q.x < r.x + r.width && q.x + q.width > r.x ? Math.max(y, q.y + q.height) : y), sr.y);
    if (r.y - above < 15 || r.width < 24) return null;
    const values = Object.values(parseVariantName(v.name));
    return html`<button type="button" key=${"vt" + v.id} class="bd-var-tag ${b.sel.includes(v.id) ? "on" : ""}" style=${{ left: r.x + "px", top: r.y - 15 + "px", maxWidth: r.width + "px" }}
      title=${v.name} onPointerDown=${(e) => e.stopPropagation()} onClick=${(e) => (e.stopPropagation(), select(v.id))}>${values.length ? values.join(" · ") : v.name}</button>`;
  });
  const canAdd = setId !== hoverSet && !busy && !locked && !b.versionPreview;
  const column = /column/.test(node(setId).style?.flexDirection ?? "");
  // Beside a row of variants; under a column, below the size label when the set itself is selected.
  const at = column ? { left: sr.x + sr.width / 2 + "px", top: sr.y + sr.height + (one === setId ? 44 : 18) + "px" } : { left: sr.x + sr.width + 18 + "px", top: sr.y + sr.height / 2 + "px" };
  return html`${tags}${canAdd && html`<button type="button" class="bd-var-add" style=${at} title=${n?.isComponentSet ? "Add a variant" : "Add a variant after this one"} aria-label="Add a variant"
    onPointerDown=${(e) => e.stopPropagation()} onClick=${(e) => (e.stopPropagation(), addVariant(one))}><${Icon} n="plus" s=${12} w=${2} /></button>`}`;
}

/**
 * Isolated hover-outline overlay: gliding the pointer across layers updates only this tiny node
 * (plus direct .hovered class toggle on artboard labels) without re-rendering Overlay().
 */
function HoverOverlay() {
  const b = useBoard(["guides", "drop", "dropFlash", "undoCue", "spacing", "radius", "smart", "inspectHover", "words", "presence", "peers", "following", "vecHover", "pencilDraft", "nudging", "aiPrompt"]);
  const ref = useRef(null);
  const lastLabelRef = useRef(null);
  const lastHoverCompSet = useRef(false);
  useLayoutEffect(() => {
    cam.hoverEl = ref.current;
    return () => {
      if (cam.hoverEl === ref.current) cam.hoverEl = null;
    };
  }, []);
  useLayoutEffect(() => {
    const prev = lastLabelRef.current;
    const next = b.hover && cam.overlay ? cam.overlay.querySelector(`.bd-label[data-label="${b.hover}"]`) : null;
    if (prev && prev !== next && prev.isConnected) prev.classList.remove("hovered");
    if (next) next.classList.add("hovered");
    lastLabelRef.current = next;
    // Notify full Overlay only when hover affects Option-measure distances or component-set variant chips.
    const hn = b.hover ? node(b.hover) : null;
    const isCompSetHover = Boolean(hn && (hn.isComponentSet || (hn.isComponent && hn.parent && node(hn.parent)?.isComponentSet)));
    if (altDown || isCompSetHover || lastHoverCompSet.current) {
      lastHoverCompSet.current = isCompSetHover;
      overlayListener?.();
    }
  });
  if (!canvasEl.current || b.vecEdit || b.dragging || altDown || !b.hover || b.sel.includes(b.hover)) {
    return html`<div class="bd-overlay bd-hover-layer" ref=${ref}></div>`;
  }
  const hoverObb = screenOBB(b.hover);
  const hover = hoverObb?.aabb ?? null;
  if (!hover) return html`<div class="bd-overlay bd-hover-layer" ref=${ref}></div>`;
  const hn = node(b.hover);
  const hoverIsComp = Boolean(hn && (hn.isComponentSet || hn.isComponent || hn.instanceOf));
  const hoverKids = [];
  if (!cmdDown && hn?.type === "frame" && hn.parent && hn.children?.length) {
    for (const cid of hn.children) {
      if (hoverKids.length >= 32) break;
      const cn = node(cid);
      if (!cn || cn.hidden) continue;
      const r = screenBox(cid);
      if (r && r.width >= 3 && r.height >= 3) hoverKids.push([cid, r]);
    }
  }
  const hoverStyle = hoverObb.isAxisAligned
    ? { left: 0, top: 0, width: hover.width + "px", height: hover.height + "px", transform: `translate3d(${hover.x}px, ${hover.y}px, 0)` }
    : obbBoxStyle(hoverObb);
  return html`<div class="bd-overlay bd-hover-layer" ref=${ref}>
    ${hoverKids.map(([id, r]) => html`<div key=${"hk" + id} data-hid=${id} class="bd-hover-child" style=${{ left: 0, top: 0, width: r.width + "px", height: r.height + "px", transform: `translate3d(${r.x}px, ${r.y}px, 0)` }}></div>`)}
    <div class="bd-hover ${hoverIsComp ? "comp" : ""}" data-hid=${hoverObb.isAxisAligned ? b.hover : undefined} style=${hoverStyle}></div>
  </div>`;
}

const isTransparentCss = (v) => {
  if (!v) return true;
  const s = String(v).trim().toLowerCase();
  if (!s || s === "none" || s === "transparent") return true;
  const m = /^rgba?\([^)]*[,/]\s*([0-9.]+)\s*\)$/.exec(s);
  return Boolean(m && Number(m[1]) <= 0.01);
};

function hasFrameSurface(n) {
  if (!n) return false;
  if (n.shader || n.effects?.length) return true;
  const st = n.style ?? {};
  if (!isTransparentCss(st.backgroundColor)) return true;
  if (!isTransparentCss(st.background)) return true;
  if (st.backgroundImage && st.backgroundImage !== "none") return true;
  if (st.backdropFilter && st.backdropFilter !== "none") return true;
  if (st.boxShadow && st.boxShadow !== "none") return true;
  for (const k of ["border", "borderTop", "borderRight", "borderBottom", "borderLeft"]) {
    const bv = st[k];
    if (!bv) continue;
    const parts = String(bv).trim().split(/\s+/);
    if (parts[0] && !/^(none|0(px)?)$/i.test(parts[0])) return true;
  }
  if (st.borderWidth && parseFloat(st.borderWidth) > 0 && st.borderStyle !== "none") return true;
  if (st.outline && !/^(none|0(px)?)$/i.test(String(st.outline).trim())) return true;
  return false;
}

/** True for transparent canvas title/caption frames (e.g. "Row title", "Label · Direction A") that shouldn't print a redundant label above their own text. */
function isQuietLabelRoot(n, worldH) {
  if (!n || n.isComponent || n.isComponentSet || n.instanceOf) return false;
  if (!n.children?.length) return false;
  if (hasFrameSurface(n)) return false;
  return worldH > 0 && worldH <= 180;
}

const rectsOverlap = (a, b) => a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
const rectContains = (outer, inner) =>
  outer.x <= inner.x + 2 && outer.y <= inner.y + 2 && outer.x + outer.width >= inner.x + inner.width - 2 && outer.y + outer.height >= inner.y + inner.height - 2;
const estimateLabelWidth = (rn, comp, hasAgent) =>
  Math.max(44, Math.min(280, (rn?.name?.length ?? 8) * 6.8 + (comp ? 18 : 0) + (hasAgent ? 86 : 0) + 10));

function Overlay() {
  // Ignores pointer hover & vector hover (handled in HoverOverlay / VectorOverlay); re-syncs cleanly for view, sel, drag, guides.
  const b = useBoard(["hover", "vecHover"]);
  const [, setOverlayTick] = useState(0);
  const overlayRef = useRef(null);
  useLayoutEffect(() => {
    const ov = overlayRef.current;
    cam.overlay = ov;
    overlayDrawnView = { x: B.view.x, y: B.view.y, z: B.view.z };
    clearTimeout(overlayPanTimer);
    overlayPanTimer = 0;
    if (ov && ov.style.transform) ov.style.transform = "";
    if (cam.hoverEl && cam.hoverEl.style.transform) cam.hoverEl.style.transform = "";
    if (overlayZoomSnap?.ixSvg?.isConnected && overlayZoomSnap.ixSvg.style.transform) {
      overlayZoomSnap.ixSvg.style.transform = "";
    }
    // Invalidate pinch snapshot so the next pinch captures fresh overlay DOM lazily (zero querySelectorAll on clicks/edits).
    overlayZoomSnap = null;
  });
  useLayoutEffect(() => {
    overlayListener = () => setOverlayTick((t) => t + 1);
    return () => {
      overlayListener = null;
      if (cam.overlay === overlayRef.current) cam.overlay = null;
      overlayZoomSnap = null;
    };
  }, []);
  const page = currentPage();
  if (!canvasEl.current || !page) return null;
  // Artboards (frames on the page) carry their names above them; a loose picture or shape doesn't.
  const roots = page.children.filter((id) => b.board.nodes[id] && !b.board.nodes[id].hidden && b.board.nodes[id].type === "frame");
  const one = b.sel.length === 1 ? b.sel[0] : null;
  // While something is being dragged, only what helps with it shows: the size while resizing.
  const busy = b.dragging;
  const sel = b.sel.map((id) => [id, screenOBB(id)]).filter(([, r]) => r);
  const boxObb = one ? screenOBB(one) : null;
  const box = boxObb?.aabb ?? null;
  const locked = one && node(one)?.locked;
  const movable = b.sel.length > 1 && !b.editing ? b.sel.filter((id) => !node(id)?.locked) : [];
  const group = movable.length > 1 ? unionOf(movable.map(screenBox).filter(Boolean)) : null;
  // Immediate nested parent container of the current selection: dashed scope outline so nesting depth always reads.
  const parentScopes = [];
  if (!busy && !altDown && b.sel.length) {
    const seen = new Set();
    for (const sid of b.sel) {
      const p = node(sid)?.parent;
      if (!p || seen.has(p) || b.sel.includes(p)) continue;
      const pn = node(p);
      if (!pn?.parent) continue;
      seen.add(p);
      const r = screenBox(p);
      if (r) parentScopes.push([p, r]);
    }
  }
  // Each agent marks the artboard it's on now (its latest move), in its own colour and with its name.
  const onIt = agentArtboards();
  const cr = getCanvasRect();
  const isCompNode = (id) => {
    const n = id && node(id);
    return Boolean(n && (n.isComponentSet || n.isComponent || n.instanceOf));
  };
  const oneIsComp = isCompNode(one);
  // Precompute all top-level screen boxes and selection chrome obstacles so canvas frame labels
  // automatically step out of the way instead of printing over adjacent titles, badges, or UI.
  const allRootBoxes = [];
  for (const cid of page.children) {
    const cn = b.board.nodes[cid];
    if (!cn || cn.hidden) continue;
    const sr = screenBox(cid);
    if (sr && sr.width > 0 && sr.height > 0) allRootBoxes.push({ id: cid, ...sr });
  }
  const selObstacles = [];
  if (!b.vecEdit && !busy) {
    for (const [sid, obb] of sel) {
      if (obb?.aabb) selObstacles.push({ ownerId: sid, ...obb.aabb });
    }
    if (box && !b.editing) {
      selObstacles.push({ ownerId: one, x: box.x + box.width / 2 - 76, y: box.y + box.height + 4, width: 152, height: 26 });
    } else if (group) {
      selObstacles.push({ ownerId: null, ...group });
      selObstacles.push({ ownerId: null, x: group.x + group.width / 2 - 76, y: group.y + group.height + 4, width: 152, height: 26 });
    }
  }
  const placedLabels = [];
  return html`<div class="bd-overlay ${b.nudging ? "nudging" : ""}" ref=${overlayRef}>
    ${roots.map((id) => {
      const r = screenBox(id);
      if (!r || r.x + r.width < -640 || r.x > cr.width + 640 || r.y + r.height < -640 || r.y - 26 > cr.height + 640) return null;
      const agent = onIt.get(id);
      const selected = b.sel.includes(id);
      const rn = b.board.nodes[id];
      const comp = Boolean(rn && (rn.isComponentSet || rn.isComponent || rn.instanceOf));
      const writing = agent && !["look", "read"].includes(agent.doing);
      if (!b.showLabels && !agent) return null;
      const estW = estimateLabelWidth(rn, comp, Boolean(agent));
      const wb = worldBox(id);
      const quiet = isQuietLabelRoot(rn, wb?.height ?? 0);
      const tooSmall = r.width < 44 || r.height < 18;
      const lBox = { x: r.x - 2, y: r.y - 23, width: Math.min(Math.max(40, r.width), estW) + 4, height: 22 };
      let collides = false;
      if (!agent) {
        for (const ob of allRootBoxes) {
          if (ob.id === id) continue;
          if (rectContains(ob, r)) continue;
          if (rectsOverlap(lBox, ob)) { collides = true; break; }
        }
        if (!collides) {
          for (const ob of selObstacles) {
            if (ob.ownerId === id) continue;
            if (rectsOverlap(lBox, ob)) { collides = true; break; }
          }
        }
        if (!collides) {
          for (const pl of placedLabels) {
            if (rectsOverlap(lBox, pl)) { collides = true; break; }
          }
        }
      }
      const autoHide = !agent && (quiet || tooSmall || collides);
      const pill = !agent && (collides || quiet);
      if (!autoHide) placedLabels.push(lBox);
      return html`<div key=${id} class="bd-label ${selected ? "on" : ""} ${b.hover === id ? "hovered" : ""} ${agent ? "working" : ""} ${comp ? "comp" : ""} ${autoHide ? "auto-hide" : ""} ${pill ? "pill" : ""}" style=${{ left: 0, top: 0, transform: `translate3d(${r.x}px, ${r.y - 22}px, 0)`, maxWidth: Math.max(40, r.width) + "px", "--c": agent ? colourOf(agent.key) : undefined }} data-label=${id} data-est-w=${Math.round(estW)} data-quiet=${quiet ? "1" : undefined}>
        ${agent && html`<span class="bd-agent"><i></i>${agent.name}</span>`}
        ${comp && html`<${Icon} n=${rn.isComponentSet ? "componentSet" : rn.isComponent ? "component" : "instance"} s=${11} />`}
        <span class="t">${rn.name}</span></div>
        ${writing && html`<div class="bd-working" style=${{ left: r.x - 2 + "px", top: r.y - 2 + "px", width: r.width + 4 + "px", height: r.height + 4 + "px", "--c": colourOf(agent.key) }}></div>`}`;
    })}
    <${GridOverlay} />
    ${!b.vecEdit && parentScopes.map(([id, r]) => html`<div key=${"ps" + id} data-scope-id=${id} class="bd-parent-scope" style=${{ left: r.x + "px", top: r.y + "px", width: r.width + "px", height: r.height + "px" }}></div>`)}
    ${!b.vecEdit && box && !busy && !altDown && !b.editing && html`<${ParentPins} id=${one} box=${box} />`}
    ${!b.vecEdit && sel.map(([id, obb]) => html`<div key=${id} data-sel-id=${id} class="bd-sel ${node(id)?.locked ? "locked" : ""} ${isCompNode(id) ? "comp" : ""} ${altDown && one === id && !busy ? "measuring" : ""}" style=${obbBoxStyle(obb)}></div>`)}
    ${!b.vecEdit && !busy && html`<${MaskLines} />`}
    ${!b.vecEdit && !busy && !b.editing && one && html`<${InteractionLines} one=${one} screenBox=${screenBox} />`}
    ${!b.vecEdit && !busy && b.inspectHover && html`<${InspectHoverOverlay} hover=${b.inspectHover} />`}
    ${!b.vecEdit && !b.versionPreview && box && boxObb?.isAxisAligned && !locked && !b.editing && picking() && (!busy || busy === "spacing") && isFlex(node(one)) && html`<${SpacingHandles} id=${one} box=${box} active=${b.spacing} />`}
    ${!b.vecEdit && !b.versionPreview && boxObb && !locked && !b.editing && picking() && (!busy || busy === "radius") && html`<${RadiusHandles} id=${one} obb=${boxObb} active=${b.radius} />`}
    ${!b.vecEdit && !b.versionPreview && boxObb && !locked && !b.editing && picking() && !busy &&
    HANDLES.map((h) => html`<div key=${h} class="bd-handle ${isCorner(h) ? "corner" : "edge"} ${oneIsComp ? "comp" : ""} h-${h}" data-handle=${h} onDblClick=${(e) => hugOrFitHandle(e, one, h)} style=${handleStyle(boxObb, h)}></div>`)}
    ${!b.vecEdit && box && !b.editing && (!busy || busy === "resize" || busy === "scale") && html`<div class="bd-size ${oneIsComp ? "comp" : ""}" style=${{ left: box.x + box.width / 2 + "px", top: box.y + box.height + 8 + "px" }}>${sizeLabel(one, boxObb)}${busy === "scale" && b.scaling ? ` · ${Math.round(b.scaling * 100)}%` : ""}</div>`}
    ${!b.vecEdit && !b.versionPreview && !b.editing && variantChrome(b, one, { busy, locked })}
    ${!b.vecEdit && group && html`<div class="bd-group" style=${{ left: group.x + "px", top: group.y + "px", width: group.width + "px", height: group.height + "px" }}></div>
      ${!b.versionPreview && picking() && (!busy || busy === "smart") && html`<${SmartHandles} ids=${movable} active=${b.smart} />`}
      ${!b.versionPreview && picking() && !busy && HANDLES.map((h) => html`<div key=${h} class="bd-handle ${isCorner(h) ? "corner" : "edge"} h-${h}" data-handle=${h} data-group="1" style=${handleStyle(group, h)}></div>`)}
      ${(!busy || busy === "resize" || busy === "scale") && html`<div class="bd-size" style=${{ left: group.x + group.width / 2 + "px", top: group.y + group.height + 8 + "px" }}>${Math.round(group.width / b.view.z)} × ${Math.round(group.height / b.view.z)}${busy === "scale" && b.scaling ? ` · ${Math.round(b.scaling * 100)}%` : ""}</div>`}`}
    ${!b.vecEdit && box && !busy && !b.editing && node(one)?.type === "video" && html`<${VideoBadge} key=${one} id=${one} box=${box} />`}
    ${!b.vecEdit && altDown && one && !busy && html`<${Distances} from=${one} to=${b.hover && b.hover !== one ? b.hover : node(one)?.parent} />`}
    ${b.drop?.into && (() => {
      const r = screenBox(b.drop.into);
      const nm = node(b.drop.into)?.name;
      return r && html`<div class="bd-drop-into" style=${{ left: r.x + "px", top: r.y + "px", width: r.width + "px", height: r.height + "px" }}>
        ${nm && r.width >= 36 && r.height >= 20 && b.drop.showTag !== false && html`<span class="bd-drop-tag">${nm}</span>`}
      </div>`;
    })()}
    ${b.dropFlash?.id && (() => {
      const r = screenBox(b.dropFlash.id);
      return r && html`<div key=${`df-${b.dropFlash.id}-${b.dropFlash.at}`} class="bd-drop-settled" style=${{ left: r.x + "px", top: r.y + "px", width: r.width + "px", height: r.height + "px" }}></div>`;
    })()}
    ${b.drop?.willWrap?.map((wid) => {
      const r = screenBox(wid);
      return r && html`<div key=${"ww" + wid} class="bd-will-wrap" style=${{ left: r.x + "px", top: r.y + "px", width: r.width + "px", height: r.height + "px" }}></div>`;
    })}
    ${b.drop?.ghosts?.map((g, i) => html`<div key=${"gh" + i} class="bd-ghost ${b.drop.dup ? "dup" : ""}" style=${{ left: g.x + "px", top: g.y + "px", width: g.width + "px", height: g.height + "px", borderRadius: g.radius || undefined, cornerShape: g.cornerShape || undefined }}></div>`)}
    ${b.drop?.line && html`<div class="bd-drop-line ${b.drop.line.width > b.drop.line.height ? "h" : "v"}" style=${{ left: b.drop.line.x + "px", top: b.drop.line.y + "px", width: b.drop.line.width + "px", height: b.drop.line.height + "px" }}></div>`}
    ${b.drop?.rect && html`<div class=${`${b.drop.kind === "marquee" ? "bd-marquee" : b.drop.kind === "comment" ? "bd-carea" : "bd-draw"} ${b.drop.shape ? `shape-${b.drop.shape}` : ""}`} style=${{ left: b.drop.rect.x + "px", top: b.drop.rect.y + "px", width: b.drop.rect.width + "px", height: b.drop.rect.height + "px" }}>
      ${b.drop.label && html`<span class="bd-draw-size">${b.drop.label}</span>`}
    </div>`}
    ${b.drop?.segment && html`<svg class="bd-vec-ov" aria-hidden="true"><line class="bd-vec-seg" x1=${b.drop.segment.x1} y1=${b.drop.segment.y1} x2=${b.drop.segment.x2} y2=${b.drop.segment.y2} /></svg>`}
    ${b.guides.map((g, i) =>
      g.kind === "dist"
        ? html`<div key=${"gd" + i} class="bd-snap-dist ${g.axis === "y" ? "v" : "h"}" style=${g.axis === "y" ? { left: g.x + "px", top: g.y + "px", height: Math.max(1, g.len) + "px" } : { left: g.x + "px", top: g.y + "px", width: Math.max(1, g.len) + "px" }}><span>${Math.round(g.v)}</span></div>`
        : html`<div key=${"g" + i} class="bd-guide ${g.axis}" style=${g.axis === "x" ? { left: g.at + "px", top: g.from + "px", height: Math.max(1, g.to - g.from) + "px" } : { top: g.at + "px", left: g.from + "px", width: Math.max(1, g.to - g.from) + "px" }}></div>
            ${g.pts?.map(([px, py], j) => html`<div key=${"gp" + i + "-" + j} class="bd-guide-pt" style=${{ left: px + "px", top: py + "px" }}></div>`)}`
    )}
    ${(b.vecEdit || b.pencilDraft) && html`<${VectorOverlay} />`}
    <${CommentLayer} />
    ${!busy && (box || group || b.aiPrompt) && html`<${QuickAiOverlay} selBox=${box || group} picking=${picking()} canvasRect=${cr} />`}
  </div>`;
}

// ---------------------------------------------------------------------------------------------
// Video, as Figma has it: the canvas shows a video's first frame; selected, it's marked "Video" and
// has a play button, to watch it right there. Its own settings (sound, loop) apply; selecting
// something else stops it and shows the first frame again.

/** Play or pause a video layer on the canvas. */
export function toggleVideo(id) {
  const v = elOf(id);
  const n = node(id);
  if (!v || !n || n.type !== "video") return;
  if (!v.paused) return v.pause();
  const s = videoSettings(n);
  v.muted = s.muted;
  v.loop = s.loop;
  v.play().catch(() => {
    v.muted = true;
    v.play().catch(() => {});
  });
}

/** A video layer's element and whether it's playing, kept up to date. */
export function useVideo(id) {
  const [, tick] = useState(0);
  useEffect(() => {
    const v = elOf(id);
    if (!v || v.tagName !== "VIDEO") return;
    const on = () => tick((t) => t + 1);
    const events = ["play", "pause", "ended", "timeupdate", "loadedmetadata", "seeked"];
    for (const e of events) v.addEventListener(e, on);
    return () => {
      for (const e of events) v.removeEventListener(e, on);
    };
  }, [id]);
  const v = elOf(id);
  return v && v.tagName === "VIDEO" ? v : null;
}

/** Back to the first frame, as it shows when it isn't being watched. */
function stillAgain(id) {
  const v = elOf(id);
  if (!v || v.tagName !== "VIDEO") return;
  if (!v.paused || v.currentTime > 0) {
    v.pause();
    v.load();
  }
}

function VideoBadge({ id, box }) {
  const v = useVideo(id);
  useEffect(() => () => stillAgain(id), [id]);
  const playing = Boolean(v && !v.paused);
  const big = box.width >= 90 && box.height >= 70;
  return html`<div class="bd-video-tag" style=${{ left: box.x + 8 + "px", top: box.y + 8 + "px" }}><${Icon} n="video" s=${11} />Video</div>
    <button class="bd-video-play ${playing ? "playing" : ""} ${big ? "" : "small"}" title=${playing ? "Pause" : "Play it here"} aria-label=${playing ? "Pause" : "Play"}
      style=${{ left: box.x + box.width / 2 + "px", top: box.y + box.height / 2 + "px" }}
      onPointerDown=${(e) => e.stopPropagation()} onDblClick=${(e) => e.stopPropagation()} onClick=${(e) => (e.stopPropagation(), toggleVideo(id))}>
      <${Icon} n=${playing ? "pause" : "play"} s=${big ? 18 : 12} />
    </button>`;
}

/** The outline of the mask over each selected (or hovered) layer it masks, as Figma shows it: what shows of them. */
function MaskLines() {
  const masks = new Set();
  for (const id of [...B.sel, B.hover]) {
    const m = id && !node(id)?.mask ? maskOf(B.board, id) : null;
    if (m && !B.sel.includes(m) && maskActive(B.board, m)) masks.add(m);
  }
  return [...masks].map((m) => {
    const r = screenBox(m);
    // Its corners as drawn, at the zoom.
    const csM = elOf(m) && node(m).type !== "text" ? getComputedStyle(elOf(m)) : null;
    const radius = csM ? csM.borderRadius.replace(/(-?[\d.]+)px/g, (_, v) => `${Number(v) * B.view.z}px`) : "";
    const cShape = csM?.cornerShape || node(m)?.style?.cornerShape || "";
    return r && html`<div key=${"ml" + m} class="bd-mask-line" style=${{ left: r.x + "px", top: r.y + "px", width: r.width + "px", height: r.height + "px", borderRadius: radius, ...(cShape ? { cornerShape: cShape } : {}) }}></div>`;
  });
}

const unionOf = (boxes) => {
  if (!boxes.length) return null;
  const x = Math.min(...boxes.map((r) => r.x));
  const y = Math.min(...boxes.map((r) => r.y));
  return { x, y, width: Math.max(...boxes.map((r) => r.x + r.width)) - x, height: Math.max(...boxes.map((r) => r.y + r.height)) - y };
};

/** ⌥ held: distances from the selected layer to another (or to its parent's edges), with dashed alignment extensions. */
function Distances({ from, to }) {
  const a = from && screenBox(from);
  const b = to && screenBox(to);
  if (!a || !b) return null;
  const z = B.view.z;
  const lines = [];
  const exts = [];
  const aInB = a.x >= b.x - 0.5 && a.y >= b.y - 0.5 && a.x + a.width <= b.x + b.width + 0.5 && a.y + a.height <= b.y + b.height + 0.5;
  const bInA = !aInB && b.x >= a.x - 0.5 && b.y >= a.y - 0.5 && b.x + b.width <= a.x + a.width + 0.5 && b.y + b.height <= a.y + a.height + 0.5;
  const h = (x1, x2, y) => x2 - x1 > 0.5 && lines.push({ x: x1, y, w: x2 - x1, h: 0, v: (x2 - x1) / z });
  const v = (y1, y2, x) => y2 - y1 > 0.5 && lines.push({ x, y: y1, w: 0, h: y2 - y1, v: (y2 - y1) / z });
  const extH = (x1, x2, y) => x2 - x1 > 1 && exts.push({ axis: "h", x: x1, y, len: x2 - x1 });
  const extV = (y1, y2, x) => y2 - y1 > 1 && exts.push({ axis: "v", x, y: y1, len: y2 - y1 });
  if (aInB || bInA) {
    const inner = aInB ? a : b;
    const outer = aInB ? b : a;
    const midY = inner.y + inner.height / 2;
    const midX = inner.x + inner.width / 2;
    h(outer.x, inner.x, midY);
    h(inner.x + inner.width, outer.x + outer.width, midY);
    v(outer.y, inner.y, midX);
    v(inner.y + inner.height, outer.y + outer.height, midX);
  } else {
    const midY = a.y + a.height / 2;
    const midX = a.x + a.width / 2;
    const oyLo = Math.max(a.y, b.y);
    const oyHi = Math.min(a.y + a.height, b.y + b.height);
    const oxLo = Math.max(a.x, b.x);
    const oxHi = Math.min(a.x + a.width, b.x + b.width);
    const oy = oyLo < oyHi ? (oyLo + oyHi) / 2 : midY;
    const ox = oxLo < oxHi ? (oxLo + oxHi) / 2 : midX;
    const sepX = a.x + a.width <= b.x ? [a.x + a.width, b.x] : b.x + b.width <= a.x ? [b.x + b.width, a.x] : null;
    const sepY = a.y + a.height <= b.y ? [a.y + a.height, b.y] : b.y + b.height <= a.y ? [b.y + b.height, a.y] : null;
    if (sepX) {
      h(sepX[0], sepX[1], oy);
      if (oyLo >= oyHi) extV(Math.min(oy, b.y), Math.max(oy, b.y + b.height), sepX[0] === b.x + b.width ? b.x + b.width : b.x);
    }
    if (sepY) {
      v(sepY[0], sepY[1], ox);
      if (oxLo >= oxHi) extH(Math.min(ox, b.x), Math.max(ox, b.x + b.width), sepY[0] === b.y + b.height ? b.y + b.height : b.y);
    }
    // Side-by-side: show top and bottom edge alignment offsets with dashed extension lines (as Paper does).
    if (sepX && !sepY) {
      const dt = b.y - a.y;
      if (Math.abs(dt) > 0.5) {
        const yMin = Math.min(a.y, b.y);
        const yMax = Math.max(a.y, b.y);
        const at = dt > 0 ? b.x + b.width / 2 : a.x + a.width / 2;
        v(yMin, yMax, at);
        extH(Math.min(a.x, b.x), Math.max(a.x + a.width, b.x + b.width), yMin);
      }
      const ab = a.y + a.height;
      const bb = b.y + b.height;
      if (Math.abs(bb - ab) > 0.5) {
        const yMin = Math.min(ab, bb);
        const yMax = Math.max(ab, bb);
        const at = bb > ab ? a.x + a.width / 2 : b.x + b.width / 2;
        v(yMin, yMax, at);
        extH(Math.min(a.x, b.x), Math.max(a.x + a.width, b.x + b.width), yMax);
      }
    }
    // Stacked: show left and right edge alignment offsets with dashed extension lines.
    if (sepY && !sepX) {
      const dl = b.x - a.x;
      if (Math.abs(dl) > 0.5) {
        const xMin = Math.min(a.x, b.x);
        const xMax = Math.max(a.x, b.x);
        const at = dl > 0 ? b.y + b.height / 2 : a.y + a.height / 2;
        h(xMin, xMax, at);
        extV(Math.min(a.y, b.y), Math.max(a.y + a.height, b.y + b.height), xMin);
      }
      const ar = a.x + a.width;
      const br = b.x + b.width;
      if (Math.abs(br - ar) > 0.5) {
        const xMin = Math.min(ar, br);
        const xMax = Math.max(ar, br);
        const at = br > ar ? a.y + a.height / 2 : b.y + b.height / 2;
        h(xMin, xMax, at);
        extV(Math.min(a.y, b.y), Math.max(a.y + a.height, b.y + b.height), xMax);
      }
    }
  }
  return html`<div class="bd-measure-box" style=${{ left: b.x + "px", top: b.y + "px", width: b.width + "px", height: b.height + "px" }}></div>
    ${exts.map((e, i) => html`<div key=${"me" + i} class="bd-measure-ext ${e.axis}" style=${e.axis === "h" ? { left: e.x + "px", top: e.y + "px", width: e.len + "px" } : { left: e.x + "px", top: e.y + "px", height: e.len + "px" }}></div>`)}
    ${lines.map((l, i) => html`<div key=${i} class="bd-measure ${l.h ? "v" : "h"}" style=${{ left: l.x + "px", top: l.y + "px", width: Math.max(1, l.w) + "px", height: Math.max(1, l.h) + "px" }}>
      <span style=${l.h ? { top: "50%", left: "6px" } : { left: "50%", top: "6px" }}>${Math.round(l.v)}</span></div>`)}`;
}

// ---------------------------------------------------------------------------------------------
// Pointer work

let spaceDown = false;
/** ⌥ held: distances from the selection to the layer under the pointer. */
let altDown = false;
/** ⌘/Ctrl held: deep-pick preview under the pointer. */
let cmdDown = false;
addEventListener("keydown", (e) => {
  if (e.key === "Alt" && !altDown && B.id) {
    altDown = true;
    if (picking() && pointer && !B.dragging) hoverAt(pointer.x, pointer.y, cmdDown);
    notify();
  }
});
addEventListener("keyup", (e) => {
  if (e.key === "Alt" && altDown) {
    altDown = false;
    if (B.id && picking() && pointer && !B.dragging) hoverAt(pointer.x, pointer.y, cmdDown);
    notify();
  }
});
addEventListener("blur", () => {
  const had = altDown || cmdDown || spaceDown;
  altDown = false;
  cmdDown = false;
  spaceDown = false;
  if (had) notify();
});
addEventListener("keydown", (e) => {
  if (e.code === "Space" && !e.repeat && B.id && !B.editing && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName ?? "") && !document.activeElement?.isContentEditable) {
    spaceDown = true;
    e.preventDefault();
    notify();
  }
});
addEventListener("keyup", (e) => {
  if (e.code === "Space" && spaceDown) {
    spaceDown = false;
    notify();
  }
});

/**
 * Every layer under a point on screen, deepest (front-most) first, then the ones holding it: what
 * right-click → Select layer lists.
 */
export function layersAt(clientX, clientY) {
  const out = [];
  for (const el of document.elementsFromPoint(clientX, clientY)) {
    const h = el.closest?.("[data-bid]");
    if (!h || !h.closest(".bd-world")) continue;
    for (const id of [h.dataset.bid, ...ancestors(B.board, h.dataset.bid)]) if (node(id) && !out.includes(id)) out.push(id);
  }
  return out;
}

/** The deepest layer a press on `id` can pick (a locked one passes it to what holds it). */
const deepestFor = (id) => [id, ...ancestors(B.board, id)].find((x) => !node(x)?.locked) ?? null;

const paintsCache = new WeakMap();
/** Whether a frame draws anything itself (pure node.style check, cached per BoardNode — zero getComputedStyle). */
function paintsItself(id) {
  const n = node(id);
  if (!n || n.type !== "frame" || n.shader || n.effects?.length || n.mask) return true;
  const cached = paintsCache.get(n);
  if (cached !== undefined) return cached;
  let paints = hasFrameSurface(n);
  if (!paints) {
    const st = n.style ?? {};
    for (const side of ["Top", "Right", "Bottom", "Left"]) {
      const w = parseFloat(st[`border${side}Width`]);
      if (w > 0 && st[`border${side}Style`] !== "none" && !isTransparentCss(st[`border${side}Color`] ?? "#000")) {
        paints = true;
        break;
      }
    }
    if (!paints && st.WebkitBackdropFilter && st.WebkitBackdropFilter !== "none") paints = true;
  }
  paintsCache.set(n, paints);
  return paints;
}

/**
 * Whether a click goes past `id` to what's in it under the pointer, because picking it would look like
 * nothing happened: it's the same size as `outer` (the layer it's in), or it only holds other layers and
 * all but fills `outer`, or it fills the view, so its edges are off screen. Pages made of HTML have many
 * of these (body > main > div > div > section). Components are never passed by for being wrappers.
 */
function clickedPast(id, outer) {
  const r = screenBox(id);
  if (!r) return false;
  const cr = getCanvasRect();
  const seenW = Math.min(r.x + r.width, cr.width) - Math.max(r.x, 0);
  const seenH = Math.min(r.y + r.height, cr.height) - Math.max(r.y, 0);
  if (seenW > 0 && seenH > 0 && seenW * seenH >= cr.width * cr.height * 0.85) return true;
  const n = node(id);
  if (n.type !== "frame" || n.isComponent || n.isComponentSet || n.instanceOf) return false;
  const o = outer && screenBox(outer);
  if (!o) return false;
  if (Math.abs(r.x - o.x) <= 1.5 && Math.abs(r.y - o.y) <= 1.5 && Math.abs(r.width - o.width) <= 1.5 && Math.abs(r.height - o.height) <= 1.5) return true;
  return r.width * r.height >= o.width * o.height * 0.9 && !paintsItself(id);
}

/** The unlocked layers under a press on `id`, deepest first. A vector's parts are for a double-click, unless one is being worked on. */
function clickChain(id) {
  const chain = [id, ...ancestors(B.board, id)].filter((x) => node(x) && !node(x).locked);
  const svg = chain.findLastIndex((x) => node(x).type === "svg");
  if (svg <= 0 || B.sel.some((s) => ancestors(B.board, s).includes(chain[svg]))) return chain;
  return chain.slice(svg);
}

/** From the layer at `i` in a chain (deepest first), the first one at or below it that a click stops at. */
function stopAt(chain, i, outer) {
  while (i > 0 && clickedPast(chain[i], outer)) i--;
  return chain[i];
}

/**
 * The layer a press on `id` (the deepest one hit) takes hold of, following Paper & Figma's
 * ancestor-scope rule: every artboard root and every ancestor of the current selection is an
 * "open" container, so siblings AND ancestors' siblings (uncles) are directly reachable in one
 * click, while a press inside a selected container keeps that container, to drag it.
 */
export function pickFor(e, id) {
  if (e?.metaKey || e?.ctrlKey) return deepestFor(id);
  const chain = clickChain(id);
  if (!chain.length) return null;
  const scopes = new Set();
  const root = chain[chain.length - 1];
  if (node(root).type === "frame" && !node(root).parent) scopes.add(root);
  for (const s of B.sel) for (const a of ancestors(B.board, s)) scopes.add(a);
  let i = chain.findIndex((x) => node(x).parent && scopes.has(node(x).parent));
  if (i < 0) i = Math.max(0, chain.length - 2);
  return B.sel.includes(chain[i]) ? chain[i] : stopAt(chain, i, node(chain[i]).parent);
}

/**
 * The layer a click on `id` (the deepest one hit) selects. Same as a press, except on the layer already
 * selected, where each click goes one layer further in, toward the pointer: no double-clicks, no ⌘.
 */
function clickFor(e, id) {
  const at = pickFor(e, id);
  if (!at || e?.metaKey || e?.ctrlKey || e?.shiftKey || e?.altKey || B.sel.length !== 1 || B.sel[0] !== at) return at;
  const chain = clickChain(id);
  const i = chain.indexOf(at);
  return i > 0 ? stopAt(chain, i - 1, at) : at;
}

/** The deepest layer at a point on screen, under any handles and labels drawn over it. */
function layerUnder(clientX, clientY) {
  for (const el of document.elementsFromPoint(clientX, clientY)) {
    const h = el.closest?.(".bd-world [data-bid]");
    if (h) return h.dataset.bid;
  }
  return null;
}

/**
 * The selection's handles lie over the layers in it. One that's pressed and let go without dragging is a
 * click on the layer under it. `waits`: a double-click on this handle fits the layer to what's in it, so
 * a click waits to see if it's that, unless it's on something inside the layer, which it's surely after.
 */
let throughTimer = 0;
function clickThrough(e, waits) {
  const sel = B.sel;
  const { clientX, clientY, pointerId } = e;
  const inside = layerUnder(clientX, clientY);
  if (inside && ancestors(B.board, clickFor(e, inside) ?? inside).includes(sel[0])) waits = false;
  let moved = false;
  const move = (ev) => (moved ||= Math.hypot(ev.clientX - clientX, ev.clientY - clientY) >= 3);
  const off = () => {
    removeEventListener("pointermove", move);
    removeEventListener("pointerup", up);
    removeEventListener("pointercancel", off);
  };
  const go = () => {
    const under = B.sel === sel && layerUnder(clientX, clientY);
    const id = under && clickFor(e, under);
    if (id && !B.sel.includes(id)) select(id);
  };
  const up = (ev) => {
    if (ev.pointerId !== pointerId) return;
    off();
    if (moved || e.shiftKey || e.altKey) return;
    if (waits) throughTimer = setTimeout(go, 300);
    else go();
  };
  addEventListener("pointermove", move);
  addEventListener("pointerup", up);
  addEventListener("pointercancel", off);
}

// Where the pointer last was, so holding ⌘ or changing selection updates hover immediately without a move.
let pointer = null;
function hoverAt(clientX, clientY, deep) {
  const el = document.elementFromPoint(clientX, clientY);
  if (!el?.closest?.(".bd-canvas") || el.closest("[data-label]")) return;
  const hit = el.closest("[data-bid]");
  const id = hit ? (deep ? deepestFor(hit.dataset.bid) : clickFor({ altKey: altDown }, hit.dataset.bid)) : null;
  if (id !== B.hover) bset({ hover: id });
}
for (const [type, deep] of [["keydown", true], ["keyup", false]])
  addEventListener(type, (e) => {
    if (e.key === "Meta" || e.key === "Control") {
      cmdDown = deep;
      if (B.id && picking() && pointer && !B.dragging) {
        hoverAt(pointer.x, pointer.y, deep);
        notify(["hover"]);
      }
    }
  });
// Keep hover in sync when selection changes via keyboard (Enter / Shift+Enter / Esc / Tab) or double-click.
let lastSelRef = B.sel;
onBoard(() => {
  if (B.sel === lastSelRef) return;
  lastSelRef = B.sel;
  if (B.id && picking() && pointer && !B.dragging) requestAnimationFrame(() => pointer && !B.dragging && hoverAt(pointer.x, pointer.y, cmdDown));
}, CANVAS_ONLY);

let hoverMoveRaf = 0;
let hoverMovePending = null;
let lastHoverKey = "";
function flushHoverMove() {
  hoverMoveRaf = 0;
  const ev = hoverMovePending;
  hoverMovePending = null;
  if (!ev) return;
  if (B.live && canvasEl.current) {
    const w = toWorld(ev.clientX, ev.clientY);
    sendLivePresence({ cursor: { x: Math.round(w.x), y: Math.round(w.y) }, page: B.page, tool: B.tool });
  }
  if (performance.now() < gestureUntil) return;
  if (ev.buttons || (!picking() && B.tool !== "comment") || spaceDown) return;
  const key = `${ev.hitBid ?? ""}|${ev.labelId ?? ""}|${B.tool}|${ev.metaKey ? 1 : 0}|${ev.ctrlKey ? 1 : 0}|${altDown ? 1 : 0}|${B.sel.join()}`;
  if (key === lastHoverKey) return;
  lastHoverKey = key;
  // With the comment tool, the layer a click would pin a comment to (until one is being written).
  const id = B.tool === "comment" ? (ev.hitBid && !B.draft && !B.thread ? commentTarget(ev.hitBid) : null) : ev.labelId ? ev.labelId : ev.hitBid ? clickFor(ev, ev.hitBid) : null;
  if (id !== B.hover) bset({ hover: id });
}

function hoverMove(e) {
  clearNudge();
  pointer = { x: e.clientX, y: e.clientY };
  cmdDown = Boolean(e.metaKey || e.ctrlKey);
  if (B.vecEdit) return vecPointerMove(e);
  if (performance.now() < gestureUntil && !B.live) return;
  const hit = e.target.closest?.("[data-bid]");
  const label = e.target.closest?.("[data-label]");
  hoverMovePending = {
    clientX: e.clientX,
    clientY: e.clientY,
    buttons: e.buttons,
    metaKey: e.metaKey,
    ctrlKey: e.ctrlKey,
    hitBid: hit?.dataset.bid ?? null,
    labelId: label?.dataset.label ?? null,
  };
  if (!hoverMoveRaf) hoverMoveRaf = requestAnimationFrame(flushHoverMove);
}

/** The layer a comment is pinned to: the one right under the pointer (a vector part's whole vector). */
function commentTarget(id) {
  while (node(id)?.type === "vector" && node(id).parent) id = node(id).parent;
  return id;
}

/** The comment tool: a click pins a comment to the layer under it, a drag to the part of the artboard drawn over. */
function comment(e) {
  // A click away from an open thread only closes it.
  if (B.thread || B.draft) return closeThread();
  const c = canvasEl.current.getBoundingClientRect();
  const hit = e.target.closest?.("[data-bid]");
  const p0 = toWorld(e.clientX, e.clientY);
  let rect = null;
  drag(e, {
    threshold: 4,
    kind: "draw",
    move: (ev) => {
      rect = { x: Math.min(e.clientX, ev.clientX) - c.left, y: Math.min(e.clientY, ev.clientY) - c.top, width: Math.abs(ev.clientX - e.clientX), height: Math.abs(ev.clientY - e.clientY) };
      bset({ drop: { kind: "comment", rect }, hover: null });
    },
    up: (ev, moved) => {
      bset({ drop: null });
      if (moved && rect && rect.width > 6 && rect.height > 6) {
        const p1 = toWorld(ev.clientX, ev.clientY);
        const world = { x: Math.min(p0.x, p1.x), y: Math.min(p0.y, p1.y), width: Math.abs(p1.x - p0.x), height: Math.abs(p1.y - p0.y) };
        // The artboard it starts on (or covers most of), and the part of it inside the drag.
        const overlap = (id) => {
          const b = worldBox(id);
          if (!b) return 0;
          return Math.max(0, Math.min(b.x + b.width, world.x + world.width) - Math.max(b.x, world.x)) * Math.max(0, Math.min(b.y + b.height, world.y + world.height) - Math.max(b.y, world.y));
        };
        const art = currentPage().children.filter((id) => node(id)?.type === "frame" && !node(id).hidden && overlap(id) > 0).sort((a, b) => overlap(b) - overlap(a))[0];
        if (!art) return toast({ kind: "info", icon: "comment", title: "Comments go on an artboard", text: "Drag over part of an artboard, or click a layer.", timeout: 4000 });
        const ab = worldBox(art);
        const x = Math.max(world.x, ab.x);
        const y = Math.max(world.y, ab.y);
        const r = { x: x - ab.x, y: y - ab.y, width: Math.min(world.x + world.width, ab.x + ab.width) - x, height: Math.min(world.y + world.height, ab.y + ab.height) - y };
        return startDraft({ artboard: art, rect: r, layers: layersIn(art, { ...r, x, y }) });
      }
      if (!hit) return toast({ kind: "info", icon: "comment", title: "Comments go on a layer", text: "Click a layer, or drag over part of an artboard.", timeout: 4000 });
      const id = commentTarget(hit.dataset.bid);
      const box = worldBox(id);
      startDraft({ layer: id, at: box && box.width && box.height ? { x: (p0.x - box.x) / box.width, y: (p0.y - box.y) / box.height } : undefined });
    },
    cancel: () => bset({ drop: null }),
  });
}

const EDGE_PAN_MARGIN = 22;
const EDGE_PAN_MAX = 24; // screen px per 16.67ms frame

/** Smooth edge auto-pan speed (screen px / 16.67ms) when a drag reaches or passes the canvas viewport rim. */
function edgePanVelocity(clientX, clientY, startX, startY) {
  const r = getCanvasRect();
  if (!r || r.width < 100 || r.height < 100) return { vx: 0, vy: 0 };
  const axis = (pos, start, min, max) => {
    const pastLo = min - pos;
    const pastHi = pos - max;
    if (pastLo > 0) {
      const t = Math.min(1, pastLo / 120);
      return -(6 + (EDGE_PAN_MAX - 6) * (t * 0.65 + t * t * 0.35));
    }
    if (pastHi > 0) {
      const t = Math.min(1, pastHi / 120);
      return 6 + (EDGE_PAN_MAX - 6) * (t * 0.65 + t * t * 0.35);
    }
    const inLo = min + EDGE_PAN_MARGIN - pos;
    if (inLo > 0 && start > min + EDGE_PAN_MARGIN && pos < start) {
      return -6 * (inLo / EDGE_PAN_MARGIN);
    }
    const inHi = pos - (max - EDGE_PAN_MARGIN);
    if (inHi > 0 && start < max - EDGE_PAN_MARGIN && pos > start) {
      return 6 * (inHi / EDGE_PAN_MARGIN);
    }
    return 0;
  };
  return {
    vx: axis(clientX, startX, r.left, r.right),
    vy: axis(clientY, startY, r.top, r.bottom),
  };
}

/** Follow a press until it lets go (or is cancelled by Escape / pointercancel / blur). */
function drag(e, { move, up, cancel, threshold = 3, kind = null, autoPan = kind === "draw" || kind === "move" || kind === "resize" || kind === "marquee" }) {
  const x0 = e.clientX;
  const y0 = e.clientY;
  const pid = e.pointerId;
  let live = threshold === 0;
  let done = false;
  let panRaf = 0;
  let panLast = 0;
  let lastEv = null;
  if (live && kind) B.dragging = kind;
  const stopPan = () => {
    if (panRaf) cancelAnimationFrame(panRaf);
    panRaf = 0;
    panLast = 0;
  };
  const tickPan = (now) => {
    panRaf = 0;
    if (done || !live || !lastEv) return;
    const { vx, vy } = edgePanVelocity(lastEv.clientX, lastEv.clientY, x0, y0);
    if (!vx && !vy) {
      panLast = 0;
      return;
    }
    const dt = panLast ? Math.min(48, Math.max(4, now - panLast)) : 16.67;
    panLast = now;
    const step = dt / 16.67;
    const dx = vx * step;
    const dy = vy * step;
    cancelAnimationFrame(glide);
    gliding = null;
    B.view = { ...B.view, x: B.view.x - dx, y: B.view.y - dy };
    applyView();
    move(lastEv);
    notify(["view", "guides", "drop"]);
    redrawNow();
    panRaf = requestAnimationFrame(tickPan);
  };
  const maybePan = () => {
    if (!autoPan || done || !live || !lastEv || panRaf) return;
    const { vx, vy } = edgePanVelocity(lastEv.clientX, lastEv.clientY, x0, y0);
    if (vx || vy) {
      panLast = performance.now();
      panRaf = requestAnimationFrame(tickPan);
    }
  };
  let moveRaf = 0;
  let pendingEv = null;
  const flushMove = () => {
    moveRaf = 0;
    const ev = pendingEv;
    pendingEv = null;
    if (done || !live || !ev) return;
    move(ev);
    maybePan();
    redrawNow();
  };
  const cleanup = () => {
    stopPan();
    if (moveRaf) cancelAnimationFrame(moveRaf);
    moveRaf = 0;
    pendingEv = null;
    removeEventListener("pointermove", onMove);
    removeEventListener("pointerup", onUp);
    removeEventListener("pointercancel", onCancel);
    removeEventListener("blur", onCancel);
    removeEventListener("keydown", onKey, true);
    B.dragging = null;
  };
  const onMove = (ev) => {
    if (pid != null && ev.pointerId != null && ev.pointerId !== pid) return;
    if (!live && Math.hypot(ev.clientX - x0, ev.clientY - y0) < threshold) return;
    if (!live && kind) B.dragging = kind;
    live = true;
    const snap = { clientX: ev.clientX, clientY: ev.clientY, shiftKey: ev.shiftKey, altKey: ev.altKey, metaKey: ev.metaKey, ctrlKey: ev.ctrlKey, pointerId: ev.pointerId };
    lastEv = snap;
    pendingEv = snap;
    if (!moveRaf) moveRaf = requestAnimationFrame(flushMove);
  };
  const onUp = (ev) => {
    if (done) return;
    if (pid != null && ev.pointerId != null && ev.pointerId !== pid) return;
    if (pendingEv && live) {
      const p = pendingEv;
      pendingEv = null;
      if (moveRaf) cancelAnimationFrame(moveRaf);
      moveRaf = 0;
      move(p);
    }
    done = true;
    cleanup();
    up(ev, live);
    notify();
  };
  const onCancel = (ev) => {
    if (done) return;
    done = true;
    cleanup();
    if (cancel) cancel(ev);
    else up(ev, false);
    notify();
  };
  const onKey = (ev) => {
    if (lastEv) lastEv = { ...lastEv, shiftKey: ev.shiftKey, altKey: ev.altKey, metaKey: ev.metaKey, ctrlKey: ev.ctrlKey };
    if (ev.key === "Escape" && live) {
      ev.preventDefault();
      ev.stopPropagation();
      onCancel(ev);
    }
  };
  addEventListener("pointermove", onMove);
  addEventListener("pointerup", onUp);
  addEventListener("pointercancel", onCancel);
  addEventListener("blur", onCancel);
  addEventListener("keydown", onKey, true);
}

/** What was selected at each of the last two presses: a double-click looks at what its second click did. */
let presses = [[], []];

function down(e) {
  clearNudge();
  clearTimeout(throughTimer);
  if (e.button === 2) return;
  if (e.button === 0) presses = [presses[1], B.sel];
  const c = canvasEl.current;
  // A click that ends typing (words on the canvas, a field in a panel) only does that: it doesn't also go a layer in.
  const typing = Boolean(B.editing) || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName ?? "") || Boolean(document.activeElement?.isContentEditable);
  if (B.editing && e.target.closest?.(`[data-bid="${B.editing}"]`)) return;
  if (B.editing) {
    finishText(B.editing, elOf(B.editing));
    if (["text", "frame", "rect", "ellipse", "line", "arrow", "star"].includes(B.tool)) return;
  }
  document.activeElement?.blur?.();
  // Pan: the hand tool, space held, or the middle button.
  if (e.button === 1 || B.tool === "hand" || spaceDown) {
    e.preventDefault();
    cancelAnimationFrame(glide);
    gliding = null;
    const v0 = { ...B.view };
    c.classList.add("grabbing");
    return drag(e, {
      threshold: 0,
      kind: "pan",
      move: (ev) => panViewFast(v0.x + ev.clientX - e.clientX, v0.y + ev.clientY - e.clientY),
      up: () => c.classList.remove("grabbing"),
      cancel: () => c.classList.remove("grabbing"),
    });
  }
  if (e.button !== 0) return;
  if (B.tool === "comment") return comment(e);
  // Working on the design closes a comment's thread.
  if (B.thread || B.draft) closeThread();
  if (B.versionPreview) {
    // Read-only version preview: select layers (so you can inspect or ⌘C copy them), no drag/edit.
    const label = e.target.closest?.("[data-label]");
    if (label) {
      const id = label.dataset.label;
      if (e.shiftKey) select(id, { toggle: true });
      else select(id);
      return;
    }
    const hit = e.target.closest?.("[data-bid]");
    if (!hit) return marquee(e, null, false);
    const id = clickFor(e, hit.dataset.bid);
    if (!id) return select([]);
    select(id, { toggle: e.shiftKey });
    return;
  }
  if (B.vecEdit) return vecPointerDown(e);
  if (B.tool === "pen") return startPen(e);
  if (B.tool === "pencil") return startPencil(e);
  if (["frame", "rect", "ellipse", "line", "arrow", "star", "text"].includes(B.tool)) return create(e);
  const space = e.target.closest?.("[data-space]");
  if (space && B.sel.length === 1) {
    clickThrough(e, false);
    return spaceDrag(e, B.sel[0], space.dataset.space);
  }
  const rad = e.target.closest?.("[data-radius]");
  if (rad && B.sel.length === 1) {
    clickThrough(e, false);
    return radiusDrag(e, B.sel[0], rad.dataset.radius);
  }
  const smartGap = e.target.closest?.("[data-smart-gap]");
  if (smartGap && B.sel.length > 1) return smartSpaceDrag(e, B.sel.filter((id) => !node(id)?.locked), Number(smartGap.dataset.smartGap));
  const smartDot = e.target.closest?.("[data-smart-dot]");
  if (smartDot && B.sel.length > 1) return smartReorderDrag(e, B.sel.filter((id) => !node(id)?.locked), smartDot.dataset.smartDot);
  const handle = e.target.closest?.("[data-handle]");
  if (handle && B.tool === "scale") return scaleDrag(e, handle.dataset.group ? B.sel.filter((id) => !node(id)?.locked) : B.sel.slice(0, 1), handle.dataset.handle);
  if (handle && handle.dataset.group) return resizeMany(e, B.sel.filter((id) => !node(id)?.locked), handle.dataset.handle);
  if (handle && B.sel.length === 1) {
    clickThrough(e, true);
    return resize(e, B.sel[0], handle.dataset.handle);
  }
  const label = e.target.closest?.("[data-label]");
  if (label) {
    const id = label.dataset.label;
    const narrowOnClick = !e.shiftKey && B.sel.length > 1 && B.sel.includes(id);
    if (e.shiftKey) select(id, { toggle: true });
    else if (!B.sel.includes(id)) select(id);
    if (node(id)?.locked) return;
    const movable = B.sel.filter((x) => !node(x)?.locked);
    if (!movable.length) return;
    return moveLayers(e, movable, { onClickNoDrag: narrowOnClick ? () => select(id) : null });
  }
  const hit = e.target.closest?.("[data-bid]");
  if (!hit) return marquee(e, null, false);
  if (hit.dataset.lod === "1" && (e.metaKey || e.ctrlKey)) {
    const lodId = hit.dataset.bid;
    const cx = e.clientX, cy = e.clientY;
    // ⌘+click on an LOD artboard hydrates & deep-picks the child under the pointer;
    // ⌘+drag hydrates & marquee-selects children inside that artboard.
    return marquee(e, lodId, false, {
      onClickNoDrag: () => {
        ensureLiveRoots([lodId]);
        requestAnimationFrame(() => {
          const deep = document.elementFromPoint(cx, cy)?.closest?.("[data-bid]");
          const picked = deep ? deepestFor(deep.dataset.bid) : lodId;
          if (picked) select(picked);
        });
      },
    });
  }
  const id = pickFor(e, hit.dataset.bid);
  if (!id) return marquee(e, null, false);
  const n = node(id);
  // ⌘+drag starting on a populated root frame's empty background marquee-selects children inside it.
  if ((e.metaKey || e.ctrlKey) && !n.parent && n.type === "frame" && (n.children?.length ?? 0) > 0 && hit.dataset.bid === id && !e.shiftKey) {
    return marquee(e, id, false);
  }
  // Figma-style underneath-layer drag: if an already-selected unlocked layer sits underneath the
  // topmost hit at the pointer (and is not simply an ancestor frame of the hit), dragging moves
  // the current selection while a clean click without dragging switches selection to `id`.
  if (!e.shiftKey && !e.metaKey && !e.ctrlKey && picking() && B.sel.length && !B.sel.includes(id)) {
    const cr = getCanvasRect();
    const px = e.clientX - cr.left;
    const py = e.clientY - cr.top;
    const hitAncestors = new Set(ancestors(B.board, id));
    const underSel = B.sel.find((sid) => {
      const sn = node(sid);
      if (!sn || sn.locked || sn.hidden || hitAncestors.has(sid)) return false;
      const r = screenBox(sid);
      return r && px >= r.x && px <= r.x + r.width && py >= r.y && py <= r.y + r.height;
    });
    if (underSel) {
      const movable = B.sel.filter((x) => !node(x)?.locked);
      if (movable.length) {
        return moveLayers(e, movable, {
          skipNestInto: id,
          onClickNoDrag: () => select(id),
        });
      }
    }
  }
  if (e.shiftKey) {
    select(id, { toggle: true });
    return;
  }
  const narrowOnClick = B.sel.length > 1 && B.sel.includes(id);
  // Pressed where it's already selected: a drag moves it, a click goes one layer further in.
  const next = typing ? id : clickFor(e, hit.dataset.bid);
  if (!B.sel.includes(id)) select(id);
  if (n.locked) return;
  moveLayers(e, B.sel.filter((x) => !node(x)?.locked), { onClickNoDrag: narrowOnClick ? () => select(id) : next && next !== id ? () => select(next) : null });
}

function marquee(e, root, selectOnClick = false, { onClickNoDrag = null } = {}) {
  const startSel = B.sel.slice();
  const keep = e.shiftKey ? B.sel.slice() : [];
  if (!e.shiftKey && (!root || (!selectOnClick && !onClickNoDrag))) select([], { record: false });
  const w0 = toWorld(e.clientX, e.clientY);
  let prevW = { ...w0 };
  // Deep marquee (⌘ held): collect the deepest visible unlocked layers intersecting `r`.
  const deepHits = (ids, r, out) => {
    for (const id of ids) {
      const n = node(id);
      if (!n || n.hidden || n.locked) continue;
      const b = screenBox(id);
      if (!b || !(b.x < r.x + r.width && b.x + b.width > r.x && b.y < r.y + r.height && b.y + b.height > r.y)) continue;
      const kids = (n.children ?? []).filter((k) => node(k) && !node(k).hidden && !node(k).locked);
      if (kids.length) {
        if (!n.parent && elOf(id)?.dataset.lod === "1") {
          ensureLiveRoots([id]);
          out.push(id);
          continue;
        }
        const before = out.length;
        deepHits(kids, r, out);
        if (out.length === before && n.parent) out.push(id);
      } else {
        out.push(id);
      }
    }
  };
  let hydratedRoot = false;
  drag(e, {
    kind: "marquee",
    move: (ev) => {
      if (root && !hydratedRoot && elOf(root)?.dataset.lod === "1") {
        hydratedRoot = true;
        ensureLiveRoots([root]);
      }
      const curW = toWorld(ev.clientX, ev.clientY);
      // Holding Space mid-marquee slides the entire marquee box without releasing (as in Figma).
      if (spaceDown) {
        w0.x += curW.x - prevW.x;
        w0.y += curW.y - prevW.y;
      }
      prevW = curW;
      const { x: vx, y: vy, z } = B.view;
      const wx1 = Math.min(w0.x, curW.x);
      const wy1 = Math.min(w0.y, curW.y);
      const r = { x: wx1 * z + vx, y: wy1 * z + vy, width: Math.abs(curW.x - w0.x) * z, height: Math.abs(curW.y - w0.y) * z };
      const candidates = root ? node(root).children ?? [] : currentPage().children;
      let hits;
      if (ev.metaKey || ev.ctrlKey) {
        hits = [];
        deepHits(candidates, r, hits);
      } else {
        hits = candidates.filter((id) => {
          const n = node(id);
          if (!n || n.hidden || n.locked) return false;
          const b = screenBox(id);
          return b && b.x < r.x + r.width && b.x + b.width > r.x && b.y < r.y + r.height && b.y + b.height > r.y;
        });
      }
      B.drop = { kind: "marquee", rect: r };
      const nextSel = [...new Set([...keep, ...hits])];
      const sameSel = nextSel.length === B.sel.length && nextSel.every((x, i) => x === B.sel[i]);
      if (!sameSel) select(nextSel, { record: false });
      else notify(["drop"]);
    },
    up: (ev, moved) => {
      bset({ drop: null });
      if (!moved && onClickNoDrag) {
        onClickNoDrag();
      } else {
        if (!moved && root && selectOnClick) select(root, { record: false });
        recordSelectionUndo(startSel, B.sel, B.page);
      }
      if (virtStats.active) reconcileArtboardModes();
    },
    cancel: () => {
      bset({ drop: null });
      if (virtStats.active) reconcileArtboardModes();
    },
  });
}

/** Where a free layer's left and top are now, in its parent's terms (measured if not written). */
export function placeOf(id) {
  const n = node(id);
  const l = pxValue(n.style.left);
  const t = pxValue(n.style.top);
  if (l !== undefined && t !== undefined) return { left: l, top: t };
  const el = elOf(id);
  if (el instanceof HTMLElement && el.dataset.lod !== "1" && el.dataset.virtual !== "1") {
    const pel = n.parent ? elOf(n.parent) : null;
    if ((!n.parent && el.offsetParent) || (pel && el.offsetParent === pel)) {
      return { left: l ?? Math.round(el.offsetLeft), top: t ?? Math.round(el.offsetTop) };
    }
  }
  const me = worldBox(id);
  if (!me) return { left: l ?? 0, top: t ?? 0 };
  const p = n.parent ? worldBox(n.parent) ?? { x: 0, y: 0 } : { x: 0, y: 0 };
  const pel = n.parent ? elOf(n.parent) : null;
  const cs = pel ? getComputedStyle(pel) : null;
  return { left: l ?? round(me.x - p.x - (cs ? parseFloat(cs.borderLeftWidth) || 0 : 0)), top: t ?? round(me.y - p.y - (cs ? parseFloat(cs.borderTopWidth) || 0 : 0)) };
}

const SNAP = 6;

// ---------------------------------------------------------------------------------------------
// A vector's parts: moved and resized in their own coordinates (see vectorFit in the core).

const isVector = (id) => node(id)?.type === "vector";

/**
 * How a vector part's coordinates sit on screen, measured once at the start of a drag: boxes in
 * client px turned into its own coordinates (`local`) or its parent's (`outer`, where its transform is written).
 */
export function vectorSpace(id) {
  const el = elOf(id);
  const svg = el?.ownerSVGElement;
  const ctm = el?.getCTM?.();
  if (!el || !svg || !ctm) return null;
  const sr = svg.getBoundingClientRect();
  const k = sr.width / (svg.clientWidth || sr.width / B.view.z || 1);
  const M = (m) => new DOMMatrix([m.a, m.b, m.c, m.d, m.e, m.f]);
  const toLocal = M(ctm).inverse();
  const own = el.transform?.baseVal?.consolidate?.()?.matrix;
  const toOuter = own ? M(ctm).multiply(M(own).inverse()).inverse() : toLocal;
  const map = (m, b) => {
    const pts = [
      [b.x, b.y],
      [b.x + b.width, b.y],
      [b.x, b.y + b.height],
      [b.x + b.width, b.y + b.height],
    ].map(([x, y]) => new DOMPoint((x - sr.left) / k, (y - sr.top) / k).matrixTransform(m));
    const xs = pts.map((p) => p.x);
    const ys = pts.map((p) => p.y);
    return { x: Math.min(...xs), y: Math.min(...ys), width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) };
  };
  const r = el.getBoundingClientRect();
  return { from: { x: r.left, y: r.top, width: r.width, height: r.height }, local: (b) => map(toLocal, b), outer: (b) => map(toOuter, b) };
}

/** The step that takes a vector part from its box on screen (client px) to another. */
export function vectorStep(n, space, to) {
  const fit = vectorFit(n, space.local(space.from), space.local(to));
  if (fit) return { op: "set", id: n.id, attrs: fit.attrs, ...(fit.tag ? { tag: fit.tag } : {}) };
  return { op: "set", id: n.id, attrs: { transform: vectorTransform(n.attrs?.transform, space.outer(space.from), space.outer(to)) } };
}

/** Steps that move layers by dx, dy board units: vector parts by their coordinates, the rest by left and top. */
export function shiftSteps(ids, dx, dy) {
  const z = B.view.z;
  return ids
    .map((id) => {
      const n = node(id);
      if (!n) return null;
      if (n.type === "vector") {
        const sp = vectorSpace(id);
        return sp && vectorStep(n, sp, { ...sp.from, x: sp.from.x + dx * z, y: sp.from.y + dy * z });
      }
      const at = placeOf(id);
      const pInv = invertLinear(parentMatrixOf(id));
      const pdx = pInv.a * dx + pInv.c * dy;
      const pdy = pInv.b * dx + pInv.d * dy;
      return {
        op: "set",
        id,
        style: {
          left: `${Math.round(at.left + pdx)}px`,
          top: `${Math.round(at.top + pdy)}px`,
          ...(n.style.right != null ? { right: null } : {}),
          ...(n.style.bottom != null ? { bottom: null } : {}),
          ...(n.parent && n.style.position !== "absolute" && n.style.position !== "fixed" ? { position: "absolute" } : {}),
        },
      };
    })
    .filter(Boolean);
}

/** Drag vector parts (and anything else picked with them) by the pointer. */
function moveVectors(e, ids) {
  const base = B.board;
  const z = B.view.z;
  const spaces = Object.fromEntries(ids.filter(isVector).map((id) => [id, vectorSpace(id)]).filter(([, sp]) => sp));
  const starts = Object.fromEntries(ids.filter((id) => !isVector(id) && !inFlow(base, id)).map((id) => [id, placeOf(id)]));
  let ops = [];
  drag(e, {
    kind: "move",
    move: (ev) => {
      const dx = ev.clientX - e.clientX;
      const dy = ev.clientY - e.clientY;
      ops = [
        ...Object.entries(spaces).map(([id, sp]) => vectorStep(base.nodes[id], sp, { ...sp.from, x: sp.from.x + dx, y: sp.from.y + dy })),
        ...Object.entries(starts).map(([id, at]) => {
          const st = base.nodes[id]?.style ?? {};
          return {
            op: "set",
            id,
            style: {
              left: `${Math.round(at.left + dx / z)}px`,
              top: `${Math.round(at.top + dy / z)}px`,
              ...(st.right != null ? { right: null } : {}),
              ...(st.bottom != null ? { bottom: null } : {}),
            },
          };
        }),
      ];
      preview(base, ops);
    },
    up: (ev, moved) => {
      if (!moved || !ops.length) {
        B.board = base;
        return notify();
      }
      B.board = base;
      commit(ops, { label: "Move" });
    },
    cancel: () => {
      B.board = base;
      notify();
    },
  });
}

/** The frame-relative place of a world point: inside `parent`'s border (or the page's own coordinates). */
function placeIn(parent, wx, wy) {
  if (!parent) return { left: Math.round(wx), top: Math.round(wy) };
  const pb = worldBox(parent);
  const pel = elOf(parent);
  const cs = pel ? getComputedStyle(pel) : null;
  const bl = cs ? parseFloat(cs.borderLeftWidth) || 0 : 0;
  const bt = cs ? parseFloat(cs.borderTopWidth) || 0 : 0;
  const pm = worldMatrixOf(parent);
  if (!isIdentityLinear(pm)) {
    const psz = localSize(parent);
    if (psz) {
      const pInv = invertLinear(pm);
      const dwx = wx - (pb.x + pb.width / 2);
      const dwy = wy - (pb.y + pb.height / 2);
      const lx = pInv.a * dwx + pInv.c * dwy + psz.width / 2 - bl;
      const ly = pInv.b * dwx + pInv.d * dwy + psz.height / 2 - bt;
      return { left: Math.round(lx), top: Math.round(ly) };
    }
  }
  return { left: Math.round(wx - pb.x - bl), top: Math.round(wy - pb.y - bt) };
}

/** Layers the user explicitly toggled to Absolute position (or dragged out of a flex/grid frame as absolute). */
const explicitAbs = new Set();
export function markExplicitAbsolute(id, on) {
  if (!id) return;
  if (on) explicitAbs.add(id);
  else explicitAbs.delete(id);
}

/**
 * Steps that keep a layer looking the same as it leaves a layout for a frame laid out by hand (or the
 * page): a size its layout gave it (filling the row, stretched across the column, a share of a grid
 * cell) becomes the size it is now, and what only meant something in that layout goes.
 */
function leaveFlowStyle(base, id, box) {
  const style = { flexGrow: null, flexShrink: null, flexBasis: null, flex: null, alignSelf: null, justifySelf: null, order: null };
  for (const axis of ["width", "height"]) {
    const v = base.nodes[id].style[axis];
    if (sizeWord(base, id, axis) === "fill" || (typeof v === "string" && /%$/.test(v))) style[axis] = `${Math.round(axis === "width" ? box.width : box.height)}px`;
  }
  return style;
}

/** What a layer placed by hand stops needing as it joins a flex or grid layout. */
const joinFlowStyle = { position: null, left: null, top: null, right: null, bottom: null };

/**
 * A layer that filled its frame along a side keeps filling it in the frame it moves to, whichever way
 * that one runs: a full-width row in a column becomes one that grows along a row. What it was told to
 * hug, or a size of its own, stays as it is.
 */
function keepFillStyle(base, id, into) {
  const t = node(into);
  if (!t || base.nodes[id].parent === into) return {};
  const fills = { width: sizeWord(base, id, "width") === "fill", height: sizeWord(base, id, "height") === "fill" };
  const style = { flexGrow: null, flexBasis: null, flex: null, alignSelf: null };
  if (isGrid(t)) {
    // A grid stretches a layer across its cell by itself, when it has no size of its own.
    for (const axis of ["width", "height"]) if (fills[axis] && (base.nodes[id].style[axis] === "100%" || !base.nodes[id].style[axis])) style[axis] = null;
    return style;
  }
  const row = !(t.style.flexDirection ?? "row").startsWith("column");
  for (const axis of ["width", "height"]) {
    if (!fills[axis]) continue;
    const main = (axis === "width") === row;
    if (main) Object.assign(style, { flexGrow: "1", flexBasis: "0px", [axis]: null });
    else Object.assign(style, { alignSelf: "stretch", [axis]: null });
  }
  return style;
}

/**
 * Where something dragged to a point would land: the frame to go into (null: the page), and whether
 * the pointer is near the edge of a frame that sits in a flex layout (then it goes beside that frame,
 * in the same layout, not into it). A frame beside the dragged layers in their own flex layout only
 * takes them after a brief pause over its middle (unless empty), so dragging along a row reorders it
 * cleanly rather than accidentally nesting.
 */
function dropFrameAt(clientX, clientY, ids, held, preHit) {
  const f = preHit !== undefined ? preHit : frameAt(clientX, clientY, ids);
  if (!f) return null;
  const fn = node(f);
  const p = fn.parent ? node(fn.parent) : null;
  if (!p || !(isFlex(p) || isGrid(p)) || !inFlow(B.board, f) || ids.includes(fn.parent)) return f;
  // Dragging layer(s) already inside a CSS Grid over another cell of that same grid:
  // ALWAYS target the grid itself so moving between cells/rows never nests one item inside another.
  const sibling = ids.some((id) => node(id)?.parent === fn.parent);
  if (isGrid(p) && sibling) return fn.parent;
  const c = getCanvasRect();
  const r = screenBox(f);
  if (!r) return f;
  // A plain leaf shape (0 children, not a grid) inside a flex/grid layout shouldn't swallow dragged items unless paused on.
  const isLeafBox = !(fn.children?.length ?? 0) && !isGrid(fn);
  if (isGrid(p)) {
    if (isLeafBox && !isFlex(fn)) return fn.parent;
    const ex = Math.max(6, Math.min(24, r.width * 0.25));
    const ey = Math.max(6, Math.min(24, r.height * 0.25));
    const ax = clientX - c.left - r.x;
    const ay = clientY - c.top - r.y;
    if (ax < ex || ax > r.width - ex || ay < ey || ay > r.height - ey) return fn.parent;
    return isLeafBox && !held(f) ? fn.parent : f;
  }
  const row = !(p.style.flexDirection ?? "row").startsWith("column");
  const size = row ? r.width : r.height;
  const at = row ? clientX - c.left - r.x : clientY - c.top - r.y;
  const edge = Math.max(6, Math.min(24, size * 0.25));
  if (at < edge || at > size - edge) return fn.parent;
  // A cousin across sibling flex rows (e.g. a multi-row card grid) or a sibling/leaf box requires a brief rest before nesting inside it;
  // an unrelated container or grid (like dragging a chip into a Cards grid) accepts the drop immediately.
  const cousin = !sibling && p.parent && ids.some((id) => { const ip = node(id)?.parent; return ip && ip !== fn.parent && node(ip)?.parent === p.parent; });
  if ((sibling || cousin || isLeafBox) && !held(f)) return fn.parent;
  return f;
}

/** Where in a flex frame's flow a drop at a point goes, and the line that shows it (centered in the gap, screen px). Supports 2D wrapped flex grids. */
function flowSlot(frameId, clientX, clientY, ids) {
  const frame = node(frameId);
  const c = getCanvasRect();
  const dir = frame.style.flexDirection ?? "row";
  const row = !dir.startsWith("column");
  const rev = dir.endsWith("-reverse");
  const wrap = (frame.style.flexWrap ?? "").startsWith("wrap");
  const kids = (frame.children ?? []).filter((x) => !ids.includes(x) && !node(x)?.hidden && !(node(x)?.style.position === "absolute" || node(x)?.style.position === "fixed"));
  const px = clientX - c.left;
  const py = clientY - c.top;
  const p = row ? px : py;
  const beforeItem = (r) => (rev ? p > (row ? r.x + r.width / 2 : r.y + r.height / 2) : p < (row ? r.x + r.width / 2 : r.y + r.height / 2));
  let index = kids.length;
  let line = null;
  // Wrapped flex grid: group children into visual lines along the cross axis, pick the line under the pointer, then pick the slot within that line.
  const wrappedLines = () => {
    if (!wrap || !kids.length) return null;
    const items = kids.map((k, i) => ({ k, i, r: screenBox(k) })).filter((o) => o.r);
    if (!items.length) return null;
    const lines = [];
    for (const item of items) {
      const c0 = row ? item.r.y : item.r.x;
      const c1 = row ? item.r.y + item.r.height : item.r.x + item.r.width;
      const cur = lines[lines.length - 1];
      if (cur && c0 < cur.c1 - 2 && c1 > cur.c0 + 2) {
        cur.items.push(item);
        cur.c0 = Math.min(cur.c0, c0);
        cur.c1 = Math.max(cur.c1, c1);
      } else {
        lines.push({ items: [item], c0, c1 });
      }
    }
    return lines.length > 1 ? lines : null;
  };
  const lines = wrappedLines();
  if (lines) {
    const pc = row ? py : px;
    let pick = lines[lines.length - 1];
    for (let li = 0; li < lines.length; li++) {
      const next = lines[li + 1];
      if (!next || pc < (lines[li].c1 + next.c0) / 2) {
        pick = lines[li];
        break;
      }
    }
    const items = pick.items;
    let found = false;
    for (let j = 0; j < items.length; j++) {
      const r = items[j].r;
      if (beforeItem(r)) {
        index = items[j].i;
        const prev = j > 0 ? items[j - 1].r : null;
        if (row) {
          const at = prev ? (rev ? (r.x + r.width + prev.x) / 2 - 1.5 : (prev.x + prev.width + r.x) / 2 - 1.5) : rev ? r.x + r.width + 1 : r.x - 2;
          const y0 = prev ? Math.min(prev.y, r.y) : r.y;
          const y1 = prev ? Math.max(prev.y + prev.height, r.y + r.height) : r.y + r.height;
          line = { x: at, y: y0, width: 3, height: Math.max(8, y1 - y0) };
        } else {
          const at = prev ? (rev ? (r.y + r.height + prev.y) / 2 - 1.5 : (prev.y + prev.height + r.y) / 2 - 1.5) : rev ? r.y + r.height + 1 : r.y - 2;
          const x0 = prev ? Math.min(prev.x, r.x) : r.x;
          const x1 = prev ? Math.max(prev.x + prev.width, r.x + r.width) : r.x + r.width;
          line = { x: x0, y: at, width: Math.max(8, x1 - x0), height: 3 };
        }
        found = true;
        break;
      }
    }
    if (!found) {
      const lastItem = items[items.length - 1];
      index = lastItem.i + 1;
      const last = lastItem.r;
      line = row
        ? { x: rev ? last.x - 2 : last.x + last.width + 1, y: last.y, width: 3, height: last.height }
        : { x: last.x, y: rev ? last.y - 2 : last.y + last.height + 1, width: last.width, height: 3 };
    }
  } else {
    for (let i = 0; i < kids.length; i++) {
      const r = screenBox(kids[i]);
      if (r && beforeItem(r)) {
        index = i;
        const prev = i > 0 ? screenBox(kids[i - 1]) : null;
        if (row) {
          const at = prev ? (rev ? (r.x + r.width + prev.x) / 2 - 1.5 : (prev.x + prev.width + r.x) / 2 - 1.5) : rev ? r.x + r.width + 1 : r.x - 2;
          const y0 = prev ? Math.min(prev.y, r.y) : r.y;
          const y1 = prev ? Math.max(prev.y + prev.height, r.y + r.height) : r.y + r.height;
          line = { x: at, y: y0, width: 3, height: Math.max(8, y1 - y0) };
        } else {
          const at = prev ? (rev ? (r.y + r.height + prev.y) / 2 - 1.5 : (prev.y + prev.height + r.y) / 2 - 1.5) : rev ? r.y + r.height + 1 : r.y - 2;
          const x0 = prev ? Math.min(prev.x, r.x) : r.x;
          const x1 = prev ? Math.max(prev.x + prev.width, r.x + r.width) : r.x + r.width;
          line = { x: x0, y: at, width: Math.max(8, x1 - x0), height: 3 };
        }
        break;
      }
    }
    if (!line) {
      const last = kids.length ? screenBox(kids[kids.length - 1]) : null;
      const fr = screenBox(frameId);
      line = last
        ? (row ? { x: last.x + last.width + 1, y: last.y, width: 3, height: last.height } : { x: last.x, y: last.y + last.height + 1, width: last.width, height: 3 })
        : fr && { x: fr.x + 6, y: fr.y + 6, width: row ? 3 : Math.max(8, fr.width - 12), height: row ? Math.max(8, fr.height - 12) : 3 };
    }
  }
  // Its index among all the frame's layers (hidden and absolute ones count too).
  const all = (frame.children ?? []).filter((x) => !ids.includes(x));
  const fullIndex = index < kids.length ? all.indexOf(kids[index]) : all.length;
  // Suppress the marker when dropping a single in-flow layer right back into its own slot.
  const noop = ids.length === 1 && node(ids[0])?.parent === frameId && inFlow(B.board, ids[0]) && (frame.children ?? []).indexOf(ids[0]) === fullIndex;
  return { index: fullIndex, line: noop ? null : line, noop };
}

/**
 * Gather world boxes of visible reference targets inside `into` (viewport-culled & zoom-hierarchical,
 * so zoomed-in drags align to nearby on-screen elements or parent start/center/end, while zoomed-out
 * page drags prioritize top-level frames without noise).
 */
function snapRefsFor(into, except, focusBox = null) {
  const parentBox = into ? worldBox(into) : null;
  const list = into ? (node(into)?.children ?? []) : currentPage().children;
  const cr = getCanvasRect();
  const z = Math.max(0.05, B.view.z);
  const pad = 160 / z;
  const vp = cr.width > 0 && cr.height > 0
    ? { x: -B.view.x / z - pad, y: -B.view.y / z - pad, width: cr.width / z + pad * 2, height: cr.height / z + pad * 2 }
    : null;
  const zoomedOutPage = !into && z < 0.25;
  const sibs = [];
  for (const id of list) {
    if (except.includes(id)) continue;
    const n = node(id);
    if (!n || n.hidden) continue;
    if (zoomedOutPage && n.type !== "frame") continue;
    const b = worldBox(id);
    if (!b || b.width <= 0 || b.height <= 0) continue;
    if (vp && !(b.x < vp.x + vp.width && b.x + b.width > vp.x && b.y < vp.y + vp.height && b.y + b.height > vp.y)) continue;
    sibs.push(b);
  }
  if (sibs.length > 60 && focusBox) {
    const fx = focusBox.x + focusBox.width / 2;
    const fy = focusBox.y + focusBox.height / 2;
    sibs.sort((a, b) => Math.hypot(a.x + a.width / 2 - fx, a.y + a.height / 2 - fy) - Math.hypot(b.x + b.width / 2 - fx, b.y + b.height / 2 - fy));
    sibs.length = 60;
  }
  return { parentBox, sibs };
}

/**
 * Smart snapping for a moving layer box (world coords) against its parent and visible siblings:
 * - Edges snap to edges, centres snap to centres (never noisy centre-to-outer-edge snaps).
 * - Ties prefer the physically closer neighbour along the perpendicular axis.
 * - Guides are bounded strictly to the union span of the aligned boxes, with anchor dots at each alignment point.
 * - Equal spacing between (or beside) siblings snaps and renders twin distance pills.
 * - Live neighbour distance pill shows along the guide when snapped to a sibling.
 */
function computeSnap(box, refs, z, skip) {
  if (skip || !box) return { dx: 0, dy: 0, guides: [] };
  const { parentBox, sibs } = refs;
  const all = parentBox ? [parentBox, ...sibs] : sibs;
  if (!all.length) return { dx: 0, dy: 0, guides: [] };
  const tol = SNAP / z;
  const { x: vx, y: vy } = B.view;
  const sx = (wx) => wx * z + vx;
  const sy = (wy) => wy * z + vy;

  const findAxis = (axis) => {
    const isX = axis === "x";
    const p0 = isX ? box.x : box.y;
    const sz = isX ? box.width : box.height;
    const oppMid = isX ? box.y + box.height / 2 : box.x + box.width / 2;
    const myEdges = [p0, p0 + sz];
    const myMid = p0 + sz / 2;
    let best = null;
    const better = (d, oppDist) => {
      if (!best) return true;
      const diff = Math.abs(d) - Math.abs(best.d);
      if (Math.abs(diff) < 0.35) return oppDist < best.oppDist;
      return diff < 0;
    };
    for (const ref of all) {
      const r0 = isX ? ref.x : ref.y;
      const rsz = isX ? ref.width : ref.height;
      const oppDist = Math.abs((isX ? ref.y + ref.height / 2 : ref.x + ref.width / 2) - oppMid);
      for (const t of [r0, r0 + rsz]) {
        for (const e of myEdges) {
          const d = t - e;
          if (Math.abs(d) <= tol && better(d, oppDist)) best = { d, t, center: false, oppDist };
        }
      }
      const dm = r0 + rsz / 2 - myMid;
      if (Math.abs(dm) <= tol && better(dm, oppDist)) best = { d: dm, t: r0 + rsz / 2, center: true, oppDist };
    }
    return best;
  };

  let dx = 0;
  let dy = 0;
  const snapX = findAxis("x");
  const snapY = findAxis("y");
  if (snapX) dx = snapX.d;
  if (snapY) dy = snapY.d;

  const guides = [];
  let eqX = null;
  let eqY = null;

  // Equal-spacing snap on any axis that didn't already snap to an edge/centre.
  const findEqual = (axis, moved) => {
    const isX = axis === "x";
    const m0 = isX ? moved.x : moved.y;
    const m1 = m0 + (isX ? moved.width : moved.height);
    const c0 = isX ? moved.y : moved.x;
    const c1 = c0 + (isX ? moved.height : moved.width);
    const near = sibs
      .filter((r) => {
        const rc0 = isX ? r.y : r.x;
        const rc1 = rc0 + (isX ? r.height : r.width);
        return Math.max(c0, rc0) < Math.min(c1, rc1);
      })
      .sort((a, b) => (isX ? a.x - b.x : a.y - b.y));
    if (near.length < 2) return null;
    // Between two siblings (L, R)
    let left = null;
    let right = null;
    for (const r of near) {
      const r0 = isX ? r.x : r.y;
      const r1 = r0 + (isX ? r.width : r.height);
      if (r1 <= m0 + tol) left = r;
      else if (r0 >= m1 - tol && !right) right = r;
    }
    if (left && right) {
      const l1 = isX ? left.x + left.width : left.y + left.height;
      const r0 = isX ? right.x : right.y;
      const target = (l1 + r0 - (m1 - m0)) / 2;
      const gap = target - l1;
      if (gap >= 2 && Math.abs(target - m0) <= tol) {
        return { d: target - m0, gap, pairs: [[left, moved, l1, target], [moved, right, target + (m1 - m0), r0]] };
      }
    }
    // Beside an adjacent pair (A, B) with gap G
    for (let i = 0; i + 1 < near.length; i++) {
      const A = near[i];
      const B2 = near[i + 1];
      const a1 = isX ? A.x + A.width : A.y + A.height;
      const b0 = isX ? B2.x : B2.y;
      const b1 = b0 + (isX ? B2.width : B2.height);
      const G = b0 - a1;
      if (G < 2) continue;
      // Right/below B2
      const after = b1 + G;
      if (Math.abs(after - m0) <= tol) {
        return { d: after - m0, gap: G, pairs: [[A, B2, a1, b0], [B2, moved, b1, after]] };
      }
      // Left/above A
      const a0 = isX ? A.x : A.y;
      const before = a0 - G - (m1 - m0);
      if (Math.abs(before - m0) <= tol) {
        return { d: before - m0, gap: G, pairs: [[moved, A, before + (m1 - m0), a0], [A, B2, a1, b0]] };
      }
    }
    return null;
  };

  if (!snapX) {
    eqX = findEqual("x", { ...box, x: box.x + dx, y: box.y + dy });
    if (eqX) dx += eqX.d;
  }
  if (!snapY) {
    eqY = findEqual("y", { ...box, x: box.x + dx, y: box.y + dy });
    if (eqY) dy += eqY.d;
  }

  const finalBox = { x: box.x + dx, y: box.y + dy, width: box.width, height: box.height };
  const eps = 0.75 / z;

  // Emit bounded alignment guides + exact anchor points.
  if (snapX) {
    const t = snapX.t;
    let minY = finalBox.y;
    let maxY = finalBox.y + finalBox.height;
    const pts = [];
    const addPts = (b) => {
      const mid = b.y + b.height / 2;
      if (Math.abs(b.x + b.width / 2 - t) <= eps) pts.push([sx(t), sy(mid)]);
      else pts.push([sx(t), sy(b.y)], [sx(t), sy(b.y + b.height)]);
    };
    addPts(finalBox);
    const matchedSibs = [];
    for (const ref of all) {
      if (Math.abs(ref.x - t) <= eps || Math.abs(ref.x + ref.width - t) <= eps || Math.abs(ref.x + ref.width / 2 - t) <= eps) {
        minY = Math.min(minY, ref.y);
        maxY = Math.max(maxY, ref.y + ref.height);
        if (ref !== parentBox) {
          addPts(ref);
          matchedSibs.push(ref);
        }
      }
    }
    guides.push({ axis: "x", at: sx(t), from: sy(minY), to: sy(maxY), pts });
    // Live vertical distance to the closest disjoint matched sibling along this X guide.
    if (!eqY && matchedSibs.length) {
      let bestGap = null;
      for (const r of matchedSibs) {
        if (finalBox.y >= r.y + r.height + 1) {
          const g = finalBox.y - (r.y + r.height);
          if (!bestGap || g < bestGap.v) bestGap = { y1: r.y + r.height, y2: finalBox.y, v: g, ref: r };
        } else if (r.y >= finalBox.y + finalBox.height + 1) {
          const g = r.y - (finalBox.y + finalBox.height);
          if (!bestGap || g < bestGap.v) bestGap = { y1: finalBox.y + finalBox.height, y2: r.y, v: g, ref: r };
        }
      }
      if (bestGap) {
        const oxLo = Math.max(finalBox.x, bestGap.ref.x);
        const oxHi = Math.min(finalBox.x + finalBox.width, bestGap.ref.x + bestGap.ref.width);
        const cx = oxLo < oxHi ? (oxLo + oxHi) / 2 : t;
        guides.push({ kind: "dist", axis: "y", x: sx(cx), y: sy(bestGap.y1), len: (bestGap.y2 - bestGap.y1) * z, v: bestGap.v });
      }
    }
  }

  if (snapY) {
    const t = snapY.t;
    let minX = finalBox.x;
    let maxX = finalBox.x + finalBox.width;
    const pts = [];
    const addPts = (b) => {
      const mid = b.x + b.width / 2;
      if (Math.abs(b.y + b.height / 2 - t) <= eps) pts.push([sx(mid), sy(t)]);
      else pts.push([sx(b.x), sy(t)], [sx(b.x + b.width), sy(t)]);
    };
    addPts(finalBox);
    const matchedSibs = [];
    for (const ref of all) {
      if (Math.abs(ref.y - t) <= eps || Math.abs(ref.y + ref.height - t) <= eps || Math.abs(ref.y + ref.height / 2 - t) <= eps) {
        minX = Math.min(minX, ref.x);
        maxX = Math.max(maxX, ref.x + ref.width);
        if (ref !== parentBox) {
          addPts(ref);
          matchedSibs.push(ref);
        }
      }
    }
    guides.push({ axis: "y", at: sy(t), from: sx(minX), to: sx(maxX), pts });
    if (!eqX && matchedSibs.length) {
      let bestGap = null;
      for (const r of matchedSibs) {
        if (finalBox.x >= r.x + r.width + 1) {
          const g = finalBox.x - (r.x + r.width);
          if (!bestGap || g < bestGap.v) bestGap = { x1: r.x + r.width, x2: finalBox.x, v: g, ref: r };
        } else if (r.x >= finalBox.x + finalBox.width + 1) {
          const g = r.x - (finalBox.x + finalBox.width);
          if (!bestGap || g < bestGap.v) bestGap = { x1: finalBox.x + finalBox.width, x2: r.x, v: g, ref: r };
        }
      }
      if (bestGap) {
        const oyLo = Math.max(finalBox.y, bestGap.ref.y);
        const oyHi = Math.min(finalBox.y + finalBox.height, bestGap.ref.y + bestGap.ref.height);
        const cy = oyLo < oyHi ? (oyLo + oyHi) / 2 : t;
        guides.push({ kind: "dist", axis: "x", x: sx(bestGap.x1), y: sy(cy), len: (bestGap.x2 - bestGap.x1) * z, v: bestGap.v });
      }
    }
  }

  // Equal-spacing twin distance pills.
  if (eqX) {
    for (const [b1, b2, x1, x2] of eqX.pairs) {
      const lo = Math.max(b1.y, b2.y);
      const hi = Math.min(b1.y + b1.height, b2.y + b2.height);
      const cy = lo < hi ? (lo + hi) / 2 : finalBox.y + finalBox.height / 2;
      guides.push({ kind: "dist", axis: "x", x: sx(x1), y: sy(cy), len: (x2 - x1) * z, v: eqX.gap });
    }
  }
  if (eqY) {
    for (const [b1, b2, y1, y2] of eqY.pairs) {
      const lo = Math.max(b1.x, b2.x);
      const hi = Math.min(b1.x + b1.width, b2.x + b2.width);
      const cx = lo < hi ? (lo + hi) / 2 : finalBox.x + finalBox.width / 2;
      guides.push({ kind: "dist", axis: "y", x: sx(cx), y: sy(y1), len: (y2 - y1) * z, v: eqY.gap });
    }
  }

  return { dx, dy, guides };
}

/**
 * Drag layers, one or many, wherever they are: each move finds where a drop would land, the deepest
 * frame under the pointer or the page. Into a flex frame, a gap-centered line shows the slot; into a
 * grid, the cell; into a frame laid out by hand (or onto the page), they go where they're dropped with
 * bounded smart guides & equal-spacing snapping. Dragged layers dim in place while an unclipped overlay
 * ghost follows the pointer cleanly across clipped frames and stacking contexts. Escape cancels cleanly.
 */
function moveLayers(e, ids, { onClickNoDrag = null, skipNestInto = null } = {}) {
  if (!ids.length) return;
  if (ids.some(isVector)) return moveVectors(e, ids);
  const base = B.board;
  const z = B.view.z;
  // Only the outermost of what's picked moves (a frame and something in it: the frame).
  ids = ids.filter((id) => base.nodes[id] && !ancestors(base, id).some((a) => ids.includes(a)));
  if (!ids.length) return;
  // Frames of their own on the page: artboards, which go into another frame only if they fit in it.
  const artboards = ids.every((id) => !base.nodes[id].parent && base.nodes[id].type === "frame");
  const parent0 = base.nodes[ids[0]].parent ?? null;
  const oneParent = ids.every((id) => (base.nodes[id].parent ?? null) === parent0);
  const free = ids.filter((id) => !inFlow(base, id));
  const allFree = free.length === ids.length;
  const fromFlowParent = ids.every((id) => {
    const pId = base.nodes[id]?.parent;
    const p = pId ? base.nodes[pId] : null;
    if (!p || !(isFlex(p) || isGrid(p))) return false;
    // A frame whose other children are all absolute is a hand-laid artboard, not a flowing flex/grid container.
    const others = (p.children ?? []).filter((c) => !ids.includes(c)).map((c) => base.nodes[c]).filter(Boolean);
    return others.length === 0 || others.some((k) => k.style.position !== "absolute" && k.style.position !== "fixed");
  });
  // Layers with position: absolute/fixed keep absolute positioning when dragged or Option-duplicated
  // inside or across flex/grid frames — never silently toggled off into flex/grid flow.
  const keepAbsolute = ids.every((id) => {
    const pos = base.nodes[id]?.style?.position;
    return pos === "absolute" || pos === "fixed";
  });
  // Preserve position: absolute when moving onto the page if it was explicitly absolute (from a flex/grid
  // parent, already absolute on the page, or explicitly checked via the Absolute position toggle).
  const persistAbsOnPage =
    keepAbsolute && (fromFlowParent || ids.every((id) => !base.nodes[id]?.parent || explicitAbs.has(id)));
  const parent0Inv = parent0 ? invertLinear(worldMatrixOf(parent0)) : new DOMMatrix();
  const boxes = Object.fromEntries(ids.map((id) => [id, worldBox(id)]));
  const lSizes = Object.fromEntries(ids.map((id) => [id, localSize(id)]));
  const radii = {};
  const cornerShapes = {};
  for (const id of ids) {
    const el = elOf(id);
    const cs = el ? getComputedStyle(el) : null;
    radii[id] = cs ? cs.borderRadius : "";
    cornerShapes[id] = (cs ? cs.cornerShape : "") || base.nodes[id]?.style?.cornerShape || "";
  }
  const starts = Object.fromEntries(free.map((id) => [id, placeOf(id)]));
  const grab = toWorld(e.clientX, e.clientY);
  const dragBox = unionOf(ids.map((id) => boxes[id]).filter(Boolean));
  // Cache snap references per target container so pointermove stays fast.
  const refCache = new Map();
  const refsFor = (into) => {
    const key = into ?? "__page__";
    if (!refCache.has(key)) refCache.set(key, snapRefsFor(into, ids, dragBox));
    return refCache.get(key);
  };
  const els = ids.map((id) => elOf(id)).filter(Boolean);
  const dimOriginals = (on) => {
    for (const el of els) el.classList.toggle("bd-dragging", on);
  };
  const makeGhosts = (dx, dy) => {
    const { x: vx, y: vy } = B.view;
    return ids
      .map((id) => {
        const b = boxes[id];
        if (!b) return null;
        return {
          x: (b.x + dx) * z + vx,
          y: (b.y + dy) * z + vy,
          width: Math.max(2, b.width * z),
          height: Math.max(2, b.height * z),
          radius: radii[id]?.replace(/(-?[\d.]+)px/g, (_, v) => `${Number(v) * z}px`),
          cornerShape: cornerShapes[id] || undefined,
        };
      })
      .filter(Boolean);
  };
  // A frame the pointer rests over (for going into a neighbour in the same layout).
  let resting = { id: null, since: 0 };
  const held = (id) => resting.id === id && performance.now() - resting.since >= 260;
  let restTimer = 0;
  // A frame whose layers are all placed by hand (most artboards) takes a drop where it's dropped, even
  // if it's a flex frame; one whose layers flow (or an empty one) takes it into its flow.
  const byHand = (f) => {
    const fr = node(f);
    if (!(isFlex(fr) || isGrid(fr))) return true;
    const kids = (fr.children ?? []).filter((x) => !ids.includes(x)).map(node).filter(Boolean);
    return kids.length > 0 && kids.every((k) => k.style.position === "absolute" || k.style.position === "fixed");
  };
  let plan = null;
  let previewed = false;
  let gpuShifted = false;
  let last = null;
  const parent0Mat = parent0 ? worldMatrixOf(parent0) : IDENTITY_MAT;
  const origTransforms = new Map();
  // Use zero-layout GPU translate3d during free shift drags unless dragging a child inside a
  // component master with live copies (a root component/set's canvas left/top never propagates).
  const canGpuShift = ids.every((id) => {
    const el = elOf(id);
    if (!el || el.dataset.virtual === "1") return false;
    if (!base.nodes[id]?.parent) return true;
    let cur = id;
    while (cur) {
      const cn = base.nodes[cur];
      if (cn?.isComponent || cn?.isComponentSet) {
        if (instancesOf(base, cur).length > 0 || (cn.isComponentSet && instancesOfSet(base, cur).length > 0)) return false;
      }
      cur = cn?.parent ?? null;
    }
    return true;
  });
  let glassDragTried = false;
  let glassDragReady = false;
  let inspX = null;
  let inspY = null;
  let origInspX = null;
  let origInspY = null;
  let inspQueried = false;
  const applyGpuShift = (pdx, pdy) => {
    const wdx = parent0Mat.a * pdx + parent0Mat.c * pdy;
    const wdy = parent0Mat.b * pdx + parent0Mat.d * pdy;
    if (!glassDragTried && (!artboards || els.some((e) => globalThis.BoardEffects?.isGlassEl?.(e))) && globalThis.BoardEffects?.hasGlass?.()) {
      glassDragTried = true;
      glassDragReady = Boolean(globalThis.BoardEffects.beginDrag?.(els));
    }
    for (const id of ids) {
      const el = elOf(id);
      if (el) {
        if (!origTransforms.has(id)) origTransforms.set(id, el.style.transform || "");
        const orig = origTransforms.get(id);
        el.style.transform = orig ? `translate3d(${pdx}px, ${pdy}px, 0) ${orig}` : `translate3d(${pdx}px, ${pdy}px, 0)`;
      }
      const b = boxes[id];
      if (b) dragShiftBoxes.set(id, { x: b.x + wdx, y: b.y + wdy, width: b.width, height: b.height });
    }
    if (ids.length === 1 && starts[ids[0]]) {
      if (!inspQueried) {
        inspQueried = true;
        inspX = document.querySelector('[data-insp-pos="x"] input');
        inspY = document.querySelector('[data-insp-pos="y"] input');
        if (inspX) origInspX = inspX.value;
        if (inspY) origInspY = inspY.value;
      }
      const st0 = starts[ids[0]];
      if (inspX?.isConnected && document.activeElement !== inspX) inspX.value = String(st0.left + pdx);
      if (inspY?.isConnected && document.activeElement !== inspY) inspY.value = String(st0.top + pdy);
    }
    if (glassDragReady) globalThis.BoardEffects.updateDrag?.(wdx, wdy);
    gpuShifted = true;
  };
  const clearGpuShift = (refreshGlass = true, restoreInsp = false) => {
    glassDragTried = false;
    if (glassDragReady) {
      glassDragReady = false;
      globalThis.BoardEffects?.endDrag?.(refreshGlass);
    }
    if (restoreInsp) {
      if (inspX?.isConnected && origInspX != null && document.activeElement !== inspX) inspX.value = origInspX;
      if (inspY?.isConnected && origInspY != null && document.activeElement !== inspY) inspY.value = origInspY;
    }
    inspX = inspY = null;
    origInspX = origInspY = null;
    inspQueried = false;
    if (!gpuShifted) return;
    for (const [id, orig] of origTransforms) {
      const el = elOf(id);
      if (el) el.style.transform = orig;
    }
    origTransforms.clear();
    dragShiftBoxes.clear();
    gpuShifted = false;
  };
  const cEl = canvasEl.current;
  // Constrain movement to horizontal, vertical, or 45° diagonal when Shift is held (as in Figma).
  const axisLock = (dx, dy) => {
    const ax = Math.abs(dx);
    const ay = Math.abs(dy);
    if (!ax && !ay) return [0, 0];
    const ratio = Math.min(ax, ay) / Math.max(ax, ay);
    if (ratio < 0.414) return ax >= ay ? [dx, 0] : [0, dy];
    const d = (ax + ay) / 2;
    return [Math.sign(dx) * d, Math.sign(dy) * d];
  };
  // Include original layer(s) as a snap/distance target when Option-duplicating!
  const dupRefsFor = (into) => {
    const baseRefs = refsFor(into);
    if (!dragBox || into !== parent0) return baseRefs;
    return { parentBox: baseRefs.parentBox, sibs: [dragBox, ...baseRefs.sibs] };
  };
  // Precompute lightweight world-space hit-test bounds once on drag start so pointermove skips
  // document.elementsFromPoint() (and its forced Blink layout) whenever the pointer stays in clear space.
  const ptIn = (b, px, py) => b && px >= b.x && px <= b.x + b.width && py >= b.y && py <= b.y + b.height;
  const pageRoots = currentPage()?.children ?? [];
  const dragRootId = parent0 ? rootOf(base, parent0) : null;
  const biggerRootBoxes = [];
  if (artboards && dragBox) {
    for (let i = 0; i < pageRoots.length; i++) {
      const rid = pageRoots[i];
      if (ids.includes(rid)) continue;
      const rn = base.nodes[rid];
      if (!rn || rn.hidden || rn.locked || rn.type !== "frame" || rn.mask) continue;
      const rb = rootBoxOf(base, rid);
      if (rb && rb.width >= dragBox.width && rb.height >= dragBox.height) biggerRootBoxes.push(rb);
    }
  }
  let fastParentBox = null;
  let fastSibFrames = null;
  let fastAboveRoots = null;
  if (!artboards && allFree && oneParent && parent0 && isIdentityLinear(parent0Mat)) {
    const pNode = base.nodes[parent0];
    if (pNode && !pNode.locked && !pNode.mask) {
      fastParentBox = worldBox(parent0);
      if (fastParentBox) {
        fastSibFrames = [];
        for (const cid of pNode.children ?? []) {
          if (ids.includes(cid)) continue;
          const cn = base.nodes[cid];
          if (!cn || cn.hidden || cn.type !== "frame" || cn.mask) continue;
          const cb = worldBox(cid);
          if (cb) fastSibFrames.push(cb);
        }
        // Also check any root artboard painted above dragRootId that could overlap parent0.
        fastAboveRoots = [];
        const myIdx = dragRootId ? pageRoots.indexOf(dragRootId) : -1;
        for (let i = myIdx + 1; i < pageRoots.length; i++) {
          const rid = pageRoots[i];
          const rn = base.nodes[rid];
          if (!rn || rn.hidden || rn.type !== "frame") continue;
          const rb = rootBoxOf(base, rid);
          if (rb && rb.x <= fastParentBox.x + fastParentBox.width && rb.x + rb.width >= fastParentBox.x && rb.y <= fastParentBox.y + fastParentBox.height && rb.y + rb.height >= fastParentBox.y) {
            fastAboveRoots.push(rb);
          }
        }
        // Check if any ancestor frame has later sibling frames painted on top of parent0.
        let anc = parent0;
        while (anc && anc !== dragRootId) {
          const ap = base.nodes[anc]?.parent;
          if (!ap) break;
          const ak = base.nodes[ap]?.children ?? [];
          const ai = ak.indexOf(anc);
          for (let i = ai + 1; i < ak.length; i++) {
            const sib = base.nodes[ak[i]];
            if (!sib || sib.hidden || sib.type !== "frame") continue;
            const sb = worldBox(ak[i]);
            if (sb && sb.x <= fastParentBox.x + fastParentBox.width && sb.x + sb.width >= fastParentBox.x && sb.y <= fastParentBox.y + fastParentBox.height && sb.y + sb.height >= fastParentBox.y) {
              fastAboveRoots.push(sb);
            }
          }
          anc = ap;
        }
      }
    }
  }
  const fastFrameAt = (ev, wx, wy) => {
    if (artboards) {
      let maybeBigger = false;
      for (let i = 0; i < biggerRootBoxes.length; i++) {
        if (ptIn(biggerRootBoxes[i], wx, wy)) { maybeBigger = true; break; }
      }
      if (!maybeBigger) return null;
      return frameAt(ev.clientX, ev.clientY, ids);
    }
    if (fastParentBox && ptIn(fastParentBox, wx, wy)) {
      let covered = false;
      for (let i = 0; i < fastAboveRoots.length; i++) {
        if (ptIn(fastAboveRoots[i], wx, wy)) { covered = true; break; }
      }
      if (!covered) {
        let hitSib = false;
        for (let i = 0; i < fastSibFrames.length; i++) {
          if (ptIn(fastSibFrames[i], wx, wy)) { hitSib = true; break; }
        }
        if (!hitSib) return parent0;
      }
    }
    return frameAt(ev.clientX, ev.clientY, ids);
  };

  const decide = (ev) => {
    last = ev;
    const dup = Boolean(ev.altKey || altDown);
    cEl?.classList.toggle("copying", dup);
    const w = toWorld(ev.clientX, ev.clientY);
    let dx = w.x - grab.x;
    let dy = w.y - grab.y;
    if (ev.shiftKey) [dx, dy] = axisLock(dx, dy);
    // Where it would land (holding Space mid-drag ignores auto-nesting and stays in current parent, as in Figma).
    let into = parent0;
    if (!spaceDown) {
      const raw = fastFrameAt(ev, w.x, w.y);
      if (raw !== resting.id) {
        resting = { id: raw, since: performance.now() };
        clearTimeout(restTimer);
        if (raw) restTimer = setTimeout(() => last && B.dragging && decide(last), 280);
      }
      into = dropFrameAt(ev.clientX, ev.clientY, ids, held, raw);
      // When pulling a selected underneath layer out from behind an overlapping upper layer, don't accidentally nest into that covering layer.
      if (skipNestInto && into && (into === skipNestInto || ancestors(base, into).includes(skipNestInto))) into = parent0;
      // An explicitly absolute-positioned layer inside a flex/grid frame stays in that parent frame while
      // dragged over sibling/descendant elements inside it instead of diving into them and losing absolute position.
      if (keepAbsolute && fromFlowParent && oneParent && parent0 && into && ancestors(base, into).includes(parent0)) into = parent0;
      // A frame of its own on the page (an artboard) goes into another frame only if it fits in it: artboards side by side never nest.
      if (artboards && into) {
        const tb = worldBox(into);
        const g = unionOf(ids.map((id) => boxes[id]).filter(Boolean));
        if (!tb || g.width > tb.width || g.height > tb.height) into = parent0;
      }
    }
    const frame = into ? node(into) : null;
    // If dragging over a zoomed-out LOD Grid or Flex artboard, hydrate its live DOM so grid cells & flow slots measure accurately.
    if (frame && (isGrid(frame) || isFlex(frame)) && elOf(into)?.dataset.lod === "1") ensureLiveRoots([into]);
    // Still in the frame (or on the page) where they're placed by hand (and not Option-duplicating): live move with smart guides.
    if (!dup && allFree && oneParent && into === parent0) {
      let guides = [];
      if (dragBox) {
        const sn = computeSnap({ ...dragBox, x: dragBox.x + dx, y: dragBox.y + dy }, refsFor(parent0), z, ev.metaKey);
        dx += sn.dx;
        dy += sn.dy;
        guides = sn.guides;
      }
      const pdx = Math.round(parent0Inv.a * dx + parent0Inv.c * dy);
      const pdy = Math.round(parent0Inv.b * dx + parent0Inv.d * dy);
      dimOriginals(false);
      plan = {
        kind: "shift",
        dup: false,
        ops: ids.map((id) => {
          const st = base.nodes[id]?.style ?? {};
          return {
            op: "set",
            id,
            style: {
              left: `${starts[id].left + pdx}px`,
              top: `${starts[id].top + pdy}px`,
              ...(st.right != null ? { right: null } : {}),
              ...(st.bottom != null ? { bottom: null } : {}),
            },
          };
        }),
      };
      B.guides = guides;
      B.drop = null;
      if (canGpuShift) {
        applyGpuShift(pdx, pdy);
        return notify(["guides", "drop"]);
      }
      previewed = true;
      return preview(base, plan.ops);
    }
    // Anywhere else (or Option-duplicating): float crisp unclipped overlay ghosts over all frames.
    clearGpuShift(true, true);
    if (previewed) {
      B.board = base;
      previewed = false;
    }
    // Originals stay opaque & untouched when duplicating; dimmed when moving.
    dimOriginals(!dup);
    if (frame && !byHand(into) && !keepAbsolute && isGrid(frame)) {
      B.guides = [];
      const ghosts = makeGhosts(dx, dy);
      if (ids.length === 1) {
        const drop = gridDrop(into, ev.clientX, ev.clientY, dup ? null : ids[0]);
        plan = drop ? { kind: "grid", dup, into, drop, dx, dy } : null;
        return bset({ drop: drop ? { grid: into, cell: drop.rect, into, ghosts, dup } : { into, ghosts, dup } });
      }
      const mdrop = gridManyDrop(into, ev.clientX, ev.clientY, ids, oneParent && parent0 === into ? { x: e.clientX, y: e.clientY } : null);
      plan = { kind: "grid-many", dup, into, mdrop, dx, dy };
      return bset({ drop: mdrop?.rect ? { grid: into, cell: mdrop.rect, into, ghosts, dup } : { grid: into, into, ghosts, dup } });
    }
    if (frame && !byHand(into) && !keepAbsolute) {
      B.guides = [];
      const slot = flowSlot(into, ev.clientX, ev.clientY, dup ? [] : ids);
      const ghosts = makeGhosts(dx, dy);
      plan = { kind: "flow", dup, into, index: slot.index, dx, dy };
      return bset({ drop: { line: slot.line, into, ghosts, dup, showTag: into !== parent0 } });
    }
    // Free target frame (or page): snap dragged layer(s) against target's edges, centre & children (plus original when duplicating).
    let guides = [];
    if (dragBox) {
      const sn = computeSnap({ ...dragBox, x: dragBox.x + dx, y: dragBox.y + dy }, dup ? dupRefsFor(into) : refsFor(into), z, ev.metaKey);
      dx += sn.dx;
      dy += sn.dy;
      guides = sn.guides;
    }
    B.guides = guides;
    const ghosts = makeGhosts(dx, dy);
    plan = { kind: "place", dup, into, dx, dy };
    bset({ drop: into ? { into, ghosts, dup, showTag: into !== parent0 } : { ghosts, dup } });
  };
  // Re-evaluate immediately if Space (ignore auto-nesting), Alt (duplicate), Shift (axis-lock), or Meta changes mid-drag.
  const onModKey = (ev) => {
    if (!last || !B.dragging) return;
    if (ev.code === "Space" || ev.key === "Alt" || ev.key === "Shift" || ev.key === "Meta") {
      decide({ clientX: last.clientX, clientY: last.clientY, altKey: ev.altKey, shiftKey: ev.shiftKey, metaKey: ev.metaKey });
    }
  };
  addEventListener("keydown", onModKey);
  addEventListener("keyup", onModKey);
  const cleanupMods = () => {
    removeEventListener("keydown", onModKey);
    removeEventListener("keyup", onModKey);
    cEl?.classList.remove("copying");
  };
  const reset = () => {
    cleanupMods();
    clearTimeout(restTimer);
    clearGpuShift(true, true);
    dimOriginals(false);
    B.guides = [];
    bset({ drop: null });
    if (previewed) {
      B.board = base;
      previewed = false;
    }
  };
  drag(e, {
    kind: "move",
    move: decide,
    cancel: () => {
      reset();
      notify();
    },
    up: (ev, moved) => {
      const hadPreview = previewed;
      cleanupMods();
      clearTimeout(restTimer);
      const willCommitShift = Boolean(moved && plan?.kind === "shift");
      clearGpuShift(!willCommitShift, !(moved && plan));
      dimOriginals(false);
      B.guides = [];
      bset({ drop: null });
      if (!moved || !plan) {
        if (hadPreview) B.board = base;
        if (!moved && onClickNoDrag) onClickNoDrag();
        return notify();
      }
      if (hadPreview) B.board = base;
      const ops = [];
      // Option-drag duplicate: clone every dragged subtree and place the clones at the drop target!
      if (plan.dup) {
        const made = [];
        let simBoard = base;
        const addClone = (id, parent, index, stylePatch) => {
          // Option-dragging a variant inside a component set creates a new variant instead of a copy.
          if (parent && simBoard.nodes[parent]?.isComponentSet && simBoard.nodes[id]?.isComponent) {
            const added = addVariantOps(simBoard, id);
            ops.push(...added.ops);
            simBoard = applyOps(simBoard, added.ops).board;
            made.push(added.variantId);
            return;
          }
          const clone = copyTree(base, id, parent);
          const root = clone.nodes[clone.id];
          if (!base.nodes[id].isComponent && !base.nodes[id].isComponentSet) root.name = base.nodes[id].name;
          Object.assign(root.style, stylePatch);
          for (const [k, v] of Object.entries(root.style)) if (v == null) delete root.style[k];
          ops.push({ op: "add", nodes: clone.nodes, ids: [clone.id], parent, page: parent ? undefined : B.page, ...(index !== undefined ? { index } : {}) });
          made.push(clone.id);
        };
        if (plan.kind === "grid") {
          const id = ids[0];
          const st = { ...(!inFlow(base, id) ? joinFlowStyle : {}), ...(plan.drop.style ?? {}) };
          addClone(id, plan.into, plan.drop.reorder ? plan.drop.index : undefined, st);
        } else if (plan.kind === "grid-many") {
          const boxOf = (id) => boxes[id] ?? { x: 0, y: 0, width: 0, height: 0 };
          const order = ids.slice().sort((a, b) => boxOf(a).y - boxOf(b).y || boxOf(a).x - boxOf(b).x);
          for (const id of order) {
            const st = { ...(inFlow(base, id) ? keepFillStyle(base, id, plan.into) : joinFlowStyle) };
            intoGridStyle(st);
            addClone(id, plan.into, undefined, st);
          }
        } else if (plan.kind === "flow") {
          const boxOf = (id) => boxes[id] ?? { x: 0, y: 0, width: 0, height: 0 };
          const row = !(node(plan.into).style.flexDirection ?? "row").startsWith("column") || isGrid(node(plan.into));
          const order = ids.slice().sort((a, b) => (row ? boxOf(a).x - boxOf(b).x || boxOf(a).y - boxOf(b).y : boxOf(a).y - boxOf(b).y || boxOf(a).x - boxOf(b).x));
          order.forEach((id, i) => {
            const st = { ...(inFlow(base, id) ? keepFillStyle(base, id, plan.into) : joinFlowStyle), gridColumn: null, gridRow: null, gridArea: null };
            addClone(id, plan.into, plan.index + i, st);
          });
        } else {
          for (const id of ids) {
            const b = boxes[id];
            if (!b) continue;
            const sz = lSizes[id];
            const at = sz && !isIdentityLinear(ownMatrixOf(id))
              ? (() => {
                  const cPt = placeIn(plan.into, b.x + b.width / 2 + plan.dx, b.y + b.height / 2 + plan.dy);
                  return { left: Math.round(cPt.left - sz.width / 2), top: Math.round(cPt.top - sz.height / 2) };
                })()
              : placeIn(plan.into, b.x + plan.dx, b.y + plan.dy);
            const st = { left: `${at.left}px`, top: `${at.top}px`, right: null, bottom: null, position: plan.into || persistAbsOnPage ? "absolute" : null, gridColumn: null, gridRow: null, gridArea: null };
            if (inFlow(base, id) || (base.nodes[id].parent ?? null) !== plan.into) Object.assign(st, leaveFlowStyle(base, id, b));
            addClone(id, plan.into, undefined, st);
          }
          if (plan.into && !node(plan.into).style.position) ops.push({ op: "set", id: plan.into, style: { position: "relative" } });
        }
        if (ops.length && commit(ops, { label: "Duplicate" }) !== false) {
          if (persistAbsOnPage) for (const cid of made) explicitAbs.add(cid);
          select(made);
          if (plan.into && ids.some((id) => (base.nodes[id]?.parent ?? null) !== plan.into)) flashDrop(plan.into);
        } else notify();
        return;
      }
      if (plan.kind === "shift") ops.push(...plan.ops);
      else if (plan.kind === "grid") {
        const id = ids[0];
        if (!inFlow(base, id)) ops.push({ op: "set", id, style: joinFlowStyle });
        ops.push(...gridDropOps(plan.drop, id));
      } else if (plan.kind === "grid-many") {
        const boxOf = (id) => boxes[id] ?? { x: 0, y: 0, width: 0, height: 0 };
        const order = ids.slice().sort((a, b) => boxOf(a).y - boxOf(b).y || boxOf(a).x - boxOf(b).x);
        if (plan.mdrop?.mode === "shift") {
          for (const p of plan.mdrop.placements) {
            const gc = p.columnSpan > 1 ? `${p.col} / span ${p.columnSpan}` : `${p.col}`;
            const gr = p.rowSpan > 1 ? `${p.row} / span ${p.rowSpan}` : `${p.row}`;
            ops.push({ op: "set", id: p.id, style: { gridColumn: gc, gridRow: gr, gridArea: null } });
          }
        } else {
          const baseIdx = plan.mdrop?.index ?? (node(plan.into)?.children ?? []).filter((c) => !order.includes(c)).length;
          for (const id of order) ops.push({ op: "move", id, parent: plan.into });
          order.forEach((id, i) => {
            ops.push({ op: "move", id, parent: plan.into, index: baseIdx + i });
            const st = { ...(inFlow(base, id) ? keepFillStyle(base, id, plan.into) : joinFlowStyle) };
            if (base.nodes[id].parent !== plan.into) intoGridStyle(st);
            ops.push({ op: "set", id, style: st });
          });
        }
      } else if (plan.kind === "flow") {
        // In the order they're seen along the layout, at the slot.
        const boxOf = (id) => boxes[id] ?? { x: 0, y: 0, width: 0, height: 0 };
        const row = !(node(plan.into).style.flexDirection ?? "row").startsWith("column") || isGrid(node(plan.into));
        const order = ids.slice().sort((a, b) => (row ? boxOf(a).x - boxOf(b).x || boxOf(a).y - boxOf(b).y : boxOf(a).y - boxOf(b).y || boxOf(a).x - boxOf(b).x));
        // Dropped back where it was: nothing to do.
        if (order.length === 1 && base.nodes[order[0]].parent === plan.into && inFlow(base, order[0]) && (base.nodes[plan.into].children ?? []).indexOf(order[0]) === plan.index) return notify();
        if (order.length === 1) ops.push({ op: "move", id: order[0], parent: plan.into, index: plan.index });
        else {
          for (const id of order) ops.push({ op: "move", id, parent: plan.into });
          order.forEach((id, i) => ops.push({ op: "move", id, parent: plan.into, index: plan.index + i }));
        }
        for (const id of order) {
          ops.push({ op: "set", id, style: { ...(inFlow(base, id) ? keepFillStyle(base, id, plan.into) : joinFlowStyle) } });
          ops.push(...leaveGridOps(id, plan.into));
        }
      } else {
        // Into a frame laid out by hand, or onto the page: where they were dropped, the same size.
        for (const id of ids) {
          const b = boxes[id];
          if (!b) continue;
          const sz = lSizes[id];
          const at = sz && !isIdentityLinear(ownMatrixOf(id))
            ? (() => {
                const cPt = placeIn(plan.into, b.x + b.width / 2 + plan.dx, b.y + b.height / 2 + plan.dy);
                return { left: Math.round(cPt.left - sz.width / 2), top: Math.round(cPt.top - sz.height / 2) };
              })()
            : placeIn(plan.into, b.x + plan.dx, b.y + plan.dy);
          const n = base.nodes[id];
          if ((n.parent ?? null) !== plan.into) ops.push({ op: "move", id, parent: plan.into, ...(plan.into ? {} : { page: B.page }) });
          const style = { left: `${at.left}px`, top: `${at.top}px`, right: null, bottom: null, position: plan.into || persistAbsOnPage ? "absolute" : null };
          if (inFlow(base, id) || (n.parent ?? null) !== plan.into) Object.assign(style, leaveFlowStyle(base, id, b));
          ops.push({ op: "set", id, style }, ...leaveGridOps(id, plan.into));
          if (persistAbsOnPage) explicitAbs.add(id);
        }
        if (plan.into && !node(plan.into).style.position) ops.push({ op: "set", id: plan.into, style: { position: "relative" } });
      }
      if (ops.length && commit(ops, { label: "Move" }) !== false) {
        if (plan.into && ids.some((id) => (base.nodes[id]?.parent ?? null) !== plan.into)) flashDrop(plan.into);
      } else notify();
    },
  });
}

/** A box on screen (client px) after dragging handle `h` by dx, dy, as drag-resizing makes it. */
function resized(b, h, dx, dy, keep) {
  let w = b.width + (h.includes("e") ? dx : h.includes("w") ? -dx : 0);
  let hh = b.height + (h.includes("s") ? dy : h.includes("n") ? -dy : 0);
  if (keep) {
    const k = Math.abs(w / Math.max(1e-6, b.width) - 1) > Math.abs(hh / Math.max(1e-6, b.height) - 1) ? w / Math.max(1e-6, b.width) : hh / Math.max(1e-6, b.height);
    w = b.width * k;
    hh = b.height * k;
  }
  w = Math.max(1, w);
  hh = Math.max(1, hh);
  return { x: h.includes("w") ? b.x + b.width - w : b.x, y: h.includes("n") ? b.y + b.height - hh : b.y, width: w, height: hh };
}

function resizeVector(e, id, h, keep = false) {
  const base = B.board;
  const sp = vectorSpace(id);
  if (!sp) return;
  let ops = [];
  drag(e, {
    threshold: 0,
    kind: "resize",
    move: (ev) => {
      ops = [vectorStep(base.nodes[id], sp, resized(sp.from, h, ev.clientX - e.clientX, ev.clientY - e.clientY, keep || (ev.shiftKey && h.length === 2)))];
      preview(base, ops);
    },
    up: (ev, moved) => {
      if (!moved || !ops.length) {
        B.board = base;
        return notify();
      }
      B.board = base;
      commit(ops, { label: "Resize" });
    },
    cancel: () => {
      B.board = base;
      notify();
    },
  });
}

function resize(e, id, h, keep = false) {
  e.stopPropagation();
  if (isVector(id)) return resizeVector(e, id, h, keep);
  // In a grid: across its cells, a layer's span changes.
  if (!keep && inGrid(id) && resizeInGrid(e, id, h)) return;
  const base = B.board;
  const n = node(id);
  const box0 = worldBox(id);
  const sz0 = localSize(id);
  const lw0 = sz0?.width ?? box0.width;
  const lh0 = sz0?.height ?? box0.height;
  const mWorld = worldMatrixOf(id);
  const mWorldInv = invertLinear(mWorld);
  const mOwn = ownMatrixOf(id);
  const isUnrotated = isIdentityLinear(mWorld);
  const ownUnrotated = isIdentityLinear(mOwn);
  const originAt = transformOriginEval(n);
  const free = !inFlow(base, id);
  const start = free ? placeOf(id) : null;
  const z = B.view.z;
  const ratio = lw0 / Math.max(1, lh0);
  const parent = n.parent ? node(n.parent) : null;
  const parentRow = parent && isFlex(parent) && !(parent.style.flexDirection ?? "row").startsWith("column");
  const refs = snapRefsFor(n.parent ?? null, [id], box0);
  const allRefs = refs.parentBox ? [refs.parentBox, ...refs.sibs] : refs.sibs;
  const grab = toWorld(e.clientX, e.clientY);
  const tol = SNAP / z;
  let ops = [];
  drag(e, {
    threshold: 0,
    kind: "resize",
    move: (ev) => {
      const cur = toWorld(ev.clientX, ev.clientY);
      const dwx = cur.x - grab.x;
      const dwy = cur.y - grab.y;
      // Project pointer delta into the layer's own local (unrotated, unflipped, unscaled) axes.
      const du = mWorldInv.a * dwx + mWorldInv.c * dwy;
      const dv = mWorldInv.b * dwx + mWorldInv.d * dwy;
      // ⌥ resizes symmetrically from the layer's centre (as in Figma).
      const center = Boolean(ev.altKey);
      const mult = center ? 2 : 1;
      let w = lw0 + mult * (h.includes("e") ? du : h.includes("w") ? -du : 0);
      let hh = lh0 + mult * (h.includes("s") ? dv : h.includes("n") ? -dv : 0);
      const guides = [];
      if (isUnrotated && !ev.metaKey && !center && !(ev.shiftKey && h.length === 2) && allRefs.length) {
        const { x: vx, y: vy } = B.view;
        const sx = (wx) => wx * z + vx;
        const sy = (wy) => wy * z + vy;
        // Snap active horizontal edge (w or e) to parent/sibling edges.
        if (h.includes("e") || h.includes("w")) {
          const edge = h.includes("e") ? box0.x + w : box0.x + box0.width - w;
          let best = null;
          for (const r of allRefs)
            for (const t of [r.x, r.x + r.width / 2, r.x + r.width]) {
              const d = t - edge;
              if (Math.abs(d) <= tol && (!best || Math.abs(d) < Math.abs(best.d))) best = { d, t };
            }
          if (best) {
            w += h.includes("e") ? best.d : -best.d;
            let y0 = h.includes("n") ? box0.y + box0.height - hh : box0.y;
            let y1 = y0 + hh;
            const pts = [[sx(best.t), sy(y0)], [sx(best.t), sy(y1)]];
            for (const r of allRefs) {
              if (Math.abs(r.x - best.t) <= 0.75 / z || Math.abs(r.x + r.width / 2 - best.t) <= 0.75 / z || Math.abs(r.x + r.width - best.t) <= 0.75 / z) {
                y0 = Math.min(y0, r.y);
                y1 = Math.max(y1, r.y + r.height);
                if (r !== refs.parentBox) pts.push([sx(best.t), sy(r.y)], [sx(best.t), sy(r.y + r.height)]);
              }
            }
            guides.push({ axis: "x", at: sx(best.t), from: sy(y0), to: sy(y1), pts });
          }
        }
        // Snap active vertical edge (n or s) to parent/sibling edges & centres.
        if (h.includes("n") || h.includes("s")) {
          const edge = h.includes("s") ? box0.y + hh : box0.y + box0.height - hh;
          let best = null;
          for (const r of allRefs)
            for (const t of [r.y, r.y + r.height / 2, r.y + r.height]) {
              const d = t - edge;
              if (Math.abs(d) <= tol && (!best || Math.abs(d) < Math.abs(best.d))) best = { d, t };
            }
          if (best) {
            hh += h.includes("s") ? best.d : -best.d;
            let x0 = h.includes("w") ? box0.x + box0.width - w : box0.x;
            let x1 = x0 + w;
            const pts = [[sx(x0), sy(best.t)], [sx(x1), sy(best.t)]];
            for (const r of allRefs) {
              if (Math.abs(r.y - best.t) <= 0.75 / z || Math.abs(r.y + r.height / 2 - best.t) <= 0.75 / z || Math.abs(r.y + r.height - best.t) <= 0.75 / z) {
                x0 = Math.min(x0, r.x);
                x1 = Math.max(x1, r.x + r.width);
                if (r !== refs.parentBox) pts.push([sx(r.x), sy(best.t)], [sx(r.x + r.width), sy(best.t)]);
              }
            }
            guides.push({ axis: "y", at: sy(best.t), from: sx(x0), to: sx(x1), pts });
          }
        }
      }
      if ((keep || ev.shiftKey) && h.length === 2) {
        if (Math.abs(du) / Math.max(1, lw0) > Math.abs(dv) / Math.max(1, lh0)) hh = w / ratio;
        else w = hh * ratio;
      }
      w = Math.max(1, Math.round(w));
      hh = Math.max(1, Math.round(hh));
      const style = {};
      const changedW = h.includes("e") || h.includes("w") || ((keep || ev.shiftKey) && h.length === 2);
      const changedH = h.includes("n") || h.includes("s") || ((keep || ev.shiftKey) && h.length === 2);
      if (changedW) {
        style.width = `${w}px`;
        // A layer that filled its row stops growing once it has a width of its own.
        if (parentRow && !free) Object.assign(style, { flexGrow: null, flexBasis: null, flex: null });
        if (parent && !parentRow && !free && n.style.alignSelf === "stretch") style.alignSelf = null;
      }
      if (changedH) {
        style.height = `${hh}px`;
        if (parent && !parentRow && isFlex(parent) && !free) Object.assign(style, { flexGrow: null, flexBasis: null, flex: null });
      }
      if (free) {
        if (ownUnrotated) {
          if (center) {
            if (changedW) style.left = `${Math.round(start.left + (lw0 - w) / 2)}px`;
            if (changedH) style.top = `${Math.round(start.top + (lh0 - hh) / 2)}px`;
          } else {
            if (h.includes("w")) style.left = `${Math.round(start.left + lw0 - w)}px`;
            if (h.includes("n")) style.top = `${Math.round(start.top + lh0 - hh)}px`;
          }
        } else {
          // Solve for (left, top) in parent space so the opposite edge/corner (or centre with ⌥) stays
          // pinned in world space regardless of rotation, flips, scale, skew, or transform-origin.
          const auFrac = center ? 0.5 : h.includes("w") ? 1 : h.includes("e") ? 0 : 0.5;
          const avFrac = center ? 0.5 : h.includes("n") ? 1 : h.includes("s") ? 0 : 0.5;
          const finalW = changedW ? w : lw0;
          const finalH = changedH ? hh : lh0;
          const o0 = originAt(lw0, lh0);
          const o1 = originAt(finalW, finalH);
          const dxLoc = auFrac * lw0 - o0.ox - (auFrac * finalW - o1.ox);
          const dyLoc = avFrac * lh0 - o0.oy - (avFrac * finalH - o1.oy);
          const dRotX = mOwn.a * dxLoc + mOwn.c * dyLoc;
          const dRotY = mOwn.b * dxLoc + mOwn.d * dyLoc;
          style.left = `${Math.round(start.left + (o0.ox - o1.ox) + dRotX)}px`;
          style.top = `${Math.round(start.top + (o0.oy - o1.oy) + dRotY)}px`;
        }
        if (changedW && n.style.right != null) {
          style.left ??= `${Math.round(start.left)}px`;
          style.right = null;
        }
        if (changedH && n.style.bottom != null) {
          style.top ??= `${Math.round(start.top)}px`;
          style.bottom = null;
        }
      }
      B.guides = guides;
      ops = [{ op: "set", id, style }];
      preview(base, ops);
    },
    up: (ev, moved) => {
      B.guides = [];
      if (!moved || !ops.length) {
        B.board = base;
        return notify();
      }
      B.board = base;
      commit(ops, { label: "Resize" });
    },
    cancel: () => {
      B.guides = [];
      B.board = base;
      notify();
    },
  });
}

/** Resize several layers as one: each keeps its place and share of the box they make together. */
function resizeMany(e, ids, h, keep = false) {
  e.stopPropagation();
  const base = B.board;
  const top = ids.filter((id) => !ancestors(base, id).some((a) => ids.includes(a)));
  const boxes = Object.fromEntries(top.map((id) => [id, worldBox(id)]).filter(([, b]) => b));
  const list = Object.keys(boxes);
  if (!list.length) return;
  const g = unionOf(Object.values(boxes));
  const starts = Object.fromEntries(list.filter((id) => !inFlow(base, id) && !isVector(id)).map((id) => [id, placeOf(id)]));
  const localSz = Object.fromEntries(list.map((id) => [id, localSize(id)]));
  const worldMats = Object.fromEntries(list.map((id) => [id, worldMatrixOf(id)]));
  const parentInvs = Object.fromEntries(list.map((id) => [id, invertLinear(parentMatrixOf(id))]));
  const ownMats = Object.fromEntries(list.map((id) => [id, ownMatrixOf(id)]));
  const originEvals = Object.fromEntries(list.map((id) => [id, transformOriginEval(base.nodes[id])]));
  const spaces = Object.fromEntries(list.filter(isVector).map((id) => [id, vectorSpace(id)]).filter(([, sp]) => sp));
  const z = B.view.z;
  const p0 = base.nodes[list[0]]?.parent ?? null;
  const refs = list.every((id) => (base.nodes[id]?.parent ?? null) === p0) ? snapRefsFor(p0, list, g) : { parentBox: null, sibs: [] };
  const allRefs = refs.parentBox ? [refs.parentBox, ...refs.sibs] : refs.sibs;
  const grab = toWorld(e.clientX, e.clientY);
  const tol = SNAP / z;
  let ops = [];
  drag(e, {
    threshold: 0,
    kind: "resize",
    move: (ev) => {
      const cur = toWorld(ev.clientX, ev.clientY);
      const dx = cur.x - grab.x;
      const dy = cur.y - grab.y;
      const center = Boolean(ev.altKey);
      const mult = center ? 2 : 1;
      let w = Math.max(4, g.width + mult * (h.includes("e") ? dx : h.includes("w") ? -dx : 0));
      let hh = Math.max(4, g.height + mult * (h.includes("s") ? dy : h.includes("n") ? -dy : 0));
      const guides = [];
      if (!ev.metaKey && !center && !(keep || ev.shiftKey) && allRefs.length) {
        const { x: vx, y: vy } = B.view;
        const sx0 = (wx) => wx * z + vx;
        const sy0 = (wy) => wy * z + vy;
        if (h.includes("e") || h.includes("w")) {
          const edge = h.includes("e") ? g.x + w : g.x + g.width - w;
          let best = null;
          for (const r of allRefs)
            for (const t of [r.x, r.x + r.width / 2, r.x + r.width]) {
              const d = t - edge;
              if (Math.abs(d) <= tol && (!best || Math.abs(d) < Math.abs(best.d))) best = { d, t };
            }
          if (best) {
            w = Math.max(4, w + (h.includes("e") ? best.d : -best.d));
            let y0 = h.includes("n") ? g.y + g.height - hh : g.y;
            let y1 = y0 + hh;
            const pts = [[sx0(best.t), sy0(y0)], [sx0(best.t), sy0(y1)]];
            for (const r of allRefs) {
              if (Math.abs(r.x - best.t) <= 0.75 / z || Math.abs(r.x + r.width / 2 - best.t) <= 0.75 / z || Math.abs(r.x + r.width - best.t) <= 0.75 / z) {
                y0 = Math.min(y0, r.y);
                y1 = Math.max(y1, r.y + r.height);
                if (r !== refs.parentBox) pts.push([sx0(best.t), sy0(r.y)], [sx0(best.t), sy0(r.y + r.height)]);
              }
            }
            guides.push({ axis: "x", at: sx0(best.t), from: sy0(y0), to: sy0(y1), pts });
          }
        }
        if (h.includes("n") || h.includes("s")) {
          const edge = h.includes("s") ? g.y + hh : g.y + g.height - hh;
          let best = null;
          for (const r of allRefs)
            for (const t of [r.y, r.y + r.height / 2, r.y + r.height]) {
              const d = t - edge;
              if (Math.abs(d) <= tol && (!best || Math.abs(d) < Math.abs(best.d))) best = { d, t };
            }
          if (best) {
            hh = Math.max(4, hh + (h.includes("s") ? best.d : -best.d));
            let x0 = h.includes("w") ? g.x + g.width - w : g.x;
            let x1 = x0 + w;
            const pts = [[sx0(x0), sy0(best.t)], [sx0(x1), sy0(best.t)]];
            for (const r of allRefs) {
              if (Math.abs(r.y - best.t) <= 0.75 / z || Math.abs(r.y + r.height / 2 - best.t) <= 0.75 / z || Math.abs(r.y + r.height - best.t) <= 0.75 / z) {
                x0 = Math.min(x0, r.x);
                x1 = Math.max(x1, r.x + r.width);
                if (r !== refs.parentBox) pts.push([sx0(r.x), sy0(best.t)], [sx0(r.x + r.width), sy0(best.t)]);
              }
            }
            guides.push({ axis: "y", at: sy0(best.t), from: sx0(x0), to: sx0(x1), pts });
          }
        }
      }
      const gw = Math.max(1, g.width);
      const gh = Math.max(1, g.height);
      if (keep || ev.shiftKey) {
        const k = Math.abs(w / gw - 1) > Math.abs(hh / gh - 1) ? w / gw : hh / gh;
        w = gw * k;
        hh = gh * k;
      }
      const sx = w / gw;
      const sy = hh / gh;
      const gx = center ? g.x + (g.width - w) / 2 : h.includes("w") ? g.x + g.width - w : g.x;
      const gy = center ? g.y + (g.height - hh) / 2 : h.includes("n") ? g.y + g.height - hh : g.y;
      B.guides = guides;
      ops = list.map((id) => {
        const b = boxes[id];
        const n = node(id);
        if (n.type === "vector") {
          const sp = spaces[id];
          if (!sp) return null;
          // Its box in the group's new box, on screen.
          const nb = { x: gx + (b.x - g.x) * sx, y: gy + (b.y - g.y) * sy, width: b.width * sx, height: b.height * sy };
          const c = canvasEl.current.getBoundingClientRect();
          const { x: vx, y: vy } = B.view;
          return vectorStep(base.nodes[id], sp, { x: c.left + vx + nb.x * z, y: c.top + vy + nb.y * z, width: nb.width * z, height: nb.height * z });
        }
        const style = {};
        const wm = worldMats[id];
        const sz = localSz[id];
        const parent = n.parent ? base.nodes[n.parent] : null;
        const inFlex = Boolean(parent && isFlex(parent) && inFlow(base, id));
        const pRow = inFlex && !(parent.style.flexDirection ?? "row").startsWith("column");
        if (!sz || isIdentityLinear(wm)) {
          if (sx !== 1) {
            style.width = `${Math.max(1, Math.round(b.width * sx))}px`;
            if (inFlex && pRow) Object.assign(style, { flexGrow: null, flexBasis: null, flex: null });
            if (inFlex && !pRow && n.style.alignSelf === "stretch") style.alignSelf = null;
          }
          if (sy !== 1 && n.type !== "text") {
            style.height = `${Math.max(1, Math.round(b.height * sy))}px`;
            if (inFlex && !pRow) Object.assign(style, { flexGrow: null, flexBasis: null, flex: null });
          }
          if (starts[id]) {
            style.left = `${Math.round(starts[id].left + gx + (b.x - g.x) * sx - b.x)}px`;
            style.top = `${Math.round(starts[id].top + gy + (b.y - g.y) * sy - b.y)}px`;
            if (n.style.right != null) style.right = null;
            if (n.style.bottom != null) style.bottom = null;
          }
        } else {
          // Project group scale (sx, sy) onto the layer's rotated local X/Y axes so a 90°-rotated layer
          // stretches along its true visual axis without swapping CSS width and height.
          const lx = Math.hypot(wm.a, wm.b) || 1;
          const ly = Math.hypot(wm.c, wm.d) || 1;
          const kX = Math.hypot((wm.a / lx) * sx, (wm.b / lx) * sy);
          const kY = Math.hypot((wm.c / ly) * sx, (wm.d / ly) * sy);
          const newW = Math.max(1, Math.round(sz.width * kX));
          const newH = n.type === "text" ? sz.height : Math.max(1, Math.round(sz.height * kY));
          if (Math.abs(kX - 1) > 1e-4) {
            style.width = `${newW}px`;
            if (inFlex && pRow) Object.assign(style, { flexGrow: null, flexBasis: null, flex: null });
            if (inFlex && !pRow && n.style.alignSelf === "stretch") style.alignSelf = null;
          }
          if (Math.abs(kY - 1) > 1e-4 && n.type !== "text") {
            style.height = `${newH}px`;
            if (inFlex && !pRow) Object.assign(style, { flexGrow: null, flexBasis: null, flex: null });
          }
          if (starts[id]) {
            const oldCx = b.x + b.width / 2;
            const oldCy = b.y + b.height / 2;
            const newCx = gx + (oldCx - g.x) * sx;
            const newCy = gy + (oldCy - g.y) * sy;
            const pInv = parentInvs[id];
            const dCxP = pInv.a * (newCx - oldCx) + pInv.c * (newCy - oldCy);
            const dCyP = pInv.b * (newCx - oldCx) + pInv.d * (newCy - oldCy);
            const o0 = originEvals[id](sz.width, sz.height);
            const o1 = originEvals[id](newW, newH);
            const om = ownMats[id];
            const dxLoc = sz.width / 2 - o0.ox - (newW / 2 - o1.ox);
            const dyLoc = sz.height / 2 - o0.oy - (newH / 2 - o1.oy);
            style.left = `${Math.round(starts[id].left + dCxP + (o0.ox - o1.ox) + (om.a * dxLoc + om.c * dyLoc))}px`;
            style.top = `${Math.round(starts[id].top + dCyP + (o0.oy - o1.oy) + (om.b * dxLoc + om.d * dyLoc))}px`;
            if (n.style.right != null) style.right = null;
            if (n.style.bottom != null) style.bottom = null;
          }
        }
        return { op: "set", id, style };
      }).filter(Boolean);
      preview(base, ops);
    },
    up: (ev, moved) => {
      B.guides = [];
      if (!moved || !ops.length) {
        B.board = base;
        return notify();
      }
      B.board = base;
      commit(ops, { label: "Resize" });
    },
    cancel: () => {
      B.guides = [];
      B.board = base;
      notify();
    },
  });
}

// ---------------------------------------------------------------------------------------------
// Scale (K): the selection made bigger or smaller with everything in it, type, padding, corners,
// borders and shadows too, as Figma's Scale tool does. Resizing only changes the box.

/** What a layer inherits that a scale has to carry, as drawn: its font size and letter spacing. */
function inheritedOf(id) {
  const el = elOf(id);
  if (!el) return {};
  const cs = getComputedStyle(el);
  const ls = parseFloat(cs.letterSpacing);
  return { fontSize: parseFloat(cs.fontSize) || undefined, letterSpacing: Number.isFinite(ls) && ls ? ls : undefined };
}

/**
 * Scaling the layers as they are now: `to(k, anchor)` shows them `k` times their size, the point of
 * their box at `anchor` ([0, 0] the top left, [0.5, 0.5] the centre) staying where it is; `done()`
 * keeps the last one as a step of undo. Layers in a layout keep their place in it.
 */
export function scalePlan(ids) {
  const base = B.board;
  const top = ids.filter((id) => base.nodes[id] && !ancestors(base, id).some((a) => ids.includes(a)));
  const boxes = Object.fromEntries(top.map((id) => [id, worldBox(id)]).filter(([, b]) => b && b.width > 0 && b.height > 0));
  const list = Object.keys(boxes);
  const g = list.length ? unionOf(Object.values(boxes)) : null;
  const starts = Object.fromEntries(list.filter((id) => !inFlow(base, id)).map((id) => [id, placeOf(id)]));
  const localSz = Object.fromEntries(list.map((id) => [id, localSize(id)]));
  const parentInvs = Object.fromEntries(list.map((id) => [id, invertLinear(parentMatrixOf(id))]));
  const ownMats = Object.fromEntries(list.map((id) => [id, ownMatrixOf(id)]));
  const originEvals = Object.fromEntries(list.map((id) => [id, transformOriginEval(base.nodes[id])]));
  const measured = Object.fromEntries(list.map((id) => [id, inheritedOf(id)]));
  let ops = [];
  return {
    box: g,
    to(k, [ax, ay] = [0, 0]) {
      if (!g) return;
      k = Math.max(0.01, k);
      const px = g.x + g.width * ax;
      const py = g.y + g.height * ay;
      ops = [];
      for (const id of list) {
        ops.push(...scaleOps(base, id, k, measured[id]));
        const s = starts[id];
        if (!s) continue;
        const b = boxes[id];
        const sz = localSz[id];
        const om = ownMats[id];
        const pInv = parentInvs[id];
        const st = base.nodes[id]?.style ?? {};
        const clearPins = { ...(st.right != null ? { right: null } : {}), ...(st.bottom != null ? { bottom: null } : {}) };
        if (!sz || (isIdentityLinear(om) && isIdentityLinear(pInv))) {
          ops.push({ op: "set", id, style: { left: `${round(s.left + px + (b.x - px) * k - b.x, 2)}px`, top: `${round(s.top + py + (b.y - py) * k - b.y, 2)}px`, ...clearPins } });
        } else {
          const oldCx = b.x + b.width / 2;
          const oldCy = b.y + b.height / 2;
          const dCxW = (oldCx - px) * (k - 1);
          const dCyW = (oldCy - py) * (k - 1);
          const dCxP = pInv.a * dCxW + pInv.c * dCyW;
          const dCyP = pInv.b * dCxW + pInv.d * dCyW;
          const o0 = originEvals[id](sz.width, sz.height);
          const o1 = originEvals[id](sz.width * k, sz.height * k);
          const dxLoc = sz.width / 2 - o0.ox - ((sz.width * k) / 2 - o1.ox);
          const dyLoc = sz.height / 2 - o0.oy - ((sz.height * k) / 2 - o1.oy);
          ops.push({
            op: "set",
            id,
            style: {
              left: `${round(s.left + dCxP + (o0.ox - o1.ox) + (om.a * dxLoc + om.c * dyLoc), 2)}px`,
              top: `${round(s.top + dCyP + (o0.oy - o1.oy) + (om.b * dxLoc + om.d * dyLoc), 2)}px`,
              ...clearPins,
            },
          });
        }
      }
      B.scaling = k;
      preview(base, ops);
    },
    done() {
      B.scaling = null;
      if (!ops.length) {
        B.board = base;
        return notify();
      }
      B.board = base;
      commit(ops, { label: "Scale" });
    },
    cancel() {
      B.scaling = null;
      B.board = base;
      notify();
    },
  };
}

/** Drag a handle with the Scale tool: in proportion, the opposite side staying put (⌥: the centre). */
function scaleDrag(e, ids, h) {
  e.stopPropagation();
  // A vector's parts live in their SVG's own coordinates: they resize, in proportion.
  if (ids.some(isVector)) return ids.length === 1 ? resize(e, ids[0], h, true) : resizeMany(e, ids, h, true);
  const plan = scalePlan(ids);
  const g = plan.box;
  if (!g) return;
  const single = ids.length === 1 ? ids[0] : null;
  const obb = single ? screenOBB(single) : null;
  const rotSingle = Boolean(obb && !obb.isAxisAligned);
  const mInv = rotSingle ? invertLinear(obb.matrix) : null;
  const own = single ? pxValue(node(single)?.style.width) : undefined;
  const z = B.view.z;
  const cr = getCanvasRect();
  drag(e, {
    threshold: 0,
    kind: "scale",
    move: (ev) => {
      const both = ev.altKey ? 2 : 1;
      const dwx = (ev.clientX - e.clientX) / z;
      const dwy = (ev.clientY - e.clientY) / z;
      const du = rotSingle ? mInv.a * dwx + mInv.c * dwy : dwx;
      const dv = rotSingle ? mInv.b * dwx + mInv.d * dwy : dwy;
      const refW = rotSingle ? obb.lw : g.width;
      const refH = rotSingle ? obb.lh : g.height;
      const kx = (refW + both * (h.includes("e") ? 1 : h.includes("w") ? -1 : 0) * du) / Math.max(1, refW);
      const ky = (refH + both * (h.includes("s") ? 1 : h.includes("n") ? -1 : 0) * dv) / Math.max(1, refH);
      const byX = h.length === 2 ? Math.abs(kx - 1) > Math.abs(ky - 1) : h === "e" || h === "w";
      // Whole pixels: the width its CSS gives it, or else the side being dragged.
      const k = own ? Math.round(own * (byX ? kx : ky)) / own : byX ? Math.round(refW * kx) / refW : Math.round(refH * ky) / refH;
      let anchor;
      if (ev.altKey) anchor = [0.5, 0.5];
      else if (rotSingle) {
        const au = h.includes("w") ? obb.lw : h.includes("e") ? 0 : obb.lw / 2;
        const av = h.includes("n") ? obb.lh : h.includes("s") ? 0 : obb.lh / 2;
        const spt = obb.screenPt(au, av);
        const wpt = toWorld(cr.left + spt.x, cr.top + spt.y);
        anchor = [(wpt.x - g.x) / Math.max(1e-6, g.width), (wpt.y - g.y) / Math.max(1e-6, g.height)];
      } else {
        anchor = [h.includes("w") ? 1 : h.includes("e") ? 0 : 0.5, h.includes("n") ? 1 : h.includes("s") ? 0 : 0.5];
      }
      plan.to(k, anchor);
    },
    up: (ev, moved) => (moved ? plan.done() : plan.cancel()),
    cancel: () => plan.cancel(),
  });
}

// ---------------------------------------------------------------------------------------------
// Drawing new layers

/** The frame a point is over (its deepest frame, not `except` or inside it), or null for the page. */
function frameAt(clientX, clientY, except) {
  const out = except == null ? [] : Array.isArray(except) ? except : [except];
  const hits = document.elementsFromPoint(clientX, clientY);
  for (const el of hits) {
    const h = el.closest?.("[data-bid]");
    if (!h || !h.closest(".bd-world")) continue;
    let id = h.dataset.bid;
    // What's being dragged (and what's in it) isn't a place to drop: look under it.
    if (out.includes(id) || ancestors(B.board, id).some((a) => out.includes(a))) continue;
    // Nothing goes into a component's copy (only its component changes it): what's drawn or
    // dropped on one lands beside it, in the frame holding the copy.
    const copy = instanceRootOf(B.board, id);
    if (copy) id = node(copy)?.parent;
    // A frame used as a mask isn't drawn, so nothing goes into it: what holds it takes the drop.
    while (id && (node(id)?.type !== "frame" || node(id)?.mask || out.includes(id) || ancestors(B.board, id).some((a) => out.includes(a)))) id = node(id)?.parent;
    if (id && !node(id)?.locked) return id;
  }
  return null;
}

let counter = { frame: 0, rect: 0, text: 0 };

/**
 * Resolve the target parent and every sibling layer completely enclosed inside a drawn Frame rect
 * (in world coords), matching Figma's auto-wrap rule:
 * - If the draw started inside a layer that is now completely enclosed by `wr`, climb to its parent.
 * - Within a free-laid-out parent (or the page), every visible, unlocked sibling wholly contained
 *   inside `wr` (with 1.5px tolerance) will be automatically adopted as a child of the new frame.
 */
function frameWrapTarget(startInto, wr) {
  let parent = startInto;
  const enclosed = (b) => b && b.x >= wr.x - 1.5 && b.y >= wr.y - 1.5 && b.x + b.width <= wr.x + wr.width + 1.5 && b.y + b.height <= wr.y + wr.height + 1.5;
  while (parent) {
    const pb = worldBox(parent);
    if (!pb || !enclosed(pb)) break;
    parent = node(parent)?.parent ?? null;
  }
  const pn = parent ? node(parent) : null;
  const freeParent = !pn || (!(isFlex(pn) || isGrid(pn)) || (pn.children ?? []).every((c) => { const cn = node(c); return !cn || cn.style.position === "absolute" || cn.style.position === "fixed"; }));
  if (!freeParent) return { parent, wrap: [] };
  const sibs = parent ? (pn.children ?? []) : currentPage().children;
  const wrap = [];
  for (const cid of sibs) {
    const cn = node(cid);
    if (!cn || cn.hidden || cn.locked) continue;
    const cb = worldBox(cid);
    if (cb && cb.width > 0 && cb.height > 0 && enclosed(cb)) wrap.push(cid);
  }
  return { parent, wrap };
}

function create(e) {
  const tool = B.tool;
  const w0 = toWorld(e.clientX, e.clientY);
  let prevW = { ...w0 };
  let lastClientX = e.clientX;
  let lastClientY = e.clientY;
  const startInto = frameAt(e.clientX, e.clientY);
  let rect = null;
  let worldRect = null;
  let wrapPlan = { parent: startInto, wrap: [] };
  const isLinear = tool === "line" || tool === "arrow";
  let lineEnd = { ...w0 };
  const computeDraw = (ev) => {
    const curW = toWorld(ev.clientX, ev.clientY);
    if (spaceDown) {
      w0.x += curW.x - prevW.x;
      w0.y += curW.y - prevW.y;
    }
    prevW = curW;
    lastClientX = ev.clientX;
    lastClientY = ev.clientY;
    let dx = curW.x - w0.x;
    let dy = curW.y - w0.y;
    if (isLinear) {
      if (ev.shiftKey) {
        const d = Math.hypot(dx, dy);
        const a = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
        dx = Math.cos(a) * d;
        dy = Math.sin(a) * d;
      }
      lineEnd = { x: w0.x + dx, y: w0.y + dy };
      const { x: vx, y: vy, z } = B.view;
      const wx1 = Math.min(w0.x, lineEnd.x);
      const wy1 = Math.min(w0.y, lineEnd.y);
      worldRect = { x: wx1, y: wy1, width: Math.abs(dx), height: Math.abs(dy) };
      rect = { x: wx1 * z + vx, y: wy1 * z + vy, width: worldRect.width * z, height: worldRect.height * z };
      bset({
        drop: {
          kind: "draw",
          into: startInto,
          segment: { x1: w0.x * z + vx, y1: w0.y * z + vy, x2: lineEnd.x * z + vx, y2: lineEnd.y * z + vy },
          label: `${Math.round(Math.hypot(dx, dy))}`,
        },
      });
      return;
    }
    // Shift locks Frame/Rectangle/Shapes to 1:1 square (as in Figma).
    if (ev.shiftKey && tool !== "text") {
      const m = Math.max(Math.abs(dx), Math.abs(dy));
      dx = (dx < 0 ? -1 : 1) * m;
      dy = (dy < 0 ? -1 : 1) * m;
    }
    let wx1, wy1, wx2, wy2;
    // Option draws symmetrically from centre (as in Figma).
    if (ev.altKey && tool !== "text") {
      wx1 = w0.x - Math.abs(dx);
      wy1 = w0.y - Math.abs(dy);
      wx2 = w0.x + Math.abs(dx);
      wy2 = w0.y + Math.abs(dy);
    } else {
      wx1 = Math.min(w0.x, w0.x + dx);
      wy1 = Math.min(w0.y, w0.y + dy);
      wx2 = Math.max(w0.x, w0.x + dx);
      wy2 = Math.max(w0.y, w0.y + dy);
    }
    worldRect = { x: wx1, y: wy1, width: wx2 - wx1, height: wy2 - wy1 };
    const { x: vx, y: vy, z } = B.view;
    rect = { x: wx1 * z + vx, y: wy1 * z + vy, width: worldRect.width * z, height: worldRect.height * z };
    wrapPlan = tool === "frame" && rect.width > 3 && rect.height > 3 ? frameWrapTarget(startInto, worldRect) : { parent: startInto, wrap: [] };
    const wPx = Math.round(worldRect.width);
    const hPx = Math.round(worldRect.height);
    const label = wrapPlan.wrap.length ? `${wPx} × ${hPx} · ${wrapPlan.wrap.length} ${wrapPlan.wrap.length === 1 ? "layer" : "layers"}` : `${wPx} × ${hPx}`;
    bset({ drop: { kind: "draw", shape: tool === "ellipse" ? "ellipse" : undefined, rect, into: wrapPlan.parent, willWrap: wrapPlan.wrap.length ? wrapPlan.wrap : null, label } });
  };
  const onModKey = (ev) => {
    if (!rect || !B.dragging) return;
    if (ev.key === "Shift" || ev.key === "Alt") computeDraw({ clientX: lastClientX, clientY: lastClientY, shiftKey: ev.shiftKey, altKey: ev.altKey });
  };
  addEventListener("keydown", onModKey);
  addEventListener("keyup", onModKey);
  const cleanupMods = () => {
    removeEventListener("keydown", onModKey);
    removeEventListener("keyup", onModKey);
  };
  drag(e, {
    threshold: 2,
    kind: "draw",
    move: computeDraw,
    cancel: () => (cleanupMods(), bset({ drop: null })),
    up: (ev, moved) => {
      cleanupMods();
      bset({ drop: null });
      const dragged = moved && rect && worldRect && rect.width > 3 && rect.height > 3;
      const w = dragged ? Math.round(worldRect.width) : null;
      const h = dragged ? Math.round(worldRect.height) : null;
      const origin = dragged ? { x: Math.round(worldRect.x), y: Math.round(worldRect.y) } : { x: Math.round(w0.x), y: Math.round(w0.y) };
      const id = newId();
      // Drawing a Frame around existing layers: auto-adopt them into the new frame preserving visual position & z-order!
      if (tool === "frame" && dragged && wrapPlan.wrap.length) {
        const into = wrapPlan.parent;
        const artboard = !into;
        const wrapIds = wrapPlan.wrap;
        const childBoxes = Object.fromEntries(wrapIds.map((cid) => [cid, worldBox(cid)]));
        const sibs = into ? (node(into)?.children ?? []) : currentPage().children;
        const firstIdx = Math.min(...wrapIds.map((cid) => sibs.indexOf(cid)).filter((i) => i >= 0));
        const posStyle = into ? { position: "absolute", ...(() => { const at = placeIn(into, origin.x, origin.y); return { left: `${at.left}px`, top: `${at.top}px` }; })() } : { left: `${origin.x}px`, top: `${origin.y}px` };
        const frame = {
          id,
          type: "frame",
          name: artboard ? `Artboard ${++counter.frame}` : `Frame ${++counter.frame}`,
          parent: into,
          style: {
            position: into ? "absolute" : "relative",
            ...posStyle,
            width: `${w}px`,
            height: `${h}px`,
            ...(artboard ? { backgroundColor: "#ffffff", overflow: "clip" } : {}),
          },
          children: [],
        };
        const ops = [];
        if (into && !node(into).style.position) ops.push({ op: "set", id: into, style: { position: "relative" } });
        ops.push({ op: "add", nodes: { [id]: frame }, ids: [id], parent: into, page: into ? undefined : currentPage().id, index: firstIdx >= 0 ? firstIdx : undefined });
        wrapIds.forEach((cid, k) => {
          const cb = childBoxes[cid];
          ops.push({ op: "move", id: cid, parent: id, index: k });
          if (cb) {
            ops.push({
              op: "set",
              id: cid,
              style: { position: "absolute", left: `${Math.round(cb.x - origin.x)}px`, top: `${Math.round(cb.y - origin.y)}px`, right: null, bottom: null },
            });
          }
        });
        if (commit(ops, { label: "Draw frame" }) !== false) {
          select(id);
          bset({ open: new Set([...B.open, id]) });
        }
        return;
      }
      const into = startInto;
      if (tool === "ellipse" || tool === "star" || tool === "line" || tool === "arrow") {
        const linearDrag = isLinear && moved && Math.hypot(lineEnd.x - w0.x, lineEnd.y - w0.y) * B.view.z > 3;
        createVectorShape(tool, {
          x: origin.x,
          y: origin.y,
          width: w ?? 120,
          height: h ?? 120,
          p0: linearDrag ? w0 : { x: origin.x, y: origin.y },
          p1: linearDrag ? lineEnd : { x: origin.x + 140, y: origin.y },
          into,
        });
        return;
      }
      let layer;
      if (tool === "text") {
        layer = { id, type: "text", name: "Text", parent: null, style: { fontSize: "16px", ...(into ? {} : { color: "#111111", fontFamily: "Inter, system-ui, sans-serif" }), ...(w ? { width: `${w}px` } : {}) }, text: "Text" };
      } else if (tool === "rect") {
        layer = { id, type: "frame", name: `Rectangle ${++counter.rect}`, parent: null, style: { width: `${w ?? 120}px`, height: `${h ?? 120}px`, backgroundColor: "#d9d9de", flexShrink: "0" }, children: [] };
      } else {
        const artboard = !into;
        layer = { id, type: "frame", name: artboard ? `Artboard ${++counter.frame}` : `Frame ${++counter.frame}`, parent: null, style: { position: "relative", width: `${w ?? (artboard ? 390 : 160)}px`, height: `${h ?? (artboard ? 844 : 120)}px`, ...(artboard ? { backgroundColor: "#ffffff", overflow: "clip" } : { flexShrink: "0" }) }, children: [] };
      }
      placeNew([layer], into, origin, ev);
      if (tool === "text") startTextEdit(id);
    },
  });
}

/**
 * Put new layers (made with no parent) into a frame or on the page, at a point in board units: in a
 * flex frame they join its layout where the point is; elsewhere they sit at the point.
 */
export function placeNew(layers, into, at = { x: 0, y: 0 }, ev) {
  const nodes = {};
  const tops = [];
  for (const l of layers) {
    nodes[l.id] = l;
    if (!l.parent) tops.push(l.id);
  }
  const ops = [];
  if (!into) {
    for (const id of tops) Object.assign(nodes[id].style, { left: `${Math.round(at.x)}px`, top: `${Math.round(at.y)}px` });
    ops.push({ op: "add", nodes, ids: tops, parent: null, page: currentPage().id });
  } else {
    const f = node(into);
    const handLaid = (f.children ?? []).length > 0 && (f.children ?? []).every((c) => { const cn = node(c); return !cn || cn.style.position === "absolute" || cn.style.position === "fixed"; });
    for (const id of tops) nodes[id] = { ...nodes[id], parent: into };
    if (isGrid(f) && !handLaid) {
      // In a grid: the cell under the point, for the first of them; the rest follow it.
      const spot = gridAddPlace(into, ev);
      for (const id of tops) intoGridStyle(nodes[id].style);
      if (spot) patchStyle(nodes[tops[0]].style, spot.style);
      ops.push({ op: "add", nodes, ids: tops, parent: into, index: spot?.reorder ? spot.index : undefined });
    } else if (isFlex(f) && !handLaid) {
      // Where among its layers the point falls.
      const row = !(f.style.flexDirection ?? "row").startsWith("column");
      const c = canvasEl.current.getBoundingClientRect();
      const px = ev ? (row ? ev.clientX - c.left : ev.clientY - c.top) : Infinity;
      let index = (f.children ?? []).length;
      (f.children ?? []).some((k, i) => {
        const r = screenBox(k);
        if (r && px < (row ? r.x + r.width / 2 : r.y + r.height / 2)) {
          index = i;
          return true;
        }
        return false;
      });
      ops.push({ op: "add", nodes, ids: tops, parent: into, index });
    } else {
      const fb = worldBox(into);
      const fel = elOf(into);
      if (!fb || !fel) {
        // Hidden/unmounted target frame: place cleanly onto the current page instead of crashing.
        for (const id of tops) {
          nodes[id] = { ...nodes[id], parent: null };
          Object.assign(nodes[id].style, { left: `${Math.round(at.x)}px`, top: `${Math.round(at.y)}px` });
        }
        ops.push({ op: "add", nodes, ids: tops, parent: null, page: currentPage().id });
      } else {
        const cs = getComputedStyle(fel);
        for (const id of tops) Object.assign(nodes[id].style, { position: "absolute", left: `${Math.round(at.x - fb.x - (parseFloat(cs.borderLeftWidth) || 0))}px`, top: `${Math.round(at.y - fb.y - (parseFloat(cs.borderTopWidth) || 0))}px` });
        if (!f.style.position) ops.push({ op: "set", id: into, style: { position: "relative" } });
        ops.push({ op: "add", nodes, ids: tops, parent: into });
      }
    }
  }
  if (commit(ops, { label: "Add" }) === false) return;
  select(tops);
  return tops;
}

// ---------------------------------------------------------------------------------------------
// Double-click and right-click

function dblclick(e) {
  if (B.vecEdit) return vecDblClick(e);
  if (!picking()) return;
  const hit = e.target.closest?.("[data-bid]");
  const label = e.target.closest?.("[data-label]");
  if (label) return bset({ renaming: label.dataset.label });
  if (!hit) {
    const under = e.target.closest?.("[data-space]") && layerUnder(e.clientX, e.clientY);
    return under ? goDeeper(e, under) : undefined;
  }
  if (hit.dataset.lod === "1") {
    const cx = e.clientX, cy = e.clientY;
    const ev = { metaKey: e.metaKey, ctrlKey: e.ctrlKey };
    ensureLiveRoots([hit.dataset.bid]);
    requestAnimationFrame(() => {
      const deep = document.elementFromPoint(cx, cy)?.closest?.("[data-bid]");
      goDeeper(ev, deep ? deep.dataset.bid : hit.dataset.bid);
    });
    return;
  }
  goDeeper(e, hit.dataset.bid);
}

/**
 * What a double-click does beyond its two clicks, which have each gone a layer in already: on words it
 * starts typing in them, however deep they sit; on a vector the clicks had reached, it goes into its
 * parts or its points. ⌘ goes to the deepest layer.
 */
function goDeeper(e, hitId) {
  const deepest = deepestFor(hitId);
  if (!deepest) return;
  const into = (id) => {
    if (B.versionPreview) return select(id);
    const n = node(id);
    if (n?.type === "text") {
      select(id);
      return startTextEdit(id);
    }
    // Figma behavior: double-clicking a selected vector/part, a single-piece SVG, or a solo-path SVG enters Vector Edit Mode!
    if (n?.type === "vector" && isVectorEditable(id) && (B.sel.includes(id) || (node(n.parent)?.type === "svg" && (node(n.parent)?.children?.length ?? 0) === 1))) {
      return enterVectorEdit(id);
    }
    if (n?.type === "svg" && isVectorEditable(id) && (n.svg || (n.children?.length ?? 0) === 1 || B.sel.includes(id))) {
      return enterVectorEdit(id);
    }
    select(id);
  };
  if (e.metaKey || e.ctrlKey || node(deepest).type === "text") return into(deepest);
  // The second click went a layer in: that was its step.
  if (presses[1].join() !== B.sel.join()) return;
  const chain = [deepest, ...ancestors(B.board, deepest)].filter((x) => x === deepest || !node(x)?.locked);
  const at = B.sel.length === 1 ? chain.indexOf(B.sel[0]) : -1;
  into(at > 0 ? stopAt(chain, at - 1, chain[at]) : at === 0 ? chain[0] : pickFor({}, hitId) ?? deepest);
}

function contextMenu(e) {
  e.preventDefault();
  if (B.vecEdit) return openVectorMenu(e.clientX, e.clientY);
  const hit = e.target.closest?.("[data-bid]");
  const label = e.target.closest?.("[data-label]");
  const id = label ? label.dataset.label : hit ? pickFor(e, hit.dataset.bid) : null;
  if (id && !B.sel.includes(id)) select(id);
  openLayerMenu(e.clientX, e.clientY, { at: toWorld(e.clientX, e.clientY), stack: layersAt(e.clientX, e.clientY) });
}

async function dropFiles(e) {
  e.preventDefault();
  const asset = e.dataTransfer?.getData("text/x-board-asset");
  if (asset) {
    const { addAsset } = await import("./board-assets.js");
    return addAsset(JSON.parse(asset), { at: toWorld(e.clientX, e.clientY), into: frameAt(e.clientX, e.clientY), ev: e });
  }
  // A .fig file: its frames beside the artboards on this board.
  const fig = [...(e.dataTransfer?.files ?? [])].find((f) => /\.fig$/i.test(f.name));
  if (fig) return import("./imports.js").then((m) => m.importFigFile(fig, { board: B.id })).catch((err) => import("./store.js").then((st) => st.fail(err, "Couldn't bring the Figma file in")));
  const { addImages, isMedia } = await import("./board.js");
  const files = [...(e.dataTransfer?.files ?? [])].filter(isMedia);
  if (!files.length) return;
  addImages(files, { at: toWorld(e.clientX, e.clientY), into: frameAt(e.clientX, e.clientY), ev: e });
}

registerCanvasBridge({
  canvasEl,
  elOf,
  getCanvasRect,
  toWorld,
  worldBox,
  frameAt,
  placeNew,
  placeOf,
  drag,
  isSpaceDown: () => spaceDown,
});

