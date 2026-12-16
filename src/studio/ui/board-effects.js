// Optical & layer effects UI and canvas integration (Figma-style Liquid Glass, Pattern refraction,
// Lens distortion, Warp, Moving blobs, Slice shift, Pixel stretch, Pixelate, Gooey merge, Bloom,
// Bokeh blur, Gradient map, Color adjust, CRT screen, Outlines and Chromatic metal).
import "./board-effects-runtime.js";
import { useEffect, useRef, useState } from "preact/hooks";
import { EFFECT_CATEGORIES, EFFECT_DEFS, GLASS_PRESETS, cleanEffects, defaultEffect, effectDefOf, glassForText, round } from "./board-core.js";
import { B, CANVAS_ONLY, currentPage, node, onBoard, useBoard } from "./board-state.js";
import { elOf } from "./board-canvas.js";
import { Dropdown, Num, Popover, Section, Seg, Slider, html, perFrame } from "./controls.js";
import { Icon } from "./icons.js";

const BE = globalThis.BoardEffects;
const frameEl = (id) => elOf(id);

BE?.configure?.({
  zoom: () => B.view?.z ?? 1,
});

const POS_ONLY_KEYS = new Set(["left", "top", "right", "bottom"]);
function styleOnlyMoved(a, b) {
  if (a === b) return true;
  if (!a || !b) return false;
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  for (let i = 0; i < ka.length; i++) {
    const k = ka[i];
    if (!POS_ONLY_KEYS.has(k) && a[k] !== b[k]) return false;
  }
  for (let i = 0; i < kb.length; i++) {
    const k = kb[i];
    if (!POS_ONLY_KEYS.has(k) && a[k] !== b[k]) return false;
  }
  return true;
}

// When any non-glass-param layer change lands on the board (e.g. moving/editing layers underneath
// a Glass lens), refresh WebGL Liquid Glass backdrops cleanly on the next frame. Skip completely
// when no glass layers are mounted, when only glass sliders change, or when only root artboards
// translate (moving an entire artboard never changes what's behind glass inside it).
let lastNodesRef = null;
let lastTokensRef = null;
let lastShadersRef = null;
let rootGlassCacheKey = "";
let rootGlassCacheVal = false;

function pageHasRootGlass(board) {
  const page = currentPage();
  const key = `${board?.id ?? ""}|${page?.id ?? ""}|${B.treeVer}`;
  if (key === rootGlassCacheKey) return rootGlassCacheVal;
  rootGlassCacheKey = key;
  let found = false;
  const roots = page?.children;
  if (board && roots) {
    for (let i = 0; i < roots.length; i++) {
      const n = board.nodes[roots[i]];
      if (n?.effects?.some((e) => !e.disabled && e.type === "glass")) {
        found = true;
        break;
      }
    }
  }
  rootGlassCacheVal = found;
  return found;
}

const isGlass = (n) => n.effects?.some((e) => e.type === "glass");
/** What a layer's glass, or glass over it, doesn't look at. */
const UNSEEN_KEYS = new Set(["name", "locked", "interactions"]);

/** A layer's change that no other glass has to be drawn again for: an artboard moved, or glass whose own settings changed. */
function nothingToRedraw(a, b, isRoot) {
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (a[k] === b[k] || UNSEEN_KEYS.has(k)) continue;
    if (k === "effects" && isGlass(b)) continue;
    if (k === "style" && isRoot && styleOnlyMoved(a.style, b.style)) continue;
    return false;
  }
  return true;
}

function rootOnlyMovedOrGlassFx(prev, cur, rid) {
  if (!prev) return false;
  const todo = [rid];
  while (todo.length) {
    const id = todo.pop();
    const a = prev[id];
    const b = cur[id];
    if (!a || !b) return false;
    if (a !== b && !nothingToRedraw(a, b, id === rid)) return false;
    if (b.children) for (let i = 0; i < b.children.length; i++) todo.push(b.children[i]);
  }
  return true;
}

