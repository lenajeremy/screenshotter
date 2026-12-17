/**
 * Glassine Web Board Viewer (`/b/:id` — Desktop & Mobile)
 * Matches `12 · Web Board Viewer (Desktop)` & `13 · Web Board Viewer (Mobile)`.
 *
 * Enforces owner-controlled default-closed permissions strictly:
 *   - View (pan, zoom, pages) for anyone with enabled link
 *   - Live cursors & Published Version switcher for signed-in viewers only
 *   - Comments (+ @human mentions, live /live WS sync) when owner enabled & signed in
 *   - Inspect (layer selection, Layout/Appearance/Fill/CSS, Copy HTML/CSS) when owner enabled
 *   - Export (PNG 2× / SVG) when owner enabled
 */
import { applyBoardFonts, applyBoardHead, applyBoardOps, applyMaskFonts, boardOf, cleanTree, faceOf, formatNodeCss, formatNodeHtml, patchNodeElement, playLayers, pxNum, renderNodeTree, rewriteAssetUrl, stopLayers } from "./render.js";
import { codeMarkup, codeText, tidyCss, tidyHtml } from "./code-view.js";

const root = document.getElementById("app");
const boot = window.__GLASSINE__ || {};
const BOARD_ID = boot.boardId || location.pathname.split("/").filter(Boolean).pop();

const state = {
  /** Layers opened in the Layers list (artboards start folded, as in the app). */
  openLayers: new Set(),
  loading: true,
  error: "",
  meta: null,
  doc: null,
  liveDoc: null,
  pageId: null,
  leftOpen: true,
  rightTab: "inspect", // "inspect" | "code" | "comments"
  tool: "hand", // "inspect" | "hand" | "comment"
  selId: null,
  hoverId: null,
  view: { x: 80, y: 60, z: 0.72 },
  versions: [],
  versionId: null, // null = Live
  versionMenuOpen: false,
  threads: [],
  people: [],
  openThreadId: null,
  draft: null, // { artboard, layer, at: { x, y }, layerName }
  peers: new Map(), // peerId -> { name, color, x, y, page, at }
  lods: new Map(), // artboardId -> { sm?: rev, md?: rev }
  mobileSheetMode: "closed", // "closed" | "thread" | "draft" | "pages"
  toast: null,
};

let ws = null;
let toastTimer = null;
let stageEl = null;
let worldEl = null;
let overlayEl = null;
let artboardDom = new Map(); // artboardId -> root element
let nodeDom = new Map(); // nodeId -> element

const h = (tag, props = {}, ...children) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k === "style" && typeof v === "object") Object.assign(el.style, v);
    else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2).toLowerCase(), v);
    else el.setAttribute(k, v === true ? "" : String(v));
  }
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.appendChild(typeof c === "string" || typeof c === "number" ? document.createTextNode(String(c)) : c);
  }
  return el;
};

const ico = (path, s = 14) => {
  const span = document.createElement("span");
  span.style.display = "inline-flex";
  span.innerHTML = `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${path}</svg>`;
  return span;
};

const ICONS = {
  chevron: `<path d="M9 6l6 6-6 6"/>`,
  back: `<path d="m15 18-6-6 6-6"/>`,
  sidebar: `<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M9 3v18"/>`,
  check: `<path d="M20 6 9 17l-5-5"/>`,
  x: `<path d="M18 6 6 18M6 6l12 12"/>`,
  pointer: `<path d="m4 4 7.07 17 2.51-7.39L21 11.07z"/>`,
  hand: `<path d="M18 11V6a2 2 0 0 0-2-2 2 2 0 0 0-2 2"/><path d="M14 10V4a2 2 0 0 0-2-2 2 2 0 0 0-2 2v2"/><path d="M10 10.5V6a2 2 0 0 0-2-2 2 2 0 0 0-2 2v8"/><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15"/>`,
  comment: `<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>`,
  up: `<path d="m18 15-6-6-6 6"/>`,
  out: `<path d="M7 17 17 7M7 7h10v10"/>`,
  plus: `<path d="M12 5v14M5 12h14"/>`,
  spark: `<path d="M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6 5.6 18.4"/>`,
  play: `<path d="M7 4.5v15l12.5-7.5z" fill="currentColor" stroke="none"/>`,
  down: `<path d="m6 9 6 6 6-6"/>`,
  rotate: `<path d="M20 12a8 8 0 1 1-2.3-5.7"/><path d="M20 4.5v4h-4"/>`,
  bolt: `<path d="M13 2.5L4.5 13.5H12l-1 8 8.5-11H12z"/>`,
};

function showToast(msg) {
  state.toast = msg;
  clearTimeout(toastTimer);
  let el = document.querySelector(".gl-toast");
  if (!el) {
    el = h("div", { class: "gl-toast" });
    document.body.appendChild(el);
  }
  el.textContent = msg;
  toastTimer = setTimeout(() => {
    state.toast = null;
    el.remove();
  }, 2400);
}

function ago(iso) {
  const s = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
  if (!Number.isFinite(s) || s < 45) return "now";
  if (s < 3600) return `${Math.round(s / 60)}m`;
  if (s < 86400) return `${Math.round(s / 3600)}h`;
  return `${Math.round(s / 86400)}d`;
}

function avatarEl(user, cls = "gl-av") {
  if (user?.image) return h("img", { class: cls, src: user.image, alt: user.name || "" });
  const f = faceOf(user);
  return h("span", { class: `${cls} face`, title: user?.name || "", style: { background: f.tint } }, f.emoji);
}

/** Who's on the board: a teammate, or someone's app (Claude, ChatGPT) working on it for them. */
function peerOf(p) {
  const mine = p.user?.id && p.user.id === state.meta?.viewer?.id;
  const name = p.user?.name || p.user?.email || "Viewer";
  return { name: p.agent ? (mine ? p.agent : `${name}'s ${p.agent}`) : name, agent: p.agent || null, image: p.user?.image ?? null, color: p.color || "#ea580c", at: 0 };
}
/** An app by its own mark where we have it, else by its person's face. */
function peerAvatar(p) {
  const mark = p.agent && boot.marks?.[/^claude\b/i.test(p.agent) ? "claude" : /^chatgpt\b/i.test(p.agent) ? "chatgpt" : ""];
  if (!mark) return avatarEl({ name: p.name, image: p.image });
  const el = h("span", { class: "gl-av app", title: p.name });
  el.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" aria-hidden="true">${mark}</svg>`;
  return el;
}

const currentPage = () => state.doc?.pages?.find((p) => p.id === state.pageId) ?? state.doc?.pages?.[0] ?? null;
const rootOf = (id) => {
  let cur = id;
  while (state.doc?.nodes?.[cur]?.parent) cur = state.doc.nodes[cur].parent;
  return cur;
};
const access = () => state.meta?.access ?? {};
const isMobile = () => window.innerWidth <= 860;

async function api(path, opts = {}) {
  const r = await fetch(path, {
    credentials: "same-origin",
    method: opts.method || (opts.body !== undefined ? "POST" : "GET"),
    headers: opts.body !== undefined ? { "Content-Type": "application/json" } : {},
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "Request failed");
  return j;
}

// ============================================================================
// Canvas Geometry, Fit-to-Screen, Pan/Zoom & Overlay Sync

function artboardRect(id) {
  const n = state.doc?.nodes?.[id];
  if (!n) return { x: 0, y: 0, w: 800, h: 600 };
  const x = pxNum(n.style?.left) ?? 0;
  const y = pxNum(n.style?.top) ?? 0;
  const dom = artboardDom.get(id);
  const w = pxNum(n.style?.width) ?? (dom?.offsetWidth || 800);
  const h = pxNum(n.style?.height) ?? (dom?.offsetHeight || 600);
  return { x, y, w, h };
}

function fitCanvas() {
  const p = currentPage();
  if (!p || !stageEl) return;
  const kids = (p.children ?? []).filter((id) => state.doc?.nodes?.[id]);
  if (!kids.length) {
    state.view = { x: 60, y: 60, z: 1 };
    applyTransform();
    return;
  }
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const id of kids) {
    const r = artboardRect(id);
    minX = Math.min(minX, r.x);
    minY = Math.min(minY, r.y);
    maxX = Math.max(maxX, r.x + r.w);
    maxY = Math.max(maxY, r.y + r.h);
  }
  const pad = isMobile() ? 24 : 72;
  const sw = Math.max(200, stageEl.clientWidth - pad * 2);
  const sh = Math.max(200, stageEl.clientHeight - pad * 2);
  const bw = Math.max(1, maxX - minX);
  const bh = Math.max(1, maxY - minY);
  const z = Math.min(1, Math.max(0.02, Math.min(sw / bw, sh / bh)));
  state.view = {
    z,
    x: (stageEl.clientWidth - bw * z) / 2 - minX * z,
    y: (stageEl.clientHeight - bh * z) / 2 - minY * z,
  };
  applyTransform();
}

/** Where layers are in an artboard that shows as its picture (its layers are off), in the board's px: box -> layer -> rect. */
let inPicture = new WeakMap();

function nodeScreenRect(id) {
  const el = nodeDom.get(id);
  if (!el || !stageEl) return null;
  const sr = stageEl.getBoundingClientRect();
  const z = state.view.z || 1;
  const box = el.closest(".vw-artboard-box.lod");
  if (box) {
    if (!inPicture.has(box)) inPicture.set(box, new Map());
    const known = inPicture.get(box);
    if (!known.has(id)) {
      box.classList.remove("lod");
      const b = box.getBoundingClientRect();
      const e = el.getBoundingClientRect();
      box.classList.add("lod");
      known.set(id, { x: (e.left - b.left) / z, y: (e.top - b.top) / z, w: e.width / z, h: e.height / z });
    }
    const b = box.getBoundingClientRect();
    const r = known.get(id);
    return { x: b.left - sr.left + r.x * z, y: b.top - sr.top + r.y * z, w: r.w * z, h: r.h * z };
  }
  const r = el.getBoundingClientRect();
  return { x: r.left - sr.left, y: r.top - sr.top, w: r.width, h: r.height };
}

