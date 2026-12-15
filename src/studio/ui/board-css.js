// CSS parsers, canonical serializers, and Inspector coverage tracking ("zero-mystery styles").
// Keeps shorthand ↔ longhand editing lossless and detects any active CSS property not yet
// represented by a dedicated visual control in the right panel.
import { isFlex, isGrid, pxValue, round, sizeWord } from "./board-core.js";

export const BORDER_SIDES = ["top", "right", "bottom", "left"];
export const BORDER_SIDE_LABELS = { top: "Top", right: "Right", bottom: "Bottom", left: "Left" };
export const BORDER_STYLES = ["solid", "dashed", "dotted", "double"];
const ALL_BORDER_STYLES_RE = /\b(none|hidden|solid|dashed|dotted|double|groove|ridge|inset|outset)\b/i;

export const BORDER_STYLE_KEYS = [
  "border",
  "borderWidth",
  "borderStyle",
  "borderColor",
  "borderTop",
  "borderRight",
  "borderBottom",
  "borderLeft",
  "borderTopWidth",
  "borderTopStyle",
  "borderTopColor",
  "borderRightWidth",
  "borderRightStyle",
  "borderRightColor",
  "borderBottomWidth",
  "borderBottomStyle",
  "borderBottomColor",
  "borderLeftWidth",
  "borderLeftStyle",
  "borderLeftColor",
];

export const RADIUS_KEYS = [
  "borderTopLeftRadius",
  "borderTopRightRadius",
  "borderBottomRightRadius",
  "borderBottomLeftRadius",
];

export const PAD_KEYS = ["paddingTop", "paddingRight", "paddingBottom", "paddingLeft"];
export const MARGIN_KEYS = ["marginTop", "marginRight", "marginBottom", "marginLeft"];

// ---------------------------------------------------------------------------------------------
// Margins (px, negative px, or "auto")

function parseMarginToken(v) {
  if (v === undefined || v === null) return null;
  const t = String(v).trim().toLowerCase();
  if (!t) return null;
  if (t === "auto") return "auto";
  if (t === "0") return 0;
  const n = pxValue(t);
  return n !== undefined ? round(n, 2) : null;
}

export function parseMargins(style = {}) {
  const s = style ?? {};
  const parts = expandBox(splitSpace(s.margin ?? "")).map((tok) => parseMarginToken(tok) ?? 0);
  const out = [...parts];
  MARGIN_KEYS.forEach((k, i) => {
    if (s[k] !== undefined) {
      const p = parseMarginToken(s[k]);
      if (p !== null) out[i] = p;
    }
  });
  const hasAny = out.some((v) => v === "auto" || (typeof v === "number" && v !== 0));
  const uneven = out[0] !== out[2] || out[1] !== out[3];
  return { values: out, hasAny, uneven };
}

export function marginsToStyle(values) {
  const fmt = (v) => (v === "auto" ? "auto" : `${round(Number(v) || 0, 2)}px`);
  const [t, r, b, l] = values;
  const zero = values.every((v) => v !== "auto" && (Number(v) || 0) === 0);
  if (zero) return { margin: null, marginTop: null, marginRight: null, marginBottom: null, marginLeft: null };
  const v = t === b && r === l ? (t === r ? fmt(t) : `${fmt(t)} ${fmt(r)}`) : `${fmt(t)} ${fmt(r)} ${fmt(b)} ${fmt(l)}`;
  return { margin: v, marginTop: null, marginRight: null, marginBottom: null, marginLeft: null };
}

// ---------------------------------------------------------------------------------------------
// Min/Max dimensions (px or %)

export function parseSizeConstraint(v) {
  if (v === undefined || v === null) return null;
  const t = String(v).trim();
  if (!t || t === "none" || t === "auto") return null;
  const pct = /^(-?[\d.]+)%$/.exec(t);
  if (pct) return { num: round(Number(pct[1]), 2), unit: "%" };
  const n = pxValue(t);
  if (n !== undefined) return { num: round(n, 2), unit: "px" };
  return { raw: t };
}

// ---------------------------------------------------------------------------------------------
// Flexible typography units (line-height: px / unitless / %; letter-spacing: em / px)

export function parseLineHeight(v) {
  if (v === undefined || v === null) return { value: undefined, unit: "unitless" };
  const t = String(v).trim().toLowerCase();
  if (!t || t === "normal" || t === "auto") return { value: undefined, unit: "unitless" };
  const pct = /^(-?[\d.]+)%$/.exec(t);
  if (pct) return { value: round(Number(pct[1]), 1), unit: "%" };
  if (/px$/i.test(t)) return { value: round(parseFloat(t), 1), unit: "px" };
  const n = Number(t);
  if (Number.isFinite(n)) return { value: round(n, 3), unit: "unitless" };
  return { value: undefined, unit: "unitless" };
}

export function formatLineHeight(val, unit) {
  if (val === undefined || val === null || val === "" || Number.isNaN(Number(val))) return null;
  const n = Number(val);
  if (n <= 0) return null;
  if (unit === "px") return `${round(n, 1)}px`;
  if (unit === "%") return `${round(n, 1)}%`;
  return String(round(n, 3));
}

export function parseLetterSpacing(v) {
  if (v === undefined || v === null) return { value: 0, unit: "em" };
  const t = String(v).trim().toLowerCase();
  if (!t || t === "normal" || t === "0") return { value: 0, unit: "em" };
  if (/px$/i.test(t)) return { value: round(parseFloat(t), 2), unit: "px" };
  if (/rem$/i.test(t)) return { value: round(parseFloat(t) * 16, 2), unit: "px" };
  if (/^-?[\d.]+em$/i.test(t)) return { value: round(parseFloat(t), 3), unit: "em" };
  // A percentage is of the font size, as an em is.
  if (/^-?[\d.]+%$/.test(t)) return { value: round(parseFloat(t) / 100, 4), unit: "em" };
  const n = pxValue(t);
  return { value: n ?? 0, unit: "px" };
}

export function formatLetterSpacing(val, unit) {
  if (val === undefined || val === null || Number(val) === 0) return null;
  const n = Number(val);
  return unit === "px" ? `${round(n, 2)}px` : `${round(n, 3)}em`;
}

// ---------------------------------------------------------------------------------------------
// Text truncation & wrapping (white-space, text-overflow, -webkit-line-clamp, text-wrap)

export function parseTextTruncation(style = {}) {
  const s = style ?? {};
  const clampLines = Number(s.WebkitLineClamp ?? s.webkitLineClamp ?? 0) || 0;
  if (clampLines > 0) return { mode: "clamp", lines: clampLines };
  if (s.textOverflow === "ellipsis" && (s.whiteSpace === "nowrap" || s.whiteSpace === "pre")) return { mode: "ellipsis", lines: 1 };
  return { mode: "none", lines: 2 };
}

