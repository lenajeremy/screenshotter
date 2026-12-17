// Copied from src/board/core.ts by scripts/shared.mjs: change it there.
/**
 * Boards: designs made of real HTML and CSS, laid out on pages of artboards, that agents and people
 * edit together. A board is a tree of layers (frames, text, images and vectors), each with its CSS.
 *
 * This module is pure (no Node or DOM APIs; its only import is the shader model beside it, as pure)
 * so the engine and the Studio's canvas share it: the canvas loads the compiled file as
 * /ui/board-core.js (and the shader model as /ui/shaders.js). Everything that changes a board goes
 * through `applyOps`, which also returns the steps that undo it.
 */
import { CUSTOM_SHADER, cleanShaderCode, scaledShader, shaderAttrs, shaderBoxStyle, shaderCanvas, shaderCode, shaderFromAttrs, shaderPresetName, shaderWords, presetOf, type BoardShader, type ShaderSpec } from "./shaders.js";
export * from "./shaders.js";
import { cleanEffects, effectsAttrs, effectsFromAttrs, effectsWords, scaledEffects, type LayerEffect } from "./effects.js";
export * from "./effects.js";
import { cleanInteractions, cloneInteractions, interactionsAttrs, interactionsFromAttrs, interactionsWords, remapInteractions, type Interaction } from "./interactions.js";
export * from "./interactions.js";

export type NodeType = "frame" | "text" | "image" | "svg" | "vector" | "video";

/** How a video plays in Preview (and the page it becomes): Figma's settings, autoplay, loop and sound. */
export interface VideoSettings {
  autoplay?: boolean;
  loop?: boolean;
  /** Sound off. */
  muted?: boolean;
}

/** A video's settings with the defaults filled in: like Figma, it autoplays and loops, with sound. */
export const videoSettings = (n: Pick<BoardNode, "video">): Required<VideoSettings> => ({
  autoplay: n.video?.autoplay ?? true,
  loop: n.video?.loop ?? true,
  muted: n.video?.muted ?? false,
});
/** CSS properties in camelCase ("backgroundColor", "--brand" for custom properties), values as CSS. */
export type Style = Record<string, string>;

export interface BoardNode {
  id: string;
  type: NodeType;
  name: string;
  /** The frame it sits in; null for a layer on the page itself (an artboard, usually). */
  parent: string | null;
  children?: string[];
  style: Style;
  /** A text layer's words, as inline HTML (<b>, <span style>, <br>…). */
  text?: string;
  /** An image layer's picture, or a video layer's video: a file path, a URL or a data: URI. */
  src?: string;
  /**
   * A video layer's still: a picture of its first frame. The canvas shows it until the video is
   * played (as Figma does), and pictures of the board (exports, thumbnails, screenshots) use it.
   */
  poster?: string;
  /** A video layer's playback in Preview. */
  video?: VideoSettings;
  /**
   * A vector drawn as one piece: its <svg> markup. Without it, an svg layer's parts (its shapes,
   * paths, groups and words) are vector layers of their own, inside it.
   */
  svg?: string;
  /** A part of a vector (inside an svg layer): its SVG element (rect, circle, path, g, text…). */
  tag?: string;
  /** SVG attributes: on an svg layer, its <svg>'s (viewBox, fill…); on a part, its element's (x, d, fill…). */
  attrs?: Record<string, string>;
  /** An svg layer's gradients, patterns, clip paths, masks, filters and symbols, as SVG markup. */
  defs?: string;
  /** A vector layer drawn from one of Screenshotter's shapes (arrow, star, badge…): its settings, which `svg` is drawn from. */
  shape?: Record<string, unknown>;
  hidden?: boolean;
  locked?: boolean;
  /** A component: the main one, which its copies follow. */
  isComponent?: boolean;
  /** A component set: a frame holding component variants (direct child frames with `isComponent: true`). */
  isComponentSet?: boolean;
  /** On a variant inside a component set: its property values (e.g. { State: "Hover", Size: "md" }). */
  variantProps?: Record<string, string>;
  /** On a component set: ordered variant property names (e.g. ["Type", "Size", "State"]). */
  variantOrder?: string[];
  /** A copy of a component (its top layer): the component it's a copy of. */
  instanceOf?: string;
  /** In a copy: the component's layer this one follows. */
  master?: string;
  /** In a copy: what was changed here ("style.color", "text"), which the component's changes leave alone. */
  overrides?: string[];
  /**
   * Used as a mask, as Figma has it: not drawn itself, it shows the layers above it in its frame (up
   * to the next mask) only where it is: by its alpha, its outline (vector) or its brightness (luminance).
   */
  mask?: MaskType;
  /** A frame's shader fill, drawn over its fills and behind its layers: a preset or code of its own, its parameters, speed and still (see shaders.ts). */
  shader?: ShaderSpec;
  /** Optical & layer effects (Liquid Glass, Pattern refraction, Lens distortion, Bloom, Gooey merge, etc., see effects.ts). */
  effects?: LayerEffect[];
  /** Structured prototype interactions (click, hover, press, enter -> navigate, overlay, variant, toggle, scroll, url). */
  interactions?: Interaction[];
}

export interface BoardPage {
  id: string;
  name: string;
  /** Its top-level layers, back to front. */
  children: string[];
}

/** A design token: a CSS custom property every layer can use as var(--name). */
export interface BoardToken {
  name: string;
  value: string;
  /** Source Design System board ID when synced from an enabled library. */
  libraryId?: string;
}

/**
 * A typeface the board carries itself (a website's own fonts, brought in with it): its file is in
 * the library, so it draws the same on the canvas, in Preview and in exports, with no network.
 */
export interface BoardFont {
  family: string;
  /** "400", "700", "100 900" (a variable font's range)… */
  weight?: string;
  style?: string;
  /** "condensed", "semi-condensed", "expanded"… */
  stretch?: string;
  /** The font file (woff2, woff, ttf or otf), in the library. */
  src: string;
  unicodeRange?: string;
  /** Source Design System board ID when synced from an enabled library. */
  libraryId?: string;
}

/** Metadata stored on a board when THIS board is published as a Design System (library). */
export interface BoardLibraryMeta {
  publishedVersion: number;
  publishedAt: string;
  scope: "personal" | "team";
  teamId?: string;
  isDefault?: boolean;
  /** Deterministic hash of published theme, fonts, shaders and components (detects unpublished edits). */
  publishedHash?: string;
}

/** An external Design System enabled on this board. */
export interface BoardLibraryLink {
  id: string;
  name: string;
  version: number;
  scope: "personal" | "team";
  teamId?: string;
  syncedAt: string;
}

/** A single published top-level component or component set inside a LibraryPackage. */
export interface LibraryComponent {
  /** Original top-level component or component set ID on the source Design System board. */
  id: string;
  /** Prefixed node ID used inside consumer boards (`lib:<libraryId>:<id>`). */
  refId: string;
  name: string;
  isSet: boolean;
  variantCount: number;
  properties?: Array<{ name: string; values: string[] }>;
  width?: number;
  height?: number;
  /** Complete self-contained subtree keyed by prefixed `lib:<libraryId>:<origId>`. */
  nodes: Record<string, BoardNode>;
}

/** A published Design System snapshot (stored locally and optionally synced to the cloud server). */
export interface LibraryPackage {
  id: string;
  name: string;
  version: number;
  publishedAt: string;
  publishedBy?: string;
  scope: "personal" | "team";
  teamId?: string;
  teamName?: string;
  isDefault?: boolean;
  hash: string;
  tokens: BoardToken[];
  fonts: BoardFont[];
  shaders: BoardShader[];
  components: LibraryComponent[];
}

/** Lightweight summary of a published Design System (no component node subtrees). */
export interface LibrarySummary {
  id: string;
  name: string;
  version: number;
  publishedAt: string;
  scope: "personal" | "team";
  teamId?: string;
  teamName?: string;
  isDefault?: boolean;
  hash?: string;
  tokenCount: number;
  fontCount: number;
  shaderCount: number;
  componentCount: number;
  componentNames?: string[];
}

/** What changed between an enabled Design System's last synced state on a board and a newer LibraryPackage. */
export interface LibraryUpdateDiff {
  libraryId: string;
  libraryName: string;
  fromVersion: number;
  toVersion: number;
  tokensAdded: BoardToken[];
  tokensUpdated: Array<{ name: string; from: string; to: string }>;
  tokensRemoved: string[];
  fontsAdded: BoardFont[];
  fontsRemoved: BoardFont[];
  shadersAdded: string[];
  shadersUpdated: string[];
  shadersRemoved: string[];
  componentsUpdated: Array<{ refId: string; name: string; copyCount: number; removed?: boolean }>;
  hasChanges: boolean;
}

export interface Board {
  id: string;
  name: string;
  /** Goes up by one with every change, from whoever made it. */
  rev: number;
  pages: BoardPage[];
  nodes: Record<string, BoardNode>;
  tokens: BoardToken[];
  createdAt: string;
  updatedAt: string;
  /** Who made the last change. */
  by?: "agent" | "studio";
  /** Artboards an agent is working on, with when it last wrote to each. */
  working?: Record<string, string>;
  /** The agents that have worked on the board, by `BoardAgent.key`: who to tell about a comment. */
  agents?: Record<string, BoardAgent>;
  /** Typefaces the board carries (see BoardFont). */
  fonts?: BoardFont[];
  /** Shaders saved on the board as its own presets, to place again. */
  shaders?: BoardShader[];
  /** Present when this board is published as a Design System (library). */
  library?: BoardLibraryMeta;
  /** External Design Systems enabled on this board. */
  libraries?: BoardLibraryLink[];
  /** Cached definitions of external Design System components placed on this board (`lib:<libId>:<origId>`). */
  libraryNodes?: Record<string, BoardNode>;
}

/**
 * An agent that changed the board through the MCP: its connection to Glassine (the bridge), which
 * is how a comment reaches it.
 */
export interface BoardAgent {
  /** Its bridge connection ("bridge:<pid>"); boards saved before the bridge may hold older keys. */
  key: string;
  /** The connection comments go to (the same as `key` for bridge agents). */
  session?: string;
  /** How an older `session` was worked out (boards saved before the bridge). */
  how?: "process" | "tmux" | "folder";
  /** claude, codex, cursor-cli, opencode…; "agent" when it can't be told. */
  kind: string;
  /** What the person calls it: the name it was given, its session's name, or a codename. */
  name: string;
  cwd?: string;
  firstAt: string;
  lastAt: string;
  /** The artboards it wrote to. */
  artboards: string[];
  /**
   * What it did last, for its cursor on the canvas: the layers it touched (or looked at), what it
   * was doing, and when.
   */
  last?: AgentTouch;
}

/** An agent's latest move on a board: changing layers, writing new ones, bringing in a site, or looking. */
export interface AgentTouch {
  at: string;
  ids: string[];
  doing: "edit" | "write" | "import" | "look" | "read";
}

// ---------------------------------------------------------------------------------------------
// Ids, names, numbers

const ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";
export function newId(length = 10): string {
  const bytes = new Uint8Array(length);
  globalThis.crypto.getRandomValues(bytes);
  let s = "";
  for (const b of bytes) s += ALPHABET[b % 36];
  return s;
}

/** A CSS length in px as a number, or undefined if it isn't one ("12px", "12", 12 → 12). */
export function pxValue(v: string | number | undefined | null): number | undefined {
  if (typeof v === "number") return Number.isFinite(v) ? v : undefined;
  if (typeof v !== "string") return undefined;
  const m = /^\s*(-?\d*\.?\d+)(px)?\s*$/.exec(v);
  return m ? Number(m[1]) : undefined;
}

/** Properties whose bare numbers are CSS numbers, not pixels. */
const UNITLESS = new Set(["opacity", "zIndex", "fontWeight", "lineHeight", "flexGrow", "flexShrink", "flex", "order", "aspectRatio", "scale", "zoom", "gridRow", "gridColumn", "gridRowStart", "gridRowEnd", "gridColumnStart", "gridColumnEnd", "gridArea", "columnCount", "orphans", "widows", "fillOpacity", "strokeOpacity", "stopOpacity"]);

const EDGES = ["Top", "Right", "Bottom", "Left"] as const;
const CORNERS = ["borderTopLeftRadius", "borderTopRightRadius", "borderBottomRightRadius", "borderBottomLeftRadius"];
const CORNER_SHAPES = ["cornerTopLeftShape", "cornerTopRightShape", "cornerBottomRightShape", "cornerBottomLeftShape"];
const LINE = ["Width", "Style", "Color"] as const;

/** Map Figma-style corner smoothing (0..1, where 0.6 is an iOS squircle) to CSS corner-shape. */
export function cornerShapeFromSmoothing(smoothing: number | undefined): string | undefined {
  if (typeof smoothing !== "number" || !Number.isFinite(smoothing) || smoothing <= 0.005) return undefined;
  const pct = Math.max(0, Math.min(100, Math.round(smoothing * 100)));
  if (pct <= 0) return undefined;
  if (pct === 60) return "squircle";
  const k = Math.round((1 + pct / 60) * 100) / 100;
  return `superellipse(${k})`;
}

/**
 * The properties each CSS shorthand sets. A shorthand resets all of them, the ones it doesn't mention
 * too, so of a shorthand and one of its parts, whichever comes last in a style counts.
 */
export const SHORTHANDS: Record<string, string[]> = {
  background: ["backgroundColor", "backgroundImage", "backgroundSize", "backgroundPosition", "backgroundPositionX", "backgroundPositionY", "backgroundRepeat", "backgroundAttachment", "backgroundOrigin", "backgroundClip", "webkitBackgroundClip", "WebkitBackgroundClip"],
  font: ["fontStyle", "fontVariant", "fontVariantCaps", "fontVariantNumeric", "fontFeatureSettings", "fontVariationSettings", "fontWeight", "fontStretch", "fontSize", "lineHeight", "fontFamily"],
  border: ["borderWidth", "borderStyle", "borderColor", ...EDGES.flatMap((e) => [`border${e}`, ...LINE.map((l) => `border${e}${l}`)]), "borderImage"],
  ...Object.fromEntries(EDGES.map((e) => [`border${e}`, LINE.map((l) => `border${e}${l}`)])),
  ...Object.fromEntries(LINE.map((l) => [`border${l}`, EDGES.map((e) => `border${e}${l}`)])),
  borderRadius: CORNERS,
  cornerShape: CORNER_SHAPES,
  outline: ["outlineWidth", "outlineStyle", "outlineColor"],
  padding: EDGES.map((e) => `padding${e}`),
  margin: EDGES.map((e) => `margin${e}`),
  paddingInline: ["paddingLeft", "paddingRight"],
  paddingBlock: ["paddingTop", "paddingBottom"],
  marginInline: ["marginLeft", "marginRight"],
  marginBlock: ["marginTop", "marginBottom"],
  inset: ["top", "right", "bottom", "left"],
  insetInline: ["left", "right"],
  insetBlock: ["top", "bottom"],
  gap: ["rowGap", "columnGap"],
  overflow: ["overflowX", "overflowY"],
  flex: ["flexGrow", "flexShrink", "flexBasis"],
  flexFlow: ["flexDirection", "flexWrap"],
  placeItems: ["alignItems", "justifyItems"],
  placeContent: ["alignContent", "justifyContent"],
  placeSelf: ["alignSelf", "justifySelf"],
  gridArea: ["gridRow", "gridColumn", "gridRowStart", "gridRowEnd", "gridColumnStart", "gridColumnEnd"],
  gridRow: ["gridRowStart", "gridRowEnd"],
  gridColumn: ["gridColumnStart", "gridColumnEnd"],
  textDecoration: ["textDecorationLine", "textDecorationStyle", "textDecorationColor", "textDecorationThickness"],
  whiteSpace: ["whiteSpaceCollapse", "textWrapMode"],
  textWrap: ["textWrapMode", "textWrapStyle"],
  webkitTextStroke: ["webkitTextStrokeWidth", "webkitTextStrokeColor"],
  WebkitTextStroke: ["WebkitTextStrokeWidth", "WebkitTextStrokeColor"],
};
const SHORTHAND_OF: Record<string, string[]> = {};
for (const [short, parts] of Object.entries(SHORTHANDS)) for (const p of parts) (SHORTHAND_OF[p] ??= []).push(short);

/**
 * Set a property so that it counts, as the CSSOM does: one written before a shorthand that resets it
 * (font-size, then font) moves after it. Otherwise a key keeps its place.
 */
function setProperty(style: Style, key: string, value: string): void {
  const over = key in style ? SHORTHAND_OF[key] : undefined;
  if (over?.some((k) => k in style)) {
    const keys = Object.keys(style);
    const at = keys.indexOf(key);
    if (over.some((k) => keys.indexOf(k) > at)) delete style[key];
  }
  style[key] = value;
}

/**
 * The properties to set again, in order, on an element going from one style to another. An element given
 * only what changed loses the rest when a style has a shorthand and one of its parts: taking `background`
 * off takes the background-color set after it along.
 */
export function propertiesToReset(was: Style | null | undefined, now: Style): string[] {
  const overlaps = (s: Style) => Object.keys(s).some((k) => SHORTHAND_OF[k]?.some((short) => short in s));
  if (!overlaps(now) && !(was && overlaps(was))) return [];
  return Object.keys(now).filter((k) => SHORTHANDS[k] || SHORTHAND_OF[k]);
}

/** Whether a shorthand's value is one the browser takes: `font` needs a size and a family, or it's ignored. */
const takes = (short: string, value: string) => short !== "font" || /var\(|^(inherit|initial|unset|caption|icon|menu|message-box|small-caption|status-bar)$/i.test(value) || /[\d.]+(px|r?em|%|pt|vw)(\s*\/\s*\S+)?\s+\S/i.test(value);

/**
 * A style that draws the same whatever order its properties are kept in. A synced board's styles come
 * back from the database with their keys sorted by length, so a property that a later shorthand had
 * reset (background-color, then background) would end up after it, and count again. Those are left
 * out: they drew nothing. `inset` sorts after the `top` or `left` that changes it, so it's written out.
 */
export function settleStyle(style: Style): Style {
  const keys = Object.keys(style);
  let out = style;
  for (let i = 0; i < keys.length; i++) {
    const over = SHORTHAND_OF[keys[i]];
    if (!over || !over.some((k) => k in style && keys.indexOf(k) > i && takes(k, style[k]))) continue;
    if (out === style) out = { ...style };
    delete out[keys[i]];
  }
  if (out.inset !== undefined && (out.top !== undefined || out.left !== undefined)) {
    const [t, r = t, b = t, l = r] = splitWords(out.inset);
    const { inset: _, ...rest } = out;
    out = { top: t, right: r, bottom: b, left: l, ...rest };
  }
  return out;
}

/** A value as CSS: numbers become px except where CSS takes a bare number. */
export function cssValue(prop: string, v: string | number): string {
  if (typeof v === "number") return UNITLESS.has(prop) || prop.startsWith("--") ? String(v) : `${round(v)}px`;
  return String(v).trim();
}

export const round = (n: number, places = 2) => Math.round(n * 10 ** places) / 10 ** places;

// ---------------------------------------------------------------------------------------------
// CSS text

export function kebab(k: string): string {
  if (k.startsWith("--")) return k;
  return k.replace(/^(webkit|moz|ms)(?=[A-Z])/, "-$1").replace(/[A-Z]/g, (c) => "-" + c.toLowerCase());
}

export function camel(k: string): string {
  k = k.trim();
  if (k.startsWith("--")) return k;
  return k
    .toLowerCase()
    .replace(/^-(webkit|moz|ms)-/, "$1-")
    .replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
}

/** "a: b; c: url(x;y)" → { a: "b", c: "url(x;y)" }, keeping semicolons inside brackets and quotes. */
export function parseStyle(text: string | undefined): Style {
  const out: Style = {};
  if (!text) return out;
  const parts: string[] = [];
  let depth = 0;
  let quote = "";
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quote) {
      if (c === quote && text[i - 1] !== "\\") quote = "";
      continue;
    }
    if (c === '"' || c === "'") quote = c;
    else if (c === "(") depth++;
    else if (c === ")") depth = Math.max(0, depth - 1);
    else if (c === ";" && depth === 0) {
      parts.push(text.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(text.slice(start));
  for (const p of parts) {
    const i = p.indexOf(":");
    if (i < 0) continue;
    const k = p.slice(0, i).trim();
    const v = p
      .slice(i + 1)
      .trim()
      .replace(/\s*!important$/i, "");
    if (k && v && !/expression\s*\(|javascript:/i.test(v)) out[camel(k)] = v;
  }
  return out;
}

export function styleText(s: Style | undefined): string {
  if (!s) return "";
  return Object.entries(s)
    .filter(([, v]) => v !== "" && v !== undefined && v !== null)
    .map(([k, v]) => `${kebab(k)}:${v}`)
    .join(";");
}

// ---------------------------------------------------------------------------------------------
// A small, forgiving HTML parser (agents write tidy HTML; this copes with the rest)

export interface HEl {
  tag: string;
  /** The tag as written, for SVG's camelCase elements (linearGradient, clipPath…). */
  raw: string;
  attrs: Record<string, string>;
  children: HNode[];
}
export type HNode = HEl | string;

const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);
const RAW_TEXT = new Set(["script", "style", "textarea", "title"]);
const ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", copy: "©", reg: "®", trade: "™", hellip: "…", mdash: "—", ndash: "–",
  lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", bull: "•", middot: "·", times: "×", divide: "÷", deg: "°", plusmn: "±", larr: "←",
  rarr: "→", uarr: "↑", darr: "↓", harr: "↔", laquo: "«", raquo: "»", euro: "€", pound: "£", yen: "¥", cent: "¢", sect: "§", para: "¶",
  thinsp: " ", ensp: " ", emsp: " ", zwj: "‍", zwnj: "‌", check: "✓", star: "☆", hearts: "♥",
};

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

export function parseHtml(src: string): HEl {
  const root: HEl = { tag: "#root", raw: "#root", attrs: {}, children: [] };
  const stack: HEl[] = [root];
  const top = () => stack[stack.length - 1];
  let i = 0;
  const n = src.length;
  while (i < n) {
    const lt = src.indexOf("<", i);
    if (lt < 0) {
      top().children.push(decodeEntities(src.slice(i)));
      break;
    }
    if (lt > i) top().children.push(decodeEntities(src.slice(i, lt)));
    i = lt;
    if (src.startsWith("<!--", i)) {
      const end = src.indexOf("-->", i + 4);
      i = end < 0 ? n : end + 3;
      continue;
    }
    if (src[i + 1] === "!" || src[i + 1] === "?") {
      const end = src.indexOf(">", i);
      i = end < 0 ? n : end + 1;
      continue;
    }
    if (src[i + 1] === "/") {
      const end = src.indexOf(">", i);
      const name = src.slice(i + 2, end < 0 ? n : end).trim().toLowerCase();
      i = end < 0 ? n : end + 1;
      const at = stack.map((e) => e.tag).lastIndexOf(name);
      if (at > 0) stack.length = at;
      continue;
    }
    if (!/[a-zA-Z]/.test(src[i + 1] ?? "")) {
      top().children.push("<");
      i++;
      continue;
    }
    // A start tag: its name, then attributes up to > or />.
    let j = i + 1;
    while (j < n && !/[\s/>]/.test(src[j])) j++;
    const raw = src.slice(i + 1, j);
    const tag = raw.toLowerCase();
    const attrs: Record<string, string> = {};
    let selfClosing = false;
    for (;;) {
      while (j < n && /\s/.test(src[j])) j++;
      if (j >= n) break;
      if (src[j] === ">") {
        j++;
        break;
      }
      if (src[j] === "/" && src[j + 1] === ">") {
        selfClosing = true;
        j += 2;
        break;
      }
      if (src[j] === "/") {
        j++;
        continue;
      }
      let k = j;
      while (k < n && !/[\s=/>]/.test(src[k])) k++;
      const name = src.slice(j, k);
      j = k;
      while (j < n && /\s/.test(src[j])) j++;
      let value = "";
      if (src[j] === "=") {
        j++;
        while (j < n && /\s/.test(src[j])) j++;
        const q = src[j];
        if (q === '"' || q === "'") {
          const end = src.indexOf(q, j + 1);
          value = src.slice(j + 1, end < 0 ? n : end);
          j = end < 0 ? n : end + 1;
        } else {
          let e = j;
          while (e < n && !/[\s>]/.test(src[e])) {
            if (src[e] === "/" && src[e + 1] === ">") break;
            e++;
          }
          value = src.slice(j, e);
          j = e;
        }
      }
      if (name) attrs[name] = decodeEntities(value);
    }
    i = j;
    const el: HEl = { tag, raw, attrs, children: [] };
    // A new <p> or <li> closes the one still open, as browsers do.
    if ((tag === "p" || tag === "li") && top().tag === tag) stack.pop();
    top().children.push(el);
    if (RAW_TEXT.has(tag) && !selfClosing) {
      const close = src.toLowerCase().indexOf(`</${tag}`, i);
      const body = src.slice(i, close < 0 ? n : close);
      if (body) el.children.push(tag === "textarea" || tag === "title" ? decodeEntities(body) : body);
      const end = close < 0 ? n : src.indexOf(">", close);
      i = end < 0 ? n : end + 1;
      continue;
    }
    if (!selfClosing && !VOID.has(tag)) stack.push(el);
  }
  return root;
}

const escText = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/ /g, "&nbsp;");
export const escAttr = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

/** Words people may style inside a text layer. Anything else is unwrapped to its words. */
const INLINE = new Set(["span", "a", "b", "strong", "i", "em", "u", "s", "del", "ins", "small", "sub", "sup", "mark", "code", "kbd", "abbr", "q", "time", "label", "br", "wbr", "font", "cite", "var", "samp", "bdi", "data"]);
const UNSAFE_SVG = new Set(["script", "foreignobject", "iframe", "object", "embed", "audio", "video", "animate", "set", "animatemotion", "animatetransform", "handler", "listener"]);

const safeAttr = (name: string, value: string) => !/^on/i.test(name) && !/^\s*javascript:/i.test(value) && !(/^(href|xlink:href)$/i.test(name) && /^\s*data:text\/html/i.test(value));

/** SVG markup with scripts, event handlers and foreign content taken out. */
export function serializeSvg(n: HNode): string {
  if (typeof n === "string") return escText(n);
  if (UNSAFE_SVG.has(n.tag)) return "";
  const attrs = Object.entries(n.attrs)
    .filter(([k, v]) => safeAttr(k, v))
    .map(([k, v]) => ` ${k}="${escAttr(v)}"`)
    .join("");
  const inner = n.children.map(serializeSvg).join("");
  if (n.tag === "style") return `<style>${n.children.filter((c) => typeof c === "string").join("").replace(/<\/?\w/g, "")}</style>`;
  return inner ? `<${n.raw}${attrs}>${inner}</${n.raw}>` : `<${n.raw}${attrs}/>`;
}

/**
 * An <svg>'s <style> rules written onto the elements they style, and the <style> taken out. A
 * stylesheet in an SVG applies to the whole page it's drawn in: two exports that both use
 * `.cls-1` (Illustrator's and Figma's habit) would colour each other, and a vector's parts keep no
 * class to be matched by. Simple selectors (tag, #id, .class, and those joined: `path.cls-1`) are
 * applied, in order of specificity, under each element's own style; anything else is left out and
 * said in `warnings`.
 */
export function inlineSvgStyles(el: HEl, warnings: string[] = []): HEl {
  const sheets: string[] = [];
  const gather = (e: HEl) => {
    for (const c of e.children) if (typeof c !== "string") (c.tag === "style" ? sheets.push(c.children.filter((x) => typeof x === "string").join("")) : gather(c));
  };
  gather(el);
  if (!sheets.length) return el;
  type Rule = { tag?: string; id?: string; classes: string[]; spec: number; order: number; style: Style };
  const rules: Rule[] = [];
  const skipped: string[] = [];
  const css = sheets.join("\n").replace(/\/\*[\s\S]*?\*\//g, "");
  let i = 0;
  while (i < css.length) {
    const open = css.indexOf("{", i);
    const semi = css.indexOf(";", i);
    const head = css.slice(i, open < 0 ? undefined : open).replace(/^[\s;]+/, "").trim();
    // @import and the like end at a semicolon; @media, @font-face and the like are a block, left out whole.
    if (/^@/.test(css.slice(i).trim()) && semi >= 0 && (open < 0 || semi < open)) {
      skipped.push(css.slice(i, semi).trim());
      i = semi + 1;
      continue;
    }
    if (open < 0) break;
    // To the brace that closes this one (j ends just past it).
    let depth = 1;
    let j = open + 1;
    for (; j < css.length && depth > 0; j++) depth += css[j] === "{" ? 1 : css[j] === "}" ? -1 : 0;
    const body = css.slice(open + 1, j - 1);
    i = j;
    if (head.startsWith("@")) {
      skipped.push(head);
      continue;
    }
    const style = parseStyle(body);
    for (const sel of head.split(",").map((x) => x.trim()).filter(Boolean)) {
      const m = /^(\*|[a-zA-Z][\w-]*)?(#[\w-]+)?((?:\.[\w-]+)*)$/.exec(sel);
      if (!m || (!m[1] && !m[2] && !m[3])) {
        skipped.push(sel);
        continue;
      }
      const tag = m[1] && m[1] !== "*" ? m[1].toLowerCase() : undefined;
      const classes = m[3] ? m[3].slice(1).split(".") : [];
      rules.push({ tag, id: m[2]?.slice(1), classes, spec: (m[2] ? 100 : 0) + classes.length * 10 + (tag ? 1 : 0), order: rules.length, style });
    }
  }
  rules.sort((a, b) => a.spec - b.spec || a.order - b.order);
  if (skipped.length) warnings.push(`Some of an <svg>'s <style> couldn't be written onto its parts and was left out: ${skipped.slice(0, 4).join(", ")}${skipped.length > 4 ? "…" : ""}.`);
  const apply = (e: HEl): HEl => {
    const classes = (e.attrs.class ?? "").split(/\s+/).filter(Boolean);
    const sheet: Style = {};
    for (const r of rules) {
      if ((r.tag && r.tag !== e.tag) || (r.id && r.id !== e.attrs.id) || r.classes.some((c) => !classes.includes(c))) continue;
      Object.assign(sheet, r.style);
    }
    const attrs = { ...e.attrs };
    if (Object.keys(sheet).length) attrs.style = styleText({ ...sheet, ...parseStyle(e.attrs.style) });
    return { ...e, attrs, children: e.children.filter((c) => typeof c === "string" || c.tag !== "style").map((c) => (typeof c === "string" ? c : apply(c))) };
  };
  return apply(el);
}

interface SimpleSel {
  tag?: string;
  id?: string;
  classes: string[];
  pseudos: Array<{ kind: "first" | "last" | "only" | "nth"; a?: number; b?: number }>;
}
interface HtmlCssRule {
  parts: Array<{ sel: SimpleSel; comb?: " " | ">" }>;
  spec: number;
  order: number;
  style: Style;
}

/** Parse a `:nth-child(...)` argument (`odd`, `even`, `3`, `2n+1`, `-n+3`, etc.). */
function parseNth(raw: string): { a: number; b: number } | null {
  const s = raw.trim().toLowerCase().replace(/\s+/g, "");
  if (s === "odd") return { a: 2, b: 1 };
  if (s === "even") return { a: 2, b: 0 };
  if (/^[+-]?\d+$/.test(s)) return { a: 0, b: Number(s) };
  const m = /^([+-]?\d*)n([+-]\d+)?$/.exec(s);
  if (!m) return null;
  const a = m[1] === "" || m[1] === "+" ? 1 : m[1] === "-" ? -1 : Number(m[1]);
  const b = m[2] ? Number(m[2]) : 0;
  return { a, b };
}

/** Parse one compound CSS selector (`div.card.active:first-child`) into structured match criteria. */
function parseCompoundSel(tok: string): SimpleSel | null {
  let rest = tok.trim();
  if (!rest) return null;
  let tag: string | undefined;
  let id: string | undefined;
  const classes: string[] = [];
  const pseudos: SimpleSel["pseudos"] = [];
  const tm = /^(\*|[a-zA-Z][\w-]*)/.exec(rest);
  if (tm) {
    if (tm[1] !== "*") tag = tm[1].toLowerCase();
    rest = rest.slice(tm[0].length);
  }
  while (rest.length) {
    if (rest[0] === "#") {
      const m = /^#([\w-]+)/.exec(rest);
      if (!m) return null;
      id = m[1];
      rest = rest.slice(m[0].length);
    } else if (rest[0] === ".") {
      const m = /^\.([\w-]+)/.exec(rest);
      if (!m) return null;
      classes.push(m[1]);
      rest = rest.slice(m[0].length);
    } else if (rest[0] === ":") {
      const m = /^:(first-child|last-child|only-child|nth-child\(([^)]+)\))/i.exec(rest);
      if (!m) return null;
      const name = m[1].toLowerCase();
      if (name === "first-child") pseudos.push({ kind: "first" });
      else if (name === "last-child") pseudos.push({ kind: "last" });
      else if (name === "only-child") pseudos.push({ kind: "only" });
      else {
        const nth = parseNth(m[2] ?? "");
        if (!nth) return null;
        pseudos.push({ kind: "nth", a: nth.a, b: nth.b });
      }
      rest = rest.slice(m[0].length);
    } else {
      return null;
    }
  }
  return { tag, id, classes, pseudos };
}

/** Parse a full CSS selector with optional descendant (` `) and direct-child (`>`) combinators. */
function parseHtmlSelector(raw: string): HtmlCssRule["parts"] | null {
  // Normalize spaces around `>` without touching spaces inside `:nth-child(...)`.
  const parts: HtmlCssRule["parts"] = [];
  let cur = "";
  let paren = 0;
  let comb: " " | ">" | undefined;
  const flush = (nextComb?: " " | ">") => {
    const t = cur.trim();
    cur = "";
    if (!t) return true;
    const sel = parseCompoundSel(t);
    if (!sel) return false;
    parts.push(parts.length ? { sel, comb: comb ?? " " } : { sel });
    comb = nextComb;
    return true;
  };
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (ch === "(") paren++;
    else if (ch === ")") paren = Math.max(0, paren - 1);
    if (paren === 0 && ch === ">") {
      if (!flush(">")) return null;
      comb = ">";
      continue;
    }
    if (paren === 0 && /\s/.test(ch)) {
      if (cur.trim()) {
        if (!flush(" ")) return null;
      }
      continue;
    }
    cur += ch;
  }
  if (cur.trim() && !flush()) return null;
  return parts.length ? parts : null;
}

/**
 * Compile `<style>` rules in HTML fragments/documents directly onto matching elements' inline
 * `style` attributes (specificity + source order, with existing inline styles winning). Skips
 * `<svg>` subtrees (handled by `inlineSvgStyles`) and `:root` custom properties (handled by
 * `extractRootTokens`).
 */
export function inlineHtmlStyles(doc: HEl, warnings: string[] = []): { definedClasses: Set<string>; handledStyles: Set<HEl> } {
  const handledStyles = new Set<HEl>();
  const sheets: string[] = [];
  const gather = (el: HEl) => {
    if (el.tag === "svg") return;
    if (el.tag === "style") {
      if (el.attrs["data-board-tokens"] === undefined) {
        sheets.push(el.children.filter((c): c is string => typeof c === "string").join(""));
      }
      handledStyles.add(el);
      return;
    }
    for (const c of el.children) if (typeof c !== "string") gather(c);
  };
  gather(doc);
  const definedClasses = new Set<string>();
  if (!sheets.length) return { definedClasses, handledStyles };

  const rules: HtmlCssRule[] = [];
  const skipped: string[] = [];
  const css = sheets.join("\n").replace(/\/\*[\s\S]*?\*\//g, "");
  let i = 0;
  while (i < css.length) {
    const open = css.indexOf("{", i);
    const semi = css.indexOf(";", i);
    const head = css.slice(i, open < 0 ? undefined : open).replace(/^[\s;]+/, "").trim();
    if (/^@/.test(css.slice(i).trim()) && semi >= 0 && (open < 0 || semi < open)) {
      skipped.push(css.slice(i, semi).trim().split(/\s+/)[0]);
      i = semi + 1;
      continue;
    }
    if (open < 0) break;
    let depth = 1;
    let j = open + 1;
    for (; j < css.length && depth > 0; j++) depth += css[j] === "{" ? 1 : css[j] === "}" ? -1 : 0;
    const body = css.slice(open + 1, j - 1);
    i = j;
    if (head.startsWith("@")) {
      skipped.push(head.split(/\s+/)[0]);
      continue;
    }
    const rawStyle = parseStyle(body);
    // Keep non-custom-property declarations (custom properties on :root are extracted as tokens).
    const decls: Style = {};
    for (const [k, v] of Object.entries(rawStyle)) if (!k.startsWith("--")) decls[k] = v;
    for (const selText of head.split(",").map((x) => x.trim()).filter(Boolean)) {
      if (selText === ":root") continue;
      const parts = parseHtmlSelector(selText);
      if (!parts) {
        skipped.push(selText);
        continue;
      }
      for (const p of parts) for (const cls of p.sel.classes) definedClasses.add(cls);
      if (!Object.keys(decls).length) continue;
      let spec = 0;
      for (const p of parts) {
        if (p.sel.id) spec += 10000;
        spec += (p.sel.classes.length + p.sel.pseudos.length) * 100;
        if (p.sel.tag) spec += 1;
      }
      rules.push({ parts, spec, order: rules.length, style: decls });
    }
  }
  rules.sort((a, b) => a.spec - b.spec || a.order - b.order);
  if (skipped.length) {
    const uniq = [...new Set(skipped)];
    warnings.push(`Some <style> selectors/at-rules can't be inlined and were skipped: ${uniq.slice(0, 4).join(", ")}${uniq.length > 4 ? "…" : ""}.`);
  }
  if (!rules.length) return { definedClasses, handledStyles };

  type Entry = { el: HEl; index: number; total: number };
  const matchesSimple = (entry: Entry, sel: SimpleSel): boolean => {
    const { el, index, total } = entry;
    if (sel.tag && sel.tag !== el.tag) return false;
    if (sel.id && sel.id !== el.attrs.id) return false;
    if (sel.classes.length) {
      const cls = (el.attrs.class ?? "").split(/\s+/).filter(Boolean);
      if (sel.classes.some((c) => !cls.includes(c))) return false;
    }
    for (const p of sel.pseudos) {
      if (p.kind === "first" && index !== 1) return false;
      if (p.kind === "last" && index !== total) return false;
      if (p.kind === "only" && total !== 1) return false;
      if (p.kind === "nth") {
        const a = p.a ?? 0;
        const b = p.b ?? 0;
        if (a === 0) {
          if (index !== b) return false;
        } else {
          const d = index - b;
          if (d % a !== 0 || d / a < 0) return false;
        }
      }
    }
    return true;
  };
  const matchesRule = (stack: Entry[], rule: HtmlCssRule): boolean => {
    const parts = rule.parts;
    const matchFrom = (si: number, pi: number): boolean => {
      if (!matchesSimple(stack[si], parts[pi].sel)) return false;
      if (pi === 0) return true;
      const comb = parts[pi].comb ?? " ";
      if (comb === ">") return si > 0 && matchFrom(si - 1, pi - 1);
      for (let k = si - 1; k >= 0; k--) if (matchFrom(k, pi - 1)) return true;
      return false;
    };
    return matchFrom(stack.length - 1, parts.length - 1);
  };

  const walk = (parent: HEl, ancestors: Entry[]) => {
    const elKids = parent.children.filter((c): c is HEl => typeof c !== "string");
    const total = elKids.length;
    let idx = 0;
    for (const c of parent.children) {
      if (typeof c === "string") continue;
      idx++;
      if (c.tag === "svg" || c.tag === "style" || c.tag === "script") continue;
      const entry: Entry = { el: c, index: idx, total };
      const stack = [...ancestors, entry];
      const merged: Style = {};
      for (const r of rules) if (matchesRule(stack, r)) Object.assign(merged, r.style);
      if (Object.keys(merged).length) {
        c.attrs = { ...c.attrs, style: styleText({ ...merged, ...parseStyle(c.attrs.style) }) };
      }
      walk(c, stack);
    }
  };
  walk(doc, []);
  return { definedClasses, handledStyles };
}

/** What words do with their spaces and line breaks: run them together, keep the line breaks, or keep them all. */
export type Spaces = "merge" | "lines" | "keep";

/** What a style's white-space says about that, if it says anything. */
export function spacesIn(style: Style | undefined): Spaces | undefined {
  const v = style?.whiteSpace ?? style?.whiteSpaceCollapse;
  if (!v || /^(inherit|unset|revert)/.test(v)) return undefined;
  if (/pre-line|preserve-breaks/.test(v)) return "lines";
  return /pre|break-spaces/.test(v) ? "keep" : "merge";
}

/** The same for a layer on a board: its own white-space, or the nearest layer's above it that has one. */
export function spacesOf(nodes: Record<string, BoardNode>, id: string | null | undefined): Spaces {
  for (let n = id ? nodes[id] : undefined, guard = 0; n && guard < 1000; n = n.parent ? nodes[n.parent] : undefined, guard++) {
    const s = spacesIn(n.style);
    if (s) return s;
  }
  return "merge";
}

/** A text layer's inline HTML: styled runs and line breaks only, whitespace as the browser shows it. */
export function inlineHtml(nodes: HNode[], spaces: Spaces = "merge"): string {
  const out = nodes.map(inlineOf).join("");
  if (spaces === "keep") return out.replace(/\r\n?/g, "\n");
  if (spaces === "lines") return out.replace(/\r\n?/g, "\n").replace(/[ \t]+/g, " ").replace(/ ?\n ?/g, "\n").replace(/^ | $/g, "");
  return out.replace(/[ \t\r\n]+/g, " ").replace(/^ | $/g, "").replace(/ ?<br> ?/g, "<br>");
}

function inlineOf(n: HNode): string {
  if (typeof n === "string") return escText(n);
  if (n.tag === "br") return "<br>";
  if (n.tag === "script" || n.tag === "style") return "";
  const inner = n.children.map(inlineOf).join("");
  if (!INLINE.has(n.tag) || n.tag === "wbr") return inner;
  const style = styleText({ ...TAG_TEXT[n.tag], ...parseStyle(n.attrs.style) });
  const tag = n.tag === "font" ? "span" : n.tag;
  const href = tag === "a" && n.attrs.href && safeAttr("href", n.attrs.href) ? ` href="${escAttr(n.attrs.href)}"` : "";
  return `<${tag}${href}${style ? ` style="${escAttr(style)}"` : ""}>${inner}</${tag}>`;
}

// ---------------------------------------------------------------------------------------------
// Vectors: an <svg> read into layers of its own (groups, shapes, paths, words), as Paper does, so
// each part can be picked, moved, resized and restyled. Gradients, clip paths, masks, filters and
// symbols stay with the svg layer as its defs.

/** The SVG elements a vector's parts can be. */
export const VECTOR_TAGS = new Set(["g", "rect", "circle", "ellipse", "line", "polyline", "polygon", "path", "text", "use", "image", "svg"]);
const SVG_DRAWN = new Set([...VECTOR_TAGS, "a", "switch"]);
const SVG_DEFS = new Set(["defs", "lineargradient", "radialgradient", "pattern", "clippath", "mask", "filter", "marker", "symbol", "style"]);
const SVG_SKIP = new Set(["title", "desc", "metadata"]);
/** Attributes SVG spells in camelCase (setAttribute is case-sensitive), and the old xlink:href. */
const SVG_CASE: Record<string, string> = { viewbox: "viewBox", preserveaspectratio: "preserveAspectRatio", pathlength: "pathLength", textlength: "textLength", lengthadjust: "lengthAdjust", "xlink:href": "href" };
const VECTOR_NAMES: Record<string, string> = { g: "Group", a: "Group", switch: "Group", rect: "Rectangle", circle: "Circle", ellipse: "Ellipse", line: "Line", polyline: "Polyline", polygon: "Polygon", path: "Path", use: "Symbol", image: "Image", text: "Text", svg: "Vector" };
/** An SVG with more parts than this stays one layer (a detailed illustration, say). */
export const MAX_VECTOR_PARTS = 800;

export const vectorTag = (t: string | undefined) => (t && VECTOR_TAGS.has(t) ? t : "g");
export const vectorName = (tag: string | undefined) => VECTOR_NAMES[tag ?? ""] ?? "Vector";

const ATTR_NAME = /^[a-zA-Z_][-a-zA-Z0-9_:.]*$/;
/** An element's attributes that are safe to draw (no handlers, no script URLs, no style: that's CSS). */
export function cleanAttrs(attrs: Record<string, string> | undefined): [string, string][] {
  return Object.entries(attrs ?? {}).filter(([k, v]) => ATTR_NAME.test(k) && k.toLowerCase() !== "style" && typeof v === "string" && safeAttr(k, v));
}
export const attrText = (attrs: Record<string, string> | undefined) => cleanAttrs(attrs).map(([k, v]) => ` ${k}="${escAttr(v)}"`).join("");

/**
 * The pictures an SVG's <image> elements show (href, or the old xlink:href) passed through `fn`, as
 * an image layer's src is: a library file made a URL the page can load, or a file copied into the
 * library. A link inside the SVG (#id) stays as it is.
 */
export function mapSvgImages(markup: string, fn: (src: string) => string): string {
  if (!/<image\b/i.test(markup)) return markup;
  return markup.replace(/<image\b[^>]*>/gi, (tag) =>
    tag.replace(/(\s(?:xlink:)?href\s*=\s*)(["'])(.*?)\2/gi, (m, at: string, _q: string, v: string) => {
      const src = v.replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").trim();
      return !src || src.startsWith("#") ? m : `${at}"${escAttr(fn(src))}"`;
    }),
  );
}

/** A vector part's attributes with an <image>'s picture passed through `fn` (see mapSvgImages). */
export function svgImageAttrs(tag: string | undefined, attrs: Record<string, string> | undefined, fn: (src: string) => string): Record<string, string> | undefined {
  if (tag !== "image" || !attrs) return attrs;
  const out = { ...attrs };
  for (const k of ["href", "xlink:href"]) {
    const v = out[k]?.trim();
    if (v && !v.startsWith("#")) out[k] = fn(v);
  }
  return out;
}

function svgAttrs(attrs: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(attrs)) {
    const lk = k.toLowerCase();
    if (lk === "style" || lk === "class" || lk.startsWith("data-") || lk === "xmlns" || lk.startsWith("xmlns:") || !safeAttr(k, v)) continue;
    out[SVG_CASE[lk] ?? k] = v;
  }
  return out;
}

/** How many parts an <svg> would make. */
export function svgPartCount(el: HEl): number {
  let n = 0;
  for (const c of el.children) {
    if (typeof c === "string" || SVG_DEFS.has(c.tag) || UNSAFE_SVG.has(c.tag)) continue;
    if (SVG_DRAWN.has(c.tag)) n++;
    if (c.tag !== "text" && c.tag !== "svg") n += svgPartCount(c);
  }
  return n;
}

/** An <svg> as an svg layer (with `style`, its CSS) and a vector layer for each of its parts. */
export function svgNodes(el: HEl, parent: string | null, style: Style, name: string): { id: string; nodes: Record<string, BoardNode> } {
  const nodes: Record<string, BoardNode> = {};
  const defs: string[] = [];
  const id = newId();
  const attrs = svgAttrs(el.attrs);
  delete attrs.width;
  delete attrs.height;
  delete attrs.id;
  // Without a viewBox the drawing wouldn't scale with the layer: its size as written is its box.
  if (!attrs.viewBox) {
    const w = pxValue(el.attrs.width);
    const h = pxValue(el.attrs.height);
    if (w && h) attrs.viewBox = `0 0 ${w} ${h}`;
  }
  nodes[id] = { id, type: "svg", name, parent, style, attrs, children: [] };
  const walk = (e: HEl, p: string): string[] => {
    const kids: string[] = [];
    for (const c of e.children) {
      if (typeof c === "string" || UNSAFE_SVG.has(c.tag) || SVG_SKIP.has(c.tag)) continue;
      if (SVG_DEFS.has(c.tag)) {
        defs.push(c.tag === "defs" ? c.children.map(serializeSvg).join("") : serializeSvg(c));
        continue;
      }
      if (!SVG_DRAWN.has(c.tag)) continue;
      const tag = c.tag === "a" || c.tag === "switch" ? "g" : c.tag;
      const a = svgAttrs(c.attrs);
      if (c.tag === "a") delete a.href;
      const vid = newId();
      const leafInside = tag === "text" || tag === "svg";
      const inner = leafInside ? c.children.map(serializeSvg).join("") : "";
      const label = c.attrs["data-name"] || (tag === "text" ? plainText(inner).slice(0, 40) : "") || c.attrs.id || vectorName(tag);
      nodes[vid] = { id: vid, type: "vector", tag, name: label.slice(0, 60), parent: p, style: parseStyle(c.attrs.style), attrs: a, ...(leafInside ? { text: inner } : {}), ...(tag === "g" ? { children: [] } : {}) };
      if (tag === "g") nodes[vid].children = walk(c, vid);
      kids.push(vid);
    }
    return kids;
  };
  nodes[id].children = walk(el, id);
  if (defs.length) nodes[id].defs = defs.join("");
  return { id, nodes };
}

/** An svg layer's <svg> as one piece of markup (what flattening it keeps). */
export function svgMarkup(board: Board, id: string): string {
  const n = board.nodes[id];
  if (!n) return "";
  if (n.svg) return n.svg;
  return `<svg xmlns="http://www.w3.org/2000/svg"${attrText(n.attrs)}>${n.defs ? `<defs>${n.defs}</defs>` : ""}${(n.children ?? []).map((c) => nodeHtml(board, c)).join("")}</svg>`;
}

/** Steps that turn a vector drawn as one piece into a layer for each of its parts. */
export function splitSvgOps(board: Board, id: string): Op[] {
  const n = board.nodes[id];
  if (!n || n.type !== "svg" || !n.svg) throw new OpError("Only a vector drawn as one piece can be split into its parts.");
  const found = parseHtml(n.svg).children.find((c): c is HEl => typeof c !== "string" && c.tag === "svg");
  if (!found) throw new OpError("There's no <svg> in that vector.");
  const t = svgNodes(inlineSvgStyles(found), id, {}, n.name);
  const root = t.nodes[t.id];
  const parts = { ...t.nodes };
  delete parts[t.id];
  const kids = root.children ?? [];
  return [
    { op: "set", id, svg: null, shape: null, attrs: root.attrs ?? {}, defs: root.defs ?? null },
    ...(kids.length ? [{ op: "add" as const, nodes: parts, ids: kids, parent: id }] : []),
  ];
}

/** Steps that make a vector's parts one piece again (one layer, its SVG markup). */
export function flattenSvgOps(board: Board, id: string): Op[] {
  const n = board.nodes[id];
  if (!n || n.type !== "svg" || n.svg) throw new OpError("Only a vector in parts can be made one piece.");
  const markup = svgMarkup(board, id);
  return [
    ...(n.children?.length ? [{ op: "delete" as const, ids: n.children.slice() }] : []),
    { op: "set", id, svg: markup, attrs: Object.fromEntries(Object.keys(n.attrs ?? {}).map((k) => [k, null])), defs: null },
  ];
}

/** One shape of a text layer turned into vectors: a letter, a line under the words, a highlight behind them. */
export interface OutlinePart {
  name: string;
  tag: string;
  attrs: Record<string, string>;
  /** What stays a character: an emoji, which is a picture in its font and has no outline. */
  text?: string;
}

/** A text layer's words as shapes, worked out by the engine's browser (text-outline.ts). */
export interface TextOutline {
  /** Inside its borders: the space its shapes are measured in. */
  width: number;
  height: number;
  /** Borders included: the layer's size. */
  box: { width: number; height: number };
  parts: OutlinePart[];
  /** Gradients the letters are filled with, their ids starting with "{id}" (as in the parts). */
  defs?: string;
  /** The words showed the layer's background through them: it's the letters' fill now. */
  painted?: boolean;
  /** Its text shadow, as a filter. */
  shadow?: string;
  /** How far down its row it sat, when it was lined up by its baseline. */
  top?: number;
  /** How many characters stay characters. */
  words?: number;
  /** A fill a vector can't have became a plain colour. */
  approximate?: boolean;
}

/** What only words use, or a box that holds them: a vector has no use for it. */
const WORDS_ONLY =
  /^(font|text|letterSpacing|word|line|white|overflow|hyphen|tabSize|direction|writingMode|unicodeBidi|quotes|verticalAlign|webkit(Text|Line|Box|Font|Background)|Webkit(Text|Line|Box|Font|Background)|padding|gap|rowGap|columnGap|column|align(Items|Content)|justify(Content|Items)|place(Items|Content)|flex|display|aspectRatio|boxSizing|width|height|min|max|inlineSize|blockSize)/;

/** Why a text layer can't be turned into shapes, if it can't: it isn't text, or it's inside a component's copy. */
export function outlineProblem(board: Board, id: string): string | undefined {
  const n = board.nodes[id];
  if (!n || n.type !== "text") return `${n ? `“${n.name}”` : `Layer ${id}`} isn't a text layer.`;
  const root = instanceRootOf(board, id);
  if (root) return `“${n.name}” is in a copy of “${defNode(board, board.nodes[root].instanceOf ?? "")?.name ?? "a component"}”. Detach the copy first, or convert the text in the component itself.`;
}

/** Copies of a text layer in a component that say something else: turned into shapes, they all get the component's. */
export const ownWordsOf = (board: Board, id: string): number => Object.values(board.nodes).filter((n) => n.master === id && n.overrides?.includes("text")).length;

/**
 * Steps that make a text layer a vector, each of its letters a shape: it looks as the words did, and
 * they can't be typed in any more. It stays the same layer (its id, place, name and effects), so
 * comments on it and links to it hold.
 */
export function outlineTextOps(board: Board, id: string, o: TextOutline): Op[] {
  const problem = outlineProblem(board, id);
  if (problem) throw new OpError(problem);
  const n = board.nodes[id];
  const own = newId();
  const ref = (v: string) => v.replaceAll("{id}", `t${own}-`);
  const style: Style = {};
  for (const [k, v] of Object.entries(n.style)) if (!WORDS_ONLY.test(k) && !(o.painted && k.startsWith("background"))) style[k] = v;
  style.width = `${round(o.box.width, 2)}px`;
  style.height = `${round(o.box.height, 2)}px`;
  style.flexShrink = "0";
  // Letters reach past their box (a tail, an italic's end), unless the layer cut them off.
  style.overflow = /hidden|clip/.test(n.style.overflow ?? "") ? "hidden" : "visible";
  if (n.style.display === "none") style.display = "none";
  if (o.shadow) style.filter = [n.style.filter, o.shadow].filter((v) => v && v !== "none").join(" ");
  if (o.top !== undefined) {
    style.alignSelf = "flex-start";
    style.marginTop = `${round(o.top, 2)}px`;
  }
  const nodes: Record<string, BoardNode> = {};
  const children = o.parts.map((p) => {
    const c = newId();
    nodes[c] = { id: c, type: "vector", tag: vectorTag(p.tag), name: p.name.slice(0, 120), parent: id, style: {}, attrs: Object.fromEntries(Object.entries(p.attrs).map(([k, v]) => [k, ref(v)])), ...(p.text === undefined ? {} : { text: escText(p.text) }) };
    return c;
  });
  nodes[id] = {
    id,
    type: "svg",
    name: n.name,
    parent: n.parent,
    attrs: { viewBox: `0 0 ${round(o.width, 2)} ${round(o.height, 2)}` },
    style,
    children,
    ...(o.defs ? { defs: ref(o.defs) } : {}),
    ...(n.hidden ? { hidden: true } : {}),
    ...(n.locked ? { locked: true } : {}),
    ...(n.mask ? { mask: n.mask } : {}),
    ...(n.effects ? { effects: cleanEffects(n.effects, "svg") } : {}),
    ...(n.interactions ? { interactions: cloneInteractions(n.interactions) } : {}),
  };
  const page = n.parent ? undefined : board.pages.find((p) => p.children.includes(id));
  const index = (n.parent ? (board.nodes[n.parent].children ?? []) : (page?.children ?? [])).indexOf(id);
  return [
    { op: "delete", ids: [id] },
    { op: "add", nodes, ids: [id], parent: n.parent, ...(page ? { page: page.id } : {}), index },
  ];
}

/** Whether a layer can sit in `parent` (null: on the page): a vector's parts only in a vector (or a group in one), everything else only in frames. */
export function canHold(parent: BoardNode | null | undefined, child: BoardNode): boolean {
  if (child.type === "vector") return Boolean(parent && ((parent.type === "svg" && !parent.svg) || (parent.type === "vector" && parent.tag === "g")));
  return !parent || parent.type === "frame";
}

// Moving and resizing a vector's parts: their own coordinates change (x and y, a path's points…),
// so the drawing stays crisp and strokes keep their width. What can't be (a group, words, units
// like %) gets a transform instead.

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

const fmt = (n: number) => String(round(n, 3) + 0);

interface PathSeg {
  c: string;
  a: number[];
}
const PATH_ARGS: Record<string, number> = { m: 2, l: 2, h: 1, v: 1, c: 6, s: 4, q: 4, t: 2, a: 7, z: 0 };

/** Path data as commands and their numbers (arc flags may be written run together: "a1 1 0 011 1"). */
export function parsePath(d: string): PathSeg[] {
  const out: PathSeg[] = [];
  let i = 0;
  const n = d.length;
  let cmd = "";
  const ws = () => {
    while (i < n && /[\s,]/.test(d[i])) i++;
  };
  const num = (): number | null => {
    ws();
    const m = /^[-+]?(?:\d*\.\d+|\d+\.?\d*)(?:[eE][-+]?\d+)?/.exec(d.slice(i, i + 40));
    if (!m) return null;
    i += m[0].length;
    return Number(m[0]);
  };
  const flag = (): number | null => {
    ws();
    if (d[i] === "0" || d[i] === "1") return Number(d[i++]);
    return null;
  };
  while (i < n) {
    ws();
    if (i >= n) break;
    if (/[a-zA-Z]/.test(d[i])) {
      cmd = d[i++];
      if (cmd.toLowerCase() === "z") {
        out.push({ c: cmd, a: [] });
        continue;
      }
    } else if (!cmd || cmd.toLowerCase() === "z") break;
    const lc = cmd.toLowerCase();
    const k = PATH_ARGS[lc];
    if (k === undefined) break;
    const args: number[] = [];
    for (let j = 0; j < k; j++) {
      const v = lc === "a" && (j === 3 || j === 4) ? flag() : num();
      if (v === null) return out;
      args.push(v);
    }
    out.push({ c: cmd, a: args });
    // More numbers after a move are lines.
    if (lc === "m") cmd = cmd === "m" ? "l" : "L";
  }
  return out;
}

/** Path data with every point moved by `map` (absolute points) and scaled by sx, sy (relative ones). */
export function mapPath(d: string, map: (x: number, y: number) => [number, number], sx: number, sy: number): string {
  return parsePath(d)
    .map((s, idx) => {
      const lc = s.c.toLowerCase();
      // A path's first move is absolute even when written in lower case.
      const rel = s.c === lc && !(idx === 0 && lc === "m");
      const P = (x: number, y: number): [number, number] => (rel ? [x * sx, y * sy] : map(x, y));
      const a = s.a;
      if (lc === "z") return s.c;
      if (lc === "h") return s.c + fmt(rel ? a[0] * sx : map(a[0], 0)[0]);
      if (lc === "v") return s.c + fmt(rel ? a[0] * sy : map(0, a[0])[1]);
      if (lc === "a") {
        const [x, y] = P(a[5], a[6]);
        return `${s.c}${fmt(Math.abs(a[0] * sx))} ${fmt(Math.abs(a[1] * sy))} ${fmt(a[2])} ${a[3]} ${sx * sy < 0 ? 1 - a[4] : a[4]} ${fmt(x)} ${fmt(y)}`;
      }
      const pts: number[] = [];
      for (let j = 0; j + 1 < a.length; j += 2) pts.push(...P(a[j], a[j + 1]));
      return s.c + pts.map(fmt).join(" ");
    })
    .join("");
}

const near1 = (k: number) => (Math.abs(k - 1) < 1e-6 ? 1 : k);

/**
 * A vector part's attributes after its box goes from `from` to `to` (both in its own coordinates):
 * moved, or stretched to the new size. Null when its own coordinates can't say it (a group, words
 * being resized, sizes in % or em): give it a transform with `vectorTransform` instead.
 */
export function vectorFit(n: BoardNode, from: Box, to: Box): { attrs: Record<string, string | null>; tag?: string } | null {
  const sx = near1(from.width > 1e-9 ? to.width / from.width : 1);
  const sy = near1(from.height > 1e-9 ? to.height / from.height : 1);
  const X = (x: number) => to.x + (x - from.x) * sx;
  const Y = (y: number) => to.y + (y - from.y) * sy;
  const a = n.attrs ?? {};
  // A number as written (px or bare), the default when it isn't written, undefined if it has units.
  const v = (k: string, d?: number): number | undefined => {
    const raw = a[k];
    if (raw === undefined) return d;
    const m = /^\s*(-?(?:\d*\.\d+|\d+\.?\d*)(?:e[-+]?\d+)?)(px)?\s*$/i.exec(raw);
    return m ? Number(m[1]) : undefined;
  };
  // Several numbers, or null if any has units.
  const many = (...ks: [string, number | undefined][]): number[] | null => {
    const out: number[] = [];
    for (const [k, d] of ks) {
      const x = v(k, d);
      if (x === undefined) return null;
      out.push(x);
    }
    return out;
  };
  const scaled = sx !== 1 || sy !== 1;
  switch (n.tag) {
    case "rect":
    case "image":
    case "use":
    case "svg": {
      const xy = many(["x", 0], ["y", 0]);
      const w = v("width");
      const h = v("height");
      if (!xy) return null;
      const [x, y] = xy;
      if (scaled && (w === undefined || h === undefined)) return null;
      return { attrs: { x: fmt(X(x)), y: fmt(Y(y)), ...(w !== undefined ? { width: fmt(Math.max(0, w * sx)) } : {}), ...(h !== undefined ? { height: fmt(Math.max(0, h * sy)) } : {}) } };
    }
    case "circle": {
      const c = many(["cx", 0], ["cy", 0], ["r", undefined]);
      if (!c) return null;
      const [cx, cy, r] = c;
      if (Math.abs(sx - sy) < 0.01) return { attrs: { cx: fmt(X(cx)), cy: fmt(Y(cy)), r: fmt(r * (sx + sy) / 2) } };
      return { tag: "ellipse", attrs: { cx: fmt(X(cx)), cy: fmt(Y(cy)), rx: fmt(r * sx), ry: fmt(r * sy), r: null } };
    }
    case "ellipse": {
      const c = many(["cx", 0], ["cy", 0], ["rx", undefined], ["ry", undefined]);
      if (!c) return null;
      const [cx, cy, rx, ry] = c;
      return { attrs: { cx: fmt(X(cx)), cy: fmt(Y(cy)), rx: fmt(rx * sx), ry: fmt(ry * sy) } };
    }
    case "line": {
      const p = many(["x1", 0], ["y1", 0], ["x2", 0], ["y2", 0]);
      if (!p) return null;
      return { attrs: { x1: fmt(X(p[0])), y1: fmt(Y(p[1])), x2: fmt(X(p[2])), y2: fmt(Y(p[3])) } };
    }
    case "polyline":
    case "polygon": {
      const nums = (a.points ?? "").match(/[-+]?(?:\d*\.\d+|\d+\.?\d*)(?:e[-+]?\d+)?/gi)?.map(Number) ?? [];
      if (nums.length < 2) return null;
      const out: string[] = [];
      for (let i = 0; i + 1 < nums.length; i += 2) out.push(`${fmt(X(nums[i]))},${fmt(Y(nums[i + 1]))}`);
      return { attrs: { points: out.join(" ") } };
    }
    case "path":
      return a.d ? { attrs: { d: mapPath(a.d, (x, y) => [X(x), Y(y)], sx, sy) } } : null;
    case "text": {
      // Words move by their x and y; resizing them (or words placed letter by letter) takes a transform.
      if (scaled || /\b(x|y|dx|dy)=/.test(n.text ?? "")) return null;
      const xy = many(["x", 0], ["y", 0]);
      if (!xy) return null;
      return { attrs: { x: fmt(X(xy[0])), y: fmt(Y(xy[1])) } };
    }
    default:
      return null;
  }
}

/**
 * A transform that takes a part's box from `from` to `to` (in the coordinates its transform is
 * written in, its parent's), put before the one it has. A move or resize just before is folded in.
 */
export function vectorTransform(old: string | undefined, from: Box, to: Box): string {
  let sx = near1(from.width > 1e-9 ? to.width / from.width : 1);
  let sy = near1(from.height > 1e-9 ? to.height / from.height : 1);
  let tx = to.x - from.x * sx;
  let ty = to.y - from.y * sy;
  let rest = (old ?? "").trim();
  const N = "(-?(?:\\d*\\.\\d+|\\d+\\.?\\d*)(?:e[-+]?\\d+)?)";
  const lead = new RegExp(`^translate\\(\\s*${N}(?:[\\s,]+${N})?\\s*\\)(?:\\s*scale\\(\\s*${N}(?:[\\s,]+${N})?\\s*\\))?`, "i").exec(rest);
  if (lead) {
    // T(t)·S(s) after T(a)·S(c) is T(t + s·a)·S(s·c).
    const ax = Number(lead[1]);
    const ay = Number(lead[2] ?? 0);
    const cx = lead[3] !== undefined ? Number(lead[3]) : 1;
    const cy = lead[3] !== undefined ? Number(lead[4] ?? lead[3]) : 1;
    tx += sx * ax;
    ty += sy * ay;
    sx *= cx;
    sy *= cy;
    rest = rest.slice(lead[0].length).trim();
  }
  sx = near1(sx);
  sy = near1(sy);
  const t = `translate(${fmt(tx)} ${fmt(ty)})${sx !== 1 || sy !== 1 ? ` scale(${fmt(sx)} ${fmt(sy)})` : ""}`;
  return rest ? `${t} ${rest}` : t;
}

/** Plain words of some HTML, for names and searches. */
export function plainText(html: string | undefined): string {
  return decodeEntities((html ?? "").replace(/<br\s*\/?>/gi, " ").replace(/<[^>]*>/g, "")).replace(/\s+/g, " ").trim();
}

// ---------------------------------------------------------------------------------------------
// HTML → layers

/** What a tag looks like when the HTML doesn't say (browsers' defaults that matter for a design). */
const TAG_TEXT: Record<string, Style> = {
  h1: { fontSize: "32px", fontWeight: "700" },
  h2: { fontSize: "24px", fontWeight: "700" },
  h3: { fontSize: "20px", fontWeight: "700" },
  h4: { fontSize: "16px", fontWeight: "700" },
  h5: { fontSize: "14px", fontWeight: "700" },
  h6: { fontSize: "12px", fontWeight: "700" },
  b: { fontWeight: "700" },
  strong: { fontWeight: "700" },
  i: { fontStyle: "italic" },
  em: { fontStyle: "italic" },
  u: { textDecoration: "underline" },
  s: { textDecoration: "line-through" },
  del: { textDecoration: "line-through" },
  code: { fontFamily: "ui-monospace, Menlo, monospace" },
  kbd: { fontFamily: "ui-monospace, Menlo, monospace" },
  pre: { fontFamily: "ui-monospace, Menlo, monospace", whiteSpace: "pre" },
  small: { fontSize: "0.83em" },
  mark: { backgroundColor: "#fff3a3" },
  sub: { verticalAlign: "sub", fontSize: "0.75em" },
  sup: { verticalAlign: "super", fontSize: "0.75em" },
};

/** What's in an element; in a <pre>, without the line break right after its tag, which HTML leaves out. */
const afterPre = (el: HEl): HNode[] => {
  const first = el.children[0];
  return el.tag === "pre" && typeof first === "string" ? [first.replace(/^\r?\n/, ""), ...el.children.slice(1)] : el.children;
};

const SKIP = new Set(["script", "style", "head", "meta", "link", "title", "template", "noscript", "base"]);
const LAYER_NAMES: Record<string, string> = {
  header: "Header", nav: "Nav", footer: "Footer", main: "Main", section: "Section", aside: "Aside", article: "Article", form: "Form",
  button: "Button", a: "Link", ul: "List", ol: "List", li: "Item", figure: "Figure", table: "Table", label: "Label", hr: "Divider",
};
/** Displays that flow like a block (stacked) or inline (in a line of text): a frame takes these as a column. */
const FLOWING = new Set(["", "block", "inline", "inline-block", "list-item", "flow-root", "contents", "table", "table-row", "table-cell"]);

export interface Imported {
  /** The top-level layers, in order. */
  roots: string[];
  nodes: Record<string, BoardNode>;
  warnings: string[];
  /** Components written back from a board's own HTML (data-id): the new layer → the one it was. */
  was?: Record<string, string>;
  /** CSS custom properties found in :root <style> blocks (copied with a frame, or pasted HTML). */
  tokens?: BoardToken[];
}

/** Puts a copy of a component where the HTML has <component> or data-copy-of (components.ts): its layers go in `nodes`. Nothing back: read as ordinary HTML. */
export type PlaceComponent = (el: HEl, parent: string | null, style: Style, nodes: Record<string, BoardNode>, warnings: string[]) => string | undefined;

function isInlineOnly(el: HEl): boolean {
  return el.children.every((c) => typeof c === "string" || (INLINE.has(c.tag) && isInlineOnly(c)));
}
function hasWords(el: HEl): boolean {
  return el.children.some((c) => (typeof c === "string" ? c.trim() !== "" : hasWords(c)));
}

function nameFor(el: HEl, fallback: string, words?: string): string {
  const given = el.attrs["data-name"] || el.attrs["aria-label"] || el.attrs.alt || el.attrs.title || el.attrs.id;
  if (given) return given.slice(0, 60);
  if (words) return words.length > 40 ? words.slice(0, 39) + "…" : words;
  return LAYER_NAMES[el.tag] ?? fallback;
}

/**
 * Turn HTML into board layers. Inline styles (style="…") are the design: class names and <style>
 * blocks aren't read. Elements holding only words (and inline tags) become text layers; <img> an
 * image, <svg> a vector; everything else a frame. A frame that flowed as a block becomes a flex
 * column, so it can be edited like the rest (and looks the same).
 */
export function htmlToNodes(html: string, opts: { wholeSvg?: boolean; component?: PlaceComponent } = {}): Imported {
  const doc = parseHtml(html);
  const nodes: Record<string, BoardNode> = {};
  const was: Record<string, string> = {};
  const htmlIds: Record<string, string> = {};
  const warnings: string[] = [];
  let classes = 0;
  let styles = 0;
  // Pull CSS custom properties from :root <style> blocks (e.g. copied Glassine frames or pasted HTML)
  // while skipping <svg><style> (which inlineSvgStyles handles separately).
  const extractedTokenMap = new Map<string, string>();
  const tokenOnlyStyles = new Set<HEl>();
  const scanStyles = (el: HEl) => {
    if (el.tag === "svg") return;
    if (el.tag === "style") {
      const css = el.children.filter((c): c is string => typeof c === "string").join("");
      const got = extractRootTokens(css);
      for (const t of got.tokens) extractedTokenMap.set(t.name, t.value);
      if (el.attrs["data-board-tokens"] !== undefined || (got.tokens.length > 0 && !got.hasOtherRules)) tokenOnlyStyles.add(el);
      return;
    }
    for (const c of el.children) if (typeof c !== "string") scanStyles(c);
  };
  scanStyles(doc);
  const { definedClasses, handledStyles } = inlineHtmlStyles(doc, warnings);
  const extractedTokens: BoardToken[] = [...extractedTokenMap].map(([name, value]) => ({ name, value }));
  const findBody = (el: HEl): HEl | undefined => {
    for (const c of el.children) {
      if (typeof c === "string") continue;
      if (c.tag === "body") return c;
      const b = c.tag === "html" ? findBody(c) : undefined;
      if (b) return b;
    }
    return undefined;
  };
  const top = findBody(doc) ?? doc;

  const add = (node: Omit<BoardNode, "id">): string => {
    const id = newId();
    nodes[id] = { id, ...node };
    return id;
  };

  const convert = (el: HEl, parent: string | null, inFlowColumn: boolean): string | undefined => {
    if (SKIP.has(el.tag)) {
      if (el.tag === "style" && !tokenOnlyStyles.has(el) && !handledStyles.has(el)) styles++;
      return undefined;
    }
    if (el.tag === "br" || el.tag === "wbr") return undefined;
    if (el.attrs.class) {
      const elClasses = el.attrs.class.split(/\s+/).filter(Boolean);
      if (elClasses.some((c) => !definedClasses.has(c))) classes++;
    }
    const own = gridLonghands(parseStyle(el.attrs.style));
    if (own.display === "none") return undefined;
    // Something that sat in a line (inline, inline-block) keeps its own width when its parent becomes a column.
    const inlineLevel = INLINE.has(el.tag) ? !own.display || own.display.startsWith("inline") : (own.display ?? "").startsWith("inline");
    const style: Style = { ...own };
    if (inFlowColumn && inlineLevel && !style.alignSelf) style.alignSelf = "flex-start";
    if (opts.component && (el.tag === "component" || el.tag === "clone" || el.attrs["data-copy-of"] !== undefined)) {
      const copy = opts.component(el, parent, style, nodes, warnings);
      if (copy) return copy;
    }

    // A shader: a frame with one (<div data-shader> as boards write it), or <canvas data-shader> (see
    // the Shaders section). With nothing else in it, it gets a size of its own; with layers, it's a
    // frame like any other, its shader behind them.
    let shader: ShaderSpec | undefined;
    if (isShaderElement(el)) {
      if (style.isolation === "isolate") delete style.isolation;
      const inner = shaderInner(el);
      if (el.tag === "canvas" || !inner.some((c) => typeof c !== "string" || c.trim())) return add(shaderLayer(el, parent, style, warnings));
      shader = shaderOf(el, warnings);
      el = { ...el, children: inner };
    }
    if (el.tag === "img") {
      if (!style.objectFit && style.width && style.height) style.objectFit = "cover";
      for (const k of ["width", "height"] as const) if (!style[k] && pxValue(el.attrs[k]) !== undefined) style[k] = `${pxValue(el.attrs[k])}px`;
      return add({ type: "image", name: nameFor(el, "Image"), parent, style, src: el.attrs.src ?? "" });
    }
    if (el.tag === "video") {
      // As HTML has it: autoplay, loop and muted when the tag says so. Its file is the src, or its first <source>.
      if (!style.objectFit && style.width && style.height) style.objectFit = "cover";
      for (const k of ["width", "height"] as const) if (!style[k] && pxValue(el.attrs[k]) !== undefined) style[k] = `${pxValue(el.attrs[k])}px`;
      const source = el.children.find((c): c is HEl => typeof c !== "string" && c.tag === "source" && Boolean(c.attrs.src));
      const has = (k: string) => k in el.attrs && el.attrs[k] !== "false";
      return add({
        type: "video",
        name: nameFor(el, "Video"),
        parent,
        style,
        src: el.attrs.src ?? source?.attrs.src ?? "",
        ...(el.attrs.poster ? { poster: el.attrs.poster } : {}),
        video: { autoplay: has("autoplay"), loop: has("loop"), muted: has("muted") },
      });
    }
    if (el.tag === "svg") {
      el = inlineSvgStyles(el, warnings);
      const view = (el.attrs.viewBox ?? el.attrs.viewbox ?? "").split(/[\s,]+/).map(Number);
      const w = pxValue(el.attrs.width) ?? (view.length === 4 && view[2] > 0 ? view[2] : 24);
      const h = pxValue(el.attrs.height) ?? (view.length === 4 && view[3] > 0 ? view[3] : 24);
      if (!style.width) style.width = `${w}px`;
      if (!style.height) style.height = `${h}px`;
      const name = nameFor(el, w <= 48 && h <= 48 ? "Icon" : "Vector");
      // Its parts become layers of their own, unless it has none to speak of (or far too many).
      const parts = svgPartCount(el);
      if (!opts.wholeSvg && parts > 0 && parts <= MAX_VECTOR_PARTS) {
        const t = svgNodes(el, parent, style, name);
        Object.assign(nodes, t.nodes);
        return t.id;
      }
      const attrs = { ...el.attrs };
      delete attrs.style;
      delete attrs.class;
      return add({ type: "svg", name, parent, style, svg: serializeSvg({ ...el, attrs }) });
    }
    if (el.tag === "input" || el.tag === "textarea" || el.tag === "select") {
      const words = el.attrs.value || (el.tag === "textarea" ? el.children.join("") : "") || el.attrs.placeholder || "";
      if (!el.attrs.value && el.attrs.placeholder && !style.color) style.color = "#9a9aa3";
      return add({ type: "text", name: nameFor(el, "Input"), parent, style, text: escText(words) });
    }
    if (el.tag === "hr") {
      return add({ type: "frame", name: nameFor(el, "Divider"), parent, style: { alignSelf: "stretch", height: "1px", backgroundColor: "#e4e4e7", flexShrink: "0", ...style }, children: [] });
    }
    // Words (with inline tags) are a text layer, unless the element lays its children out itself or is a component frame.
    const laysOut = /^(inline-)?(flex|grid)$/.test(own.display ?? "");
    const isComponentEl = el.attrs["data-component"] !== undefined || el.attrs["data-component-set"] !== undefined;
    if (!laysOut && !shader && !isComponentEl && isInlineOnly(el) && hasWords(el)) {
      const styled = { ...TAG_TEXT[el.tag], ...style };
      const text = inlineHtml(afterPre(el), spacesIn(styled) ?? spacesOf(nodes, parent));
      return add({ type: "text", name: nameFor(el, "Text", plainText(text)), parent, style: styled, text });
    }
    // A frame. Block flow becomes a column, so its children stack as they did.
    if (FLOWING.has(style.display ?? "")) {
      style.display = "flex";
      if (!style.flexDirection) style.flexDirection = "column";
    } else if (style.display === "inline-flex") style.display = "flex";
    else if (style.display === "inline-grid") style.display = "grid";
    const isSet = el.attrs["data-component-set"] !== undefined;
    const isComp = !isSet && el.attrs["data-component"] !== undefined;
    const rawVariant = el.attrs["data-variant"];
    const vProps = isComp && rawVariant ? cleanVariantProps(parseVariantName(rawVariant)) : undefined;
    const id = add({
      type: "frame",
      name: nameFor(el, shader ? shaderName(el, shader) : "Frame"),
      parent,
      style,
      children: [],
      ...(shader ? { shader } : {}),
      ...(isSet ? { isComponentSet: true } : {}),
      ...(isComp ? { isComponent: true } : {}),
      ...(vProps ? { variantProps: vProps } : {}),
    });
    if ((isSet || isComp) && el.attrs["data-id"]) was[id] = el.attrs["data-id"];
    const column = style.display === "flex" && (style.flexDirection ?? "row").startsWith("column");
    const kids: string[] = [];
    // Words between blocks become text layers of their own.
    let run: HNode[] = [];
    const flush = () => {
      if (run.some((c) => (typeof c === "string" ? c.trim() : hasWords(c)))) {
        const text = inlineHtml(run, spacesOf(nodes, id));
        kids.push(add({ type: "text", name: nameFor({ tag: "span", raw: "span", attrs: {}, children: [] }, "Text", plainText(text)), parent: id, style: {}, text }));
      }
      run = [];
    };
    // In a flex or grid frame as written, every child is an item of its own; in block flow, words
    // and plain inline tags run together into one text layer, as they read.
    for (const c of el.children) {
      const plain = typeof c === "string" || (INLINE.has(c.tag) && isInlineOnly(c) && !c.attrs.style && c.tag !== "a");
      if (plain && !laysOut) {
        run.push(c);
        continue;
      }
      flush();
      if (typeof c === "string") {
        run.push(c);
        flush();
        continue;
      }
      // What a mask shows, as boards write it out: its layers are this frame's own.
      if (c.attrs["data-mask-scope"] !== undefined) {
        for (const inner of c.children) {
          if (typeof inner === "string") continue;
          for (const g of inner.children) {
            if (typeof g === "string") continue;
            const k = convert(g, id, column);
            if (k) {
              const fx = effectsFromAttrs(g.attrs, warnings, nodes[k]);
              if (fx) nodes[k].effects = fx;
              const ix = interactionsFromAttrs(g.attrs, warnings);
              if (ix) nodes[k].interactions = ix;
              const srcId = g.attrs["data-id"] || g.attrs.id;
              if (srcId) htmlIds[srcId] = k;
              kids.push(maskFromHtml(nodes[k], g));
            }
          }
        }
        continue;
      }
      const k = convert(c, id, column);
      if (k) {
        const fx = effectsFromAttrs(c.attrs, warnings, nodes[k]);
        if (fx) nodes[k].effects = fx;
        const ix = interactionsFromAttrs(c.attrs, warnings);
        if (ix) nodes[k].interactions = ix;
        const srcId = c.attrs["data-id"] || c.attrs.id;
        if (srcId) htmlIds[srcId] = k;
        kids.push(maskFromHtml(nodes[k], c));
      }
    }
    flush();
    nodes[id].children = kids;
    if (nodes[id].isComponentSet) {
      const order: string[] = [];
      let idx = 0;
      for (const cid of kids) {
        const cn = nodes[cid];
        if (!cn || cn.type !== "frame") continue;
        idx++;
        cn.isComponent = true;
        const parsed = cn.variantProps ?? cleanVariantProps(parseVariantName(cn.name));
        if (parsed) {
          cn.variantProps = parsed;
          for (const k of Object.keys(parsed)) if (!order.includes(k)) order.push(k);
        } else {
          const fallbackKey = order[0] ?? "Property 1";
          if (!order.includes(fallbackKey)) order.push(fallbackKey);
          cn.variantProps = { [fallbackKey]: cn.name || (idx === 1 ? "Default" : `Variant ${idx}`) };
        }
      }
      if (order.length) nodes[id].variantOrder = order;
    }
    importCssMask(nodes, id);
    return id;
  };

  const roots: string[] = [];
  let loose: HNode[] = [];
  const flushLoose = () => {
    if (loose.some((c) => (typeof c === "string" ? c.trim() : hasWords(c)))) {
      const text = inlineHtml(loose);
      roots.push(add({ type: "text", name: plainText(text).slice(0, 40) || "Text", parent: null, style: {}, text }));
    }
    loose = [];
  };
  for (const c of top.children) {
    if (typeof c === "string" || (INLINE.has(c.tag) && isInlineOnly(c) && !c.attrs.style)) {
      loose.push(c);
      continue;
    }
    flushLoose();
    const id = convert(c, null, false);
    // (A mask written as a top-level element is one when the HTML goes into a frame.)
    if (id) {
      const fx = effectsFromAttrs(c.attrs, warnings, nodes[id]);
      if (fx) nodes[id].effects = fx;
      const ix = interactionsFromAttrs(c.attrs, warnings);
      if (ix) nodes[id].interactions = ix;
      const srcId = c.attrs["data-id"] || c.attrs.id;
      if (srcId) htmlIds[srcId] = id;
      roots.push(maskFromHtml(nodes[id], c));
    }
  }
  flushLoose();
  if (Object.keys(htmlIds).length) {
    for (const nd of Object.values(nodes)) {
      if (nd.interactions?.length) nd.interactions = remapInteractions(nd.interactions, htmlIds);
    }
  }
  if (classes) warnings.push(`${classes} element${classes === 1 ? "" : "s"} had undefined class names (not in any <style> block). Define them in <style> or pass inline styles.`);
  if (styles) warnings.push(`<style> blocks are not read: put each element's styles in its style attribute.`);
  return {
    roots,
    nodes,
    warnings,
    ...(Object.keys(was).length ? { was } : {}),
    ...(extractedTokens.length ? { tokens: extractedTokens } : {}),
  };
}

// ---------------------------------------------------------------------------------------------
// Layers → HTML

export interface HtmlOptions {
  /** Put data-id (and data-name) on every element, so the HTML can be matched to layers. */
  ids?: boolean;
  /** Turn an image's src into a loadable URL (a file path becomes a file:// or /file URL). */
  src?: (src: string) => string;
  /** Keep a top-level layer's place on the page (left/top). Off, it starts at 0,0. */
  placed?: boolean;
  /** Include hidden layers (shown hidden). */
  hidden?: boolean;
  /** Draw a video as its still (its first frame), for pictures: exports, thumbnails, screenshots. */
  still?: boolean;
  /** Carry each shader's GLSL and what to draw it with, for a page that plays it (Preview, exports, Copy as HTML). */
  code?: boolean;
}

/** CSS with each url(…) passed through `fn` (a local path made a loadable URL). Fragment-only #id refs stay untouched. */
export function mapCssUrls(value: string, fn: (src: string) => string): string {
  return value.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g, (m, _q: string, src: string) => {
    const trimmed = src.trim();
    if (!trimmed || trimmed.startsWith("#")) return m;
    return `url("${fn(trimmed)}")`;
  });
}

function mergeSvgOpenStyle(openTag: string, extraCss: string): string {
  if (!extraCss) return openTag;
  if (/\sstyle\s*=\s*"([^"]*)"/i.test(openTag)) {
    return openTag.replace(/\sstyle\s*=\s*"([^"]*)"/i, (_, cur: string) => {
      const base = cur.trim().replace(/;+$/, "");
      return ` style="${base ? `${base};` : ""}${extraCss}"`;
    });
  }
  if (/\sstyle\s*=\s*'([^']*)'/i.test(openTag)) {
    return openTag.replace(/\sstyle\s*=\s*'([^']*)'/i, (_, cur: string) => {
      const base = cur.trim().replace(/;+$/, "");
      return ` style="${escAttr(base ? `${base};` : "")}${extraCss}"`;
    });
  }
  return openTag.replace(/^<svg\b/i, `<svg style="${extraCss}"`);
}

export function nodeHtml(board: Board, id: string, opts: HtmlOptions = {}, depth = 0): string {
  const n = board.nodes[id];
  if (!n || (n.hidden && !opts.hidden)) return "";
  const style: Style = { ...n.style };
  if (opts.src) for (const [k, v] of Object.entries(style)) if (v.includes("url(")) style[k] = mapCssUrls(v, opts.src);
  if (n.parent === null && depth === 0 && !opts.placed) {
    delete style.left;
    delete style.top;
    if (style.position === "absolute") delete style.position;
  }
  if (n.hidden) style.display = "none";
  // A mask isn't drawn: its look is the mask of the layers after it (see childrenHtml).
  if (n.mask && maskActive(board, id)) style.visibility = "hidden";
  // A shader is drawn on a canvas behind the frame's layers: the frame holds it (see shaders.ts).
  if (n.shader && n.type === "frame") Object.assign(style, shaderBoxStyle(style));
  const css = styleText(style);
  const variantAttr = n.variantProps ? ` data-variant="${escAttr(formatVariantName(n.variantProps, n.parent ? board.nodes[n.parent]?.variantOrder : undefined))}"` : "";
  const attrs = `${opts.ids ? ` data-id="${id}" data-name="${escAttr(n.name)}"${n.isComponentSet ? " data-component-set" : ""}${n.isComponent ? " data-component" : ""}${variantAttr}${n.instanceOf ? ` data-copy-of="${n.instanceOf}"` : ""}` : ""}${n.mask ? ` data-mask="${n.mask}"` : ""}${effectsAttrs(n.effects)}${interactionsAttrs(n.interactions)}${css ? ` style="${escAttr(css)}"` : ""}`;
  switch (n.type) {
    case "text":
      return `<div${attrs}>${n.text ?? ""}</div>`;
    case "image": {
      const src = n.src ? (opts.src ? opts.src(n.src) : n.src) : "";
      return `<img${attrs} src="${escAttr(src)}" alt="${escAttr(n.name)}">`;
    }
    case "video": {
      const url = (s: string | undefined) => (s ? (opts.src ? opts.src(s) : s) : "");
      if (opts.still) return n.poster ? `<img${attrs} src="${escAttr(url(n.poster))}" alt="${escAttr(n.name)}">` : `<div${attrs}></div>`;
      const v = videoSettings(n);
      return `<video${attrs} src="${escAttr(url(n.src))}"${n.poster ? ` poster="${escAttr(url(n.poster))}"` : ""}${v.autoplay ? " autoplay" : ""}${v.loop ? " loop" : ""}${v.muted ? " muted" : ""} playsinline preload="metadata"></video>`;
    }
    case "svg": {
      const inner = `display:block;width:100%;height:100%${n.style.overflow ? `;overflow:${n.style.overflow}` : ""}`;
      // Its pictures (<image href>) load as an image layer's do.
      const pics = (s: string) => (opts.src ? mapSvgImages(s, opts.src) : s);
      if (n.svg) return `<div${attrs}>${pics(n.svg).replace(/^<svg\b[^>]*>/i, (open) => mergeSvgOpenStyle(open, inner))}</div>`;
      const kids = (n.children ?? []).map((c) => nodeHtml(board, c, opts, depth + 1)).join("");
      return `<div${attrs}><svg xmlns="http://www.w3.org/2000/svg"${attrText(n.attrs)} style="${inner}">${n.defs ? `<defs>${pics(n.defs)}</defs>` : ""}${kids}</svg></div>`;
    }
    case "vector": {
      const tag = vectorTag(n.tag);
      const inner = tag === "g" ? (n.children ?? []).map((c) => nodeHtml(board, c, opts, depth + 1)).join("") : opts.src ? mapSvgImages(n.text ?? "", opts.src) : (n.text ?? "");
      return `<${tag}${attrs}${attrText(opts.src ? svgImageAttrs(tag, n.attrs, opts.src) : n.attrs)}>${inner}</${tag}>`;
    }
    default:
      if (n.shader) return `<div${attrs}${shaderAttrs(n.shader, board.shaders, { code: opts.code })}>${shaderCanvas(n.shader)}${childrenHtml(board, n.children ?? [], opts, depth)}</div>`;
      return `<div${attrs}>${childrenHtml(board, n.children ?? [], opts, depth)}</div>`;
  }
}

/** The CSS every board is drawn with, in the Studio and in exports alike. */
export const BOARD_CSS =
  "*,*::before,*::after{box-sizing:border-box}img,video{display:block}" +
  // What a mask shows is drawn over the frame: clicks go through it to the layers it shows, and to those below.
  "[data-mask-scope]{pointer-events:none}[data-mask-scope]>*>*{pointer-events:auto}";

/**
 * How words are drawn where no layer says: the canvas's own text style (.bd-world in the Studio's
 * styles.css), which pictures, previews and shared pages start from too.
 */
export const BOARD_TEXT = "font:16px/normal Inter,-apple-system,system-ui,sans-serif;color:#000;-webkit-font-smoothing:antialiased";

/** A token's name as CSS has it: "--brand" (a name given as "brand" gets its dashes). */
export const tokenName = (name: string) => (name.trim().startsWith("--") ? name.trim() : `--${name.trim()}`);

/**
 * Steps that rename a token and every var() that uses it, as one change: layers' CSS, coloured words,
 * vectors (attributes, gradients, markup), shapes' settings, and other tokens that point at it. They
 * are the component's own, not changes made in its copies, so copies keep following their component.
 */
export function renameTokenOps(board: Board, from: string, to: string): Op[] {
  const a = tokenName(from);
  const z = tokenName(to);
  const at = board.tokens.findIndex((t) => t.name === a);
  if (at < 0) throw new OpError(`There's no token ${a} on this board.`);
  if (!/^--[A-Za-z0-9_-]+$/.test(z)) throw new OpError(`"${to}" can't be a token name: use letters, digits, - and _.`);
  if (a === z) return [];
  if (board.tokens.some((t) => t.name === z)) throw new OpError(`There's a token ${z} already.`);
  // var(--brand) and var(--brand, …), but not var(--brand-2).
  const re = new RegExp(`var\\(\\s*${a.replace(/[-]/g, "\\-")}(?=\\s*[,)])`, "g");
  const swap = (v: string) => v.replace(re, `var(${z}`);
  const ops: Op[] = [{ op: "token", name: z, value: board.tokens[at].value, index: at }];
  for (const n of Object.values(board.nodes)) {
    const p: Extract<Op, { op: "set" }> = { op: "set", id: n.id, sync: true };
    for (const [k, v] of Object.entries(n.style)) if (swap(v) !== v) (p.style ??= {})[k] = swap(v);
    for (const [k, v] of Object.entries(n.attrs ?? {})) if (swap(v) !== v) (p.attrs ??= {})[k] = swap(v);
    for (const f of ["text", "svg", "defs"] as const) if (n[f] && swap(n[f]!) !== n[f]) p[f] = swap(n[f]!);
    if (n.shape && JSON.stringify(n.shape).includes("var(")) {
      const shape = Object.fromEntries(Object.entries(n.shape).map(([k, v]) => [k, typeof v === "string" ? swap(v) : v]));
      if (JSON.stringify(shape) !== JSON.stringify(n.shape)) p.shape = shape;
    }
    if (n.shader?.params && JSON.stringify(n.shader.params).includes("var(")) {
      const params = Object.fromEntries(Object.entries(n.shader.params).map(([k, v]) => [k, typeof v === "string" ? swap(v) : v]));
      if (JSON.stringify(params) !== JSON.stringify(n.shader.params)) p.shader = { ...n.shader, params };
    }
    if (n.effects && JSON.stringify(n.effects).includes("var(")) {
      const effects = n.effects.map((ef) => Object.fromEntries(Object.entries(ef).map(([k, v]) => [k, typeof v === "string" ? swap(v) : v])) as LayerEffect);
      if (JSON.stringify(effects) !== JSON.stringify(n.effects)) p.effects = effects;
    }
    if (Object.keys(p).length > 3) ops.push(p);
  }
  for (const t of board.tokens) if (t.name !== a && swap(t.value) !== t.value) ops.push({ op: "token", name: t.name, value: swap(t.value) });
  ops.push({ op: "token", name: a, value: null });
  return ops;
}

/** A token carried with copied layers (from board.tokens, or an uncopied ancestor's CSS variable). */
export interface CopiedToken extends BoardToken {
  /** True when the variable was defined on an uncopied ancestor node's style rather than board.tokens. */
  scoped?: boolean;
}

const VALID_TOKEN_NAME = /^--[A-Za-z0-9_-]+$/;
const VAR_REF_RE = /var\(\s*(--[A-Za-z0-9_-]+)(?=\s*[,)])/g;

/** Every CSS custom property name referenced via var(--…) inside a string (including fallbacks). */
export function varNamesIn(s: string): string[] {
  if (!s || !s.includes("var(")) return [];
  const out: string[] = [];
  for (const m of s.matchAll(VAR_REF_RE)) out.push(m[1]);
  return out;
}

/** Rewrite var(--old) → var(--new) in a single pass using exact variable name boundaries. */
export function rewriteVars(s: string, map: Record<string, string>): string {
  if (!s || !s.includes("var(")) return s;
  return s.replace(VAR_REF_RE, (full, name: string) => {
    const next = map[name];
    return next ? full.replace(name, next) : full;
  });
}

function walkStrings(v: unknown, fn: (s: string) => void): void {
  if (typeof v === "string") fn(v);
  else if (Array.isArray(v)) for (const item of v) walkStrings(item, fn);
  else if (v && typeof v === "object") for (const item of Object.values(v as Record<string, unknown>)) walkStrings(item, fn);
}

function mapStrings<T>(v: T, fn: (s: string) => string): T {
  if (typeof v === "string") return fn(v) as T;
  if (Array.isArray(v)) return v.map((item) => mapStrings(item, fn)) as T;
  if (v && typeof v === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, val] of Object.entries(v as Record<string, unknown>)) out[k] = mapStrings(val, fn);
    return out as T;
  }
  return v;
}

/** Collect every variable referenced anywhere on a node (except its style map, handled separately). */
function nonStyleVarRefs(n: BoardNode): string[] {
  const refs: string[] = [];
  const take = (s: string | undefined) => {
    if (s && s.includes("var(")) for (const name of varNamesIn(s)) refs.push(name);
  };
  take(n.text);
  take(n.svg);
  take(n.defs);
  for (const v of Object.values(n.attrs ?? {})) take(v);
  if (n.shape) walkStrings(n.shape, take);
  if (n.shader?.params) walkStrings(n.shader.params, take);
  if (n.effects) walkStrings(n.effects, take);
  return refs;
}

/**
 * Collect every variable (board token or uncopied ancestor CSS custom property) needed by `ids`
 * and their subtrees, including transitive token-to-token references, preserving board token order.
 */
export function collectTokensForNodes(board: Board, ids: string[]): CopiedToken[] {
  const copiedSet = new Set<string>();
  for (const id of ids) for (const x of subtree(board, id)) copiedSet.add(x);
  if (!copiedSet.size) return [];

  const boardMap = new Map(board.tokens.map((t) => [t.name, t.value]));
  const boardOrder = new Map(board.tokens.map((t, i) => [t.name, i]));
  const found = new Map<string, CopiedToken>();
  const chasedBoard = new Set<string>();

  const resolveBoard = (name: string) => {
    if (!boardMap.has(name)) return;
    if (!found.has(name)) found.set(name, { name, value: boardMap.get(name)! });
    if (chasedBoard.has(name)) return;
    chasedBoard.add(name);
    for (const dep of varNamesIn(boardMap.get(name)!)) resolveBoard(dep);
  };

  const resolveFrom = (startId: string | null, name: string, stack: Set<string>) => {
    const stackKey = `${startId ?? ""}:${name}`;
    if (stack.has(stackKey)) return;
    stack.add(stackKey);
    let cur = startId;
    let guard = 0;
    while (cur && board.nodes[cur] && guard++ < 1000) {
      const n = board.nodes[cur];
      const own = n.style[name];
      if (own !== undefined && own !== "") {
        if (copiedSet.has(cur)) return; // Already defined inside the copied subtree.
        const val = String(own);
        if (!found.has(name)) found.set(name, { name, value: val, scoped: true });
        for (const dep of varNamesIn(val)) {
          resolveFrom(dep === name ? n.parent : cur, dep, stack);
        }
        return;
      }
      cur = n.parent;
    }
    resolveBoard(name);
  };

  for (const x of copiedSet) {
    const n = board.nodes[x];
    if (!n) continue;
    for (const [k, v] of Object.entries(n.style)) {
      if (!v || !v.includes("var(")) continue;
      for (const ref of varNamesIn(v)) resolveFrom(k === ref ? n.parent : x, ref, new Set());
    }
    for (const ref of nonStyleVarRefs(n)) resolveFrom(x, ref, new Set());
  }

  return [...found.values()].sort((a, b) => {
    const as = a.scoped ? 1 : 0;
    const bs = b.scoped ? 1 : 0;
    if (as !== bs) return as - bs;
    if (!a.scoped && !b.scoped) return (boardOrder.get(a.name) ?? 0) - (boardOrder.get(b.name) ?? 0);
    return 0;
  });
}

/** Collect every variable referenced by a copied style map from node `id` (for Copy/Paste Styles). */
export function collectTokensForStyle(board: Board, id: string, style: Style): CopiedToken[] {
  const boardMap = new Map(board.tokens.map((t) => [t.name, t.value]));
  const boardOrder = new Map(board.tokens.map((t, i) => [t.name, i]));
  const found = new Map<string, CopiedToken>();
  const chasedBoard = new Set<string>();

  const resolveBoard = (name: string) => {
    if (!boardMap.has(name)) return;
    if (!found.has(name)) found.set(name, { name, value: boardMap.get(name)! });
    if (chasedBoard.has(name)) return;
    chasedBoard.add(name);
    for (const dep of varNamesIn(boardMap.get(name)!)) resolveBoard(dep);
  };

  const resolveFrom = (startId: string | null, name: string, stack: Set<string>) => {
    const stackKey = `${startId ?? ""}:${name}`;
    if (stack.has(stackKey)) return;
    stack.add(stackKey);
    let cur = startId;
    let guard = 0;
    while (cur && board.nodes[cur] && guard++ < 1000) {
      const n = board.nodes[cur];
      const own = n.style[name];
      if (own !== undefined && own !== "") {
        if (cur === id && style[name] !== undefined) return;
        const val = String(own);
        if (!found.has(name)) found.set(name, { name, value: val, scoped: true });
        for (const dep of varNamesIn(val)) resolveFrom(dep === name ? n.parent : cur, dep, stack);
        return;
      }
      cur = n.parent;
    }
    resolveBoard(name);
  };

  for (const [k, v] of Object.entries(style)) {
    if (!v || !v.includes("var(")) continue;
    for (const ref of varNamesIn(v)) resolveFrom(k === ref ? (board.nodes[id]?.parent ?? null) : id, ref, new Set());
  }

  return [...found.values()].sort((a, b) => {
    const as = a.scoped ? 1 : 0;
    const bs = b.scoped ? 1 : 0;
    if (as !== bs) return as - bs;
    if (!a.scoped && !b.scoped) return (boardOrder.get(a.name) ?? 0) - (boardOrder.get(b.name) ?? 0);
    return 0;
  });
}

/** Serialize tokens as a self-contained <style data-board-tokens> block for clipboard / HTML export. */
export function tokensStyleTag(tokens: BoardToken[]): string {
  const valid = tokens.filter((t) => VALID_TOKEN_NAME.test(t.name) && String(t.value ?? "").trim() !== "");
  if (!valid.length) return "";
  const css = valid.map((t) => `${t.name}:${String(t.value).trim()}`).join(";").replace(/<\/style/gi, "<\\/style");
  return `<style data-board-tokens>:root{${css}}</style>`;
}

/** Split a CSS declaration block by top-level semicolons (respecting quotes and parentheses). */
function splitCssDecls(body: string): string[] {
  const out: string[] = [];
  let start = 0;
  let depth = 0;
  let quote = "";
  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (quote) {
      if (ch === "\\" && i + 1 < body.length) i++;
      else if (ch === quote) quote = "";
      continue;
    }
    if (ch === '"' || ch === "'") quote = ch;
    else if (ch === "(") depth++;
    else if (ch === ")" && depth > 0) depth--;
    else if (ch === ";" && depth === 0) {
      out.push(body.slice(start, i));
      start = i + 1;
    }
  }
  if (start < body.length) out.push(body.slice(start));
  return out;
}

/** Extract :root CSS custom property definitions from a <style> block's CSS text. */
export function extractRootTokens(css: string): { tokens: BoardToken[]; hasOtherRules: boolean } {
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const map = new Map<string, string>();
  let hasOtherRules = false;
  let i = 0;
  const n = clean.length;
  while (i < n) {
    while (i < n && /\s/.test(clean[i])) i++;
    if (i >= n) break;
    // Read rule prelude up to '{' or ';' (respecting quotes).
    let start = i;
    let quote = "";
    while (i < n) {
      const ch = clean[i];
      if (quote) {
        if (ch === "\\" && i + 1 < n) i++;
        else if (ch === quote) quote = "";
      } else if (ch === '"' || ch === "'") quote = ch;
      else if (ch === "{" || ch === ";") break;
      i++;
    }
    if (i >= n) {
      if (clean.slice(start).trim()) hasOtherRules = true;
      break;
    }
    if (clean[i] === ";") {
      if (clean.slice(start, i).trim()) hasOtherRules = true;
      i++;
      continue;
    }
    const selector = clean.slice(start, i).trim();
    i++; // consume '{'
    const bodyStart = i;
    let depth = 1;
    quote = "";
    while (i < n && depth > 0) {
      const ch = clean[i];
      if (quote) {
        if (ch === "\\" && i + 1 < n) i++;
        else if (ch === quote) quote = "";
      } else if (ch === '"' || ch === "'") quote = ch;
      else if (ch === "{") depth++;
      else if (ch === "}") depth--;
      i++;
    }
    const body = clean.slice(bodyStart, depth === 0 ? i - 1 : i);
    const selectors = selector.split(",").map((s) => s.trim().toLowerCase());
    if (selectors.includes(":root")) {
      if (selectors.some((s) => s !== ":root")) hasOtherRules = true;
      for (const decl of splitCssDecls(body)) {
        const trimmed = decl.trim();
        if (!trimmed) continue;
        const colon = trimmed.indexOf(":");
        if (colon < 0) {
          hasOtherRules = true;
          continue;
        }
        const prop = trimmed.slice(0, colon).trim();
        const val = trimmed.slice(colon + 1).trim();
        if (VALID_TOKEN_NAME.test(prop) && val) map.set(prop, val);
        else hasOtherRules = true;
      }
    } else {
      hasOtherRules = true;
    }
  }
  return { tokens: [...map].map(([name, value]) => ({ name, value })), hasOtherRules };
}

const normTokenVal = (v: string): string => {
  const t = v.trim().replace(/\s+/g, " ");
  return /^#[0-9a-f]{3,8}$/i.test(t) ? t.toLowerCase() : t;
};

/** Rewrite var(--old) → var(--new) across all fields of a pasted node map (in place), respecting local --var overrides inside `nodes`. */
export function rewriteNodeVars(nodes: Record<string, BoardNode>, map: Record<string, string>): void {
  if (!Object.keys(map).length) return;
  const shadowed = (startId: string | null, name: string): boolean => {
    let cur = startId;
    let guard = 0;
    while (cur && nodes[cur] && guard++ < 1000) {
      const own = nodes[cur].style[name];
      if (own !== undefined && own !== "") return true;
      cur = nodes[cur].parent;
    }
    return false;
  };
  const activeMapFor = (startId: string | null): Record<string, string> => {
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(map)) if (!shadowed(startId, k)) out[k] = v;
    return out;
  };
  for (const n of Object.values(nodes)) {
    const nodeMap = activeMapFor(n.id);
    const parentMap = activeMapFor(n.parent);
    const hasNodeMap = Object.keys(nodeMap).length > 0;
    for (const [k, v] of Object.entries(n.style)) {
      const m = k.startsWith("--") && k in map ? { ...nodeMap, ...(parentMap[k] ? { [k]: parentMap[k] } : {}) } : nodeMap;
      if (!Object.keys(m).length) continue;
      const next = rewriteVars(v, m);
      if (next !== v) n.style[k] = next;
    }
    if (!hasNodeMap) continue;
    if (n.attrs) {
      for (const [k, v] of Object.entries(n.attrs)) {
        const next = rewriteVars(v, nodeMap);
        if (next !== v) n.attrs[k] = next;
      }
    }
    if (n.text) n.text = rewriteVars(n.text, nodeMap);
    if (n.svg) n.svg = rewriteVars(n.svg, nodeMap);
    if (n.defs) n.defs = rewriteVars(n.defs, nodeMap);
    if (n.shape && JSON.stringify(n.shape).includes("var(")) n.shape = mapStrings(n.shape, (s) => rewriteVars(s, nodeMap));
    if (n.shader?.params && JSON.stringify(n.shader.params).includes("var(")) {
      n.shader = { ...n.shader, params: mapStrings(n.shader.params, (s) => rewriteVars(s, nodeMap)) };
    }
    if (n.effects && JSON.stringify(n.effects).includes("var(")) {
      n.effects = n.effects.map((ef) => mapStrings(ef, (s) => rewriteVars(s, nodeMap)));
    }
  }
}

/**
 * Prepare token ops when pasting copied layers into `targetBoard` (under `targetParent`):
 * - Missing tokens are added to `targetBoard.tokens` in dependency order.
 * - Existing tokens with the same value are reused with no duplicate ops.
 * - Conflicting tokens (same name, different value) never overwrite the target board; instead they
 *   get a unique name (`--name-2`, reusing an existing matching `--name-2` on repeat pastes) and
 *   references inside the pasted nodes and dependent incoming tokens are rewritten to match.
 * - Ancestor-scoped variables pasted onto the same board outside their original ancestor stay scoped
 *   on the pasted root node(s); pasted onto a different board, they are added as board tokens.
 */
export function preparePasteTokens(
  targetBoard: Board,
  targetParent: string | null,
  incoming: CopiedToken[] | undefined,
  nodes: Record<string, BoardNode>,
  rootIds: string[],
  opts: { sameBoard?: boolean } = {},
): { ops: Op[]; renamed: Record<string, string> } {
  if (!incoming?.length) return { ops: [], renamed: {} };

  // Deduplicate incoming tokens while keeping only valid names + non-empty values.
  const inMap = new Map<string, CopiedToken>();
  for (const raw of incoming) {
    const name = tokenName(raw.name);
    const value = String(raw.value ?? "").trim();
    if (!VALID_TOKEN_NAME.test(name) || !value) continue;
    inMap.set(name, { name, value, ...(raw.scoped ? { scoped: true } : {}) });
  }
  if (!inMap.size) return { ops: [], renamed: {} };

  // Topological sort so dependencies are decided before dependents (cycles break gracefully).
  const ordered: CopiedToken[] = [];
  const visited = new Set<string>();
  const visiting = new Set<string>();
  const visit = (name: string) => {
    if (visited.has(name) || visiting.has(name)) return;
    const t = inMap.get(name);
    if (!t) return;
    visiting.add(name);
    for (const dep of varNamesIn(t.value)) if (dep !== name && inMap.has(dep)) visit(dep);
    visiting.delete(name);
    visited.add(name);
    ordered.push(t);
  };
  for (const name of inMap.keys()) visit(name);

  // Target board tokens + target parent's ancestor-scoped overrides.
  const boardTokenMap = new Map(targetBoard.tokens.map((t) => [t.name, t.value]));
  const effectiveTokens: BoardToken[] = targetBoard.tokens.slice();
  const ancestorScope = new Map<string, string>();
  if (targetParent && targetBoard.nodes[targetParent]) {
    const chain = [...ancestors(targetBoard, targetParent).reverse(), targetParent];
    for (const aid of chain) {
      const an = targetBoard.nodes[aid];
      if (!an) continue;
      for (const [k, v] of Object.entries(an.style)) {
        if (VALID_TOKEN_NAME.test(k) && v !== "") ancestorScope.set(k, String(v));
      }
    }
  }
  const scopeList = (): BoardToken[] => {
    const merged = new Map<string, string>(effectiveTokens.map((t) => [t.name, t.value]));
    for (const [k, v] of ancestorScope) merged.set(k, v);
    return [...merged].map(([name, value]) => ({ name, value }));
  };

  const matches = (inVal: string, exVal: string, inRes: string, exRes: string): boolean => {
    if (normTokenVal(inVal) === normTokenVal(exVal) && normTokenVal(inRes) === normTokenVal(exRes)) return true;
    if (inRes !== "" && exRes !== "" && normTokenVal(inRes) === normTokenVal(exRes)) return true;
    return false;
  };

  const ops: Op[] = [];
  const renamed: Record<string, string> = {};

  for (const t of ordered) {
    const val = rewriteVars(t.value, renamed);
    const curScope = scopeList();
    const inRes = resolveTokens(val, [...curScope, { name: t.name, value: val }]).trim();

    if (t.scoped) {
      // If the target paste scope already defines this variable with the same value, reuse it.
      const exScoped = ancestorScope.get(t.name) ?? boardTokenMap.get(t.name);
      if (exScoped !== undefined) {
        const exRes = resolveTokens(exScoped, curScope).trim();
        if (matches(val, exScoped, inRes, exRes)) continue;
      }
      if (opts.sameBoard) {
        for (const rid of rootIds) {
          const rn = nodes[rid];
          if (rn && rn.style[t.name] === undefined) rn.style[t.name] = val;
        }
        continue;
      }
    }

    // Check if t.name is already in scope (ancestor override or board token).
    const activeVal = ancestorScope.get(t.name) ?? boardTokenMap.get(t.name);
    if (activeVal === undefined) {
      ops.push({ op: "token", name: t.name, value: val });
      boardTokenMap.set(t.name, val);
      effectiveTokens.push({ name: t.name, value: val });
      continue;
    }

    const activeRes = resolveTokens(activeVal, curScope).trim();
    if (matches(val, activeVal, inRes, activeRes)) continue;

    // Conflict: never clobber target board's token. Reuse an existing matching --name-N or mint a new one.
    let chosen: string | null = null;
    for (let k = 2; k < 1000; k++) {
      const cand = `${t.name}-${k}`;
      const candActive = ancestorScope.get(cand) ?? boardTokenMap.get(cand);
      if (candActive === undefined) {
        chosen = cand;
        ops.push({ op: "token", name: cand, value: val });
        boardTokenMap.set(cand, val);
        effectiveTokens.push({ name: cand, value: val });
        break;
      }
      const candRes = resolveTokens(candActive, curScope).trim();
      if (matches(val, candActive, inRes, candRes)) {
        chosen = cand;
        break;
      }
    }
    if (chosen) renamed[t.name] = chosen;
  }

  if (Object.keys(renamed).length) rewriteNodeVars(nodes, renamed);
  return { ops, renamed };
}

// ---------------------------------------------------------------------------------------------
// Scale: a layer made bigger or smaller with everything in it (type, padding, gaps, corners,
// borders, shadows), as Figma's Scale tool does, where resizing only changes the box.

/** Properties that are one length (or a few), where a token can be scaled as calc(var(--x) * k). */
const LENGTH_PROP = /^(width|height|(min|max)(Width|Height)|left|top|right|bottom|inset|padding\w*|margin\w*|gap|rowGap|columnGap|fontSize|letterSpacing|wordSpacing|textIndent|border\w*Radius|border\w*Width|outlineWidth|outlineOffset|flexBasis)$/;
/** Where a layer sits in its parent: the one thing about the layer being scaled that stays (its corner is placed by whoever scales it). */
const PLACE_PROP = new Set(["left", "top", "right", "bottom", "inset"]);
const NUM = (n: number) => String(Math.round(n * 100) / 100);
/** var(--x) or var(--x, fallback), and calc(var(--x) * n) as written by an earlier scale. */
const VAR_RE = /calc\(\s*(var\(\s*(--[\w-]+)(?:\s*,[^()]*(?:\([^()]*\)[^()]*)*)?\))\s*\*\s*(\d*\.?\d+)\s*\)|var\(\s*(--[\w-]+)(?:\s*,[^()]*(?:\([^()]*\)[^()]*)*)?\)/g;

/**
 * Lengths in CSS text multiplied by `k`: numbers in px, pt or rem, not inside url(…), quotes or a
 * name (--gap-8px). Relative ones (em, %, vw) follow by themselves.
 */
export function scaleLengths(css: string, k: number): string {
  return css.replace(/url\([^)]*\)|"[^"]*"|'[^']*'|(?<![\w.-])(-?(?:\d+\.?\d*|\.\d+))(px|pt|rem)\b/gi, (m, n?: string, unit?: string) => (n === undefined ? m : `${NUM(Number(n) * k)}${unit}`));
}

/**
 * One property's value scaled by `k`. A token in a length (padding: var(--space)) becomes
 * calc(var(--space) * k), so it still follows the token; `own` are custom properties set inside
 * what's scaled, which scale where they're set instead.
 */
export function scaleCss(prop: string, value: string, k: number, own: Set<string> = new Set()): string {
  const kept: string[] = [];
  const hold = (s: string) => `\u0000${kept.push(s) - 1}\u0000`;
  const length = LENGTH_PROP.test(prop);
  const marked = value.replace(VAR_RE, (m, inner?: string, name1?: string, times?: string, name2?: string) => {
    const name = name1 ?? name2!;
    if (!length || own.has(name)) return hold(m);
    return hold(inner ? `calc(${inner} * ${NUM(Number(times) * k)})` : `calc(${m} * ${NUM(k)})`);
  });
  return scaleLengths(marked, k).replace(/\u0000(\d+)\u0000/g, (_, i: string) => kept[Number(i)]);
}

/** Inline HTML (a text layer's words) with the lengths in its style attributes scaled. */
function scaleInline(htmlText: string, k: number): string {
  return htmlText.replace(/(\sstyle=")([^"]*)(")/g, (_m, a: string, css: string, c: string) => {
    const plain = css.replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&amp;/g, "&");
    return a + escAttr(scaleLengths(plain, k)) + c;
  });
}

/** What a layer gets from outside it that a scale has to carry: type size, spacing, line height. */
export interface Inherited {
  /** The layer's font size in px, as drawn (the Studio measures it; otherwise worked out from the layers holding it). */
  fontSize?: number;
  /** Its letter spacing in px (inherited as a length, so it doesn't follow the font size). */
  letterSpacing?: number;
}

/** A length in px from CSS written in px or rem (rem as 16px). */
const absPx = (v: string | undefined) => {
  const m = v && /^\s*(-?\d*\.?\d+)(px|rem)?\s*$/i.exec(v);
  return m ? Number(m[1]) * (m[2]?.toLowerCase() === "rem" ? 16 : 1) : undefined;
};

/**
 * Steps that scale a layer and everything in it by `k` (1.5 is half as big again), as Figma's Scale
 * tool does: every length in its CSS, the type in its words, tokens through calc(). Where it sits
 * (left, top) stays: the caller places its anchor. A vector part (in an SVG's own coordinates) and
 * an SVG's insides follow their box, so only the box is scaled.
 */
export function scaleOps(board: Board, id: string, k: number, inherited: Inherited = {}): Op[] {
  const root = board.nodes[id];
  if (!root || !Number.isFinite(k) || k <= 0 || Math.abs(k - 1) < 1e-6) return [];
  const ids: string[] = [];
  const walk = (x: string) => {
    const n = board.nodes[x];
    if (!n) return;
    ids.push(x);
    if (n.type === "svg" || n.type === "vector") return;
    for (const c of n.children ?? []) walk(c);
  };
  walk(id);
  const own = new Set<string>();
  for (const x of ids) for (const p of Object.keys(board.nodes[x].style)) if (p.startsWith("--")) own.add(p);
  const ops: Array<Extract<Op, { op: "set" }>> = [];
  let words = false;
  let relative = false;
  for (const x of ids) {
    const n = board.nodes[x];
    if (n.type === "text") words = true;
    const style: Record<string, string> = {};
    for (const [p, v] of Object.entries(n.style)) {
      if (x === id && PLACE_PROP.has(p)) continue;
      if (typeof v !== "string") continue;
      if (/\d(em|ex|ch)\b/.test(v)) relative = true;
      const out = scaleCss(p, v, k, own);
      if (out !== v) style[p] = out;
    }
    const op: Extract<Op, { op: "set" }> = { op: "set", id: x, ...(Object.keys(style).length ? { style } : {}) };
    if (n.type === "text" && n.text) {
      const t = scaleInline(n.text, k);
      if (t !== n.text) op.text = t;
    }
    // A shader's lengths (a halftone's spacing, a dither's pixel) scale with it.
    if (n.shader) {
      const sh = scaledShader(n.shader, shaderCode(n.shader, board.shaders), k);
      if (sh) op.shader = sh;
    }
    if (n.effects) {
      const fx = scaledEffects(n.effects, k);
      if (fx) op.effects = fx;
    }
    if (op.style || op.text !== undefined || op.shader || op.effects) ops.push(op);
  }
  // Type and spacing the layer only inherits don't change with it: it gets them, scaled, of its own.
  if (words || relative) {
    const up = ancestors(board, id).map((a) => board.nodes[a]?.style ?? {});
    const first = (p: string) => up.find((s) => s[p] !== undefined)?.[p];
    if (ops[0]?.id !== id) ops.unshift({ op: "set", id });
    const set = ops[0];
    const mine = root.style;
    // No size of its own, or one relative to what it inherits (1.2em, 120%): written in px, scaled.
    if (absPx(mine.fontSize) === undefined && !/var\(/.test(mine.fontSize ?? "")) {
      const rel = /^\s*(\d*\.?\d+)(em|%)\s*$/.exec(mine.fontSize ?? "");
      const parent = absPx(first("fontSize")) ?? 16;
      const drawn = inherited.fontSize ?? (rel ? (parent * Number(rel[1])) / (rel[2] === "%" ? 100 : 1) : parent);
      (set.style ??= {}).fontSize = `${NUM(drawn * k)}px`;
    }
    if (mine.lineHeight === undefined) {
      const lh = absPx(first("lineHeight"));
      if (lh !== undefined) (set.style ??= {}).lineHeight = `${NUM(lh * k)}px`;
    }
    if (mine.letterSpacing === undefined) {
      const ls = inherited.letterSpacing ?? absPx(first("letterSpacing"));
      if (ls) (set.style ??= {}).letterSpacing = `${NUM(ls * k)}px`;
    }
    if (!set.style && set.text === undefined && !set.shader && !set.effects) ops.shift();
  }
  return ops;
}

export function tokenCss(board: Board): string {
  return board.tokens.map((t) => `${t.name}:${t.value}`).join(";");
}

const fontKey = (f: BoardFont) => [f.family.toLowerCase(), f.weight ?? "", f.style ?? "", f.stretch ?? "", f.unicodeRange ?? ""].join("|");
const FONT_FORMAT: Record<string, string> = { woff2: "woff2", woff: "woff", ttf: "truetype", otf: "opentype" };

/** The board's own typefaces as @font-face rules, their files from `src` (a URL the page can load). */
export function fontFaceCss(board: Board, src: (file: string) => string): string {
  const q = (v: string) => `"${v.replace(/["\\\n]/g, "")}"`;
  return (board.fonts ?? [])
    .map((f) => {
      const ext = /\.(\w+)(?:[?#]|$)/.exec(f.src)?.[1]?.toLowerCase() ?? "";
      const format = FONT_FORMAT[ext] ? ` format("${FONT_FORMAT[ext]}")` : "";
      const parts = [`font-family:${q(f.family)}`, `src:url(${q(src(f.src))})${format}`, `font-display:block`];
      if (f.weight && /^[\d\s]+$|^(normal|bold)$/.test(f.weight)) parts.push(`font-weight:${f.weight}`);
      if (f.style && /^(normal|italic|oblique)/.test(f.style)) parts.push(`font-style:${f.style}`);
      if (f.stretch && /^(ultra|extra|semi)?-?(condensed|expanded)|normal|\d+%$/.test(f.stretch)) parts.push(`font-stretch:${f.stretch}`);
      if (f.unicodeRange && /^[U+0-9A-Fa-f?,\s-]+$/.test(f.unicodeRange)) parts.push(`unicode-range:${f.unicodeRange}`);
      return `@font-face{${parts.join(";")}}`;
    })
    .join("");
}

/** The fonts and weights set on parts of a text's words: its spans' own, and bold for <b> and <strong>. */
function wordFonts(text: string | undefined): { family?: string; weight?: string }[] {
  if (!text || !text.includes("<")) return [];
  const out: { family?: string; weight?: string }[] = [];
  for (const m of text.matchAll(/\sstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) {
    // Names with quotes are written as &quot; inside the attribute.
    const s = parseStyle(decodeEntities(m[1] ?? m[2]));
    const family = familyOf(s);
    if (family || weightOf(s)) out.push({ family, weight: weightOf(s) });
  }
  if (/<(b|strong)\b/i.test(text)) for (const family of new Set([undefined, ...out.map((x) => x.family)])) out.push({ family, weight: "700" });
  return out;
}

const EMPTY_TOKENS: BoardToken[] = [];
const fontRootCache = new WeakMap<Record<string, BoardNode>, WeakMap<BoardToken[], Map<string, Map<string, Set<string>>>>>();

/** The font families a set of layers uses (the first name of each font-family list; Inter for words that name none, see BOARD_TEXT). */
export function fontFamilies(board: Board, ids: string[]): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  if (!ids.length) return out;
  const tokens = board.tokens ?? EMPTY_TOKENS;
  let byTokens = fontRootCache.get(board.nodes);
  if (!byTokens) {
    byTokens = new WeakMap();
    fontRootCache.set(board.nodes, byTokens);
  }
  let perRoot = byTokens.get(tokens);
  if (!perRoot) {
    perRoot = new Map();
    byTokens.set(tokens, perRoot);
  }
  const resolve = (v: string | undefined) => (v && v.includes("var(") ? resolveTokens(v, tokens).trim() || v : v);
  const computeOne = (rootId: string): Map<string, Set<string>> => {
    const res = new Map<string, Set<string>>();
    const note = (family: string | undefined, weight: string | undefined) => {
      if (!family) return;
      const first = family.split(",")[0].trim().replace(/^["']|["']$/g, "");
      if (!first || GENERIC_FONTS.has(first.toLowerCase())) return;
      let set = res.get(first);
      if (!set) {
        set = new Set<string>();
        res.set(first, set);
      }
      if (weight && /^\d{3}$/.test(weight) && weight !== "400") set.add(weight);
    };
    const walk = (id: string, family?: string, around?: string) => {
      const n = board.nodes[id];
      if (!n) return;
      const f = resolve(familyOf(n.style)) ?? family;
      const weight = resolve(weightOf(n.style)) ?? around;
      if (n.type === "text") {
        note(f, weight);
        for (const w of wordFonts(n.text)) note(resolve(w.family) ?? f, resolve(w.weight) ?? weight);
      }
      // A shape that writes its own words (a sticky note's handwriting) needs its font too.
      if (n.type === "svg" && n.shape && n.svg) for (const m of n.svg.matchAll(/font-family="([^"]+)"/g)) note(m[1], undefined);
      const kids = n.children;
      if (kids) for (let i = 0; i < kids.length; i++) walk(kids[i], f, weight);
    };
    walk(rootId, "Inter");
    return res;
  };
  for (let i = 0; i < ids.length; i++) {
    const id = ids[i];
    let sub = perRoot.get(id);
    if (!sub) {
      sub = computeOne(id);
      perRoot.set(id, sub);
    }
    for (const [fam, weights] of sub) {
      let dest = out.get(fam);
      if (!dest) {
        dest = new Set<string>();
        out.set(fam, dest);
      }
      for (const w of weights) dest.add(w);
    }
  }
  return out;
}

export const GENERIC_FONTS = new Set([
  "serif", "sans-serif", "monospace", "cursive", "fantasy", "system-ui", "ui-sans-serif", "ui-serif", "ui-monospace", "ui-rounded", "-apple-system",
  "blinkmacsystemfont", "sf pro", "sf pro display", "sf pro text", "sf pro rounded", "sf mono", "new york", "helvetica", "helvetica neue", "arial",
  "menlo", "monaco", "courier", "courier new", "georgia", "times", "times new roman", "avenir", "avenir next", "futura", "gill sans", "optima",
  "palatino", "baskerville", "didot", "american typewriter", "inherit", "initial",
]);

/**
 * Google Fonts stylesheets for families the Mac may not have. A family Google doesn't know just doesn't
 * load. Families the board carries itself (`own`, from board.fonts) aren't asked for.
 */
export function fontLinks(families: Map<string, Set<string>>, own: BoardFont[] = []): string[] {
  const links: string[] = [];
  const carried = new Set(own.map((f) => f.family.toLowerCase()));
  for (const [family, weights] of families) {
    if (carried.has(family.toLowerCase())) continue;
    const name = encodeURIComponent(family).replace(/%20/g, "+");
    links.push(`https://fonts.googleapis.com/css2?family=${name}&display=block`);
    for (const w of weights) links.push(`https://fonts.googleapis.com/css2?family=${name}:wght@${w}&display=block`);
  }
  return links;
}

// ---------------------------------------------------------------------------------------------
// Looking around a board

export function pageOf(board: Board, id: string): BoardPage | undefined {
  const root = rootOf(board, id);
  return board.pages.find((p) => p.children.includes(root));
}

export function rootOf(board: Board, id: string): string {
  let n = board.nodes[id];
  let guard = 0;
  while (n?.parent && guard++ < 1000) n = board.nodes[n.parent];
  return n?.id ?? id;
}

export function ancestors(board: Board, id: string): string[] {
  const out: string[] = [];
  let n = board.nodes[id];
  let guard = 0;
  while (n?.parent && guard++ < 1000) {
    out.push(n.parent);
    n = board.nodes[n.parent];
  }
  return out;
}

/** A layer and everything inside it, depth first. */
export function subtree(board: Board, id: string): string[] {
  const out: string[] = [];
  const walk = (x: string) => {
    if (!board.nodes[x]) return;
    out.push(x);
    for (const c of board.nodes[x].children ?? []) walk(c);
  };
  walk(id);
  return out;
}

export function siblingsOf(board: Board, id: string): string[] {
  const n = board.nodes[id];
  if (!n) return [];
  return n.parent ? board.nodes[n.parent]?.children ?? [] : pageOf(board, id)?.children ?? [];
}

export const isFlex = (n: BoardNode | undefined) => Boolean(n && n.type === "frame" && (n.style.display === "flex" || n.style.display === "inline-flex"));
export const isGrid = (n: BoardNode | undefined) => Boolean(n && n.type === "frame" && (n.style.display === "grid" || n.style.display === "inline-grid"));

/** Whether a layer is placed by its parent's layout (flex or grid) rather than by its own left/top. */
export function inFlow(board: Board, id: string): boolean {
  const n = board.nodes[id];
  if (!n?.parent) return false;
  const p = board.nodes[n.parent];
  return (isFlex(p) || isGrid(p)) && n.style.position !== "absolute" && n.style.position !== "fixed";
}

/** A copy of a layer and everything in it, with new ids. */
export function cloneTree(board: Board, id: string, parent: string | null = null): { id: string; nodes: Record<string, BoardNode>; map: Record<string, string> } {
  const nodes: Record<string, BoardNode> = {};
  const map: Record<string, string> = {};
  const copy = (x: string, p: string | null): string => {
    const n = board.nodes[x];
    const nid = newId();
    map[x] = nid;
    nodes[nid] = { ...n, id: nid, parent: p, style: { ...n.style }, ...(n.children ? { children: [] } : {}), ...(n.attrs ? { attrs: { ...n.attrs } } : {}) };
    if (n.children) nodes[nid].children = n.children.filter((c) => board.nodes[c]).map((c) => copy(c, nid));
    return nid;
  };
  const root = copy(id, parent);
  for (const nd of Object.values(nodes)) {
    if (nd.interactions?.length) nd.interactions = remapInteractions(nd.interactions, map);
  }
  return { id: root, nodes, map };
}

/** Where a new artboard of this size can go on a page without covering another: to the right of the rest. */
export function freeSpot(board: Board, pageId: string, width: number, gap = 120): { left: number; top: number } {
  const page = board.pages.find((p) => p.id === pageId);
  let right = -Infinity;
  let top = Infinity;
  for (const id of page?.children ?? []) {
    const s = board.nodes[id]?.style;
    if (!s) continue;
    const l = pxValue(s.left) ?? 0;
    const w = pxValue(s.width) ?? 400;
    right = Math.max(right, l + w);
    top = Math.min(top, pxValue(s.top) ?? 0);
  }
  void width;
  return Number.isFinite(right) ? { left: Math.round(right + gap), top: Math.round(top) } : { left: 0, top: 0 };
}

// ---------------------------------------------------------------------------------------------
// Changing a board: every change is a list of steps, and each step knows how to undo itself.

export type Op =
  /** Put new layers (`nodes` holds them and everything inside them) into a frame, or on a page. */
  /**
   * `place`: new artboards (on the page) go to the free space beside the others, found when the
   * change is applied (under the board's lock, against the board as it is then), so two agents
   * adding artboards at once don't put them on top of each other. Their places relative to each
   * other are kept.
   */
  | { op: "add"; nodes: Record<string, BoardNode>; ids: string[]; parent: string | null; page?: string; index?: number; afterId?: string | null; sync?: boolean; place?: boolean }
  /** Change a layer: style properties (null removes one), its name, words, picture, vector, visibility or lock. */
  | {
      op: "set";
      id: string;
      style?: Record<string, string | null>;
      replaceStyle?: Style;
      name?: string;
      text?: string | null;
      src?: string | null;
      poster?: string | null;
      video?: VideoSettings | null;
      svg?: string | null;
      /** A vector part's SVG attributes (null removes one). */
      attrs?: Record<string, string | null>;
      defs?: string | null;
      tag?: string | null;
      shape?: Record<string, unknown> | null;
      hidden?: boolean | null;
      locked?: boolean | null;
      isComponent?: boolean | null;
      isComponentSet?: boolean | null;
      variantProps?: Record<string, string> | null;
      variantOrder?: string[] | null;
      instanceOf?: string | null;
      master?: string | null;
      overrides?: string[] | null;
      /** Use the layer as a mask of this kind (null: an ordinary layer again). */
      mask?: MaskType | null;
      /** A frame's shader fill, whole (see shaders.ts); null takes it away. */
      shader?: ShaderSpec | null;
      /** Optical & layer effects (see effects.ts); null or empty removes them. */
      effects?: LayerEffect[] | null;
      /** Structured prototype interactions (see interactions.ts); null or empty removes them. */
      interactions?: Interaction[] | null;
      /** Made by a component for its copies (so it doesn't count as a change made in a copy). */
      sync?: boolean;
    }
  | { op: "delete"; ids: string[]; sync?: boolean }
  /** Move a layer into another frame (or onto a page), at an index among its new siblings. */
  | { op: "move"; id: string; parent: string | null; page?: string; index?: number; afterId?: string | null; sync?: boolean }
  | { op: "addPage"; page: BoardPage; index?: number }
  | { op: "setPage"; id: string; name: string }
  | { op: "deletePage"; id: string }
  | { op: "movePage"; id: string; index: number }
  /** Set a design token (null removes it). */
  | { op: "token"; name: string; value: string | null; index?: number; libraryId?: string | null }
  /** Add a typeface to the board, or (remove) take it off. One per family, weight, style and range. */
  | { op: "font"; font: BoardFont; remove?: boolean }
  /** Save a shader as one of the board's own presets, or change one (null code removes it). */
  | { op: "shaderPreset"; name: string; code: string | null; index?: number; libraryId?: string | null }
  /** Publish, update, or unpublish THIS board as a Design System (library). */
  | { op: "libraryMeta"; meta: BoardLibraryMeta | null }
  /** Enable, update, or disable an external Design System link on this board. */
  | { op: "libraryLink"; id: string; link: BoardLibraryLink | null }
  /** Upsert or delete cached external Design System component definitions (`lib:<libId>:<origId>`). */
  | { op: "libraryNodes"; nodes: Record<string, BoardNode | null> }
  | { op: "rename"; name: string }
  /** Mark artboards as being worked on by an agent (null clears them; no ids clears all). */
  | { op: "working"; ids?: string[]; at: string | null }
  /** Remember an agent that worked on the board (and on which artboards). */
  | { op: "agent"; agent: Omit<BoardAgent, "firstAt" | "lastAt" | "artboards" | "last">; artboards?: string[]; at: string; touch?: Omit<AgentTouch, "at"> }
  /** The whole design at once (how the Studio undoes a change an agent made). */
  | { op: "replace"; pages: BoardPage[]; nodes: Record<string, BoardNode>; tokens: BoardToken[]; name?: string; shaders?: BoardShader[]; fonts?: BoardFont[]; library?: BoardLibraryMeta | null; libraries?: BoardLibraryLink[]; libraryNodes?: Record<string, BoardNode> };

export class OpError extends Error {}

const misplaced = (n: BoardNode) =>
  n.type === "vector" ? `${n.name} is part of a vector: it can only go inside a vector layer (or a group in one).` : `Only a vector's parts (shapes, paths, groups) go inside a vector layer; ${n.name} can go in a frame.`;

export function applyOps(input: Board, ops: Op[]): { board: Board; inverse: Op[] } {
  const board: Board = {
    ...input,
    nodes: { ...input.nodes },
  };
  return applyOpsOnBoard(board, ops, true);
}

/**
 * Internal core of `applyOps`: mutates `board.nodes` directly (always copy-on-write per touched
 * `BoardNode`, never mutating `input`'s node objects). When `copyAncestors` is true (normal
 * `applyOps`), every ancestor of a touched node is replaced with a fresh shallow clone so UI
 * `shouldComponentUpdate` checks can skip untouched branches in O(1). Inside `expandOps`'s scratch
 * board, `copyAncestors` is false and a single cloned `nodes` map is reused across all steps.
 */
function applyOpsOnBoard(board: Board, ops: Op[], copyAncestors: boolean): { board: Board; inverse: Op[] } {
  let pagesCloned = false;
  let tokensCloned = false;
  let fontsCloned = false;
  let shadersCloned = false;
  const ensurePages = () => {
    if (!pagesCloned) {
      board.pages = board.pages.slice();
      pagesCloned = true;
    }
    return board.pages;
  };
  const ensureTokens = () => {
    if (!tokensCloned) {
      board.tokens = board.tokens.slice();
      tokensCloned = true;
    }
    return board.tokens;
  };
  const ensureFonts = () => {
    if (!fontsCloned) {
      board.fonts = (board.fonts ?? []).slice();
      fontsCloned = true;
    }
    return board.fonts!;
  };
  const ensureShaders = () => {
    if (!shadersCloned && board.shaders) {
      board.shaders = board.shaders.slice();
      shadersCloned = true;
    }
  };
  const copied = new Set<string>();
  const mut = (id: string): BoardNode => {
    const n = board.nodes[id];
    if (!n) throw new OpError(`There's no layer ${id}.`);
    if (!copied.has(id)) {
      board.nodes[id] = { ...n, style: { ...n.style }, ...(n.children ? { children: n.children.slice() } : {}), ...(n.attrs ? { attrs: { ...n.attrs } } : {}) };
      copied.add(id);
    }
    return board.nodes[id];
  };
  const pageCopied = new Set<string>();
  const mutPage = (id: string): BoardPage => {
    const pages = ensurePages();
    const i = pages.findIndex((p) => p.id === id);
    if (i < 0) throw new OpError(`There's no page ${id}.`);
    if (!pageCopied.has(id)) {
      pages[i] = { ...pages[i], children: pages[i].children.slice() };
      pageCopied.add(id);
    }
    return pages[i];
  };
  const pageFor = (id: string): BoardPage => {
    const root = rootOf(board, id);
    const p = board.pages.find((x) => x.children.includes(root));
    if (!p) throw new OpError(`Layer ${id} isn't on a page.`);
    return p;
  };
  /** The list a layer sits in, ready to change. */
  const listOf = (parent: string | null, page: string | undefined): string[] => {
    if (parent) {
      const p = mut(parent);
      const holds = p.type === "frame" || (p.type === "svg" && !p.svg) || (p.type === "vector" && p.tag === "g");
      if (!holds) throw new OpError(`Only frames hold layers; ${p.name} is ${p.type === "text" ? "text" : p.type === "image" ? "an image" : p.type === "svg" ? "a vector drawn as one piece (split it into its parts first)" : "a part of a vector"}.`);
      p.children ??= [];
      return p.children;
    }
    const pid = page ?? board.pages[0]?.id;
    if (!pid) throw new OpError("The board has no page.");
    return mutPage(pid).children;
  };
  const where = (id: string): { parent: string | null; page?: string; index: number } => {
    const n = board.nodes[id];
    if (n.parent) return { parent: n.parent, index: (board.nodes[n.parent].children ?? []).indexOf(id) };
    const p = pageFor(id);
    return { parent: null, page: p.id, index: p.children.indexOf(id) };
  };
  const inverse: Op[][] = [];

  for (const op of ops) {
    const undo: Op[] = [];
    switch (op.op) {
      case "add": {
        const list = listOf(op.parent, op.page);
        let at = op.index === undefined || op.index < 0 || op.index > list.length ? list.length : op.index;
        const placed = new Map<string, BoardNode>();
        if (op.place && !op.parent) {
          const pid = op.page ?? board.pages[0]?.id;
          const roots = op.ids.map((id) => op.nodes[id]).filter(Boolean);
          const left0 = Math.min(...roots.map((n) => pxValue(n.style.left) ?? 0)), top0 = Math.min(...roots.map((n) => pxValue(n.style.top) ?? 0));
          const spot = pid ? freeSpot(board, pid, 0) : { left: left0, top: top0 };
          for (const n of roots) {
            placed.set(n.id, {
              ...n,
              style: { ...n.style, left: `${Math.round(spot.left + (pxValue(n.style.left) ?? 0) - left0)}px`, top: `${Math.round(spot.top + (pxValue(n.style.top) ?? 0) - top0)}px` },
            });
          }
        }
        for (const [id, n] of Object.entries(op.nodes)) {
          const now = placed.get(id) ?? n;
          const style = settleStyle(now.style ?? {});
          if (style !== now.style) placed.set(id, { ...now, style });
        }
        for (const [id, n] of Object.entries(op.nodes)) {
          if (board.nodes[id]) throw new OpError(`A layer ${id} is already on the board.`);
          board.nodes[id] = placed.get(id) ?? n;
        }
        const holder = op.parent ? board.nodes[op.parent] : null;
        for (const id of op.ids) {
          const n = board.nodes[id];
          if (!n) throw new OpError(`The layers to add don't include ${id}.`);
          if (board.nodes[id] !== (placed.get(id) ?? op.nodes[id])) throw new OpError(`Layer ${id} isn't one of the new layers.`);
          if (!canHold(holder, n)) throw new OpError(misplaced(n));
          board.nodes[id] = { ...n, parent: op.parent };
          list.splice(at++, 0, id);
        }
        undo.push({ op: "delete", ids: op.ids.slice(), ...(op.sync ? { sync: true } : {}) });
        break;
      }
      case "set": {
        const n = mut(op.id);
        const back: Extract<Op, { op: "set" }> = { op: "set", id: op.id };
        if (op.replaceStyle) {
          back.replaceStyle = { ...n.style };
          n.style = settleStyle({ ...op.replaceStyle });
        }
        if (op.style) {
          const shorthands = Object.keys(op.style).some((k) => SHORTHANDS[k] || SHORTHAND_OF[k]);
          // What counted before: a property a shorthand had already reset comes back as nothing.
          const before = shorthands ? settleStyle({ ...n.style }) : n.style;
          const undone: Record<string, string | null> = {};
          for (const k of Object.keys(op.style)) undone[k] = before[k] ?? null;
          for (const [k, v] of Object.entries(op.style)) {
            if (v === null || v === undefined || v === "") delete n.style[k];
            else setProperty(n.style, k, String(v));
          }
          if (shorthands) {
            n.style = settleStyle(n.style);
            for (const k of new Set([...Object.keys(before), ...Object.keys(n.style)])) if (!(k in undone) && before[k] !== n.style[k]) undone[k] = before[k] ?? null;
          }
          // With the whole style replaced, putting that back is the undo. A shorthand goes back before its parts, which would be reset by it.
          const parts = (k: string) => SHORTHANDS[k]?.length ?? 0;
          if (!op.replaceStyle) back.style = shorthands ? Object.fromEntries(Object.entries(undone).sort(([a], [b]) => parts(b) - parts(a))) : undone;
        }
        if (op.attrs) {
          back.attrs = {};
          const a = { ...(n.attrs ?? {}) };
          for (const [k, v] of Object.entries(op.attrs)) {
            back.attrs[k] = a[k] ?? null;
            if (v === null || v === undefined) delete a[k];
            else a[k] = String(v);
          }
          n.attrs = a;
        }
        if (op.name !== undefined) {
          back.name = n.name;
          n.name = op.name.slice(0, 120) || n.name;
        }
        if (op.tag !== undefined && op.tag !== null && n.type === "vector") {
          back.tag = n.tag ?? null;
          n.tag = vectorTag(op.tag);
        }
        if (op.shader && n.type !== "frame") throw new OpError(`Only frames take a shader fill; ${n.name} is ${n.type === "text" ? "text" : n.type === "image" ? "a picture" : n.type === "video" ? "a video" : "a vector"} (put it in a frame with the shader).`);
        for (const k of ["text", "src", "poster", "video", "svg", "defs", "shape", "hidden", "locked", "isComponent", "isComponentSet", "variantProps", "variantOrder", "instanceOf", "master", "overrides", "mask", "shader", "effects", "interactions"] as const) {
          if (op[k] === undefined) continue;
          const prevVal = n[k];
          (back as Record<string, unknown>)[k] =
            prevVal === undefined ? null : k === "interactions" ? (cloneInteractions(prevVal as Interaction[]) ?? null) : Array.isArray(prevVal) ? prevVal.slice() : k === "variantProps" ? { ...(prevVal as Record<string, string>) } : prevVal;
          if (k === "effects") {
            const cleaned = op.effects ? cleanEffects(op.effects, n.type) : undefined;
            if (!cleaned) delete n.effects;
            else n.effects = cleaned;
          } else if (k === "interactions") {
            const cleaned = op.interactions ? cleanInteractions(op.interactions) : undefined;
            if (!cleaned) delete n.interactions;
            else n.interactions = cleaned;
          } else if (k === "variantProps") {
            const cleaned = cleanVariantProps(op.variantProps);
            if (!cleaned) delete n.variantProps;
            else n.variantProps = cleaned;
          } else if (op[k] === null || op[k] === false || (Array.isArray(op[k]) && !(op[k] as string[]).length)) delete n[k];
          else (n as unknown as Record<string, unknown>)[k] = Array.isArray(op[k]) ? (op[k] as string[]).slice() : op[k];
        }
        if (op.sync) back.sync = true;
        undo.push(back);
        break;
      }
      case "delete": {
        // Only the outermost of the layers named: the rest go with them.
        const named = new Set(op.ids.filter((id) => board.nodes[id]));
        const tops = [...named].filter((id) => !ancestors(board, id).some((a) => named.has(a)));
        for (const id of tops) {
          const w = where(id);
          const ids = subtree(board, id);
          const nodes: Record<string, BoardNode> = {};
          for (const x of ids) nodes[x] = board.nodes[x];
          listOf(w.parent, w.page).splice(w.index, 1);
          for (const x of ids) {
            delete board.nodes[x];
            copied.delete(x);
          }
          undo.unshift({ op: "add", nodes, ids: [id], parent: w.parent, page: w.page, index: w.index, ...(op.sync ? { sync: true } : {}) });
        }
        break;
      }
      case "move": {
        const n = board.nodes[op.id];
        if (!n) throw new OpError(`There's no layer ${op.id}.`);
        if (op.parent && (op.parent === op.id || ancestors(board, op.parent).includes(op.id))) throw new OpError("A layer can't go inside itself.");
        if (!canHold(op.parent ? board.nodes[op.parent] : null, n)) throw new OpError(misplaced(n));
        const w = where(op.id);
        listOf(w.parent, w.page).splice(w.index, 1);
        const list = listOf(op.parent, op.parent ? undefined : op.page ?? w.page);
        const at = op.index === undefined || op.index < 0 || op.index > list.length ? list.length : op.index;
        list.splice(at, 0, op.id);
        mut(op.id).parent = op.parent;
        undo.push({ op: "move", id: op.id, parent: w.parent, page: w.page, index: w.index, ...(op.sync ? { sync: true } : {}) });
        break;
      }
      case "addPage": {
        const pages = ensurePages();
        if (pages.some((p) => p.id === op.page.id)) throw new OpError("That page is already there.");
        const at = op.index === undefined ? pages.length : Math.max(0, Math.min(pages.length, op.index));
        pages.splice(at, 0, { ...op.page, children: [] });
        pageCopied.add(op.page.id);
        // Its layers, if it came with some, are put on it by add steps.
        undo.push({ op: "deletePage", id: op.page.id });
        break;
      }
      case "setPage": {
        const p = mutPage(op.id);
        undo.push({ op: "setPage", id: op.id, name: p.name });
        p.name = op.name.slice(0, 80) || p.name;
        break;
      }
      case "deletePage": {
        const pages = ensurePages();
        if (pages.length <= 1) throw new OpError("A board keeps at least one page.");
        const i = pages.findIndex((p) => p.id === op.id);
        if (i < 0) throw new OpError(`There's no page ${op.id}.`);
        const page = pages[i];
        const nodes: Record<string, BoardNode> = {};
        for (const r of page.children) for (const x of subtree(board, r)) nodes[x] = board.nodes[x];
        for (const x of Object.keys(nodes)) delete board.nodes[x];
        pages.splice(i, 1);
        undo.push({ op: "addPage", page: { id: page.id, name: page.name, children: [] }, index: i });
        if (page.children.length) undo.push({ op: "add", nodes, ids: page.children.slice(), parent: null, page: page.id, index: 0 });
        break;
      }
      case "movePage": {
        const pages = ensurePages();
        const i = pages.findIndex((p) => p.id === op.id);
        if (i < 0) throw new OpError(`There's no page ${op.id}.`);
        const [p] = pages.splice(i, 1);
        pages.splice(Math.max(0, Math.min(pages.length, op.index)), 0, p);
        undo.push({ op: "movePage", id: op.id, index: i });
        break;
      }
      case "token": {
        const name = op.name.startsWith("--") ? op.name : `--${op.name}`;
        if (!/^--[A-Za-z0-9_-]+$/.test(name)) throw new OpError(`"${op.name}" can't be a token name: use letters, digits, - and _.`);
        const tokens = ensureTokens();
        const i = tokens.findIndex((t) => t.name === name);
        if (i >= 0) {
          const prev = tokens[i];
          undo.push({ op: "token", name, value: prev.value, index: i, libraryId: prev.libraryId ?? null });
        } else {
          undo.push({ op: "token", name, value: null });
        }
        if (op.value === null) {
          if (i >= 0) tokens.splice(i, 1);
        } else {
          const nextLib = op.libraryId === undefined ? undefined : op.libraryId || undefined;
          const nextTok: BoardToken = nextLib ? { name, value: op.value, libraryId: nextLib } : { name, value: op.value };
          if (i >= 0) tokens[i] = nextTok;
          else tokens.splice(op.index ?? tokens.length, 0, nextTok);
        }
        break;
      }
      case "font": {
        const f = op.font;
        if (!f?.family || !f.src) throw new OpError("A font needs a family and a file (src).");
        const fonts = ensureFonts();
        const same = (x: BoardFont) => fontKey(x) === fontKey(f);
        const i = fonts.findIndex(same);
        if (op.remove) {
          if (i >= 0) {
            undo.push({ op: "font", font: fonts[i] });
            fonts.splice(i, 1);
          }
        } else if (i < 0) {
          fonts.push({ ...f });
          undo.push({ op: "font", font: f, remove: true });
        }
        if (!fonts.length) delete board.fonts;
        break;
      }
      case "shaderPreset":
        ensureShaders();
        undo.push(...shaderPresetStep(board, op));
        break;
      case "libraryMeta": {
        undo.push({ op: "libraryMeta", meta: board.library ? { ...board.library } : null });
        if (op.meta) board.library = { ...op.meta };
        else delete board.library;
        break;
      }
      case "libraryLink": {
        const list = (board.libraries ?? []).slice();
        const i = list.findIndex((l) => l.id === op.id);
        undo.push({ op: "libraryLink", id: op.id, link: i >= 0 ? { ...list[i] } : null });
        if (!op.link) {
          if (i >= 0) list.splice(i, 1);
        } else if (i >= 0) {
          list[i] = { ...op.link, id: op.id };
        } else {
          list.push({ ...op.link, id: op.id });
        }
        if (list.length) board.libraries = list;
        else delete board.libraries;
        break;
      }
      case "libraryNodes": {
        const cur = { ...(board.libraryNodes ?? {}) };
        const revNodes: Record<string, BoardNode | null> = {};
        for (const [nid, val] of Object.entries(op.nodes ?? {})) {
          revNodes[nid] = cur[nid] ? structuredClone(cur[nid]) : null;
          if (val === null) delete cur[nid];
          else cur[nid] = { ...val, style: settleStyle(val.style ?? {}) };
        }
        undo.push({ op: "libraryNodes", nodes: revNodes });
        if (Object.keys(cur).length) board.libraryNodes = cur;
        else delete board.libraryNodes;
        break;
      }
      case "rename":
        undo.push({ op: "rename", name: board.name });
        board.name = op.name.slice(0, 120) || board.name;
        break;
      case "working": {
        // Not part of the design: nothing to undo.
        const w = { ...(board.working ?? {}) };
        if (op.at === null) {
          if (op.ids) for (const id of op.ids) delete w[id];
          else for (const k of Object.keys(w)) delete w[k];
        } else for (const id of op.ids ?? []) w[id] = op.at;
        board.working = w;
        break;
      }
      case "agent": {
        // Who worked here isn't part of the design either: undo leaves it alone.
        const all = { ...(board.agents ?? {}) };
        const was = all[op.agent.key];
        const artboards = [...new Set([...(was?.artboards ?? []), ...(op.artboards ?? [])])];
        all[op.agent.key] = { ...was, ...op.agent, firstAt: was?.firstAt ?? op.at, lastAt: op.at, artboards };
        if (op.touch) all[op.agent.key].last = { at: op.at, ids: op.touch.ids.filter((id) => board.nodes[id]).slice(0, 40), doing: op.touch.doing };
        board.agents = all;
        break;
      }
      case "replace":
        undo.push({
          op: "replace",
          pages: board.pages.map((p) => ({ ...p, children: p.children.slice() })),
          nodes: { ...board.nodes },
          tokens: board.tokens.slice(),
          name: board.name,
          ...(op.shaders ? { shaders: board.shaders?.slice() ?? [] } : {}),
          ...(op.fonts ? { fonts: board.fonts?.slice() ?? [] } : {}),
          ...(op.library !== undefined ? { library: board.library ? { ...board.library } : null } : {}),
          ...(op.libraries !== undefined ? { libraries: board.libraries?.map((l) => ({ ...l })) ?? [] } : {}),
          ...(op.libraryNodes !== undefined ? { libraryNodes: { ...(board.libraryNodes ?? {}) } } : {}),
        });
        if (!op.pages?.length) throw new OpError("A board keeps at least one page.");
        board.pages = op.pages.map((p) => ({ ...p, children: p.children.slice() }));
        board.nodes = { ...op.nodes };
        board.tokens = (op.tokens ?? []).slice();
        if (op.name) board.name = op.name;
        if (op.shaders) {
          if (op.shaders.length) board.shaders = op.shaders.slice();
          else delete board.shaders;
        }
        if (op.fonts) {
          if (op.fonts.length) board.fonts = op.fonts.slice();
          else delete board.fonts;
        }
        if (op.library !== undefined) {
          if (op.library) board.library = { ...op.library };
          else delete board.library;
        }
        if (op.libraries !== undefined) {
          if (op.libraries.length) board.libraries = op.libraries.map((l) => ({ ...l }));
          else delete board.libraries;
        }
        if (op.libraryNodes !== undefined) {
          if (Object.keys(op.libraryNodes).length) board.libraryNodes = { ...op.libraryNodes };
          else delete board.libraryNodes;
        }
        copied.clear();
        pageCopied.clear();
        pagesCloned = true;
        tokensCloned = true;
        fontsCloned = true;
        shadersCloned = true;
        for (const p of board.pages) pageCopied.add(p.id);
        break;
      default:
        throw new OpError(`Unknown step ${(op as { op: string }).op}.`);
    }
    inverse.push(undo);
  }
  // Every layer around a changed one is a new object too, so a view can skip a layer (and all
  // inside it) whenever the object is the one it drew last time.
  if (copyAncestors) {
    for (const id of [...copied]) {
      let p = board.nodes[id]?.parent;
      let guard = 0;
      while (p && board.nodes[p] && !copied.has(p) && guard++ < 1000) {
        board.nodes[p] = { ...board.nodes[p] };
        copied.add(p);
        p = board.nodes[p].parent;
      }
    }
  }
  return { board, inverse: inverse.reverse().flat() };
}

// ---------------------------------------------------------------------------------------------
// Components: a main layer and its copies. A copy is real layers (so it draws, exports and reads
// like any other), each linked to the component's layer it follows. A change to the component is
// made in every copy too, except where the copy was changed itself.

/** Prefix for shadow component definitions imported from an external Design System (`lib:<libraryId>:<nodeId>`). */
export const LIBRARY_NODE_PREFIX = "lib:";

/** Build the board-local shadow ID for a node inside a published Design System. */
export const libraryNodeId = (libraryId: string, nodeId: string) => `${LIBRARY_NODE_PREFIX}${libraryId}:${nodeId}`;

/** Parse a shadow library node ID (`lib:<libraryId>:<nodeId>`), or null for ordinary local nodes. */
export function parseLibraryNodeId(id: string | undefined | null): { libraryId: string; nodeId: string } | null {
  if (!id || !id.startsWith(LIBRARY_NODE_PREFIX)) return null;
  const rest = id.slice(LIBRARY_NODE_PREFIX.length);
  const sep = rest.indexOf(":");
  if (sep <= 0 || sep >= rest.length - 1) return null;
  return { libraryId: rest.slice(0, sep), nodeId: rest.slice(sep + 1) };
}

export const isLibraryNodeId = (id: string | undefined | null): boolean => Boolean(parseLibraryNodeId(id));

/** Look up a component/variant definition node in either the board's own layers or its cached Design System definitions. */
export function defNode(board: Board, id: string | undefined | null): BoardNode | undefined {
  if (!id) return undefined;
  return board.nodes[id] ?? board.libraryNodes?.[id];
}

/** The component a layer is part of (itself or the nearest one around it). */
export function mainOf(board: Board, id: string): string | undefined {
  let n: BoardNode | undefined = board.nodes[id];
  let guard = 0;
  while (n && guard++ < 1000) {
    if (n.isComponent) return n.id;
    n = n.parent ? board.nodes[n.parent] : undefined;
  }
  return undefined;
}

/** The copy of a component a layer is part of (its top layer). */
export function instanceRootOf(board: Board, id: string): string | undefined {
  let n: BoardNode | undefined = board.nodes[id];
  let guard = 0;
  while (n && guard++ < 1000) {
    if (n.instanceOf) return n.id;
    n = n.parent ? board.nodes[n.parent] : undefined;
  }
  return undefined;
}

/** Lazy WeakMap index: board.nodes -> (masterId -> instanceId[]), keeping instance lookups O(1). */
const instanceIdxCache = new WeakMap<Record<string, BoardNode>, Map<string, string[]>>();
function instanceIndexOf(nodes: Record<string, BoardNode>): Map<string, string[]> {
  let map = instanceIdxCache.get(nodes);
  if (map) return map;
  map = new Map();
  for (const id in nodes) {
    const n = nodes[id];
    const m = n?.instanceOf;
    if (!m) continue;
    let list = map.get(m);
    if (!list) {
      list = [];
      map.set(m, list);
    }
    list.push(id);
  }
  instanceIdxCache.set(nodes, map);
  return map;
}

export const instancesOf = (board: Board, main: string) => {
  const list = instanceIndexOf(board.nodes).get(main);
  return list ? list.slice() : [];
};

/** Lazy WeakMap index: board.nodes -> (masterId -> followerId[]), O(N) once instead of O(M^2) per op. */
const followerIdxCache = new WeakMap<Record<string, BoardNode>, Map<string, string[]>>();
export function followersIndexOf(nodes: Record<string, BoardNode>): Map<string, string[]> {
  let map = followerIdxCache.get(nodes);
  if (map) return map;
  map = new Map();
  for (const id in nodes) {
    const m = nodes[id]?.master;
    if (!m) continue;
    let list = map.get(m);
    if (!list) {
      list = [];
      map.set(m, list);
    }
    list.push(id);
  }
  followerIdxCache.set(nodes, map);
  return map;
}

function followersMap(board: Board): Map<string, string[]> {
  return followersIndexOf(board.nodes);
}

/** Layers following `id` in copies: in a copy's tree, its layer for `id`. */
function followerIn(board: Board, root: string, master: string): string | undefined {
  if (board.nodes[root]?.master === master) return root;
  for (const x of subtree(board, root)) if (board.nodes[x].master === master) return x;
  return undefined;
}

/** A copy of a layer and what's inside it, each copy following the layer it was made from. */
function followingCopy(board: Board, id: string, parent: string | null, rootAsInstance?: string): { id: string; nodes: Record<string, BoardNode>; map: Record<string, string> } {
  const nodes: Record<string, BoardNode> = {};
  const map: Record<string, string> = {};
  const copy = (x: string, p: string | null, top: boolean): string => {
    const n = defNode(board, x)!;
    const nid = newId();
    map[x] = nid;
    const { isComponent: _c, isComponentSet: _cs, variantProps: _vp, variantOrder: _vo, instanceOf: _i, overrides: _o, ...rest } = n;
    nodes[nid] = { ...rest, id: nid, parent: p, style: { ...n.style }, master: x, ...(top && rootAsInstance ? { instanceOf: rootAsInstance } : {}), ...(n.children ? { children: [] } : {}), ...(n.attrs ? { attrs: { ...n.attrs } } : {}) };
    if (n.children) nodes[nid].children = n.children.filter((c) => defNode(board, c)).map((c) => copy(c, nid, false));
    return nid;
  };
  const root = copy(id, parent, true);
  for (const nd of Object.values(nodes)) {
    if (nd.interactions?.length) nd.interactions = remapInteractions(nd.interactions, map);
  }
  return { id: root, nodes, map };
}

/** A new copy of a component (or of a component set's default variant). */
export function instanceTree(board: Board, main: string, parent: string | null): { id: string; nodes: Record<string, BoardNode>; map: Record<string, string> } {
  let targetId = main;
  if (defNode(board, main)?.isComponentSet) {
    const def = defaultVariantOf(board, main);
    if (!def) throw new OpError(`${defNode(board, main)?.name ?? main} has no variants yet.`);
    targetId = def.id;
  }
  if (!defNode(board, targetId)?.isComponent) throw new OpError(`${defNode(board, targetId)?.name ?? targetId} isn't a component.`);
  const t = followingCopy(board, targetId, parent, targetId);
  const root = t.nodes[t.id];
  const setId = componentSetOf(board, targetId);
  if (setId && setId !== targetId && defNode(board, setId)) root.name = defNode(board, setId)!.name;
  // Where the component sits isn't part of it.
  for (const k of PLACEMENT) delete root.style[k];
  return t;
}

/**
 * A copy for duplicating or pasting: a component's (or component set's) copy is a copy of it (so
 * it follows it); anything else is copied as it is (copies of components inside it stay copies).
 */
export function copyTree(board: Board, id: string, parent: string | null): { id: string; nodes: Record<string, BoardNode>; map: Record<string, string> } {
  const n = board.nodes[id];
  if (n?.isComponent || n?.isComponentSet) {
    const t = instanceTree(board, id, parent);
    for (const k of PLACEMENT) if (n.style[k] !== undefined) t.nodes[t.id].style[k] = n.style[k];
    return t;
  }
  const t = cloneTree(board, id, parent);
  // A component inside what's copied comes out as a copy of it rather than a second component.
  for (const [orig, nid] of Object.entries(t.map)) {
    if (orig === id) continue;
    const origNode = board.nodes[orig];
    if (origNode?.isComponentSet) {
      delete t.nodes[nid].isComponentSet;
      delete t.nodes[nid].variantOrder;
    }
    if (!origNode?.isComponent) continue;
    const c = t.nodes[nid];
    delete c.isComponent;
    delete c.isComponentSet;
    delete c.variantProps;
    delete c.variantOrder;
    delete c.overrides;
    c.instanceOf = orig;
    const under = subtree(board, orig);
    for (const o of under) {
      const tn = t.map[o] ? t.nodes[t.map[o]] : undefined;
      if (!tn) continue;
      tn.master = o;
      delete tn.overrides;
      if (o !== orig) {
        delete tn.isComponent;
        delete tn.isComponentSet;
        delete tn.variantProps;
        delete tn.variantOrder;
        delete tn.instanceOf;
      }
    }
  }
  return { id: t.id, nodes: t.nodes, map: t.map };
}

/** How a layer sits in its frame or on the page: never taken from a component by its copies. */
export const PLACEMENT = ["left", "top", "right", "bottom", "position", "inset", "margin", "marginTop", "marginRight", "marginBottom", "marginLeft", "alignSelf", "flexGrow", "flexShrink", "flexBasis", "flex", "order", "zIndex", "transform", "rotate", "translate", "gridColumn", "gridRow", "gridArea", "justifySelf"];

const FIELDS = ["text", "src", "poster", "video", "svg", "defs", "tag", "shape", "hidden", "name", "mask", "shader", "effects", "interactions"] as const;

/** The keys a set step changes, as overrides name them ("style.color", "text"). */
function changedKeys(before: BoardNode, op: Extract<Op, { op: "set" }>): string[] {
  const keys: string[] = [];
  if (op.replaceStyle) {
    for (const k of new Set([...Object.keys(before.style), ...Object.keys(op.replaceStyle)])) if (before.style[k] !== op.replaceStyle[k]) keys.push(`style.${k}`);
  }
  for (const k of Object.keys(op.style ?? {})) keys.push(`style.${k}`);
  for (const k of Object.keys(op.attrs ?? {})) keys.push(`attrs.${k}`);
  for (const f of FIELDS) if (op[f] !== undefined) keys.push(f);
  return keys;
}

const inCopyMessage = (board: Board, root: string) =>
  `This is a copy of the component “${defNode(board, board.nodes[root].instanceOf ?? "")?.name ?? "?"}”: layers inside it can be changed or hidden, not added, moved or deleted. Change the component to change every copy, or detach this one.`;

/** True if component `compId` transitively contains an instance of `targetCompId` (prevents mutual cycles A → B → A). */
function componentDependsOn(board: Board, compId: string, targetCompId: string): boolean {
  if (compId === targetCompId) return true;
  const seen = new Set<string>([compId]);
  const stack = [compId];
  while (stack.length) {
    const cur = stack.pop()!;
    for (const x of subtree(board, cur)) {
      const inst = board.nodes[x]?.instanceOf;
      if (!inst) continue;
      if (inst === targetCompId) return true;
      if (!seen.has(inst)) {
        seen.add(inst);
        stack.push(inst);
      }
    }
  }
  return false;
}

/**
 * Steps as they are to be applied, components included: a change to a component is made in its
 * copies too (as steps of their own, so undo takes them back with it), a change made in a copy is
 * remembered as an override, and what can't be done in a copy (adding, moving or deleting what's
 * inside it) is refused.
 */
export function expandOps(input: Board, ops: Op[]): Op[] {
  if (!ops.length) return [];
  // Zero-clone fast path: plain `set` ops on ordinary layers (not components, not component copies)
  // cannot add overrides or propagate anywhere, so skip cloning all board nodes entirely.
  let fast = true;
  for (let i = 0; i < ops.length; i++) {
    const op = ops[i];
    if (
      op.op !== "set" ||
      op.sync ||
      op.variantProps !== undefined ||
      op.isComponent !== undefined ||
      op.isComponentSet !== undefined ||
      op.master !== undefined ||
      op.instanceOf !== undefined
    ) {
      fast = false;
      break;
    }
    const target = input.nodes[op.id];
    if (!target || target.master || mainOf(input, op.id)) {
      fast = false;
      break;
    }
    if (op.name !== undefined && target.isComponent && target.parent && input.nodes[target.parent]?.isComponentSet) {
      fast = false;
      break;
    }
  }
  if (fast) return ops.slice();

  const out: Op[] = [];
  // One mutable scratch copy of `nodes` reused across all steps in this batch (never mutates `input`).
  const work: Board = { ...input, nodes: { ...input.nodes } };
  let workFollowers: Map<string, string[]> | null = null;
  const getFollowers = () => {
    if (!workFollowers) {
      workFollowers = new Map();
      for (const id in work.nodes) {
        const m = work.nodes[id]?.master;
        if (!m) continue;
        let list = workFollowers.get(m);
        if (!list) {
          list = [];
          workFollowers.set(m, list);
        }
        list.push(id);
      }
    }
    return workFollowers;
  };
  const run = (op: Op, depth: number) => {
    if (!op || depth > 8) return;
    const sync = "sync" in op && op.sync;
    // Fast path for `set` ops (handles both user edits and all propagated copy ops without cloning `work.nodes`).
    if (op.op === "set") {
      const preNode = work.nodes[op.id];
      if (!sync && preNode) {
        // Renaming a variant in "Prop=Val, ..." format keeps its variantProps in sync.
        if (op.name !== undefined && op.variantProps === undefined && preNode.isComponent && preNode.parent && work.nodes[preNode.parent]?.isComponentSet) {
          const parsed = cleanVariantProps(parseVariantName(op.name));
          if (parsed) op = { ...op, variantProps: parsed };
        }
        // A change made in a copy is remembered, so the component leaves it alone from now on.
        if (preNode.master) {
          const isRoot = Boolean(preNode.instanceOf);
          const keys = changedKeys(preNode, op).filter((k) => !(isRoot && k.startsWith("style.") && PLACEMENT.includes(k.slice(6))));
          if (keys.length) op = { ...op, overrides: [...new Set([...(preNode.overrides ?? []), ...keys])] };
        }
      }
      const preMain = preNode ? mainOf(work, op.id) : undefined;
      applyOpsOnBoard(work, [op], false);
      if (op.master !== undefined) workFollowers = null;
      out.push(op);
      const next = propagateSet(work, preNode, preMain, op, getFollowers);
      for (let i = 0; i < next.length; i++) run(next[i], depth + 1);
      return;
    }

    // Structural / non-`set` ops: snapshot `pre` before applying.
    const pre: Board = { ...work, nodes: { ...work.nodes }, pages: work.pages.slice() };
    // What can't be done inside a copy or a component set.
    if (!sync) {
      if (op.op === "add" && op.parent) {
        const r = instanceRootOf(pre, op.parent);
        // The Studio duplicates a layer inside a copy as more of that copy (every new layer follows
        // one); a copy of another component can't go in, as the copy's next repair would drop it.
        const nodes = Object.values(op.nodes);
        if (r && (!nodes.every((n) => n.master) || nodes.some((n) => n.instanceOf))) throw new OpError(inCopyMessage(pre, r));
        if (pre.nodes[op.parent]?.isComponentSet) {
          for (const id of op.ids) {
            const added = op.nodes[id];
            if (!added || added.type !== "frame" || added.isComponentSet || added.instanceOf) {
              throw new OpError("Only frames or components can go inside a component set.");
            }
          }
        }
      }
      // A copy of a component inside that component (directly or transitively) would hold a copy of itself, without end.
      if (op.op === "add") {
        // Up from each new copy: through the new layers holding it, then from where they land.
        const a = op;
        const holder = (x: string): string | null => {
          const p = a.nodes[x] ? a.nodes[x].parent : pre.nodes[x]?.parent;
          return a.nodes[x] && !(p && a.nodes[p]) ? a.parent : (p ?? null);
        };
        for (const n of Object.values(a.nodes)) {
          if (!n.instanceOf) continue;
          for (let x = holder(n.id), i = 0; x && i < 1000; x = holder(x), i++) {
            const hx = a.nodes[x] ?? pre.nodes[x];
            if (x === n.instanceOf || (hx?.isComponent && componentDependsOn(pre, n.instanceOf, x))) {
              throw new OpError(selfCopyMessage(pre, n.instanceOf));
            }
          }
        }
      }
      if (op.op === "move" && op.parent && pre.nodes[op.id]) {
        const moved = pre.nodes[op.id];
        if (pre.nodes[op.parent]?.isComponentSet) {
          if (moved.type !== "frame") throw new OpError("Only frames or components can go inside a component set.");
          if (moved.isComponentSet) throw new OpError("A component set can't go inside another component set.");
          if (instanceRootOf(pre, moved.id)) throw new OpError("Detach the copy before adding it as a variant.");
        }
        const holders = [op.parent, ...ancestors(pre, op.parent)];
        const holderSet = new Set(holders);
        const holderComps = holders.filter((h) => pre.nodes[h]?.isComponent);
        for (const x of subtree(pre, op.id)) {
          const m = pre.nodes[x].instanceOf;
          if (!m) continue;
          if (holderSet.has(m) || holderComps.some((hc) => componentDependsOn(pre, m, hc))) {
            throw new OpError(selfCopyMessage(pre, m));
          }
        }
      }
      if (op.op === "delete")
        for (const id of op.ids) {
          const r = pre.nodes[id] && instanceRootOf(pre, id);
          if (r && r !== id) throw new OpError(inCopyMessage(pre, r));
        }
      if (op.op === "move" && pre.nodes[op.id]) {
        const r = instanceRootOf(pre, op.id);
        if (r && r !== op.id) throw new OpError(inCopyMessage(pre, r));
        const into = op.parent ? instanceRootOf(pre, op.parent) : undefined;
        if (into) throw new OpError(inCopyMessage(pre, into));
      }
    }
    applyOpsOnBoard(work, [op], false);
    workFollowers = null;
    out.push(op);
    for (const p of propagate(pre, work, op, getFollowers)) run(p, depth + 1);
  };
  for (const op of ops) run(op, 0);
  return out;
}

/** Fast propagation for `set` ops without cloning `pre.nodes` or building followers when `!preMain`. */
function propagateSet(
  post: Board,
  before: BoardNode | undefined,
  main: string | undefined,
  op: Extract<Op, { op: "set" }>,
  getFollowers: () => Map<string, string[]>,
): Op[] {
  const out: Op[] = [];
  const after = post.nodes[op.id];
  if (op.variantProps && after?.isComponent && after.parent && post.nodes[after.parent]?.isComponentSet) {
    const setNode = post.nodes[after.parent];
    const curOrder = setNode.variantOrder ?? [];
    const extra = Object.keys(after.variantProps ?? {}).filter((k) => !curOrder.includes(k));
    if (extra.length) out.push({ op: "set", id: setNode.id, variantOrder: [...curOrder, ...extra], sync: true });
  }
  if (!main || !before || !after) return out;
  const isRoot = op.id === main;
  const isVariantRoot = isRoot && Boolean(componentSetOf(post, main));
  const keys = changedKeys(before, op).filter((k) => !(isRoot && k.startsWith("style.") && PLACEMENT.includes(k.slice(6))) && !(isVariantRoot && k === "name"));
  if (!keys.length) return out;
  const followers = getFollowers().get(op.id);
  if (!followers?.length) return out;
  for (const y of followers) {
    const yn = post.nodes[y];
    if (!yn) continue;
    const skip = yn.overrides?.length ? new Set(yn.overrides) : null;
    const p: Extract<Op, { op: "set" }> = { op: "set", id: y, sync: true };
    for (const k of keys) {
      if (skip?.has(k)) continue;
      if (k.startsWith("style.")) {
        p.style ??= {};
        p.style[k.slice(6)] = after.style[k.slice(6)] ?? null;
      } else if (k.startsWith("attrs.")) {
        p.attrs ??= {};
        p.attrs[k.slice(6)] = after.attrs?.[k.slice(6)] ?? null;
      } else if (k === "name") p.name = after.name;
      else if (k === "interactions") {
        const instRoot = instanceRootOf(post, y);
        if (instRoot && after.interactions?.length) {
          const subMap: Record<string, string> = {};
          for (const sid of subtree(post, instRoot)) {
            const sm = post.nodes[sid]?.master;
            if (sm) subMap[sm] = sid;
          }
          p.interactions = remapInteractions(after.interactions, subMap) ?? null;
        } else {
          p.interactions = cloneInteractions(after.interactions) ?? null;
        }
      } else (p as Record<string, unknown>)[k] = (after as unknown as Record<string, unknown>)[k] ?? null;
    }
    if (Object.keys(p).length > 3) out.push(p);
  }
  return out;
}

const selfCopyMessage = (board: Board, main: string) => `A copy of the component “${board.nodes[main]?.name ?? "?"}” can't go inside that component: it would hold a copy of itself.`;

/** Steps that make the copies of components going with `ids` (themselves, or inside them) ordinary layers. */
function detachGone(pre: Board, post: Board, ids: string[]): Op[] {
  const out: Op[] = [];
  for (const id of ids) {
    if (!pre.nodes[id]) continue;
    for (const c of subtree(pre, id)) {
      if (!pre.nodes[c].isComponent) continue;
      for (const r of instancesOf(post, c)) for (const x of subtree(post, r)) out.push({ op: "set", id: x, instanceOf: null, master: null, overrides: null, sync: true });
    }
  }
  return out;
}

/** The steps that bring a component's copies in line with a structural change to the component. */
function propagate(pre: Board, post: Board, op: Op, getFollowers: () => Map<string, string[]> = () => followersMap(post)): Op[] {
  const out: Op[] = [];
  if (op.op === "set") {
    return propagateSet(post, pre.nodes[op.id], mainOf(pre, op.id), op, getFollowers);
  }
  if (op.op === "add") {
    if (op.parent && post.nodes[op.parent]?.isComponentSet && !op.sync) {
      const setId = op.parent;
      const setNode = post.nodes[setId];
      const order = variantOrderOf(post, setId);
      for (const id of op.ids) {
        const added = post.nodes[id];
        if (!added || added.type !== "frame") continue;
        if (!added.isComponent || !added.variantProps) {
          const nextProps = nextUniqueVariantProps(post, setId, added.variantProps ?? cleanVariantProps(parseVariantName(added.name)), id);
          const nextOrder = [...new Set([...order, ...Object.keys(nextProps)])];
          out.push({ op: "set", id, isComponent: true, variantProps: nextProps, name: formatVariantName(nextProps, nextOrder), sync: true });
          if (nextOrder.join("\0") !== (setNode.variantOrder ?? []).join("\0")) out.push({ op: "set", id: setId, variantOrder: nextOrder, sync: true });
        }
      }
    }
    if (!op.parent || !mainOf(pre, op.parent)) return out;
    for (const q of getFollowers().get(op.parent) ?? []) out.push(...copiesInto(post, op.ids, op.parent, q));
    return out;
  }
  if (op.op === "delete") {
    // A component deleted, or the artboard or frame holding one: its copies stay, as ordinary layers.
    out.push(...detachGone(pre, post, op.ids));
    let preFol: Map<string, string[]> | null = null;
    for (const id of op.ids) {
      if (!pre.nodes[id]) continue;
      const main = mainOf(pre, id);
      if (!main || main === id) continue;
      preFol ??= followersMap(pre);
      const gone = (preFol.get(id) ?? []).filter((y) => post.nodes[y]);
      if (gone.length) out.push({ op: "delete", ids: gone, sync: true });
    }
    return out;
  }
  if (op.op === "deletePage") {
    // The same for a page that goes with components on it.
    const page = pre.pages.find((p) => p.id === op.id);
    return page ? detachGone(pre, post, page.children) : out;
  }
  if (op.op === "move") {
    const was = pre.nodes[op.id];
    if (!was) return out;
    // Moving a frame/component into or out of a Component Set updates its variant status automatically.
    const wasInSet = Boolean(was.parent && pre.nodes[was.parent]?.isComponentSet);
    const nowInSet = Boolean(op.parent && post.nodes[op.parent]?.isComponentSet);
    if (nowInSet && was.parent !== op.parent && op.parent) {
      const setId = op.parent;
      const nextProps = nextUniqueVariantProps(post, setId, was.variantProps ?? cleanVariantProps(parseVariantName(was.name)), op.id);
      const nextOrder = [...new Set([...variantOrderOf(post, setId), ...Object.keys(nextProps)])];
      const clearPlace: Record<string, null> = {};
      for (const k of PLACEMENT) if (was.style[k] !== undefined) clearPlace[k] = null;
      out.push({
        op: "set",
        id: op.id,
        isComponent: true,
        variantProps: nextProps,
        name: formatVariantName(nextProps, nextOrder),
        ...(Object.keys(clearPlace).length ? { style: clearPlace } : {}),
        sync: true,
      });
      if (nextOrder.join("\0") !== (post.nodes[setId].variantOrder ?? []).join("\0")) {
        out.push({ op: "set", id: setId, variantOrder: nextOrder, sync: true });
      }
    } else if (wasInSet && !nowInSet && was.variantProps) {
      out.push({ op: "set", id: op.id, variantProps: null, sync: true });
    }
    const m0 = mainOf(pre, op.id);
    const m1 = mainOf(post, op.id);
    if (m0 && m0 === m1 && op.id !== m0) {
      // Within the component: the same move in every copy.
      for (const r of instancesOf(post, m0)) {
        const y = followerIn(post, r, op.id);
        const q = op.parent === m0 ? r : op.parent ? followerIn(post, r, op.parent) : undefined;
        if (!y || !q) continue;
        out.push({ op: "move", id: y, parent: q, index: mappedIndex(post, op.id, q, y), sync: true });
      }
      return out;
    }
    if (m0 && op.id !== m0) {
      const gone = (followersMap(pre).get(op.id) ?? []).filter((y) => post.nodes[y]);
      if (gone.length) out.push({ op: "delete", ids: gone, sync: true });
    }
    if (m1 && op.id !== m1 && op.parent) for (const q of getFollowers().get(op.parent) ?? []) out.push(...copiesInto(post, [op.id], op.parent, q));
  }
  return out;
}

/** Where, among a copy's layers, the copy of a component's layer goes: after the copy of the one before it. */
function mappedIndex(board: Board, id: string, into: string, except?: string, shadowMasters?: (string | undefined)[]): number {
  const p = board.nodes[board.nodes[id].parent!];
  const at = (p.children ?? []).indexOf(id);
  const masters = shadowMasters ?? (board.nodes[into].children ?? []).filter((c) => c !== except).map((c) => board.nodes[c]?.master);
  for (let i = at - 1; i >= 0; i--) {
    const k = masters.indexOf(p.children![i]);
    if (k >= 0) return k + 1;
  }
  return 0;
}

function copiesInto(board: Board, ids: string[], parent: string, into: string): Op[] {
  const ops: Op[] = [];
  // Track shadow masters across multi-child inserts so [A, B] inserted at index 0 preserve [A, B] order instead of reversing to [B, A].
  const shadowMasters = (board.nodes[into]?.children ?? []).map((c) => board.nodes[c]?.master);
  for (const id of ids) {
    const t = followingCopy(board, id, into);
    const index = mappedIndex(board, id, into, undefined, shadowMasters);
    shadowMasters.splice(index, 0, id);
    ops.push({ op: "add", nodes: t.nodes, ids: [t.id], parent: into, index, sync: true });
  }
  void parent;
  return ops;
}

/** Steps that make a copy's layer (and what's inside it) match the component again. */
export function resetOps(board: Board, id: string): Op[] {
  const ops: Op[] = [];
  for (const x of subtree(board, id)) {
    const n = board.nodes[x];
    if (!n.master || !n.overrides?.length) continue;
    const m = defNode(board, n.master);
    if (!m) continue;
    const p: Extract<Op, { op: "set" }> = { op: "set", id: x, overrides: null, sync: true };
    for (const k of n.overrides) {
      if (k.startsWith("style.")) {
        p.style ??= {};
        p.style[k.slice(6)] = m.style[k.slice(6)] ?? null;
      } else if (k.startsWith("attrs.")) {
        p.attrs ??= {};
        p.attrs[k.slice(6)] = m.attrs?.[k.slice(6)] ?? null;
      } else if (k === "name") p.name = m.name;
      else (p as Record<string, unknown>)[k] = (m as unknown as Record<string, unknown>)[k] ?? null;
    }
    ops.push(p);
  }
  return ops;
}

/**
 * Steps that bring every copy back in line with its component wherever it isn't its own: what a
 * change worked out from an older state of the board left behind (the Studio's, say, while an agent
 * placed another copy). A copy's own changes (its overrides) and where it sits are kept.
 */
function sameField(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  const an = a ?? null;
  const bn = b ?? null;
  if (an === bn) return true;
  if (typeof an !== "object" || typeof bn !== "object" || an === null || bn === null) return false;
  if (Array.isArray(an)) {
    if (!Array.isArray(bn) || an.length !== bn.length) return false;
    for (let i = 0; i < an.length; i++) if (!sameField(an[i], bn[i])) return false;
    return true;
  }
  if (Array.isArray(bn)) return false;
  const ao = an as Record<string, unknown>;
  const bo = bn as Record<string, unknown>;
  const ak = Object.keys(ao);
  const bk = Object.keys(bo);
  if (ak.length !== bk.length) return false;
  for (let i = 0; i < ak.length; i++) {
    const k = ak[i];
    if (!Object.prototype.hasOwnProperty.call(bo, k) || !sameField(ao[k], bo[k])) return false;
  }
  return true;
}

const PLACEMENT_SET = new Set(PLACEMENT);

export function reconcileOps(board: Board): Op[] {
  const fol = followersIndexOf(board.nodes);
  if (!fol.size) return [];
  const ops: Op[] = [];
  for (const [masterId, followerIds] of fol) {
    const m = board.nodes[masterId];
    if (!m) continue;
    for (const fid of followerIds) {
      const n = board.nodes[fid];
      if (!n) continue;
      const skip = n.overrides?.length ? new Set(n.overrides) : null;
      const root = Boolean(n.instanceOf);
      const p: Extract<Op, { op: "set" }> = { op: "set", id: n.id, sync: true };
      for (const k in m.style) {
        if ((skip && skip.has(`style.${k}`)) || (root && PLACEMENT_SET.has(k))) continue;
        if (m.style[k] !== n.style[k]) (p.style ??= {})[k] = m.style[k] ?? null;
      }
      for (const k in n.style) {
        if (k in m.style || (skip && skip.has(`style.${k}`)) || (root && PLACEMENT_SET.has(k))) continue;
        (p.style ??= {})[k] = null;
      }
      if (m.attrs || n.attrs) {
        const ma = m.attrs ?? {};
        const na = n.attrs ?? {};
        for (const k in ma) {
          if (skip && skip.has(`attrs.${k}`)) continue;
          if (ma[k] !== na[k]) (p.attrs ??= {})[k] = ma[k] ?? null;
        }
        for (const k in na) {
          if (k in ma || (skip && skip.has(`attrs.${k}`))) continue;
          (p.attrs ??= {})[k] = null;
        }
      }
      for (const f of FIELDS) {
        if ((skip && skip.has(f)) || (f === "name" && root)) continue;
        if (!sameField(m[f], n[f])) (p as Record<string, unknown>)[f] = m[f] ?? null;
      }
      if (Object.keys(p).length > 3) ops.push(p);
      if (m.children && n.children) {
        const have = new Set(n.children.map((c) => board.nodes[c]?.master));
        const shadowMasters = n.children.map((c) => board.nodes[c]?.master);
        for (const mc of m.children) {
          if (!board.nodes[mc] || have.has(mc)) continue;
          const t = followingCopy(board, mc, n.id);
          const index = mappedIndex(board, mc, n.id, undefined, shadowMasters);
          shadowMasters.splice(index, 0, mc);
          ops.push({ op: "add", nodes: t.nodes, ids: [t.id], parent: n.id, index, sync: true });
        }
        const mChildSet = new Set(m.children);
        const gone = n.children.filter((c) => {
          const mm = board.nodes[c]?.master;
          return mm !== undefined && !mChildSet.has(mm);
        });
        if (gone.length) ops.push({ op: "delete", ids: gone, sync: true });
      }
    }
  }
  return ops;
}

/** Steps that make a copy ordinary layers, no longer following its component. */
export function detachOps(board: Board, id: string): Op[] {
  return subtree(board, id)
    .filter((x) => board.nodes[x].master || board.nodes[x].instanceOf || board.nodes[x].overrides)
    .map((x) => ({ op: "set" as const, id: x, instanceOf: null, master: null, overrides: null, sync: true }));
}

/** Steps that make a frame a component. */
export function componentOps(board: Board, id: string): Op[] {
  const n = board.nodes[id];
  if (!n) throw new OpError(`There's no layer ${id}.`);
  if (n.type !== "frame") throw new OpError("Only a frame can be a component.");
  if (n.isComponentSet) throw new OpError("This is already a component set.");
  if (n.isComponent) return [];
  const r = instanceRootOf(board, id);
  if (r) throw new OpError("A layer in a copy of a component can't become a component: detach the copy first.");
  return [{ op: "set", id, isComponent: true }];
}

/** Steps that make a frame an ordinary frame again: its copies stay, as ordinary layers. */
export function uncomponentOps(board: Board, id: string): Op[] {
  const n = board.nodes[id];
  if (n?.isComponentSet) return uncomponentSetOps(board, id);
  const ops: Op[] = [{ op: "set", id, isComponent: null, variantProps: null }];
  for (const r of instancesOf(board, id)) ops.push(...detachOps(board, r));
  return ops;
}

// ---------------------------------------------------------------------------------------------
// Component variants: component sets holding variant components, with property matrices &
// override-preserving variant swapping.

export interface VariantProperty {
  name: string;
  values: string[];
  booleanPair: { truthy: string; falsy: string } | null;
}

/** Normalize a variant property map (trim keys/values, drop empty keys). */
export function cleanVariantProps(raw: Record<string, string> | null | undefined): Record<string, string> | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) {
    const key = String(k ?? "").trim().slice(0, 60);
    if (!key) continue;
    const val = String(v ?? "").trim().slice(0, 80);
    if (val) out[key] = val;
  }
  return Object.keys(out).length ? out : undefined;
}

/** Parse a Figma-style variant name ("State=Hover, Size=Large") into key/value pairs. */
export function parseVariantName(name: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of String(name ?? "").split(",")) {
    const eq = part.indexOf("=");
    if (eq <= 0) continue;
    const k = part.slice(0, eq).trim();
    const v = part.slice(eq + 1).trim();
    if (k && v) out[k] = v;
  }
  return out;
}

/** Format variant properties into a clean Figma-style label ("Type=Primary, Size=md"). */
export function formatVariantName(props: Record<string, string>, order?: string[]): string {
  const keys = [...(order ?? []).filter((k) => props[k] !== undefined), ...Object.keys(props).filter((k) => !(order ?? []).includes(k))];
  return keys
    .filter((k) => props[k] !== undefined && props[k] !== "")
    .map((k) => `${k}=${props[k]}`)
    .join(", ");
}

/** The component set a node is (or belongs to as a direct variant). */
export function componentSetOf(board: Board, id: string): string | undefined {
  const n = defNode(board, id);
  if (!n) return undefined;
  if (n.isComponentSet) return n.id;
  if (n.isComponent && n.parent && defNode(board, n.parent)?.isComponentSet) return n.parent;
  return undefined;
}

/** Direct child components (variants) of a component set. */
export function variantsOf(board: Board, setId: string): BoardNode[] {
  const s = defNode(board, setId);
  if (!s?.isComponentSet) return [];
  return (s.children ?? []).map((c) => defNode(board, c)).filter((c): c is BoardNode => Boolean(c?.isComponent));
}

/** The default (first) variant of a component set. */
export function defaultVariantOf(board: Board, setId: string): BoardNode | undefined {
  return variantsOf(board, setId)[0];
}

const componentIndexCache = new WeakMap<Record<string, BoardNode>, { sets: BoardNode[]; mains: BoardNode[] }>();

/** Cached index of swappable component sets (with ≥1 variant) and standalone main components. */
export function componentIndexOf(board: Board): { sets: BoardNode[]; mains: BoardNode[] } {
  const nodes = board.nodes;
  const hit = componentIndexCache.get(nodes);
  if (hit) return hit;
  const sets: BoardNode[] = [];
  const mains: BoardNode[] = [];
  for (const id in nodes) {
    const n = nodes[id];
    if (n.isComponentSet) {
      if (n.children?.some((c) => nodes[c]?.isComponent)) sets.push(n);
    } else if (n.isComponent && !(n.parent && nodes[n.parent]?.isComponentSet)) {
      mains.push(n);
    }
  }
  const entry = { sets, mains };
  componentIndexCache.set(nodes, entry);
  return entry;
}

const interactionsIndexCache = new WeakMap<Record<string, BoardNode>, Map<string, string[]>>();

/** Cached index of node IDs with at least one enabled interaction, grouped by root artboard ID. */
export function interactionsIndexOf(nodes: Record<string, BoardNode>): Map<string, string[]> {
  const hit = interactionsIndexCache.get(nodes);
  if (hit) return hit;
  const byRoot = new Map<string, string[]>();
  for (const id in nodes) {
    const n = nodes[id];
    const list = n.interactions;
    if (!list?.length) continue;
    let active = false;
    for (let i = 0; i < list.length; i++) {
      if (!list[i].disabled) {
        active = true;
        break;
      }
    }
    if (!active) continue;
    let cur = n;
    let guard = 0;
    while (cur.parent && nodes[cur.parent] && guard++ < 1000) cur = nodes[cur.parent];
    const rid = cur.id;
    let arr = byRoot.get(rid);
    if (!arr) {
      arr = [];
      byRoot.set(rid, arr);
    }
    arr.push(id);
  }
  interactionsIndexCache.set(nodes, byRoot);
  return byRoot;
}

/** All instances on the board pointing to any variant in `setId`. */
export function instancesOfSet(board: Board, setId: string): string[] {
  const vars = variantsOf(board, setId);
  if (!vars.length) return [];
  const idx = instanceIndexOf(board.nodes);
  const out: string[] = [];
  for (let i = 0; i < vars.length; i++) {
    const list = idx.get(vars[i].id);
    if (list) for (let j = 0; j < list.length; j++) out.push(list[j]);
  }
  return out;
}

/** A variant's property map, falling back to parsing its name if `variantProps` wasn't set. */
export function variantPropsOf(board: Board, variantId: string): Record<string, string> {
  const n = defNode(board, variantId);
  if (!n) return {};
  if (n.variantProps && Object.keys(n.variantProps).length) return { ...n.variantProps };
  return parseVariantName(n.name);
}

/** Ordered list of property names in a component set. */
export function variantOrderOf(board: Board, setId: string): string[] {
  const s = defNode(board, setId);
  if (!s?.isComponentSet) return [];
  const order: string[] = [...(s.variantOrder ?? [])];
  for (const v of variantsOf(board, setId)) {
    for (const k of Object.keys(variantPropsOf(board, v.id))) if (!order.includes(k)) order.push(k);
  }
  return order.length ? order : ["Property 1"];
}

/** True/False, Yes/No, or On/Off 2-value pair (renders as a Switch toggle in the Inspector). */
export function isBooleanPair(values: string[]): { truthy: string; falsy: string } | null {
  if (values.length !== 2) return null;
  const pairs: Array<[string, string]> = [
    ["true", "false"],
    ["yes", "no"],
    ["on", "off"],
  ];
  const low = values.map((v) => v.trim().toLowerCase());
  for (const [t, f] of pairs) {
    const ti = low.indexOf(t);
    const fi = low.indexOf(f);
    if (ti >= 0 && fi >= 0) return { truthy: values[ti], falsy: values[fi] };
  }
  return null;
}

/** All properties and their distinct values across a component set, in stable order. */
export function variantPropertiesOf(board: Board, setId: string): VariantProperty[] {
  const order = variantOrderOf(board, setId);
  const vars = variantsOf(board, setId);
  const byProp = new Map<string, string[]>();
  for (const k of order) byProp.set(k, []);
  for (const v of vars) {
    const p = variantPropsOf(board, v.id);
    for (const k of order) {
      const val = p[k];
      if (!val) continue;
      const list = byProp.get(k)!;
      if (!list.includes(val)) list.push(val);
    }
  }
  return order.map((name) => {
    const values = byProp.get(name) ?? [];
    return { name, values, booleanPair: isBooleanPair(values) };
  });
}

function variantSignature(props: Record<string, string>, order: string[]): string {
  return order.map((k) => `${k}=${props[k] ?? ""}`).join("\0");
}

/** Variant IDs in `setId` that collide with another variant sharing the exact same property values. */
export function variantDuplicatesOf(board: Board, setId: string): Set<string> {
  const order = variantOrderOf(board, setId);
  const bySig = new Map<string, string[]>();
  for (const v of variantsOf(board, setId)) {
    const sig = variantSignature(variantPropsOf(board, v.id), order);
    const arr = bySig.get(sig) ?? [];
    arr.push(v.id);
    bySig.set(sig, arr);
  }
  const dupes = new Set<string>();
  for (const arr of bySig.values()) if (arr.length > 1) for (const id of arr) dupes.add(id);
  return dupes;
}

/** Find the variant in `setId` matching `desired` properties (or closest match prioritizing `changedProp`). */
export function findVariant(board: Board, setId: string, desired: Record<string, string>, changedProp?: string): BoardNode | undefined {
  const vars = variantsOf(board, setId);
  if (!vars.length) return undefined;
  const order = variantOrderOf(board, setId);
  let best: BoardNode | undefined;
  let bestScore = -1;
  for (const v of vars) {
    const p = variantPropsOf(board, v.id);
    let exact = true;
    let score = 0;
    for (const k of order) {
      if (desired[k] === undefined) continue;
      if (p[k] === desired[k]) score += k === changedProp ? 1000 : 1;
      else exact = false;
    }
    if (exact) return v;
    if (score > bestScore) {
      bestScore = score;
      best = v;
    }
  }
  return best ?? vars[0];
}

function nextUniqueVariantProps(board: Board, setId: string, base?: Record<string, string>, ignoreId?: string): Record<string, string> {
  const order = variantOrderOf(board, setId);
  const existing = variantsOf(board, setId).filter((v) => v.id !== ignoreId);
  const takenSigs = new Set(existing.map((v) => variantSignature(variantPropsOf(board, v.id), order)));
  const firstProp = order[0] ?? "Property 1";
  const candidate: Record<string, string> = {};
  for (const k of order) {
    const fallback = existing.length ? (variantPropsOf(board, existing[existing.length - 1].id)[k] ?? "Default") : "Default";
    candidate[k] = base?.[k] ?? fallback;
  }
  if (base) for (const [k, v] of Object.entries(base)) if (v && candidate[k] === undefined) candidate[k] = v;
  const checkOrder = [...new Set([...order, ...Object.keys(candidate)])];
  if (!takenSigs.has(variantSignature(candidate, checkOrder))) return candidate;
  // Collides: find next free "Variant N" on the primary property.
  let n = existing.length + 1;
  for (let tries = 0; tries < 500; tries++, n++) {
    const next = { ...candidate, [firstProp]: n === 1 ? "Default" : `Variant ${n}` };
    if (!takenSigs.has(variantSignature(next, checkOrder))) return next;
  }
  return { ...candidate, [firstProp]: `Variant ${Date.now()}` };
}

const SET_BASE_STYLE: Style = {
  display: "flex",
  flexDirection: "row",
  gap: "20px",
  padding: "20px",
  alignItems: "flex-start",
  width: "fit-content",
  height: "fit-content",
};

/** Clone a variant frame as a fresh independent component (strips any inner isComponent/set markers). */
function cloneAsVariant(board: Board, templateId: string, setId: string, props: Record<string, string>, order: string[]): { id: string; nodes: Record<string, BoardNode> } {
  const t = cloneTree(board, templateId, setId);
  const root = t.nodes[t.id];
  for (const k of PLACEMENT) delete root.style[k];
  root.isComponent = true;
  delete root.isComponentSet;
  delete root.variantOrder;
  delete root.instanceOf;
  delete root.master;
  delete root.overrides;
  root.variantProps = { ...props };
  root.name = formatVariantName(props, order);
  for (const [nid, node] of Object.entries(t.nodes)) {
    if (nid === t.id) continue;
    delete node.isComponent;
    delete node.isComponentSet;
    delete node.variantProps;
    delete node.variantOrder;
  }
  return { id: t.id, nodes: t.nodes };
}

/**
 * Add a variant to a component or component set.
 * - On a standalone component: wraps it in a new Component Set (keeping the component's own ID so
 *   all existing copies stay connected!) and adds a cloned second variant beside it.
 * - On a component set or an existing variant: clones a new variant into the set with unique props.
 */
export function addVariantOps(board: Board, id: string, props?: Record<string, string>): { ops: Op[]; setId: string; variantId: string } {
  const n = board.nodes[id];
  if (!n) throw new OpError(`There's no layer ${id}.`);
  if (n.type !== "frame") throw new OpError("Only a component or component set can have variants.");
  if (instanceRootOf(board, id)) throw new OpError("Go to the main component to add a variant (or detach this copy).");
  if (!n.isComponent && !n.isComponentSet) throw new OpError(`${n.name} isn't a component: make it a component first.`);

  const cleaned = cleanVariantProps(props);
  const existingSetId = componentSetOf(board, id);

  // Case 1: Already a component set or a variant inside one.
  if (existingSetId) {
    const setNode = board.nodes[existingSetId];
    const vars = variantsOf(board, existingSetId);
    const tpl = n.isComponent ? n : vars[vars.length - 1];
    const baseOrder = variantOrderOf(board, existingSetId);
    const baseProps = tpl ? variantPropsOf(board, tpl.id) : undefined;
    const mergedBase = cleaned ? { ...(baseProps ?? {}), ...cleaned } : baseProps;
    const nextProps = nextUniqueVariantProps(board, existingSetId, mergedBase);
    const nextOrder = [...new Set([...baseOrder, ...Object.keys(nextProps)])];
    const ops: Op[] = [];

    if (tpl) {
      const t = cloneAsVariant(board, tpl.id, existingSetId, nextProps, nextOrder);
      const afterIdx = (setNode.children ?? []).indexOf(tpl.id);
      ops.push({ op: "add", nodes: t.nodes, ids: [t.id], parent: existingSetId, index: afterIdx >= 0 ? afterIdx + 1 : undefined, sync: true });
      // If `props` introduced a brand-new property key, backfill it onto existing sibling variants.
      const newKeys = nextOrder.filter((k) => !baseOrder.includes(k));
      if (newKeys.length) {
        ops.push({ op: "set", id: existingSetId, variantOrder: nextOrder, sync: true });
        for (const sib of vars) {
          const sp = { ...variantPropsOf(board, sib.id) };
          for (const k of newKeys) if (sp[k] === undefined) sp[k] = "Default";
          ops.push({ op: "set", id: sib.id, variantProps: sp, name: formatVariantName(sp, nextOrder), sync: true });
        }
      }
      return { ops, setId: existingSetId, variantId: t.id };
    }
    // Empty component set: create a starter variant frame.
    const vid = newId();
    const starter: BoardNode = {
      id: vid,
      type: "frame",
      name: formatVariantName(nextProps, nextOrder),
      parent: existingSetId,
      isComponent: true,
      variantProps: nextProps,
      style: { width: "160px", height: "48px", backgroundColor: "#ffffff", borderRadius: "8px" },
      children: [],
    };
    ops.push({ op: "add", nodes: { [vid]: starter }, ids: [vid], parent: existingSetId, sync: true });
    if (nextOrder.join("\0") !== (setNode.variantOrder ?? []).join("\0")) ops.push({ op: "set", id: existingSetId, variantOrder: nextOrder, sync: true });
    return { ops, setId: existingSetId, variantId: vid };
  }

  // Case 2: Standalone component -> wrap into a brand-new Component Set and add a second variant.
  const setId = newId();
  const page = !n.parent ? board.pages.find((p) => p.children.includes(n.id)) : undefined;
  const idx = n.parent ? (board.nodes[n.parent]?.children ?? []).indexOf(n.id) : (page?.children ?? []).indexOf(n.id);
  const setStyle: Style = { ...SET_BASE_STYLE };
  for (const k of PLACEMENT) if (n.style[k] !== undefined) setStyle[k] = n.style[k];
  // Offset set top-left by padding (20px) when placed by left/top so Variant 1 stays in the exact same spot!
  if (setStyle.left !== undefined) {
    const lx = pxValue(setStyle.left);
    if (lx !== undefined) setStyle.left = `${Math.round(lx - 20)}px`;
  }
  if (setStyle.top !== undefined) {
    const ty = pxValue(setStyle.top);
    if (ty !== undefined) setStyle.top = `${Math.round(ty - 20)}px`;
  }

  const order = cleaned ? Object.keys(cleaned) : ["Property 1"];
  const firstProps: Record<string, string> = {};
  for (const k of order) firstProps[k] = "Default";
  const secondProps: Record<string, string> = cleaned ? { ...firstProps, ...cleaned } : { [order[0]]: "Variant 2" };
  if (variantSignature(firstProps, order) === variantSignature(secondProps, order)) {
    secondProps[order[0]] = "Variant 2";
  }

  const setNode: BoardNode = {
    id: setId,
    type: "frame",
    name: n.name,
    parent: n.parent,
    isComponentSet: true,
    variantOrder: order,
    style: setStyle,
    children: [],
  };
  const clearPlace: Record<string, null> = {};
  for (const k of PLACEMENT) if (n.style[k] !== undefined) clearPlace[k] = null;

  const clone2 = cloneAsVariant(board, n.id, setId, secondProps, order);
  const ops: Op[] = [
    { op: "add", nodes: { [setId]: setNode }, ids: [setId], parent: n.parent, page: n.parent ? undefined : page?.id, index: idx >= 0 ? idx : undefined, sync: true },
    { op: "move", id: n.id, parent: setId, index: 0, sync: true },
    {
      op: "set",
      id: n.id,
      variantProps: firstProps,
      name: formatVariantName(firstProps, order),
      ...(Object.keys(clearPlace).length ? { style: clearPlace } : {}),
      sync: true,
    },
    { op: "add", nodes: clone2.nodes, ids: [clone2.id], parent: setId, index: 1, sync: true },
  ];
  return { ops, setId, variantId: clone2.id };
}

/** Combine 2+ selected frames or components into a single Component Set with variants. */
export function combineAsVariantsOps(board: Board, ids: string[], name?: string): { ops: Op[]; setId: string; variantIds: string[] } {
  const unique = [...new Set(ids)].filter((id) => board.nodes[id]);
  const tops = unique.filter((id) => !ancestors(board, id).some((a) => unique.includes(a)));
  if (tops.length < 2) throw new OpError("Pick at least two frames or components to combine as variants.");
  for (const id of tops) {
    const n = board.nodes[id];
    if (n.type !== "frame") throw new OpError(`Only frames or components can be combined as variants (${n.name} isn't a frame).`);
    if (n.isComponentSet) throw new OpError(`${n.name} is already a component set.`);
    if (instanceRootOf(board, id)) throw new OpError(`Detach ${n.name} before combining it as a variant.`);
  }
  const first = board.nodes[tops[0]];
  const parent = first.parent;
  const page = !parent ? board.pages.find((p) => p.children.includes(first.id)) : undefined;
  const idx = parent ? (board.nodes[parent]?.children ?? []).indexOf(first.id) : (page?.children ?? []).indexOf(first.id);

  // Derive set name and variant property maps cleanly from existing names (supports "Prop=Val", "Prefix / Variant", or plain names).
  const nodes = tops.map((id) => board.nodes[id]);
  const allParsed = nodes.map((n) => cleanVariantProps(parseVariantName(n.name)));
  let setName = name?.trim() || "";
  const order: string[] = [];
  const propsById = new Map<string, Record<string, string>>();

  if (allParsed.every(Boolean)) {
    for (const p of allParsed) for (const k of Object.keys(p!)) if (!order.includes(k)) order.push(k);
    nodes.forEach((n, i) => {
      const p: Record<string, string> = {};
      for (const k of order) p[k] = allParsed[i]![k] ?? "Default";
      propsById.set(n.id, p);
    });
    if (!setName) setName = "Component set";
  } else {
    // Check shared "Prefix / Suffix" naming pattern (e.g. "Button / Primary", "Button / Secondary").
    const slashParts = nodes.map((n) => n.name.split("/").map((s) => s.trim()).filter(Boolean));
    const sharedPrefix = slashParts.every((p) => p.length >= 2 && p[0] === slashParts[0][0]) ? slashParts[0][0] : "";
    if (!setName) setName = sharedPrefix || first.name || "Component set";
    order.push("Property 1");
    const usedVals = new Set<string>();
    nodes.forEach((n, i) => {
      let val = sharedPrefix ? slashParts[i].slice(1).join(" / ") : n.name.trim();
      if (!val || usedVals.has(val)) {
        val = i === 0 && !usedVals.has("Default") ? "Default" : `Variant ${i + 1}`;
        let k = i + 2;
        while (usedVals.has(val)) val = `Variant ${k++}`;
      }
      usedVals.add(val);
      propsById.set(n.id, { "Property 1": val });
    });
  }

  const setStyle: Style = { ...SET_BASE_STYLE };
  if (!parent || (!isFlex(board.nodes[parent]) && !isGrid(board.nodes[parent]))) {
    const xs = nodes.map((n) => pxValue(n.style.left)).filter((v): v is number => v !== undefined);
    const ys = nodes.map((n) => pxValue(n.style.top)).filter((v): v is number => v !== undefined);
    if (xs.length) setStyle.left = `${Math.round(Math.min(...xs) - 20)}px`;
    if (ys.length) setStyle.top = `${Math.round(Math.min(...ys) - 20)}px`;
    if (parent) setStyle.position = "absolute";
  }

  const setId = newId();
  const setNode: BoardNode = {
    id: setId,
    type: "frame",
    name: setName,
    parent,
    isComponentSet: true,
    variantOrder: order,
    style: setStyle,
    children: [],
  };
  const ops: Op[] = [
    { op: "add", nodes: { [setId]: setNode }, ids: [setId], parent, page: parent ? undefined : page?.id, index: idx >= 0 ? idx : undefined, sync: true },
  ];
  nodes.forEach((n, i) => {
    const clearPlace: Record<string, null> = {};
    for (const k of PLACEMENT) if (n.style[k] !== undefined) clearPlace[k] = null;
    const vp = propsById.get(n.id)!;
    ops.push({ op: "move", id: n.id, parent: setId, index: i, sync: true });
    ops.push({
      op: "set",
      id: n.id,
      isComponent: true,
      variantProps: vp,
      name: formatVariantName(vp, order),
      ...(Object.keys(clearPlace).length ? { style: clearPlace } : {}),
      sync: true,
    });
  });
  return { ops, setId, variantIds: tops };
}

/** Dissolve a component set back into an ordinary frame while keeping its variants as standalone components. */
export function uncomponentSetOps(board: Board, setId: string): Op[] {
  const s = board.nodes[setId];
  if (!s?.isComponentSet) return [];
  const ops: Op[] = [{ op: "set", id: setId, isComponentSet: null, variantOrder: null, sync: true }];
  for (const v of variantsOf(board, setId)) {
    ops.push({ op: "set", id: v.id, variantProps: null, sync: true });
  }
  return ops;
}

/** Add a new variant property column across every variant in a component set. */
export function addVariantPropertyOps(board: Board, setId: string, propName: string, defaultValue = "Default"): Op[] {
  const s = board.nodes[setId];
  if (!s?.isComponentSet) throw new OpError("That isn't a component set.");
  const key = propName.trim().slice(0, 60);
  if (!key) throw new OpError("Give the property a name.");
  const curOrder = variantOrderOf(board, setId);
  if (curOrder.some((k) => k.toLowerCase() === key.toLowerCase())) throw new OpError(`There's already a property named “${key}”.`);
  const val = defaultValue.trim().slice(0, 80) || "Default";
  const nextOrder = [...curOrder, key];
  const ops: Op[] = [{ op: "set", id: setId, variantOrder: nextOrder, sync: true }];
  for (const v of variantsOf(board, setId)) {
    const nextProps = { ...variantPropsOf(board, v.id), [key]: val };
    ops.push({ op: "set", id: v.id, variantProps: nextProps, name: formatVariantName(nextProps, nextOrder), sync: true });
  }
  return ops;
}

/** Rename a variant property key across the component set and all its variants. */
export function renameVariantPropertyOps(board: Board, setId: string, oldName: string, newName: string): Op[] {
  const s = board.nodes[setId];
  if (!s?.isComponentSet) throw new OpError("That isn't a component set.");
  const to = newName.trim().slice(0, 60);
  if (!to || to === oldName) return [];
  const curOrder = variantOrderOf(board, setId);
  if (!curOrder.includes(oldName)) return [];
  if (curOrder.some((k) => k !== oldName && k.toLowerCase() === to.toLowerCase())) throw new OpError(`There's already a property named “${to}”.`);
  const nextOrder = curOrder.map((k) => (k === oldName ? to : k));
  const ops: Op[] = [{ op: "set", id: setId, variantOrder: nextOrder, sync: true }];
  for (const v of variantsOf(board, setId)) {
    const prev = variantPropsOf(board, v.id);
    const next: Record<string, string> = {};
    for (const [k, val] of Object.entries(prev)) next[k === oldName ? to : k] = val;
    ops.push({ op: "set", id: v.id, variantProps: next, name: formatVariantName(next, nextOrder), sync: true });
  }
  return ops;
}

/** Remove a variant property column from the component set and all its variants. */
export function deleteVariantPropertyOps(board: Board, setId: string, propName: string): Op[] {
  const s = board.nodes[setId];
  if (!s?.isComponentSet) throw new OpError("That isn't a component set.");
  const curOrder = variantOrderOf(board, setId);
  const vars = variantsOf(board, setId);
  if (!curOrder.includes(propName)) return [];
  if (curOrder.length <= 1 && vars.length > 1) throw new OpError("A component set with multiple variants needs at least one property.");
  const nextOrder = curOrder.filter((k) => k !== propName);
  const ops: Op[] = [{ op: "set", id: setId, variantOrder: nextOrder.length ? nextOrder : null, sync: true }];
  for (const v of vars) {
    const next = { ...variantPropsOf(board, v.id) };
    delete next[propName];
    const label = formatVariantName(next, nextOrder);
    ops.push({ op: "set", id: v.id, variantProps: Object.keys(next).length ? next : null, ...(label ? { name: label } : {}), sync: true });
  }
  return ops;
}

/** Rename a value of `propName` across all variants in `setId` that currently have `oldVal`. */
export function renameVariantValueOps(board: Board, setId: string, propName: string, oldVal: string, newVal: string): Op[] {
  const s = board.nodes[setId];
  if (!s?.isComponentSet) throw new OpError("That isn't a component set.");
  const to = newVal.trim().slice(0, 80);
  if (!to || to === oldVal) return [];
  const order = variantOrderOf(board, setId);
  const ops: Op[] = [];
  for (const v of variantsOf(board, setId)) {
    const cur = variantPropsOf(board, v.id);
    if (cur[propName] !== oldVal) continue;
    const next = { ...cur, [propName]: to };
    ops.push({ op: "set", id: v.id, variantProps: next, name: formatVariantName(next, order), sync: true });
  }
  return ops;
}

/** Update one or more variant property values on a single variant, keeping its name and set order synced. */
export function setVariantPropsOps(board: Board, variantId: string, patch: Record<string, string>): Op[] {
  const v = board.nodes[variantId];
  if (!v?.isComponent) throw new OpError("That layer isn't a variant.");
  const setId = componentSetOf(board, variantId);
  if (!setId || setId === variantId) throw new OpError("That component isn't inside a component set.");
  const curOrder = variantOrderOf(board, setId);
  const cur = variantPropsOf(board, variantId);
  const next: Record<string, string> = { ...cur };
  const addedKeys: string[] = [];
  for (const [k, rawVal] of Object.entries(patch)) {
    const key = k.trim().slice(0, 60);
    const val = String(rawVal ?? "").trim().slice(0, 80);
    if (!key || !val) continue;
    next[key] = val;
    if (!curOrder.includes(key) && !addedKeys.includes(key)) addedKeys.push(key);
  }
  const nextOrder = [...curOrder, ...addedKeys];
  const ops: Op[] = [{ op: "set", id: variantId, variantProps: next, name: formatVariantName(next, nextOrder), sync: true }];
  if (addedKeys.length) {
    ops.push({ op: "set", id: setId, variantOrder: nextOrder, sync: true });
    for (const sib of variantsOf(board, setId)) {
      if (sib.id === variantId) continue;
      const sp = { ...variantPropsOf(board, sib.id) };
      for (const k of addedKeys) if (sp[k] === undefined) sp[k] = "Default";
      ops.push({ op: "set", id: sib.id, variantProps: sp, name: formatVariantName(sp, nextOrder), sync: true });
    }
  }
  return ops;
}

interface SavedOverrides {
  overrides: string[];
  style: Record<string, string | undefined>;
  attrs: Record<string, string | undefined>;
  fields: Record<string, unknown>;
}

function captureNodeOverrides(n: BoardNode): SavedOverrides | null {
  if (!n.overrides?.length) return null;
  const style: Record<string, string | undefined> = {};
  const attrs: Record<string, string | undefined> = {};
  const fields: Record<string, unknown> = {};
  for (const k of n.overrides) {
    if (k.startsWith("style.")) style[k.slice(6)] = n.style[k.slice(6)];
    else if (k.startsWith("attrs.")) attrs[k.slice(6)] = n.attrs?.[k.slice(6)];
    else fields[k] = (n as unknown as Record<string, unknown>)[k];
  }
  return { overrides: n.overrides.slice(), style, attrs, fields };
}

function applySavedOverridesToNode(node: BoardNode, saved: SavedOverrides) {
  node.overrides = saved.overrides.slice();
  for (const [k, v] of Object.entries(saved.style)) {
    if (v === undefined) delete node.style[k];
    else node.style[k] = v;
  }
  if (Object.keys(saved.attrs).length) {
    node.attrs = { ...(node.attrs ?? {}) };
    for (const [k, v] of Object.entries(saved.attrs)) {
      if (v === undefined) delete node.attrs[k];
      else node.attrs[k] = v;
    }
  }
  for (const [k, v] of Object.entries(saved.fields)) {
    if (v === undefined) delete (node as unknown as Record<string, unknown>)[k];
    else (node as unknown as Record<string, unknown>)[k] = v;
  }
}

/**
 * Swap a component instance to another variant (or component) in place while keeping its node ID,
 * exact placement on the canvas/layout, and every user override on matching layers (matched by
 * master-name path, falling back to layer name + type).
 */
export function swapVariantOps(
  board: Board,
  instanceId: string,
  targetVariantId: string,
  opts?: { force?: boolean; oldBoard?: Board },
): Op[] {
  const inst = board.nodes[instanceId];
  if (!inst?.instanceOf) throw new OpError(`${inst?.name ?? instanceId} isn't a copy of a component.`);
  const prevBoard = opts?.oldBoard ?? board;
  let targetId = targetVariantId;
  if (defNode(board, targetId)?.isComponentSet) {
    const def = defaultVariantOf(board, targetId);
    if (!def) throw new OpError(`${defNode(board, targetId)?.name ?? targetId} has no variants yet.`);
    targetId = def.id;
  }
  const target = defNode(board, targetId);
  if (!target?.isComponent) throw new OpError(`${target?.name ?? targetId} isn't a component.`);
  if (inst.instanceOf === targetId && !opts?.force) return [];

  // Prevent cycles if this instance sits inside another component master.
  for (const a of ancestors(board, instanceId)) {
    if (a === targetId || (board.nodes[a]?.isComponent && componentDependsOn(board, targetId, a))) {
      throw new OpError(selfCopyMessage(board, targetId));
    }
  }

  // 1. Capture root & descendant overrides from the current instance before swapping.
  const rootSaved = captureNodeOverrides(inst);
  interface DescOverride {
    master?: string;
    path: string;
    name: string;
    type: NodeType;
    ordinal: number;
    saved: SavedOverrides;
    used: boolean;
  }
  const descOverrides: DescOverride[] = [];
  const oldOrdCount = new Map<string, number>();
  const walkOld = (id: string, prefix: string) => {
    const dn = board.nodes[id];
    if (!dn) return;
    const mName = (dn.master && defNode(prevBoard, dn.master)?.name) || dn.name;
    const p = prefix ? `${prefix}/${mName}` : mName;
    const ordKey = `${mName}\0${dn.type}`;
    const ord = oldOrdCount.get(ordKey) ?? 0;
    oldOrdCount.set(ordKey, ord + 1);
    const saved = captureNodeOverrides(dn);
    if (saved) descOverrides.push({ master: dn.master, path: p, name: mName, type: dn.type, ordinal: ord, saved, used: false });
    for (const cid of dn.children ?? []) walkOld(cid, p);
  };
  for (const cid of inst.children ?? []) walkOld(cid, "");

  // 2. Build the new root style, attrs, and fields (preserving placement + root overrides).
  const nextStyle: Style = { ...target.style };
  for (const k of PLACEMENT) delete nextStyle[k];
  for (const k of PLACEMENT) if (inst.style[k] !== undefined) nextStyle[k] = inst.style[k];
  if (rootSaved) {
    for (const [k, v] of Object.entries(rootSaved.style)) {
      if (PLACEMENT.includes(k)) continue;
      if (v === undefined) delete nextStyle[k];
      else nextStyle[k] = v;
    }
  }

  const rootOverrideSet = new Set(rootSaved?.overrides ?? []);
  const rootSet: Extract<Op, { op: "set" }> = {
    op: "set",
    id: instanceId,
    replaceStyle: nextStyle,
    instanceOf: targetId,
    master: targetId,
    overrides: rootSaved?.overrides.length ? rootSaved.overrides : null,
    sync: true,
  };
  if (target.attrs || inst.attrs) {
    const attrs: Record<string, string | null> = {};
    for (const k of new Set([...Object.keys(inst.attrs ?? {}), ...Object.keys(target.attrs ?? {})])) {
      if (rootOverrideSet.has(`attrs.${k}`)) continue;
      attrs[k] = target.attrs?.[k] ?? null;
    }
    if (Object.keys(attrs).length) rootSet.attrs = attrs;
  }
  const oldSet = componentSetOf(prevBoard, inst.instanceOf);
  const newSet = componentSetOf(board, targetId);
  for (const f of FIELDS) {
    if (rootOverrideSet.has(f)) continue;
    if (f === "name") {
      // Keep custom instance name; if swapping across different sets/components and name matched old component/set, update cleanly.
      const oldDefaultName = (oldSet && defNode(prevBoard, oldSet)?.name) || defNode(prevBoard, inst.instanceOf)?.name;
      const newDefaultName = (newSet && defNode(board, newSet)?.name) || target.name;
      if (inst.name === oldDefaultName && newDefaultName && newDefaultName !== inst.name) rootSet.name = newDefaultName;
      continue;
    }
    const tv = (target as unknown as Record<string, unknown>)[f];
    const iv = (inst as unknown as Record<string, unknown>)[f];
    if (JSON.stringify(tv ?? null) !== JSON.stringify(iv ?? null)) {
      (rootSet as Record<string, unknown>)[f] = tv ?? null;
    }
  }

  // 3. Build new child subtrees from the target variant and re-apply matching descendant overrides.
  const ops: Op[] = [rootSet];
  if (inst.children?.length) ops.push({ op: "delete", ids: inst.children.slice(), sync: true });

  const newOrdCount = new Map<string, number>();
  const matchOverride = (master: string | undefined, p: string, mName: string, type: NodeType, ord: number): DescOverride | undefined => {
    if (master) {
      const byMaster = descOverrides.find((o) => !o.used && o.master === master && o.type === type);
      if (byMaster) return (byMaster.used = true), byMaster;
    }
    const exact = descOverrides.find((o) => !o.used && o.path === p && o.type === type);
    if (exact) return (exact.used = true), exact;
    const byOrd = descOverrides.find((o) => !o.used && o.name === mName && o.type === type && o.ordinal === ord);
    if (byOrd) return (byOrd.used = true), byOrd;
    const byName = descOverrides.find((o) => !o.used && o.name === mName && o.type === type);
    if (byName) return (byName.used = true), byName;
    return undefined;
  };

  const swapMap: Record<string, string> = { [targetId]: instanceId };
  const addedTrees: Array<{ id: string; nodes: Record<string, BoardNode> }> = [];
  for (const mc of target.children ?? []) {
    if (!defNode(board, mc)) continue;
    const t = followingCopy(board, mc, instanceId);
    for (const dn of Object.values(t.nodes)) {
      if (dn.master) swapMap[dn.master] = dn.id;
    }
    const walkNew = (nid: string, prefix: string) => {
      const dn = t.nodes[nid];
      if (!dn) return;
      const mName = (dn.master && defNode(board, dn.master)?.name) || dn.name;
      const p = prefix ? `${prefix}/${mName}` : mName;
      const ordKey = `${mName}\0${dn.type}`;
      const ord = newOrdCount.get(ordKey) ?? 0;
      newOrdCount.set(ordKey, ord + 1);
      const hit = matchOverride(dn.master, p, mName, dn.type, ord);
      if (hit) applySavedOverridesToNode(dn, hit.saved);
      for (const cid of dn.children ?? []) walkNew(cid, p);
    };
    walkNew(t.id, "");
    addedTrees.push(t);
  }
  if (rootSet.interactions?.length) {
    rootSet.interactions = remapInteractions(rootSet.interactions, swapMap) ?? null;
  }
  for (const t of addedTrees) {
    for (const dn of Object.values(t.nodes)) {
      if (dn.interactions?.length && !dn.overrides?.includes("interactions")) {
        dn.interactions = remapInteractions(dn.interactions, swapMap);
      }
    }
    ops.push({ op: "add", nodes: t.nodes, ids: [t.id], parent: instanceId, sync: true });
  }
  return ops;
}

/** Steps that make new layers from HTML inside a frame (or on a page), and the new layers' ids. */
export function addHtmlOps(html: string, parent: string | null, opts: { page?: string; index?: number; component?: PlaceComponent } = {}): { ops: Op[] } & Imported {
  const got = htmlToNodes(html, { component: opts.component });
  for (const id of got.roots) got.nodes[id].parent = parent;
  return { ops: got.roots.length ? [{ op: "add", nodes: got.nodes, ids: got.roots, parent, page: opts.page, index: opts.index }] : [], ...got };
}

// ---------------------------------------------------------------------------------------------
// Describing a board in words, for agents

/** How big a layer says it is, as a person reads it: "320", "fit", "fill" or "50%". */
export function sizeWord(board: Board, id: string, axis: "width" | "height"): string {
  const n = board.nodes[id];
  if (!n) return "?";
  const s = n.style;
  const v = s[axis];
  const p = n.parent ? board.nodes[n.parent] : undefined;
  if (p && isFlex(p) && n.style.position !== "absolute") {
    const row = !(p.style.flexDirection ?? "row").startsWith("column");
    const main = (axis === "width") === row;
    if (main && (pxValue(s.flexGrow) ?? 0) > 0) return "fill";
    if (!main && !v && (s.alignSelf === "stretch" || (!s.alignSelf && (p.style.alignItems ?? "stretch") === "stretch")) && n.type !== "image" && n.type !== "video") return "fill";
  }
  if (p && isGrid(p) && !v && n.style.position !== "absolute" && n.style.position !== "fixed" && n.type !== "image" && n.type !== "video") {
    // In a grid a layer without a size of its own stretches across its cell, unless told otherwise.
    const own = axis === "width" ? s.justifySelf : s.alignSelf;
    const self = !own || own === "auto" ? (axis === "width" ? p.style.justifyItems : p.style.alignItems) : own;
    if (!self || self === "normal" || self === "stretch") return "fill";
  }
  if (!v || v === "auto" || v === "fit-content" || v === "max-content") return (n.type === "image" || n.type === "video") && !v ? "auto" : "fit";
  if (v === "100%") return "fill";
  const px = pxValue(v);
  return px !== undefined ? String(round(px, 1)) : v;
}

/** What a vector part's geometry says, for an outline: "x 10 y 20 120×40", "d (412 chars)"… */
function vectorSummary(n: BoardNode): string {
  const a = n.attrs ?? {};
  const keys: Record<string, string[]> = { rect: ["x", "y", "width", "height", "rx"], image: ["x", "y", "width", "height"], use: ["href", "x", "y", "width", "height"], circle: ["cx", "cy", "r"], ellipse: ["cx", "cy", "rx", "ry"], line: ["x1", "y1", "x2", "y2"], text: ["x", "y"], svg: ["x", "y", "width", "height"] };
  const bits = (keys[n.tag ?? ""] ?? []).filter((k) => a[k] !== undefined).map((k) => `${k}=${a[k]}`);
  if (a.d) bits.push(a.d.length > 60 ? `d=${a.d.slice(0, 57)}…` : `d=${a.d}`);
  if (a.points) bits.push(a.points.length > 50 ? `points=${a.points.slice(0, 47)}…` : `points=${a.points}`);
  for (const k of ["fill", "stroke", "stroke-width", "opacity", "transform"]) if (a[k] !== undefined) bits.push(`${k}=${a[k]}`);
  if (n.tag === "text") bits.push(JSON.stringify(plainText(n.text).slice(0, 60)));
  return bits.join(" ");
}

function describe(board: Board, id: string): string {
  const n = board.nodes[id];
  const s = n.style;
  if (n.type === "vector") return [`vector <${vectorTag(n.tag)}>`, JSON.stringify(n.name), `#${id}`, vectorSummary(n), n.hidden ? "hidden" : "", n.locked ? "locked" : ""].filter(Boolean).join(" ");
  const size = `${sizeWord(board, id, "width")}×${sizeWord(board, id, "height")}`;
  const bits: string[] = [n.type, JSON.stringify(n.name), `#${id}`, size];
  if (n.parent === null) bits.push(`at ${pxValue(s.left) ?? 0},${pxValue(s.top) ?? 0}`);
  if (isFlex(n)) bits.push(`flex ${(s.flexDirection ?? "row").startsWith("column") ? "column" : "row"}${s.gap ? ` gap ${s.gap}` : ""}`);
  else if (isGrid(n)) bits.push(gridSummary(s));
  if (n.parent && isGrid(board.nodes[n.parent]) && s.position !== "absolute" && cellSummary(s)) bits.push(cellSummary(s));
  if (s.position === "absolute") bits.push(`absolute ${s.left ?? "?"},${s.top ?? "?"}`);
  if (n.type === "text") {
    const words = plainText(n.text);
    bits.push(JSON.stringify(words.length > 60 ? words.slice(0, 59) + "…" : words));
  }
  if (n.type === "image") bits.push(`src ${(n.src ?? "").slice(0, 80)}`);
  if (n.type === "video") {
    const v = videoSettings(n);
    bits.push(`src ${(n.src ?? "").slice(0, 80)}`, [v.autoplay ? "autoplay" : "no autoplay", v.loop ? "loop" : "once", v.muted ? "no sound" : "sound"].join(" "));
  }
  if (n.type === "svg") bits.push(n.svg ? (n.shape ? `shape ${String(n.shape.type ?? "")}` : "one piece") : `in parts${n.attrs?.viewBox ? `, viewBox ${n.attrs.viewBox}` : ""}`);
  if (n.shader) bits.push(shaderWords(n.shader, board.shaders));
  if (n.effects?.length) {
    const ew = effectsWords(n.effects);
    if (ew) bits.push(ew);
  }
  if (n.interactions?.length) {
    const iw = interactionsWords(n.interactions, (tid) => board.nodes[tid]?.name);
    if (iw) bits.push(iw);
  }
  if (n.mask) bits.push(maskWords(board, id));
  const maskedBy = maskOf(board, id);
  if (maskedBy) bits.push(`masked by #${maskedBy}${board.nodes[maskedBy]?.hidden ? " (mask hidden, so shown whole)" : ""}`);
  if (n.isComponentSet) {
    const props = variantPropertiesOf(board, id)
      .map((p) => `${p.name}: ${p.values.join("|")}`)
      .join(", ");
    bits.push(`component set (${variantsOf(board, id).length} variants${props ? ` [${props}]` : ""})`);
  } else if (n.isComponent) {
    const setId = componentSetOf(board, id);
    if (setId && setId !== id) {
      const label = formatVariantName(variantPropsOf(board, id), board.nodes[setId]?.variantOrder);
      bits.push(`variant${label ? ` (${label})` : ""}`);
    } else bits.push("component");
  }
  if (n.instanceOf) {
    const main = board.nodes[n.instanceOf];
    const setId = main ? componentSetOf(board, main.id) : undefined;
    if (setId && setId !== main?.id && board.nodes[setId]) {
      const label = formatVariantName(variantPropsOf(board, main!.id), board.nodes[setId].variantOrder);
      bits.push(`copy of ${board.nodes[setId].name}${label ? ` (${label})` : ""} #${n.instanceOf}`);
    } else bits.push(`copy of component #${n.instanceOf}`);
  }
  if (n.overrides?.length) bits.push(`changed in this copy: ${n.overrides.map((k) => k.replace(/^style\./, "")).join(", ")}`);
  if (n.hidden) bits.push("hidden");
  if (n.locked) bits.push("locked");
  return bits.join(" ");
}

/** An indented outline of a layer and what's inside it, `depth` levels down. */
export function treeText(board: Board, id: string, depth = 3): string {
  const lines: string[] = [];
  const walk = (x: string, level: number) => {
    const n = board.nodes[x];
    if (!n) return;
    lines.push(`${"  ".repeat(level)}${describe(board, x)}`);
    const kids = n.children ?? [];
    if (level + 1 >= depth && kids.length) {
      lines.push(`${"  ".repeat(level + 1)}… ${kids.length} layer${kids.length === 1 ? "" : "s"} inside`);
      return;
    }
    for (const c of kids) walk(c, level + 1);
  };
  walk(id, 0);
  return lines.join("\n");
}

/**
 * Who a comment goes to when the person doesn't say: in a thread, whoever was told or answered
 * before; else the agents that worked on its artboard; else the board's only agent. Keys, newest first.
 */
export function defaultRecipients(board: Board, artboard: string | undefined, messages: Array<{ by: string; to?: string[] }> = []): string[] {
  const agents = Object.values(board.agents ?? {}).sort((a, b) => b.lastAt.localeCompare(a.lastAt));
  const known = new Set(agents.map((a) => a.key));
  const before = [...new Set(messages.flatMap((m) => [...(m.to ?? []), ...(m.by !== "person" ? [m.by] : [])]))].filter((k) => known.has(k));
  if (before.length) return before;
  const here = agents.filter((a) => artboard && a.artboards.includes(artboard)).map((a) => a.key);
  if (here.length) return here;
  return agents.length === 1 ? [agents[0].key] : [];
}

export function emptyBoard(id: string, name: string, now: string): Board {
  return { id, name, rev: 0, pages: [{ id: newId(), name: "Page 1", children: [] }], nodes: {}, tokens: [], createdAt: now, updatedAt: now };
}

// ---------------------------------------------------------------------------------------------
// Grids: a frame laid out by CSS grid, edited as a design tool edits one. Its tracks (columns and
// rows) are read from grid-template-columns and -rows as written (fr, px, auto, min-content,
// max-content, minmax(), fit-content(), %, repeat(), line names) into a list to change, and written
// back as CSS a person would write. Shorthands (grid, grid-template, grid-area with slashes,
// place-*) come in as their longhands, so the panel and agents see one way of saying each thing.

/** One track of a grid: its size as CSS ("1fr", "240px", "minmax(120px, 1fr)") and the names of the line before it. */
export interface Track {
  size: string;
  names?: string[];
  /** repeat(auto-fill, …) or repeat(auto-fit, …): as many of `size` as fit the frame. */
  auto?: "auto-fill" | "auto-fit";
}
export interface TrackList {
  tracks: Track[];
  /** Names of the line after the last track. */
  end?: string[];
  /** A list that can't be edited track by track (subgrid, masonry, one var() for the lot): kept as written. */
  raw?: string;
}
export type TrackKind = "fr" | "px" | "auto" | "min-content" | "max-content" | "minmax" | "fit-content" | "percent" | "other";

/** CSS split at the top level on whitespace (or `sep`), keeping (…), […] and quotes whole. */
export function splitTop(text: string, sep: "space" | "," | "/" = "space"): string[] {
  const out: string[] = [];
  let depth = 0;
  let quote = "";
  let cur = "";
  for (const c of text) {
    if (quote) {
      cur += c;
      if (c === quote) quote = "";
      continue;
    }
    if (c === '"' || c === "'") quote = c;
    else if (c === "(" || c === "[") depth++;
    else if (c === ")" || c === "]") depth = Math.max(0, depth - 1);
    const cut = depth === 0 && (sep === "space" ? /\s/.test(c) : c === sep);
    if (cut) {
      if (cur.trim()) out.push(cur.trim());
      else if (sep !== "space") out.push("");
      cur = "";
      continue;
    }
    cur += c;
  }
  if (cur.trim() || (sep !== "space" && out.length)) out.push(cur.trim());
  return out;
}

/** grid-template-columns (or -rows) as a list of tracks. repeat(n, …) is spelt out; repeat(auto-fill, …) is one track that repeats. */
export function parseTracks(value: string | null | undefined): TrackList {
  const text = (value ?? "").trim();
  if (!text || text === "none" || text === "initial" || text === "unset") return { tracks: [] };
  if (/^(subgrid|masonry|inherit|revert)\b/i.test(text) || /^var\([^)]*\)$/.test(text)) return { tracks: [], raw: text };
  const tracks: Track[] = [];
  let names: string[] | undefined;
  const push = (size: string, auto?: Track["auto"]) => {
    tracks.push({ size, ...(names?.length ? { names } : {}), ...(auto ? { auto } : {}) });
    names = undefined;
  };
  for (const part of splitTop(text)) {
    if (part.startsWith("[")) {
      names = [...(names ?? []), ...part.slice(1, -1).trim().split(/\s+/).filter(Boolean)];
      continue;
    }
    const rep = /^repeat\(([\s\S]*)\)$/i.exec(part);
    if (rep) {
      const [count, ...rest] = splitTop(rep[1], ",");
      const inner = rest.join(",").trim();
      const c = (count ?? "").trim().toLowerCase();
      if (c === "auto-fill" || c === "auto-fit") {
        push(inner, c);
        continue;
      }
      const n = Number(c);
      const list = parseTracks(inner);
      if (!Number.isInteger(n) || n < 1 || list.raw || !list.tracks.length || n * list.tracks.length > 1000) return { tracks: [], raw: text };
      for (let i = 0; i < n; i++) {
        for (const t of list.tracks) {
          if (t.names) names = [...(names ?? []), ...t.names];
          push(t.size);
        }
        if (list.end) names = [...(names ?? []), ...list.end];
      }
      continue;
    }
    push(part);
  }
  return { tracks, ...(names?.length ? { end: names } : {}) };
}

/** A list of tracks as CSS: repeat(3, 1fr) for a run of three or more alike (or every track alike), else spelt out. */
export function tracksCss(list: TrackList): string | null {
  if (list.raw) return list.raw;
  const t = list.tracks;
  if (!t.length) return null;
  const plain = (x: Track) => !x.names?.length && !x.auto;
  if (t.length > 1 && !list.end?.length && t.every((x) => plain(x) && x.size === t[0].size)) return `repeat(${t.length}, ${t[0].size})`;
  const bits: string[] = [];
  for (let i = 0; i < t.length; ) {
    const x = t[i];
    let j = i + 1;
    while (plain(x) && j < t.length && plain(t[j]) && t[j].size === x.size) j++;
    if (x.names?.length) bits.push(`[${x.names.join(" ")}]`);
    if (j - i >= 3) bits.push(`repeat(${j - i}, ${x.size})`);
    else for (let k = i; k < j; k++) bits.push(t[k].auto ? `repeat(${t[k].auto}, ${t[k].size})` : t[k].size);
    i = j;
  }
  if (list.end?.length) bits.push(`[${list.end.join(" ")}]`);
  return bits.join(" ");
}

export function trackKind(size: string): TrackKind {
  const s = size.trim().toLowerCase();
  if (/^\d*\.?\d+fr$/.test(s)) return "fr";
  if (pxValue(s) !== undefined) return "px";
  if (s === "auto") return "auto";
  if (s === "min-content" || s === "max-content") return s;
  if (/^minmax\(/.test(s)) return "minmax";
  if (/^fit-content\(/.test(s)) return "fit-content";
  if (/^\d*\.?\d+%$/.test(s)) return "percent";
  return "other";
}

/** The two sides of minmax(a, b) (or the limit of fit-content(x) as [x]), else null. */
export function trackArgs(size: string): string[] | null {
  const m = /^(minmax|fit-content)\(([\s\S]*)\)$/i.exec(size.trim());
  return m ? splitTop(m[2], ",").map((x) => x.trim()) : null;
}

/** A track's size, short, as the panel and the canvas show it: "1fr", "240", "Auto", "120–1fr", "≤ 320". */
export function trackLabel(t: Track | string): string {
  const size = typeof t === "string" ? t : t.size;
  const short = (v: string) => (pxValue(v) !== undefined ? String(round(pxValue(v)!, 1)) : v === "auto" ? "Auto" : v === "min-content" ? "Min" : v === "max-content" ? "Max" : v);
  if (typeof t !== "string" && t.auto) {
    const a = trackArgs(t.size);
    return `${t.auto === "auto-fit" ? "Fit" : "Fill"} ≥ ${short(a?.[0] ?? t.size)}`;
  }
  const kind = trackKind(size);
  if (kind === "minmax") {
    const [a, b] = trackArgs(size) ?? [];
    return `${short(a ?? "?")}–${short(b ?? "?")}`;
  }
  if (kind === "fit-content") return `≤ ${short(trackArgs(size)?.[0] ?? "?")}`;
  return short(size.trim());
}

/** grid-template-areas as rows of cell names ("." for none), or null when there are none. */
export function parseAreas(value: string | null | undefined): string[][] | null {
  const rows = [...(value ?? "").matchAll(/"([^"]*)"|'([^']*)'/g)].map((m) => (m[1] ?? m[2]).trim().split(/\s+/).filter(Boolean).map((c) => (/^\.+$/.test(c) ? "." : c)));
  return rows.length ? rows : null;
}

/** Rows of cell names as grid-template-areas, or null when every cell is empty. */
export function areasCss(rows: string[][] | null): string | null {
  if (!rows?.length || !rows.some((r) => r.some((c) => c && c !== "."))) return null;
  const w = Math.max(...rows.map((r) => r.length));
  return rows.map((r) => `"${Array.from({ length: w }, (_, i) => (r[i] && /^[A-Za-z_][\w-]*$/.test(r[i]) ? r[i] : ".")).join(" ")}"`).join(" ");
}

/** Where each named area is (lines from 1), and whether it's a rectangle (CSS ignores the whole list when one isn't). */
export function areaRects(rows: string[][] | null): Record<string, { column: number; row: number; columnSpan: number; rowSpan: number; ok: boolean }> {
  const cells: Record<string, [number, number][]> = {};
  (rows ?? []).forEach((r, y) => r.forEach((c, x) => c !== "." && (cells[c] ??= []).push([x, y])));
  const out: Record<string, { column: number; row: number; columnSpan: number; rowSpan: number; ok: boolean }> = {};
  for (const [name, list] of Object.entries(cells)) {
    const xs = list.map((c) => c[0]);
    const ys = list.map((c) => c[1]);
    const x0 = Math.min(...xs);
    const y0 = Math.min(...ys);
    const w = Math.max(...xs) - x0 + 1;
    const h = Math.max(...ys) - y0 + 1;
    out[name] = { column: x0 + 1, row: y0 + 1, columnSpan: w, rowSpan: h, ok: list.length === w * h };
  }
  return out;
}

/** Whether CSS will use these areas: every row as long as the others, every name a rectangle. */
export function areasValid(rows: string[][] | null): boolean {
  if (!rows?.length) return true;
  return rows.every((r) => r.length === rows[0].length) && Object.values(areaRects(rows)).every((a) => a.ok);
}

/** A grid's gaps between rows and between columns, as written ("" when none). */
export function gapsOf(style: Style): { row: string; column: string } {
  const g = splitTop(style.gap ?? style.gridGap ?? "");
  return { row: style.rowGap ?? style.gridRowGap ?? g[0] ?? "", column: style.columnGap ?? style.gridColumnGap ?? g[1] ?? g[0] ?? "" };
}

/** CSS for a grid's gaps: one gap when they're alike, "row column" when not. */
export function gapCss(row: string, column: string): Record<string, string | null> {
  const r = row.trim();
  const c = column.trim();
  const none = (v: string) => !v || pxValue(v) === 0;
  return { gap: none(r) && none(c) ? null : r === c ? r : `${r || "0px"} ${c || "0px"}`, rowGap: null, columnGap: null, gridGap: null, gridRowGap: null, gridColumnGap: null };
}

/** Where a layer sits in its grid on one axis: grid-column or grid-row read as a start line, a span and an end line. */
export interface Placement {
  start?: number | string;
  span?: number;
  end?: number | string;
}

export function parsePlacement(value: string | null | undefined): Placement {
  const text = (value ?? "").trim();
  if (!text || text === "auto") return {};
  const [a = "", b = ""] = text.split("/").map((x) => x.trim());
  const side = (x: string): { line?: number | string; span?: number } => {
    if (!x || x === "auto") return {};
    const m = /^span\s+(\d+)$/i.exec(x) ?? /^(\d+)\s+span$/i.exec(x);
    if (m) return { span: Math.max(1, Number(m[1])) };
    if (/^span\s+/i.test(x)) return { span: 1 };
    return /^-?\d+$/.test(x) ? { line: Number(x) } : { line: x };
  };
  const A = side(a);
  const Z = side(b);
  const out: Placement = {};
  if (A.line !== undefined) out.start = A.line;
  if (Z.line !== undefined) out.end = Z.line;
  const span = Z.span ?? A.span;
  if (span) out.span = span;
  return out;
}

/** A placement as grid-column or grid-row: "2", "span 2", "2 / span 3", "1 / -1"; null when it flows on its own. */
export function placementCss(p: Placement): string | null {
  const span = p.span && p.span > 1 ? p.span : undefined;
  if (p.start === undefined || p.start === "") {
    if (p.end !== undefined && p.end !== "") return `${span ? `span ${span}` : "auto"} / ${p.end}`;
    return span ? `span ${span}` : null;
  }
  if (p.end !== undefined && p.end !== "") return `${p.start} / ${p.end}`;
  return span ? `${p.start} / span ${span}` : String(p.start);
}

/** How many tracks a placement covers, when that can be told without drawing it. */
export function placementSpan(p: Placement): number {
  if (p.span) return p.span;
  if (typeof p.start === "number" && typeof p.end === "number" && p.start > 0 && p.end > p.start) return p.end - p.start;
  return 1;
}

/** A frame's own grid properties, and its layers' (where they sit in it), for taking them off. */
export const GRID_FRAME_KEYS = ["gridTemplateColumns", "gridTemplateRows", "gridTemplateAreas", "gridTemplate", "grid", "gridAutoFlow", "gridAutoRows", "gridAutoColumns", "justifyItems", "alignContent", "placeItems", "placeContent", "rowGap", "columnGap", "gridGap", "gridRowGap", "gridColumnGap"];
export const GRID_CHILD_KEYS = ["gridColumn", "gridRow", "gridArea", "gridColumnStart", "gridColumnEnd", "gridRowStart", "gridRowEnd", "justifySelf", "placeSelf"];

/** grid-template's parts: rows (with areas, when it has strings) and columns. */
function templateParts(value: string): { rows: string | null; columns: string | null; areas: string | null } {
  const v = value.trim();
  if (!v || v === "none") return { rows: null, columns: null, areas: null };
  const [rowsPart, colsPart = ""] = splitTop(v, "/");
  if (!/["']/.test(rowsPart)) return { rows: rowsPart.trim() || null, columns: colsPart.trim() || null, areas: null };
  // "a a" 100px "b b" 1fr: each string a row of areas, the size after it that row's.
  const areas: string[] = [];
  const rows: string[] = [];
  let names: string[] = [];
  let open = false;
  for (const part of splitTop(rowsPart)) {
    if (/^["']/.test(part)) {
      if (open) rows.push("auto");
      areas.push(part);
      if (names.length) rows.push(`[${names.join(" ")}]`);
      names = [];
      open = true;
    } else if (part.startsWith("[")) {
      if (open) names.push(part.slice(1, -1).trim());
      else rows.push(part);
    } else if (open) {
      rows.push(part);
      open = false;
    }
  }
  if (open) rows.push("auto");
  if (names.length) rows.push(`[${names.join(" ")}]`);
  return { rows: rows.join(" ") || null, columns: colsPart.trim() || null, areas: areas.join(" ") || null };
}

/**
 * CSS with grid shorthands written as their longhands: grid and grid-template as columns, rows,
 * areas and flow; grid-gap as gap; grid-area with slashes and the start/end longhands as
 * grid-row and grid-column; place-items, place-content and place-self as their two halves. Works on
 * a whole style or on a change to one (null removes, and a shorthand resets what it covers);
 * `base` is the layer's style as it is, for a change to one side of a line.
 */
export function normalizeGridStyle(style: Record<string, string | null>, base: Style = {}): Record<string, string | null> {
  const out: Record<string, string | null> = { ...style };
  const has = (k: string) => Object.prototype.hasOwnProperty.call(style, k);
  const take = (k: string) => {
    const v = out[k];
    delete out[k];
    return v === null || v === undefined ? null : String(v).trim();
  };
  if (has("grid")) {
    const v = take("grid");
    out.grid = null;
    Object.assign(out, { gridTemplateRows: null, gridTemplateColumns: null, gridTemplateAreas: null, gridAutoFlow: null, gridAutoRows: null, gridAutoColumns: null });
    if (v && v !== "none") {
      const [a, b = ""] = splitTop(v, "/");
      const flowIn = (s: string) => /\bauto-flow\b/.test(s);
      if (flowIn(a)) {
        // auto-flow [dense] <auto-rows> / <columns>
        const dense = /\bdense\b/.test(a);
        const sizes = a.replace(/\bauto-flow\b|\bdense\b/g, "").trim();
        Object.assign(out, { gridAutoFlow: dense ? "row dense" : null, gridAutoRows: sizes || null, gridTemplateColumns: b.trim() || null });
      } else if (flowIn(b)) {
        // <rows> / auto-flow [dense] <auto-columns>
        const dense = /\bdense\b/.test(b);
        const sizes = b.replace(/\bauto-flow\b|\bdense\b/g, "").trim();
        Object.assign(out, { gridAutoFlow: dense ? "column dense" : "column", gridAutoColumns: sizes || null, gridTemplateRows: a.trim() || null });
      } else {
        const t = templateParts(v);
        Object.assign(out, { gridTemplateRows: t.rows, gridTemplateColumns: t.columns, gridTemplateAreas: t.areas });
      }
    }
  }
  if (has("gridTemplate")) {
    const v = take("gridTemplate");
    out.gridTemplate = null;
    const t = templateParts(v ?? "");
    Object.assign(out, { gridTemplateRows: t.rows, gridTemplateColumns: t.columns, gridTemplateAreas: t.areas });
  }
  if (has("gridGap")) {
    const v = take("gridGap");
    out.gridGap = null;
    if (v || !has("gap")) out.gap = v;
  }
  for (const [old, now] of [["gridRowGap", "rowGap"], ["gridColumnGap", "columnGap"]] as const) {
    if (!has(old)) continue;
    const v = take(old);
    out[old] = null;
    if (v || !has(now)) out[now] = v;
  }
  for (const [short, a, b] of [["placeItems", "alignItems", "justifyItems"], ["placeContent", "alignContent", "justifyContent"], ["placeSelf", "alignSelf", "justifySelf"]] as const) {
    if (!has(short)) continue;
    const parts = splitTop(take(short) ?? "");
    out[short] = null;
    out[a] = parts[0] ?? null;
    out[b] = parts[1] ?? parts[0] ?? null;
  }
  if (has("gridArea") && /\//.test(String(style.gridArea ?? ""))) {
    const [rs = "auto", cs = "auto", re, ce] = splitTop(take("gridArea") ?? "", "/").map((x) => x.trim() || "auto");
    out.gridArea = null;
    const named = (x: string) => !/^(-?\d+|auto|span\b.*)$/i.test(x);
    const line = (s: string, e: string | undefined) => {
      const p = parsePlacement(`${s} / ${e ?? (named(s) ? s : "auto")}`);
      // One track ("1 / 2") reads as its line alone.
      return placementCss(typeof p.start === "number" && typeof p.end === "number" && p.start > 0 && p.end === p.start + 1 ? { start: p.start } : p);
    };
    out.gridRow = line(rs, re);
    out.gridColumn = line(cs, ce);
  }
  for (const axis of ["Row", "Column"] as const) {
    const sk = `grid${axis}Start`;
    const ek = `grid${axis}End`;
    if (!has(sk) && !has(ek)) continue;
    const was = parsePlacement(style[`grid${axis}`] ?? base[`grid${axis}`] ?? `${base[sk] ?? "auto"} / ${base[ek] ?? "auto"}`);
    // A span belongs to the side without a line ("span 2" alone is the start's).
    const wasText = (p: Placement, which: "start" | "end") => (which === "start" ? (p.start !== undefined ? String(p.start) : p.span ? `span ${p.span}` : "auto") : p.end !== undefined ? String(p.end) : p.span && p.start !== undefined ? `span ${p.span}` : "auto");
    const s = has(sk) ? take(sk) ?? "auto" : wasText(was, "start");
    const e = has(ek) ? take(ek) ?? "auto" : wasText(was, "end");
    out[sk] = null;
    out[ek] = null;
    out[`grid${axis}`] = placementCss(parsePlacement(`${s} / ${e}`));
  }
  // A bare number for a line is a line, not px.
  for (const k of ["gridRow", "gridColumn"]) if (typeof out[k] === "string" && /^-?\d+px$/.test(out[k]!)) out[k] = out[k]!.replace(/px$/, "");
  return out;
}

/** A whole style with its grid shorthands as longhands (and nothing removed left in). */
export function gridLonghands(style: Style): Style {
  if (!Object.keys(style).some((k) => k === "grid" || k.startsWith("gridTemplate") || /^grid(Row|Column)?Gap$|^grid(Row|Column)(Start|End)$|^place(Items|Content|Self)$/.test(k) || (k === "gridArea" && /\//.test(style[k])))) return style;
  const out: Style = {};
  for (const [k, v] of Object.entries(normalizeGridStyle(style))) if (v !== null && v !== undefined && v !== "") out[k] = v;
  return out;
}

/** Everything about a grid frame's layout, read from its CSS (shorthands too). */
export interface GridModel {
  columns: TrackList;
  rows: TrackList;
  areas: string[][] | null;
  flow: "row" | "column";
  dense: boolean;
  autoRows: string;
  autoColumns: string;
  rowGap: string;
  columnGap: string;
}

export function gridOf(style: Style): GridModel {
  const s = gridLonghands(style);
  const flow = (s.gridAutoFlow ?? "").toLowerCase();
  const gaps = gapsOf(s);
  return {
    columns: parseTracks(s.gridTemplateColumns),
    rows: parseTracks(s.gridTemplateRows),
    areas: parseAreas(s.gridTemplateAreas),
    flow: /\bcolumn\b/.test(flow) ? "column" : "row",
    dense: /\bdense\b/.test(flow),
    autoRows: s.gridAutoRows ?? "",
    autoColumns: s.gridAutoColumns ?? "",
    rowGap: gaps.row,
    columnGap: gaps.column,
  };
}

/**
 * The CSS that changes a grid frame's layout: what's given is written as longhands (a default as
 * none), and any shorthand the frame has is taken off (with what it said kept as longhands).
 */
export function gridPatch(style: Style, change: Partial<GridModel>): Record<string, string | null> {
  const now = gridOf(style);
  const m = { ...now, ...change };
  const patch: Record<string, string | null> = {};
  const longs = gridLonghands(style);
  // A shorthand on the frame goes: what it said stays, as longhands.
  if (longs !== style) {
    for (const k of Object.keys(style)) if (!(k in longs)) patch[k] = null;
    for (const [k, v] of Object.entries(longs)) if (style[k] !== v) patch[k] = v;
  }
  if ("columns" in change) patch.gridTemplateColumns = tracksCss(m.columns);
  if ("rows" in change) patch.gridTemplateRows = tracksCss(m.rows);
  if ("areas" in change) patch.gridTemplateAreas = areasCss(m.areas);
  if ("flow" in change || "dense" in change) patch.gridAutoFlow = m.flow === "row" && !m.dense ? null : `${m.flow}${m.dense ? " dense" : ""}`;
  if ("autoRows" in change) patch.gridAutoRows = m.autoRows.trim() || null;
  if ("autoColumns" in change) patch.gridAutoColumns = m.autoColumns.trim() || null;
  if ("rowGap" in change || "columnGap" in change) Object.assign(patch, gapCss(m.rowGap, m.columnGap));
  return patch;
}

/** A grid in words, for agents: "grid 3×2 · columns repeat(3, 1fr) · rows auto auto · gap 16px". */
export function gridSummary(style: Style): string {
  const g = gridOf(style);
  const count = (l: TrackList, word: string) => (l.raw ? `${word}s as written` : l.tracks.some((t) => t.auto) ? `as many ${word}s as fit` : `${l.tracks.length || 1} ${word}${l.tracks.length === 1 || !l.tracks.length ? "" : "s"}`);
  const bits = [`grid ${count(g.columns, "column")}${g.rows.tracks.length || g.rows.raw ? ` × ${count(g.rows, "row")}` : ""}`];
  bits.push(`columns ${tracksCss(g.columns) ?? "none (one, auto)"}`);
  if (g.rows.tracks.length || g.rows.raw) bits.push(`rows ${tracksCss(g.rows)}`);
  if (g.areas) bits.push(`areas ${areasCss(g.areas)}${areasValid(g.areas) ? "" : " (not rectangles: CSS ignores them)"}`);
  if (g.rowGap || g.columnGap) bits.push(`gap ${g.rowGap === g.columnGap ? g.rowGap : `${g.rowGap || 0} ${g.columnGap || 0}`}`);
  if (g.flow === "column" || g.dense) bits.push(`flow ${g.flow}${g.dense ? " dense" : ""}`);
  if (g.autoRows) bits.push(`new rows ${g.autoRows}`);
  if (g.autoColumns) bits.push(`new columns ${g.autoColumns}`);
  for (const k of ["justifyItems", "alignItems", "justifyContent", "alignContent"]) if (style[k]) bits.push(`${kebab(k)} ${style[k]}`);
  return bits.join(" · ");
}

/** Where a layer sits in its grid, in words: "cell column 2 / span 2, row 1", "area header". */
export function cellSummary(style: Style): string {
  const s = gridLonghands(style);
  const bits: string[] = [];
  if (s.gridArea) bits.push(`area ${s.gridArea}`);
  else {
    const c = placementCss(parsePlacement(s.gridColumn));
    const r = placementCss(parsePlacement(s.gridRow));
    if (c || r) bits.push(`cell${c ? ` column ${c}` : ""}${c && r ? "," : ""}${r ? ` row ${r}` : ""}`);
  }
  if (s.justifySelf) bits.push(`justify-self ${s.justifySelf}`);
  if (s.alignSelf) bits.push(`align-self ${s.alignSelf}`);
  return bits.join(" ");
}

/** A cell (or block of cells) of a grid, lines counted from 1. */
export interface GridCell {
  column: number;
  row: number;
  columnSpan: number;
  rowSpan: number;
}

/**
 * Where CSS's auto-placement puts items (row flow, `columns` wide, sparse or dense): each item's
 * cell, given its spans. Used to tell whether a layout needs its items placed by hand.
 */
export function autoPlace(spans: Array<{ columnSpan: number; rowSpan: number }>, columns: number, dense = false): GridCell[] {
  const taken = new Set<string>();
  const free = (c: number, r: number, cs: number, rs: number) => {
    if (c + cs - 1 > columns) return false;
    for (let y = r; y < r + rs; y++) for (let x = c; x < c + cs; x++) if (taken.has(`${x},${y}`)) return false;
    return true;
  };
  let col = 1;
  let row = 1;
  return spans.map(({ columnSpan, rowSpan }) => {
    // Dense: each item looks for room from the start again.
    if (dense) {
      col = 1;
      row = 1;
    }
    const cs = Math.min(Math.max(1, columnSpan), columns);
    for (let guard = 0; guard < 100000; guard++) {
      if (free(col, row, cs, rowSpan)) break;
      col++;
      if (col + cs - 1 > columns) {
        col = 1;
        row++;
      }
    }
    for (let y = row; y < row + rowSpan; y++) for (let x = col; x < col + cs; x++) taken.add(`${x},${y}`);
    const cell = { column: col, row, columnSpan: cs, rowSpan };
    col += cs;
    if (col > columns) {
      col = 1;
      row++;
    }
    return cell;
  });
}

/** What a set of layers laid out by position would be as a grid: tracks, gaps, reading order and cells. */
export interface GridPlan {
  columns: string[];
  rows: string[];
  columnGap: number;
  rowGap: number;
  /** The layers in reading order (left to right, top to bottom). */
  order: string[];
  cells: Record<string, GridCell>;
  /** Whether items must be placed by hand (auto-placement in reading order wouldn't put them there). */
  explicit: boolean;
}

/** Positions close together (within `tol`) as one, each cluster's smallest value. */
function clusters(values: number[], tol: number): number[] {
  const out: number[] = [];
  for (const v of [...values].sort((a, b) => a - b)) if (!out.length || v - out[out.length - 1] > tol) out.push(v);
  return out;
}
const median = (xs: number[]) => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor((s.length - 1) / 2)];
};

/**
 * A grid that keeps layers where they are: columns start where layers' left edges line up, rows
 * where their tops do; a layer reaching across several takes them (a bento's tall card spans two
 * rows). Equal columns become 1fr each; unequal ones keep their widths. Boxes are in the frame's
 * own coordinates.
 */
export function planGrid(items: Array<{ id: string; box: Box }>): GridPlan {
  const list = items.filter((i) => i.box && Number.isFinite(i.box.x) && Number.isFinite(i.box.y));
  if (!list.length) return { columns: ["1fr"], rows: [], columnGap: 0, rowGap: 0, order: [], cells: {}, explicit: false };
  const tol = Math.max(4, Math.min(24, median(list.map((i) => Math.min(i.box.width, i.box.height))) * 0.2));
  const lefts = clusters(list.map((i) => i.box.x), tol);
  const tops = clusters(list.map((i) => i.box.y), tol);
  const index = (lines: number[], v: number) => {
    let k = 0;
    for (let j = 0; j < lines.length; j++) if (v >= lines[j] - tol) k = j;
    return k;
  };
  const cells: Record<string, GridCell> = {};
  for (const { id, box } of list) {
    const c = index(lefts, box.x);
    const r = index(tops, box.y);
    const c2 = Math.max(c, index(lefts, box.x + box.width - tol - 1));
    const r2 = Math.max(r, index(tops, box.y + box.height - tol - 1));
    cells[id] = { column: c + 1, row: r + 1, columnSpan: c2 - c + 1, rowSpan: r2 - r + 1 };
  }
  const order = list
    .slice()
    .sort((a, b) => cells[a.id].row - cells[b.id].row || cells[a.id].column - cells[b.id].column || a.box.x - b.box.x)
    .map((i) => i.id);
  const byId = Object.fromEntries(list.map((i) => [i.id, i.box]));
  // Gaps: from the end of what fills one track to the start of the next.
  const gapsBetween = (lines: number[], start: (b: Box) => number, size: (b: Box) => number, cell: (c: GridCell) => [number, number]) =>
    lines.slice(1).flatMap((line, j) => {
      const ends = list.filter((i) => cell(cells[i.id])[0] + cell(cells[i.id])[1] - 1 === j + 1).map((i) => start(i.box) + size(i.box));
      return ends.length ? [Math.max(0, line - Math.max(...ends))] : [];
    });
  let columnGap = Math.round(median(gapsBetween(lefts, (b) => b.x, (b) => b.width, (c) => [c.column, c.columnSpan])));
  let rowGap = Math.round(median(gapsBetween(tops, (b) => b.y, (b) => b.height, (c) => [c.row, c.rowSpan])));
  // One column (or row) has no gap of its own across: it takes the other, so the CSS says one gap.
  if (lefts.length === 1) columnGap = rowGap;
  if (tops.length === 1) rowGap = columnGap;
  const widths = lefts.map((left, j) => {
    const own = list.filter((i) => cells[i.id].column === j + 1 && cells[i.id].columnSpan === 1).map((i) => i.box.width);
    if (own.length) return Math.max(...own);
    return j + 1 < lefts.length ? Math.max(1, lefts[j + 1] - columnGap - left) : Math.max(1, ...list.filter((i) => cells[i.id].column + cells[i.id].columnSpan - 1 === j + 1).map((i) => byId[i.id].x + byId[i.id].width - left));
  });
  const even = widths.every((w) => Math.abs(w - widths[0]) <= Math.max(2, widths[0] * 0.08));
  const columns = even ? widths.map(() => "1fr") : widths.map((w) => `${Math.round(w)}px`);
  const rows = tops.map(() => "auto");
  const spans = order.map((id) => cells[id]);
  const auto = autoPlace(spans, lefts.length);
  const explicit = auto.some((c, k) => c.column !== spans[k].column || c.row !== spans[k].row);
  return { columns, rows, columnGap, rowGap, order, cells, explicit };
}

/** flex-start → start and the like: what a flex alignment is called in a grid. */
export const gridAlign = (v: string | undefined) => (v === "flex-start" ? "start" : v === "flex-end" ? "end" : v);

/**
 * The CSS that makes a flex frame a grid that looks the same: a row becomes a column per layer (a
 * layer that grows takes fr, the rest auto), a column a row per layer; alignment and gaps carry
 * over. Null for a flex frame that wraps: plan that from where its layers are (planGrid).
 */
export function flexToGrid(board: Board, id: string): { frame: Record<string, string | null>; children: Record<string, Record<string, string | null>> } | null {
  const n = board.nodes[id];
  if (!n || !isFlex(n) || (n.style.flexWrap ?? "nowrap").startsWith("wrap")) return null;
  const column = (n.style.flexDirection ?? "row").startsWith("column");
  const kids = (n.children ?? []).filter((c) => board.nodes[c] && !board.nodes[c].hidden && board.nodes[c].style.position !== "absolute" && board.nodes[c].style.position !== "fixed");
  // Empty flex frames (or frames whose children are all placed by hand) should be planned from their 2D boxes / default 2×2, not turned into a 1-column grid.
  if (!kids.length) return null;
  const grow = (c: string) => pxValue(board.nodes[c].style.flexGrow) ?? (/^\s*\d/.test(board.nodes[c].style.flex ?? "") ? Number.parseFloat(board.nodes[c].style.flex!) : 0);
  const tracks = kids.map((c) => (grow(c) > 0 ? `${round(grow(c), 2)}fr` : "auto"));
  const stretchMain = tracks.some((t) => t.endsWith("fr"));
  const justify = gridAlign(n.style.justifyContent) ?? "start";
  const items = gridAlign(n.style.alignItems);
  const frame: Record<string, string | null> = {
    display: "grid",
    flexDirection: null,
    flexWrap: null,
    gridTemplateColumns: column ? "1fr" : tracksCss({ tracks: tracks.map((size) => ({ size })) }) ?? null,
    gridTemplateRows: column ? tracksCss({ tracks: tracks.map((size) => ({ size })) }) ?? null : null,
    ...(column ? { alignContent: stretchMain ? null : justify === "normal" ? "start" : justify, justifyContent: null } : { justifyContent: stretchMain ? null : justify === "normal" ? "start" : justify }),
    // The cross axis: a column's layers stretch across it (justify-items), a row's down it (align-items).
    ...(column ? { justifyItems: items && items !== "stretch" ? items : null, alignItems: null } : { alignItems: items && items !== "stretch" ? items : null }),
  };
  const children: Record<string, Record<string, string | null>> = {};
  for (const c of kids) {
    const s = board.nodes[c].style;
    const patch: Record<string, string | null> = { flexGrow: null, flexShrink: null, flexBasis: null, flex: null, order: null };
    if (s.alignSelf) {
      if (column) Object.assign(patch, { alignSelf: null, justifySelf: gridAlign(s.alignSelf) ?? null });
      else patch.alignSelf = gridAlign(s.alignSelf) ?? null;
    }
    // A layer that grew along the row filled its share: in its fr track it does by stretching.
    if (grow(c) > 0) patch[column ? "height" : "width"] = null;
    children[c] = patch;
  }
  return { frame, children };
}

// ---------------------------------------------------------------------------------------------
// Masks, as Figma has them. A layer used as a mask isn't drawn: its look (by its alpha, its outline
// or its brightness) shows the layers above it in its frame, up to the next mask, and hides the rest
// of them. "Above" is after it in the frame's list, as everywhere on a board.
//
// In HTML the mask stays where it is, hidden, and the layers it masks are drawn after it inside two
// elements made for the purpose: the first covers the frame (`position:absolute; inset:0`), so the
// layers keep the places their left and top give them; the second (static, so it never becomes what
// they're placed in) sits on the mask's box and carries the mask's look as CSS:
//   - a frame: its fills as mask-image layers (colours, gradients, pictures; mask-mode alpha or
//     luminance), its corners as clip-path: inset(0 round …); a vector mask is the clip-path alone;
//   - a picture: mask-image: url(…), sized and placed as its object-fit and object-position say;
//   - a vector: its SVG as a data: URL image (a vector mask makes every painted pixel solid);
//   - words: an SVG holding the text layer's own HTML and CSS in a foreignObject, so they wrap as
//     they do on the canvas (an SVG drawn as an image can't load fonts: web fonts are put inside it,
//     see loadMaskFonts);
//   - the mask's opacity as one more layer, intersected with the rest.
// That needs the mask's box to be known from its CSS: a mask is placed by hand (absolute, by left
// and top). In a flex or grid frame the mask and what it masks go in a "mask group", a frame of their
// own laid out by hand, which is one item of the layout (maskGroupOps).

export type MaskType = "alpha" | "vector" | "luminance";
export const MASK_TYPES: readonly MaskType[] = ["alpha", "vector", "luminance"];
export const isMaskType = (v: unknown): v is MaskType => typeof v === "string" && (MASK_TYPES as readonly string[]).includes(v);

/** Whether a layer's mask is at work: it's a mask, shown, and in a frame (not on the page, not in a vector). */
export function maskActive(board: Board, id: string): boolean {
  const n = board.nodes[id];
  if (!n?.mask || n.hidden || !n.parent) return false;
  return board.nodes[n.parent]?.type === "frame";
}

export interface MaskRun {
  /** The mask whose layers these are (shown or hidden); none for the layers below the first mask. */
  mask?: string;
  ids: string[];
}

/** A frame's layers in runs: those below any mask, then each mask with the layers it masks. */
export function maskRuns(board: Board, ids: string[]): MaskRun[] {
  const runs: MaskRun[] = [{ ids: [] }];
  for (const id of ids) {
    const n = board.nodes[id];
    if (!n) continue;
    if (n.mask) runs.push({ mask: id, ids: [] });
    else runs[runs.length - 1].ids.push(id);
  }
  return runs;
}

/** The mask a layer is under: the nearest mask below it in its frame (shown or not). */
export function maskOf(board: Board, id: string): string | undefined {
  const n = board.nodes[id];
  if (!n?.parent || n.mask) return undefined;
  const p = board.nodes[n.parent];
  if (p?.type !== "frame") return undefined;
  const kids = p.children ?? [];
  for (let i = kids.indexOf(id) - 1; i >= 0; i--) if (board.nodes[kids[i]]?.mask) return kids[i];
  return undefined;
}

/** The layers a mask masks: those above it in its frame, up to the next mask. */
export function maskedBy(board: Board, mask: string): string[] {
  const n = board.nodes[mask];
  if (!n?.mask || !n.parent) return [];
  return maskRuns(board, board.nodes[n.parent]?.children ?? []).find((r) => r.mask === mask)?.ids ?? [];
}

/** A frame's layers as HTML, the layers each mask masks drawn inside the elements that mask them. */
function childrenHtml(board: Board, kids: string[], opts: HtmlOptions, depth: number): string {
  const draw = (c: string) => nodeHtml(board, c, opts, depth + 1);
  if (!kids.some((c) => board.nodes[c]?.mask)) return kids.map(draw).join("");
  return maskRuns(board, kids)
    .map((r) => {
      const inner = r.ids.map(draw).join("");
      if (!r.mask) return inner;
      const css = maskActive(board, r.mask) && inner ? maskCss(board, r.mask, { src: opts.src }) : null;
      const m = draw(r.mask);
      if (!css) return m + inner;
      return `${m}<div data-mask-scope${opts.ids ? `="${r.mask}"` : ""} style="${escAttr(styleText(css.scope))}"><div style="${escAttr(styleText(css.box))}">${inner}</div></div>`;
    })
    .join("");
}

// ----- The mask's look as CSS

/** A list split at its top-level commas (not those inside brackets). */
function splitList(v: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = "";
  for (const ch of v) {
    if (ch === "(") depth++;
    else if (ch === ")") depth = Math.max(0, depth - 1);
    if (ch === "," && depth === 0) {
      out.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

/** Words of CSS split at top-level spaces, a "/" its own word. */
function splitWords(v: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = "";
  const push = () => {
    if (cur.trim()) out.push(cur.trim());
    cur = "";
  };
  for (const ch of v) {
    if (ch === "(") depth++;
    else if (ch === ")") depth = Math.max(0, depth - 1);
    if (depth === 0 && /\s/.test(ch)) push();
    else if (depth === 0 && ch === "/") {
      push();
      out.push("/");
    } else cur += ch;
  }
  push();
  return out;
}

/** Where the bracket opened at `i` closes. */
function closing(s: string, i: number): number {
  let d = 0;
  for (let j = i; j < s.length; j++) {
    if (s[j] === "(") d++;
    else if (s[j] === ")" && --d === 0) return j;
  }
  return s.length - 1;
}

const IMAGE_FN = /(?:url|(?:repeating-)?(?:linear|radial|conic)-gradient|-webkit-(?:linear|radial)-gradient|image-set|-webkit-image-set|cross-fade)\(/i;
const REPEATS = new Set(["repeat", "no-repeat", "repeat-x", "repeat-y", "space", "round"]);
const COLORISH = /^(#|rgba?\(|hsla?\(|hwb\(|lab\(|lch\(|oklab\(|oklch\(|color\(|color-mix\(|var\(|transparent$|currentcolor$|[a-z]+$)/i;
const POSITION_WORDS = new Set(["left", "right", "top", "bottom", "center"]);

interface Fill {
  image: string;
  size: string;
  position: string;
  repeat: string;
}

/** A frame's fills as CSS has them (top first), and its colour (drawn under them). */
function fillsOfStyle(s: Style): { fills: Fill[]; color?: string } {
  const at = (list: string[], i: number, d: string) => (list.length ? list[i % list.length] : d);
  const sizes = splitList(s.backgroundSize ?? "");
  const positions = splitList(s.backgroundPosition ?? "");
  const repeats = splitList(s.backgroundRepeat ?? "");
  let color = s.backgroundColor;
  const fills: Fill[] = [];
  if (s.backgroundImage) {
    splitList(s.backgroundImage).forEach((image, i) => {
      if (image !== "none") fills.push({ image, size: at(sizes, i, "auto"), position: at(positions, i, "0% 0%"), repeat: at(repeats, i, "repeat") });
    });
  } else if (s.background) {
    const layers = splitList(s.background);
    layers.forEach((layer, i) => {
      const m = IMAGE_FN.exec(layer);
      let image = "";
      let rest = layer;
      if (m) {
        const end = closing(layer, m.index + m[0].length - 1);
        image = layer.slice(m.index, end + 1);
        rest = `${layer.slice(0, m.index)} ${layer.slice(end + 1)}`;
      }
      const pos: string[] = [];
      const size: string[] = [];
      const rep: string[] = [];
      let inSize = false;
      for (const w of splitWords(rest)) {
        if (w === "/") inSize = true;
        else if (REPEATS.has(w)) rep.push(w);
        else if (/^(scroll|fixed|local|border-box|padding-box|content-box|text|none)$/i.test(w)) continue;
        else if (i === layers.length - 1 && !POSITION_WORDS.has(w) && !/^-?[\d.]/.test(w) && COLORISH.test(w)) color ??= w;
        else (inSize ? size : pos).push(w);
      }
      if (image) fills.push({ image, size: size.join(" ") || "auto", position: pos.join(" ") || "0% 0%", repeat: rep.join(" ") || "repeat" });
    });
  }
  return { fills, color: color && color !== "transparent" ? color : undefined };
}

const RADIUS_LONGHANDS = ["borderTopLeftRadius", "borderTopRightRadius", "borderBottomRightRadius", "borderBottomLeftRadius"] as const;

/** A layer's corners as clip-path's inset() has them after "round", or undefined for square ones. */
function cornersOf(s: Style): string | undefined {
  const four = (list: string[]): string[] => {
    const [a = "0", b = a, c = a, d = b] = list;
    return [a, b, c, d];
  };
  const short = splitWords(s.borderRadius ?? "");
  const slash = short.indexOf("/");
  const h = four(slash < 0 ? short : short.slice(0, slash));
  const v = slash < 0 ? h.slice() : four(short.slice(slash + 1));
  RADIUS_LONGHANDS.forEach((k, i) => {
    const w = splitWords(s[k] ?? "");
    if (!w.length) return;
    h[i] = w[0];
    v[i] = w[1] ?? w[0];
  });
  const zero = (x: string) => /^0(px|%|em|rem)?$/.test(x.trim());
  if ([...h, ...v].every(zero)) return undefined;
  const say = (list: string[]) => (list.every((x) => x === list[0]) ? list[0] : list.join(" "));
  return say(h) === say(v) ? say(h) : `${say(h)} / ${say(v)}`;
}

const tokenMapCache = new WeakMap<BoardToken[], Map<string, string>>();
function tokenMapFor(tokens: BoardToken[]): Map<string, string> {
  let m = tokenMapCache.get(tokens);
  if (!m) {
    m = new Map();
    for (let i = 0; i < tokens.length; i++) m.set(tokens[i].name, tokens[i].value);
    tokenMapCache.set(tokens, m);
  }
  return m;
}

/** var(--x) (with fallbacks, and tokens that use tokens) replaced by the board's values: for a picture drawn outside the page. */
export function resolveTokens(value: string, tokens: BoardToken[]): string {
  if (!value.includes("var(")) return value;
  const map = tokenMapFor(tokens);
  const once = (s: string): string => {
    let out = "";
    let i = 0;
    for (;;) {
      const at = s.indexOf("var(", i);
      if (at < 0) return out + s.slice(i);
      const end = closing(s, at + 3);
      const inner = s.slice(at + 4, end);
      const name = (splitList(inner)[0] ?? "").trim();
      const fallback = inner.includes(",") ? inner.slice(inner.indexOf(",") + 1).trim() : "";
      out += s.slice(i, at) + (map.get(name) ?? fallback);
      i = end + 1;
    }
  };
  let out = value;
  for (let k = 0; k < 8 && out.includes("var("); k++) out = once(out);
  return out;
}

/** SVG markup as a data: URL that's safe inside url("…") and an HTML attribute. */
export function svgDataUrl(svg: string): string {
  return `data:image/svg+xml,${svg.replace(/[^\x20-\x7e]|[%#"'<>(){}|\\^`[\]]/gu, (c) => (c.length === 1 && c.charCodeAt(0) < 128 ? `%${c.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0")}` : encodeURIComponent(c)))}`;
}

const cssUrl = (u: string) => `url("${u.replace(/["\\\n]/g, (c) => encodeURIComponent(c))}")`;
const NO_SIZE = /^(auto|fit-content|max-content|min-content|stretch|-webkit-fill-available)?$/;
const FITS: Record<string, string> = { fill: "100% 100%", cover: "cover", contain: "contain", none: "auto", "scale-down": "contain" };

/** What a layer passes down to its words that a picture of them must be told. */
const TEXT_INHERITED = ["fontFamily", "fontSize", "fontWeight", "fontStyle", "fontStretch", "fontVariant", "lineHeight", "letterSpacing", "wordSpacing", "color", "textAlign", "textTransform", "textIndent", "whiteSpace", "wordBreak", "overflowWrap", "direction", "fontFeatureSettings", "fontVariationSettings", "webkitFontSmoothing", "textRendering", "hyphens", "tabSize"];
/** Where and how big a layer is, and its opacity: the mask's box and its opacity layer say these. */
const MASK_PLACEMENT = /^(position|left|top|right|bottom|inset|width|height|(min|max)(Width|Height)|margin\w*|transform|rotate|translate|scale|opacity|zIndex|flex|flexGrow|flexShrink|flexBasis|alignSelf|justifySelf|placeSelf|order|grid(Area|Row|Column)\w*|mixBlendMode|visibility|display)$/;

/**
 * @font-face rules with their font files inside (data: URLs), by family (lower case): what a text
 * mask's picture needs, since an SVG drawn as an image can't load fonts. Filled by loadMaskFonts.
 */
export const MASK_FONTS = new Map<string, string>();
const maskFontListeners = new Set<() => void>();
/** Be told when fonts for text masks have arrived (to draw them again). Returns the way to stop. */
export function onMaskFonts(fn: () => void): () => void {
  maskFontListeners.add(fn);
  return () => void maskFontListeners.delete(fn);
}

const familyNames = (list: string | undefined) =>
  (list ?? "")
    .split(",")
    .map((f) => f.trim().replace(/^["']|["']$/g, ""))
    .filter(Boolean);

/** The font family a style gives: its own, or the one in its `font` shorthand (after the size). */
const familyOf = (s: Style | undefined): string | undefined =>
  s?.fontFamily ?? (s?.font ? /(?:^|\s)(?:[\d.]+(?:px|pt|r?em|%|v[wh]|ex|ch|cm|mm|in|pc|q)|(?:xx?-|x?x?-)?(?:small|large)|medium|smaller|larger)(?:\s*\/\s*\S+)?\s+(.+)$/i.exec(s.font)?.[1] : undefined);

/** The font weight a style gives: its own, or the one in its `font` shorthand (400 when that names none). */
const weightOf = (s: Style | undefined): string | undefined => {
  const w = s?.fontWeight ?? (familyOf(s) && s?.font && !s.fontFamily ? /(?:^|\s)(bold|[1-9]00)\s/i.exec(s.font)?.[1] ?? "400" : undefined);
  return w === "bold" ? "700" : w === "normal" ? "400" : w;
};

/** A text layer's words as XHTML (what an SVG's foreignObject takes). */
function xhtml(nodes: HNode[]): string {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return nodes
    .map((c) => {
      if (typeof c === "string") return esc(c);
      if (c.tag === "br" || c.tag === "wbr") return `<${c.tag}/>`;
      const attrs = Object.entries(c.attrs)
        .filter(([k, v]) => ATTR_NAME.test(k) && safeAttr(k, v))
        .map(([k, v]) => ` ${k}="${escAttr(v).replace(/>/g, "&gt;")}"`)
        .join("");
      return `<${c.tag}${attrs}>${xhtml(c.children)}</${c.tag}>`;
    })
    .join("");
}

/** A text layer drawn as an SVG picture of its words, as the canvas lays them out. */
function textMaskSvg(board: Board, id: string, type: MaskType): string {
  const n = board.nodes[id];
  const style: Style = {};
  // Later wins, as in CSS: a property set again goes to the end (after a shorthand set before it).
  const put = (from: Style, keep: (k: string) => boolean = () => true) => {
    for (const [k, v] of Object.entries(from))
      if (keep(k)) {
        delete style[k];
        style[k] = v;
      }
  };
  put({ margin: "0", fontFamily: "Inter, system-ui, sans-serif", fontSize: "16px", color: "#000" });
  const up: Style = {};
  for (const a of ancestors(board, id)) {
    const s = board.nodes[a]?.style ?? {};
    // A `font` shorthand counts when nothing nearer set the type (it would undo what did).
    if (s.font && !["font", "fontFamily", "fontSize", "fontWeight", "fontStyle", "lineHeight"].some((k) => up[k] !== undefined)) up.font = s.font;
    for (const k of TEXT_INHERITED) if (s[k] !== undefined && up[k] === undefined) up[k] = s[k];
  }
  put(up);
  put(n.style, (k) => !MASK_PLACEMENT.test(k));
  const width = n.style.width && !NO_SIZE.test(n.style.width.trim());
  const height = n.style.height && !NO_SIZE.test(n.style.height.trim());
  put({ boxSizing: "border-box", width: width ? "100%" : "max-content", maxWidth: "100%", ...(height ? { height: "100%" } : {}) });
  if (type === "vector") put({ color: "#000", webkitTextFillColor: "#000", background: "none", backgroundImage: "none", textShadow: "none", filter: "none" });
  for (const [k, v] of Object.entries(style)) style[k] = resolveTokens(v, board.tokens);
  // A picture can't reach the system's UI font by these names.
  for (const k of ["fontFamily", "font"]) if (style[k]) style[k] = style[k].replace(/-apple-system|BlinkMacSystemFont/gi, "system-ui");
  const families = new Set(familyNames(familyOf(n.style) ? resolveTokens(familyOf(n.style)!, board.tokens) : style.fontFamily).map((f) => f.toLowerCase()));
  for (const w of wordFonts(n.text)) for (const f of familyNames(resolveTokens(w.family ?? "", board.tokens))) families.add(f.toLowerCase());
  const faces = [...families].map((f) => MASK_FONTS.get(f) ?? "").join("");
  const words = xhtml(parseHtml(resolveTokens(n.text ?? "", board.tokens)).children);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%">${faces ? `<style>${faces}</style>` : ""}<foreignObject x="0" y="0" width="100%" height="100%"><div xmlns="http://www.w3.org/1999/xhtml" style="${escAttr(styleText(style))}">${words}</div></foreignObject></svg>`;
}

/** A vector layer as an SVG picture: its markup, sized by the box it's drawn in, tokens and colour filled in. */
function vectorMaskSvg(board: Board, id: string, type: MaskType): string {
  const n = board.nodes[id];
  const markup = resolveTokens(svgMarkup(board, id), board.tokens).trim();
  let color = n.style.color;
  for (const a of ancestors(board, id)) color ??= board.nodes[a]?.style.color;
  const open = /^<svg\b[^>]*>/i.exec(markup);
  if (!open) return "";
  // Its size is the box it's drawn in (mask-size), as an inline <svg> at 100% of its layer.
  let head = open[0].replace(/\s(width|height)="[^"]*"/gi, "").replace(/^<svg\b/i, '<svg width="100%" height="100%"');
  if (!/\sxmlns=/.test(head)) head = head.replace(/^<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  if (color) head = mergeSvgOpenStyle(head, `color:${escAttr(resolveTokens(color, board.tokens))}`);
  let body = markup.slice(open[0].length).replace(/<\/svg>\s*$/i, "");
  // A vector mask is its outline: every painted pixel counts as solid.
  if (type === "vector") body = `<defs><filter id="bd-solid" x="-50%" y="-50%" width="200%" height="200%"><feComponentTransfer><feFuncA type="linear" slope="255"/></feComponentTransfer></filter></defs><g filter="url(#bd-solid)">${body}</g>`;
  return `${head}${body}</svg>`;
}

export interface MaskCss {
  /** The element that covers the frame, holding what the mask shows. */
  scope: Style;
  /** The element inside it on the mask's box, with the mask's look as CSS. */
  box: Style;
}

/** The CSS that masks the layers above a mask (see the top of this section), or null if it isn't one. */
export function maskCss(board: Board, id: string, opts: { src?: (src: string) => string } = {}): MaskCss | null {
  const n = board.nodes[id];
  if (!n?.mask) return null;
  const type = n.mask;
  const s = n.style;
  // Where it is: left/top (or right/bottom) and its size, in its frame.
  const [it, ir = it, ib = it, il = ir] = splitWords(s.inset ?? "");
  const given = (v: string | undefined) => (v === undefined || NO_SIZE.test(v.trim()) ? undefined : v.trim());
  const L = given(s.left ?? il);
  const T = given(s.top ?? it);
  const R = given(s.right ?? ir);
  const Bm = given(s.bottom ?? ib);
  const W = given(s.width);
  const H = given(s.height);
  const scope: Style = { position: "absolute", inset: "0" };
  const box: Style = {};
  // Inside calc() a length needs its unit: a bare 0 there makes the whole calc() invalid (a mask at
  // the top of its frame then had no height, and showed nothing).
  const inCalc = (v: string) => (/^[+-]?(0+\.?0*|\.0+)$/.test(v.trim()) ? "0px" : v);
  if (L !== undefined) {
    box.marginLeft = L;
    if (W) box.width = W;
    else if (R !== undefined) box.width = `calc(100% - ${inCalc(L)} - ${inCalc(R)})`;
  } else if (R !== undefined) {
    if (W) Object.assign(box, { marginLeft: `calc(100% - ${inCalc(R)} - ${inCalc(W)})`, width: W });
    else box.marginRight = R;
  } else if (W) box.width = W;
  if (T !== undefined && !T.includes("%")) {
    Object.assign(box, {
      marginTop: T,
      height: H ?? (Bm !== undefined ? `calc(100% - ${inCalc(T)} - ${inCalc(Bm)})` : `calc(100% - ${inCalc(T)})`),
    });
  } else if (T !== undefined) {
    // A top in % is of the frame's height, which a margin can't say: a grid row can.
    Object.assign(scope, { display: "grid", gridTemplateRows: Bm !== undefined && !H ? `${T} 1fr ${Bm}` : `${T} ${H ?? "1fr"}` });
    box.gridRow = "2";
  } else if (Bm !== undefined) {
    Object.assign(scope, { display: "flex", flexDirection: "column", justifyContent: "flex-end" });
    Object.assign(box, { flex: "none", marginBottom: Bm, height: H ?? "auto" });
  } else box.height = H ?? "100%";

  // Its look.
  interface Layer {
    image: string;
    size: string;
    position: string;
    repeat: string;
    composite: "add" | "intersect";
  }
  const layers: Layer[] = [];
  const whole = (image: string): Layer => ({ image, size: "100% 100%", position: "0% 0%", repeat: "no-repeat", composite: "add" });
  const NOTHING = "linear-gradient(transparent, transparent)";
  const corners = n.type === "frame" || n.type === "image" || n.type === "video" || n.type === "svg" ? cornersOf(s) : undefined;
  let clip = corners ? `inset(0 round ${corners})` : undefined;
  const map = (v: string) => (opts.src && v.includes("url(") ? mapCssUrls(v, opts.src) : v);
  if (type === "vector" && n.type !== "svg" && n.type !== "text") {
    // Its outline, corners and all; what it's filled with doesn't count.
    clip ??= "inset(0)";
  } else if (n.type === "frame") {
    const { fills, color } = fillsOfStyle(s);
    for (const f of fills) layers.push({ ...f, image: map(f.image), composite: "add" });
    if (color) layers.push(whole(`linear-gradient(${color}, ${color})`));
    if (!layers.length) layers.push(whole(NOTHING));
  } else if (n.type === "image" || n.type === "video") {
    const src = n.type === "video" ? n.poster : n.src;
    layers.push(src ? { image: cssUrl(opts.src ? opts.src(src) : src), size: FITS[s.objectFit ?? "fill"] ?? "100% 100%", position: s.objectPosition ?? "50% 50%", repeat: "no-repeat", composite: "add" } : whole(NOTHING));
  } else if (n.type === "svg") {
    const svg = vectorMaskSvg(board, id, type);
    layers.push(whole(svg ? cssUrl(svgDataUrl(svg)) : NOTHING));
  } else if (n.type === "text") {
    layers.push(whole(cssUrl(svgDataUrl(textMaskSvg(board, id, type)))));
  } else layers.push(whole(NOTHING));
  // Its opacity, over all of it.
  const op = s.opacity?.trim();
  if (layers.length && type !== "vector" && op && op !== "1" && op !== "100%") {
    const c = `rgb(255 255 255 / ${op})`;
    layers.unshift({ ...whole(`linear-gradient(${c}, ${c})`), composite: "intersect" });
  }
  if (layers.length) {
    const list = (k: keyof Layer) => layers.map((l) => l[k]).join(", ");
    const mode = type === "luminance" ? "luminance" : "alpha";
    Object.assign(box, {
      webkitMaskImage: list("image"),
      webkitMaskSize: list("size"),
      webkitMaskPosition: list("position"),
      webkitMaskRepeat: list("repeat"),
      webkitMaskComposite: layers.map((l) => (l.composite === "intersect" ? "source-in" : "source-over")).join(", "),
      maskImage: list("image"),
      maskSize: list("size"),
      maskPosition: list("position"),
      maskRepeat: list("repeat"),
      maskMode: layers.map(() => mode).join(", "),
      maskComposite: list("composite"),
    });
  }
  if (clip) Object.assign(box, { webkitClipPath: clip, clipPath: clip });
  return { scope, box };
}

/** How board_read describes a mask. */
function maskWords(board: Board, id: string): string {
  const n = board.nodes[id];
  const on = maskedBy(board, id);
  const bits = [`mask (${n.mask}) of ${on.length} layer${on.length === 1 ? "" : "s"} above it`];
  if (n.hidden) bits.push("hidden, so they're shown whole");
  const p = n.parent ? board.nodes[n.parent] : undefined;
  if (!p || p.type !== "frame") bits.push("not at work: a mask works inside a frame");
  else if (inFlow(board, id)) bits.push("in its frame's flex or grid flow, so its place isn't known from its CSS: give it position absolute with left and top, or make a mask group");
  return bits.join(", ");
}

// ----- HTML in

/** A layer written with data-mask (as boards write masks out) is a mask; the hiding its HTML had goes. */
function maskFromHtml(n: BoardNode, el: HEl): string {
  const v = el.attrs["data-mask"];
  if (v === undefined) return n.id;
  n.mask = isMaskType(v) ? v : "alpha";
  if (n.style.visibility === "hidden") delete n.style.visibility;
  return n.id;
}

const CSS_MASK_KEYS = ["mask", "maskImage", "maskSize", "maskPosition", "maskRepeat", "maskMode", "maskOrigin", "maskClip", "maskComposite", "maskType", "webkitMask", "webkitMaskImage", "webkitMaskSize", "webkitMaskPosition", "webkitMaskRepeat", "webkitMaskOrigin", "webkitMaskClip", "webkitMaskComposite", "webkitMaskSourceType"];

/**
 * A frame with a CSS mask (mask-image: a gradient or a picture) over layers it places by hand
 * becomes a mask group: the mask a layer of its own, under them. A mask over flowing layers stays
 * CSS (it draws the same; a mask layer needs the layers it masks placed by hand), as does one that
 * says more than a mask layer can (several images, composites, repeats, odd sizes).
 */
function importCssMask(nodes: Record<string, BoardNode>, id: string) {
  const f = nodes[id];
  const s = f.style;
  const image = s.maskImage ?? s.webkitMaskImage;
  if (!image || s.mask || s.webkitMask || s.maskComposite || s.webkitMaskComposite) return;
  const kids = (f.children ?? []).map((k) => nodes[k]).filter(Boolean);
  if (!kids.length || kids.some((k) => k.style.position !== "absolute" || k.mask)) return;
  const one = splitList(image);
  if (one.length !== 1) return;
  const size = (s.maskSize ?? s.webkitMaskSize ?? "auto").trim();
  const position = (s.maskPosition ?? s.webkitMaskPosition ?? "").trim();
  const repeat = (s.maskRepeat ?? s.webkitMaskRepeat ?? "").trim();
  const url = /^url\(\s*(['"]?)(.*?)\1\s*\)$/i.exec(one[0]);
  const gradient = /^(repeating-)?(linear|radial|conic)-gradient\(/i.test(one[0]);
  if (!url && !gradient) return;
  const fit = ({ auto: "fill", "100% 100%": "fill", cover: "cover", contain: "contain" } as Record<string, string>)[size];
  if (url ? !fit : size !== "auto" && size !== "100% 100%") return;
  if (gradient && position && !/^(0(px|%)? 0(px|%)?|center|50% 50%|left top|top left)$/.test(position)) return;
  if (url && repeat && repeat !== "no-repeat") return;
  const type: MaskType = /luminance/i.test(s.maskMode ?? s.webkitMaskSourceType ?? "") ? "luminance" : "alpha";
  const mid = newId();
  const place = { position: "absolute", left: "0px", top: "0px", width: "100%", height: "100%" };
  nodes[mid] = url
    ? { id: mid, type: "image", name: "Mask", parent: id, mask: type, src: url[2], style: { ...place, objectFit: fit!, ...(position ? { objectPosition: position } : {}) } }
    : { id: mid, type: "frame", name: "Mask", parent: id, mask: type, style: { ...place, backgroundImage: one[0] }, children: [] };
  f.children = [mid, ...(f.children ?? [])];
  for (const k of CSS_MASK_KEYS) delete s[k];
  if (!s.position) s.position = "relative";
}

// ----- Making and removing masks

function maskRefusal(board: Board, id: string): string | undefined {
  const n = board.nodes[id];
  if (!n) return `There's no layer ${id}.`;
  if (n.type === "vector") return `${n.name} is part of a vector: SVG has its own masks. Use the whole vector layer as the mask instead.`;
  if (!n.parent) return `${n.name} is on the page: a mask works inside a frame. Select it with the layers it should mask and use "Mask with selection" to put them in a mask group.`;
  return undefined;
}

/** Where a flex or grid layout puts an item: its cell, alignment, order, margins and flex sizing. */
const LAYOUT_PLACE = ["gridArea", "gridRow", "gridColumn", "gridRowStart", "gridRowEnd", "gridColumnStart", "gridColumnEnd", "justifySelf", "alignSelf", "placeSelf", "order", "margin", "marginTop", "marginRight", "marginBottom", "marginLeft", "flex", "flexGrow", "flexShrink", "flexBasis"];

/** A layer's box in its frame (left, top, width, height) as its CSS gives it, in px where it can tell. */
function boxFromStyle(n: BoardNode): Box {
  return { x: pxValue(n.style.left) ?? 0, y: pxValue(n.style.top) ?? 0, width: pxValue(n.style.width) ?? 100, height: pxValue(n.style.height) ?? 100 };
}

/**
 * Steps that make a layer a mask of the layers above it in its frame (or change its kind), or an
 * ordinary layer again (null). One placed by its frame's flex or grid layout goes into a mask group
 * of its own first, since a mask is placed by hand. `boxes` are layers' boxes in their frames as
 * drawn (the Studio measures them); without them their CSS says.
 */
export function maskOps(board: Board, id: string, type: MaskType | null, boxes: Record<string, Box> = {}): { ops: Op[]; group?: string } {
  if (type === null) return { ops: board.nodes[id]?.mask ? [{ op: "set", id, mask: null }] : [] };
  const why = maskRefusal(board, id);
  if (why) throw new OpError(why);
  const n = board.nodes[id];
  if (inFlow(board, id)) return maskGroupOps(board, [id], type, boxes);
  const ops: Op[] = [{ op: "set", id, mask: type }];
  // Its box must be in its CSS: one the flow placed (in a frame laid out by hand) is placed where it is now.
  const b = boxes[id];
  if (b && n.style.position !== "absolute" && n.style.position !== "fixed") ops.push({ op: "set", id, style: { position: "absolute", left: `${round(b.x)}px`, top: `${round(b.y)}px` } });
  return { ops };
}

/**
 * Steps that put layers side by side in one frame into a new "Mask group" frame, as Figma's "Use as
 * mask" does with several layers: the one at the back is the mask of the rest. The group is the
 * mask's box (what shows), placed where the mask was: in a flex or grid frame, as one item of the
 * layout. Inside it every layer is placed by hand where it was.
 */
export function maskGroupOps(board: Board, ids: string[], type: MaskType, boxes: Record<string, Box> = {}): { ops: Op[]; group: string } {
  const list = [...new Set(ids)].filter((x) => board.nodes[x]);
  if (!list.length) throw new OpError("Pick the layers to mask.");
  const parent = board.nodes[list[0]].parent;
  if (list.some((x) => board.nodes[x].parent !== parent)) throw new OpError("Pick layers side by side in one frame: the one at the back masks the rest.");
  for (const x of list) if (board.nodes[x].type === "vector") throw new OpError(maskRefusal(board, x)!);
  const sibs = siblingsOf(board, list[0]);
  const ordered = sibs.filter((x) => list.includes(x));
  const mask = ordered[0];
  const box = (x: string) => boxes[x] ?? boxFromStyle(board.nodes[x]);
  const mb = box(mask);
  const gid = newId();
  const p = parent ? board.nodes[parent] : null;
  const flowing = Boolean(p && (isFlex(p) || isGrid(p)) && inFlow(board, mask));
  const size = { width: `${round(mb.width)}px`, height: `${round(mb.height)}px` };
  // In a layout, the group takes the mask's place in it: its grid cell, its alignment, its order.
  const placed: Style = {};
  if (flowing) for (const k of LAYOUT_PLACE) if (board.nodes[mask].style[k] !== undefined) placed[k] = board.nodes[mask].style[k];
  const style: Style = flowing ? { position: "relative", flexShrink: "0", ...placed, ...size } : parent ? { position: "absolute", left: `${round(mb.x)}px`, top: `${round(mb.y)}px`, ...size } : { left: `${round(mb.x)}px`, top: `${round(mb.y)}px`, ...size };
  const page = parent ? undefined : pageOf(board, mask)?.id;
  const ops: Op[] = [{ op: "add", nodes: { [gid]: { id: gid, type: "frame", name: "Mask group", parent, style, children: [] } }, ids: [gid], parent, page, index: sibs.indexOf(mask) }];
  ordered.forEach((x, k) => {
    const b = box(x);
    ops.push({ op: "move", id: x, parent: gid, index: k });
    const unplace = Object.fromEntries(LAYOUT_PLACE.map((k) => [k, null]));
    ops.push({ op: "set", id: x, style: { ...unplace, position: "absolute", left: `${round(b.x - mb.x)}px`, top: `${round(b.y - mb.y)}px`, right: null, bottom: null, inset: null, ...(x === mask ? size : {}) } });
  });
  ops.push({ op: "set", id: mask, mask: type });
  return { ops, group: gid };
}

// ----- Fonts for text masks

type Fetcher = (url: string, init?: { headers?: Record<string, string> }) => Promise<{ ok: boolean; text(): Promise<string>; arrayBuffer(): Promise<ArrayBuffer> }>;
const FACE_RE = /@font-face\s*{[^}]*}/g;
const GOOGLE_UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";
const loadingFonts = new Map<string, Promise<void>>();

/** Whether a @font-face's unicode-range covers any of these characters (no range: it covers them all). */
function coversAny(face: string, chars: Set<number>): boolean {
  const m = /unicode-range:\s*([^;}]+)/i.exec(face);
  if (!m) return true;
  return m[1].split(",").some((r) => {
    const [a, b] = r.trim().replace(/^U\+/i, "").split("-");
    const lo = parseInt(a.replace(/\?/g, "0"), 16);
    const hi = b ? parseInt(b, 16) : parseInt(a.replace(/\?/g, "F"), 16);
    return [...chars].some((c) => c >= lo && c <= hi);
  });
}

/**
 * The web fonts (Google Fonts) a board's text masks use, fetched and put in MASK_FONTS with the font
 * files inside, so the pictures of their words use them. The Mac's own fonts need nothing. A font
 * that can't be had (offline, a name Google doesn't know) draws in the next font of its list.
 * Resolves true when it added any. `node`: asked from the engine (which says it's a browser, to be
 * given woff2 files).
 */
export async function loadMaskFonts(board: Board, fetcher: Fetcher = globalThis.fetch as unknown as Fetcher, opts: { node?: boolean } = {}): Promise<boolean> {
  const want = new Map<string, { weights: Set<string>; chars: Set<number> }>();
  for (const n of Object.values(board.nodes)) {
    if (n.type !== "text" || !n.mask || !n.parent) continue;
    let family = familyOf(n.style);
    let weight = n.style.fontWeight ?? (n.style.font ? /\b(bold|[1-9]00)\b/i.exec(n.style.font)?.[1] : undefined);
    for (const a of ancestors(board, n.id)) {
      family ??= familyOf(board.nodes[a]?.style);
      weight ??= board.nodes[a]?.style.fontWeight;
    }
    const words = plainText(n.text);
    const names = [...familyNames(resolveTokens(family ?? "Inter", board.tokens)), ...wordFonts(n.text).flatMap((w) => familyNames(resolveTokens(w.family ?? "", board.tokens)))];
    for (const name of names) {
      if (GENERIC_FONTS.has(name.toLowerCase()) || name.startsWith("-") || MASK_FONTS.has(name.toLowerCase())) continue;
      const w = want.get(name) ?? { weights: new Set(["400"]), chars: new Set<number>() };
      const fw = resolveTokens(weight ?? "400", board.tokens).trim();
      w.weights.add(fw === "bold" ? "700" : /^\d{3}$/.test(fw) ? fw : "400");
      for (const m of (n.text ?? "").matchAll(/font-weight:\s*(\d{3}|bold)/gi)) w.weights.add(m[1] === "bold" ? "700" : m[1]);
      if (/<(b|strong)\b/i.test(n.text ?? "")) w.weights.add("700");
      for (const ch of words) w.chars.add(ch.codePointAt(0)!);
      want.set(name, w);
    }
  }
  if (!want.size || typeof fetcher !== "function") return false;
  let added = false;
  const b64 = (buf: ArrayBuffer) => {
    const bytes = new Uint8Array(buf);
    let s = "";
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(s);
  };
  await Promise.all(
    [...want].map(([name, w]) => {
      const key = name.toLowerCase();
      const known = loadingFonts.get(key);
      if (known) return known;
      const job = (async () => {
        try {
          const weights = [...w.weights].sort();
          const fam = encodeURIComponent(name).replace(/%20/g, "+");
          const fetchOpts = opts.node ? { headers: { "User-Agent": GOOGLE_UA } } : undefined;
          let res = await fetcher(`https://fonts.googleapis.com/css2?family=${fam}:ital,wght@${[0, 1].flatMap((i) => weights.map((x) => `${i},${x}`)).join(";")}&display=block`, fetchOpts);
          if (!res.ok && (res as { status?: number }).status === 400) res = await fetcher(`https://fonts.googleapis.com/css2?family=${fam}:wght@${weights.join(";")}&display=block`, fetchOpts);
          if (!res.ok) return;
          const css = await res.text();
          const faces = (css.match(FACE_RE) ?? []).filter((f) => coversAny(f, w.chars.size ? w.chars : new Set([65])));
          const out: string[] = [];
          for (const face of faces) {
            const src = /url\(\s*(['"]?)(https:[^'")]+)\1\s*\)(?:\s*format\(\s*['"]?([\w-]+)['"]?\s*\))?/i.exec(face);
            if (!src) continue;
            const file = await fetcher(src[2]);
            if (!file.ok) continue;
            const format = src[3] ?? (/\.woff2(\?|$)/.test(src[2]) ? "woff2" : /\.woff(\?|$)/.test(src[2]) ? "woff" : "truetype");
            const mime = format === "woff2" ? "font/woff2" : format === "woff" ? "font/woff" : "font/ttf";
            out.push(face.replace(/src:[^;}]+/i, `src:url(data:${mime};base64,${b64(await file.arrayBuffer())}) format("${format}")`));
          }
          if (out.length) {
            MASK_FONTS.set(key, out.join(""));
            added = true;
          }
        } catch {
          // Offline, or a font Google doesn't have: the words draw in the next font of their list.
        }
      })();
      loadingFonts.set(key, job);
      return job;
    }),
  );
  if (added) for (const fn of maskFontListeners) fn();
  return added;
}

// ---------------------------------------------------------------------------------------------
// Shaders: layers drawn live by the graphics card. The model (presets, parameters, HTML attributes)
// is in shaders.ts and the drawing in the Studio's board-shader-runtime.js; here is what needs a
// board: a frame's shader read from HTML, and the board's own presets.

const SHADER_SCRIPT = /^(x-shader\/x-fragment|x-shader\/fragment|x-shader|text\/x-glsl|x-glsl|glsl)$/i;
const isShaderScript = (c: HNode): c is HEl => typeof c !== "string" && c.tag === "script" && SHADER_SCRIPT.test((c.attrs.type ?? "").trim());

/** Whether an element has a shader: data-shader on it, or a canvas holding shader code. */
function isShaderElement(el: HEl): boolean {
  return el.attrs["data-shader"] !== undefined || (el.tag === "canvas" && el.children.some(isShaderScript));
}

/** A shader element's own layers: what's in it, less the canvas it's drawn on and its code. */
const shaderInner = (el: HEl): HNode[] => el.children.filter((c) => typeof c === "string" || (!isShaderScript(c) && !((c as HEl).tag === "canvas" && !isShaderElement(c as HEl))));

/** The shader an element has, from its attributes and the code in a <script> inside it. */
function shaderOf(el: HEl, warnings: string[]): ShaderSpec {
  const script = el.children.find(isShaderScript);
  const code = script ? script.children.filter((c): c is string => typeof c === "string").join("") : undefined;
  return shaderFromAttrs(el.attrs, code, warnings);
}

const shaderName = (el: HEl, shader: ShaderSpec) => (el.attrs["data-name"] || el.attrs["aria-label"] || el.attrs.title || presetOf(shader.preset)?.name || shader.preset || "Shader").slice(0, 60);

/** A frame with a shader and nothing else in it, from HTML: a size when nothing gives it one (a div would be 0 high). */
function shaderLayer(el: HEl, parent: string | null, style: Style, warnings: string[]): Omit<BoardNode, "id"> {
  const shader = shaderOf(el, warnings);
  // A canvas's own width and height attributes count, as an image's do.
  for (const k of ["width", "height"] as const) if (!style[k] && pxValue(el.attrs[k]) !== undefined) style[k] = `${pxValue(el.attrs[k])}px`;
  const has = (k: string) => style[k] !== undefined && style[k] !== "auto";
  if (!has("height") && !has("inset") && !(has("top") && has("bottom")) && !has("aspectRatio") && !has("flex") && !has("flexGrow")) {
    const w = pxValue(style.width);
    style.height = `${w ? Math.round(w * 0.75) : 300}px`;
  }
  if (!has("width") && !has("inset") && !(has("left") && has("right")) && (style.position === "absolute" || parent === null)) style.width = "400px";
  return { type: "frame", name: shaderName(el, shader), parent, style, children: [], shader };
}

/**
 * A board as an older Screenshotter kept it, brought up to date: a shader was a layer of its own
 * (type "shader"), and is now a frame's fill, so each becomes a frame with its shader. In place.
 */
export function upgradeBoard(b: Board): Board {
  for (const n of Object.values(b.nodes) as Array<Omit<BoardNode, "type"> & { type: string }>) {
    if (n.type !== "shader") continue;
    n.type = "frame";
    n.children ??= [];
  }
  return b;
}

/** Save, change or remove one of the board's own shader presets (on the board being changed); returns the step that undoes it. */
function shaderPresetStep(board: Board, op: Extract<Op, { op: "shaderPreset" }>): Op[] {
  const name = shaderPresetName(op.name);
  if (!name || name === CUSTOM_SHADER) throw new OpError(`"${op.name}" can't be a shader preset's name: use letters, digits and -.`);
  const list = (board.shaders ?? []).slice();
  const i = list.findIndex((s) => s.name === name);
  if (op.code !== null && i < 0 && presetOf(name)) throw new OpError(`"${name}" is one of the built-in shader presets: give yours another name.`);
  const undo: Op[] = [i >= 0 ? { op: "shaderPreset", name, code: list[i].code, index: i, libraryId: list[i].libraryId ?? null } : { op: "shaderPreset", name, code: null }];
  if (op.code === null) {
    if (i >= 0) list.splice(i, 1);
  } else {
    const code = cleanShaderCode(op.code);
    if (!code.trim()) throw new OpError("A shader preset needs its code.");
    const nextLib = op.libraryId === undefined ? undefined : op.libraryId || undefined;
    const entry: BoardShader = nextLib ? { name, code, libraryId: nextLib } : { name, code };
    if (i >= 0) list[i] = entry;
    else list.splice(Math.max(0, Math.min(list.length, op.index ?? list.length)), 0, entry);
  }
  if (list.length) board.shaders = list;
  else delete board.shaders;
  return undo;
}

/** The frames whose shader is one of the board's own presets. */
export const shaderUsers = (board: Board, name: string) => Object.values(board.nodes).filter((n) => n.shader?.preset === name).map((n) => n.id);

/**
 * Steps that save a frame's shader code as one of the board's own presets and make the frame use it
 * (keeping its code too, so it still draws if the preset is removed).
 */
export function saveShaderPresetOps(board: Board, id: string, name: string): Op[] {
  const n = board.nodes[id];
  if (!n?.shader) throw new OpError("Only a frame with a shader can save it as a shader preset.");
  const code = shaderCode(n.shader, board.shaders);
  if (!code) throw new OpError(`${n.name} has no shader code to save.`);
  const slug = shaderPresetName(name);
  return [
    { op: "shaderPreset", name: slug, code },
    { op: "set", id, shader: { ...n.shader, preset: slug, code } },
  ];
}

// ---------------------------------------------------------------------------------------------
// Design Systems (Libraries): publish any board once, enable across personal & team boards,
// place linked components & variants, diff updates, and apply safe override-preserving updates.

function fnvHash(str: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + (i & 255);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(36)}-${(h2 >>> 0).toString(36)}`;
}

/** Package every publishable top-level component and component set on a board into self-contained subtrees. */
function extractLibraryComponents(board: Board): LibraryComponent[] {
  const libId = board.id;
  const tops: BoardNode[] = [];
  const walk = (id: string) => {
    const n = board.nodes[id];
    if (!n || n.instanceOf) return;
    const isTopSet = Boolean(n.isComponentSet && variantsOf(board, n.id).length > 0);
    const isTopComp = Boolean(n.isComponent && !componentSetOf(board, n.id));
    if (isTopSet || isTopComp) {
      tops.push(n);
      return;
    }
    for (const c of n.children ?? []) walk(c);
  };
  for (const p of board.pages) for (const id of p.children) walk(id);

  const out: LibraryComponent[] = [];
  for (const top of tops) {
    const refId = libraryNodeId(libId, top.id);
    const nodes: Record<string, BoardNode> = {};
    const idMap: Record<string, string> = {};
    const copySub = (origId: string, parentRef: string | null, depth: number) => {
      const src = board.nodes[origId];
      if (!src) return;
      const mapped = libraryNodeId(libId, origId);
      idMap[origId] = mapped;
      const isRoot = depth === 0;
      const isVariantChild = depth === 1 && Boolean(top.isComponentSet && src.isComponent);
      const style: Style = { ...src.style };
      if (isRoot || isVariantChild) {
        for (const k of PLACEMENT) delete style[k];
      }
      const clean: BoardNode = {
        ...src,
        id: mapped,
        parent: parentRef,
        style,
        ...(src.children ? { children: [] } : {}),
        ...(src.attrs ? { attrs: { ...src.attrs } } : {}),
      };
      // Strip nested instance links inside published component internals so every packaged component is cycle-free and self-contained.
      delete clean.instanceOf;
      delete clean.master;
      delete clean.overrides;
      if (!isRoot && !isVariantChild) {
        delete clean.isComponent;
        delete clean.isComponentSet;
        delete clean.variantProps;
        delete clean.variantOrder;
      }
      nodes[mapped] = clean;
      if (src.children?.length) {
        const kids: string[] = [];
        for (const c of src.children) {
          if (!board.nodes[c]) continue;
          if (top.isComponentSet && depth === 0 && !board.nodes[c].isComponent) continue;
          copySub(c, mapped, depth + 1);
          kids.push(libraryNodeId(libId, c));
        }
        clean.children = kids;
      }
    };
    copySub(top.id, null, 0);
    for (const nd of Object.values(nodes)) {
      if (nd.interactions?.length) nd.interactions = remapInteractions(nd.interactions, idMap);
    }
    const isSet = Boolean(top.isComponentSet);
    const vars = isSet ? variantsOf(board, top.id) : [top];
    const face = vars[0] ?? top;
    const props = isSet ? variantPropertiesOf(board, top.id).map((p) => ({ name: p.name, values: p.values })) : undefined;
    out.push({
      id: top.id,
      refId,
      name: top.name,
      isSet,
      variantCount: vars.length,
      ...(props?.length ? { properties: props } : {}),
      ...(pxValue(face.style.width) !== undefined ? { width: Math.round(pxValue(face.style.width)!) } : {}),
      ...(pxValue(face.style.height) !== undefined ? { height: Math.round(pxValue(face.style.height)!) } : {}),
      nodes,
    });
  }
  return out;
}

const libHashCache = new WeakMap<
  Record<string, BoardNode>,
  { name: string; tokens: BoardToken[]; fonts: BoardFont[] | undefined; shaders: BoardShader[] | undefined; hash: string }
>();

/** Deterministic content hash of everything a board would publish as a Design System (detects unpublished edits). */
export function libraryContentHash(board: Board): string {
  const hit = libHashCache.get(board.nodes);
  if (hit && hit.name === board.name && hit.tokens === board.tokens && hit.fonts === board.fonts && hit.shaders === board.shaders) {
    return hit.hash;
  }
  const tokens = board.tokens.map((t) => ({ name: t.name, value: t.value }));
  const fonts = (board.fonts ?? []).map((f) => ({ family: f.family, weight: f.weight ?? "", style: f.style ?? "", stretch: f.stretch ?? "", src: f.src, unicodeRange: f.unicodeRange ?? "" }));
  const shaders = (board.shaders ?? []).map((s) => ({ name: s.name, code: s.code }));
  const components = extractLibraryComponents(board);
  const hash = fnvHash(JSON.stringify({ name: board.name, tokens, fonts, shaders, components }));
  libHashCache.set(board.nodes, { name: board.name, tokens: board.tokens, fonts: board.fonts, shaders: board.shaders, hash });
  return hash;
}

/** Build a complete, self-contained published LibraryPackage from a board. */
export function packageBoardLibrary(
  board: Board,
  opts: {
    version: number;
    scope: "personal" | "team";
    teamId?: string;
    teamName?: string;
    isDefault?: boolean;
    publishedBy?: string;
    publishedAt?: string;
  },
): LibraryPackage {
  const tokens: BoardToken[] = board.tokens.map((t) => ({ name: t.name, value: t.value }));
  const fonts: BoardFont[] = (board.fonts ?? []).map(({ libraryId: _l, ...rest }) => ({ ...rest }));
  const shaders: BoardShader[] = (board.shaders ?? []).map((s) => ({ name: s.name, code: s.code }));
  const components = extractLibraryComponents(board);
  const hash = fnvHash(JSON.stringify({ name: board.name, tokens, fonts, shaders, components }));
  return {
    id: board.id,
    name: board.name,
    version: opts.version,
    publishedAt: opts.publishedAt ?? new Date().toISOString(),
    ...(opts.publishedBy ? { publishedBy: opts.publishedBy } : {}),
    scope: opts.scope,
    ...(opts.teamId ? { teamId: opts.teamId } : {}),
    ...(opts.teamName ? { teamName: opts.teamName } : {}),
    ...(opts.isDefault ? { isDefault: true } : {}),
    hash,
    tokens,
    fonts,
    shaders,
    components,
  };
}

/** Lightweight summary of a published LibraryPackage (safe for listing without large component subtrees). */
export function summarizeLibraryPackage(pkg: LibraryPackage): LibrarySummary {
  return {
    id: pkg.id,
    name: pkg.name,
    version: pkg.version,
    publishedAt: pkg.publishedAt,
    scope: pkg.scope,
    ...(pkg.teamId ? { teamId: pkg.teamId } : {}),
    ...(pkg.teamName ? { teamName: pkg.teamName } : {}),
    ...(pkg.isDefault ? { isDefault: true } : {}),
    hash: pkg.hash,
    tokenCount: pkg.tokens.length,
    fontCount: pkg.fonts.length,
    shaderCount: pkg.shaders.length,
    componentCount: pkg.components.length,
    componentNames: pkg.components.map((c) => c.name).slice(0, 40),
  };
}

/** Find all placed instance root IDs on `board` whose `instanceOf` comes from `libraryId`. */
export function libraryInstancesOf(board: Board, libraryId: string): string[] {
  const prefix = `${LIBRARY_NODE_PREFIX}${libraryId}:`;
  const out: string[] = [];
  for (const n of Object.values(board.nodes)) {
    if (n.instanceOf?.startsWith(prefix)) out.push(n.id);
  }
  return out;
}

/** Collect every CSS variable name referenced anywhere in `board.nodes` (plus transitive token refs). */
function usedTokenNamesOnBoard(board: Board, ignoreTokenNames?: Set<string>): Set<string> {
  const used = new Set<string>();
  const addFrom = (s: string | undefined) => {
    if (s && s.includes("var(")) for (const name of varNamesIn(s)) used.add(name);
  };
  for (const n of Object.values(board.nodes)) {
    for (const v of Object.values(n.style)) addFrom(v);
    for (const name of nonStyleVarRefs(n)) used.add(name);
  }
  const byName = new Map(board.tokens.map((t) => [t.name, t.value]));
  const queue = [...used];
  while (queue.length) {
    const cur = queue.pop()!;
    if (ignoreTokenNames?.has(cur)) continue;
    const val = byName.get(cur);
    if (!val || !val.includes("var(")) continue;
    for (const dep of varNamesIn(val)) {
      if (!used.has(dep)) {
        used.add(dep);
        queue.push(dep);
      }
    }
  }
  return used;
}

/** Ops to enable a published Design System on `board` (attaches link, non-conflicting tokens, fonts & shaders). */
export function enableLibraryOps(board: Board, pkg: LibraryPackage): Op[] {
  if (pkg.id === board.id) return [];
  const ops: Op[] = [
    {
      op: "libraryLink",
      id: pkg.id,
      link: {
        id: pkg.id,
        name: pkg.name,
        version: pkg.version,
        scope: pkg.scope,
        ...(pkg.teamId ? { teamId: pkg.teamId } : {}),
        syncedAt: new Date().toISOString(),
      },
    },
  ];
  const existingTokens = new Map(board.tokens.map((t) => [t.name, t]));
  for (const t of pkg.tokens) {
    const cur = existingTokens.get(t.name);
    if (!cur) {
      ops.push({ op: "token", name: t.name, value: t.value, libraryId: pkg.id });
    } else if (cur.libraryId === pkg.id && cur.value !== t.value) {
      ops.push({ op: "token", name: t.name, value: t.value, libraryId: pkg.id });
    }
  }
  const existingFonts = new Set((board.fonts ?? []).map(fontKey));
  for (const f of pkg.fonts) {
    if (!existingFonts.has(fontKey(f))) {
      ops.push({ op: "font", font: { ...f, libraryId: pkg.id } });
    }
  }
  const existingShaders = new Set((board.shaders ?? []).map((s) => s.name));
  for (const s of pkg.shaders) {
    if (!existingShaders.has(s.name) && !presetOf(s.name)) {
      ops.push({ op: "shaderPreset", name: s.name, code: s.code, libraryId: pkg.id });
    }
  }
  return ops;
}

/** Find a LibraryComponent in `pkg` by original ID, prefixed refId, variant ID, or name. */
export function findLibraryComponent(pkg: LibraryPackage, ref: string): LibraryComponent | undefined {
  const exact = pkg.components.find((c) => c.refId === ref || c.id === ref || Boolean(c.nodes[ref]));
  if (exact) return exact;
  const low = ref.trim().toLowerCase();
  return pkg.components.find((c) => c.name.trim().toLowerCase() === low);
}

/**
 * Ops to place a copy of a component (or specific variant) from a Design System onto `board`.
 * Lazily caches the component's definition into `board.libraryNodes` in the same undoable batch.
 */
export function placeLibraryComponentOps(
  board: Board,
  pkg: LibraryPackage,
  compRefOrId: string,
  parent: string | null,
  opts: { page?: string; index?: number; variantId?: string; spot?: { left: number; top: number } } = {},
): { id: string; ops: Op[] } {
  const comp = findLibraryComponent(pkg, compRefOrId);
  if (!comp) throw new OpError(`Component "${compRefOrId}" isn't in the "${pkg.name}" Design System.`);
  const ops: Op[] = [];
  if (!board.libraries?.some((l) => l.id === pkg.id)) {
    ops.push(...enableLibraryOps(board, pkg));
  }
  // Cache/refresh only this component's nodes in board.libraryNodes.
  const nodesPatch: Record<string, BoardNode> = {};
  for (const [k, v] of Object.entries(comp.nodes)) {
    if (JSON.stringify(board.libraryNodes?.[k] ?? null) !== JSON.stringify(v)) {
      nodesPatch[k] = structuredClone(v);
    }
  }
  if (Object.keys(nodesPatch).length) ops.push({ op: "libraryNodes", nodes: nodesPatch });
  const sim = ops.length ? applyOps(board, ops).board : board;
  const targetRef = opts.variantId
    ? (comp.nodes[opts.variantId] ? opts.variantId : comp.nodes[libraryNodeId(pkg.id, opts.variantId)] ? libraryNodeId(pkg.id, opts.variantId) : comp.refId)
    : comp.refId;
  const tree = instanceTree(sim, targetRef, parent);
  if (opts.spot) {
    Object.assign(tree.nodes[tree.id].style, {
      left: `${Math.round(opts.spot.left)}px`,
      top: `${Math.round(opts.spot.top)}px`,
    });
  }
  ops.push({
    op: "add",
    nodes: tree.nodes,
    ids: [tree.id],
    parent,
    page: parent ? undefined : opts.page ?? sim.pages[0]?.id,
    index: opts.index,
  });
  return { id: tree.id, ops };
}

/** Compute what changed between `board`'s current synced library state and a newer `LibraryPackage`. */
export function diffLibraryUpdate(board: Board, pkg: LibraryPackage): LibraryUpdateDiff {
  const link = board.libraries?.find((l) => l.id === pkg.id);
  const fromVersion = link?.version ?? 0;

  const boardTokens = new Map(board.tokens.map((t) => [t.name, t]));
  const pkgTokens = new Map(pkg.tokens.map((t) => [t.name, t]));
  const tokensAdded: BoardToken[] = [];
  const tokensUpdated: Array<{ name: string; from: string; to: string }> = [];
  const tokensRemoved: string[] = [];
  for (const t of pkg.tokens) {
    const cur = boardTokens.get(t.name);
    if (!cur) tokensAdded.push(t);
    else if (cur.libraryId === pkg.id && cur.value !== t.value) tokensUpdated.push({ name: t.name, from: cur.value, to: t.value });
  }
  for (const t of board.tokens) {
    if (t.libraryId === pkg.id && !pkgTokens.has(t.name)) tokensRemoved.push(t.name);
  }

  const curFonts = new Map((board.fonts ?? []).map((f) => [fontKey(f), f]));
  const pkgFonts = new Map(pkg.fonts.map((f) => [fontKey(f), f]));
  const fontsAdded: BoardFont[] = [];
  const fontsRemoved: BoardFont[] = [];
  for (const [k, f] of pkgFonts) if (!curFonts.has(k)) fontsAdded.push(f);
  for (const [k, f] of curFonts) if (f.libraryId === pkg.id && !pkgFonts.has(k)) fontsRemoved.push(f);

  const curShaders = new Map((board.shaders ?? []).map((s) => [s.name, s]));
  const pkgShaders = new Map(pkg.shaders.map((s) => [s.name, s]));
  const shadersAdded: string[] = [];
  const shadersUpdated: string[] = [];
  const shadersRemoved: string[] = [];
  for (const [name, s] of pkgShaders) {
    const cur = curShaders.get(name);
    if (!cur && !presetOf(name)) shadersAdded.push(name);
    else if (cur?.libraryId === pkg.id && cur.code !== s.code) shadersUpdated.push(name);
  }
  for (const [name, s] of curShaders) {
    if (s.libraryId === pkg.id && !pkgShaders.has(name)) shadersRemoved.push(name);
  }

  // Group placed instances from this library by their top-level component/set refId.
  const copyCounts = new Map<string, number>();
  for (const instId of libraryInstancesOf(board, pkg.id)) {
    const inst = board.nodes[instId];
    if (!inst?.instanceOf) continue;
    const topRef = componentSetOf(board, inst.instanceOf) ?? inst.instanceOf;
    copyCounts.set(topRef, (copyCounts.get(topRef) ?? 0) + 1);
  }

  const componentsUpdated: Array<{ refId: string; name: string; copyCount: number; removed?: boolean }> = [];
  const pkgByRef = new Map(pkg.components.map((c) => [c.refId, c]));
  for (const [topRef, copyCount] of copyCounts) {
    const nextComp = pkgByRef.get(topRef);
    if (!nextComp) {
      const oldDef = board.libraryNodes?.[topRef];
      componentsUpdated.push({ refId: topRef, name: oldDef?.name ?? topRef, copyCount, removed: true });
      continue;
    }
    // Compare cached subtree for this topRef against nextComp.nodes.
    const oldSub: Record<string, BoardNode> = {};
    const collectOld = (id: string) => {
      const dn = board.libraryNodes?.[id];
      if (!dn) return;
      oldSub[id] = dn;
      for (const c of dn.children ?? []) collectOld(c);
    };
    collectOld(topRef);
    const oldKeys = Object.keys(oldSub).sort();
    const newKeys = Object.keys(nextComp.nodes).sort();
    let changed = oldKeys.length !== newKeys.length || oldKeys.some((k, i) => k !== newKeys[i]);
    if (!changed) {
      for (const k of newKeys) {
        if (JSON.stringify(oldSub[k]) !== JSON.stringify(nextComp.nodes[k])) {
          changed = true;
          break;
        }
      }
    }
    if (changed) componentsUpdated.push({ refId: topRef, name: nextComp.name, copyCount });
  }

  const hasChanges =
    fromVersion < pkg.version ||
    link?.name !== pkg.name ||
    tokensAdded.length > 0 ||
    tokensUpdated.length > 0 ||
    tokensRemoved.length > 0 ||
    fontsAdded.length > 0 ||
    fontsRemoved.length > 0 ||
    shadersAdded.length > 0 ||
    shadersUpdated.length > 0 ||
    shadersRemoved.length > 0 ||
    componentsUpdated.length > 0;

  return {
    libraryId: pkg.id,
    libraryName: pkg.name,
    fromVersion,
    toVersion: pkg.version,
    tokensAdded,
    tokensUpdated,
    tokensRemoved,
    fontsAdded,
    fontsRemoved,
    shadersAdded,
    shadersUpdated,
    shadersRemoved,
    componentsUpdated,
    hasChanges,
  };
}

/**
 * Apply an update from a newer `LibraryPackage` onto `board` as ONE atomic, undoable op batch.
 * Preserves every user override on placed copies (custom text, hidden slots, custom colors, placement)
 * and never deletes still-used tokens or removed-component instances (detaches them safely instead).
 */
export function applyLibraryUpdateOps(
  board: Board,
  pkg: LibraryPackage,
  opts: { tokens?: boolean; fonts?: boolean; shaders?: boolean; components?: string[] } = {},
): Op[] {
  const doTokens = opts.tokens !== false;
  const doFonts = opts.fonts !== false;
  const doShaders = opts.shaders !== false;
  const filterComps = opts.components ? new Set(opts.components) : null;

  const ops: Op[] = [];
  let sim = board;
  const push = (step: Op[]) => {
    if (!step.length) return;
    ops.push(...step);
    sim = applyOps(sim, step).board;
  };

  push([
    {
      op: "libraryLink",
      id: pkg.id,
      link: {
        id: pkg.id,
        name: pkg.name,
        version: pkg.version,
        scope: pkg.scope,
        ...(pkg.teamId ? { teamId: pkg.teamId } : {}),
        syncedAt: new Date().toISOString(),
      },
    },
  ]);

  if (doTokens) {
    const used = usedTokenNamesOnBoard(sim);
    const curTokens = new Map(sim.tokens.map((t) => [t.name, t]));
    const pkgTokens = new Map(pkg.tokens.map((t) => [t.name, t]));
    const tokenOps: Op[] = [];
    for (const t of pkg.tokens) {
      const cur = curTokens.get(t.name);
      if (!cur || (cur.libraryId === pkg.id && cur.value !== t.value)) {
        tokenOps.push({ op: "token", name: t.name, value: t.value, libraryId: pkg.id });
      }
    }
    for (const t of sim.tokens) {
      if (t.libraryId === pkg.id && !pkgTokens.has(t.name)) {
        if (used.has(t.name)) {
          // Keep still-used tokens as local tokens so layers never lose their color.
          tokenOps.push({ op: "token", name: t.name, value: t.value, libraryId: null });
        } else {
          tokenOps.push({ op: "token", name: t.name, value: null });
        }
      }
    }
    push(tokenOps);
  }

  if (doFonts) {
    const curFonts = new Map((sim.fonts ?? []).map((f) => [fontKey(f), f]));
    const pkgFonts = new Map(pkg.fonts.map((f) => [fontKey(f), f]));
    const fontOps: Op[] = [];
    for (const [k, f] of pkgFonts) {
      if (!curFonts.has(k)) fontOps.push({ op: "font", font: { ...f, libraryId: pkg.id } });
    }
    for (const [k, f] of curFonts) {
      if (f.libraryId === pkg.id && !pkgFonts.has(k)) fontOps.push({ op: "font", font: f, remove: true });
    }
    push(fontOps);
  }

  if (doShaders) {
    const curShaders = new Map((sim.shaders ?? []).map((s) => [s.name, s]));
    const pkgShaders = new Map(pkg.shaders.map((s) => [s.name, s]));
    const shaderOps: Op[] = [];
    for (const [name, s] of pkgShaders) {
      const cur = curShaders.get(name);
      if ((!cur && !presetOf(name)) || (cur?.libraryId === pkg.id && cur.code !== s.code)) {
        shaderOps.push({ op: "shaderPreset", name, code: s.code, libraryId: pkg.id });
      }
    }
    for (const [name, s] of curShaders) {
      if (s.libraryId === pkg.id && !pkgShaders.has(name)) {
        if (shaderUsers(sim, name).length) {
          shaderOps.push({ op: "shaderPreset", name, code: s.code, libraryId: null });
        } else {
          shaderOps.push({ op: "shaderPreset", name, code: null });
        }
      }
    }
    push(shaderOps);
  }

  // Update placed instances & their cached libraryNodes definitions.
  const preInstances = libraryInstancesOf(sim, pkg.id);
  const pkgByRef = new Map(pkg.components.map((c) => [c.refId, c]));
  const usedTopRefs = new Set<string>();
  const instTargets: Array<{ instId: string; topRef: string; oldInstOf: string }> = [];
  for (const instId of preInstances) {
    const inst = sim.nodes[instId];
    if (!inst?.instanceOf) continue;
    const topRef = componentSetOf(sim, inst.instanceOf) ?? inst.instanceOf;
    if (filterComps && !filterComps.has(topRef)) continue;
    usedTopRefs.add(topRef);
    instTargets.push({ instId, topRef, oldInstOf: inst.instanceOf });
  }

  if (usedTopRefs.size) {
    const oldSnapshot = sim;
    const nodesPatch: Record<string, BoardNode | null> = {};
    // Collect obsolete shadow nodes for each updated topRef and write new ones.
    for (const topRef of usedTopRefs) {
      const oldSubIds: string[] = [];
      const collectOld = (id: string) => {
        const dn = sim.libraryNodes?.[id];
        if (!dn) return;
        oldSubIds.push(id);
        for (const c of dn.children ?? []) collectOld(c);
      };
      collectOld(topRef);
      const nextComp = pkgByRef.get(topRef);
      if (!nextComp) {
        for (const id of oldSubIds) nodesPatch[id] = null;
      } else {
        for (const id of oldSubIds) if (!nextComp.nodes[id]) nodesPatch[id] = null;
        for (const [k, v] of Object.entries(nextComp.nodes)) nodesPatch[k] = structuredClone(v);
      }
    }
    if (Object.keys(nodesPatch).length) push([{ op: "libraryNodes", nodes: nodesPatch }]);

    for (const { instId, topRef, oldInstOf } of instTargets) {
      if (!sim.nodes[instId]?.instanceOf) continue;
      const nextComp = pkgByRef.get(topRef);
      if (!nextComp) {
        // Component was deleted from the Design System -> detach safely without deleting user layers.
        push(detachOps(sim, instId));
        continue;
      }
      let nextTarget = oldInstOf;
      if (!defNode(sim, nextTarget)?.isComponent) {
        // Variant was deleted -> fall back to default variant in set (or standalone root).
        const def = nextComp.isSet ? defaultVariantOf(sim, nextComp.refId) : defNode(sim, nextComp.refId);
        if (!def) {
          push(detachOps(sim, instId));
          continue;
        }
        nextTarget = def.id;
      }
      push(swapVariantOps(sim, instId, nextTarget, { force: true, oldBoard: oldSnapshot }));
    }
  }

  // Prune any orphaned libraryNodes from pkg.id with zero remaining instances.
  push(pruneUnusedLibraryNodesOps(sim, pkg.id));
  return ops;
}

/** Remove cached `libraryNodes` subtrees that have zero remaining instances on `board`. */
export function pruneUnusedLibraryNodesOps(board: Board, libraryId?: string): Op[] {
  if (!board.libraryNodes) return [];
  const keep = new Set<string>();
  const markSub = (id: string) => {
    if (keep.has(id)) return;
    const dn = board.libraryNodes?.[id];
    if (!dn) return;
    keep.add(id);
    for (const c of dn.children ?? []) markSub(c);
  };
  for (const n of Object.values(board.nodes)) {
    if (!n.instanceOf || !isLibraryNodeId(n.instanceOf)) continue;
    const topRef = componentSetOf(board, n.instanceOf) ?? n.instanceOf;
    markSub(topRef);
  }
  const patch: Record<string, null> = {};
  const prefix = libraryId ? `${LIBRARY_NODE_PREFIX}${libraryId}:` : LIBRARY_NODE_PREFIX;
  for (const id of Object.keys(board.libraryNodes)) {
    if (id.startsWith(prefix) && !keep.has(id)) patch[id] = null;
  }
  return Object.keys(patch).length ? [{ op: "libraryNodes", nodes: patch }] : [];
}

/**
 * Disable an external Design System on `board` safely:
 * - Removes the library link
 * - Detaches any placed copies from that library so designs stay visually intact
 * - Drops unused library tokens/fonts/shaders, while keeping still-referenced ones as local board tokens/shaders
 */
export function disableLibraryOps(board: Board, libraryId: string): Op[] {
  const ops: Op[] = [];
  let sim = board;
  const push = (step: Op[]) => {
    if (!step.length) return;
    ops.push(...step);
    sim = applyOps(sim, step).board;
  };
  if (sim.libraries?.some((l) => l.id === libraryId)) {
    push([{ op: "libraryLink", id: libraryId, link: null }]);
  }
  for (const instId of libraryInstancesOf(sim, libraryId)) {
    push(detachOps(sim, instId));
  }
  const dropNodes: Record<string, null> = {};
  const prefix = `${LIBRARY_NODE_PREFIX}${libraryId}:`;
  for (const id of Object.keys(sim.libraryNodes ?? {})) {
    if (id.startsWith(prefix)) dropNodes[id] = null;
  }
  if (Object.keys(dropNodes).length) push([{ op: "libraryNodes", nodes: dropNodes }]);

  const used = usedTokenNamesOnBoard(sim);
  const tokenOps: Op[] = [];
  for (const t of sim.tokens) {
    if (t.libraryId !== libraryId) continue;
    if (used.has(t.name)) tokenOps.push({ op: "token", name: t.name, value: t.value, libraryId: null });
    else tokenOps.push({ op: "token", name: t.name, value: null });
  }
  push(tokenOps);

  const fontOps: Op[] = [];
  for (const f of sim.fonts ?? []) {
    if (f.libraryId === libraryId) fontOps.push({ op: "font", font: f, remove: true });
  }
  push(fontOps);

  const shaderOps: Op[] = [];
  for (const s of sim.shaders ?? []) {
    if (s.libraryId !== libraryId) continue;
    if (shaderUsers(sim, s.name).length) shaderOps.push({ op: "shaderPreset", name: s.name, code: s.code, libraryId: null });
    else shaderOps.push({ op: "shaderPreset", name: s.name, code: null });
  }
  push(shaderOps);
  return ops;
}