function pinScreenPoint(anchor) {
  if (!anchor) return null;
  if (anchor.layer) {
    const r = nodeScreenRect(anchor.layer) ?? nodeScreenRect(anchor.artboard);
    if (!r) return null;
    const at = anchor.at || { x: 0.92, y: 0.15 };
    return { x: r.x + r.w * at.x, y: r.y + r.h * at.y };
  }
  const ab = nodeScreenRect(anchor.artboard);
  if (!ab || !anchor.rect) return null;
  return { x: ab.x + (anchor.rect.x + anchor.rect.width) * state.view.z, y: ab.y + anchor.rect.y * state.view.z };
}

function applyTransform() {
  if (!worldEl) return;
  worldEl.style.transform = `translate(${state.view.x}px, ${state.view.y}px) scale(${state.view.z})`;
  const zoomBtn = document.getElementById("vw-zoom-btn");
  if (zoomBtn) zoomBtn.textContent = `${Math.round(state.view.z * 100)}% ▾`;
  const rects = [...artboardDom.keys()].map((id) => ({ id, ...artboardRect(id) }));
  for (const lbl of worldEl.querySelectorAll(".vw-artboard-lbl")) fitLabel(lbl, lbl.parentElement, rects);
  syncLodVisibility();
  renderOverlay();
}

/**
 * An artboard's name, as the app shows it: the same size at any zoom, cut with an ellipsis at the
 * artboard's width, and left out when the artboard is too small on screen for it.
 */
function fitLabel(lbl, wrap, rects) {
  const z = state.view.z || 1;
  const w = Number(lbl.dataset.w) || wrap?.querySelector(".vw-artboard-box")?.offsetWidth || 0;
  const room = w * z;
  // Space above it on screen: an artboard close above (rows packed tight when zoomed far out) leaves none.
  let above = Infinity;
  const me = rects?.find((r) => r.id === wrap?.dataset.ab);
  if (me) {
    for (const r of rects) {
      if (r.id === me.id || r.x >= me.x + me.w || r.x + r.w <= me.x || r.y + r.h > me.y) continue;
      above = Math.min(above, (me.y - (r.y + r.h)) * z);
    }
  }
  lbl.style.transform = `scale(${1 / z})`;
  lbl.style.maxWidth = `${Math.max(0, room)}px`;
  lbl.style.display = room < 28 || above < 20 ? "none" : "";
}

function syncLodVisibility() {
  // Use uploaded WebP LOD bitmaps when zoomed far out on large boards for 60fps pan/zoom.
  const useLod = state.view.z < 0.35 && !state.versionId;
  for (const wrap of artboardDom.values()) {
    const box = wrap.querySelector(".vw-artboard-box");
    if (box?.querySelector(".vw-lod-img")) box.classList.toggle("lod", useLod);
  }
}

function createArtboardWrap(abId) {
  const ab = state.doc?.nodes?.[abId];
  if (!ab || ab.hidden) return null;
  const x = pxNum(ab.style?.left) ?? 0;
  const y = pxNum(ab.style?.top) ?? 0;
  const w = pxNum(ab.style?.width);
  const ht = pxNum(ab.style?.height);

  const wrap = h("div", {
    class: `vw-artboard-wrap ${state.selId && rootOf(state.selId) === abId ? "sel" : ""}`,
    "data-ab": abId,
    style: { left: `${x}px`, top: `${y}px` },
  });
  const lbl = h("div", { class: "vw-artboard-lbl", "data-w": w || "" }, ab.name || "Artboard");
  fitLabel(lbl, wrap);
  const box = h("div", { class: "vw-artboard-box", style: { ...(w ? { width: `${w}px` } : {}), ...(ht ? { height: `${ht}px` } : {}) } });

  const tree = renderNodeTree(state.doc, abId, BOARD_ID, true);
  if (tree) {
    tree.classList.add("vw-live-tree");
    box.appendChild(tree);
    nodeDom.set(abId, tree);
    tree.querySelectorAll("[data-node-id]").forEach((el) => nodeDom.set(el.dataset.nodeId, el));
  }

  const lodInfo = state.lods.get(abId);
  if (lodInfo && !state.versionId) {
    const tier = lodInfo["768"] != null ? "768" : lodInfo.high != null ? "high" : lodInfo["256"] != null ? "256" : "low";
    const lodImg = h("img", {
      class: "vw-lod-img",
      src: `/api/boards/${encodeURIComponent(BOARD_ID)}/lods/${encodeURIComponent(abId)}/${tier}?rev=${lodInfo[tier]}`,
      alt: "",
    });
    box.appendChild(lodImg);
  }

  wrap.appendChild(lbl);
  wrap.appendChild(box);
  return wrap;
}

function rebuildArtboard(abId) {
  const oldWrap = artboardDom.get(abId);
  if (oldWrap) {
    stopLayers(oldWrap);
    oldWrap.querySelectorAll("[data-node-id]").forEach((el) => nodeDom.delete(el.dataset.nodeId));
    nodeDom.delete(abId);
  }
  const nextWrap = createArtboardWrap(abId);
  if (!nextWrap) {
    oldWrap?.remove();
    artboardDom.delete(abId);
    return;
  }
  if (oldWrap && oldWrap.parentNode) oldWrap.replaceWith(nextWrap);
  else if (worldEl) worldEl.appendChild(nextWrap);
  artboardDom.set(abId, nextWrap);
  syncLodVisibility();
  play(nextWrap);
}

/** Start an artboard's shaders and effects. (A browser that can't play them shows the layers without.) */
function play(wrap) {
  const tree = wrap?.querySelector(".vw-live-tree");
  if (tree) playLayers(tree, { zoom: () => state.view.z }).catch(() => undefined);
}

function buildWorld() {
  if (!worldEl) return;
  stopLayers(worldEl);
  worldEl.textContent = "";
  artboardDom.clear();
  nodeDom.clear();
  const page = currentPage();
  if (!page || !state.doc) return;
  applyBoardHead(state.doc, BOARD_ID);

  for (const abId of page.children ?? []) {
    const wrap = createArtboardWrap(abId);
    if (!wrap) continue;
    worldEl.appendChild(wrap);
    artboardDom.set(abId, wrap);
  }
  applyTransform();
  for (const wrap of artboardDom.values()) play(wrap);
  // Words used as masks draw once their fonts are here.
  void applyMaskFonts(state.doc).then((more) => {
    if (more) for (const abId of [...artboardDom.keys()]) if (Object.values(state.doc.nodes).some((n) => n.mask && n.type === "text" && rootOf(n.id) === abId)) rebuildArtboard(abId);
  });
}

// ============================================================================
// Comment Mentions, Formatting & Popover / Bottom Sheet

function renderMentionText(text) {
  const peopleNames = new Set(state.people.map((p) => (p.name || "").toLowerCase()).filter(Boolean));
  const frag = document.createDocumentFragment();
  const str = String(text ?? "");
  const re = /@([A-Za-z0-9._-]+(?: [A-Za-z0-9._-]+)?)/g;
  let last = 0;
  for (const m of str.matchAll(re)) {
    const full = m[1];
    const first = full.split(" ")[0];
    let matchText = null;
    let kind = "agent";
    if (peopleNames.has(full.toLowerCase())) {
      matchText = full;
      kind = "human";
    } else if (peopleNames.has(first.toLowerCase())) {
      matchText = first;
      kind = "human";
    } else {
      matchText = first;
      kind = "agent";
    }
    if (m.index > last) frag.appendChild(document.createTextNode(str.slice(last, m.index)));
    frag.appendChild(h("span", { class: `vw-mention ${kind}` }, `@${matchText}`));
    last = m.index + 1 + matchText.length;
  }
  if (last < str.length) frag.appendChild(document.createTextNode(str.slice(last)));
  return frag;
}

function buildComposer({ onSend, placeholder = "Reply, or @mention someone…" }) {
  const canPost = access().canComment && Boolean(state.meta?.viewer);
  if (!canPost) {
    if (!state.meta?.viewer && state.meta?.share?.allowComments) {
      return h("div", { class: "vw-guest-cta" },
        h("span", {}, "Sign in free to comment"),
        h("a", { class: "gl-btn primary sm", href: `/signin?next=${encodeURIComponent(location.pathname)}` }, "Sign in"),
      );
    }
    return null;
  }

  let picking = null;
  let activeIdx = 0;
  let busy = false;
  const pickedIds = new Map();
  const wrap = h("div", { class: "vw-compose" });
  const pickerEl = h("div", { class: "vw-picker", style: { display: "none" } });
  const ta = h("textarea", { rows: "1", placeholder });
  const sendBtn = h("button", { class: "vw-send", title: "Send (Enter)", disabled: true }, ico(ICONS.up, 13));

  const taggable = () => state.people.filter((p) => p.id !== state.meta?.viewer?.id);

  const renderPicker = () => {
    if (!picking) {
      pickerEl.style.display = "none";
      return;
    }
    const q = picking.q.toLowerCase();
    const opts = taggable().filter((p) => !q || (p.name || "").toLowerCase().includes(q) || (p.email || "").toLowerCase().includes(q));
    if (!opts.length) {
      pickerEl.style.display = "none";
      return;
    }
    pickerEl.style.display = "block";
    pickerEl.textContent = "";
    activeIdx = Math.min(activeIdx, opts.length - 1);
    opts.forEach((p, i) => {
      const btn = h("button", {
        class: `vw-picker-item ${i === activeIdx ? "act" : ""}`,
        onPointerdown: (e) => e.preventDefault(),
        onClick: () => pick(p),
      },
        avatarEl(p, "gl-av sm"),
        h("span", {}, h("b", {}, p.name), h("small", {}, p.email || p.role)),
      );
      pickerEl.appendChild(btn);
    });
  };

  const pick = (p) => {
    const v = ta.value;
    const before = v.slice(0, picking.at);
    const after = v.slice(picking.at + 1 + picking.q.length).replace(/^\s*/, "");
    ta.value = `${before}@${p.name} ${after}`;
    pickedIds.set(p.name.toLowerCase(), p.id);
    picking = null;
    sendBtn.disabled = !ta.value.trim();
    renderPicker();
    ta.focus();
  };

  const submit = async () => {
    const text = ta.value.trim();
    if (!text || busy) return;
    busy = true;
    sendBtn.disabled = true;
    const lower = text.toLowerCase();
    const mentions = new Set();
    for (const p of taggable()) {
      if (p.name && lower.includes(`@${p.name.toLowerCase()}`)) mentions.add(p.id);
    }
    for (const [nm, uid] of pickedIds) if (lower.includes(`@${nm}`)) mentions.add(uid);
    try {
      await onSend(text, [...mentions]);
      ta.value = "";
      ta.style.height = "auto";
      pickedIds.clear();
    } catch (e) {
      showToast(e.message || "Couldn't post comment");
    } finally {
      busy = false;
      sendBtn.disabled = !ta.value.trim();
    }
  };

  ta.addEventListener("input", () => {
    ta.style.height = "auto";
    ta.style.height = `${Math.min(110, ta.scrollHeight)}px`;
    sendBtn.disabled = !ta.value.trim();
    const caret = ta.selectionStart ?? ta.value.length;
    const m = /(^|\s)@([^\s@]*)$/.exec(ta.value.slice(0, caret));
    picking = m ? { at: caret - m[2].length - 1, q: m[2] } : null;
    activeIdx = 0;
    renderPicker();
  });

  ta.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (picking && pickerEl.style.display !== "none") {
      const items = pickerEl.querySelectorAll(".vw-picker-item");
      if (e.key === "ArrowDown") { e.preventDefault(); activeIdx = (activeIdx + 1) % items.length; renderPicker(); return; }
      if (e.key === "ArrowUp") { e.preventDefault(); activeIdx = (activeIdx + items.length - 1) % items.length; renderPicker(); return; }
      if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); items[activeIdx]?.click(); return; }
      if (e.key === "Escape") { e.preventDefault(); picking = null; renderPicker(); return; }
    }
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void submit();
    } else if (e.key === "Escape") {
      state.openThreadId = null;
      state.draft = null;
      state.mobileSheetMode = "closed";
      renderOverlay();
      renderMobileSheet();
    }
  });
  sendBtn.addEventListener("click", () => void submit());

  wrap.appendChild(pickerEl);
  wrap.appendChild(ta);
  wrap.appendChild(sendBtn);
  setTimeout(() => ta.focus(), 20);
  return wrap;
}