export function textTruncationToStyle(mode, lines = 2) {
  if (mode === "ellipsis") {
    return {
      whiteSpace: "nowrap",
      overflow: "hidden",
      textOverflow: "ellipsis",
      display: null,
      WebkitLineClamp: null,
      webkitLineClamp: null,
      WebkitBoxOrient: null,
      webkitBoxOrient: null,
    };
  }
  if (mode === "clamp") {
    const n = Math.max(1, Math.round(lines || 2));
    return {
      display: "-webkit-box",
      WebkitBoxOrient: "vertical",
      webkitBoxOrient: null,
      WebkitLineClamp: String(n),
      webkitLineClamp: null,
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: null,
    };
  }
  return {
    textOverflow: null,
    whiteSpace: null,
    WebkitLineClamp: null,
    webkitLineClamp: null,
    WebkitBoxOrient: null,
    webkitBoxOrient: null,
    display: null,
    overflow: null,
  };
}

// ---------------------------------------------------------------------------------------------
// Object / Background focal position ("center", "top left", "50% 20%")

const POS_X = { left: 0, center: 50, right: 100 };
const POS_Y = { top: 0, center: 50, bottom: 100 };

export function parseFocalPos(v) {
  const raw = String(v ?? "").trim().toLowerCase();
  if (!raw || raw === "center") return { x: 50, y: 50 };
  const parts = splitSpace(raw);
  const toPct = (tok, map, def) => {
    if (!tok) return def;
    if (tok in map) return map[tok];
    const m = /^(-?[\d.]+)%$/.exec(tok);
    return m ? round(Number(m[1]), 1) : def;
  };
  if (parts.length === 1) {
    const p = parts[0];
    if (p in POS_Y) return { x: 50, y: POS_Y[p] };
    return { x: toPct(p, POS_X, 50), y: 50 };
  }
  const [a, b] = parts;
  if ((a === "top" || a === "bottom") && (b === "left" || b === "right" || b === "center")) {
    return { x: POS_X[b], y: POS_Y[a] };
  }
  return { x: toPct(a, POS_X, 50), y: toPct(b, POS_Y, 50) };
}

export function formatFocalPos(x, y) {
  const rx = round(x ?? 50, 1);
  const ry = round(y ?? 50, 1);
  if (rx === 50 && ry === 50) return null;
  const kx = rx === 0 ? "left" : rx === 50 ? "center" : rx === 100 ? "right" : `${rx}%`;
  const ky = ry === 0 ? "top" : ry === 50 ? "center" : ry === 100 ? "bottom" : `${ry}%`;
  return `${kx} ${ky}`;
}

// ---------------------------------------------------------------------------------------------
// Phase 3: Full 2D/3D Transforms, Clip-path, CSS Gradient Masks, Gradient Text & Text Stroke

export function parseTransformFull(style = {}) {
  const s = style ?? {};
  const t = String(s.transform ?? "");
  const out = {
    tx: 0,
    ty: 0,
    sx: 1,
    sy: 1,
    skewX: 0,
    skewY: 0,
    rot: 0,
    rotX: 0,
    rotY: 0,
    perspective: 0,
    origin: s.transformOrigin ?? "",
    extra: "",
    cssPerspective: s.perspective && !/\bperspective\(/i.test(t) ? s.perspective : null,
    hasAdvanced: false,
  };
  // A 2D matrix (how a website's computed CSS has every transform) is a move, a turn, a slant and a scale.
  const mat = /^\s*matrix\(([^)]*)\)\s*$/i.exec(t)?.[1].split(",").map(Number);
  if (mat?.length === 6 && mat.every(Number.isFinite)) {
    const [a, b, c, d, e, f] = mat;
    const rad = a || b ? Math.atan2(b, a) : 0;
    // A mirrored layer reads as flipped, not as turned half way round and flipped the other way.
    const half = Math.abs(Math.abs(rad) - Math.PI) < 1e-6 && d > 0;
    const turn = half ? 0 : rad;
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    const sy = cos * d - sin * c;
    Object.assign(out, {
      tx: round(e, 1),
      ty: round(f, 1),
      rot: round((turn * 180) / Math.PI, 1),
      sx: round(Math.hypot(a, b) * (half ? -1 : 1), 3),
      sy: round(sy, 3),
      skewX: sy ? round((Math.atan((cos * c + sin * d) / sy) * 180) / Math.PI, 1) : 0,
    });
  }
  const numOf = (re, str = t) => {
    const m = re.exec(str);
    return m ? Number(m[1]) : undefined;
  };
  // Preserve any transform functions this structured UI doesn't model (e.g. translate(-50%, -50%), matrix(...), rotate3d(...)).
  let rest = mat?.length === 6 && mat.every(Number.isFinite) ? "" : t;
  const consume = (re) => {
    rest = rest.replace(re, " ");
  };
  // Standalone CSS transform properties (`translate`, `scale`, `rotate`)
  if (s.translate && s.translate !== "none") {
    const p = splitSpace(s.translate);
    const x = pxValue(p[0]);
    const y = p[1] !== undefined ? pxValue(p[1]) : 0;
    if (x !== undefined) out.tx = round(x, 1);
    if (y !== undefined) out.ty = round(y, 1);
  }
  if (s.scale && s.scale !== "none") {
    const p = splitSpace(s.scale);
    const x = Number(p[0]);
    const y = p[1] !== undefined ? Number(p[1]) : x;
    if (Number.isFinite(x)) out.sx = round(x, 3);
    if (Number.isFinite(y)) out.sy = round(y, 3);
  }
  if (s.rotate && s.rotate !== "none") {
    const r = /(-?[\d.]+)deg/i.exec(s.rotate);
    if (r) out.rot = round(Number(r[1]), 1);
  }

  // transform() functions
  const trRe = /\btranslate\(\s*(-?[\d.]+)px(?:\s*,\s*(-?[\d.]+)px)?\s*\)/i;
  const tr = trRe.exec(t);
  if (tr) {
    out.tx = round(Number(tr[1]), 1);
    out.ty = round(Number(tr[2] ?? 0), 1);
    consume(trRe);
  }
  const trxRe = /\btranslateX\(\s*(-?[\d.]+)px\s*\)/i;
  const tryRe = /\btranslateY\(\s*(-?[\d.]+)px\s*\)/i;
  const trx = numOf(trxRe);
  const tryy = numOf(tryRe);
  if (trx !== undefined) (out.tx = round(trx, 1), consume(trxRe));
  if (tryy !== undefined) (out.ty = round(tryy, 1), consume(tryRe));

  const scRe = /\bscale\(\s*(-?[\d.]+)(?:\s*,\s*(-?[\d.]+))?\s*\)/i;
  const sc = scRe.exec(t);
  if (sc) {
    out.sx = round(Number(sc[1]), 3);
    out.sy = round(Number(sc[2] ?? sc[1]), 3);
    consume(scRe);
  }
  const scxRe = /\bscaleX\(\s*(-?[\d.]+)\s*\)/i;
  const scyRe = /\bscaleY\(\s*(-?[\d.]+)\s*\)/i;
  const scx = numOf(scxRe);
  const scy = numOf(scyRe);
  if (scx !== undefined) (out.sx = round(scx, 3), consume(scxRe));
  if (scy !== undefined) (out.sy = round(scy, 3), consume(scyRe));

  const skRe = /\bskew\(\s*(-?[\d.]+)deg(?:\s*,\s*(-?[\d.]+)deg)?\s*\)/i;
  const sk = skRe.exec(t);
  if (sk) {
    out.skewX = round(Number(sk[1]), 1);
    out.skewY = round(Number(sk[2] ?? 0), 1);
    consume(skRe);
  }
  const skxRe = /\bskewX\(\s*(-?[\d.]+)deg\s*\)/i;
  const skyRe = /\bskewY\(\s*(-?[\d.]+)deg\s*\)/i;
  const skx = numOf(skxRe);
  const sky = numOf(skyRe);
  if (skx !== undefined) (out.skewX = round(skx, 1), consume(skxRe));
  if (sky !== undefined) (out.skewY = round(sky, 1), consume(skyRe));

  const rotRe = /\brotateZ?\(\s*(-?[\d.]+)deg\s*\)/i;
  const rxRe = /\brotateX\(\s*(-?[\d.]+)deg\s*\)/i;
  const ryRe = /\brotateY\(\s*(-?[\d.]+)deg\s*\)/i;
  const perspRe = /\bperspective\(\s*(-?[\d.]+)px\s*\)/i;
  const rot = numOf(rotRe);
  if (rot !== undefined) (out.rot = round(rot, 1), consume(rotRe));
  const rx = numOf(rxRe);
  const ry = numOf(ryRe);
  if (rx !== undefined) (out.rotX = round(rx, 1), consume(rxRe));
  if (ry !== undefined) (out.rotY = round(ry, 1), consume(ryRe));
  const fnPersp = numOf(perspRe);
  if (fnPersp !== undefined) consume(perspRe);
  const persp = fnPersp ?? (s.perspective ? pxValue(s.perspective) : undefined);
  if (persp !== undefined) out.perspective = round(Math.max(0, persp), 0);
  out.extra = rest.replace(/\bnone\b/gi, "").replace(/\s+/g, " ").trim();

  out.hasAdvanced = Boolean(
    out.tx !== 0 ||
      out.ty !== 0 ||
      Math.abs(out.sx) !== 1 ||
      Math.abs(out.sy) !== 1 ||
      out.skewX !== 0 ||
      out.skewY !== 0 ||
      out.rotX !== 0 ||
      out.rotY !== 0 ||
      out.perspective > 0 ||
      Boolean(out.extra) ||
      (out.origin && out.origin !== "center" && out.origin !== "50% 50%") ||
      s.translate ||
      s.scale ||
      s.rotate,
  );
  return out;
}

