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

/** Parse one CSS border/outline shorthand (e.g. "1px solid #BACBDB" or "none"). */
export function parseBorderShorthand(v) {
  if (v === undefined || v === null) return null;
  const raw = String(v).trim();
  if (!raw || raw === "none" || raw === "0" || raw === "0px") return null;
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
  if (style === "none" || style === "hidden") return null;
  const w = width ?? 1;
  if (w <= 0) return null;
  return {
    width: round(w, 2),
    style: style ?? "solid",
    color: colorParts.join(" ").trim() || "currentColor",
  };
}

const CAP = { top: "Top", right: "Right", bottom: "Bottom", left: "Left" };

/**
 * Parse every CSS border shorthand and per-side longhand on `style` into
 * `{ top, right, bottom, left }` where each entry is `{ width, style, color } | null`.
 */
export function parseBorders(style = {}) {
  const s = style ?? {};
  const init = () => ({ width: 0, style: "none", color: "currentColor", touched: false });
  const sides = { top: init(), right: init(), bottom: init(), left: init() };

  const applyOne = (side, parsed) => {
    if (!parsed) {
      sides[side] = { width: 0, style: "none", color: "currentColor", touched: true };
    } else {
      sides[side] = { width: parsed.width, style: parsed.style, color: parsed.color, touched: true };
    }
  };

  // 1. Shorthand `border`
  if (s.border !== undefined) {
    const b = parseBorderShorthand(s.border);
    for (const side of BORDER_SIDES) applyOne(side, b);
  }

  // 2. Multi-value `borderWidth`, `borderStyle`, `borderColor`
  if (s.borderWidth !== undefined) {
    const vals = expandBox(splitSpace(s.borderWidth));
    BORDER_SIDES.forEach((side, i) => {
      const w = parseBorderWidth(vals[i]);
      if (w !== undefined) {
        sides[side].width = round(w, 2);
        sides[side].touched = true;
      }
    });
  }
  if (s.borderStyle !== undefined) {
    const vals = expandBox(splitSpace(s.borderStyle));
    BORDER_SIDES.forEach((side, i) => {
      if (vals[i]) {
        sides[side].style = vals[i].toLowerCase();
        sides[side].touched = true;
      }
    });
  }
  if (s.borderColor !== undefined) {
    const vals = expandBox(splitSpace(s.borderColor));
    BORDER_SIDES.forEach((side, i) => {
      if (vals[i]) {
        sides[side].color = vals[i];
        sides[side].touched = true;
      }
    });
  }

  // 3. Per-side shorthands (`borderTop`, `borderRight`, `borderBottom`, `borderLeft`)
  for (const side of BORDER_SIDES) {
    const k = `border${CAP[side]}`;
    if (s[k] !== undefined) applyOne(side, parseBorderShorthand(s[k]));
  }

  // 4. Per-side longhands (`borderTopWidth`, `borderTopStyle`, `borderTopColor`, ...)
  for (const side of BORDER_SIDES) {
    const p = `border${CAP[side]}`;
    if (s[`${p}Width`] !== undefined) {
      const w = parseBorderWidth(s[`${p}Width`]);
      if (w !== undefined) {
        sides[side].width = round(w, 2);
        sides[side].touched = true;
      }
    }
    if (s[`${p}Style`] !== undefined) {
      sides[side].style = String(s[`${p}Style`]).trim().toLowerCase();
      sides[side].touched = true;
    }
    if (s[`${p}Color`] !== undefined) {
      sides[side].color = String(s[`${p}Color`]).trim();
      sides[side].touched = true;
    }
  }

  // 5. Materialize active sides (in CSS, border-style: none or width 0 paints nothing;
  //    however if only borderWidth or borderTopWidth > 0 was set without style, treat style as solid if borderStyle wasn't explicitly none).
  const out = {};
  for (const side of BORDER_SIDES) {
    const b = sides[side];
    if (!b.touched || b.width <= 0 || b.style === "none" || b.style === "hidden") {
      out[side] = null;
    } else {
      out[side] = { width: round(b.width, 2), style: b.style || "solid", color: b.color || "currentColor" };
    }
  }
  return out;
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
  let base = s.outline !== undefined ? parseBorderShorthand(s.outline) : null;
  const hasLong = s.outlineWidth !== undefined || s.outlineStyle !== undefined || s.outlineColor !== undefined;
  if (!base && !hasLong) return null;
  const width = s.outlineWidth !== undefined ? parseBorderWidth(s.outlineWidth) ?? 0 : base?.width ?? 1;
  const st = s.outlineStyle !== undefined ? String(s.outlineStyle).trim().toLowerCase() : base?.style ?? "solid";
  const color = s.outlineColor !== undefined ? String(s.outlineColor).trim() : base?.color ?? "currentColor";
  if (width <= 0 || st === "none" || st === "hidden") return null;
  return { width: round(width, 2), style: st, color };
}