async function postNewThread(draft, text, mentions) {
  const anchor = {
    page: currentPage()?.id || state.doc.pages[0].id,
    artboard: draft.artboard,
    layer: draft.layer,
    at: draft.at,
    names: {
      [draft.artboard]: state.doc.nodes[draft.artboard]?.name || "Artboard",
      [draft.layer]: state.doc.nodes[draft.layer]?.name || "Layer",
    },
  };
  const res = await api(`/api/boards/${encodeURIComponent(BOARD_ID)}/comments`, { body: { anchor, text, mentions } });
  state.draft = null;
  if (res.thread) {
    state.threads = [...state.threads.filter((t) => t.id !== res.thread.id), res.thread];
    state.openThreadId = res.thread.id;
    if (isMobile()) state.mobileSheetMode = "thread";
  }
  renderOverlay();
  renderRightPanel();
  renderMobileSheet();
}

async function postReply(threadId, text, mentions) {
  const res = await api(`/api/boards/${encodeURIComponent(BOARD_ID)}/comments/${encodeURIComponent(threadId)}/reply`, { body: { text, mentions } });
  if (res.thread) state.threads = state.threads.map((t) => (t.id === res.thread.id ? res.thread : t));
  renderOverlay();
  renderRightPanel();
  renderMobileSheet();
}

async function toggleResolve(t) {
  try {
    const res = await api(`/api/boards/${encodeURIComponent(BOARD_ID)}/comments/${encodeURIComponent(t.id)}`, {
      method: "PATCH",
      body: { resolved: !t.resolved },
    });
    if (res.thread) state.threads = state.threads.map((x) => (x.id === res.thread.id ? res.thread : x));
    if (res.thread?.resolved) {
      state.openThreadId = null;
      if (isMobile()) state.mobileSheetMode = "closed";
    }
    renderOverlay();
    renderRightPanel();
    renderMobileSheet();
  } catch (e) {
    showToast(e.message || "Couldn't update thread");
  }
}

function buildThreadBody(t) {
  return h("div", { class: "vw-pop-msgs" },
    ...(t.messages ?? []).map((m) =>
      h("div", { class: "vw-msg" },
        h("div", { class: "vw-msg-who" },
          avatarEl({ name: m.authorName, email: m.authorEmail, image: m.authorImage, authorKind: m.authorKind }, "gl-av sm"),
          h("b", {}, m.authorName || "Member"),
          h("span", {}, ago(m.createdAt)),
        ),
        h("div", { class: "vw-msg-txt" }, renderMentionText(m.text)),
      ),
    ),
  );
}

function renderOverlay() {
  if (!overlayEl) return;
  overlayEl.textContent = "";
  const page = currentPage();
  if (!page) return;

  // Hover & Selection boxes (Inspect mode on desktop only)
  if (access().canInspect && !isMobile()) {
    if (state.hoverId && state.hoverId !== state.selId) {
      const hr = nodeScreenRect(state.hoverId);
      if (hr) overlayEl.appendChild(h("div", { class: "vw-sel-box hover", style: { left: `${hr.x}px`, top: `${hr.y}px`, width: `${hr.w}px`, height: `${hr.h}px` } }));
    }
    if (state.selId) {
      const sr = nodeScreenRect(state.selId);
      if (sr) {
        const el = nodeDom.get(state.selId);
        const w = Math.round(el?.offsetWidth || sr.w / state.view.z);
        const ht = Math.round(el?.offsetHeight || sr.h / state.view.z);
        overlayEl.appendChild(
          h("div", { class: "vw-sel-box", style: { left: `${sr.x}px`, top: `${sr.y}px`, width: `${sr.w}px`, height: `${sr.h}px` } },
            h("span", { class: "vw-sel-pill" }, `${w} × ${ht}`),
          ),
        );
      }
    }
  }

  // Live multiplayer cursors (signed-in only)
  if (access().canSeeLiveCursors) {
    const now = Date.now();
    for (const [, p] of state.peers) {
      if (p.page && p.page !== page.id) continue;
      if (now - p.at > 15_000 || typeof p.x !== "number" || typeof p.y !== "number") continue;
      // An app's cursor goes on the layer it changed, measured here: the server has no layout to measure, so
      // what it sends is the artboard's corner for a layer placed by flex or grid.
      const on = p.agent && p.layer ? nodeScreenRect(p.layer) : null;
      const sx = on ? on.x + Math.min(on.w / 2, 36 * state.view.z) : p.x * state.view.z + state.view.x;
      const sy = on ? on.y + Math.min(on.h / 2, 24 * state.view.z) : p.y * state.view.z + state.view.y;
      const color = p.color || "#ea580c";
      const cur = h("div", { class: "vw-cursor", style: { transform: `translate(${sx}px, ${sy}px)` } });
      cur.innerHTML = `<svg width="14" height="16" viewBox="0 0 16 18" fill="${color}" stroke="#fff" stroke-width="1.3"><path d="M2 1.5L14 9.5L8.5 10.6L6 16L2 1.5Z"/></svg>`;
      cur.appendChild(h("span", { class: "vw-cursor-tag", style: { background: color } }, p.name || "Viewer"));
      overlayEl.appendChild(cur);
    }
  }

  // Comment pins
  const pageThreads = state.threads.filter((t) => (!t.anchor?.page || t.anchor.page === page.id) && (!t.resolved || t.id === state.openThreadId));
  let openPinPt = null;
  for (const t of pageThreads) {
    const pt = pinScreenPoint(t.anchor);
    if (!pt) continue;
    const isOpen = t.id === state.openThreadId;
    if (isOpen) openPinPt = pt;
    overlayEl.appendChild(
      h("button", {
        class: `vw-pin ${isOpen ? "on" : ""} ${t.resolved ? "done" : ""}`,
        style: { left: `${pt.x}px`, top: `${pt.y}px` },
        onPointerdown: (e) => e.stopPropagation(),
        onClick: (e) => {
          e.stopPropagation();
          state.draft = null;
          state.openThreadId = isOpen ? null : t.id;
          if (isMobile()) state.mobileSheetMode = state.openThreadId ? "thread" : "closed";
          renderOverlay();
          renderRightPanel();
          renderMobileSheet();
        },
      }, t.resolved ? ico(ICONS.check, 11) : String(t.messages?.length || 1)),
    );
  }

  // Draft pin
  let draftPt = null;
  if (state.draft) {
    draftPt = pinScreenPoint(state.draft);
    if (draftPt) {
      overlayEl.appendChild(
        h("div", { class: "vw-pin on", style: { left: `${draftPt.x}px`, top: `${draftPt.y}px` } }, ico(ICONS.plus, 12)),
      );
    }
  }

  // Desktop floating thread popover
  if (!isMobile() && stageEl) {
    const openT = state.openThreadId ? state.threads.find((t) => t.id === state.openThreadId) : null;
    const pt = openT ? openPinPt : draftPt;
    if ((openT || state.draft) && pt) {
      const popW = 304;
      let left = pt.x + 18;
      if (left + popW > stageEl.clientWidth - 12) left = Math.max(12, pt.x - popW - 18);
      const top = Math.max(12, Math.min(pt.y - 24, stageEl.clientHeight - 360));
      const label = openT
        ? state.doc.nodes[openT.anchor?.layer]?.name || openT.anchor?.names?.[openT.anchor?.layer] || "Comment"
        : state.draft.layerName || "Comment";

      const pop = h("div", {
        class: "vw-pop",
        style: { left: `${left}px`, top: `${top}px` },
        onPointerdown: (e) => e.stopPropagation(),
        onWheel: (e) => e.stopPropagation(),
      },
        h("div", { class: "vw-pop-head" },
          h("b", {}, label),
          h("div", { style: { display: "flex", gap: "2px" } },
            openT && state.meta?.viewer && h("button", { class: "gl-icon-btn", title: openT.resolved ? "Reopen" : "Resolve", onClick: () => void toggleResolve(openT) }, ico(ICONS.check, 13)),
            h("button", { class: "gl-icon-btn", title: "Close", onClick: () => { state.openThreadId = null; state.draft = null; renderOverlay(); } }, ico(ICONS.x, 13)),
          ),
        ),
        openT ? buildThreadBody(openT) : null,
        buildComposer({
          placeholder: openT ? "Reply, or @mention someone…" : "Leave a comment, or @mention someone…",
          onSend: (text, mentions) => (openT ? postReply(openT.id, text, mentions) : postNewThread(state.draft, text, mentions)),
        }),
      );
      overlayEl.appendChild(pop);
    }
  }
}