onBoard(() => {
  if (!BE?.refreshGlass || !B.board) return;
  const cur = B.board.nodes;
  const curTok = B.board.tokens;
  const curSh = B.board.shaders;
  const globalsChanged = curTok !== lastTokensRef || curSh !== lastShadersRef;
  const prev = lastNodesRef;
  lastTokensRef = curTok;
  lastShadersRef = curSh;
  lastNodesRef = cur;
  if (cur === prev && !globalsChanged) return;
  if (BE.hasGlass && !BE.hasGlass()) return;
  if (globalsChanged) {
    BE.refreshGlass();
    return;
  }
  if (pageHasRootGlass(B.board)) {
    BE.refreshGlass();
    return;
  }
  const dirtyRoots = B.lastEditRoots;
  if (!dirtyRoots || !dirtyRoots.size) {
    BE.refreshGlass();
    return;
  }
  const els = [];
  for (const rid of dirtyRoots) {
    if (rootOnlyMovedOrGlassFx(prev, cur, rid)) continue;
    const el = elOf(rid);
    if (el) els.push(el);
  }
  if (!els.length) return;
  if (BE.refreshGlassForRoots) BE.refreshGlassForRoots(els);
  else BE.refreshGlass();
}, CANVAS_ONLY.filter((k) => k !== "preview"));

// ---------------------------------------------------------------------------------------------
// Canvas element hook: attaches/updates/detaches BoardEffects on any mounted layer with effects.

const activeHandles = new WeakMap();
const tokenKeyCache = new WeakMap();
function tokenKeyOf(tokens) {
  if (!tokens?.length) return "";
  let k = tokenKeyCache.get(tokens);
  if (k === undefined) {
    k = tokens.map((t) => `${t.name}=${t.value}`).join("|");
    tokenKeyCache.set(tokens, k);
  }
  return k;
}

export function syncElementEffects(el, n, board) {
  if (!el) return;
  const existing = activeHandles.get(el);
  const fx = n?.effects;
  if (!fx?.length || !BE) {
    if (existing) {
      existing.detach();
      activeHandles.delete(el);
    }
    return;
  }
  const tokenKey = tokenKeyOf(board?.tokens);
  const st = n.style || {};
  const styleHint = `${st.width || ""}|${st.height || ""}|${st.borderRadius || ""}|${st.borderTopLeftRadius || ""}|${st.borderTopRightRadius || ""}|${st.borderBottomRightRadius || ""}|${st.borderBottomLeftRadius || ""}|${st.cornerShape || ""}|${st.background || ""}|${st.backgroundColor || ""}|${st.boxShadow || ""}`;
  const posHint = `${st.left || ""}|${st.top || ""}|${st.right || ""}|${st.bottom || ""}|${st.transform || ""}`;
  const opts = {
    baseBackdropFilter: st.backdropFilter ?? st.WebkitBackdropFilter ?? "",
    baseFilter: st.filter ?? "",
    baseBoxShadow: st.boxShadow && st.boxShadow !== "none" ? st.boxShadow : "",
    hasUserShadow: Boolean(st.boxShadow && st.boxShadow !== "none"),
    tokenKey,
    styleHint,
    posHint,
  };
  if (existing) existing.update(fx, opts);
  else activeHandles.set(el, BE.attach(el, fx, opts));
}

export function detachElementEffects(el) {
  if (!el) return;
  const existing = activeHandles.get(el);
  if (existing) {
    existing.detach();
    activeHandles.delete(el);
  }
}

// ---------------------------------------------------------------------------------------------
// Interactive 2D Light Direction Pad for Liquid Glass (matches Figma's Light angle + intensity pad)