export function formatTransformFull(tf) {
  const parts = [];
  const p = round(Math.max(0, tf.perspective ?? 0), 0);
  const keepParentPersp = Boolean(tf.cssPerspective && p === (pxValue(tf.cssPerspective) ?? -1));
  if (p > 0 && !keepParentPersp) parts.push(`perspective(${p}px)`);
  const tx = round(tf.tx ?? 0, 1);
  const ty = round(tf.ty ?? 0, 1);
  if (tx || ty) parts.push(`translate(${tx}px, ${ty}px)`);
  const rot = round(tf.rot ?? 0, 1);
  if (rot) parts.push(`rotate(${rot}deg)`);
  const rx = round(tf.rotX ?? 0, 1);
  const ry = round(tf.rotY ?? 0, 1);
  if (rx) parts.push(`rotateX(${rx}deg)`);
  if (ry) parts.push(`rotateY(${ry}deg)`);
  const skx = round(tf.skewX ?? 0, 1);
  const sky = round(tf.skewY ?? 0, 1);
  if (skx) parts.push(`skewX(${skx}deg)`);
  if (sky) parts.push(`skewY(${sky}deg)`);
  const sx = round(tf.sx ?? 1, 3);
  const sy = round(tf.sy ?? 1, 3);
  if (sx === -1 && sy === 1) parts.push("scaleX(-1)");
  else if (sy === -1 && sx === 1) parts.push("scaleY(-1)");
  else if (sx !== 1 || sy !== 1) parts.push(sx === sy ? `scale(${sx})` : `scale(${sx}, ${sy})`);
  if (tf.extra) parts.push(tf.extra);

  return {
    transform: parts.length ? parts.join(" ") : null,
    transformOrigin: tf.origin && tf.origin !== "center" && tf.origin !== "50% 50%" ? tf.origin : null,
    translate: null,
    scale: null,
    rotate: null,
    ...(keepParentPersp ? {} : { perspective: null }),
  };
}

// ---------------------------------------------------------------------------------------------
// CSS clip-path parser & presets

export const CLIP_POLYGON_PRESETS = [
  { id: "triangle", label: "Triangle", css: "polygon(50% 0%, 0% 100%, 100% 100%)" },
  { id: "diamond", label: "Diamond", css: "polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%)" },
  { id: "hexagon", label: "Hexagon", css: "polygon(25% 0%, 75% 0%, 100% 50%, 75% 100%, 25% 100%, 0% 50%)" },
  { id: "diagonal", label: "Diagonal", css: "polygon(0% 0%, 100% 0%, 100% 85%, 0% 100%)" },
  { id: "chevron", label: "Chevron", css: "polygon(0% 0%, 82% 0%, 100% 50%, 82% 100%, 0% 100%, 18% 50%)" },
];

export function parseClipPath(v) {
  const raw = String(v ?? "").trim();
  if (!raw || raw === "none") return null;
  const inset = /^inset\(\s*([^)]+)\s*\)$/i.exec(raw);
  if (inset) {
    const [boxStr, roundStr] = inset[1].split(/\bround\b/i);
    const toks = splitSpace(boxStr);
    const pctOrZero = toks.length > 0 && toks.every((x) => /^(0|-?[\d.]+%)$/.test(x));
    const roundOk = !roundStr || /^(0|[\d.]+px)$/.test(roundStr.trim());
    if (pctOrZero && roundOk) {
      const nums = expandBox(toks).map((x) => parseFloat(x) || 0);
      const r = roundStr ? parseFloat(roundStr.trim()) || 0 : 0;
      return { kind: "inset", top: nums[0], right: nums[1], bottom: nums[2], left: nums[3], round: r, raw };
    }
    return { kind: "custom", raw };
  }
  const circle = /^circle\(\s*([\d.]+)%(?:\s+at\s+([^)]+))?\s*\)$/i.exec(raw);
  if (circle) {
    const pos = parseFocalPos(circle[2] ?? "50% 50%");
    return { kind: "circle", r: round(Number(circle[1]), 1), x: pos.x, y: pos.y, raw };
  }
  const ell = /^ellipse\(\s*([\d.]+)%\s+([\d.]+)%(?:\s+at\s+([^)]+))?\s*\)$/i.exec(raw);
  if (ell) {
    const pos = parseFocalPos(ell[3] ?? "50% 50%");
    return { kind: "ellipse", rx: round(Number(ell[1]), 1), ry: round(Number(ell[2]), 1), x: pos.x, y: pos.y, raw };
  }
  if (/^polygon\(/i.test(raw)) return { kind: "polygon", raw };
  return { kind: "custom", raw };
}