// ============================================================================
// Left Panel, Right Panel & Mobile Sheet Rendering

function renderLeftPanel() {
  const host = document.getElementById("vw-left");
  if (!host || !state.doc) return;
  host.className = `vw-left ${state.leftOpen ? "" : "collapsed"}`;
  host.textContent = "";

  const activeVer = state.versionId ? state.versions.find((v) => v.id === state.versionId) : null;
  const canSwitchVersions = (access().canSeeAllVersions || access().canSeePublishedVersions) && state.versions.length > 0;

  host.appendChild(
    h("div", { class: "vw-left-head" },
      h("div", { class: "vw-left-top" },
        state.meta?.viewer && h("a", { class: "gl-icon-btn", href: "/boards", title: "Back to boards" }, ico(ICONS.back, 14)),
        h("span", { class: "vw-title", title: state.meta.name }, state.meta.name),
        h("button", { class: "gl-icon-btn", title: "Hide sidebar", onClick: () => { state.leftOpen = false; renderLeftPanel(); renderReopenLeft(); } }, ico(ICONS.sidebar, 14)),
      ),
      h("div", { class: `vw-sub ${state.meta?.viewer ? "" : "plain"}` },
        h("span", {}, state.meta.teamName || (state.meta.viewer && state.meta.viewer.id === state.meta.ownerId ? "My boards" : state.meta.ownerName ? `${state.meta.ownerName}’s board` : "Glassine")),
        canSwitchVersions && h("span", {}, "·"),
        canSwitchVersions && h("button", {
          class: "vw-ver-btn",
          onClick: (e) => { e.stopPropagation(); state.versionMenuOpen = !state.versionMenuOpen; renderLeftPanel(); },
        }, activeVer ? `${activeVer.label || `v${activeVer.rev}`} ▾` : "Live ▾"),
        state.versionMenuOpen && h("div", { class: "vw-ver-menu" },
          h("button", {
            class: `vw-ver-opt ${!state.versionId ? "on" : ""}`,
            onClick: () => void switchVersion(null),
          }, h("b", {}, "Live board"), h("small", {}, `Current · rev ${state.meta.rev}`)),
          ...state.versions.map((v) =>
            h("button", {
              class: `vw-ver-opt ${state.versionId === v.id ? "on" : ""}`,
              onClick: () => void switchVersion(v.id),
            }, h("b", {}, v.label || `Version ${v.rev}`), h("small", {}, `${v.published ? "Published · " : ""}${ago(v.createdAt)}`)),
          ),
        ),
      ),
    ),
  );

  // Pages
  const pagesSec = h("div", { class: "vw-sec" }, h("span", { class: "vw-sec-lbl" }, "Pages"));
  for (const p of state.doc.pages ?? []) {
    const on = p.id === currentPage()?.id;
    pagesSec.appendChild(
      h("button", {
        class: `vw-page-row ${on ? "on" : ""}`,
        onClick: () => {
          state.pageId = p.id;
          state.selId = null;
          state.openThreadId = null;
          state.draft = null;
          buildWorld();
          fitCanvas();
          renderLeftPanel();
          renderRightPanel();
          renderMobileHeader();
        },
      }, h("span", { style: { flex: 1 } }, p.name), on && ico(ICONS.check, 12)),
    );
  }
  host.appendChild(pagesSec);

  // Layers tree
  const layersSec = h("div", { class: "vw-sec grow" }, h("span", { class: "vw-sec-lbl" }, "Layers"));
  const page = currentPage();
  // What's selected has its parents opened, so it shows.
  for (let p = state.doc.nodes?.[state.selId]?.parent; p; p = state.doc.nodes?.[p]?.parent) state.openLayers.add(p);
  const walk = (id, depth) => {
    const n = state.doc.nodes?.[id];
    if (!n || n.hidden) return;
    const kids = Array.isArray(n.children) ? n.children.filter((c) => state.doc.nodes?.[c] && !state.doc.nodes[c].hidden) : [];
    const open = state.openLayers.has(id);
    const glyph = depth === 0 ? "#" : n.type === "text" ? "T" : n.type === "image" ? "▣" : n.type === "svg" || n.type === "vector" ? "◇" : "▤";
    layersSec.appendChild(
      h("div", {
        class: `vw-layer-row ${depth === 0 ? "root" : ""} ${state.selId === id ? "on" : ""}`,
        "data-id": id,
        style: { paddingLeft: `${4 + depth * 12}px` },
        role: "button",
        onClick: () => {
          if (!access().canInspect) return;
          state.selId = id;
          if (state.rightTab === "comments") state.rightTab = "inspect";
          renderLeftPanel();
          renderRightPanel();
          renderOverlay();
        },
      },
        kids.length
          ? h("button", { class: `tw ${open ? "open" : ""}`, title: open ? "Close" : "Open", onClick: (e) => { e.stopPropagation(); open ? state.openLayers.delete(id) : state.openLayers.add(id); renderLeftPanel(); } }, ico(ICONS.chevron, 10))
          : h("span", { class: "tw" }),
        h("span", { class: "k" }, glyph),
        h("span", { class: "nm" }, n.name || n.type),
      ),
    );
    if (open) for (const c of kids) walk(c, depth + 1);
  };
  for (const abId of page?.children ?? []) walk(abId, 0);
  host.appendChild(layersSec);
}

function renderReopenLeft() {
  const el = document.getElementById("vw-reopen-left");
  if (!el) return;
  el.style.display = state.leftOpen ? "none" : "flex";
}

let protoOverlayEl = null;
let protoPlayer = null;

function closeProtoPlayer() {
  if (protoPlayer) {
    protoPlayer.destroy();
    protoPlayer = null;
  }
  if (protoOverlayEl) {
    protoOverlayEl.remove();
    protoOverlayEl = null;
  }
}

async function openProtoPlayer(preferredId) {
  if (!state.doc) return;
  closeProtoPlayer();
  const [mod, core] = await Promise.all([import("./board-proto-player.js"), import("./board-html.js")]);
  const doc = boardOf(state.doc);
  const startId = mod.resolveStartScreen(doc, preferredId ?? state.selId, state.pageId);

  const backBtn = h("button", { class: "vw-pd-btn", title: "Back (←)", "aria-label": "Back", onClick: () => protoPlayer?.back() }, ico(ICONS.back, 15));
  const fwdBtn = h("button", { class: "vw-pd-btn", title: "Forward (→)", "aria-label": "Forward", onClick: () => protoPlayer?.forward() }, ico(ICONS.chevron, 15));
  const screenSel = h("select", { "aria-label": "Current screen", onChange: (e) => protoPlayer?.go(e.target.value, { transition: "dissolve", duration: 180 }) });
  const screenWrap = h("label", { class: "vw-play-pick", title: "Switch screen" }, screenSel, ico(ICONS.down, 11));
  const idxEl = h("span", { class: "vw-play-idx", style: { display: "none" } }, "");
  const ovPill = h("span", { class: "vw-play-badge", style: { display: "none" } }, h("i"), "Overlay");

  const scaleBtns = new Map();
  const scaleSeg = h("div", { class: "vw-pd-seg", role: "group", "aria-label": "Scale mode" },
    ...[["fit", "Fit"], ["width", "Width"], ["actual", "100%"]].map(([id, label]) => {
      const btn = h("button", { onClick: () => protoPlayer?.setScaleMode(id) }, label);
      scaleBtns.set(id, btn);
      return btn;
    }),
  );
  const pctEl = h("span", { class: "vw-pd-pct" }, "100%");

  let hotspotsOn = true;
  const hintsBtn = h("button", {
    class: "vw-pd-btn vw-pd-hint on",
    title: "Hotspot hints (press H to flash)",
    "aria-label": "Toggle hotspot hints",
    onClick: () => {
      hotspotsOn = !hotspotsOn;
      protoPlayer?.setShowHotspots(hotspotsOn);
      if (hotspotsOn) protoPlayer?.flashHotspots();
    },
  }, ico(ICONS.bolt, 14));
  const restartBtn = h("button", { class: "vw-pd-btn", title: "Restart (R)", "aria-label": "Restart", onClick: () => protoPlayer?.reset() }, ico(ICONS.rotate, 14));
  const doneBtn = h("button", { class: "gl-btn sm vw-play-done", title: "Close (Esc)", onClick: closeProtoPlayer }, "Done", h("span", { class: "vw-kbd" }, "Esc"));

  const stageHost = h("div", { class: "vw-play-stage" });
  const topBar = h("header", { class: "vw-play-top" },
    h("div", { class: "vw-play-crumb" },
      h("img", { class: "vw-play-mark", src: "/web/icon.svg", alt: "" }),
      h("span", { class: "vw-play-board" }, state.meta?.name || "Board"),
      h("span", { class: "vw-play-sep" }, "/"),
      screenWrap,
      idxEl,
      ovPill,
    ),
    h("span", { style: { flex: 1 } }),
    doneBtn,
  );
  const dock = h("div", { class: "vw-play-dock", role: "toolbar", "aria-label": "Prototype controls" },
    backBtn,
    fwdBtn,
    h("span", { class: "vw-pd-sep" }),
    scaleSeg,
    pctEl,
    h("span", { class: "vw-pd-sep vw-pd-scale-sep" }),
    hintsBtn,
    restartBtn,
  );
  const bodyWrap = h("div", { class: "vw-play-body" }, stageHost, dock);
  protoOverlayEl = h("div", { class: "vw-play-ov", role: "dialog", "aria-modal": "true", "aria-label": "Interactive prototype" }, topBar, bodyWrap);
  document.body.appendChild(protoOverlayEl);

  const onKey = (e) => {
    if (!protoOverlayEl) return;
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      if (!protoPlayer?.closeTopOverlay()) closeProtoPlayer();
      return;
    }
    if (e.target.closest("input,textarea,select")) return;
    if ((e.key === "r" || e.key === "R") && !e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); protoPlayer?.reset(); }
    else if ((e.key === "h" || e.key === "H") && !e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); protoPlayer?.flashHotspots(); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); protoPlayer?.back(); }
    else if (e.key === "ArrowRight") { e.preventDefault(); protoPlayer?.forward(); }
  };
  window.addEventListener("keydown", onKey, true);
  const origRemove = protoOverlayEl.remove.bind(protoOverlayEl);
  protoOverlayEl.remove = () => {
    window.removeEventListener("keydown", onKey, true);
    origRemove();
  };

  let lastScreenSig = "";
  protoPlayer = mod.createProtoPlayer({
    host: stageHost,
    board: doc,
    startId,
    src: (s) => rewriteAssetUrl(s, BOARD_ID),
    scaleMode: "fit",
    showHotspots: true,
    padding: isMobile() ? { top: 8, right: 0, bottom: 68, left: 0 } : { top: 20, right: 32, bottom: 72, left: 32 },
    core,
    sanitize: cleanTree,
    ensureRuntimes: (el, opts) => playLayers(el, opts),
    onState: (st) => {
      backBtn.disabled = !st.canBack && !st.overlayCount;
      fwdBtn.disabled = !st.canForward;
      ovPill.style.display = st.overlayCount > 0 ? "" : "none";
      pctEl.textContent = `${Math.round((st.scale || 1) * 100)}%`;
      hotspotsOn = st.showHotspots;
      hintsBtn.classList.toggle("on", st.showHotspots);
      for (const [id, btn] of scaleBtns) btn.classList.toggle("on", st.scaleMode === id);
      const flat = st.screens.flatMap((g) => g.items);
      screenWrap.style.display = flat.length ? "" : "none";
      const curIdx = flat.findIndex((x) => x.id === st.currentId);
      idxEl.style.display = flat.length > 1 && curIdx >= 0 ? "" : "none";
      if (flat.length > 1 && curIdx >= 0) idxEl.textContent = `${curIdx + 1} / ${flat.length}`;
      const sig = flat.map((x) => `${x.id}:${x.name}`).join("|");
      if (sig !== lastScreenSig) {
        lastScreenSig = sig;
        screenSel.textContent = "";
        if (st.screens.length > 1) {
          for (const g of st.screens) {
            const og = h("optgroup", { label: g.pageName });
            for (const it of g.items) og.appendChild(h("option", { value: it.id }, it.name));
            screenSel.appendChild(og);
          }
        } else {
          for (const it of flat) screenSel.appendChild(h("option", { value: it.id }, it.name));
        }
      }
      if (st.currentId) screenSel.value = st.currentId;
    },
  });
}