function LightPad({ angle, intensity, onChange }) {
  const ref = useRef();
  const compute = (cx, cy, r) => {
    const dx = cx - (r.left + r.width / 2);
    const dy = cy - (r.top + r.height / 2);
    const deg = Math.round((Math.atan2(dy, dx) * 180) / Math.PI);
    const dist = Math.hypot(dx, dy) / (Math.min(r.width, r.height) * 0.45);
    const pct = Math.round(Math.min(100, Math.max(0, dist * 100)));
    return { deg, pct };
  };
  const down = (e) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const rect = ref.current.getBoundingClientRect();
    let lastDeg = NaN;
    let lastPct = NaN;
    const apply = (cx, cy, live) => {
      const { deg, pct } = compute(cx, cy, rect);
      if (live && deg === lastDeg && pct === lastPct) return;
      lastDeg = deg;
      lastPct = pct;
      onChange({ lightAngle: deg, lightIntensity: pct }, live ? "light" : null);
    };
    apply(e.clientX, e.clientY, true);
    const emit = perFrame((cx, cy) => apply(cx, cy, true));
    const move = (ev) => emit(ev.clientX, ev.clientY);
    const up = (ev) => {
      removeEventListener("pointermove", move);
      removeEventListener("pointerup", up);
      emit.cancel();
      apply(ev.clientX, ev.clientY, false);
    };
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
  };
  const rad = ((angle ?? -60) * Math.PI) / 180;
  const li = Math.min(100, Math.max(0, intensity ?? 80)) / 100;
  const px = 50 + Math.cos(rad) * li * 36;
  const py = 50 + Math.sin(rad) * li * 36;
  const gradAngle = Math.round((angle ?? -55) + 270);
  return html`<div class="bd-fx-light">
    <span class="bd-fx-light-lbl">Light</span>
    <div class="bd-fx-pad" ref=${ref} onPointerDown=${down} title="Drag to aim the glass rim light angle and intensity"
      style=${{ background: `linear-gradient(${gradAngle}deg, rgba(255,255,255,${(0.28 + li * 0.44).toFixed(2)}) 0%, rgba(160,175,210,0.14) 48%, rgba(10,12,18,0.82) 100%), #1e2029` }}>
      <i class="bd-fx-pad-card"></i>
      <i class="bd-fx-pad-beam" style=${{ left: `${px}%`, top: `${py}%` }}></i>
    </div>
    <div class="bd-fx-light-nums">
      <${Num} label="∠" title="Light angle" value=${Math.round(angle ?? -60)} min=${-180} max=${180} unit="°" onChange=${(v) => v !== undefined && onChange({ lightAngle: v }, "la")} />
      <${Num} label="☀" title="Light intensity" value=${Math.round(intensity ?? 80)} min=${0} max=${100} unit="%" onChange=${(v) => v !== undefined && onChange({ lightIntensity: v }, "li")} />
    </div>
  </div>`;
}

// ---------------------------------------------------------------------------------------------
// Effect Controls Popover (opens when clicking an effect row in the Inspector)

function EffectPopover({ id, index, fx, list, anchor, Color, commit, onClose }) {
  const def = effectDefOf(fx.type);
  if (!def) return null;
  const putAll = (next, key, label = def.name) => {
    const cleaned = cleanEffects(next);
    commit(
      list.map((x) => ({ op: "set", id: x, effects: cleaned ?? null })),
      { key: key ? `fx:${list.join()}:${index}:${key}` : null, label },
    );
  };
  const curList = node(id)?.effects ?? [];
  const patch = (changes, key) => putAll(curList.map((e, j) => (j === index ? { ...e, ...changes } : e)), key);
  const switchType = (nextType) => putAll(curList.map((e, j) => (j === index ? defaultEffect(nextType) : e)), null, "Change effect");

  const onText = node(id)?.type === "text";
  const otherParams = def.params.filter((p) => (onText || !p.textOnly) && (def.type !== "glass" || !["style", "shape", "lightAngle", "lightIntensity"].includes(p.key)));
  const applyGlassStyle = (nextStyle) => {
    // Switch material style while preserving the user's custom depth, refraction, light, splay, dispersion, and elevation.
    const changes = { style: nextStyle };
    const curFrost = Number(fx.frost ?? 4);
    if (nextStyle === "frosted" && curFrost < 20) changes.frost = GLASS_PRESETS.frosted.frost;
    else if (nextStyle === "clear" && fx.style === "frosted" && curFrost >= 30 && curFrost <= 46) changes.frost = GLASS_PRESETS.clear.frost;
    patch(changes, null);
  };

  return html`<${Popover} anchor=${anchor} onClose=${onClose} width=${278} align="end" avoid=${frameEl(id)} class="bd-fx-pop">
    <div class="bd-fx-head">
      <${Dropdown} value=${fx.type} options=${EFFECT_DEFS.map((d) => ({ value: d.type, label: d.name }))} onChange=${switchType} />
      <button class="icon-btn sm" title="Close" aria-label="Close" onClick=${onClose}><${Icon} n="x" s=${13} /></button>
    </div>
    <div class="bd-fx-body">
      ${def.switchableTarget &&
      html`<div class="row"><label>Apply to</label><${Seg} value=${fx.target ?? def.defaultTarget} options=${[{ value: "behind", label: "Behind" }, { value: "layer", label: "Layer" }]} onChange=${(t) => patch({ target: t }, null)} /></div>`}
      ${def.type === "glass" &&
      html`<div class="row" data-fx-param="style"><label>Style</label><${Seg} value=${fx.style ?? "clear"} options=${[{ value: "clear", label: "Clear" }, { value: "frosted", label: "Frosted" }, { value: "tinted", label: "Tinted" }]} onChange=${applyGlassStyle} /></div>
        ${onText && html`<div class="row" data-fx-param="shape"><label>Shape</label><${Seg} value=${fx.shape ?? "box"} options=${[{ value: "letters", label: "Letters" }, { value: "box", label: "Box" }]} onChange=${(shape) => patch({ shape }, null)} /></div>`}
        <${LightPad} angle=${fx.lightAngle ?? -55} intensity=${fx.lightIntensity ?? 85} onChange=${(c, key) => patch(c, key)} />`}
      ${otherParams.map((p) => {
        const val = fx[p.key] ?? p.default;
        if (p.kind === "color") {
          return html`<div class="row" key=${p.key} data-fx-param=${p.key}>
            <label>${p.label}</label>
            <${Color} value=${val} opaque=${def.type !== "glass"} onChange=${(c, live) => c && patch({ [p.key]: c }, live ? p.key : null)} />
          </div>`;
        }
        if (p.kind === "choice") {
          return html`<div class="row" key=${p.key} data-fx-param=${p.key}>
            <label>${p.label}</label>
            <${Dropdown} value=${val} options=${p.options} onChange=${(v) => patch({ [p.key]: v }, null)} />
          </div>`;
        }
        const fmt = (v) => `${round(v, p.step && p.step < 1 ? 2 : 0)}${p.unit ?? ""}`;
        return html`<div class="row" key=${p.key} data-fx-param=${p.key}>
          <label>${p.label}</label>
          <${Slider} value=${Number(val)} min=${p.min} max=${p.max} step=${p.step ?? 1} reset=${p.default} format=${fmt} onChange=${(v) => patch({ [p.key]: v ?? p.default }, p.key)} />
        </div>`;
      })}
      ${def.type === "glass" && html`<p class="bd-note">${
        onText
          ? "Letters turns the words into glass, and you can still edit them. Their colour tints it; black and white are clear."
          : node(id)?.type === "svg"
            ? "The glass follows the shape's outline. Its fill tints it; black and white are clear."
            : "Works on frames, shapes, vectors and text, over anything on the artboard."
      }</p>`}
      ${def.type === "gooey-merge" && html`<p class="bd-note">Place shapes or text inside this frame to melt them together where they meet.</p>`}
    </div>
  <//>`;
}