export function formatClipPath(c) {
  if (!c) return null;
  if (c.kind === "inset") {
    const b = `${round(c.top, 1)}% ${round(c.right, 1)}% ${round(c.bottom, 1)}% ${round(c.left, 1)}%`;
    return c.round > 0 ? `inset(${b} round ${round(c.round, 1)}px)` : `inset(${b})`;
  }
  if (c.kind === "circle") return `circle(${round(c.r, 1)}% at ${round(c.x, 1)}% ${round(c.y, 1)}%)`;
  if (c.kind === "ellipse") return `ellipse(${round(c.rx, 1)}% ${round(c.ry, 1)}% at ${round(c.x, 1)}% ${round(c.y, 1)}%)`;
  return c.raw || null;
}

// ---------------------------------------------------------------------------------------------
// CSS Gradient Fade Mask (mask-image / -webkit-mask-image)

const FADE_DIRS = {
  bottom: "to bottom",
  top: "to top",
  right: "to right",
  left: "to left",
};

export function parseCssMask(style = {}) {
  const raw = String(style.maskImage ?? style.WebkitMaskImage ?? style.webkitMaskImage ?? "").trim();
  if (!raw || raw === "none") return null;
  const lin = /^linear-gradient\(\s*(to\s+(?:bottom|top|left|right))\s*,\s*(?:black|#000|#000000|rgba?\(0,\s*0,\s*0(?:,\s*1)?\))\s+([\d.]+)%\s*,\s*transparent\s+([\d.]+)%\s*\)$/i.exec(raw);
  if (lin) {
    const dir = lin[1].toLowerCase().replace(/^to\s+/, "");
    return { kind: dir, start: round(Number(lin[2]), 1), end: round(Number(lin[3]), 1), raw };
  }
  const rad = /^radial-gradient\(\s*ellipse\s+at\s+center\s*,\s*(?:black|#000|#000000)\s+([\d.]+)%\s*,\s*transparent\s+([\d.]+)%\s*\)$/i.exec(raw);
  if (rad) {
    return { kind: "vignette", start: round(Number(rad[1]), 1), end: round(Number(rad[2]), 1), raw };
  }
  return { kind: "custom", start: 60, end: 100, raw };
}

export function cssMaskToStyle(m) {
  if (!m) return { maskImage: null, WebkitMaskImage: null, webkitMaskImage: null };
  let css;
  if (m.kind === "custom") css = m.raw || null;
  else if (m.kind === "vignette") css = `radial-gradient(ellipse at center, black ${round(m.start, 1)}%, transparent ${round(m.end, 1)}%)`;
  else css = `linear-gradient(${FADE_DIRS[m.kind] ?? "to bottom"}, black ${round(m.start, 1)}%, transparent ${round(m.end, 1)}%)`;
  return { maskImage: css, WebkitMaskImage: css, webkitMaskImage: null };
}

// ---------------------------------------------------------------------------------------------
// Text Stroke (-webkit-text-stroke) & Gradient Text (background-clip: text)

export function parseTextStroke(style = {}) {
  const s = style ?? {};
  const raw = String(s.WebkitTextStroke ?? s.webkitTextStroke ?? "").trim();
  if (raw && raw !== "none" && raw !== "0") {
    const tokens = splitSpace(raw);
    const w = parseBorderWidth(tokens[0]);
    const color = tokens.slice(1).join(" ").trim() || "currentColor";
    if (w && w > 0) return { width: round(w, 2), color };
  }
  const w = parseBorderWidth(s.WebkitTextStrokeWidth ?? s.webkitTextStrokeWidth);
  if (w && w > 0) {
    return { width: round(w, 2), color: String(s.WebkitTextStrokeColor ?? s.webkitTextStrokeColor ?? "currentColor").trim() };
  }
  return null;
}

export function textStrokeToStyle(ts) {
  const clear = { WebkitTextStroke: null, webkitTextStroke: null, WebkitTextStrokeWidth: null, webkitTextStrokeWidth: null, WebkitTextStrokeColor: null, webkitTextStrokeColor: null };
  if (!ts || !ts.width || ts.width <= 0) return clear;
  return { ...clear, WebkitTextStroke: `${round(ts.width, 2)}px ${ts.color || "currentColor"}` };
}

export function hasTextGradient(style = {}) {
  const clip = String(style.backgroundClip ?? style.WebkitBackgroundClip ?? style.webkitBackgroundClip ?? "").trim().toLowerCase();
  const image = style.backgroundImage ?? style.background;
  return (clip === "text" || /(^|\s)text(\s|$)/i.test(String(style.background ?? "").replace(/\([^()]*(\([^()]*\)[^()]*)*\)/g, ""))) && Boolean(image && image !== "none");
}

/** Convert camelCase JS style key to CSS kebab-case (preserving --custom-properties and vendor prefixes). */
export function kebabProp(k) {
  if (!k || k.startsWith("--")) return k;
  return k.replace(/^(webkit|Webkit|moz|Moz|ms|Ms)(?=[A-Z])/, (m) => `-${m.toLowerCase()}`).replace(/[A-Z]/g, (c) => "-" + c.toLowerCase());
}

/** Split a CSS value on whitespace outside parentheses and quotes. */
export function splitSpace(v) {
  const out = [];
  let depth = 0;
  let quote = "";
  let cur = "";
  for (const ch of String(v ?? "").trim()) {
    if (quote) {
      cur += ch;
      if (ch === quote) quote = "";
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      cur += ch;
      continue;
    }
    if (ch === "(") depth++;
    else if (ch === ")") depth = Math.max(0, depth - 1);
    if (/\s/.test(ch) && depth === 0) {
      if (cur) {
        out.push(cur);
        cur = "";
      }
    } else cur += ch;
  }
  if (cur) out.push(cur);
  return out;
}

/** Expand a 1-4 token CSS box shorthand into [top, right, bottom, left]. */
export function expandBox(tokens) {
  if (!tokens.length) return [undefined, undefined, undefined, undefined];
  const [t, r = t, b = t, l = r] = tokens;
  return [t, r, b, l];
}

const WIDTH_WORDS = { thin: 1, medium: 3, thick: 5 };
function parseBorderWidth(v) {
  if (v === undefined || v === null) return undefined;
  const t = String(v).trim().toLowerCase();
  if (t in WIDTH_WORDS) return WIDTH_WORDS[t];
  if (t === "0") return 0;
  return pxValue(t);
}

/** A line's width, style and colour from its shorthand, with CSS's own defaults for what it leaves out. */
function lineParts(v) {
  const raw = String(v).trim();
  const tokens = splitSpace(raw);
  let width;
  let style;
  const colorParts = [];
  for (const tok of tokens) {
    const low = tok.toLowerCase();
    if (style === undefined && ALL_BORDER_STYLES_RE.test(low) && low === ALL_BORDER_STYLES_RE.exec(low)[0]) {
      style = low;
      continue;
    }
    if (width === undefined) {
      const w = parseBorderWidth(tok);
      if (w !== undefined) {
        width = w;
        continue;
      }
    }
    colorParts.push(tok);
  }
  return { width: round(width ?? WIDTH_WORDS.medium, 2), style: style ?? "none", color: colorParts.join(" ").trim() || "currentColor" };
}

/** Parse one CSS border/outline shorthand (e.g. "1px solid #BACBDB" or "none"): null when it draws no line. */
export function parseBorderShorthand(v) {
  if (v === undefined || v === null || !String(v).trim()) return null;
  const line = lineParts(v);
  return line.style === "none" || line.style === "hidden" || line.width <= 0 ? null : line;
}

const CAP = { top: "Top", right: "Right", bottom: "Bottom", left: "Left" };

/**
 * Parse every CSS border shorthand and per-side longhand on `style` into
 * `{ top, right, bottom, left }` where each entry is `{ width, style, color } | null`.
 */
export function parseBorders(style = {}) {
  const s = style ?? {};
  const init = () => ({ width: WIDTH_WORDS.medium, style: "none", color: "currentColor" });
  const sides = { top: init(), right: init(), bottom: init(), left: init() };

  // In the order the CSS has them: each property sets its own part, over what came before it.
  const LINE = { Width: "width", Style: "style", Color: "color" };
  const setPart = (side, part, v) => {
    if (v === undefined) return;
    const val = part === "width" ? parseBorderWidth(v) : part === "style" ? String(v).trim().toLowerCase() : String(v).trim();
    if (val === undefined || val === "") return;
    sides[side][part] = part === "width" ? round(val, 2) : val;
  };
  for (const k of Object.keys(s)) {
    if (s[k] === undefined || s[k] === null) continue;
    const m = /^border(Top|Right|Bottom|Left)?(Width|Style|Color)?$/.exec(k);
    if (!m) continue;
    const on = m[1] ? [m[1].toLowerCase()] : BORDER_SIDES;
    if (!m[2]) {
      for (const side of on) sides[side] = lineParts(s[k]);
    } else {
      const vals = m[1] ? [s[k], s[k], s[k], s[k]] : expandBox(splitSpace(s[k]));
      for (const side of on) setPart(side, LINE[m[2]], vals[BORDER_SIDES.indexOf(side)]);
    }
  }

  // A side with no style, or no width, draws no line.
  const draws = (b) => b.width > 0 && b.style !== "none" && b.style !== "hidden";
  return Object.fromEntries(BORDER_SIDES.map((side) => [side, draws(sides[side]) ? sides[side] : null]));
}

const sameColor = (a, b) => (a.startsWith("var(") || b.startsWith("var(") ? a === b : a.toLowerCase() === b.toLowerCase());
const sameBorder = (a, b) => Boolean(a && b && a.width === b.width && a.style === b.style && sameColor(a.color, b.color));

export function bordersSummary(sides) {
  const active = BORDER_SIDES.filter((s) => Boolean(sides[s]));
  const first = active.length ? sides[active[0]] : null;
  const same = active.length > 0 && active.every((s) => sameBorder(sides[s], first));
  const uniform = active.length === 4 && same;
  return { active, first, same, uniform };
}

/** Serialize `{ top, right, bottom, left }` into canonical CSS, clearing all stale border keys. */
export function bordersToStyle(sides) {
  const patch = Object.fromEntries(BORDER_STYLE_KEYS.map((k) => [k, null]));
  const { active, first, uniform } = bordersSummary(sides);
  if (!active.length) return patch;
  const fmt = (b) => `${round(b.width, 2)}px ${b.style} ${b.color}`;
  if (uniform) {
    patch.border = fmt(first);
    return patch;
  }
  for (const side of active) patch[`border${CAP[side]}`] = fmt(sides[side]);
  return patch;
}

/** Parse CSS outline shorthand and longhands. */
export function parseOutline(style = {}) {
  const s = style ?? {};
  let line = lineParts("");
  for (const k of Object.keys(s)) {
    if (s[k] === undefined || s[k] === null) continue;
    if (k === "outline") line = lineParts(s[k]);
    else if (k === "outlineWidth") line.width = round(parseBorderWidth(s[k]) ?? line.width, 2);
    else if (k === "outlineStyle") line.style = String(s[k]).trim().toLowerCase();
    else if (k === "outlineColor") line.color = String(s[k]).trim();
  }
  return line.width > 0 && line.style !== "none" && line.style !== "hidden" ? line : null;
}

// ---------------------------------------------------------------------------------------------
// Corner radius with px / % unit support

function parseLenUnit(v) {
  if (v === undefined || v === null) return null;
  // A corner's two radii (across, then down) are shown by the first.
  const t = splitSpace(String(v).split("/")[0])[0];
  if (!t || t === "0") return { num: 0, unit: null };
  const pct = /^(-?[\d.]+)%$/.exec(t);
  if (pct) return { num: Number(pct[1]), unit: "%" };
  const n = pxValue(t);
  if (n !== undefined) return { num: n, unit: "px" };
  return null;
}

export function parseRadii(style = {}) {
  const s = style ?? {};
  const raw = String(s.borderRadius ?? "").split("/")[0].trim();
  const parts = expandBox(splitSpace(raw)).map((tok) => parseLenUnit(tok));
  const out = parts.map((p) => p ?? { num: 0, unit: null });
  RADIUS_KEYS.forEach((k, i) => {
    if (s[k] !== undefined) {
      const p = parseLenUnit(s[k]);
      if (p) out[i] = p;
    }
  });
  const unit = out.some((x) => x.unit === "%") ? "%" : "px";
  const values = out.map((x) => round(x.num, 2));
  const uniform = values.every((x) => x === values[0]);
  return { values, unit, uniform };
}

export const CORNER_SHAPE_KEYS = ["cornerTopLeftShape", "cornerTopRightShape", "cornerBottomRightShape", "cornerBottomLeftShape"];

export function parseCornerSmoothing(style = {}) {
  const s = style ?? {};
  const longhands = CORNER_SHAPE_KEYS.map((k) => String(s[k] ?? "").trim()).filter(Boolean);
  if (longhands.length) {
    const uniq = [...new Set(longhands.map((v) => v.toLowerCase()))];
    if (uniq.length > 1 || longhands.length < 4) return { smoothing: null, custom: longhands.join(" ") };
    return parseCornerSmoothing({ cornerShape: uniq[0] });
  }
  const raw = String(s.cornerShape ?? "").trim();
  if (!raw || raw.toLowerCase() === "round") return { smoothing: 0, custom: null };
  const low = raw.toLowerCase();
  if (low === "squircle") return { smoothing: 60, custom: null };
  const se = /^superellipse\(\s*([+-]?(?:\d+\.?\d*|\.\d+))\s*\)$/.exec(low);
  if (se) {
    const k = Number(se[1]);
    if (Number.isFinite(k) && k >= 1 && k <= 2.75) {
      return { smoothing: Math.max(0, Math.min(100, Math.round((k - 1) * 60))), custom: null };
    }
  }
  return { smoothing: null, custom: raw };
}

export function cornerSmoothingToStyle(pct) {
  const p = Math.max(0, Math.min(100, Math.round(Number(pct) || 0)));
  const shape = p <= 0 ? null : p === 60 ? "squircle" : `superellipse(${round(1 + p / 60, 2)})`;
  return {
    cornerShape: shape,
    ...Object.fromEntries(CORNER_SHAPE_KEYS.map((k) => [k, null])),
  };
}

export function radiiToStyle(values, unit = "px") {
  const same = values.every((x) => x === values[0]);
  const fmt = (x) => `${round(Math.max(0, x), 2)}${unit}`;
  return {
    borderRadius: same ? (values[0] ? fmt(values[0]) : null) : values.map((x) => (x ? fmt(x) : `0${unit}`)).join(" "),
    ...Object.fromEntries(RADIUS_KEYS.map((k) => [k, null])),
  };
}

// ---------------------------------------------------------------------------------------------
// Flex gaps (gap / rowGap / columnGap)

export function parseGaps(style = {}) {
  const s = style ?? {};
  const parts = splitSpace(s.gap ?? "");
  const gRow = parts.length ? pxValue(parts[0]) : undefined;
  const gCol = parts.length > 1 ? pxValue(parts[1]) : gRow;
  const row = s.rowGap !== undefined ? pxValue(s.rowGap) ?? 0 : gRow ?? 0;
  const col = s.columnGap !== undefined ? pxValue(s.columnGap) ?? 0 : gCol ?? 0;
  const split = row !== col && (s.rowGap !== undefined || s.columnGap !== undefined || parts.length > 1);
  return { row: round(row, 2), col: round(col, 2), split };
}

export function gapsToStyle(row, col) {
  const r = round(Math.max(0, row ?? 0), 2);
  const c = round(Math.max(0, col ?? 0), 2);
  if (!r && !c) return { gap: null, rowGap: null, columnGap: null };
  if (r === c) return { gap: `${r}px`, rowGap: null, columnGap: null };
  return { gap: null, rowGap: r ? `${r}px` : null, columnGap: c ? `${c}px` : null };
}

// ---------------------------------------------------------------------------------------------
// Overflow (overflow / overflowX / overflowY)

const OVERFLOW_VALS = new Set(["visible", "hidden", "clip", "scroll", "auto"]);
const normOverflow = (v) => {
  const t = String(v ?? "").trim().toLowerCase();
  return OVERFLOW_VALS.has(t) ? t : "visible";
};

export function parseOverflow(style = {}) {
  const s = style ?? {};
  const parts = splitSpace(s.overflow ?? "");
  const bx = parts[0] ? normOverflow(parts[0]) : "visible";
  const by = parts[1] ? normOverflow(parts[1]) : bx;
  const x = s.overflowX !== undefined ? normOverflow(s.overflowX) : bx;
  const y = s.overflowY !== undefined ? normOverflow(s.overflowY) : by;
  return {
    x,
    y,
    split: x !== y,
    clipped: (x === "hidden" || x === "clip") && (y === "hidden" || y === "clip"),
  };
}

export function overflowToStyle(x, y) {
  let nx = normOverflow(x);
  let ny = normOverflow(y);
  if (nx === "visible" && ny === "visible") return { overflow: null, overflowX: null, overflowY: null };
  // Per CSS Overflow Level 3, pairing `visible` on one axis with `hidden` on the other
  // silently coerces `visible` to `auto` and clips BOTH axes. Promote `hidden` to `clip`
  // so single-axis clipping genuinely leaves the `visible` axis unclipped.
  if (nx === "visible" && ny === "hidden") ny = "clip";
  else if (ny === "visible" && nx === "hidden") nx = "clip";
  if (nx === ny) return { overflow: nx, overflowX: null, overflowY: null };
  return {
    overflow: null,
    overflowX: nx === "visible" ? null : nx,
    overflowY: ny === "visible" ? null : ny,
  };
}

// ---------------------------------------------------------------------------------------------
// Text decoration line (supports both textDecoration shorthand and textDecorationLine longhand)

export function parseTextDecorationLine(style = {}) {
  const s = style ?? {};
  const raw = String(s.textDecorationLine ?? s.textDecoration ?? "").toLowerCase();
  if (/\bunderline\b/.test(raw)) return "underline";
  if (/\bline-through\b/.test(raw)) return "line-through";
  if (/\boverline\b/.test(raw)) return "overline";
  return "none";
}

export function textDecorationLineToStyle(style = {}, next) {
  const hasDetail = Boolean(style.textDecorationColor || style.textDecorationStyle || style.textDecorationThickness || style.textUnderlineOffset);
  if (next === "none") {
    return { textDecoration: null, textDecorationLine: null };
  }
  if (hasDetail) {
    return { textDecoration: null, textDecorationLine: next };
  }
  return { textDecoration: next, textDecorationLine: null };
}

// ---------------------------------------------------------------------------------------------
// Edge positioning (top / right / bottom / left / inset)

export function parsePositionEdges(style = {}) {
  const s = style ?? {};
  const ins = s.inset !== undefined ? expandBox(splitSpace(s.inset)) : [undefined, undefined, undefined, undefined];
  const pick = (k, i) => (s[k] !== undefined ? s[k] : ins[i]);
  const raw = {
    top: pick("top", 0),
    right: pick("right", 1),
    bottom: pick("bottom", 2),
    left: pick("left", 3),
  };
  const pxEdges = {
    top: raw.top !== undefined ? pxValue(raw.top) : undefined,
    right: raw.right !== undefined ? pxValue(raw.right) : undefined,
    bottom: raw.bottom !== undefined ? pxValue(raw.bottom) : undefined,
    left: raw.left !== undefined ? pxValue(raw.left) : undefined,
  };
  const hasOppositePins = s.right !== undefined || s.bottom !== undefined || s.inset !== undefined;
  return { raw, px: pxEdges, hasOppositePins };
}

export function setPositionEdgeStyle(style = {}, edge, value) {
  const edges = parsePositionEdges(style).raw;
  const patch = {};
  if (style.inset !== undefined) {
    patch.inset = null;
    for (const k of ["top", "right", "bottom", "left"]) {
      if (edges[k] !== undefined) patch[k] = edges[k];
    }
  }
  patch[edge] = value === undefined || value === null || value === "" ? null : `${Math.round(value)}px`;
  return patch;
}

// ---------------------------------------------------------------------------------------------
// Filter drop-shadow(...) parser & formatter

const COLOR_TOKEN_RE = /(rgba?\([^)]*\)|hsla?\([^)]*\)|oklch\([^)]*\)|oklab\([^)]*\)|#[0-9a-f]{3,8}\b|var\(\s*--[A-Za-z0-9_-]+\s*\))/i;

export function parseDropShadowArgs(args) {
  const raw = String(args ?? "").trim();
  const colorMatch = COLOR_TOKEN_RE.exec(raw);
  let color = colorMatch?.[1];
  let rest = color ? raw.replace(color, "").trim() : raw;
  const tokens = splitSpace(rest);
  const nums = [];
  for (const tok of tokens) {
    const n = tok === "0" ? 0 : pxValue(tok);
    if (n !== undefined) nums.push(n);
    else if (!color && /^[a-z]+$/i.test(tok)) color = tok;
  }
  return {
    x: round(nums[0] ?? 0, 1),
    y: round(nums[1] ?? 4, 1),
    blur: round(Math.max(0, nums[2] ?? 8), 1),
    color: color ?? "rgba(0,0,0,0.25)",
  };
}

export function formatDropShadow(f) {
  return `drop-shadow(${round(f.x ?? 0, 1)}px ${round(f.y ?? 0, 1)}px ${round(Math.max(0, f.blur ?? 0), 1)}px ${f.color ?? "rgba(0,0,0,0.25)"})`;
}

// ---------------------------------------------------------------------------------------------
// Zero-Mystery Style Coverage Tracker: which style keys are visually represented for `n`?

/** Check whether `transform` only contains simple 2D rotate / flip handled by LayoutSection. */
function isSimpleTransform(t) {
  if (!t || t === "none") return true;
  const rest = String(t)
    .replace(/\brotate\([^)]*\)/gi, "")
    .replace(/\bscaleX\(\s*-?1\s*\)/gi, "")
    .replace(/\bscaleY\(\s*-?1\s*\)/gi, "")
    .replace(/\bscale\(\s*-?1\s*,\s*-?1\s*\)/gi, "")
    .trim();
  return rest === "";
}

