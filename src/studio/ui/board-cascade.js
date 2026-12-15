// A layer's CSS as the browser reads it, for the panel to show: what a later property overrides left
// out, shorthands written out, tokens that aren't colours replaced by what they come to, and what the
// layer takes from the frames round it. The canvas draws this; a control that read the raw style
// would say something else.
import { SHORTHANDS, pxValue, round } from "./board-core.js";
import { kebabProp, splitSpace } from "./board-css.js";
import { normalizeColor, resolveVars, tokenRef } from "./controls.js";

// ---------------------------------------------------------------------------------------------
// Variables: the board's tokens, and the ones set on a layer (`--edge: …`), which count inside it

const scopes = new WeakMap();

/** The variables a layer's CSS can use, as a list of tokens: the board's own list when no frame round it sets any. */
export function scopeOf(board, id) {
  if (!board) return [];
  let of = scopes.get(board);
  if (!of) scopes.set(board, (of = new Map()));
  if (!id || !board.nodes[id]) return board.tokens;
  const had = of.get(id);
  if (had) return had;
  const n = board.nodes[id];
  const outer = n.parent ? scopeOf(board, n.parent) : board.tokens;
  const own = Object.entries(n.style).filter(([k, v]) => k.startsWith("--") && v !== "" && v !== null && v !== undefined);
  let got = outer;
  if (own.length) {
    // A variable is worked out where it's set, so one that uses another keeps what it came to there.
    const outerMap = new Map(outer.map((t) => [t.name, t.value]));
    const map = new Map();
    for (let i = 0; i < outer.length; i++) map.set(outer[i].name, resolveVars(outer[i].value, outerMap).trim());
    for (const [k, v] of own) map.set(k, String(v));
    got = [];
    for (const [name, value] of map) got.push({ name, value: resolveVars(value, map).trim() });
  }
  of.set(id, got);
  return got;
}

/** Where a variable a layer uses is set: the layer or frame whose style has it, or null for the board's tokens. */
export function variableOwner(board, id, name) {
  for (let n = board.nodes[id]; n; n = n.parent ? board.nodes[n.parent] : null) if (n.style[name] !== undefined) return n.id;
  return null;
}

/** Each var() in a value, with where it starts and ends (brackets inside it counted). */
function varsIn(s) {
  const out = [];
  for (let i = s.indexOf("var("); i >= 0; i = s.indexOf("var(", i)) {
    let end = i + 3;
    for (let d = 0; end < s.length; end++) {
      if (s[end] === "(") d++;
      else if (s[end] === ")" && --d === 0) break;
    }
    out.push({ at: i, end: end + 1, css: s.slice(i, end + 1) });
    i = end + 1;
  }
  return out;
}