// ---------------------------------------------------------------------------------------------
// Effect Chooser Popover (opens from "+")

function EffectChooser({ anchor, onPick, onClose }) {
  const [q, setQ] = useState("");
  const words = q.trim().toLowerCase();
  const filtered = words ? EFFECT_DEFS.filter((d) => `${d.name} ${d.blurb} ${d.type}`.toLowerCase().includes(words)) : EFFECT_DEFS;
  return html`<${Popover} anchor=${anchor} onClose=${onClose} width=${276} align="end" class="bd-fx-pick-pop">
    <div class="bd-shpick-head"><b>Add effect</b><button class="icon-btn sm" title="Close" onClick=${onClose}><${Icon} n="x" s=${13} /></button></div>
    <label class="bd-shpick-search"><${Icon} n="search" s=${13} /><input class="input" placeholder="Search Glass, Bloom, Warp…" value=${q} autoFocus onInput=${(e) => setQ(e.target.value)} onKeyDown=${(e) => (e.stopPropagation(), e.key === "Escape" && (q ? setQ("") : onClose()))} /></label>
    <div class="bd-fx-pick-list">
      ${EFFECT_CATEGORIES.map((cat) => {
        const items = filtered.filter((d) => d.category === cat.id);
        if (!items.length) return null;
        return html`<div class="bd-fx-group" key=${cat.id}>
          <div class="bd-fx-cat">${cat.label}</div>
          ${items.map(
            (d) => html`<button class="bd-fx-item" key=${d.type} data-effect-pick=${d.type} title=${d.blurb} onClick=${() => onPick(d.type)}>
              <span class="bd-fx-dot ${d.type}"></span>
              <span class="bd-fx-inm"><b>${d.name}</b><small>${d.blurb}</small></span>
            </button>`,
          )}
        </div>`;
      })}
      ${!filtered.length && html`<p class="bd-note">No effect matches “${q.trim()}”.</p>`}
    </div>
  <//>`;
}