/** Shorthands the panel shows as their parts, and the parts that have to be on show for that. */
const SHOWN_AS = {
  font: ["fontSize", "fontWeight", "fontFamily", "lineHeight"],
  flex: ["flexGrow", "flexShrink", "flexBasis"],
  flexFlow: ["flexDirection", "flexWrap"],
  placeItems: ["alignItems", "justifyItems"],
  placeContent: ["alignContent", "justifyContent"],
  placeSelf: ["alignSelf", "justifySelf"],
  ...Object.fromEntries(["padding", "margin"].flatMap((p) => [["Inline", ["Left", "Right"]], ["Block", ["Top", "Bottom"]]].flatMap(([axis, [a, b]]) => [[`${p}${axis}`, [`${p}${a}`, `${p}${b}`]], [`${p}${axis}Start`, [`${p}${a}`]], [`${p}${axis}End`, [`${p}${b}`]]]))),
  insetInline: ["left", "right"],
  insetBlock: ["top", "bottom"],
  inlineSize: ["width"],
  blockSize: ["height"],
};

/**
 * Return the Set of camelCase `node.style` keys that currently have a dedicated visual control
 * shown in the inspector for `n`. Any remaining key surfaces in "Other styles" so nothing is invisible.
 */
export function claimedStyleKeys(n, board) {
  const claimed = new Set();
  if (!n) return claimed;
  const s = n.style ?? {};
  const parent = n.parent ? board?.nodes?.[n.parent] : null;
  const inFlexParent = Boolean(parent && isFlex(parent));
  const inGridParent = Boolean(parent && isGrid(parent));

  // LayoutSection (Phase 1 + 2 + 3: margins, min/max, aspect-ratio, position, z-index, full 2D/3D transform, box-sizing, visibility)
  claimed.add("width");
  claimed.add("height");
  claimed.add("minWidth");
  claimed.add("maxWidth");
  claimed.add("minHeight");
  claimed.add("maxHeight");
  claimed.add("aspectRatio");
  claimed.add("zIndex");
  claimed.add("position");
  claimed.add("boxSizing");
  claimed.add("visibility");
  for (const k of ["margin", ...MARGIN_KEYS]) claimed.add(k);
  for (const k of ["transform", "transformOrigin", "translate", "scale", "rotate", "perspective"]) claimed.add(k);
  const abs = s.position === "absolute" || s.position === "fixed" || s.position === "sticky";
  if (!parent || abs || (!inFlexParent && !inGridParent) || s.right !== undefined || s.bottom !== undefined || s.inset !== undefined) {
    claimed.add("left");
    claimed.add("top");
    claimed.add("right");
    claimed.add("bottom");
    claimed.add("inset");
  }

  if (n.type === "frame") {
    claimed.add("overflow");
    claimed.add("overflowX");
    claimed.add("overflowY");
    // Padding is shown on Flex, Grid, and Free frames
    for (const k of ["padding", ...PAD_KEYS]) claimed.add(k);
  }

  // Flex / Grid container (Phase 2 adds reverse directions, space-around/evenly, baseline, align-content)
  if (n.type === "frame") {
    if (isFlex(n)) {
      claimed.add("display");
      claimed.add("flexDirection");
      claimed.add("justifyContent");
      claimed.add("alignItems");
      claimed.add("alignContent");
      claimed.add("flexWrap");
      claimed.add("gap");
      claimed.add("rowGap");
      claimed.add("columnGap");
    } else if (isGrid(n)) {
      for (const k of [
        "display",
        "gridTemplateColumns",
        "gridTemplateRows",
        "gridTemplateAreas",
        "gridAutoFlow",
        "gridAutoRows",
        "gridAutoColumns",
        "justifyItems",
        "alignItems",
        "justifyContent",
        "alignContent",
        "gap",
        "rowGap",
        "columnGap",
      ])
        claimed.add(k);
    } else if (!s.display || s.display === "block") {
      claimed.add("display");
    }
  }

  // Flex child controls (Phase 2: full flexGrow, flexShrink, flexBasis, alignSelf, order)
  if (inFlexParent && !abs) {
    for (const k of ["flexGrow", "flexShrink", "flexBasis", "alignSelf", "order"]) claimed.add(k);
  }

  // Grid child placement
  if (inGridParent && !abs) {
    for (const k of ["gridColumn", "gridColumnStart", "gridColumnEnd", "gridRow", "gridRowStart", "gridRowEnd", "gridArea", "justifySelf", "alignSelf"])
      claimed.add(k);
  }

  // LookSection (Appearance — Phase 3 adds clip-path, CSS mask-image, isolation, cursor, pointer-events, user-select)
  claimed.add("opacity");
  claimed.add("mixBlendMode");
  claimed.add("clipPath");
  claimed.add("maskImage");
  claimed.add("WebkitMaskImage");
  claimed.add("webkitMaskImage");
  claimed.add("isolation");
  claimed.add("cursor");
  claimed.add("pointerEvents");
  claimed.add("userSelect");
  if (n.type !== "text") {
    claimed.add("borderRadius");
    for (const k of RADIUS_KEYS) claimed.add(k);
    if (parseCornerSmoothing(n.style).custom === null) {
      claimed.add("cornerShape");
      for (const k of CORNER_SHAPE_KEYS) claimed.add(k);
    }
  }

  // FillSection (shown on frames, not text/image/video/svg)
  if (n.type !== "text" && n.type !== "image" && n.type !== "video" && n.type !== "svg") {
    claimed.add("background");
    claimed.add("backgroundColor");
    claimed.add("backgroundImage");
    claimed.add("backgroundSize");
    claimed.add("backgroundPosition");
    claimed.add("backgroundRepeat");
  }

  // LineSection: Stroke (border) & Outline
  if (n.type !== "svg") {
    for (const k of BORDER_STYLE_KEYS) claimed.add(k);
  }
  for (const k of ["outline", "outlineWidth", "outlineStyle", "outlineColor", "outlineOffset"]) claimed.add(k);

  // ShadowSection
  if (n.type === "text") claimed.add("textShadow");
  else if (n.type !== "svg") claimed.add("boxShadow");

  // FiltersSection
  for (const k of ["filter", "backdropFilter", "WebkitBackdropFilter", "webkitBackdropFilter"]) claimed.add(k);

  // TypeSection (Phase 2: italic, decoration details, truncation/wrapping, numeric/caps, word-spacing/indent)
  if (n.type === "text") {
    for (const k of [
      "fontFamily",
      "fontWeight",
      "fontStyle",
      "fontSize",
      "lineHeight",
      "letterSpacing",
      "wordSpacing",
      "textIndent",
      "textAlign",
      "color",
      "textTransform",
      "textDecoration",
      "textDecorationLine",
      "textDecorationColor",
      "textDecorationStyle",
      "textDecorationThickness",
      "textUnderlineOffset",
      "whiteSpace",
      "textOverflow",
      "textWrap",
      "textWrapMode",
      "textWrapStyle",
      "whiteSpaceCollapse",
      "webkitTextFillColor",
      "WebkitTextFillColor",
      "wordBreak",
      "overflowWrap",
      "WebkitLineClamp",
      "webkitLineClamp",
      "WebkitBoxOrient",
      "webkitBoxOrient",
      "fontVariantNumeric",
      "fontVariantCaps",
      "WebkitTextStroke",
      "webkitTextStroke",
      "WebkitTextStrokeWidth",
      "webkitTextStrokeWidth",
      "WebkitTextStrokeColor",
      "webkitTextStrokeColor",
      "backgroundColor",
    ])
      claimed.add(k);
    if (hasTextGradient(s)) {
      for (const k of ["background", "backgroundImage", "backgroundClip", "WebkitBackgroundClip", "webkitBackgroundClip", "WebkitTextFillColor", "webkitTextFillColor"])
        claimed.add(k);
    }
    if (s.WebkitLineClamp || s.webkitLineClamp || s.textOverflow === "ellipsis") {
      claimed.add("overflow");
      if (s.display === "-webkit-box") claimed.add("display");
    }
  }

  // Image / Video (Phase 2: all objectFit values + objectPosition)
  if (n.type === "image" || n.type === "video") {
    claimed.add("objectFit");
    claimed.add("objectPosition");
  }

  // A shorthand is shown by the sections that show its parts.
  for (const [k, parts] of Object.entries(SHOWN_AS)) if (s[k] !== undefined && parts.every((p) => claimed.has(p))) claimed.add(k);

  // Vector tint
  if (n.type === "svg" && s.color !== undefined) claimed.add("color");

  return claimed;
}