/** With no right panel (a view-only link), the way in still shows: Play, Sign in, or Open app. */
function renderCorner(show) {
  let el = document.getElementById("vw-corner");
  if (!show) return void el?.remove();
  if (!el) {
    el = h("div", { id: "vw-corner", class: "vw-corner" });
    document.querySelector(".vw")?.appendChild(el);
  }
  el.textContent = "";
  if (currentPage()?.children?.length) {
    el.appendChild(h("button", { class: "gl-btn sm vw-play-btn", title: "Play interactive prototype (⇧Space)", onClick: () => void openProtoPlayer() }, ico(ICONS.play, 11), "Play"));
  }
  el.appendChild(
    state.meta.viewer
      ? h("a", { class: "gl-btn primary sm", href: `glassine://board/${encodeURIComponent(BOARD_ID)}` }, "Open app", ico(ICONS.out, 10))
      : h("a", { class: "gl-btn primary sm", href: `/signin?next=${encodeURIComponent(location.pathname)}` }, "Sign in"),
  );
}

function renderRightPanel() {
  const host = document.getElementById("vw-right");
  if (!host || !state.doc) return;
  const a = access();
  // Hide right panel cleanly on pure view-only Free links (zero clutter!).
  if (!a.canInspect && !a.canComment && !state.threads.length) {
    host.style.display = "none";
    renderCorner(true);
    return;
  }
  renderCorner(false);
  host.style.display = "flex";
  host.textContent = "";

  const openThreads = state.threads.filter((t) => !t.resolved);

  // Top row: Live avatars + Open app / Sign in CTA
  const avatars = h("div", { class: "vw-avatars" });
  if (state.meta.viewer) avatars.appendChild(avatarEl(state.meta.viewer));
  for (const [, p] of state.peers) {
    if (avatars.children.length >= 4) break;
    avatars.appendChild(peerAvatar(p));
  }

  host.appendChild(
    h("div", { class: "vw-right-top" },
      avatars,
      h("span", { style: { flex: 1 } }),
      currentPage()?.children?.length > 0 && h("button", { class: "gl-btn sm vw-play-btn", title: "Play interactive prototype (⇧Space)", onClick: () => void openProtoPlayer() }, ico(ICONS.play, 11), "Play"),
      state.meta.viewer
        ? h("a", { class: "gl-btn primary sm", href: `glassine://board/${encodeURIComponent(BOARD_ID)}` }, "Open app", ico(ICONS.out, 10))
        : h("a", { class: "gl-btn primary sm", href: `/signin?next=${encodeURIComponent(location.pathname)}` }, "Sign in"),
    ),
  );

  // Tabs row: Inspect | Code | Comments  +  Zoom %
  const tabs = h("div", { class: "vw-right-tabs" });
  if (a.canInspect) {
    tabs.appendChild(h("button", { class: `vw-rtab ${state.rightTab === "inspect" ? "on" : ""}`, onClick: () => { state.rightTab = "inspect"; renderRightPanel(); } }, "Inspect"));
    tabs.appendChild(h("button", { class: `vw-rtab ${state.rightTab === "code" ? "on" : ""}`, onClick: () => { state.rightTab = "code"; renderRightPanel(); } }, "Code"));
  }
  if (a.canComment || state.threads.length > 0) {
    tabs.appendChild(
      h("button", { class: `vw-rtab ${state.rightTab === "comments" ? "on" : ""}`, onClick: () => { state.rightTab = "comments"; renderRightPanel(); } },
        "Comments", openThreads.length > 0 && h("span", { class: "n" }, String(openThreads.length)),
      ),
    );
  }
  tabs.appendChild(h("button", { id: "vw-zoom-btn", class: "vw-zoom-btn", title: "Fit to screen", onClick: fitCanvas }, `${Math.round(state.view.z * 100)}% ▾`));
  host.appendChild(tabs);

  const body = h("div", { class: "vw-right-body" });

  if (state.rightTab === "comments") {
    if (!state.threads.length) {
      body.appendChild(
        h("div", { class: "vw-empty-panel" },
          h("b", {}, "No comments yet"),
          h("span", {}, a.canComment ? "Select the comment tool (C) and click any layer to pin feedback." : "Sign in to join the conversation."),
        ),
      );
    } else {
      const list = h("div", { class: "vw-crows" });
      for (const t of [...state.threads].sort((x, y) => String(y.updatedAt || "").localeCompare(String(x.updatedAt || "")))) {
        const first = t.messages?.[0];
        if (!first) continue;
        const lbl = state.doc.nodes[t.anchor?.layer]?.name || t.anchor?.names?.[t.anchor?.layer] || "Layer";
        list.appendChild(
          h("button", {
            class: `vw-crow ${state.openThreadId === t.id ? "on" : ""}`,
            onClick: () => {
              if (t.anchor?.page && t.anchor.page !== currentPage()?.id) {
                state.pageId = t.anchor.page;
                buildWorld();
                fitCanvas();
              }
              state.openThreadId = t.id;
              renderOverlay();
              renderRightPanel();
            },
          },
            avatarEl({ name: first.authorName, email: first.authorEmail, image: first.authorImage, authorKind: first.authorKind }, "gl-av sm"),
            h("div", { class: "vw-crow-body" },
              h("div", { class: "vw-crow-top" }, h("b", {}, lbl), h("span", {}, t.resolved ? "Resolved" : ago(t.updatedAt))),
              h("span", { class: "vw-crow-txt" }, first.text),
            ),
          ),
        );
      }
      body.appendChild(list);
    }
    host.appendChild(body);
    return;
  }

  // Inspect or Code tab
  const node = state.selId ? state.doc.nodes?.[state.selId] : null;
  if (!node) {
    body.appendChild(
      h("div", { class: "vw-empty-panel" },
        h("b", {}, "Select a layer to inspect"),
        h("span", {}, "Click any element on the canvas or in the Layers tree to inspect layout, colors, and CSS."),
      ),
    );
    host.appendChild(body);
    return;
  }

  const st = node.style || {};
  const domEl = nodeDom.get(node.id);
  const wVal = st.width || (domEl ? `${Math.round(domEl.offsetWidth)}px` : "Hug");
  const hVal = st.height || (domEl ? `${Math.round(domEl.offsetHeight)}px` : "Hug");
  const cssText = formatNodeCss(node);
  const htmlCode = tidyHtml(formatNodeHtml(state.doc, node.id));
  const htmlText = codeText(htmlCode);
  const code = (pieces) => {
    const pre = h("pre", { class: "vw-code cv", tabindex: "0" });
    pre.innerHTML = codeMarkup(pieces);
    return pre;
  };

  const copy = async (txt, label) => {
    await navigator.clipboard.writeText(txt).catch(() => {});
    showToast(`${label} copied`);
  };

  body.appendChild(
    h("div", { class: "vw-prop-sec" },
      h("div", { class: "vw-prop-head" },
        h("b", { style: { fontSize: "12.5px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, node.name || node.type),
        h("button", { class: "gl-btn sm", onClick: () => void copy(state.rightTab === "code" ? htmlText : cssText, state.rightTab === "code" ? "HTML" : "CSS") }, state.rightTab === "code" ? "Copy HTML" : "Copy CSS"),
      ),
    ),
  );

  if (state.rightTab === "code") {
    body.appendChild(
      h("div", { class: "vw-prop-sec", style: { borderBottom: 0 } },
        h("span", { class: "vw-prop-lbl" }, "HTML"),
        code(htmlCode),
      ),
    );
  } else {
    body.appendChild(
      h("div", { class: "vw-prop-sec" },
        h("span", { class: "vw-prop-lbl" }, "Layout"),
        h("div", { class: "vw-prop-grid" },
          h("div", { class: "vw-prop-box" }, h("span", {}, "W"), h("b", {}, wVal)),
          h("div", { class: "vw-prop-box" }, h("span", {}, "H"), h("b", {}, hVal)),
          st.gap && h("div", { class: "vw-prop-box" }, h("span", {}, "Gap"), h("b", {}, st.gap)),
          st.padding && h("div", { class: "vw-prop-box" }, h("span", {}, "Pad"), h("b", {}, st.padding)),
        ),
      ),
    );

    body.appendChild(
      h("div", { class: "vw-prop-sec" },
        h("span", { class: "vw-prop-lbl" }, "Appearance"),
        h("div", { class: "vw-prop-grid" },
          h("div", { class: "vw-prop-box" }, h("span", {}, "Opacity"), h("b", {}, st.opacity != null ? `${Math.round(Number(st.opacity) * 100)}%` : "100%")),
          h("div", { class: "vw-prop-box" }, h("span", {}, "Radius"), h("b", {}, st.borderRadius || "0")),
        ),
      ),
    );

    for (const [label, value] of [["Fill", st.backgroundColor || st.background], ["Color", st.color]]) {
      if (!value) continue;
      // (The swatch is in the board's scope, so a token shows as its colour.)
      const swatch = h("span", { class: "vw-swatch gl-board-scope", "data-board": BOARD_ID });
      swatch.style.background = value;
      body.appendChild(
        h("div", { class: "vw-prop-sec" },
          h("span", { class: "vw-prop-lbl" }, label),
          h("button", {
            class: "vw-prop-box",
            style: { border: 0, width: "100%", textAlign: "left" },
            title: "Click to copy",
            onClick: () => void copy(value, value),
          },
            swatch,
            h("b", { style: { fontFamily: "var(--mono)", fontSize: "11.5px" } }, value),
          ),
        ),
      );
    }

    body.appendChild(
      h("div", { class: "vw-prop-sec", style: { borderBottom: 0 } },
        h("span", { class: "vw-prop-lbl" }, "CSS"),
        code(tidyCss(cssText)),
      ),
    );
  }

  // Owner-gated Export section
  if (a.canExport) {
    body.appendChild(
      h("div", { class: "vw-export-foot" },
        h("span", { class: "vw-prop-lbl" }, "Export"),
        h("div", { class: "vw-prop-grid" },
          h("button", { class: "gl-btn sm", disabled: Boolean(exporting), onClick: () => void runExport(node.id, "png") }, exporting === "png" ? "Saving…" : "PNG 2×"),
          h("button", { class: "gl-btn sm", disabled: Boolean(exporting), onClick: () => void runExport(node.id, "svg") }, exporting === "svg" ? "Saving…" : "SVG"),
        ),
      ),
    );
  }

  host.appendChild(body);
}

let exporting = null;

/** Save the selected layer as a file. The buttons wait until it's done: a long page takes a few seconds. */
async function runExport(id, format) {
  if (exporting) return;
  exporting = format;
  renderRightPanel();
  try {
    const { exportLayer } = await import("./export.js");
    const r = await exportLayer(state.doc, BOARD_ID, id, format);
    showToast(r.missing ? `Saved ${r.file}, without ${r.missing} picture${r.missing === 1 ? "" : "s"} that couldn't be read` : `Saved ${r.file}`);
  } catch (e) {
    console.error(e);
    showToast(`Couldn't save it: ${e?.message ?? e}`);
  } finally {
    exporting = null;
    renderRightPanel();
  }
}

function renderDock() {
  const host = document.getElementById("vw-dock");
  if (!host) return;
  host.textContent = "";
  const a = access();
  const tools = [];
  if (a.canInspect) tools.push({ id: "inspect", icon: ICONS.pointer, title: "Inspect (I)" });
  tools.push({ id: "hand", icon: ICONS.hand, title: "Hand / Pan (H)" });
  if (a.canComment || state.meta?.share?.allowComments) tools.push({ id: "comment", icon: ICONS.comment, title: "Comment (C)" });

  for (const t of tools) {
    host.appendChild(
      h("button", {
        class: state.tool === t.id ? "on" : "",
        title: t.title,
        onClick: () => {
          state.tool = t.id;
          syncStageClass();
          renderDock();
        },
      }, ico(t.icon, 15)),
    );
  }
}

function syncStageClass() {
  if (!stageEl) return;
  stageEl.className = `vw-stage mode-${state.tool}`;
}

function renderMobileHeader() {
  const host = document.getElementById("vw-mob-head");
  if (!host || !state.meta) return;
  host.textContent = "";
  const page = currentPage();
  const activeVer = state.versionId ? state.versions.find((v) => v.id === state.versionId) : null;
  host.appendChild(state.meta.viewer ? h("a", { class: "gl-icon-btn", href: "/boards" }, ico(ICONS.back, 16)) : h("span", { style: { width: "4px" } }));
  host.appendChild(
    h("div", { class: "vw-mob-title" },
      h("b", {}, state.meta.name),
      h("button", {
        class: "vw-mob-sub",
        onClick: () => {
          state.mobileSheetMode = state.mobileSheetMode === "pages" ? "closed" : "pages";
          renderMobileSheet();
        },
      },
        h("span", {}, page?.name || "Page 1"),
        (state.versions.length > 0 || state.doc.pages.length > 1) && h("span", { class: "ver" }, activeVer ? `· ${activeVer.label || `v${activeVer.rev}`} ▾` : "· Live ▾"),
      ),
    ),
  );
  if (page?.children?.length) {
    host.appendChild(h("button", { class: "gl-btn sm vw-play-btn", "aria-label": "Play prototype", onClick: () => void openProtoPlayer() }, ico(ICONS.play, 11), "Play"));
  }
  host.appendChild(
    state.meta.viewer
      ? avatarEl(state.meta.viewer)
      : h("a", { class: "gl-btn primary sm", href: `/signin?next=${encodeURIComponent(location.pathname)}` }, "Sign in"),
  );
}

function renderMobileSheet() {
  const sheet = document.getElementById("vw-mob-sheet");
  const fab = document.getElementById("vw-mob-fab");
  if (!sheet) return;

  const canCommentOrGuest = access().canComment || state.meta?.share?.allowComments;
  if (fab) {
    fab.className = `vw-mob-fab ${!canCommentOrGuest || state.mobileSheetMode !== "closed" ? "hidden" : ""}`;
  }

  if (state.mobileSheetMode === "closed") {
    sheet.className = "vw-mob-sheet hidden";
    sheet.textContent = "";
    return;
  }

  sheet.className = "vw-mob-sheet";
  sheet.textContent = "";
  sheet.appendChild(h("div", { class: "vw-mob-handle", onClick: () => { state.mobileSheetMode = "closed"; state.openThreadId = null; state.draft = null; renderMobileSheet(); renderOverlay(); } }, h("i")));

  if (state.mobileSheetMode === "pages") {
    sheet.appendChild(
      h("div", { class: "vw-pop-head" },
        h("b", {}, "Pages & Versions"),
        h("button", { class: "gl-icon-btn", onClick: () => { state.mobileSheetMode = "closed"; renderMobileSheet(); } }, ico(ICONS.x, 14)),
      ),
    );
    const body = h("div", { class: "vw-pop-msgs" });
    for (const p of state.doc.pages ?? []) {
      body.appendChild(
        h("button", {
          class: `vw-page-row ${p.id === currentPage()?.id ? "on" : ""}`,
          onClick: () => {
            state.pageId = p.id;
            state.mobileSheetMode = "closed";
            buildWorld();
            fitCanvas();
            renderMobileHeader();
            renderMobileSheet();
          },
        }, h("span", { style: { flex: 1 } }, p.name), p.id === currentPage()?.id && ico(ICONS.check, 12)),
      );
    }
    if (state.versions.length) {
      body.appendChild(h("div", { class: "vw-sec-lbl", style: { paddingTop: "10px" } }, "Published versions"));
      body.appendChild(
        h("button", { class: `vw-page-row ${!state.versionId ? "on" : ""}`, onClick: () => { state.mobileSheetMode = "closed"; void switchVersion(null); } }, "Live board"),
      );
      for (const v of state.versions) {
        body.appendChild(
          h("button", { class: `vw-page-row ${state.versionId === v.id ? "on" : ""}`, onClick: () => { state.mobileSheetMode = "closed"; void switchVersion(v.id); } }, v.label || `Version ${v.rev}`),
        );
      }
    }
    sheet.appendChild(body);
    return;
  }

  const openT = state.openThreadId ? state.threads.find((t) => t.id === state.openThreadId) : null;
  const label = openT
    ? state.doc.nodes[openT.anchor?.layer]?.name || openT.anchor?.names?.[openT.anchor?.layer] || "Comment"
    : state.draft?.layerName || "New comment";

  sheet.appendChild(
    h("div", { class: "vw-pop-head" },
      h("div", { style: { display: "flex", alignItems: "center", gap: "8px", minWidth: 0 } },
        h("b", {}, label),
        openT && h("span", { style: { fontSize: "11.5px", color: "var(--text-3)" } }, `${openT.messages?.length || 1} message${openT.messages?.length === 1 ? "" : "s"}`),
      ),
      h("div", { style: { display: "flex", gap: "4px" } },
        openT && state.meta?.viewer && h("button", { class: "gl-icon-btn", onClick: () => void toggleResolve(openT) }, ico(ICONS.check, 14)),
        h("button", { class: "gl-icon-btn", onClick: () => { state.mobileSheetMode = "closed"; state.openThreadId = null; state.draft = null; renderMobileSheet(); renderOverlay(); } }, ico(ICONS.x, 14)),
      ),
    ),
  );
  if (openT) sheet.appendChild(buildThreadBody(openT));
  const comp = buildComposer({
    placeholder: openT ? "Reply…" : "Write a comment…",
    onSend: (text, mentions) => (openT ? postReply(openT.id, text, mentions) : postNewThread(state.draft, text, mentions)),
  });
  if (comp) sheet.appendChild(comp);
}

async function switchVersion(versionId) {
  state.versionMenuOpen = false;
  if (!versionId) {
    state.versionId = null;
    state.doc = state.liveDoc;
    if (!state.doc.pages.some((p) => p.id === state.pageId)) state.pageId = state.doc.pages[0]?.id ?? null;
    buildWorld();
    renderLeftPanel();
    renderRightPanel();
    renderMobileHeader();
    renderVersionBanner();
    return;
  }
  try {
    const res = await api(`/api/boards/${encodeURIComponent(BOARD_ID)}/versions/${encodeURIComponent(versionId)}`);
    state.versionId = versionId;
    state.doc = res.board;
    if (!state.doc.pages.some((p) => p.id === state.pageId)) state.pageId = state.doc.pages[0]?.id ?? null;
    buildWorld();
    renderLeftPanel();
    renderRightPanel();
    renderMobileHeader();
    renderVersionBanner();
  } catch (e) {
    showToast(e.message || "Couldn't load version");
  }
}

function renderVersionBanner() {
  const el = document.getElementById("vw-ver-banner");
  if (!el) return;
  if (!state.versionId) {
    el.style.display = "none";
    el.textContent = "";
    return;
  }
  const v = state.versions.find((x) => x.id === state.versionId);
  el.style.display = "flex";
  el.textContent = "";
  el.appendChild(h("i"));
  el.appendChild(h("span", {}, `Viewing ${v?.label || `Version ${v?.rev ?? ""}`}`));
  el.appendChild(h("button", { class: "gl-btn sm", onClick: () => void switchVersion(null) }, "Back to live"));
}

// ============================================================================
// Pointer + Touch Pan / Pinch-Zoom + Layer Picking

function wireStageInteractions() {
  let drag = null;
  let pointers = new Map();
  let pinch = null;
  let spaceDown = false;
  let lastPresenceAt = 0;

  window.addEventListener("keydown", (e) => {
    if (protoOverlayEl) return;
    if (e.target.closest("input,textarea")) return;
    if (e.shiftKey && e.code === "Space" && currentPage()?.children?.length) { e.preventDefault(); void openProtoPlayer(); return; }
    if (e.code === "Space") { spaceDown = true; stageEl.classList.add("panning"); }
    if (e.key === "h" || e.key === "H") { state.tool = "hand"; syncStageClass(); renderDock(); }
    if ((e.key === "i" || e.key === "I" || e.key === "v" || e.key === "V") && access().canInspect) { state.tool = "inspect"; syncStageClass(); renderDock(); }
    if ((e.key === "c" || e.key === "C") && (access().canComment || state.meta?.share?.allowComments)) { state.tool = "comment"; syncStageClass(); renderDock(); }
    if (e.key === "1" && e.shiftKey) fitCanvas();
    if (e.key === "Escape") { state.openThreadId = null; state.draft = null; state.selId = null; renderOverlay(); renderRightPanel(); }
  });
  window.addEventListener("keyup", (e) => {
    if (e.code === "Space") { spaceDown = false; stageEl.classList.remove("panning"); }
  });

  stageEl.addEventListener("wheel", (e) => {
    e.preventDefault();
    const sr = stageEl.getBoundingClientRect();
    const mx = e.clientX - sr.left;
    const my = e.clientY - sr.top;
    if (e.ctrlKey || e.metaKey) {
      const factor = Math.exp(-e.deltaY * 0.004);
      const nz = Math.min(6, Math.max(0.02, state.view.z * factor));
      const wx = (mx - state.view.x) / state.view.z;
      const wy = (my - state.view.y) / state.view.z;
      state.view = { z: nz, x: mx - wx * nz, y: my - wy * nz };
    } else {
      state.view.x -= e.deltaX;
      state.view.y -= e.deltaY;
    }
    applyTransform();
  }, { passive: false });

  const hitNodeAt = (clientX, clientY) => {
    const at = () => document.elementFromPoint(clientX, clientY)?.closest?.("[data-node-id]")?.dataset.nodeId || null;
    // Zoomed far out, an artboard shows as a picture: its layers are brought back to find the one here.
    const box = document.elementFromPoint(clientX, clientY)?.closest?.(".vw-artboard-box.lod");
    if (!box) return at();
    box.classList.remove("lod");
    const id = at();
    box.classList.add("lod");
    return id;
  };

  stageEl.addEventListener("pointerdown", (e) => {
    if (e.target.closest(".vw-pop,.vw-pin,.vw-dock,.vw-ver-banner,.vw-reopen-left")) return;
    stageEl.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const sr = stageEl.getBoundingClientRect();
      pinch = {
        dist: Math.hypot(a.x - b.x, a.y - b.y) || 1,
        midX: (a.x + b.x) / 2 - sr.left,
        midY: (a.y + b.y) / 2 - sr.top,
        v0: { ...state.view },
      };
      drag = null;
      return;
    }

    const willPan = spaceDown || e.button === 1 || state.tool === "hand" || isMobile();
    drag = {
      x0: e.clientX,
      y0: e.clientY,
      vx0: state.view.x,
      vy0: state.view.y,
      pan: willPan,
      moved: false,
    };
    if (willPan) stageEl.classList.add("panning");
  });

  stageEl.addEventListener("pointermove", (e) => {
    if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    // Broadcast live cursor to signed-in room
    if (ws && ws.readyState === WebSocket.OPEN && access().canSeeLiveCursors && Date.now() - lastPresenceAt > 60) {
      lastPresenceAt = Date.now();
      const sr = stageEl.getBoundingClientRect();
      ws.send(JSON.stringify({
        t: "presence",
        p: {
          page: currentPage()?.id,
          cursor: {
            x: Math.round((e.clientX - sr.left - state.view.x) / state.view.z),
            y: Math.round((e.clientY - sr.top - state.view.y) / state.view.z),
          },
        },
      }));
    }

    if (pinch && pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      const sr = stageEl.getBoundingClientRect();
      const midX = (a.x + b.x) / 2 - sr.left;
      const midY = (a.y + b.y) / 2 - sr.top;
      const nz = Math.min(6, Math.max(0.08, pinch.v0.z * (dist / pinch.dist)));
      const wx = (pinch.midX - pinch.v0.x) / pinch.v0.z;
      const wy = (pinch.midY - pinch.v0.y) / pinch.v0.z;
      state.view = { z: nz, x: midX - wx * nz, y: midY - wy * nz };
      applyTransform();
      return;
    }

    if (drag) {
      const dx = e.clientX - drag.x0;
      const dy = e.clientY - drag.y0;
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) drag.moved = true;
      if (drag.pan) {
        state.view.x = drag.vx0 + dx;
        state.view.y = drag.vy0 + dy;
        applyTransform();
      }
      return;
    }

    if (state.tool === "inspect" && access().canInspect && !isMobile()) {
      const nid = hitNodeAt(e.clientX, e.clientY);
      if (nid !== state.hoverId) {
        state.hoverId = nid;
        renderOverlay();
      }
    }
  });

  const endPointer = (e) => {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = null;
    stageEl.classList.remove("panning");
    if (!drag) return;
    const wasMoved = drag.moved;
    drag = null;
    if (wasMoved) return;

    const nid = hitNodeAt(e.clientX, e.clientY);
    if (state.tool === "comment" && nid) {
      const ab = rootOf(nid);
      const r = nodeScreenRect(nid);
      const sr = stageEl.getBoundingClientRect();
      const at = r && r.w > 0 && r.h > 0
        ? { x: Math.min(1, Math.max(0, (e.clientX - sr.left - r.x) / r.w)), y: Math.min(1, Math.max(0, (e.clientY - sr.top - r.y) / r.h)) }
        : { x: 0.5, y: 0.5 };
      state.openThreadId = null;
      state.draft = { artboard: ab, layer: nid, at, layerName: state.doc.nodes[nid]?.name || "Layer" };
      if (isMobile()) state.mobileSheetMode = "draft";
      renderOverlay();
      renderMobileSheet();
      return;
    }
    if (state.tool === "inspect" && access().canInspect) {
      state.selId = nid;
      if (nid && state.rightTab === "comments") state.rightTab = "inspect";
      renderLeftPanel();
      renderRightPanel();
      renderOverlay();
    }
  };

  stageEl.addEventListener("pointerup", endPointer);
  stageEl.addEventListener("pointercancel", endPointer);
}

// ============================================================================
// Live WebSocket Sync (signed-in viewers: incremental ops, comments, cursors)

let reconnectAttempt = 0;
let reconnectTimer = null;

async function reloadLiveBoard() {
  try {
    const fresh = await api(`/api/boards/${encodeURIComponent(BOARD_ID)}`);
    state.liveDoc = fresh.doc;
    state.meta.rev = fresh.rev;
    state.meta.name = fresh.name;
    if (!state.versionId) {
      state.doc = fresh.doc;
      if (!state.doc.pages?.some((p) => p.id === state.pageId)) state.pageId = state.doc.pages?.[0]?.id ?? null;
      buildWorld();
      renderLeftPanel();
      renderRightPanel();
      renderMobileHeader();
    }
  } catch {}
}

let fontsTimer = null;

function applyLiveOps(ops, rev) {
  const res = applyBoardOps(state.liveDoc, ops);
  if (!res.ok) {
    void reloadLiveBoard();
    return;
  }
  state.liveDoc = res.doc;
  if (typeof rev === "number") state.meta.rev = Math.max(state.meta.rev ?? 0, rev);
  if (res.nameChanged) state.meta.name = res.doc.name || state.meta.name;

  // When viewing a historical published version, keep liveDoc updated silently without disturbing the canvas.
  if (state.versionId) return;

  const wasEmpty = !currentPage()?.children?.length;
  state.doc = res.doc;
  inPicture = new WeakMap();
  if (!state.doc.pages?.some((p) => p.id === state.pageId)) {
    state.pageId = state.doc.pages?.[0]?.id ?? null;
    res.rebuildPage = true;
    res.leftChanged = true;
  }
  if (state.selId && !state.doc.nodes?.[state.selId]) state.selId = null;

  if (res.headChanged) applyBoardHead(state.doc, BOARD_ID);

  if (res.rebuildPage) {
    buildWorld();
  } else {
    const page = currentPage();
    const onPage = new Set(page?.children ?? []);
    const rebuilt = new Set();
    for (const abId of res.dirtyArtboards) {
      if (!onPage.has(abId)) continue;
      rebuildArtboard(abId);
      rebuilt.add(abId);
    }
    for (const nid of res.patchedNodes) {
      const abId = rootOf(nid);
      if (!onPage.has(abId) || rebuilt.has(abId)) continue;
      const node = state.doc.nodes?.[nid];
      const el = nodeDom.get(nid);
      if (!node || !el) {
        rebuildArtboard(abId);
        rebuilt.add(abId);
        continue;
      }
      const isRoot = !node.parent;
      if (!patchNodeElement(el, node, state.doc, BOARD_ID, isRoot)) {
        rebuildArtboard(abId);
        rebuilt.add(abId);
        continue;
      }
      if (isRoot) {
        const wrap = artboardDom.get(nid);
        if (wrap) {
          const x = pxNum(node.style?.left) ?? 0;
          const y = pxNum(node.style?.top) ?? 0;
          wrap.style.left = `${x}px`;
          wrap.style.top = `${y}px`;
          const box = wrap.querySelector(".vw-artboard-box");
          if (box) {
            const w = pxNum(node.style?.width);
            const ht = pxNum(node.style?.height);
            box.style.width = w ? `${w}px` : "";
            box.style.height = ht ? `${ht}px` : "";
          }
          const lbl = wrap.querySelector(".vw-artboard-lbl");
          if (lbl) lbl.textContent = node.name || "Artboard";
        }
      }
    }
    renderOverlay();
    clearTimeout(fontsTimer);
    fontsTimer = setTimeout(() => applyBoardFonts(state.doc), 250);
  }

  // The first artboard on an empty page comes into view, and there's something to play.
  if (wasEmpty && currentPage()?.children?.length) {
    fitCanvas();
    renderRightPanel();
  }
  if (res.leftChanged) renderLeftPanel();
  if (res.nameChanged) renderMobileHeader();
  if (state.selId && (res.rebuildPage || res.patchedNodes.has(state.selId) || res.dirtyArtboards.has(rootOf(state.selId)))) {
    renderRightPanel();
  }
}

function applyCommentEvent(msg) {
  if (msg.action === "deleted" && msg.threadId) {
    state.threads = state.threads.filter((t) => t.id !== msg.threadId);
    if (state.openThreadId === msg.threadId) state.openThreadId = null;
  } else if (msg.thread?.id) {
    const exists = state.threads.some((t) => t.id === msg.thread.id);
    state.threads = exists ? state.threads.map((t) => (t.id === msg.thread.id ? msg.thread : t)) : [...state.threads, msg.thread];
  } else {
    return false;
  }
  renderOverlay();
  renderRightPanel();
  renderMobileSheet();
  return true;
}

function scheduleReconnect() {
  if (reconnectTimer) return;
  const delay = Math.min(10_000, 1000 * 2 ** Math.min(reconnectAttempt, 4));
  reconnectAttempt += 1;
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    void connectLive();
  }, delay);
}