const isColor = (v) => Boolean(normalizeColor(v)) || /^(currentcolor|color-mix\(|light-dark\()/i.test(v);

/** A value with its tokens replaced by what they come to, except colours, which keep their token's name. */
export function inlineSizes(value, scope) {
  const s = String(value);
  if (!s.includes("var(")) return s;
  let out = "";
  let i = 0;
  for (const v of varsIn(s)) {
    const got = resolveVars(v.css, scope).trim();
    out += s.slice(i, v.at) + (got && !isColor(got) ? got : v.css);
    i = v.end;
  }
  return out + s.slice(i);
}

/** The token a value takes its size, font or word from (not a colour, which its field names itself), or null. */
export function sizeToken(value, scope) {
  const s = String(value ?? "");
  if (!s.includes("var(")) return null;
  for (const v of varsIn(s)) {
    const got = resolveVars(v.css, scope).trim();
    if (got && !isColor(got)) return /var\(\s*(--[A-Za-z0-9_-]+)/.exec(v.css)?.[1] ?? null;
  }
  return null;
}

// ---------------------------------------------------------------------------------------------
// Lengths

/** A length in px, whatever it's written in (rem, em, pt, calc()), or undefined for a share, a word or a view's size. */
export function lengthPx(v, fontSize = 16) {
  const plain = pxValue(v);
  if (plain !== undefined) return plain;
  const t = String(v ?? "").trim().toLowerCase();
  if (!/^(-?[\d.]|\.|calc\(|min\(|max\(|clamp\()/.test(t) || /%|v[wh]\b|cq|\bfr\b/.test(t) || typeof CSSNumericValue === "undefined") return undefined;
  const abs = t.replace(/(-?\d*\.?\d+)rem\b/g, (_, n) => `${Number(n) * 16}px`).replace(/(-?\d*\.?\d+)em\b/g, (_, n) => `${Number(n) * fontSize}px`);
  try {
    return round(CSSNumericValue.parse(abs).to("px").value, 2);
  } catch {
    return undefined;
  }
}

// Properties whose sizes the panel shows in px. Letter spacing keeps its em, and a line height its multiplier.
const LENGTHS = new Set([
  ...["padding", "margin"].flatMap((p) => [p, `${p}Top`, `${p}Right`, `${p}Bottom`, `${p}Left`]),
  "gap", "rowGap", "columnGap", "borderRadius", ...SHORTHANDS.borderRadius, "outlineOffset", "textIndent", "wordSpacing", "textUnderlineOffset", "textDecorationThickness",
  "borderWidth", "borderTopWidth", "borderRightWidth", "borderBottomWidth", "borderLeftWidth", "outlineWidth",
]);
const inPx = (v, fs) =>
  splitSpace(v)
    .map((w) => {
      const n = pxValue(w) === undefined ? lengthPx(w, fs) : undefined;
      return n === undefined ? w : `${n}px`;
    })
    .join(" ");

// ---------------------------------------------------------------------------------------------
// Shorthands the panel shows as their parts

/** A shorthand's parts as the browser takes it apart. */
let scratch;
function partsOf(short, value, parts) {
  scratch ??= document.createElement("i");
  scratch.style.cssText = "";
  scratch.style[short] = value;
  if (!scratch.style.length) return null;
  return Object.fromEntries(parts.map((p) => [p, scratch.style[p]]).filter(([, v]) => v !== "" && v !== undefined));
}

const pair = (start, end) => (v) => {
  const [a, b = a] = splitSpace(v);
  return { [start]: a, [end]: b };
};
const FONT_PARTS = ["fontStyle", "fontVariantCaps", "fontWeight", "fontStretch", "fontSize", "lineHeight", "fontFamily"];
const WRITTEN_OUT = {
  font: (v, raw, scope) => {
    const got = partsOf("font", v, FONT_PARTS);
    if (!got?.fontSize) return null;
    for (const k of ["fontStyle", "fontVariantCaps", "fontStretch", "lineHeight"]) if (got[k] === "normal" || got[k] === "100%") delete got[k];
    // The family is often a token (font: 400 14px/20px var(--mono)): the layer keeps following it.
    const last = varsIn(raw).pop();
    if (last && last.end === raw.trimEnd().length && partsOf("fontFamily", resolveVars(last.css, scope), ["fontFamily"])?.fontFamily === got.fontFamily) got.fontFamily = last.css;
    return got;
  },
  flex: (v) => partsOf("flex", v, SHORTHANDS.flex),
  flexFlow: (v) => partsOf("flexFlow", v, SHORTHANDS.flexFlow),
  placeItems: (v) => partsOf("placeItems", v, SHORTHANDS.placeItems),
  placeContent: (v) => partsOf("placeContent", v, SHORTHANDS.placeContent),
  placeSelf: (v) => partsOf("placeSelf", v, SHORTHANDS.placeSelf),
  paddingInline: pair("paddingLeft", "paddingRight"),
  paddingBlock: pair("paddingTop", "paddingBottom"),
  marginInline: pair("marginLeft", "marginRight"),
  marginBlock: pair("marginTop", "marginBottom"),
  insetInline: pair("left", "right"),
  insetBlock: pair("top", "bottom"),
  paddingInlineStart: (v) => ({ paddingLeft: v }),
  paddingInlineEnd: (v) => ({ paddingRight: v }),
  paddingBlockStart: (v) => ({ paddingTop: v }),
  paddingBlockEnd: (v) => ({ paddingBottom: v }),
  marginInlineStart: (v) => ({ marginLeft: v }),
  marginInlineEnd: (v) => ({ marginRight: v }),
  marginBlockStart: (v) => ({ marginTop: v }),
  marginBlockEnd: (v) => ({ marginBottom: v }),
  inlineSize: (v) => ({ width: v }),
  blockSize: (v) => ({ height: v }),
  textDecoration: (v) => {
    const out = { textDecorationLine: "none" };
    const lines = [];
    const rest = [];
    for (const w of splitSpace(v)) {
      const low = w.toLowerCase();
      if (/^(underline|overline|line-through|blink|none)$/.test(low)) lines.push(low);
      else if (/^(solid|double|dotted|dashed|wavy)$/.test(low)) out.textDecorationStyle = low;
      else if (/^(auto|from-font|-?[\d.]+(px|em|rem|%)?)$/.test(low)) out.textDecorationThickness = low;
      else rest.push(w);
    }
    if (lines.length) out.textDecorationLine = lines.join(" ");
    if (rest.length) out.textDecorationColor = rest.join(" ");
    return out;
  },
};

/** The properties the panel writes out of their shorthand: each shown by the sections that show its parts. */
export const PARTS_SHOWN = new Set(Object.keys(WRITTEN_OUT));

// The panel's own code takes these apart, tokens and all.
const AS_WRITTEN = new Set(["background", "backgroundImage", "boxShadow", "textShadow"]);

const CORNER_SHAPE_PROPS = new Set(["cornerShape", "cornerTopLeftShape", "cornerTopRightShape", "cornerBottomRightShape", "cornerBottomLeftShape"]);
const CORNER_SHAPE_TOKEN = /^(?:round|squircle|bevel|scoop|notch|square|superellipse\(\s*[+-]?(?:\d+\.?\d*|\.\d+|infinity)\s*\))$/i;

const taken = new Map();
/** Whether the browser takes a value: one it doesn't is left out, as it is on the canvas. */
function accepts(key, value) {
  if (key.startsWith("--") || value.includes("var(")) return true;
  if (CORNER_SHAPE_PROPS.has(key)) {
    const parts = splitSpace(value);
    if (parts.length >= 1 && parts.length <= 4 && parts.every((w) => CORNER_SHAPE_TOKEN.test(w))) return true;
  }
  const ask = `${key}:${value}`;
  let ok = taken.get(ask);
  if (ok === undefined) {
    if (taken.size > 5000) taken.clear();
    taken.set(ask, (ok = CSS.supports(kebabProp(key), value)));
  }
  return ok;
}

// ---------------------------------------------------------------------------------------------
// The layer's own style, and what it inherits

const WRAP_OF = { normal: ["collapse", "wrap"], nowrap: ["collapse", "nowrap"], pre: ["preserve", "nowrap"], "pre-wrap": ["preserve", "wrap"], "pre-line": ["preserve-breaks", "wrap"], "break-spaces": ["break-spaces", "wrap"] };

/** white-space and text-wrap, however they're written (text-wrap-mode, text-wrap-style), as the two words the panel offers. */
function readWrapping(style, key, value) {
  const [space, mode] = WRAP_OF[style.whiteSpace ?? "normal"] ?? WRAP_OF.normal;
  const say = (s, m) => (style.whiteSpace = Object.keys(WRAP_OF).find((k) => WRAP_OF[k][0] === s && WRAP_OF[k][1] === m) ?? (m === "nowrap" ? "nowrap" : "normal"));
  if (key === "textWrapMode") say(space, value);
  else if (key === "whiteSpaceCollapse") say(value, mode);
  else if (key === "textWrapStyle") style.textWrap = value;
  else {
    const words = splitSpace(value);
    if (words.includes("nowrap") || words.includes("wrap")) say(space, words.includes("nowrap") ? "nowrap" : "wrap");
    else say(space, "wrap");
    style.textWrap = words.find((w) => w !== "nowrap" && w !== "wrap") ?? "auto";
  }
}

const styleReadCache = new WeakMap();

/** A layer's own CSS as the browser reads it. Cached by (n.style, scope) so unrelated board edits never re-parse untouched layers. */
export function readStyle(board, n) {
  if (!n) return {};
  const scope = scopeOf(board, n.id);
  const st = n.style;
  let byScope = styleReadCache.get(st);
  const hasRelative = st.fontSize !== undefined && pxValue(st.fontSize) === undefined;
  const inhFontKey = hasRelative ? inheritedStyle(board, n).fontSize?.value ?? "" : "";
  if (byScope) {
    const hit = byScope.get(scope);
    if (hit && hit.inhFontKey === inhFontKey) return hit.out;
  }
  const out = {};
  const put = (k, v) => {
    delete out[k];
    for (const part of SHORTHANDS[k] ?? []) delete out[part];
    out[k] = v;
  };
  for (const [k, value] of Object.entries(st)) {
    if (value === null || value === undefined || value === "") continue;
    const raw = String(value);
    const v = AS_WRITTEN.has(k) ? raw : inlineSizes(raw, scope);
    if (!accepts(k, v)) continue;
    if (k === "textWrapMode" || k === "textWrapStyle" || k === "whiteSpaceCollapse" || k === "textWrap") {
      readWrapping(out, k, v);
      continue;
    }
    const parts = WRITTEN_OUT[k]?.(v, raw, scope);
    if (parts) {
      for (const p of SHORTHANDS[k] ?? []) delete out[p];
      for (const [p, x] of Object.entries(parts)) put(p, x);
    } else put(k, v);
  }
  if (out.textWrap === "auto" || out.textWrap === "wrap") delete out.textWrap;
  // A font's family can have come out of `font` as its token.
  if (out.fontFamily?.includes("var(")) out.fontFamily = inlineSizes(out.fontFamily, scope);
  // "inherit" and the like leave the layer with what it takes from round it.
  for (const k of INHERITED) if (/^(inherit|unset|revert)$/i.test(out[k] ?? "")) delete out[k];
  const needsPx = Object.keys(out).filter((k) => LENGTHS.has(k) && /[a-z(]/i.test(out[k].replace(/px\b/g, "")));
  if (out.fontSize !== undefined && pxValue(out.fontSize) === undefined) {
    const round1 = fontSizeOf(board, n, out.fontSize);
    if (round1 !== undefined) out.fontSize = `${round1}px`;
  }
  if (needsPx.length) {
    const fs = pxValue(out.fontSize) ?? pxValue(inheritedStyle(board, n).fontSize?.value) ?? 16;
    for (const k of needsPx) out[k] = inPx(out[k], fs);
  }
  if (/calc\(|r?em\b/.test(out.lineHeight ?? "")) {
    const px = lengthPx(out.lineHeight, pxValue(out.fontSize) ?? pxValue(inheritedStyle(board, n).fontSize?.value) ?? 16);
    if (px !== undefined) out.lineHeight = `${px}px`;
  }
  if (!byScope) styleReadCache.set(st, (byScope = new WeakMap()));
  byScope.set(scope, { inhFontKey, out });
  return out;
}

const FONT_WORDS = { "xx-small": 9, "x-small": 10, small: 13, medium: 16, large: 18, "x-large": 24, "xx-large": 32, "xxx-large": 48 };
/** A font size in px: a share or em of the size round the layer. */
function fontSizeOf(board, n, value) {
  const t = value.trim().toLowerCase();
  if (FONT_WORDS[t]) return FONT_WORDS[t];
  const around = pxValue(inheritedStyle(board, n).fontSize?.value) ?? 16;
  const pct = /^([\d.]+)%$/.exec(t);
  return pct ? round((around * Number(pct[1])) / 100, 2) : lengthPx(t, around);
}

/** What text takes from the frames round it. */
const INHERITED = ["fontFamily", "fontSize", "fontWeight", "fontStyle", "lineHeight", "letterSpacing", "wordSpacing", "textIndent", "textAlign", "textTransform", "color", "whiteSpace", "textWrap", "wordBreak", "overflowWrap", "fontVariantNumeric", "fontVariantCaps", "webkitTextFillColor", "visibility", "cursor"];
// What the canvas starts from (.bd-world in styles.css).
const START = { fontFamily: "Inter", fontSize: "16px", fontWeight: "400", color: "#000000" };
for (const k of Object.keys(START)) START[k] = { value: START[k], from: null };
Object.freeze(START);

const inheritedByStyle = new WeakMap();

/** What a layer inherits: for each property, its value (sizes in px, colours worked out) and the frame it comes from. */
export function inheritedStyle(board, n) {
  const p = n?.parent ? board.nodes[n.parent] : null;
  if (!p) return START;
  const above = inheritedStyle(board, p);
  const scope = scopeOf(board, p.id);
  let byAbove = inheritedByStyle.get(p.style);
  if (byAbove) {
    const hit = byAbove.get(above);
    if (hit && hit.scope === scope && hit.id === p.id) return hit.out;
  }
  const own = readStyle(board, p);
  const out = { ...above };
  const fs = pxValue(own.fontSize) ?? pxValue(above.fontSize.value) ?? 16;
  for (const k of INHERITED) {
    let v = own[k] ?? (k === "webkitTextFillColor" ? own.WebkitTextFillColor : undefined);
    if (v === undefined) continue;
    // A size in em is worked out on the frame that sets it; a colour through that frame's own variables.
    if (k === "letterSpacing" && /em$/i.test(v)) v = `${lengthPx(v, fs) ?? 0}px`;
    if (k === "lineHeight" && /%$/.test(v)) v = `${round((parseFloat(v) * fs) / 100, 2)}px`;
    const token = k === "color" ? tokenRef(v) : null;
    if (v.includes("var(")) v = resolveVars(v, scope).trim();
    if (v) out[k] = { value: v, from: p.id, ...(token ? { token } : {}) };
  }
  if (!byAbove) inheritedByStyle.set(p.style, (byAbove = new WeakMap()));
  byAbove.set(above, { scope, id: p.id, out });
  return out;
}

// ---------------------------------------------------------------------------------------------
// Changes

/**
 * A change to a layer's style that counts whatever the layer already has: a shorthand that holds what's
 * being changed (`font`, when the size is) is written out into its parts first, so the rest of it stays.
 */
export function partsPatch(board, n, patch) {
  const first = {};
  for (const [k, value] of Object.entries(n.style)) {
    if (!WRITTEN_OUT[k] || (patch[k] !== undefined && patch[k] !== null)) continue;
    const raw = String(value);
    const scope = scopeOf(board, n.id);
    const parts = WRITTEN_OUT[k](inlineSizes(raw, scope), raw, scope);
    if (!parts) continue;
    const covers = [...Object.keys(parts), ...(SHORTHANDS[k] ?? [])];
    // A padding written as padding-inline is changed by `padding` too.
    const whole = /^(padding|margin|inset)(Inline|Block)/.exec(k)?.[1];
    if (!covers.some((p) => p in patch) && !(whole && whole in patch) && !(k in patch)) continue;
    first[k] = null;
    const now = readStyle(board, n);
    for (const p of Object.keys(parts)) if (now[p] !== undefined) first[p] = n.style[p] !== undefined && keyAfter(n.style, p, k) ? n.style[p] : parts[p];
  }
  // Wrapping the panel sets as white-space and text-wrap, however the layer has it.
  if ("whiteSpace" in patch) for (const k of ["textWrapMode", "whiteSpaceCollapse"]) if (n.style[k] !== undefined) first[k] = null;
  if ("textWrap" in patch) for (const k of ["textWrapMode", "textWrapStyle"]) if (n.style[k] !== undefined) first[k] = null;
  return Object.keys(first).length ? { ...first, ...patch } : patch;
}
const keyAfter = (style, a, b) => {
  const keys = Object.keys(style);
  return keys.indexOf(a) > keys.indexOf(b);
};