// ---------------------------------------------------------------------------------------------
// Inspector Section: Effects (Liquid Glass, Pattern refraction, Lens distortion, Bloom, etc.)

function effectSub(fx) {
  if (fx.type === "glass") {
    const st = fx.style === "frosted" ? "Frosted" : fx.style === "tinted" ? "Tinted" : "Clear";
    return `${st} · ${Math.round(fx.refraction ?? 82)}`;
  }
  if (fx.type === "pattern-refraction") return `${fx.pattern || "lenticular"} · ${Math.round(fx.strength ?? 55)}`;
  if (fx.type === "lens-distortion") return `${round(fx.distortion ?? 0.5, 2)} · ${fx.mode || "lateral"}`;
  if (fx.type === "warp") return `${fx.style || "ripple"} · ${Math.round(fx.strength ?? 55)}`;
  if (fx.type === "pixelate") return `${Math.round(fx.size ?? 12)}px`;
  if (fx.type === "bloom") return `${Math.round(fx.intensity ?? 95)}%`;
  if (fx.type === "bokeh-blur") return `${round(fx.radius ?? 10, 1)}px`;
  if (fx.type === "gooey-merge") return `${round(fx.blur ?? 10, 1)}px`;
  return fx.target === "behind" ? "Behind" : "Layer";
}

