// Copied from src/studio/ui/board-proto-player.js by server/scripts/shared.mjs: change it there.
/**
 * Pure DOM interactive prototype player for Glassine (Levels 1 & 2 — no arbitrary JS execution).
 *
 * Shared between Studio in-app Play Mode (board-play.js) and the web viewer (server/src/web/viewer.js).
 * Operates on a disposable deep clone of the board so navigating, swapping variants, and toggling
 * layers never mutates the real design.
 */

const STYLE_ID = "glassine-proto-player-css";

const PLAYER_CSS = `
.gp-stage {
  position: relative;
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: auto;
  box-sizing: border-box;
  -webkit-overflow-scrolling: touch;
  user-select: none;
}
.gp-stage.is-top {
  align-items: flex-start;
}
.gp-stage.is-left {
  justify-content: flex-start;
}
.gp-shell {
  position: relative;
  flex: 0 0 auto;
  overflow: hidden;
  background: var(--panel, #ffffff);
  box-shadow:
    0 24px 64px -14px rgb(0 0 0 / calc(0.48 * var(--shade, 1))),
    0 4px 16px -4px rgb(0 0 0 / calc(0.22 * var(--shade, 1))),
    0 0 0 1px var(--line-2, rgba(255, 255, 255, 0.1));
  transition: width 180ms cubic-bezier(0.22, 1, 0.36, 1), height 180ms cubic-bezier(0.22, 1, 0.36, 1), border-radius 180ms ease;
}
.gp-shell.is-flush {
  border-radius: 0 !important;
  box-shadow: none;
}
.gp-scaler {
  position: relative;
  transform-origin: 0 0;
  overflow: hidden;
  contain: layout;
}
.gp-screens {
  position: absolute;
  inset: 0;
  overflow: hidden;
}
.gp-screen {
  position: absolute;
  inset: 0;
  overflow-y: auto;
  overflow-x: hidden;
  overscroll-behavior: contain;
  background: transparent;
  will-change: transform, opacity;
  scrollbar-width: thin;
  scrollbar-color: rgba(128, 128, 136, 0.32) transparent;
}
.gp-screen::-webkit-scrollbar,
.gp-overlay-body::-webkit-scrollbar { width: 6px; height: 6px; }
.gp-screen::-webkit-scrollbar-track,
.gp-overlay-body::-webkit-scrollbar-track { background: transparent; }
.gp-screen::-webkit-scrollbar-thumb,
.gp-overlay-body::-webkit-scrollbar-thumb {
  border-radius: 999px;
  background: rgba(128, 128, 136, 0.32);
}
.gp-screen > * {
  position: relative !important;
  left: auto !important;
  top: auto !important;
  margin: 0 !important;
}
.gp-screen [data-gp-clickable="1"],
.gp-overlay-body [data-gp-clickable="1"] {
  cursor: pointer;
}
.gp-screen video,
.gp-overlay-body video {
  cursor: pointer;
}
.gp-overlays {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 20;
  overflow: hidden;
}
.gp-overlay-layer {
  position: absolute;
  inset: 0;
  display: flex;
  pointer-events: auto;
}
.gp-overlay-layer.pos-center { align-items: center; justify-content: center; }
.gp-overlay-layer.pos-top { align-items: flex-start; justify-content: center; }
.gp-overlay-layer.pos-bottom { align-items: flex-end; justify-content: center; }
.gp-overlay-layer.pos-left { align-items: stretch; justify-content: flex-start; }
.gp-overlay-layer.pos-right { align-items: stretch; justify-content: flex-end; }
.gp-overlay-backdrop {
  position: absolute;
  inset: 0;
  background: #000000;
  will-change: opacity;
}
.gp-overlay-body {
  position: relative;
  z-index: 1;
  max-width: 100%;
  max-height: 100%;
  overflow: auto;
  overscroll-behavior: contain;
  will-change: transform, opacity;
}
.gp-overlay-body > * {
  position: relative !important;
  left: auto !important;
  top: auto !important;
  margin: 0 !important;
}
.gp-hotspots {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 30;
  overflow: hidden;
}
.gp-hotspot {
  position: absolute;
  border-radius: 6px;
  background: var(--iris-soft, rgba(76, 141, 255, 0.18));
  box-shadow: inset 0 0 0 1.5px var(--iris, #4c8dff), 0 0 0 2px rgba(76, 141, 255, 0.22);
  pointer-events: none;
  animation: gp-hotspot-pulse 640ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
}
@keyframes gp-hotspot-pulse {
  0% { opacity: 0; transform: scale(0.96); }
  22% { opacity: 1; transform: scale(1); }
  70% { opacity: 0.92; transform: scale(1); }
  100% { opacity: 0; transform: scale(1.015); }
}
.gp-empty {
  color: var(--text-3, rgba(255, 255, 255, 0.68));
  font: 500 13px/1.5 var(--sans, -apple-system, BlinkMacSystemFont, "Inter", system-ui, sans-serif);
  text-align: center;
  padding: 32px;
}
`;

function ensurePlayerCss() {
  if (document.getElementById(STYLE_ID)) return;
  const st = document.createElement("style");
  st.id = STYLE_ID;
  st.textContent = PLAYER_CSS;
  document.head.appendChild(st);
}

// Zero-copy start: core.applyOps is strictly immutable (copy-on-write) and the player never mutates `doc` in place.
function cloneDoc(board) {
  return board;
}

function pxNum(v) {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v !== "string") return null;
  const m = /^\s*(-?[\d.]+)px\s*$/.exec(v);
  return m ? Number(m[1]) : null;
}