async function connectLive() {
  if (!state.meta?.viewer || !access().canSeeLiveCursors) return;
  try {
    const { ticket } = await api("/api/live/ticket", { body: { board: BOARD_ID } });
    const proto = location.protocol === "https:" ? "wss:" : "ws:";
    const since = Number.isInteger(state.meta?.rev) ? `&since=${state.meta.rev}` : "";
    const sock = new WebSocket(`${proto}//${location.host}/live?board=${encodeURIComponent(BOARD_ID)}${since}&ticket=${encodeURIComponent(ticket)}`);
    ws = sock;
    sock.onopen = () => {
      reconnectAttempt = 0;
    };
    sock.onmessage = async (ev) => {
      let msg;
      try { msg = JSON.parse(ev.data); } catch { return; }
      if (msg.t === "welcome") {
        state.peers.clear();
        for (const p of msg.peers ?? []) {
          state.peers.set(p.id, peerOf(p));
        }
        if (Array.isArray(msg.changes) && msg.changes.length) {
          for (const ch of msg.changes) applyLiveOps(ch.ops, ch.rev);
        } else if (msg.doc && typeof msg.rev === "number" && msg.rev !== state.meta?.rev) {
          state.liveDoc = msg.doc;
          state.meta.rev = msg.rev;
          if (!state.versionId) {
            state.doc = msg.doc;
            buildWorld();
            renderLeftPanel();
          }
        }
        renderRightPanel();
      } else if (msg.t === "joined" && msg.peer?.id) {
        const p = msg.peer;
        state.peers.set(p.id, peerOf(p));
        renderRightPanel();
      } else if (msg.t === "left" && msg.peer) {
        state.peers.delete(msg.peer);
        renderOverlay();
        renderRightPanel();
      } else if (msg.t === "presence" && msg.peer) {
        const prev = state.peers.get(msg.peer) || { name: "Viewer", color: "#ea580c" };
        const cur = msg.p?.cursor;
        state.peers.set(msg.peer, {
          ...prev,
          page: msg.p?.page ?? prev.page,
          x: cur ? cur.x : null,
          y: cur ? cur.y : null,
          layer: msg.p?.selection?.[0] ?? null,
          at: cur ? Date.now() : 0,
        });
        renderOverlay();
      } else if (msg.t === "comments") {
        if (!applyCommentEvent(msg)) {
          try {
            const fresh = await api(`/api/boards/${encodeURIComponent(BOARD_ID)}/comments`);
            state.threads = fresh.threads ?? [];
            renderOverlay();
            renderRightPanel();
            renderMobileSheet();
          } catch {}
        }
      } else if (msg.t === "ops" && Array.isArray(msg.ops)) {
        applyLiveOps(msg.ops, msg.rev);
      } else if (msg.t === "resync") {
        void reloadLiveBoard();
      }
    };
    sock.onclose = () => {
      if (ws === sock) {
        ws = null;
        scheduleReconnect();
      }
    };
  } catch {
    scheduleReconnect();
  }
}

