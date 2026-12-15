// A layer's fills: the CSS background, taken apart into the rows the panel shows and put back
// together. However it's written (background, its longhands, a token that holds several gradients),
// the rows are what the canvas draws, top first, and a fill nobody changed goes back as it was.
import { round } from "./board-core.js";
import { splitSpace } from "./board-css.js";
import { normalizeColor, resolveVars, rgbaOf, toColor, tokenRef } from "./controls.js";

/** A list split at its top-level commas (not the ones inside brackets or quotes). */
export function splitTop(v) {
  const out = [];
  let depth = 0;
  let quote = "";
  let cur = "";
  for (const ch of v ?? "") {
    if (quote) {
      if (ch === quote) quote = "";
    } else if (ch === '"' || ch === "'") quote = ch;
    else if (ch === "(") depth++;
    else if (ch === ")") depth--;
    if (ch === "," && depth === 0 && !quote) {
      out.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

const colorValCache = new Map();
const supports = (prop, v) => typeof CSS === "undefined" || CSS.supports(prop, v);
/** Whether a value is a colour once its tokens are worked out (one that's missing counts: it draws nothing). */
export function isColorValue(v, scope) {
  const t = String(v ?? "").trim();
  if (!t) return false;
  if (!t.includes("var(")) {
    const hit = colorValCache.get(t);
    if (hit !== undefined) return hit;
    const ok = Boolean(normalizeColor(t)) || supports("color", t);
    if (colorValCache.size > 4096) colorValCache.clear();
    colorValCache.set(t, ok);
    return ok;
  }
  const got = resolveVars(t, scope).trim();
  if (!got) return /^var\(/.test(t);
  return Boolean(normalizeColor(got)) || supports("color", got);
}

// ---------------------------------------------------------------------------------------------
// One gradient or picture

const TO = { top: 0, right: 90, bottom: 180, left: 270 };
const CORNER = { "top right": 45, "right top": 45, "bottom right": 135, "right bottom": 135, "bottom left": 225, "left bottom": 225, "top left": 315, "left top": 315 };
const WORD_X = { left: 0, center: 50, right: 100 };
const WORD_Y = { top: 0, center: 50, bottom: 100 };
const DEG = { deg: 1, turn: 360, rad: 180 / Math.PI, grad: 0.9 };

const pct = (w) => (w === "0" ? 0 : /^-?[\d.]+%$/.test(w ?? "") ? parseFloat(w) : undefined);

/** "12% 0%", "top left", "center" → [x, y] in %, or null when it isn't in those. */
function parseAt(v) {
  const w = splitSpace(v.toLowerCase());
  if (w.length > 2) return null;
  let [a = "center", b] = w;
  if (a in WORD_Y && !(a in WORD_X)) [a, b] = [b ?? "center", a];
  else if (b !== undefined && b in WORD_X && !(b in WORD_Y)) [a, b] = [b, a];
  const x = a in WORD_X ? WORD_X[a] : pct(a);
  const y = b === undefined ? 50 : b in WORD_Y ? WORD_Y[b] : pct(b);
  return x === undefined || y === undefined ? null : [x, y];
}

/** A gradient's colours and where they sit, in %, or null when one is placed another way (px, a hint between two). */
function parseStops(parts, conic, scope) {
  const at = (w) => {
    const p = pct(w);
    if (p !== undefined) return p;
    const d = conic && /^(-?[\d.]+)(deg|turn|rad|grad)$/i.exec(w);
    return d ? round((Number(d[1]) * DEG[d[2].toLowerCase()]) / 3.6, 2) : undefined;
  };
  const out = [];
  for (const p of parts) {
    const words = splitSpace(p);
    const pos = [];
    while (words.length > 1 && pos.length < 2 && at(words[words.length - 1]) !== undefined) pos.unshift(at(words.pop()));
    const color = words.join(" ");
    if (!isColorValue(color, scope)) return null;
    // "#000 0 50%" is the colour twice.
    if (!pos.length) out.push({ color, pos: undefined });
    for (const x of pos) out.push({ color, pos: x });
  }
  return out;
}

const EXTENT = /\b(closest|farthest)-(side|corner)\b/i;

/** One background image (a gradient, a picture) as a fill: what the panel can't take apart stays as CSS. */
export function parseImage(css, scope) {
  const raw = String(css ?? "").trim();
  const asCss = (name) => ({ kind: "css", css: raw, ...(name ? { name } : {}) });
  const url = /^url\((.*)\)$/is.exec(raw);
  if (url) return { kind: "image", url: url[1].trim().replace(/^["']|["']$/g, ""), raw };
  const g = /^(repeating-)?(linear|radial|conic)-gradient\((.*)\)$/is.exec(raw);
  if (!g) return asCss();
  const kind = g[2].toLowerCase();
  const name = `${g[1] ? "Repeating " : ""}${kind}`.replace(/^./, (c) => c.toUpperCase());
  const args = splitTop(g[3]);
  const out = { kind, angle: kind === "conic" ? 0 : 180, x: 50, y: 50, shape: "ellipse", raw };
  if (g[1]) out.repeating = true;
  let rest = args;
  const space = /\bin\s+[a-z0-9-]+(\s+(shorter|longer|increasing|decreasing)\s+hue)?/i.exec(args[0] ?? "");
  const cfg = (args[0] ?? "").replace(space?.[0] ?? "\u0000", "").trim();
  if (space || /^(to\s|from\s|at\s|circle\b|ellipse\b|closest-|farthest-)/i.test(cfg) || (kind === "linear" && /^-?[\d.]+(deg|turn|rad|grad)?$/i.test(cfg)) || (kind === "radial" && /^-?[\d.]+(%|[a-z]+)?(\s|$)/i.test(cfg))) {
    rest = args.slice(1);
    if (space) out.space = space[0];
    const deg = /(-?[\d.]+)(deg|turn|rad|grad)\b/i.exec(cfg);
    if (deg) out.angle = round(Number(deg[1]) * DEG[deg[2].toLowerCase()], 2);
    if (kind === "linear") {
      const to = /^to\s+([a-z ]+)$/i.exec(cfg)?.[1].trim().replace(/\s+/g, " ").toLowerCase();
      if (to in TO) out.angle = TO[to];
      else if (to in CORNER) Object.assign(out, { angle: CORNER[to], to });
      else if (cfg && !deg && cfg !== "0") return asCss(name);
      else if (cfg === "0") out.angle = 0;
    } else {
      const [before, after] = cfg.split(/\bat\b/i);
      if (after !== undefined) {
        const at = parseAt(after.trim());
        if (!at) return asCss(name);
        [out.x, out.y] = at;
      }
      if (kind === "radial") {
        const extent = EXTENT.exec(before);
        const circle = /\bcircle\b/i.test(before);
        const size = splitSpace(before.replace(EXTENT, "").replace(/\b(circle|ellipse)\b/i, ""));
        if (extent && extent[0].toLowerCase() !== "farthest-corner") out.extent = extent[0].toLowerCase();
        if (size.length === 1 && /^[\d.]+px$/.test(size[0])) Object.assign(out, { shape: "circle", r: parseFloat(size[0]) });
        else if (size.length === 2 && pct(size[0]) !== undefined && pct(size[1]) !== undefined) Object.assign(out, { w: pct(size[0]), h: pct(size[1]) });
        else if (size.length) return asCss(name);
        if (circle) out.shape = "circle";
      }
    }
  }
  const stops = parseStops(rest, kind === "conic", scope);
  if (!stops || stops.length < 2) return asCss(name);
  out.stops = stops;
  // A one-colour gradient is a solid fill drawn above others.
  // A solid is written as a gradient of one colour, with no places. One with places is a gradient someone is still choosing colours for.
  if (stops.every((x) => x.color === stops[0].color && x.pos === undefined) && !out.repeating) return { kind: "solid", color: stops[0].color, raw };
  return out;
}

/**
 * A gradient's colours with where each one sits, as CSS works it out: the first at 0% and the last at
 * 100% unless they say, the ones between spread evenly, and none before the one it follows.
 */
export function placeStops(stops) {
  const pos = stops.map((x) => x.pos);
  pos[0] ??= 0;
  pos[pos.length - 1] ??= 100;
  let most = -Infinity;
  for (let i = 0; i < pos.length; i++) if (pos[i] !== undefined) most = pos[i] = Math.max(most, pos[i]);
  for (let i = 1; i < pos.length; i++) {
    if (pos[i] !== undefined) continue;
    let j = i;
    while (pos[j] === undefined) j++;
    const from = pos[i - 1];
    for (let k = i; k < j; k++) pos[k] = from + ((pos[j] - from) * (k - i + 1)) / (j - i + 1);
  }
  return stops.map((x, i) => ({ ...x, pos: round(pos[i], 2) }));
}

/** The colour a gradient shows at `pos` (its stops already placed), so a colour added there changes nothing yet. */
export function colorAt(stops, pos, scope, space) {
  const after = stops.findIndex((x) => x.pos >= pos);
  if (after === 0) return stops[0].color;
  if (after < 0) return stops[stops.length - 1].color;
  const [a, b] = [stops[after - 1], stops[after]];
  if (a.color === b.color || pos === b.pos) return b.color;
  const [p, q] = [a, b].map((x) => resolveVars(x.color, scope).trim() || "transparent");
  const t = (pos - a.pos) / (b.pos - a.pos);
  const mid = rgbaOf(`color-mix(${space || "in srgb"}, ${p}, ${q} ${round(t * 100, 2)}%)`);
  return mid ? toColor(mid, mid[3]) : a.color;
}

/** A fill as a background image. One nobody changed is as it was written. */
export function imageCss(f) {
  if (f.raw && f.kind !== "solid") return f.raw;
  const n = (v) => round(v, 2);
  const stops = () => f.stops.map((x) => (x.pos === undefined ? x.color : `${x.color} ${n(x.pos)}%`)).join(", ");
  const fn = (args) => `${f.repeating ? "repeating-" : ""}${f.kind}-gradient(${[args, f.space].filter(Boolean).join(" ")}, ${stops()})`;
  if (f.kind === "solid") return `linear-gradient(${f.color}, ${f.color})`;
  if (f.kind === "linear") return fn(f.to ? `to ${f.to}` : `${n(f.angle)}deg`);
  if (f.kind === "radial") {
    const size = f.shape === "circle" ? (f.r ? `${n(f.r)}px` : f.extent) : f.w !== undefined ? `${n(f.w)}% ${n(f.h ?? f.w)}%` : f.extent;
    return fn([f.shape, size, `at ${n(f.x)}% ${n(f.y)}%`].filter(Boolean).join(" "));
  }
  if (f.kind === "conic") return fn(`from ${n(f.angle)}deg at ${n(f.x)}% ${n(f.y)}%`);
  if (f.kind === "image") return `url("${f.url}")`;
  return f.css;
}

// ---------------------------------------------------------------------------------------------
// All of them

const IMAGE_FN = /(?:url|(?:repeating-)?(?:linear|radial|conic)-gradient|image-set|-webkit-image-set|cross-fade|element|paint)\(/i;
const REPEAT = /^(repeat|no-repeat|repeat-x|repeat-y|space|round)$/i;
const BOX = /^(border|padding|content)-box$|^text$/i;
const ATTACH = /^(scroll|fixed|local)$/i;

/** One layer of a `background` shorthand: its image and how it sits, and the colour if it has one. */
function parseLayer(css, scope) {
  const m = IMAGE_FN.exec(css);
  let image = "";
  let rest = css;
  if (m) {
    let end = m.index + m[0].length - 1;
    for (let d = 0; end < css.length; end++) {
      if (css[end] === "(") d++;
      else if (css[end] === ")" && --d === 0) break;
    }
    image = css.slice(m.index, end + 1);
    rest = `${css.slice(0, m.index)} ${css.slice(end + 1)}`;
  }
  const pos = [];
  const size = [];
  const repeat = [];
  const box = [];
  let attach;
  let color;
  let sized = false;
  for (const w of splitSpace(rest.replace(/\//g, (c, i) => (depthAt(rest, i) ? c : " / ")))) {
    if (w === "/") sized = true;
    else if (REPEAT.test(w)) repeat.push(w);
    else if (BOX.test(w)) box.push(w);
    else if (ATTACH.test(w)) attach = w;
    else if (/^none$/i.test(w)) continue;
    else if (!(w.toLowerCase() in WORD_X) && !(w.toLowerCase() in WORD_Y) && isColorValue(w, scope)) color = w;
    else (sized ? size : pos).push(w);
  }
  return { image, color, size: size.join(" ") || "auto", pos: pos.join(" ") || "0% 0%", repeat: repeat.join(" ") || "repeat", origin: box[0] ?? "padding-box", clip: box[1] ?? box[0] ?? "border-box", attach: attach ?? "scroll" };
}
function depthAt(s, i) {
  let d = 0;
  for (let j = 0; j < i; j++) d += s[j] === "(" ? 1 : s[j] === ")" ? -1 : 0;
  return d;
}

const START = { size: "auto", pos: "0% 0%", repeat: "repeat", origin: "padding-box", clip: "border-box", attach: "scroll" };
const PLACE = Object.keys(START);
const LISTS = { backgroundSize: "size", backgroundPosition: "pos", backgroundRepeat: "repeat", backgroundOrigin: "origin", backgroundClip: "clip", webkitBackgroundClip: "clip", WebkitBackgroundClip: "clip", backgroundAttachment: "attach" };

/** Whether a fill sits as any does that covers its layer, so its size and place needn't be said. */
export const covers = (f) => {
  const full = /^(auto|auto auto|100% 100%)$/.test(f.size ?? "auto");
  return f.kind === "image" ? false : full;
};

const tokenLabel = (t) => /var\(\s*(--[A-Za-z0-9_-]+)/.exec(t)?.[1];

/** A piece of a list that's a token holding more than a colour: the pictures and gradients it comes to, and its colour. */
function tokenFill(ref, scope) {
  const value = resolveVars(ref, scope).trim();
  const layers = splitTop(value).map((l) => parseLayer(l, scope));
  const images = layers.filter((l) => l.image);
  if (!images.length) return null;
  const color = layers[layers.length - 1].color;
  return { kind: "token", ref, token: tokenLabel(ref), value, layers: images.map((l) => ({ ...parseImage(l.image, scope), ...place(l) })), color, placed: images.some((l) => PLACE.some((k) => l[k] !== START[k])) };
}
const place = (l) => Object.fromEntries(PLACE.map((k) => [k, l[k]]));

const fillsCache = new WeakMap();
const EMPTY_SCOPE_KEY = {};

/**
 * A layer's fills, top first, read in the order its CSS counts: `background` sets everything, and a
 * longhand after it only its own part (background-color: #fff leaves a token's gradients above the white).
 */
export function fillsOf(style, scope) {
  if (!style) return [];
  const sk = scope && typeof scope === "object" ? scope : EMPTY_SCOPE_KEY;
  let byScope = fillsCache.get(style);
  const cached = byScope?.get(sk);
  if (cached) return cached;
  let images = [];
  let color = null;
  let lists = {};
  for (const [k, value] of Object.entries(style)) {
    if (value === null || value === undefined || value === "") continue;
    const v = String(value).trim();
    if (k === "background") {
      if (!v.includes("var(") && !supports("background", v)) continue;
      images = [];
      color = null;
      lists = {};
      for (const piece of splitTop(v)) {
        if (tokenRef(piece)) {
          const t = isColorValue(piece, scope) ? null : tokenFill(piece, scope);
          if (t) {
            images.push(t);
            if (t.color) color = { of: t };
          } else color = { css: piece };
          continue;
        }
        const l = parseLayer(/^[^(]*var\(/.test(piece) && !isColorValue(piece, scope) && !IMAGE_FN.test(piece) ? resolveVars(piece, scope) : piece, scope);
        if (l.image) images.push({ ...parseImage(l.image, scope), ...place(l) });
        if (l.color) color = { css: l.color };
      }
    } else if (k === "backgroundColor") {
      if (v.includes("var(") || supports("background-color", v)) color = { css: v };
    } else if (k === "backgroundImage") {
      if (!v.includes("var(") && !supports("background-image", v)) continue;
      images = splitTop(v).map((piece) => (tokenRef(piece) ? tokenFill(piece, scope) : /^none$/i.test(piece) ? { kind: "none" } : { ...parseImage(piece, scope) }) ?? { kind: "none" });
    } else if (LISTS[k]) lists[LISTS[k]] = splitTop(resolveVars(v, scope));
  }
  // A list is dealt out to the images in turn, round again if it's shorter; a token takes as many as it has.
  let i = 0;
  const deal = (f) => {
    const at = i++;
    const put = {};
    for (const k of PLACE) put[k] = lists[k]?.length ? lists[k][at % lists[k].length] : f[k] ?? START[k];
    return { ...f, ...put };
  };
  const fills = images.map((f) => (f.kind === "token" ? { ...f, layers: f.layers.map(deal) } : deal(f))).filter((f) => f.kind !== "none");
  for (const f of fills) if (f.kind === "token" && f.color) f.colorOn = color?.of?.ref === f.ref;
  if (color?.css && !/^(transparent|rgba\(0, 0, 0, 0\)|none)$/i.test(color.css)) fills.push({ kind: "solid", color: color.css, base: true });
  if (!byScope) fillsCache.set(style, (byScope = new WeakMap()));
  byScope.set(sk, fills);
  return fills;
}

/** A token's fills as the layer's own: what "Detach" puts in its place. */
export function detachFill(f) {
  return [...f.layers, ...(f.colorOn ? [{ kind: "solid", color: f.color, base: true }] : [])];
}

const geometry = (f) => PLACE.slice(0, 3).some((k) => f[k] !== undefined && f[k] !== START[k] && !(k === "pos" && /^(center|50% 50%|0 0|0px 0px)$/.test(f[k]) && covers(f)) && !(k === "repeat" && covers(f)) && !(k === "size" && covers(f)));
const isBase = (f) => f?.kind === "solid" && !geometry(f);

/** The fills as CSS, every key of the background in the answer (null for the ones not used). */
export function fillsStyle(list) {
  let fills = list;
  // A token that holds a colour can only be the last of `background`; anywhere else its fills are written out.
  const keepsAsBackground = (f, i) => f.kind === "token" && (f.color || f.placed) && (i === fills.length - 1 || (i === fills.length - 2 && isBase(fills[i + 1]) && !f.colorOn));
  const last = fills.findIndex(keepsAsBackground);
  fills = fills.flatMap((f, i) => (f.kind === "token" && (f.color || f.placed) && i !== last ? detachFill(f) : [f]));
  const bottom = fills[fills.length - 1];
  const base = isBase(bottom) ? bottom : null;
  const layers = base ? fills.slice(0, -1) : fills;
  const out = { background: null, backgroundColor: base ? base.color : null, backgroundImage: null, backgroundSize: null, backgroundPosition: null, backgroundRepeat: null, backgroundOrigin: null, backgroundClip: null, webkitBackgroundClip: null, WebkitBackgroundClip: null, backgroundAttachment: null };
  if (!layers.length) return out;
  const size = (f) => (f.kind === "image" ? f.size || "cover" : f.size ?? "auto");
  const pos = (f) => (f.kind === "image" ? f.pos || "center" : covers(f) ? "center" : f.pos ?? "0% 0%");
  const repeat = (f) => (f.kind === "image" ? f.repeat || (size(f) === "auto" ? "repeat" : "no-repeat") : covers(f) ? "no-repeat" : f.repeat ?? "repeat");
  const boxes = (f) => (f.origin ?? START.origin) !== START.origin || (f.clip ?? START.clip) !== START.clip;
  if (last >= 0) {
    out.background = layers
      .map((f) => {
        if (f.kind === "token") return f.ref;
        const placed = f.kind === "image" || geometry(f);
        return [imageCss(f), placed && `${pos(f)} / ${size(f)} ${repeat(f)}`, boxes(f) && `${f.origin} ${f.clip}`, f.attach && f.attach !== "scroll" && f.attach].filter(Boolean).join(" ");
      })
      .join(", ");
    return out;
  }
  out.backgroundImage = layers.map((f) => (f.kind === "token" ? f.ref : imageCss(f))).join(", ");
  const flat = layers.flatMap((f) => (f.kind === "token" ? f.layers : [f]));
  if (flat.some((f) => f.kind === "image" || geometry(f))) {
    out.backgroundSize = flat.map(size).join(", ");
    out.backgroundPosition = flat.map(pos).join(", ");
    out.backgroundRepeat = flat.map(repeat).join(", ");
  }
  if (flat.some(boxes)) {
    out.backgroundOrigin = flat.map((f) => f.origin ?? START.origin).join(", ");
    out.backgroundClip = flat.map((f) => f.clip ?? START.clip).join(", ");
  }
  if (flat.some((f) => f.attach && f.attach !== "scroll")) out.backgroundAttachment = flat.map((f) => f.attach ?? "scroll").join(", ");
  return out;
}

/** A fill as a swatch paints it: tokens worked out, pictures from where the Studio serves them. */
export function fillSwatch(f, scope, srcUrl) {
  if (f.kind === "token") return [...f.layers.map((l) => fillSwatch(l, scope, srcUrl)), ...(f.colorOn ? [fillSwatch({ kind: "solid", color: f.color }, scope, srcUrl)] : [])].filter(Boolean).join(", ");
  if (f.kind === "image") return f.url ? `url("${srcUrl(f.url)}") center / cover` : "";
  if (f.kind === "solid" && !geometry(f)) {
    const c = resolveVars(f.color, scope).trim() || "transparent";
    return `linear-gradient(${c}, ${c})`;
  }
  const image = resolveVars(imageCss(f), scope).replace(/url\(\s*(["']?)(.*?)\1\s*\)/gi, (_, _q, u) => `url("${srcUrl(u)}")`);
  return geometry(f) ? `${image} ${f.pos} / ${f.size} ${f.repeat}` : image;
}