/** Return `[key, value]` entries on `n.style` that aren't visually controlled by another section. */
export function unclaimedStyleEntries(n, board, shown = []) {
  if (!n?.style) return [];
  const claimed = claimedStyleKeys(n, board);
  for (const k of shown) claimed.add(k);
  return Object.entries(n.style).filter(([k, v]) => v !== undefined && v !== null && v !== "" && !claimed.has(k));
}

/** Extract the first CSS color token inside a style value (if any), for inline swatch editing. */
export function firstColorIn(value) {
  const m = COLOR_TOKEN_RE.exec(String(value ?? ""));
  return m ? m[1] : null;
}

/** Everyday CSS properties for quick-add autocomplete in the inspector. */
export const CSS_PROP_SUGGESTIONS = [
  "margin",
  "margin-top",
  "margin-right",
  "margin-bottom",
  "margin-left",
  "padding",
  "min-width",
  "max-width",
  "min-height",
  "max-height",
  "aspect-ratio",
  "corner-shape",
  "z-index",
  "position",
  "inset",
  "top",
  "right",
  "bottom",
  "left",
  "overflow-x",
  "overflow-y",
  "box-sizing",
  "visibility",
  "display",
  "flex-shrink",
  "flex-grow",
  "flex-basis",
  "align-self",
  "align-content",
  "order",
  "font-style",
  "white-space",
  "text-overflow",
  "-webkit-line-clamp",
  "text-wrap",
  "word-break",
  "overflow-wrap",
  "word-spacing",
  "text-indent",
  "text-decoration-color",
  "text-decoration-style",
  "text-decoration-thickness",
  "text-underline-offset",
  "font-variant-numeric",
  "font-variant-caps",
  "-webkit-text-stroke",
  "-webkit-text-fill-color",
  "background-clip",
  "background-position",
  "background-repeat",
  "background-size",
  "background-blend-mode",
  "object-position",
  "object-fit",
  "transform",
  "transform-origin",
  "perspective",
  "clip-path",
  "mask-image",
  "isolation",
  "cursor",
  "pointer-events",
  "user-select",
];