// ============================================================================
// Boot

function mountShell() {
  root.textContent = "";
  stageEl = h("main", { class: `vw-stage mode-${state.tool}` });
  worldEl = h("div", { class: "vw-world" });
  overlayEl = h("div", { class: "vw-overlay" });
  stageEl.appendChild(worldEl);
  stageEl.appendChild(overlayEl);
  stageEl.appendChild(
    h("button", { id: "vw-reopen-left", class: "vw-reopen-left", style: { display: "none" }, onClick: () => { state.leftOpen = true; renderLeftPanel(); renderReopenLeft(); } },
      ico(ICONS.sidebar, 14), h("span", {}, state.meta.name),
    ),
  );
  stageEl.appendChild(h("div", { id: "vw-ver-banner", class: "vw-ver-banner", style: { display: "none" } }));
  stageEl.appendChild(h("div", { id: "vw-dock", class: "vw-dock" }));

  const shell = h("div", { class: "vw" },
    h("header", { id: "vw-mob-head", class: "vw-mob-head" }),
    h("aside", { id: "vw-left", class: "vw-left" }),
    stageEl,
    h("aside", { id: "vw-right", class: "vw-right" }),
    h("button", {
      id: "vw-mob-fab",
      class: "vw-mob-fab",
      onClick: () => {
        const page = currentPage();
        const ab = page?.children?.[0];
        if (!ab) return;
        state.openThreadId = null;
        state.draft = { artboard: ab, layer: ab, at: { x: 0.5, y: 0.35 }, layerName: state.doc.nodes[ab]?.name || "Artboard" };
        state.mobileSheetMode = "draft";
        renderOverlay();
        renderMobileSheet();
      },
    }, ico(ICONS.plus, 13), "Comment"),
    h("div", { id: "vw-mob-sheet", class: "vw-mob-sheet hidden" }),
  );
  root.appendChild(shell);
  wireStageInteractions();
  renderLeftPanel();
  renderRightPanel();
  renderDock();
  renderMobileHeader();
  renderMobileSheet();
  buildWorld();
  requestAnimationFrame(fitCanvas);
}