// ---------------------------------------------------------------------------------------------
// Corner radius with px / % unit support

function parseLenUnit(v) {
  if (v === undefined || v === null) return null;
  const t = String(v).trim().split("/")[0].trim();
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
  const nx = normOverflow(x);
  const ny = normOverflow(y);
  if (nx === "visible" && ny === "visible") return { overflow: null, overflowX: null, overflowY: null };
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

  // LayoutSection
  claimed.add("width");
  claimed.add("height");
  if (isSimpleTransform(s.transform)) claimed.add("transform");
  const abs = s.position === "absolute" || s.position === "fixed";
  if (!parent || abs || (!inFlexParent && !inGridParent)) {
    claimed.add("left");
    claimed.add("top");
    claimed.add("right");
    claimed.add("bottom");
    claimed.add("inset");
  }
  if (s.position === "absolute" && (inFlexParent || inGridParent || !parent)) claimed.add("position");
  else if (s.position === "relative" && n.type === "frame") claimed.add("position");

  if (n.type === "frame") {
    claimed.add("overflow");
    claimed.add("overflowX");
    claimed.add("overflowY");
    // Padding is shown on Flex, Grid, and Free frames
    for (const k of ["padding", ...PAD_KEYS]) claimed.add(k);
  }

  // Flex / Grid container
  if (n.type === "frame") {
    if (isFlex(n)) {
      claimed.add("display");
      if (!s.flexDirection || s.flexDirection === "row" || s.flexDirection === "column") claimed.add("flexDirection");
      if (!s.justifyContent || /^(flex-start|start|center|flex-end|end|space-between)$/.test(s.justifyContent)) claimed.add("justifyContent");
      if (!s.alignItems || /^(flex-start|start|center|flex-end|end|stretch)$/.test(s.alignItems)) claimed.add("alignItems");
      if (!s.flexWrap || s.flexWrap === "wrap" || s.flexWrap === "nowrap") claimed.add("flexWrap");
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

  // Flex child sizing (Fill mode only — flexShrink, order, non-stretch alignSelf stay visible in Other styles!)
  if (inFlexParent && !abs) {
    const wMode = board ? sizeWord(board, n.id, "width") : "";
    const hMode = board ? sizeWord(board, n.id, "height") : "";
    if (wMode === "fill" || hMode === "fill") {
      if (s.flexGrow === "1") claimed.add("flexGrow");
      if (s.flexBasis === "0px" || s.flexBasis === "0") claimed.add("flexBasis");
      if (s.alignSelf === "stretch") claimed.add("alignSelf");
    }
  }

  // Grid child placement
  if (inGridParent && !abs) {
    for (const k of ["gridColumn", "gridColumnStart", "gridColumnEnd", "gridRow", "gridRowStart", "gridRowEnd", "gridArea", "justifySelf", "alignSelf"])
      claimed.add(k);
  }

  // LookSection (Appearance)
  claimed.add("opacity");
  claimed.add("mixBlendMode");
  if (n.type !== "text") {
    claimed.add("borderRadius");
    for (const k of RADIUS_KEYS) claimed.add(k);
  }

  // FillSection (shown on frames, not text/image/video/svg)
  if (n.type !== "text" && n.type !== "image" && n.type !== "video" && n.type !== "svg") {
    claimed.add("background");
    claimed.add("backgroundColor");
    claimed.add("backgroundImage");
    if (!s.backgroundSize || /^(cover|contain|auto)(\s*,\s*(cover|contain|auto))*$/.test(s.backgroundSize.trim())) claimed.add("backgroundSize");
    if (!s.backgroundPosition || /^center(\s*,\s*center)*$/.test(s.backgroundPosition.trim())) claimed.add("backgroundPosition");
    if (!s.backgroundRepeat || /^(no-repeat|repeat)(\s*,\s*(no-repeat|repeat))*$/.test(s.backgroundRepeat.trim())) claimed.add("backgroundRepeat");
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

  // TypeSection
  if (n.type === "text") {
    for (const k of ["fontFamily", "fontWeight", "fontSize", "lineHeight", "letterSpacing", "textAlign", "color", "textTransform", "textDecoration", "textDecorationLine"])
      claimed.add(k);
  }

  // Image / Video
  if (n.type === "image" || n.type === "video") {
    if (!s.objectFit || /^(cover|contain|fill)$/.test(s.objectFit)) claimed.add("objectFit");
  }

  // Vector tint
  if (n.type === "svg" && s.color !== undefined) claimed.add("color");

  return claimed;
}

/** Return `[key, value]` entries on `n.style` that aren't visually controlled by another section. */
export function unclaimedStyleEntries(n, board) {
  if (!n?.style) return [];
  const claimed = claimedStyleKeys(n, board);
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