function prefersReducedMotion() {
  return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Collect all playable root artboards (skipping standalone component sets unless selected directly). */
export function listPlayableScreens(board) {
  if (!board?.pages || !board?.nodes) return [];
  const groups = [];
  for (const page of board.pages) {
    const items = [];
    for (const id of page.children ?? []) {
      const n = board.nodes[id];
      if (!n || n.hidden) continue;
      if (n.isComponentSet) continue;
      items.push({ id, name: n.name || "Untitled", pageId: page.id, pageName: page.name || "Page" });
    }
    if (items.length) groups.push({ pageId: page.id, pageName: page.name || "Page", items });
  }
  return groups;
}

/** Resolve the best initial artboard id given a selection/page. */
export function resolveStartScreen(board, preferredId, activePageId) {
  if (!board?.nodes) return null;
  if (preferredId && board.nodes[preferredId]) {
    let cur = preferredId;
    let guard = 0;
    while (board.nodes[cur]?.parent && guard++ < 64) {
      const p = board.nodes[cur].parent;
      // If user explicitly picked a variant inside a component set, keep playing the variant itself.
      if (board.nodes[p]?.isComponentSet) return cur;
      cur = p;
    }
    if (board.nodes[cur] && !board.nodes[cur].isComponentSet) return cur;
    if (board.nodes[cur]?.isComponentSet) {
      const firstVar = (board.nodes[cur].children ?? []).find((cid) => board.nodes[cid]);
      if (firstVar) return firstVar;
    }
  }
  const page = board.pages?.find((p) => p.id === activePageId) ?? board.pages?.[0];
  if (page) {
    const first = (page.children ?? []).find((id) => board.nodes[id] && !board.nodes[id].hidden && !board.nodes[id].isComponentSet);
    if (first) return first;
  }
  for (const p of board.pages ?? []) {
    const first = (p.children ?? []).find((id) => board.nodes[id] && !board.nodes[id].hidden && !board.nodes[id].isComponentSet);
    if (first) return first;
  }
  for (const p of board.pages ?? []) {
    const first = (p.children ?? []).find((id) => board.nodes[id]);
    if (first) return first;
  }
  return null;
}

/** Find matching variant id case-insensitively inside a component set. */
function resolveVariantTarget(doc, core, instId, ix) {
  const inst = doc.nodes?.[instId];
  if (!inst?.instanceOf) return null;
  if (ix.variantId && doc.nodes?.[ix.variantId]?.isComponent) return ix.variantId;
  if (!ix.variant || typeof ix.variant !== "object") return null;
  const setId = core.componentSetOf(doc, inst.instanceOf);
  if (!setId) return null;
  const curProps = { ...(core.variantPropsOf(doc, inst.instanceOf) || {}) };
  const setNode = doc.nodes?.[setId];
  const variantIds = (setNode?.children ?? []).filter((cid) => doc.nodes?.[cid]?.isComponent);

  // Build canonical case-insensitive lookup maps for property keys & values in this set.
  const keyLookup = new Map();
  const valLookup = new Map();
  for (const vid of variantIds) {
    const vp = core.variantPropsOf(doc, vid) || {};
    for (const [k, v] of Object.entries(vp)) {
      const lk = k.toLowerCase();
      if (!keyLookup.has(lk)) keyLookup.set(lk, k);
      if (!valLookup.has(lk)) valLookup.set(lk, new Map());
      valLookup.get(lk).set(String(v).toLowerCase(), String(v));
    }
  }

  let changedProp;
  for (const [rk, rv] of Object.entries(ix.variant)) {
    const lk = rk.toLowerCase();
    const canonKey = keyLookup.get(lk) ?? rk;
    const canonVal = valLookup.get(lk)?.get(String(rv).toLowerCase()) ?? String(rv);
    curProps[canonKey] = canonVal;
    changedProp = canonKey;
  }
  const hit = core.findVariant(doc, setId, curProps, changedProp);
  return hit?.id ?? null;
}

const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";

function animatePair(incoming, outgoing, transition, duration) {
  const anims = [];
  const reduced = prefersReducedMotion();
  const eff = reduced && transition !== "instant" ? "dissolve" : transition;
  const dur = eff === "instant" ? 0 : Math.max(0, Math.min(2000, reduced ? Math.min(120, duration) : duration));
  if (!dur || typeof incoming.animate !== "function") return { anims, done: Promise.resolve() };

  const opts = { duration: dur, easing: EASE, fill: "both" };
  switch (eff) {
    case "dissolve":
      anims.push(incoming.animate([{ opacity: 0 }, { opacity: 1 }], opts));
      if (outgoing) anims.push(outgoing.animate([{ opacity: 1 }, { opacity: 0.98 }], opts));
      break;
    case "scale":
      anims.push(incoming.animate([{ opacity: 0, transform: "scale(0.95)" }, { opacity: 1, transform: "scale(1)" }], opts));
      if (outgoing) anims.push(outgoing.animate([{ opacity: 1, transform: "scale(1)" }, { opacity: 0.65, transform: "scale(1.02)" }], opts));
      break;
    case "slide-left":
      anims.push(incoming.animate([{ transform: "translate3d(100%, 0, 0)" }, { transform: "translate3d(0, 0, 0)" }], opts));
      if (outgoing) anims.push(outgoing.animate([{ filter: "brightness(1)" }, { filter: "brightness(0.88)" }], opts));
      break;
    case "slide-right":
      anims.push(incoming.animate([{ transform: "translate3d(-100%, 0, 0)" }, { transform: "translate3d(0, 0, 0)" }], opts));
      if (outgoing) anims.push(outgoing.animate([{ filter: "brightness(1)" }, { filter: "brightness(0.88)" }], opts));
      break;
    case "slide-up":
      anims.push(incoming.animate([{ transform: "translate3d(0, 100%, 0)" }, { transform: "translate3d(0, 0, 0)" }], opts));
      if (outgoing) anims.push(outgoing.animate([{ filter: "brightness(1)" }, { filter: "brightness(0.9)" }], opts));
      break;
    case "slide-down":
      anims.push(incoming.animate([{ transform: "translate3d(0, -100%, 0)" }, { transform: "translate3d(0, 0, 0)" }], opts));
      if (outgoing) anims.push(outgoing.animate([{ filter: "brightness(1)" }, { filter: "brightness(0.9)" }], opts));
      break;
    case "push-left":
      anims.push(incoming.animate([{ transform: "translate3d(100%, 0, 0)" }, { transform: "translate3d(0, 0, 0)" }], opts));
      if (outgoing) anims.push(outgoing.animate([{ transform: "translate3d(0, 0, 0)" }, { transform: "translate3d(-32%, 0, 0)", filter: "brightness(0.88)" }], opts));
      break;
    case "push-right":
      anims.push(incoming.animate([{ transform: "translate3d(-100%, 0, 0)" }, { transform: "translate3d(0, 0, 0)" }], opts));
      if (outgoing) anims.push(outgoing.animate([{ transform: "translate3d(0, 0, 0)" }, { transform: "translate3d(32%, 0, 0)", filter: "brightness(0.88)" }], opts));
      break;
    default:
      return { anims, done: Promise.resolve() };
  }
  const done = Promise.all(anims.map((a) => a.finished.catch(() => undefined))).then(() => undefined);
  return { anims, done };
}

function animateOverlay(bodyEl, backdropEl, backdropOpacity, transition, duration, position, closing) {
  const reduced = prefersReducedMotion();
  const eff = reduced && transition !== "instant" ? "dissolve" : transition;
  const dur = eff === "instant" ? 0 : Math.max(0, Math.min(2000, reduced ? Math.min(120, duration) : duration));
  if (!dur || typeof bodyEl.animate !== "function") {
    backdropEl.style.opacity = closing ? "0" : String(backdropOpacity);
    return Promise.resolve();
  }
  const opts = { duration: dur, easing: EASE, fill: "both" };
  const fromTo = (a, b) => (closing ? [b, a] : [a, b]);
  const anims = [];
  if (backdropOpacity > 0) {
    anims.push(backdropEl.animate(fromTo({ opacity: 0 }, { opacity: backdropOpacity }), opts));
  } else {
    backdropEl.style.opacity = "0";
  }
  let kf;
  switch (eff) {
    case "slide-up":
      kf = fromTo({ transform: "translate3d(0, 100%, 0)" }, { transform: "translate3d(0, 0, 0)" });
      break;
    case "slide-down":
      kf = fromTo({ transform: "translate3d(0, -100%, 0)" }, { transform: "translate3d(0, 0, 0)" });
      break;
    case "slide-left":
    case "push-left":
      kf = fromTo({ transform: "translate3d(100%, 0, 0)" }, { transform: "translate3d(0, 0, 0)" });
      break;
    case "slide-right":
    case "push-right":
      kf = fromTo({ transform: "translate3d(-100%, 0, 0)" }, { transform: "translate3d(0, 0, 0)" });
      break;
    case "scale":
      kf = fromTo({ opacity: 0, transform: "scale(0.92)" }, { opacity: 1, transform: "scale(1)" });
      break;
    default:
      if (position === "bottom") kf = fromTo({ opacity: 0, transform: "translate3d(0, 24px, 0)" }, { opacity: 1, transform: "translate3d(0, 0, 0)" });
      else if (position === "top") kf = fromTo({ opacity: 0, transform: "translate3d(0, -24px, 0)" }, { opacity: 1, transform: "translate3d(0, 0, 0)" });
      else if (position === "left") kf = fromTo({ opacity: 0, transform: "translate3d(-24px, 0, 0)" }, { opacity: 1, transform: "translate3d(0, 0, 0)" });
      else if (position === "right") kf = fromTo({ opacity: 0, transform: "translate3d(24px, 0, 0)" }, { opacity: 1, transform: "translate3d(0, 0, 0)" });
      else kf = fromTo({ opacity: 0, transform: "scale(0.96)" }, { opacity: 1, transform: "scale(1)" });
      break;
  }
  anims.push(bodyEl.animate(kf, opts));
  return Promise.all(anims.map((a) => a.finished.catch(() => undefined))).then(() => undefined);
}

/**
 * Create and mount a live interactive prototype player inside `host`.
 */
export function createProtoPlayer({
  host,
  board,
  startId,
  src = (s) => s,
  scaleMode: initialScaleMode = "fit",
  showHotspots: initialHotspots = true,
  padding = 24,
  core,
  ensureRuntimes,
  sanitize,
  onState,
  onOpenUrl,
}) {
  ensurePlayerCss();

  let sourceBoard = board;
  let doc = cloneDoc(board);
  const initialScreenId = resolveStartScreen(doc, startId);
  let currentId = initialScreenId;
  let scaleMode = initialScaleMode;
  let showHotspots = initialHotspots;
  let currentScale = 1;
  let destroyed = false;

  /** @type {Array<{ id: string, transition: string, duration: number, scrollTop: number }>} */
  let backStack = [];
  /** @type {Array<{ id: string, transition: string, duration: number }>} */
  let forwardStack = [];
  /** @type {Array<{ id: string, position: string, transition: string, duration: number, backdrop: number, closeOutside: boolean, layerEl: HTMLElement, bodyEl: HTMLElement, backdropEl: HTMLElement, timers: number[] }>} */
  let overlays = [];
  /** @type {number[]} */
  let screenTimers = [];
  /** @type {Animation[]} */
  let activeAnims = [];
  /** @type {HTMLElement | null} */
  let activeScreenEl = null;
  /** @type {HTMLElement | null} */
  let outgoingScreenEl = null;

  // Track active hover & press reverts by node id so replacing DOM during variant swap still reverts cleanly!
  /** @type {Map<string, Array<() => void>>} */
  const activeHovers = new Map();
  /** @type {Map<string, Array<() => void>>} */
  const activePresses = new Map();
  let lastHoverTarget = null;

  // Build isolated stage DOM.
  host.replaceChildren();
  const boardStyleEl = document.createElement("style");
  boardStyleEl.dataset.gpBoardStyle = "1";
  const normPad = (p) =>
    typeof p === "object" && p !== null
      ? { top: p.top ?? 24, right: p.right ?? 24, bottom: p.bottom ?? 24, left: p.left ?? 24 }
      : { top: p, right: p, bottom: p, left: p };
  const padBox = normPad(padding);

  const stageEl = document.createElement("div");
  stageEl.className = "gp-stage";
  stageEl.style.padding = `${padBox.top}px ${padBox.right}px ${padBox.bottom}px ${padBox.left}px`;

  const shellEl = document.createElement("div");
  shellEl.className = "gp-shell";
  const scalerEl = document.createElement("div");
  scalerEl.className = "gp-scaler";
  const screensEl = document.createElement("div");
  screensEl.className = "gp-screens";
  const overlaysEl = document.createElement("div");
  overlaysEl.className = "gp-overlays";
  const hotspotsEl = document.createElement("div");
  hotspotsEl.className = "gp-hotspots";

  scalerEl.append(screensEl, overlaysEl, hotspotsEl);
  shellEl.appendChild(scalerEl);
  stageEl.appendChild(shellEl);
  host.append(boardStyleEl, stageEl);

  const loadedFontHrefs = new Set();
  const loadedFontRoots = new Set();
  function syncBoardStyles() {
    const tokens = core.tokenCss ? core.tokenCss(doc) : "";
    const faces = core.fontFaceCss ? core.fontFaceCss(doc, src) : "";
    const baseCss = core.BOARD_CSS ?? "";
    const textCss = core.BOARD_TEXT ?? "";
    boardStyleEl.textContent = `${faces}${baseCss}.gp-stage{${tokens}}.gp-scaler{${textCss}}`;
    loadedFontRoots.clear();
  }

  function ensureScreenFonts(rootId) {
    if (!rootId || loadedFontRoots.has(rootId) || !core.fontFamilies || !core.fontLinks) return;
    loadedFontRoots.add(rootId);
    const links = core.fontLinks(core.fontFamilies(doc, [rootId]), doc.fonts ?? []);
    for (const href of links) {
      if (loadedFontHrefs.has(href)) continue;
      loadedFontHrefs.add(href);
      if (document.head.querySelector(`link[rel="stylesheet"][href="${CSS.escape(href)}"]`)) continue;
      const l = document.createElement("link");
      l.rel = "stylesheet";
      l.href = href;
      document.head.appendChild(l);
    }
  }

  function stopSurface(root) {
    if (!root) return;
    for (const v of root.querySelectorAll("video")) {
      try {
        v.pause();
      } catch {
        // Ignore media errors on detach.
      }
    }
    if (globalThis.BoardEffects) {
      const els = [];
      if (root.matches?.("[data-effects], [data-glass]")) els.push(root);
      els.push(...root.querySelectorAll("[data-effects], [data-glass]"));
      for (const el of els) {
        try {
          globalThis.BoardEffects.attach(el, []).detach();
        } catch {
          // Ignore detach issues.
        }
      }
    }
  }

  function playVideos(root) {
    for (const v of root.querySelectorAll("video[autoplay]")) {
      if (v.closest('[style*="display: none"], [style*="display:none"]')) continue;
      v.play().catch(() => {
        v.muted = true;
        v.play().catch(() => undefined);
      });
    }
  }

  function playMediaAndFx(root) {
    if (!root || destroyed) return;
    playVideos(root);
    const hasShader = root.matches?.("[data-shader]") || root.querySelector("[data-shader]");
    const hasFx = root.matches?.("[data-effects], [data-glass]") || root.querySelector("[data-effects], [data-glass]");
    if (!hasShader && !hasFx) return;
    const run = () => {
      if (destroyed || !root.isConnected) return;
      if (hasShader && globalThis.BoardShaders?.scan) {
        try {
          globalThis.BoardShaders.scan(root.parentElement ?? root);
        } catch {
          // Ignore WebGL unavailable environments.
        }
      }
      if (hasFx && globalThis.BoardEffects?.scan) {
        try {
          globalThis.BoardEffects.scan(root.parentElement ?? root);
        } catch {
          // Ignore effects errors.
        }
      }
    };
    if (ensureRuntimes) {
      Promise.resolve(ensureRuntimes(root, { zoom: () => currentScale })).then(() => {
        if (!destroyed && root.isConnected && hasFx) globalThis.BoardEffects?.refreshGlass?.();
      }).catch(() => undefined);
    } else {
      run();
    }
  }

  function getActiveInteractions(id, trigger) {
    const list = doc.nodes?.[id]?.interactions;
    if (!list?.length) return [];
    return list.filter((ix) => !ix.disabled && (!trigger || ix.trigger === trigger));
  }

  function rootInteractionIds(surfaceId) {
    if (!surfaceId || !core.interactionsIndexOf) return null;
    const rid = core.rootOf ? core.rootOf(doc, surfaceId) : surfaceId;
    return core.interactionsIndexOf(doc.nodes).get(rid) ?? [];
  }

  function surfaceHasHover(surfaceId) {
    const ids = rootInteractionIds(surfaceId);
    if (ids !== null) {
      for (let i = 0; i < ids.length; i++) {
        const list = doc.nodes?.[ids[i]]?.interactions;
        if (!list) continue;
        for (let j = 0; j < list.length; j++) {
          if (!list[j].disabled && list[j].trigger === "hover") return true;
        }
      }
      return false;
    }
    return true;
  }

  function activeSurfaceHasHover() {
    const id = overlays.length ? overlays[overlays.length - 1].id : currentId;
    return id ? surfaceHasHover(id) : false;
  }

  function markInteractiveElement(el, id) {
    const list = getActiveInteractions(id);
    if (!list.length) {
      el.removeAttribute("data-gp-clickable");
      el.removeAttribute("data-gp-interactive");
      return;
    }
    el.setAttribute("data-gp-interactive", "1");
    if (list.some((ix) => ix.trigger === "click" || ix.trigger === "press")) {
      el.setAttribute("data-gp-clickable", "1");
    } else {
      el.removeAttribute("data-gp-clickable");
    }
  }

  function markInteractiveElements(root, surfaceId) {
    const ids = surfaceId ? rootInteractionIds(surfaceId) : null;
    if (ids !== null) {
      if (!ids.length) return;
      if (ids.length <= 48) {
        for (let i = 0; i < ids.length; i++) {
          const id = ids[i];
          if (root.getAttribute?.("data-id") === id) markInteractiveElement(root, id);
          const el = root.querySelector(`[data-id="${CSS.escape(id)}"]`);
          if (el) markInteractiveElement(el, id);
        }
        return;
      }
    }
    const mark = (el) => {
      const id = el.getAttribute("data-id");
      if (id) markInteractiveElement(el, id);
    };
    if (root.hasAttribute?.("data-id")) mark(root);
    for (const el of root.querySelectorAll("[data-id]")) mark(el);
  }

  function clearTimers(list) {
    for (const t of list) clearTimeout(t);
    list.length = 0;
  }

  function scheduleEnterTimers(surfaceEl, timerBucket, surfaceId) {
    clearTimers(timerBucket);
    const ids = surfaceId ? rootInteractionIds(surfaceId) : null;
    if (ids !== null) {
      for (let i = 0; i < ids.length; i++) {
        const id = ids[i];
        const list = getActiveInteractions(id, "enter");
        if (!list.length) continue;
        const present =
          surfaceEl.getAttribute?.("data-id") === id ||
          Boolean(surfaceEl.querySelector(`[data-id="${CSS.escape(id)}"]`));
        if (!present) continue;
        for (const ix of list) {
          const delay = Math.max(0, Number(ix.delay) || 0);
          const tid = setTimeout(() => {
            if (destroyed || !surfaceEl.isConnected) return;
            runInteraction(id, ix, surfaceEl);
          }, delay);
          timerBucket.push(tid);
        }
      }
      return;
    }
    const nodes = [];
    if (surfaceEl.hasAttribute?.("data-id")) nodes.push(surfaceEl);
    nodes.push(...surfaceEl.querySelectorAll("[data-id]"));
    for (const el of nodes) {
      const id = el.getAttribute("data-id");
      if (!id) continue;
      const list = getActiveInteractions(id, "enter");
      for (const ix of list) {
        const delay = Math.max(0, Number(ix.delay) || 0);
        const tid = setTimeout(() => {
          if (destroyed || !surfaceEl.isConnected) return;
          runInteraction(id, ix, surfaceEl);
        }, delay);
        timerBucket.push(tid);
      }
    }
  }

  function revertAllInMap(map) {
    for (const [, fns] of map) {
      for (const fn of fns) {
        try {
          fn();
        } catch {
          // Ignore stale node reverts.
        }
      }
    }
    map.clear();
  }

  function clearAnims() {
    for (const a of activeAnims) {
      try {
        a.cancel();
      } catch {
        // Ignore already finished animation.
      }
    }
    activeAnims = [];
    if (outgoingScreenEl) {
      stopSurface(outgoingScreenEl);
      outgoingScreenEl.remove();
      outgoingScreenEl = null;
    }
  }

  function activeSurfaceEl() {
    return overlays.length ? overlays[overlays.length - 1].bodyEl : activeScreenEl;
  }

  function renderHtmlFragment(id) {
    const html = core.nodeHtml(doc, id, { ids: true, hidden: true, src, code: true });
    const tpl = document.createElement("template");
    tpl.innerHTML = html.trim();
    if (sanitize) sanitize(tpl.content);
    return tpl.content.firstElementChild;
  }

  function measureArtboard(id, el) {
    const n = doc.nodes?.[id];
    const sw = pxNum(n?.style?.width);
    const sh = pxNum(n?.style?.height);
    const natW = Math.max(120, Math.round(sw ?? el?.scrollWidth ?? el?.offsetWidth ?? 390));
    const natH = Math.max(120, Math.round(sh ?? el?.scrollHeight ?? el?.offsetHeight ?? 844));
    return { natW, natH };
  }

  function updateLayout() {
    if (destroyed || !currentId || !doc.nodes?.[currentId]) return;
    const rootChild = activeScreenEl?.firstElementChild;
    const { natW, natH } = measureArtboard(currentId, rootChild);
    const p = scaleMode === "width" ? { top: 0, right: 0, bottom: 0, left: 0 } : padBox;
    stageEl.style.padding = `${p.top}px ${p.right}px ${p.bottom}px ${p.left}px`;

    const availW = Math.max(160, host.clientWidth - p.left - p.right);
    const availH = Math.max(160, host.clientHeight - p.top - p.bottom);

    const isPhone = natW <= 520;
    const tallThreshold = isPhone ? 960 : Math.max(1080, Math.round(natW * 0.9));
    const isTall = natH > tallThreshold;

    let scale = 1;
    let viewH = natH;

    if (scaleMode === "actual") {
      scale = 1;
      viewH = isTall ? Math.min(natH, Math.max(480, availH)) : natH;
    } else if (scaleMode === "width") {
      scale = Math.min(2, availW / natW);
      viewH = isTall ? Math.min(natH, Math.floor(availH / scale)) : Math.min(natH, Math.max(natH, Math.floor(availH / scale)));
      if (!isTall && natH * scale > availH) viewH = Math.floor(availH / scale);
    } else {
      // Smart "fit": single-viewport screens fit wholly inside stage; tall scrollable pages fit width and scroll vertically.
      if (isTall) {
        const targetPhoneH = isPhone ? 844 : Math.round(availH);
        scale = isPhone
          ? Math.min(1, availW / natW, availH / targetPhoneH)
          : Math.min(1, availW / natW);
        viewH = Math.min(natH, isPhone ? Math.min(targetPhoneH, Math.floor(availH / scale)) : Math.floor(availH / scale));
      } else {
        scale = Math.min(1, availW / natW, availH / natH);
        viewH = natH;
      }
    }

    scale = Math.max(0.1, scale);
    currentScale = scale;

    const scaledW = Math.round(natW * scale);
    const scaledH = Math.round(viewH * scale);

    shellEl.style.width = `${scaledW}px`;
    shellEl.style.height = `${scaledH}px`;

    const flush = scaledW >= host.clientWidth - 2 && scaledH >= host.clientHeight - 2;
    shellEl.classList.toggle("is-flush", flush);
    if (!flush) {
      const artRadius = pxNum(doc.nodes[currentId]?.style?.borderRadius);
      const r = artRadius && artRadius > 0 ? Math.min(48, Math.round(artRadius * scale)) : isPhone ? Math.round(24 * scale) : 8;
      shellEl.style.borderRadius = `${r}px`;
    }

    const bg = doc.nodes[currentId]?.style?.backgroundColor || doc.nodes[currentId]?.style?.background || "";
    shellEl.style.background = bg && !bg.includes("gradient") && !bg.includes("url(") ? bg : "#ffffff";

    scalerEl.style.width = `${natW}px`;
    scalerEl.style.height = `${viewH}px`;
    if (Math.abs(scale - 1) > 0.001) {
      scalerEl.style.transform = `scale(${scale})`;
    } else {
      scalerEl.style.transform = "";
    }

    stageEl.classList.toggle("is-top", scaledH > availH + 2);
    stageEl.classList.toggle("is-left", scaledW > availW + 2);
  }

  function emitState() {
    if (!onState || destroyed) return;
    const node = currentId ? doc.nodes?.[currentId] : null;
    onState({
      currentId,
      currentName: node?.name || "",
      canBack: backStack.length > 0,
      canForward: forwardStack.length > 0,
      overlayCount: overlays.length,
      scaleMode,
      scale: currentScale,
      showHotspots,
      screens: listPlayableScreens(doc),
    });
  }

  function mountScreen(id, { transition = "instant", duration = 240, scrollTop = 0 } = {}) {
    if (destroyed) return false;
    if (!id || !doc.nodes?.[id]) return false;

    clearAnims();
    clearTimers(screenTimers);
    revertAllInMap(activeHovers);
    revertAllInMap(activePresses);
    lastHoverTarget = null;
    hotspotsEl.replaceChildren();
    ensureScreenFonts(id);

    const screenEl = document.createElement("div");
    screenEl.className = "gp-screen";
    screenEl.dataset.gpScreen = id;

    const rendered = renderHtmlFragment(id);
    if (!rendered) return false;
    rendered.style.display = rendered.style.display === "none" ? "" : rendered.style.display;
    screenEl.appendChild(rendered);
    markInteractiveElements(screenEl, id);

    const prevEl = activeScreenEl;
    currentId = id;

    screensEl.appendChild(screenEl);
    activeScreenEl = screenEl;
    updateLayout();
    if (scrollTop > 0) screenEl.scrollTop = scrollTop;

    playMediaAndFx(screenEl);

    if (prevEl && transition !== "instant" && duration > 0) {
      outgoingScreenEl = prevEl;
      const { anims, done } = animatePair(screenEl, prevEl, transition, duration);
      activeAnims = anims;
      done.then(() => {
        if (outgoingScreenEl === prevEl) {
          stopSurface(prevEl);
          prevEl.remove();
          outgoingScreenEl = null;
          activeAnims = [];
          if (!destroyed) globalThis.BoardEffects?.refreshGlass?.();
        }
      });
    } else if (prevEl) {
      stopSurface(prevEl);
      prevEl.remove();
    }

    scheduleEnterTimers(screenEl, screenTimers, id);
    emitState();
    return true;
  }

  function closeAllOverlaysImmediate() {
    for (const ov of overlays) {
      clearTimers(ov.timers);
      stopSurface(ov.bodyEl);
      ov.layerEl.remove();
    }
    overlays = [];
  }

  function openOverlay(ix) {
    const id = ix.target;
    if (!id || !doc.nodes?.[id]) return;
    // If same overlay is already on top, avoid duplicating it.
    if (overlays.length && overlays[overlays.length - 1].id === id) return;

    const position = ix.position || "center";
    const transition = ix.transition || "dissolve";
    const duration = ix.duration ?? 200;
    const backdrop = ix.backdrop ?? 0.45;
    const closeOutside = ix.closeOutside !== false;

    const layerEl = document.createElement("div");
    layerEl.className = `gp-overlay-layer pos-${position}`;
    layerEl.dataset.gpOverlay = id;

    const backdropEl = document.createElement("div");
    backdropEl.className = "gp-overlay-backdrop";
    backdropEl.style.opacity = String(backdrop);
    if (closeOutside) {
      backdropEl.addEventListener("click", (e) => {
        e.stopPropagation();
        closeTopOverlay();
      });
    }

    ensureScreenFonts(id);
    lastHoverTarget = null;
    const bodyEl = document.createElement("div");
    bodyEl.className = "gp-overlay-body";
    const rendered = renderHtmlFragment(id);
    if (!rendered) return;
    if (rendered.style.display === "none") rendered.style.removeProperty("display");
    bodyEl.appendChild(rendered);
    markInteractiveElements(bodyEl, id);

    layerEl.append(backdropEl, bodyEl);
    overlaysEl.appendChild(layerEl);

    const entry = { id, position, transition, duration, backdrop, closeOutside, layerEl, bodyEl, backdropEl, timers: [] };
    overlays.push(entry);

    playMediaAndFx(bodyEl);
    animateOverlay(bodyEl, backdropEl, backdrop, transition, duration, position, false);
    scheduleEnterTimers(bodyEl, entry.timers, id);
    emitState();
  }

  function closeTopOverlay(immediate = false) {
    if (!overlays.length) return false;
    const ov = overlays.pop();
    clearTimers(ov.timers);
    revertAllInMap(activeHovers);
    revertAllInMap(activePresses);
    lastHoverTarget = null;
    hotspotsEl.replaceChildren();
    if (immediate) {
      stopSurface(ov.bodyEl);
      ov.layerEl.remove();
    } else {
      ov.layerEl.style.pointerEvents = "none";
      const rev = core.reverseTransition ? core.reverseTransition(ov.transition) : ov.transition;
      animateOverlay(ov.bodyEl, ov.backdropEl, ov.backdrop, rev, Math.min(220, ov.duration ?? 180), ov.position, true).then(() => {
        stopSurface(ov.bodyEl);
        ov.layerEl.remove();
      });
    }
    emitState();
    return true;
  }

  function swapInstanceVariant(instId, targetVariantId) {
    const inst = doc.nodes?.[instId];
    if (!inst?.instanceOf || !targetVariantId || inst.instanceOf === targetVariantId) return false;
    const prevVariantId = inst.instanceOf;
    let ops;
    try {
      ops = core.swapVariantOps(doc, instId, targetVariantId);
    } catch {
      return false;
    }
    if (!ops?.length) return false;
    doc = core.applyOps(doc, ops).board;

    // Re-render every visible DOM occurrence of instId (in active screen or overlays) preserving scroll.
    const matches = scalerEl.querySelectorAll(`[data-id="${CSS.escape(instId)}"]`);
    for (const oldEl of matches) {
      const scroller = oldEl.closest(".gp-screen, .gp-overlay-body");
      const prevScroll = scroller ? { top: scroller.scrollTop, left: scroller.scrollLeft } : null;
      const nextEl = renderHtmlFragment(instId);
      if (!nextEl) continue;
      stopSurface(oldEl);
      oldEl.replaceWith(nextEl);
      markInteractiveElements(nextEl);
      playMediaAndFx(nextEl);
      if (scroller && prevScroll) {
        scroller.scrollTop = prevScroll.top;
        scroller.scrollLeft = prevScroll.left;
      }
    }
    globalThis.BoardEffects?.refreshGlass?.();
    return () => {
      if (destroyed) return;
      if (doc.nodes?.[instId]?.instanceOf === targetVariantId) {
        swapInstanceVariant(instId, prevVariantId);
      }
    };
  }

  function toggleLayer(targetId, mode = "toggle") {
    const tn = doc.nodes?.[targetId];
    if (!tn) return null;
    const wasHidden = Boolean(tn.hidden);
    const nextHidden = mode === "show" ? false : mode === "hide" ? true : !wasHidden;
    if (nextHidden === wasHidden) return null;
    doc = core.applyOps(doc, [{ op: "set", id: targetId, hidden: nextHidden ? true : null }]).board;

    const matches = scalerEl.querySelectorAll(`[data-id="${CSS.escape(targetId)}"]`);
    for (const el of matches) {
      if (nextHidden) {
        el.style.display = "none";
      } else {
        const orig = doc.nodes[targetId]?.style?.display;
        if (orig) el.style.display = orig;
        else el.style.removeProperty("display");
        playMediaAndFx(el);
      }
    }
    globalThis.BoardEffects?.refreshGlass?.();
    return () => {
      if (destroyed) return;
      if (Boolean(doc.nodes?.[targetId]?.hidden) === nextHidden) {
        toggleLayer(targetId, wasHidden ? "hide" : "show");
      }
    };
  }

  function scrollToLayer(targetId, surfaceEl) {
    if (!targetId) return;
    const scope = surfaceEl || activeSurfaceEl();
    const el = scope?.querySelector(`[data-id="${CSS.escape(targetId)}"]`);
    if (!el) return;
    // Find nearest scrollable ancestor inside the player (never scroll outer app window).
    let scroller = el.parentElement;
    while (scroller && scroller !== scalerEl) {
      const cs = getComputedStyle(scroller);
      const canY = (cs.overflowY === "auto" || cs.overflowY === "scroll") && scroller.scrollHeight > scroller.clientHeight + 1;
      const canX = (cs.overflowX === "auto" || cs.overflowX === "scroll") && scroller.scrollWidth > scroller.clientWidth + 1;
      if (canY || canX || scroller.classList.contains("gp-screen") || scroller.classList.contains("gp-overlay-body")) {
        break;
      }
      scroller = scroller.parentElement;
    }
    if (!scroller || scroller === scalerEl) return;
    const sr = scroller.getBoundingClientRect();
    const er = el.getBoundingClientRect();
    const inv = currentScale > 0 ? 1 / currentScale : 1;
    const top = scroller.scrollTop + (er.top - sr.top) * inv;
    const left = scroller.scrollLeft + (er.left - sr.left) * inv;
    scroller.scrollTo({
      top: Math.max(0, top),
      left: Math.max(0, left),
      behavior: prefersReducedMotion() ? "auto" : "smooth",
    });
  }

  function findEnclosingInstance(nodeId) {
    let cur = nodeId;
    let guard = 0;
    while (cur && guard++ < 64) {
      const n = doc.nodes?.[cur];
      if (!n) return null;
      if (n.instanceOf) return cur;
      cur = n.parent;
    }
    return null;
  }

  /** Execute one interaction; returns an optional revert callback for hover/press. */
  function runInteraction(triggerNodeId, ix, surfaceEl) {
    switch (ix.action) {
      case "navigate": {
        if (!ix.target || !doc.nodes?.[ix.target]) return null;
        if (ix.target === currentId && overlays.length === 0) return null;
        const transition = ix.transition || "instant";
        const duration = ix.duration ?? (transition === "instant" ? 0 : 260);
        if (currentId && currentId !== ix.target) {
          backStack.push({
            id: currentId,
            transition,
            duration,
            scrollTop: activeScreenEl?.scrollTop ?? 0,
          });
          forwardStack = [];
        }
        closeAllOverlaysImmediate();
        mountScreen(ix.target, { transition, duration, scrollTop: 0 });
        return null;
      }
      case "back": {
        back();
        return null;
      }
      case "overlay": {
        openOverlay(ix);
        return null;
      }
      case "closeOverlay": {
        closeTopOverlay();
        return null;
      }
      case "variant": {
        const instId = ix.target && doc.nodes?.[ix.target]?.instanceOf
          ? ix.target
          : findEnclosingInstance(triggerNodeId);
        if (!instId) return null;
        const targetVarId = resolveVariantTarget(doc, core, instId, ix);
        if (!targetVarId) return null;
        return swapInstanceVariant(instId, targetVarId) || null;
      }
      case "toggle": {
        const tid = ix.target || triggerNodeId;
        return toggleLayer(tid, ix.mode || "toggle");
      }
      case "scroll": {
        scrollToLayer(ix.target, surfaceEl);
        return null;
      }
      case "url": {
        const safe = core.isSafeInteractionUrl ? core.isSafeInteractionUrl(ix.url) : /^https?:|^mailto:/i.test(ix.url || "");
        if (!safe || !ix.url) return null;
        if (onOpenUrl) onOpenUrl(ix.url);
        else window.open(ix.url, "_blank", "noopener,noreferrer");
        return null;
      }
      default:
        return null;
    }
  }

  function flashHotspots() {
    if (destroyed) return;
    const scope = activeSurfaceEl();
    if (!scope) return;
    hotspotsEl.replaceChildren();
    const baseRect = scalerEl.getBoundingClientRect();
    const inv = currentScale > 0 ? 1 / currentScale : 1;
    const els = [];
    if (scope.matches?.('[data-gp-clickable="1"]')) els.push(scope);
    els.push(...scope.querySelectorAll('[data-gp-clickable="1"]'));
    // Batch all geometry/style reads before DOM writes to prevent layout thrashing.
    const boxes = [];
    for (const el of els) {
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) continue;
      if (r.bottom < baseRect.top || r.top > baseRect.bottom || r.right < baseRect.left || r.left > baseRect.right) continue;
      const rad = getComputedStyle(el).borderRadius;
      boxes.push({
        left: (r.left - baseRect.left) * inv,
        top: (r.top - baseRect.top) * inv,
        width: r.width * inv,
        height: r.height * inv,
        rad,
      });
    }
    if (!boxes.length) return;
    const frag = document.createDocumentFragment();
    for (const b of boxes) {
      const box = document.createElement("div");
      box.className = "gp-hotspot";
      box.style.left = `${b.left}px`;
      box.style.top = `${b.top}px`;
      box.style.width = `${b.width}px`;
      box.style.height = `${b.height}px`;
      if (b.rad && b.rad !== "0px") box.style.borderRadius = b.rad;
      box.addEventListener("animationend", () => box.remove(), { once: true });
      frag.appendChild(box);
    }
    hotspotsEl.appendChild(frag);
  }

  /** Collect ancestor [data-id] node ids from target element up to scope root. */
  function dataIdChain(target, scope) {
    const ids = [];
    let el = target instanceof Element ? target.closest("[data-id]") : null;
    while (el && scope.contains(el)) {
      const id = el.getAttribute("data-id");
      if (id) ids.push(id);
      el = el.parentElement?.closest("[data-id]") ?? null;
    }
    return ids;
  }

  const onClick = (e) => {
    if (destroyed || e.button !== 0) return;
    const scope = activeSurfaceEl();
    if (!scope || !scope.contains(e.target)) return;

    const chain = dataIdChain(e.target, scope);
    let fired = false;
    for (const id of chain) {
      const list = getActiveInteractions(id, "click");
      if (list.length) {
        e.preventDefault();
        e.stopPropagation();
        for (const ix of list) runInteraction(id, ix, scope);
        fired = true;
        break;
      }
    }
    if (fired) return;

    // Clicking a video without click interactions toggles play/pause.
    const vid = e.target instanceof Element ? e.target.closest("video") : null;
    if (vid && scope.contains(vid)) {
      if (vid.paused) vid.play().catch(() => { vid.muted = true; vid.play().catch(() => undefined); });
      else vid.pause();
      return;
    }

    // Native interactive links inside rich text keep working safely if http/https/mailto.
    const link = e.target instanceof Element ? e.target.closest("a[href]") : null;
    if (link && scope.contains(link)) {
      const href = link.getAttribute("href") || "";
      const safe = core.isSafeInteractionUrl ? core.isSafeInteractionUrl(href) : false;
      e.preventDefault();
      if (safe) {
        if (onOpenUrl) onOpenUrl(href);
        else window.open(href, "_blank", "noopener,noreferrer");
      }
      return;
    }

    if (showHotspots) flashHotspots();
  };

  const syncHoverTarget = (target) => {
    if (destroyed) return;
    const scope = activeSurfaceEl();
    const chain = scope && target instanceof Node && scope.contains(target) ? dataIdChain(target, scope) : [];
    const chainSet = new Set(chain);

    // Revert any active hover whose node is no longer under the pointer.
    for (const [id, fns] of [...activeHovers.entries()]) {
      if (!chainSet.has(id)) {
        activeHovers.delete(id);
        for (const fn of fns) {
          try { fn(); } catch { /* ignore */ }
        }
      }
    }

    // Enter any newly hovered nodes that have hover interactions.
    if (!scope) return;
    for (const id of chain) {
      if (activeHovers.has(id)) continue;
      const list = getActiveInteractions(id, "hover");
      if (!list.length) continue;
      const reverts = [];
      for (const ix of list) {
        const rev = runInteraction(id, ix, scope);
        if (rev && ix.revert !== false) reverts.push(rev);
      }
      activeHovers.set(id, reverts);
    }
  };

  const onPointerMove = (e) => {
    if (!activeHovers.size && !activeSurfaceHasHover()) return;
    if (e.target === lastHoverTarget) return;
    lastHoverTarget = e.target;
    syncHoverTarget(e.target);
  };

  const onPointerLeave = () => {
    lastHoverTarget = null;
    if (!activeHovers.size) return;
    syncHoverTarget(null);
  };

  const onPointerDown = (e) => {
    if (destroyed || e.button !== 0) return;
    const scope = activeSurfaceEl();
    if (!scope || !scope.contains(e.target)) return;
    const chain = dataIdChain(e.target, scope);
    for (const id of chain) {
      const list = getActiveInteractions(id, "press");
      if (!list.length) continue;
      const reverts = [];
      for (const ix of list) {
        const rev = runInteraction(id, ix, scope);
        if (rev && ix.revert !== false) reverts.push(rev);
      }
      activePresses.set(id, reverts);
      break;
    }
  };

  const onPointerRelease = () => {
    if (activePresses.size) revertAllInMap(activePresses);
  };

  scalerEl.addEventListener("click", onClick);
  scalerEl.addEventListener("pointermove", onPointerMove);
  scalerEl.addEventListener("pointerover", onPointerMove);
  scalerEl.addEventListener("pointerleave", onPointerLeave);
  scalerEl.addEventListener("pointerdown", onPointerDown);
  window.addEventListener("pointerup", onPointerRelease);
  window.addEventListener("pointercancel", onPointerRelease);
  window.addEventListener("blur", onPointerRelease);

  const ro = new ResizeObserver(() => updateLayout());
  ro.observe(host);

  // Public API
  function go(id, opts = {}) {
    if (!id || !doc.nodes?.[id]) return false;
    const transition = opts.transition ?? "instant";
    const duration = opts.duration ?? (transition === "instant" ? 0 : 240);
    if (opts.record !== false && currentId && currentId !== id) {
      backStack.push({ id: currentId, transition, duration, scrollTop: activeScreenEl?.scrollTop ?? 0 });
      forwardStack = [];
    }
    closeAllOverlaysImmediate();
    return mountScreen(id, { transition, duration, scrollTop: opts.scrollTop ?? 0 });
  }

  function back() {
    if (!backStack.length) {
      if (overlays.length) return closeTopOverlay();
      return false;
    }
    const prev = backStack.pop();
    if (currentId) {
      forwardStack.push({ id: currentId, transition: prev.transition, duration: prev.duration });
    }
    closeAllOverlaysImmediate();
    const rev = core.reverseTransition ? core.reverseTransition(prev.transition) : prev.transition;
    return mountScreen(prev.id, { transition: rev, duration: prev.duration, scrollTop: prev.scrollTop });
  }

  function forward() {
    if (!forwardStack.length) return false;
    const next = forwardStack.pop();
    if (currentId) {
      backStack.push({ id: currentId, transition: next.transition, duration: next.duration, scrollTop: activeScreenEl?.scrollTop ?? 0 });
    }
    closeAllOverlaysImmediate();
    return mountScreen(next.id, { transition: next.transition, duration: next.duration, scrollTop: 0 });
  }

  function reset(targetStartId) {
    doc = cloneDoc(sourceBoard);
    backStack = [];
    forwardStack = [];
    closeAllOverlaysImmediate();
    syncBoardStyles();
    const sid = resolveStartScreen(doc, targetStartId ?? initialScreenId);
    if (!sid) {
      screensEl.replaceChildren();
      activeScreenEl = null;
      currentId = null;
      emitState();
      return false;
    }
    return mountScreen(sid, { transition: "instant", duration: 0, scrollTop: 0 });
  }

  function setScaleMode(mode) {
    if (mode !== "fit" && mode !== "width" && mode !== "actual") return;
    scaleMode = mode;
    updateLayout();
    emitState();
  }

  function setShowHotspots(on) {
    showHotspots = Boolean(on);
    emitState();
  }

  function updateBoard(freshBoard) {
    sourceBoard = freshBoard;
    const keepId = currentId && freshBoard?.nodes?.[currentId] ? currentId : resolveStartScreen(freshBoard, initialScreenId);
    const keepScroll = activeScreenEl?.scrollTop ?? 0;
    doc = cloneDoc(freshBoard);
    syncBoardStyles();
    if (keepId) mountScreen(keepId, { transition: "instant", duration: 0, scrollTop: keepScroll });
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    ro.disconnect();
    clearAnims();
    clearTimers(screenTimers);
    closeAllOverlaysImmediate();
    if (activeScreenEl) {
      stopSurface(activeScreenEl);
      activeScreenEl = null;
    }
    activeHovers.clear();
    activePresses.clear();
    scalerEl.removeEventListener("click", onClick);
    scalerEl.removeEventListener("pointermove", onPointerMove);
    scalerEl.removeEventListener("pointerover", onPointerMove);
    scalerEl.removeEventListener("pointerleave", onPointerLeave);
    scalerEl.removeEventListener("pointerdown", onPointerDown);
    window.removeEventListener("pointerup", onPointerRelease);
    window.removeEventListener("pointercancel", onPointerRelease);
    window.removeEventListener("blur", onPointerRelease);
    host.replaceChildren();
  }

  // Initial mount
  syncBoardStyles();
  if (currentId && doc.nodes?.[currentId]) {
    mountScreen(currentId, { transition: "instant", duration: 0, scrollTop: 0 });
  } else {
    shellEl.style.display = "none";
    const empty = document.createElement("div");
    empty.className = "gp-empty";
    empty.textContent = "Add a frame to this board to play it interactively.";
    stageEl.appendChild(empty);
    emitState();
  }

  return {
    go,
    back,
    forward,
    reset,
    closeTopOverlay,
    setScaleMode,
    setShowHotspots,
    updateBoard,
    flashHotspots,
    destroy,
    get currentId() { return currentId; },
    get doc() { return doc; },
  };
}