async function init() {
  root.textContent = "";
  root.appendChild(h("div", { class: "gl-boot" }, "Loading board…"));
  try {
    const data = await api(`/api/boards/${encodeURIComponent(BOARD_ID)}`);
    state.meta = data;
    state.doc = data.doc;
    state.liveDoc = data.doc;
    state.pageId = data.doc?.pages?.[0]?.id ?? null;
    for (const l of data.lods ?? []) {
      const cur = state.lods.get(l.artboardId) || {};
      cur[l.tier] = l.rev;
      state.lods.set(l.artboardId, cur);
    }
    const a = access();
    state.tool = a.canInspect ? "inspect" : "hand";
    state.rightTab = a.canInspect ? "inspect" : "comments";

    // Load comments, people, and published versions in parallel (only what viewer has permission for).
    const tasks = [];
    if (a.canComment || data.share?.allowComments || a.canEdit) {
      tasks.push(api(`/api/boards/${encodeURIComponent(BOARD_ID)}/comments`).then((r) => { state.threads = r.threads ?? []; }).catch(() => {}));
    }
    if (data.viewer) {
      tasks.push(api(`/api/boards/${encodeURIComponent(BOARD_ID)}/people`).then((r) => { state.people = r.people ?? []; }).catch(() => {}));
    }
    if (a.canSeeAllVersions || a.canSeePublishedVersions) {
      tasks.push(api(`/api/boards/${encodeURIComponent(BOARD_ID)}/versions`).then((r) => { state.versions = r.versions ?? []; }).catch(() => {}));
    }
    await Promise.all(tasks);

    mountShell();
    void connectLive();
  } catch (e) {
    root.textContent = "";
    root.appendChild(h("div", { class: "gl-boot" }, e.message || "Couldn't open this board."));
  }
}

document.addEventListener("pointerdown", (e) => {
  if (state.versionMenuOpen && !e.target.closest(".vw-sub")) {
    state.versionMenuOpen = false;
    renderLeftPanel();
  }
});

window.addEventListener("resize", () => {
  renderOverlay();
  renderMobileSheet();
});

init();