function parseStaticColor(raw) {
  if (typeof raw !== "string") return null;
  const s = raw.trim();
  if (!s || /gradient|url\(|var\(/i.test(s)) return null;
  const hx = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(s);
  if (hx) {
    let h = hx[1];
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    const r = parseInt(h.slice(0, 2), 16);
    const g = parseInt(h.slice(2, 4), 16);
    const b = parseInt(h.slice(4, 6), 16);
    const a = h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1;
    return { r, g, b, a };
  }
  const rgb = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/i.exec(s);
  if (rgb) return { r: Number(rgb[1]), g: Number(rgb[2]), b: Number(rgb[3]), a: rgb[4] !== undefined ? Number(rgb[4]) : 1 };
  return null;
}

/** The colour a vector's first filled (or drawn) part has on the canvas. */
function shapeColor(el) {
  for (const part of el?.querySelectorAll("svg path, svg ellipse, svg circle, svg rect, svg polygon, svg polyline, svg line") ?? []) {
    if (part.closest("defs, mask, clipPath")) continue;
    const cs = getComputedStyle(part);
    const c = cs.fill !== "none" ? cs.fill : cs.stroke;
    if (c && c !== "none") return c;
  }
  return "";
}

function autoGlassPrepOps(ids, baseEffects, addFx) {
  const ops = [];
  for (const x of ids) {
    const nd = node(x);
    let fxToAdd = addFx;
    let stylePatch = null;
    if (nd?.type === "frame") {
      const st = nd.style || {};
      const bgRaw = st.backgroundColor || st.background || "";
      const col = parseStaticColor(bgRaw);
      if (!bgRaw) {
        stylePatch = { backgroundColor: "rgba(255, 255, 255, 0.12)" };
      } else if (col && col.a >= 0.85) {
        const chroma = Math.max(col.r, col.g, col.b) - Math.min(col.r, col.g, col.b);
        const lum = (col.r * 0.2126 + col.g * 0.7152 + col.b * 0.0722) / 255;
        if (chroma >= 24) {
          // Opaque user-coloured box -> vibrant Tinted crystal glass keeping their exact colour and corner radius.
          fxToAdd = defaultEffect("glass", GLASS_PRESETS.tinted);
          stylePatch = {
            backgroundColor: `rgba(${Math.round(col.r)}, ${Math.round(col.g)}, ${Math.round(col.b)}, 0.48)`,
            ...(st.background ? { background: null } : {}),
          };
        } else if (lum > 0.5) {
          // Default opaque grey/white rectangle -> clean Clear liquid glass keeping its exact corner radius.
          stylePatch = {
            backgroundColor: "rgba(255, 255, 255, 0.14)",
            ...(st.background ? { background: null } : {}),
          };
        } else {
          // Dark opaque box -> sleek dark smoked liquid glass keeping its exact corner radius.
          stylePatch = {
            backgroundColor: `rgba(${Math.round(col.r)}, ${Math.round(col.g)}, ${Math.round(col.b)}, 0.42)`,
            ...(st.background ? { background: null } : {}),
          };
        }
      }
    } else if (nd?.type === "svg" || nd?.type === "text") {
      // A coloured shape (or coloured words) starts out as glass tinted with that colour.
      const el = elOf(x);
      const shown = nd.type === "text" ? el && getComputedStyle(el).color : shapeColor(el);
      const col = parseStaticColor(shown || "");
      if (col && Math.max(col.r, col.g, col.b) - Math.min(col.r, col.g, col.b) >= 24) fxToAdd = defaultEffect("glass", GLASS_PRESETS.tinted);
      if (nd.type === "text") fxToAdd = glassForText(nd.effects?.some((e) => e.type === "glass") ? { ...fxToAdd, shape: "box" } : fxToAdd, nd.style || {});
    }
    const existing = x === ids[0] ? baseEffects : (nd?.effects ?? []);
    const cleaned = cleanEffects([...existing, fxToAdd], nd?.type);
    ops.push({ op: "set", id: x, effects: cleaned ?? null, ...(stylePatch ? { style: stylePatch } : {}) });
  }
  return ops;
}

export function EffectsSection({ list, Color, commit }) {
  useBoard(CANVAS_ONLY);
  const addBtn = useRef();
  const rowRefs = useRef({});
  const [choosing, setChoosing] = useState(false);
  const [openIdx, setOpenIdx] = useState(null);
  const id = list[0];
  const n = node(id);
  const effects = n?.effects ?? [];

  useEffect(() => {
    if (openIdx !== null && openIdx >= effects.length) setOpenIdx(null);
  }, [effects.length, id]);

  const setEffects = (next, label = "Effects") => {
    const cleaned = cleanEffects(next);
    commit(
      list.map((x) => ({ op: "set", id: x, effects: cleaned ?? null })),
      { label },
    );
  };

  const addEffect = (type) => {
    const fx = defaultEffect(type);
    const label = `Add ${effectDefOf(type)?.name ?? type}`;
    if (type === "glass") {
      commit(autoGlassPrepOps(list, effects, fx), { label });
    } else {
      setEffects([...effects, fx], label);
    }
    setChoosing(false);
    setTimeout(() => setOpenIdx(effects.length), 30);
  };

  const toggleDisabled = (i) => {
    const next = effects.map((e, j) => (j === i ? { ...e, disabled: !e.disabled } : e));
    setEffects(next, effects[i].disabled ? "Show effect" : "Hide effect");
  };

  const removeAt = (i) => {
    if (openIdx === i) setOpenIdx(null);
    setEffects(effects.filter((_, j) => j !== i), "Remove effect");
  };

  return html`<${Section} title="Effects" right=${html`<button class="icon-btn sm ${choosing ? "on" : ""}" ref=${addBtn} data-effect-add title="Add an effect: Liquid Glass, Pattern refraction, Lens distortion, Bloom, Warp and more" onClick=${() => setChoosing(!choosing)}><${Icon} n="plus" s=${14} /></button>`}>
    ${effects.map((fx, i) => {
      const def = effectDefOf(fx.type);
      return html`<div class="bd-prow ${fx.disabled ? "is-off" : ""}" key=${`${fx.type}:${i}`} ref=${(el) => (rowRefs.current[i] = el)}>
        <button class="bd-prow-main" data-effect-row=${fx.type} onClick=${() => setOpenIdx(openIdx === i ? null : i)}>
          <span class="bd-fx-dot ${fx.type}"></span>
          <span class="lbl">${def?.name ?? fx.type}</span>
          <span class="sub">${effectSub(fx)}</span>
        </button>
        <button class="icon-btn sm" title=${fx.disabled ? "Show effect" : "Hide effect"} onClick=${() => toggleDisabled(i)}><${Icon} n=${fx.disabled ? "eyeOff" : "eye"} s=${13} /></button>
        <button class="icon-btn sm" title="Remove effect" onClick=${() => removeAt(i)}><${Icon} n="minus" s=${14} /></button>
      </div>`;
    })}
    ${choosing && html`<${EffectChooser} anchor=${addBtn.current} onPick=${addEffect} onClose=${() => setChoosing(false)} />`}
    ${openIdx !== null && effects[openIdx] && html`<${EffectPopover} id=${id} index=${openIdx} fx=${effects[openIdx]} list=${list} anchor=${rowRefs.current[openIdx] ?? addBtn.current} Color=${Color} commit=${commit} onClose=${() => setOpenIdx(null)} />`}
  <//>`;
}
