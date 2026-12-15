/**
 * Figma onto a board: a file's frames (or one frame, from a link to it) as artboards of ordinary
 * layers, read through Figma's REST API with a personal access token.
 *
 * Each Figma node becomes HTML with inline styles, the same way a website comes in: auto layout as
 * flex or CSS grid (direction, gap, padding, alignment, wrap, fill and hug, tracks and spans),
 * everything else placed with its transform (position, rotation, flip); fills (solid, gradients,
 * cropped/rotated/filtered/tiled/fit/cover pictures and animated GIFs), strokes, corner radii,
 * masks, shadows, blurs (normal and progressive), noise, texture, liquid glass, opacity and blend
 * modes as CSS; text with its style runs, OpenType features, lists, indents, hyperlinks and Google
 * Fonts; vectors, booleans, lines, arcs and icons directly as SVG from Figma's geometry paths
 * (`?geometry=paths`), with `/v1/images` only as a per-batch fallback.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { cornerShapeFromSmoothing, freeSpot, htmlToNodes, type BoardFont, type Op } from "./core.js";
import { fallbackFamilyOf, fontStretchOf, fontWeightOf } from "./fig-fonts.js";
import { ellipseOutline, lineOutline, rectOutline, starOutline } from "./fig-geometry.js";
import { bakeRestFilteredImages, filteredImageKey, imageDimensions, paintAdjustOf } from "./fig-images.js";
import { changeBoard, createBoard, getBoard } from "./store.js";
import { forLatin, rangeCoversCodePoints, saveAsset } from "./web-import.js";
import { libraryFolder } from "../util/files.js";
import { THIS_COMPUTER } from "../util/platform.js";

type Progress = (fraction: number, step?: string) => void;

// ---------------------------------------------------------------------------------------------
// Figma's REST API: the parts read here (https://github.com/figma/rest-api-spec)

interface Color {
  r: number;
  g: number;
  b: number;
  a: number;
}
type Mat = [[number, number, number], [number, number, number]];
interface GeometryPath {
  path: string;
  windingRule?: "NONZERO" | "EVENODD";
  overrideID?: number;
}
interface PaintOverride {
  fills?: Paint[];
  inheritFillStyleId?: string;
}
interface ImageFilters {
  exposure?: number;
  contrast?: number;
  saturation?: number;
  temperature?: number;
  tint?: number;
  highlights?: number;
  shadows?: number;
}
interface Paint {
  type: "SOLID" | "GRADIENT_LINEAR" | "GRADIENT_RADIAL" | "GRADIENT_ANGULAR" | "GRADIENT_DIAMOND" | "IMAGE" | "PATTERN" | "EMOJI" | "VIDEO";
  visible?: boolean;
  opacity?: number;
  color?: Color;
  gradientHandlePositions?: { x: number; y: number }[];
  gradientStops?: { position: number; color: Color }[];
  scaleMode?: "FILL" | "FIT" | "TILE" | "STRETCH" | "CROP";
  imageRef?: string;
  gifRef?: string;
  imageTransform?: Mat;
  scalingFactor?: number;
  rotation?: number;
  filters?: ImageFilters;
  blendMode?: string;
}
interface Effect {
  type: "DROP_SHADOW" | "INNER_SHADOW" | "LAYER_BLUR" | "BACKGROUND_BLUR" | "TEXTURE" | "NOISE" | "GLASS";
  visible?: boolean;
  radius?: number;
  color?: Color;
  secondaryColor?: Color;
  offset?: { x: number; y: number };
  spread?: number;
  blendMode?: string;
  showShadowBehindNode?: boolean;
  blurType?: "NORMAL" | "PROGRESSIVE";
  startRadius?: number;
  startOffset?: { x: number; y: number };
  endOffset?: { x: number; y: number };
  noiseType?: "MONOTONE" | "MULTITONE" | "DUOTONE";
  noiseSize?: number;
  density?: number;
  opacity?: number;
  clipToShape?: boolean;
  refraction?: number;
  refractionIntensity?: number;
  refractionRadius?: number;
  depth?: number;
  chromaticAberration?: number;
  dispersion?: number;
  frost?: number;
  splay?: number;
  specularAngle?: number;
  lightAngle?: number;
  specularIntensity?: number;
  lightIntensity?: number;
}
interface Hyperlink {
  type: "URL" | "NODE";
  url?: string;
  nodeID?: string;
}
interface TypeStyle {
  fontFamily?: string;
  fontPostScriptName?: string | null;
  fontStyle?: string;
  fontWeight?: number;
  fontSize?: number;
  italic?: boolean;
  semanticWeight?: "BOLD" | "NORMAL";
  semanticItalic?: "ITALIC" | "NORMAL";
  letterSpacing?: number;
  lineHeightPx?: number;
  lineHeightPercent?: number;
  lineHeightPercentFontSize?: number;
  lineHeightUnit?: "PIXELS" | "FONT_SIZE_%" | "INTRINSIC_%";
  textAlignHorizontal?: "LEFT" | "CENTER" | "RIGHT" | "JUSTIFIED";
  textAlignVertical?: "TOP" | "CENTER" | "BOTTOM";
  textCase?: "ORIGINAL" | "UPPER" | "LOWER" | "TITLE" | "SMALL_CAPS" | "SMALL_CAPS_FORCED";
  textDecoration?: "NONE" | "STRIKETHROUGH" | "UNDERLINE";
  fontVariantPosition?: "NORMAL" | "SUPER" | "SUB";
  opentypeFlags?: Record<string, number>;
  hyperlink?: Hyperlink;
  textAutoResize?: "NONE" | "HEIGHT" | "WIDTH_AND_HEIGHT" | "TRUNCATE";
  textTruncation?: "DISABLED" | "ENDING";
  maxLines?: number;
  paragraphSpacing?: number;
  paragraphIndent?: number;
  listSpacing?: number;
  leadingTrim?: string;
  fills?: Paint[];
}
export interface FigmaNode {
  id: string;
  name: string;
  type: string;
  visible?: boolean;
  locked?: boolean;
  children?: FigmaNode[];
  absoluteBoundingBox?: { x: number; y: number; width: number; height: number } | null;
  absoluteRenderBounds?: { x: number; y: number; width: number; height: number } | null;
  size?: { x: number; y: number };
  relativeTransform?: Mat;
  rotation?: number;
  fillGeometry?: GeometryPath[];
  strokeGeometry?: GeometryPath[];
  fillOverrideTable?: Record<string, PaintOverride | null>;
  arcData?: { startingAngle?: number; endingAngle?: number; innerRadius?: number };
  fills?: Paint[];
  background?: Paint[];
  backgroundColor?: Color;
  strokes?: Paint[];
  strokeWeight?: number;
  individualStrokeWeights?: { top: number; right: number; bottom: number; left: number };
  strokeAlign?: "INSIDE" | "OUTSIDE" | "CENTER";
  strokeCap?: string;
  strokeJoin?: "MITER" | "BEVEL" | "ROUND";
  strokeMiterAngle?: number;
  strokeDashes?: number[];
  strokesIncludedInLayout?: boolean;
  cornerRadius?: number;
  cornerSmoothing?: number;
  rectangleCornerRadii?: [number, number, number, number];
  effects?: Effect[];
  opacity?: number;
  blendMode?: string;
  clipsContent?: boolean;
  sectionContentsHidden?: boolean;
  isMask?: boolean;
  maskType?: "ALPHA" | "VECTOR" | "LUMINANCE";
  isMaskOutline?: boolean;
  layoutMode?: "NONE" | "HORIZONTAL" | "VERTICAL" | "GRID";
  layoutWrap?: "NO_WRAP" | "WRAP";
  primaryAxisSizingMode?: "FIXED" | "AUTO";
  counterAxisSizingMode?: "FIXED" | "AUTO";
  primaryAxisAlignItems?: "MIN" | "CENTER" | "MAX" | "SPACE_BETWEEN";
  counterAxisAlignItems?: "MIN" | "CENTER" | "MAX" | "BASELINE";
  counterAxisAlignContent?: "AUTO" | "SPACE_BETWEEN";
  paddingLeft?: number;
  paddingRight?: number;
  paddingTop?: number;
  paddingBottom?: number;
  itemSpacing?: number;
  counterAxisSpacing?: number;
  itemReverseZIndex?: boolean;
  layoutPositioning?: "AUTO" | "ABSOLUTE";
  layoutSizingHorizontal?: "FIXED" | "HUG" | "FILL";
  layoutSizingVertical?: "FIXED" | "HUG" | "FILL";
  layoutGrow?: number;
  layoutAlign?: "INHERIT" | "STRETCH" | "MIN" | "CENTER" | "MAX";
  minWidth?: number;
  maxWidth?: number;
  minHeight?: number;
  maxHeight?: number;
  gridRowCount?: number;
  gridColumnCount?: number;
  gridRowGap?: number;
  gridColumnGap?: number;
  gridColumnsSizing?: string;
  gridRowsSizing?: string;
  gridChildHorizontalAlign?: "AUTO" | "MIN" | "CENTER" | "MAX";
  gridChildVerticalAlign?: "AUTO" | "MIN" | "CENTER" | "MAX";
  gridRowSpan?: number;
  gridColumnSpan?: number;
  gridRowAnchorIndex?: number;
  gridColumnAnchorIndex?: number;
  characters?: string;
  style?: TypeStyle;
  characterStyleOverrides?: number[];
  styleOverrideTable?: Record<string, TypeStyle>;
  lineTypes?: Array<"NONE" | "ORDERED" | "UNORDERED">;
  lineIndentations?: number[];
}

const API = "https://api.figma.com/v1";

/** A Figma link's file key and (when it points at one) node id: figma.com/design/<key>/…?node-id=12-34. */
export function parseFigmaUrl(url: string): { key: string; node?: string } {
  let u: URL;
  try {
    u = new URL(/^https?:\/\//i.test(url.trim()) ? url.trim() : `https://${url.trim()}`);
  } catch {
    throw new Error("That isn't a Figma link. Copy it from Figma: Share › Copy link, or right-click a frame › Copy link to selection.");
  }
  if (!/(^|\.)figma\.com$/i.test(u.hostname)) throw new Error("That isn't a Figma link (it should be on figma.com).");
  const parts = u.pathname.split("/").filter(Boolean);
  const at = parts.findIndex((p) => ["file", "design", "proto", "board"].includes(p));
  if (at < 0 || !parts[at + 1]) throw new Error("That Figma link doesn't point at a file. Copy it from Figma: Share › Copy link.");
  // A branch of a file has a key of its own: /design/<file>/branch/<branch>/…
  const key = parts[at + 2] === "branch" && parts[at + 3] ? parts[at + 3] : parts[at + 1];
  const raw = u.searchParams.get("node-id");
  const node = raw ? decodeURIComponent(raw).replace(/-/g, ":") : undefined;
  return { key, node: node && node !== "0:1" ? node : undefined };
}

async function figma<T>(token: string, url: string, tries = 5): Promise<T> {
  // While developing the importer: Figma's answers kept on disk (SCREENSHOTTER_FIGMA_CACHE), so
  // running the same import again doesn't use up Figma's rate limit.
  const cacheDir = process.env.SCREENSHOTTER_FIGMA_CACHE;
  const cached = cacheDir ? path.join(cacheDir, `${createHash("sha1").update(url).digest("hex")}.json`) : "";
  if (cached && existsSync(cached)) return JSON.parse(readFileSync(cached, "utf8")) as T;
  const res = await fetch(url, { headers: { "X-Figma-Token": token }, signal: AbortSignal.timeout(60_000) });
  // Too many requests: wait as long as Figma asks (a minute at most), then try again.
  if (res.status === 429 && tries > 1) {
    const wait = Math.min(60, Math.max(2, Number(res.headers.get("retry-after")) || 2 ** (6 - tries)));
    await new Promise((r) => setTimeout(r, wait * 1000));
    return figma<T>(token, url, tries - 1);
  }
  if (res.status === 403) throw new Error("Figma refused the token: make a new personal access token in Figma (Settings › Security › Personal access tokens) with read access to files, and paste it again.");
  if (res.status === 404) throw new Error("Figma couldn't find that file. Check the link, and that the token's account can open the file.");
  if (res.status === 429) throw new Error("Figma says too many requests: wait a minute and try again.");
  if (!res.ok) throw new Error(`Figma answered ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const body = (await res.json()) as T;
  if (cached) {
    mkdirSync(cacheDir!, { recursive: true });
    writeFileSync(cached, JSON.stringify(body));
  }
  return body;
}

// ---------------------------------------------------------------------------------------------
// Geometry & matrix helpers

interface M {
  m00: number;
  m01: number;
  m02: number;
  m10: number;
  m11: number;
  m12: number;
}
const ID: M = { m00: 1, m01: 0, m02: 0, m10: 0, m11: 1, m12: 0 };

const toM = (rt?: Mat): M | null =>
  rt && rt.length >= 2 && rt[0].length >= 3 && rt[1].length >= 3
    ? { m00: rt[0][0], m01: rt[0][1], m02: rt[0][2], m10: rt[1][0], m11: rt[1][1], m12: rt[1][2] }
    : null;

function matMul(a: M, b: M): M {
  return {
    m00: a.m00 * b.m00 + a.m01 * b.m10,
    m01: a.m00 * b.m01 + a.m01 * b.m11,
    m02: a.m00 * b.m02 + a.m01 * b.m12 + a.m02,
    m10: a.m10 * b.m00 + a.m11 * b.m10,
    m11: a.m10 * b.m01 + a.m11 * b.m11,
    m12: a.m10 * b.m02 + a.m11 * b.m12 + a.m12,
  };
}

const isTurned = (t: M) => Math.abs(t.m01) > 1e-4 || Math.abs(t.m10) > 1e-4 || t.m00 < 0 || t.m11 < 0;

/** The box a w×h layer covers once its transform's linear part (no translation) is applied. */
function turnedBounds(t: M, w: number, h: number) {
  const xs = [0, t.m00 * w, t.m01 * h, t.m00 * w + t.m01 * h];
  const ys = [0, t.m10 * w, t.m11 * h, t.m10 * w + t.m11 * h];
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

/** Prefer `rotate(Xdeg)` for pure rotations (editable in Inspector); use `matrix(...)` for flips/skews. */
function cssTransform(t: M): string {
  const det = t.m00 * t.m11 - t.m01 * t.m10;
  const pureRot =
    det > 0 &&
    Math.abs(t.m00 - t.m11) < 1e-3 &&
    Math.abs(t.m01 + t.m10) < 1e-3 &&
    Math.abs(t.m00 * t.m00 + t.m10 * t.m10 - 1) < 1e-2;
  if (pureRot) {
    const deg = Math.round(((Math.atan2(t.m10, t.m00) * 180) / Math.PI) * 100) / 100;
    return `rotate(${deg}deg)`;
  }
  return `matrix(${num(t.m00)}, ${num(t.m10)}, ${num(t.m01)}, ${num(t.m11)}, 0, 0)`;
}

/** Nodes that establish their own local coordinate space for children's `relativeTransform`. */
const COORD_CONTAINERS = new Set(["FRAME", "COMPONENT", "COMPONENT_SET", "INSTANCE", "SECTION", "CANVAS", "DOCUMENT", "TABLE", "TRANSFORM_GROUP"]);

/** Bounding box of SVG path `d` commands (endpoints + bezier control points) under affine `m`. */
function accumulatePathBounds(
  d: string,
  m: M,
  acc: { minX: number; minY: number; maxX: number; maxY: number },
) {
  const tokens = d.match(/[a-zA-Z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g);
  if (!tokens) return;
  let i = 0;
  let cmd = "";
  let cx = 0;
  let cy = 0;
  let sx = 0;
  let sy = 0;
  const addPt = (x: number, y: number) => {
    const tx = m.m00 * x + m.m01 * y + m.m02;
    const ty = m.m10 * x + m.m11 * y + m.m12;
    if (!Number.isFinite(tx) || !Number.isFinite(ty)) return;
    if (tx < acc.minX) acc.minX = tx;
    if (ty < acc.minY) acc.minY = ty;
    if (tx > acc.maxX) acc.maxX = tx;
    if (ty > acc.maxY) acc.maxY = ty;
  };
  const nextNum = () => (i < tokens.length && !/^[a-zA-Z]$/.test(tokens[i]) ? Number(tokens[i++]) : NaN);
  while (i < tokens.length) {
    if (/^[a-zA-Z]$/.test(tokens[i])) cmd = tokens[i++];
    const rel = cmd === cmd.toLowerCase();
    const u = cmd.toUpperCase();
    if (u === "Z") {
      cx = sx;
      cy = sy;
      continue;
    }
    if (u === "M" || u === "L" || u === "T") {
      const x = nextNum();
      const y = nextNum();
      if (Number.isNaN(y)) break;
      cx = rel ? cx + x : x;
      cy = rel ? cy + y : y;
      if (u === "M") {
        sx = cx;
        sy = cy;
        cmd = rel ? "l" : "L";
      }
      addPt(cx, cy);
    } else if (u === "H") {
      const x = nextNum();
      if (Number.isNaN(x)) break;
      cx = rel ? cx + x : x;
      addPt(cx, cy);
    } else if (u === "V") {
      const y = nextNum();
      if (Number.isNaN(y)) break;
      cy = rel ? cy + y : y;
      addPt(cx, cy);
    } else if (u === "Q" || u === "S") {
      const x1 = nextNum();
      const y1 = nextNum();
      const x = nextNum();
      const y = nextNum();
      if (Number.isNaN(y)) break;
      addPt(rel ? cx + x1 : x1, rel ? cy + y1 : y1);
      cx = rel ? cx + x : x;
      cy = rel ? cy + y : y;
      addPt(cx, cy);
    } else if (u === "C") {
      const x1 = nextNum();
      const y1 = nextNum();
      const x2 = nextNum();
      const y2 = nextNum();
      const x = nextNum();
      const y = nextNum();
      if (Number.isNaN(y)) break;
      addPt(rel ? cx + x1 : x1, rel ? cy + y1 : y1);
      addPt(rel ? cx + x2 : x2, rel ? cy + y2 : y2);
      cx = rel ? cx + x : x;
      cy = rel ? cy + y : y;
      addPt(cx, cy);
    } else if (u === "A") {
      const rx = nextNum();
      const ry = nextNum();
      void nextNum();
      void nextNum();
      void nextNum();
      const x = nextNum();
      const y = nextNum();
      if (Number.isNaN(y)) break;
      const nx = rel ? cx + x : x;
      const ny = rel ? cy + y : y;
      addPt(cx, cy);
      addPt(nx, ny);
      if (Number.isFinite(rx) && Number.isFinite(ry)) {
        const mx = (cx + nx) / 2;
        const my = (cy + ny) / 2;
        addPt(mx - Math.abs(rx), my - Math.abs(ry));
        addPt(mx + Math.abs(rx), my + Math.abs(ry));
      }
      cx = nx;
      cy = ny;
    } else {
      break;
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Figma to HTML

const px = (n: number) => `${Math.round(n * 100) / 100}px`;
const num = (n: number) => String(Math.round(n * 1000) / 1000);
const clampByte = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)));
function rgba(c: Color | undefined, opacity = 1): string {
  if (!c) return "transparent";
  const a = Math.round((c.a ?? 1) * opacity * 1000) / 1000;
  return a >= 1 ? `rgb(${clampByte(c.r)}, ${clampByte(c.g)}, ${clampByte(c.b)})` : `rgba(${clampByte(c.r)}, ${clampByte(c.g)}, ${clampByte(c.b)}, ${a})`;
}
const rgbOnly = (c: Color | undefined) => (c ? `rgb(${clampByte(c.r)}, ${clampByte(c.g)}, ${clampByte(c.b)})` : "transparent");
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const attr = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
const visible = <T extends { visible?: boolean }>(xs: T[] | undefined) => (xs ?? []).filter((x) => x && x.visible !== false);
const svgDataUri = (svg: string) =>
  `data:image/svg+xml,${svg.replace(/[^\x20-\x7e]|[%#"'<>(){}|\\^`[\]]/gu, (c) => (c.length === 1 && c.charCodeAt(0) < 128 ? `%${c.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0")}` : encodeURIComponent(c)))}`;

const BLEND: Record<string, string> = {
  MULTIPLY: "multiply",
  SCREEN: "screen",
  OVERLAY: "overlay",
  DARKEN: "darken",
  LIGHTEN: "lighten",
  COLOR_DODGE: "color-dodge",
  COLOR_BURN: "color-burn",
  LINEAR_DODGE: "plus-lighter",
  LINEAR_BURN: "color-burn",
  HARD_LIGHT: "hard-light",
  SOFT_LIGHT: "soft-light",
  DIFFERENCE: "difference",
  EXCLUSION: "exclusion",
  HUE: "hue",
  SATURATION: "saturation",
  COLOR: "color",
  LUMINOSITY: "luminosity",
};
const BG_BLEND: Record<string, string> = { ...BLEND, LINEAR_DODGE: "color-dodge" };

/** Effective fills of a node, falling back to Figma's deprecated `background` / `backgroundColor`. */
function effectiveFills(n: FigmaNode): Paint[] {
  const f = visible(n.fills);
  if (f.length) return f;
  const bg = visible(n.background);
  if (bg.length) return bg;
  if (n.backgroundColor && (n.backgroundColor.a ?? 1) > 0) {
    return [{ type: "SOLID", color: n.backgroundColor }];
  }
  return [];
}

/** Project a normalized linear vector `[a → b]` onto CSS linear-gradient coordinates for a `w×h` box. */
function projectLinear(a: { x: number; y: number }, b: { x: number; y: number }, w: number, h: number) {
  const sx0 = a.x * w;
  const sy0 = a.y * h;
  const dx = (b.x - a.x) * w;
  const dy = (b.y - a.y) * h;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const L = Math.abs(w * ux) + Math.abs(h * uy) || 1;
  const ox = w / 2 - (ux * L) / 2;
  const oy = h / 2 - (uy * L) / 2;
  const map = (t: number) => ((sx0 + t * dx - ox) * ux + (sy0 + t * dy - oy) * uy) / L;
  const deg = Math.round(((Math.atan2(uy, ux) * 180) / Math.PI + 90) * 100) / 100;
  return { deg, map };
}

/** A gradient's CSS for a w×h box, from its normalized handles and stops. */
function gradientCss(p: Paint, w = 0, h = 0, alphaMask = false): string | undefined {
  const rawStops = p.gradientStops ?? [];
  if (!rawStops.length) return undefined;
  const fmtStops = (map: (t: number) => number = (t) => t) =>
    rawStops
      .map((s) => {
        const a = Math.round((s.color?.a ?? 1) * (p.opacity ?? 1) * 1000) / 1000;
        const col = alphaMask ? `rgba(0, 0, 0, ${a})` : rgba(s.color, p.opacity ?? 1);
        return `${col} ${Math.round(map(s.position) * 10000) / 100}%`;
      })
      .join(", ");
  const [a, b, c] = p.gradientHandlePositions ?? [];
  if (p.type === "GRADIENT_LINEAR") {
    if (a && b && w > 0 && h > 0) {
      const proj = projectLinear(a, b, w, h);
      return `linear-gradient(${proj.deg}deg, ${fmtStops(proj.map)})`;
    }
    const deg = a && b ? Math.round((Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI + 90) : 180;
    return `linear-gradient(${deg}deg, ${fmtStops()})`;
  }
  if (p.type === "GRADIENT_RADIAL" || p.type === "GRADIENT_DIAMOND") {
    if (a && b && c && w > 0 && h > 0) {
      const cx = a.x * w;
      const cy = a.y * h;
      const vx = { x: (b.x - a.x) * w, y: (b.y - a.y) * h };
      const vy = { x: (c.x - a.x) * w, y: (c.y - a.y) * h };
      const rx = Math.hypot(vx.x, vy.x);
      const ry = Math.hypot(vx.y, vy.y);
      return `radial-gradient(${px(rx)} ${px(ry)} at ${px(cx)} ${px(cy)}, ${fmtStops()})`;
    }
    return `radial-gradient(circle at ${a ? `${Math.round(a.x * 100)}% ${Math.round(a.y * 100)}%` : "center"}, ${fmtStops()})`;
  }
  if (p.type === "GRADIENT_ANGULAR") {
    if (a && b && w > 0 && h > 0) {
      const from = Math.round(((Math.atan2((b.y - a.y) * h, (b.x - a.x) * w) * 180) / Math.PI + 90) * 100) / 100;
      return `conic-gradient(from ${from}deg at ${px(a.x * w)} ${px(a.y * h)}, ${fmtStops()})`;
    }
    return `conic-gradient(from 90deg at ${a ? `${Math.round(a.x * 100)}% ${Math.round(a.y * 100)}%` : "center"}, ${fmtStops()})`;
  }
  return undefined;
}

export interface Ctx {
  /** imageRef (or gifRef) → local picture file path. */
  images: Record<string, string>;
  /** node id → its SVG, as Figma draws it (fallback when geometry paths aren't inline). */
  svgs: Record<string, string>;
  warnings: Set<string>;
  /** Font family → weights/styles used ("400", "700i"), collected for Google Fonts download. */
  fonts?: Map<string, Set<string>>;
  /** Pre-baked filtered/rotated/cropped images keyed by `filteredImageKey(ref, adj)`. */
  filteredImages?: Map<string, string>;
  /** Natural image dimensions keyed by `imageRef` (for `TILE` `scalingFactor`). */
  imageDims?: Map<string, { w: number; h: number }>;
  /** Unique id counter for SVG defs (gradients, clipPaths, masks). */
  uid?: number;
}

const nextUid = (ctx: Ctx) => {
  ctx.uid = (ctx.uid ?? 0) + 1;
  return ctx.uid;
};

/** Resolve the local file for an IMAGE/VIDEO paint, preferring its baked filtered/rotated/cropped PNG if present. */
function resolveImagePaint(p: Paint, ctx: Ctx, w: number, h: number): { file?: string; ref: string; bakedCrop: boolean } {
  const ref = p.gifRef || p.imageRef || "";
  if (!ref) return { ref: "", bakedCrop: false };
  const adj = paintAdjustOf(p, w, h);
  if (adj && ctx.filteredImages) {
    const baked = ctx.filteredImages.get(filteredImageKey(ref, adj));
    if (baked) return { file: baked, ref, bakedCrop: Boolean(adj.crop) };
  }
  return { file: ctx.images[ref] ?? (p.imageRef ? ctx.images[p.imageRef] : undefined), ref, bakedCrop: false };
}

/** The background of a frame or shape: its fills, topmost first (Figma lists them bottom up). */
function fillCss(fills: Paint[] | undefined, ctx: Ctx, out: Record<string, string>, w = 0, h = 0) {
  const layers: string[] = [];
  let color: string | undefined;
  const sizes: string[] = [];
  const places: string[] = [];
  const repeats: string[] = [];
  const blends: string[] = [];
  const list = visible(fills);
  for (let i = list.length - 1; i >= 0; i--) {
    const p = list[i];
    const before = layers.length;
    if (p.type === "SOLID") {
      // A solid under everything is the background colour; one above a picture is a flat layer.
      if (!layers.length && i === 0) color = rgba(p.color, p.opacity ?? 1);
      else {
        const col = rgba(p.color, p.opacity ?? 1);
        layers.push(`linear-gradient(${col}, ${col})`);
        sizes.push("auto");
        places.push("0 0");
        repeats.push("no-repeat");
      }
    } else if (p.type === "IMAGE" || p.type === "VIDEO") {
      const { file, ref, bakedCrop } = resolveImagePaint(p, ctx, w, h);
      if (!file) {
        ctx.warnings.add("Some pictures couldn't be fetched from Figma; they're left empty.");
        continue;
      }
      layers.push(`url("${file}")`);
      const t = toM(p.imageTransform);
      if (bakedCrop) {
        sizes.push("100% 100%");
        places.push("0 0");
        repeats.push("no-repeat");
      } else if (t && (p.scaleMode === "STRETCH" || p.scaleMode === "CROP") && w > 0 && h > 0) {
        // Axis-aligned crop: the paint transform maps the node box into the picture's unit square.
        const sx = 1 / (Math.abs(t.m00) || 1);
        const sy = 1 / (Math.abs(t.m11) || 1);
        sizes.push(`${px(sx * w)} ${px(sy * h)}`);
        places.push(`${px(-t.m02 * sx * w)} ${px(-t.m12 * sy * h)}`);
        repeats.push("no-repeat");
      } else if (p.scaleMode === "TILE") {
        const scale = p.scalingFactor ?? 1;
        const dims = ctx.imageDims?.get(ref);
        sizes.push(dims && scale > 0 ? `${px(dims.w * scale)} ${px(dims.h * scale)}` : "auto");
        places.push("0 0");
        repeats.push("repeat");
      } else {
        sizes.push(p.scaleMode === "FIT" ? "contain" : p.scaleMode === "STRETCH" ? "100% 100%" : "cover");
        places.push("center");
        repeats.push("no-repeat");
      }
    } else {
      const g = gradientCss(p, w, h);
      if (g) {
        layers.push(g);
        sizes.push("auto");
        places.push("0 0");
        repeats.push("no-repeat");
      }
    }
    if (layers.length > before) blends.push((p.blendMode && BG_BLEND[p.blendMode]) || "normal");
  }
  if (color) out.backgroundColor = color;
  if (layers.length) {
    out.backgroundImage = layers.join(", ");
    out.backgroundSize = sizes.join(", ");
    out.backgroundPosition = places.every((v) => v === "center") ? "center" : places.join(", ");
    out.backgroundRepeat = repeats.every((v) => v === "no-repeat") ? "no-repeat" : repeats.every((v) => v === "repeat") ? "repeat" : repeats.join(", ");
    if (blends.some((b) => b !== "normal")) out.backgroundBlendMode = blends.join(", ");
  }
}

/**
 * Strokes on a box or text layer. Returns any CSS `box-shadow` stroke layers (so they merge cleanly
 * with drop/inner shadows) plus any padding inset subtracted when an INSIDE border shares space on
 * a padded auto-layout frame without `strokesIncludedInLayout`.
 */
function strokeCss(
  n: FigmaNode,
  out: Record<string, string>,
  text = false,
): { shadows: string[]; borderInset: number } {
  const solids = visible(n.strokes).filter((p) => p.type === "SOLID");
  const sw = n.strokeWeight ?? 0;
  if (!solids.length || !(sw > 0 || n.individualStrokeWeights)) return { shadows: [], borderInset: 0 };
  const last = solids[solids.length - 1];
  const color = rgba(last.color, last.opacity ?? 1);
  if (text) {
    const w = sw || 1;
    const outside = n.strokeAlign === "OUTSIDE";
    out.WebkitTextStroke = `${px(outside ? w * 2 : w)} ${color}`;
    if (outside) out.paintOrder = "stroke fill";
    return { shadows: [], borderInset: 0 };
  }
  const dashed = Boolean(n.strokeDashes?.length);
  const style = dashed ? "dashed" : "solid";
  const align = n.strokeAlign ?? "INSIDE";
  const hasInd = Boolean(n.individualStrokeWeights);

  // OUTSIDE single stroke without individual weights: CSS outline takes 0 layout room, matching Figma.
  if (align === "OUTSIDE" && !hasInd && solids.length === 1) {
    out.outline = `${px(sw || 1)} ${style} ${color}`;
    return { shadows: [], borderInset: 0 };
  }

  // `strokesIncludedInLayout: true` (or dashed inside/center): border takes space just like border-box.
  if (n.strokesIncludedInLayout || dashed) {
    if (hasInd) {
      const iw = n.individualStrokeWeights!;
      for (const [side, v] of [["Top", iw.top], ["Right", iw.right], ["Bottom", iw.bottom], ["Left", iw.left]] as const) {
        if (v) out[`border${side}`] = `${px(v)} ${style} ${color}`;
      }
    } else {
      out.border = `${px(sw || 1)} ${style} ${color}`;
    }
    out.boxSizing = "border-box";
    return { shadows: [], borderInset: 0 };
  }

  // Single solid INSIDE stroke on a flex/grid container whose padding fits the stroke: use editable
  // CSS `border` and subtract `sw` from padding so children stay at Figma's exact pixel coordinates.
  if (
    align === "INSIDE" &&
    !hasInd &&
    solids.length === 1 &&
    isLayout(n.layoutMode) &&
    (n.paddingTop ?? 0) >= sw &&
    (n.paddingRight ?? 0) >= sw &&
    (n.paddingBottom ?? 0) >= sw &&
    (n.paddingLeft ?? 0) >= sw
  ) {
    out.border = `${px(sw)} solid ${color}`;
    out.boxSizing = "border-box";
    return { shadows: [], borderInset: sw };
  }

  // Otherwise draw non-layout-shifting box-shadow strokes (exact Figma INSIDE / CENTER / OUTSIDE /
  // independent weights / multi-stroke support without offsetting absolute children or shrinking HUG boxes).
  const shadows: string[] = [];
  for (let i = solids.length - 1; i >= 0; i--) {
    const col = rgba(solids[i].color, solids[i].opacity ?? 1);
    if (hasInd) {
      const iw = n.individualStrokeWeights!;
      if (iw.top) shadows.push(`inset 0 ${px(iw.top)} 0 0 ${col}`);
      if (iw.bottom) shadows.push(`inset 0 ${px(-iw.bottom)} 0 0 ${col}`);
      if (iw.left) shadows.push(`inset ${px(iw.left)} 0 0 0 ${col}`);
      if (iw.right) shadows.push(`inset ${px(-iw.right)} 0 0 0 ${col}`);
    } else if (align === "OUTSIDE") {
      shadows.push(`0 0 0 ${px(sw)} ${col}`);
    } else if (align === "CENTER") {
      shadows.push(`inset 0 0 0 ${px(sw / 2)} ${col}`, `0 0 0 ${px(sw / 2)} ${col}`);
    } else {
      shadows.push(`inset 0 0 0 ${px(sw)} ${col}`);
    }
  }
  return { shadows, borderInset: 0 };
}

/** Non-interactive CSS gradient stroke ring overlay for boxes with GRADIENT stroke paints. */
function gradientStrokeOverlay(n: FigmaNode, w: number, h: number): string {
  const sw = n.strokeWeight ?? 0;
  const grads = visible(n.strokes).filter((p) => p.type.startsWith("GRADIENT"));
  if (!grads.length || !(sw > 0 || n.individualStrokeWeights)) return "";
  const g = gradientCss(grads[grads.length - 1], w, h);
  if (!g) return "";
  const align = n.strokeAlign ?? "INSIDE";
  const iw = n.individualStrokeWeights;
  const pad = iw ? [iw.top ?? 0, iw.right ?? 0, iw.bottom ?? 0, iw.left ?? 0].map(px).join(" ") : px(sw);
  const inset = align === "OUTSIDE" ? px(-sw) : align === "CENTER" ? px(-sw / 2) : "0px";
  const ov: Record<string, string> = {
    position: "absolute",
    inset,
    borderRadius: "inherit",
    padding: pad,
    backgroundImage: g,
    WebkitMask: "linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)",
    WebkitMaskComposite: "xor",
    mask: "linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)",
    maskComposite: "exclude",
    pointerEvents: "none",
    boxSizing: "border-box",
  };
  return `<div data-name="Stroke" style="${attr(css(ov))}"></div>`;
}

/** Stepped masked backdrop-blur overlays for Figma's `PROGRESSIVE` background blur. */
function progressiveBlurOverlays(n: FigmaNode, w: number, h: number): string {
  const out: string[] = [];
  for (const e of visible(n.effects)) {
    if (e.type !== "BACKGROUND_BLUR" || e.blurType !== "PROGRESSIVE") continue;
    const endR = e.radius ?? 0;
    const startR = e.startRadius ?? 0;
    if (!(endR > 0 || startR > 0)) continue;
    const a = e.startOffset ?? { x: 0.5, y: 0 };
    const b = e.endOffset ?? { x: 0.5, y: 1 };
    const { deg, map } = w > 0 && h > 0 ? projectLinear(a, b, w, h) : { deg: 180, map: (t: number) => t };
    const verticalDown = Math.abs(b.x - a.x) < 1e-4 && b.y > a.y;
    const verticalUp = Math.abs(b.x - a.x) < 1e-4 && b.y < a.y;
    const steps = 4;
    for (let i = 0; i < steps; i++) {
      const f0 = i / steps;
      const f1 = (i + 1) / steps;
      const r = startR + (endR - startR) * f1;
      if (r <= 0.1) continue;
      const p0 = Math.round(map(Math.max(0, f0 - 0.12)) * 10000) / 100;
      const p1 = Math.round(map(f1) * 10000) / 100;
      let pos: Record<string, string> = { inset: "0px" };
      let mask = `linear-gradient(${deg}deg, rgba(0, 0, 0, 0) ${p0}%, rgba(0, 0, 0, 1) ${p1}%)`;
      if (verticalDown && p0 > 0 && p0 < 99) {
        const span = 100 - p0;
        const rp1 = Math.round(((Math.max(p0, p1) - p0) / span) * 10000) / 100;
        pos = { top: `${p0}%`, right: "0px", bottom: "0px", left: "0px" };
        mask = `linear-gradient(180deg, rgba(0, 0, 0, 0) 0%, rgba(0, 0, 0, 1) ${rp1}%)`;
      } else if (verticalUp && p0 > 0 && p0 < 99) {
        const span = 100 - p0;
        const rp1 = Math.round(((Math.max(p0, p1) - p0) / span) * 10000) / 100;
        pos = { top: "0px", right: "0px", bottom: `${p0}%`, left: "0px" };
        mask = `linear-gradient(0deg, rgba(0, 0, 0, 0) 0%, rgba(0, 0, 0, 1) ${rp1}%)`;
      }
      const ov: Record<string, string> = {
        position: "absolute",
        ...pos,
        borderRadius: "inherit",
        backdropFilter: `blur(${px(r / 2)})`,
        WebkitMaskImage: mask,
        maskImage: mask,
        pointerEvents: "none",
      };
      out.push(`<div data-name="Progressive blur" style="${attr(css(ov))}"></div>`);
    }
  }
  return out.join("");
}

const figmaNoiseUriCache = new Map<string, string>();
function cachedFigmaNoiseUri(svg: string): string {
  let uri = figmaNoiseUriCache.get(svg);
  if (!uri) {
    if (figmaNoiseUriCache.size > 256) figmaNoiseUriCache.clear();
    uri = svgDataUri(svg);
    figmaNoiseUriCache.set(svg, uri);
  }
  return uri;
}

/** Subtle inline SVG fractalNoise overlays for Figma's `NOISE` and `TEXTURE` effects. */
function noiseTextureOverlays(n: FigmaNode): string {
  const out: string[] = [];
  for (const e of visible(n.effects)) {
    if (e.type === "NOISE") {
      const size = Math.max(1, e.noiseSize ?? 1);
      const freq = Math.max(0.05, Math.min(1.5, 0.85 / Math.sqrt(size)));
      const dens = Math.max(0.05, Math.min(1, e.density ?? 0.5));
      const c1 = e.color ?? { r: 0, g: 0, b: 0, a: 1 };
      const c2 = e.secondaryColor ?? { r: 1, g: 1, b: 1, a: 1 };
      let filterBody = `<feTurbulence type="fractalNoise" baseFrequency="${num(freq)}" numOctaves="3" stitchTiles="stitch" result="n"/>`;
      if (e.noiseType === "MULTITONE") {
        const op = Math.max(0.05, Math.min(1, (e.opacity ?? 1) * dens));
        filterBody += `<feColorMatrix in="n" type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 ${num(op)} 0"/>`;
      } else if (e.noiseType === "DUOTONE") {
        const dr = c2.r - c1.r;
        const dg = c2.g - c1.g;
        const db = c2.b - c1.b;
        const op = Math.max(0.05, Math.min(1, Math.max(c1.a ?? 1, c2.a ?? 1) * dens));
        filterBody += `<feColorMatrix in="n" type="matrix" values="${num(dr)} 0 0 0 ${num(c1.r)}  ${num(dg)} 0 0 0 ${num(c1.g)}  ${num(db)} 0 0 0 ${num(c1.b)}  0 0 0 ${num(op)} 0"/>`;
      } else {
        // MONOTONE
        const op = Math.max(0.05, Math.min(1, (c1.a ?? 1) * dens));
        filterBody += `<feColorMatrix in="n" type="matrix" values="0 0 0 0 ${num(c1.r)}  0 0 0 0 ${num(c1.g)}  0 0 0 0 ${num(c1.b)}  0 0 0 ${num(op)} 0"/>`;
      }
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128"><filter id="f">${filterBody}</filter><rect width="128" height="128" filter="url(#f)"/></svg>`;
      const ov: Record<string, string> = {
        position: "absolute",
        inset: "0px",
        borderRadius: "inherit",
        backgroundImage: `url("${cachedFigmaNoiseUri(svg)}")`,
        backgroundRepeat: "repeat",
        backgroundSize: "128px 128px",
        pointerEvents: "none",
      };
      if (e.blendMode && BLEND[e.blendMode]) ov.mixBlendMode = BLEND[e.blendMode];
      out.push(`<div data-name="Noise" style="${attr(css(ov))}"></div>`);
    } else if (e.type === "TEXTURE") {
      const size = Math.max(1, e.noiseSize ?? 4);
      const freq = Math.max(0.03, Math.min(1, 0.5 / Math.sqrt(size)));
      const strength = Math.max(0.08, Math.min(0.45, ((e.radius ?? 2) / 24) * 0.35));
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128"><filter id="t"><feTurbulence type="fractalNoise" baseFrequency="${num(freq)}" numOctaves="4" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter><rect width="128" height="128" filter="url(#t)" opacity="${num(strength)}"/></svg>`;
      const ov: Record<string, string> = {
        position: "absolute",
        inset: "0px",
        borderRadius: "inherit",
        backgroundImage: `url("${cachedFigmaNoiseUri(svg)}")`,
        backgroundRepeat: "repeat",
        backgroundSize: "128px 128px",
        mixBlendMode: "overlay",
        pointerEvents: "none",
      };
      out.push(`<div data-name="Texture" style="${attr(css(ov))}"></div>`);
    }
  }
  return out.join("");
}

function effectsCss(
  n: FigmaNode,
  out: Record<string, string>,
  text = false,
  w = 0,
  h = 0,
  strokeShadows: string[] = [],
) {
  const shadows: string[] = [...strokeShadows];
  const filters: string[] = [];
  const fills = effectiveFills(n);
  const strokes = visible(n.strokes);
  // A fill-less, stroke-less container (e.g. GROUP or transparent FRAME) casts drop shadows from its
  // children's alpha via `filter: drop-shadow(...)`, not as a solid rectangle `box-shadow`.
  const alphaShadowHost = !text && !fills.length && !strokes.length && !n.clipsContent && visible(n.children).length > 0;
  let hasBgBlur = false;
  let layerBlur = 0;

  // Figma composites effects in array order (last on top); CSS `box-shadow` paints first on top.
  for (const e of [...visible(n.effects)].reverse()) {
    if (e.type === "DROP_SHADOW" || e.type === "INNER_SHADOW") {
      const r = e.radius ?? 0;
      if (e.type === "DROP_SHADOW" && alphaShadowHost) {
        filters.push(`drop-shadow(${px(e.offset?.x ?? 0)} ${px(e.offset?.y ?? 0)} ${px(r / 2)} ${rgba(e.color)})`);
      } else {
        const s = `${e.type === "INNER_SHADOW" ? "inset " : ""}${px(e.offset?.x ?? 0)} ${px(e.offset?.y ?? 0)} ${px(r)}${text ? "" : ` ${px(e.spread ?? 0)}`} ${rgba(e.color)}`;
        if (!(text && e.type === "INNER_SHADOW")) shadows.push(s);
      }
    } else if (e.type === "LAYER_BLUR") {
      const r = e.blurType === "PROGRESSIVE" ? ((e.startRadius ?? 0) + (e.radius ?? 0)) / 2 : (e.radius ?? 0);
      if (r > 0) layerBlur = Math.max(layerBlur, r);
    } else if (e.type === "BACKGROUND_BLUR") {
      if (e.blurType === "PROGRESSIVE") {
        if ((e.startRadius ?? 0) > 0) out.backdropFilter = `blur(${px((e.startRadius ?? 0) / 2)})`;
      } else if ((e.radius ?? 0) > 0) {
        hasBgBlur = true;
        out.backdropFilter = `blur(${px((e.radius ?? 0) / 2)})`;
      }
    }
  }

  // In Figma, BACKGROUND_BLUR is weighted by the fill's alpha mask: a gradient fill with alpha=0
  // leaves the transparent region sharp instead of blurring the entire bounding box.
  let maskedBgBlur = false;
  if (!text && hasBgBlur && !visible(n.children).length && w > 0 && h > 0) {
    const grad = fills.length === 1 && fills[0].type.startsWith("GRADIENT") ? fills[0] : null;
    if (grad?.gradientStops?.length) {
      const alphas = grad.gradientStops.map((s) => (s.color?.a ?? 1) * (grad.opacity ?? 1));
      if (Math.min(...alphas) < 0.05 && Math.max(...alphas) > 0.2) {
        const m = gradientCss(grad, w, h, true);
        if (m) {
          out.WebkitMaskImage = m;
          out.maskImage = m;
          maskedBgBlur = true;
        }
      }
    }
  }

  if (layerBlur > 0 && !maskedBgBlur) filters.unshift(`blur(${px(layerBlur / 2)})`);
  if (filters.length) out.filter = filters.join(" ");
  if (shadows.length) out[text ? "textShadow" : "boxShadow"] = shadows.join(", ");
}

function glassAttrOf(n: FigmaNode): string {
  const fx = visible(n.effects);
  const glassFx = fx.find((e) => e.type === "GLASS");
  if (!glassFx) return "";
  const refr = glassFx.refractionIntensity ?? glassFx.refraction ?? 0.8;
  const depth =
    glassFx.refractionRadius !== undefined
      ? Math.min(100, Math.round(glassFx.refractionRadius * 2.5))
      : Math.round((glassFx.depth ?? 0.65) * ((glassFx.depth ?? 0.65) > 1 ? 1 : 100));
  const disp = glassFx.chromaticAberration ?? glassFx.dispersion ?? 0.5;
  const frost = Math.round(Math.min(100, (glassFx.radius ?? glassFx.frost ?? 0) * 2));
  const splay = glassFx.splay ?? 0;
  const spec = glassFx.specularIntensity ?? glassFx.lightIntensity ?? 0.8;
  let angle = Math.round(glassFx.specularAngle ?? glassFx.lightAngle ?? -60);
  if (angle > 180) angle -= 360;
  const hasDrop = fx.some((e) => e.type === "DROP_SHADOW");
  return ` data-glass="${attr(
    JSON.stringify({
      style: frost > 15 ? "frosted" : "clear",
      refraction: Math.round(refr * (refr > 1 ? 1 : 100)),
      depth,
      dispersion: Math.round(disp * (disp > 1 ? 1 : 100)),
      frost,
      splay: Math.round(splay * (splay > 1 ? 1 : 100)),
      shadow: hasDrop ? 0 : 55,
      lightAngle: angle,
      lightIntensity: Math.round(spec * (spec > 1 ? 1 : 100)),
    }),
  )}"`;
}

function radiusCss(n: FigmaNode, out: Record<string, string>) {
  let radii: number[] = [];
  if (n.rectangleCornerRadii?.some((r) => r)) {
    out.borderRadius = n.rectangleCornerRadii.map(px).join(" ");
    radii = n.rectangleCornerRadii;
  } else if (n.cornerRadius) {
    out.borderRadius = px(n.cornerRadius);
    radii = [n.cornerRadius];
  }
  if (out.borderRadius) {
    const { w, h } = sizeOf(n);
    const maxR = Math.max(...radii);
    const minR = Math.min(...radii);
    const halfShort = w > 0 && h > 0 ? Math.min(w, h) / 2 : Infinity;
    const shape = maxR > 4 && !(minR >= halfShort - 0.5) ? cornerShapeFromSmoothing(n.cornerSmoothing) : undefined;
    if (shape) out.cornerShape = shape;
  }
}

const ALIGN: Record<string, string> = { MIN: "flex-start", CENTER: "center", MAX: "flex-end", SPACE_BETWEEN: "space-between", BASELINE: "baseline" };
const GRID_ALIGN: Record<string, string> = { MIN: "start", CENTER: "center", MAX: "end" };

/** Record a font family + weight/italic pair for Google Fonts download. */
function noteFont(ctx: Ctx, fam?: string, weight?: number, italic?: boolean) {
  if (!fam || !ctx.fonts) return;
  let set = ctx.fonts.get(fam);
  if (!set) ctx.fonts.set(fam, (set = new Set()));
  const w = typeof weight === "number" && weight >= 100 ? Math.round(weight / 100) * 100 : 400;
  set.add(`${w}${italic ? "i" : ""}`);
}

/** A text style as CSS: font, weight, stretch, size, spacing, line height, OpenType features, case, decoration, position and colour. */
function textCss(t: TypeStyle | undefined, out: Record<string, string>, ctx?: Ctx, base?: TypeStyle) {
  if (!t) return;
  if (t.fontFamily) {
    const quoted = /[\s,]/.test(t.fontFamily) ? `"${t.fontFamily}"` : t.fontFamily;
    out.fontFamily = `${quoted}, ${fallbackFamilyOf(t.fontFamily)}`;
  }
  const resolvedWeight =
    t.fontWeight ??
    (t.semanticWeight === "BOLD" ? 700 : t.semanticWeight === "NORMAL" ? 400 : undefined) ??
    (t.fontStyle ? fontWeightOf(t.fontStyle) : undefined);
  const resolvedItalic =
    t.italic !== undefined
      ? t.italic
      : t.semanticItalic === "ITALIC"
        ? true
        : t.semanticItalic === "NORMAL"
          ? false
          : undefined;
  if (ctx) noteFont(ctx, t.fontFamily ?? base?.fontFamily, resolvedWeight ?? base?.fontWeight, resolvedItalic ?? base?.italic);
  if (t.fontSize) out.fontSize = px(t.fontSize);
  if (resolvedWeight && (t.fontWeight || t.semanticWeight || t.fontStyle)) out.fontWeight = String(resolvedWeight);
  if (resolvedItalic === true) out.fontStyle = "italic";
  else if (base && resolvedItalic === false) out.fontStyle = "normal";
  const stretch = t.fontStyle ? fontStretchOf(t.fontStyle) : undefined;
  if (stretch) out.fontStretch = stretch;
  else if (base && t.fontStyle) out.fontStretch = "normal";
  if (t.letterSpacing) out.letterSpacing = px(t.letterSpacing);
  if (t.lineHeightUnit === "PIXELS" && t.lineHeightPx) out.lineHeight = px(t.lineHeightPx);
  else if (t.lineHeightUnit === "FONT_SIZE_%" && t.lineHeightPercentFontSize) out.lineHeight = String(Math.round(t.lineHeightPercentFontSize) / 100);
  else if (t.lineHeightPercent && t.lineHeightPercent !== 100 && !t.lineHeightUnit) out.lineHeight = String(Math.round(t.lineHeightPercent) / 100);
  if (t.paragraphIndent) out.textIndent = px(t.paragraphIndent);
  if (t.textCase === "UPPER") out.textTransform = "uppercase";
  else if (t.textCase === "LOWER") out.textTransform = "lowercase";
  else if (t.textCase === "TITLE") out.textTransform = "capitalize";
  else if (t.textCase === "SMALL_CAPS" || t.textCase === "SMALL_CAPS_FORCED") out.fontVariant = "small-caps";
  if (t.textDecoration === "UNDERLINE") out.textDecoration = "underline";
  else if (t.textDecoration === "STRIKETHROUGH") out.textDecoration = "line-through";
  else if (base && t.textDecoration === "NONE") out.textDecoration = "none";
  if (t.fontVariantPosition === "SUPER") {
    out.verticalAlign = "super";
    if (!t.fontSize) out.fontSize = "0.75em";
  } else if (t.fontVariantPosition === "SUB") {
    out.verticalAlign = "sub";
    if (!t.fontSize) out.fontSize = "0.75em";
  }
  if (t.opentypeFlags && Object.keys(t.opentypeFlags).length) {
    const feats = Object.entries(t.opentypeFlags)
      .filter(([k]) => /^[A-Za-z0-9]{4}$/.test(k))
      .map(([k, v]) => `"${k.toLowerCase()}" ${v ? 1 : 0}`);
    if (feats.length) out.fontFeatureSettings = feats.join(", ");
  }
  const fill = visible(t.fills).find((p) => p.type === "SOLID");
  if (fill) out.color = rgba(fill.color, fill.opacity ?? 1);
}

/**
 * A text layer's paint (on the layer, not in its text style): a colour, or a gradient or picture
 * shown through the letters.
 */
function textPaint(fills: Paint[] | undefined, ctx: Ctx, out: Record<string, string>, w = 0, h = 0) {
  const list = visible(fills);
  if (!list.length) return;
  if (list.length === 1 && list[0].type === "SOLID") {
    out.color = rgba(list[0].color, list[0].opacity ?? 1);
    return;
  }
  const bg: Record<string, string> = {};
  fillCss(list, ctx, bg, w, h);
  const layers = [bg.backgroundImage, bg.backgroundColor && `linear-gradient(${bg.backgroundColor}, ${bg.backgroundColor})`].filter(Boolean).join(", ");
  if (!layers) return;
  out.backgroundImage = layers;
  if (bg.backgroundSize) out.backgroundSize = `${bg.backgroundSize}${bg.backgroundColor ? ", auto" : ""}`;
  out.WebkitBackgroundClip = "text";
  out.backgroundClip = "text";
  out.color = "transparent";
  out.WebkitTextFillColor = "transparent";
}

const css = (o: Record<string, string>) =>
  Object.entries(o)
    .filter(([, v]) => v !== undefined && v !== "")
    .map(([k, v]) => `${k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}:${v.replace(/"/g, "'")}`)
    .join(";");

const safeLinkUrl = (url?: string) => (url && /^(https?:|mailto:)/i.test(url.trim()) ? url.trim() : undefined);

/** The words, with each run of a different style as a span (plus paragraph spacing, list spacing, indents & hyperlinks). */
function textHtml(n: FigmaNode, ctx: Ctx, w = 0, h = 0): string {
  const chars = n.characters ?? "";
  const overrides = n.characterStyleOverrides ?? [];
  const table = n.styleOverrideTable ?? {};
  const paraGap = n.style?.paragraphSpacing ?? 0;
  const listGap = n.style?.listSpacing ?? 0;
  const lineTypes = n.lineTypes ?? [];
  const lineIndents = n.lineIndentations ?? [];
  const hasLists = lineTypes.some((l) => l === "UNORDERED" || l === "ORDERED");

  const renderRange = (start: number, end: number): string => {
    const runs: { text: string; style: number }[] = [];
    for (let i = start; i < end; i++) {
      const s = overrides[i] ?? 0;
      if (runs.length && runs[runs.length - 1].style === s) runs[runs.length - 1].text += chars[i];
      else runs.push({ text: chars[i], style: s });
    }
    const words = (t: string) => esc(t).replace(/\u2028|\n/g, "<br>");
    return runs
      .map((r) => {
        const t = r.style ? table[String(r.style)] : undefined;
        if (!t) return words(r.text);
        const o: Record<string, string> = {};
        textCss({ ...t, textAlignHorizontal: undefined }, o, ctx, n.style);
        if (t.fills?.length && !o.color) textPaint(t.fills, ctx, o, w, h);
        const href = t.hyperlink?.type === "URL" ? safeLinkUrl(t.hyperlink.url) : undefined;
        let out = Object.keys(o).length ? `<span style="${attr(css(o))}">${words(r.text)}</span>` : words(r.text);
        if (href) out = `<a href="${attr(href)}" style="color:inherit;text-decoration:inherit">${out}</a>`;
        return out;
      })
      .join("");
  };

  if ((paraGap > 0 && chars.includes("\n")) || (listGap > 0 && hasLists) || hasLists) {
    const parts: string[] = [];
    let start = 0;
    let lineIdx = 0;
    let ordNum = 0;
    for (let i = 0; i <= chars.length; i++) {
      if (i < chars.length && chars[i] !== "\n") continue;
      const lt = lineTypes[lineIdx];
      const nextLt = lineTypes[lineIdx + 1];
      const indent = (lineIndents[lineIdx] ?? 0) * 18;
      let prefix = "";
      if (lt === "UNORDERED") {
        ordNum = 0;
        prefix = "• ";
      } else if (lt === "ORDERED") {
        ordNum += 1;
        prefix = `${ordNum}. `;
      } else {
        ordNum = 0;
      }
      const isLast = i === chars.length;
      const body = renderRange(start, i) || "&nbsp;";
      const st: Record<string, string> = { display: "block" };
      const isListItem = lt === "UNORDERED" || lt === "ORDERED";
      const nextIsList = nextLt === "UNORDERED" || nextLt === "ORDERED";
      const gap = isListItem && nextIsList && listGap > 0 ? listGap : paraGap;
      if (!isLast && gap > 0) st.marginBottom = px(gap);
      if (indent > 0) st.paddingLeft = px(indent);
      parts.push(`<span style="${attr(css(st))}">${prefix}${body}</span>`);
      start = i + 1;
      lineIdx++;
    }
    return parts.join("");
  }

  const baseHref = n.style?.hyperlink?.type === "URL" ? safeLinkUrl(n.style.hyperlink.url) : undefined;
  const inner = renderRange(0, chars.length);
  return baseHref ? `<a href="${attr(baseHref)}" style="color:inherit;text-decoration:inherit">${inner}</a>` : inner;
}

// ---------------------------------------------------------------------------------------------
// Inline SVG generation from Figma REST geometry paths (`fillGeometry`, `strokeGeometry`)

const VECTORS = new Set(["VECTOR", "BOOLEAN_OPERATION", "STAR", "LINE", "REGULAR_POLYGON", "POLYGON", "WASHI_TAPE", "TEXT_PATH", "CONNECTOR"]);
const isFlex = (m?: string) => m === "HORIZONTAL" || m === "VERTICAL";
const isGrid = (m?: string) => m === "GRID";
const isLayout = (m?: string) => isFlex(m) || isGrid(m);
const ruleAttr = (rule?: string) => (rule === "EVENODD" || rule === "ODD" ? ' fill-rule="evenodd"' : "");
const CAPS: Record<string, string> = { NONE: "butt", ROUND: "round", SQUARE: "square" };
const JOINS: Record<string, string> = { MITER: "miter", ROUND: "round", BEVEL: "bevel" };

/** A whole ellipse (not an arc or a ring): renders cleanly as a rounded CSS box unless inside a composite SVG. */
const fullEllipse = (n: FigmaNode) =>
  n.type === "ELLIPSE" &&
  !(n.arcData && (n.arcData.innerRadius || Math.abs((n.arcData.endingAngle ?? Math.PI * 2) - (n.arcData.startingAngle ?? 0)) < Math.PI * 2 - 0.01));

/** Whether a node has any paint that needs `/v1/images` fallback (angular gradient on a vector, or PATTERN paint). */
const hasAngularGradient = (n: FigmaNode) =>
  visible(n.fills).some((p) => p.type === "GRADIENT_ANGULAR") ||
  visible(n.strokes).some((p) => p.type === "GRADIENT_ANGULAR");
const hasPatternPaint = (n: FigmaNode) =>
  visible(n.fills).some((p) => p.type === "PATTERN") ||
  visible(n.strokes).some((p) => p.type === "PATTERN");

/** Whether a vector/shape node carries inline path geometry (or is a primitive we can draw without `/v1/images`). */
function hasInlineGeometry(n: FigmaNode): boolean {
  if (hasAngularGradient(n) || hasPatternPaint(n)) return false;
  if ((n.fillGeometry?.length ?? 0) > 0 || (n.strokeGeometry?.length ?? 0) > 0) return true;
  if (n.type === "LINE") return true;
  if (n.type === "ELLIPSE" && !fullEllipse(n)) return true;
  if (n.type === "TEXT_PATH" || n.type === "CONNECTOR") return false;
  // Empty geometry arrays returned by `geometry=paths` with no visible paints: nothing to fetch.
  if (Array.isArray(n.fillGeometry) && Array.isArray(n.strokeGeometry) && !visible(n.fills).length && !visible(n.strokes).length) return true;
  return false;
}

/** Whether a node or its descendants contain a vector or non-full ellipse. */
function hasVector(n: FigmaNode): boolean {
  if (VECTORS.has(n.type) || (n.type === "ELLIPSE" && !fullEllipse(n))) return true;
  return visible(n.children).some(hasVector);
}

/** Whether a node's subtree is purely shapes that can be composited inline into ONE `<svg>`. */
function canCompositeSubtree(n: FigmaNode): boolean {
  const kids = visible(n.children);
  if (!kids.length) return false;
  return kids.every((c) => {
    if (c.type === "SLICE") return true;
    if (!c.relativeTransform) return false;
    if (visible(c.effects).some((e) => e.type === "BACKGROUND_BLUR" || e.type === "GLASS" || e.type === "NOISE" || e.type === "TEXTURE")) return false;
    if (hasPatternPaint(c)) return false;
    if (VECTORS.has(c.type)) return hasInlineGeometry(c);
    if (c.type === "ELLIPSE" || c.type === "RECTANGLE") {
      return !visible(c.fills).some((p) => p.type === "IMAGE" || p.type === "VIDEO") && !hasAngularGradient(c);
    }
    if (c.type === "GROUP" || c.type === "FRAME" || c.type === "INSTANCE" || c.type === "COMPONENT") {
      if (isLayout(c.layoutMode)) return false;
      if (visible(c.fills).some((p) => p.type === "IMAGE" || p.type === "VIDEO")) return false;
      if (hasAngularGradient(c)) return false;
      const sub = visible(c.children);
      return sub.length ? canCompositeSubtree(c) : !visible(c.effects).length;
    }
    return false;
  });
}

/** A transparent icon/logo container whose children are all inline-drawable shapes (collapsed into one `<svg>`). */
function canCompositeSvg(n: FigmaNode, parent: FigmaNode | null, w: number, h: number): boolean {
  if (!parent || isLayout(n.layoutMode)) return false;
  if (w > 480 || h > 480) return false;
  if (!["GROUP", "FRAME", "INSTANCE", "COMPONENT"].includes(n.type)) return false;
  if (hasPatternPaint(n)) return false;
  // Keep styled card frames (with fills/strokes/shadows/radius) as editable frame layers; collapse only transparent icon wrappers & groups.
  if (n.type !== "GROUP") {
    if (effectiveFills(n).length || visible(n.strokes).length || visible(n.effects).length || n.cornerRadius || n.rectangleCornerRadii?.some((r) => r)) return false;
  } else if (visible(n.effects).some((e) => e.type === "BACKGROUND_BLUR" || e.type === "GLASS" || e.type === "NOISE" || e.type === "TEXTURE")) {
    return false;
  }
  return hasVector(n) && canCompositeSubtree(n);
}

/** Legacy shape-only check used only when nodes lack `geometry=paths` (for `/v1/images` fallback). */
function onlyShapesLegacy(n: FigmaNode): boolean {
  const kids = visible(n.children).filter((k) => k.type !== "SLICE");
  if (!kids.length) return false;
  return kids.every(
    (c) =>
      VECTORS.has(c.type) ||
      ((c.type === "GROUP" || c.type === "FRAME" || c.type === "INSTANCE" || c.type === "COMPONENT") &&
        !visible(c.fills).some((p) => p.type === "IMAGE") &&
        (onlyShapesLegacy(c) || !visible(c.children).length) &&
        !isLayout(c.layoutMode)) ||
      (["ELLIPSE", "RECTANGLE"].includes(c.type) && !visible(c.fills).some((p) => p.type === "IMAGE")),
  );
}

/** SVG paint definition (solid colour, or linear/radial gradient added to `defs`). */
function svgPaint(ctx: Ctx, p: Paint, w: number, h: number, defs: string[]): { fill: string; opacity?: number } | null {
  if (p.type === "SOLID") {
    return { fill: rgbOnly(p.color), opacity: (p.color?.a ?? 1) * (p.opacity ?? 1) };
  }
  if (p.type.startsWith("GRADIENT") && p.gradientStops?.length) {
    const id = `fg${nextUid(ctx)}`;
    const stops = p.gradientStops
      .map((s) => `<stop offset="${num(s.position)}" stop-color="${rgbOnly(s.color)}" stop-opacity="${num((s.color?.a ?? 1) * (p.opacity ?? 1))}"/>`)
      .join("");
    const [a, b, c] = p.gradientHandlePositions ?? [];
    if (p.type === "GRADIENT_LINEAR") {
      const x1 = (a?.x ?? 0.5) * w;
      const y1 = (a?.y ?? 0) * h;
      const x2 = (b?.x ?? 0.5) * w;
      const y2 = (b?.y ?? 1) * h;
      defs.push(`<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${num(x1)}" y1="${num(y1)}" x2="${num(x2)}" y2="${num(y2)}">${stops}</linearGradient>`);
    } else {
      const cx = (a?.x ?? 0.5) * w;
      const cy = (a?.y ?? 0.5) * h;
      const ux = ((b?.x ?? 1) - (a?.x ?? 0.5)) * w;
      const uy = ((b?.y ?? 0.5) - (a?.y ?? 0.5)) * h;
      const vx = ((c?.x ?? 0.5) - (a?.x ?? 0.5)) * w;
      const vy = ((c?.y ?? 1) - (a?.y ?? 0.5)) * h;
      defs.push(`<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="1" gradientTransform="matrix(${num(ux)} ${num(uy)} ${num(vx)} ${num(vy)} ${num(cx)} ${num(cy)})">${stops}</radialGradient>`);
    }
    return { fill: `url(#${id})` };
  }
  return null;
}

function svgMaskOf(ctx: Ctx, defs: string[], content: string, w: number, h: number, sw = 0): string {
  const id = `fm${nextUid(ctx)}`;
  const pad = Math.max(w, h, sw * 4, 256);
  const mw = Math.max(1, w) + 2 * pad;
  const mh = Math.max(1, h) + 2 * pad;
  defs.push(`<mask id="${id}" maskUnits="userSpaceOnUse" x="${num(-pad)}" y="${num(-pad)}" width="${num(mw)}" height="${num(mh)}"><rect x="${num(-pad)}" y="${num(-pad)}" width="${num(mw)}" height="${num(mh)}" fill="white"/>${content}</mask>`);
  return id;
}

/** Local dimensions of a node (`size` when `geometry=paths` was requested, else `absoluteBoundingBox`). */
function sizeOf(n: FigmaNode): { w: number; h: number } {
  if (n.size) return { w: n.size.x, h: n.size.y };
  const b = n.absoluteBoundingBox;
  return { w: b?.width ?? 0, h: b?.height ?? 0 };
}

/** Synthesize fill/stroke path strings for a primitive shape when `fillGeometry`/`strokeGeometry` are omitted. */
function primitivePaths(n: FigmaNode, w: number, h: number): { fills: GeometryPath[]; strokeD: string } {
  if (n.type === "RECTANGLE") {
    const r = n.cornerRadius ?? 0;
    const radii: [number, number, number, number] = n.rectangleCornerRadii ?? [r, r, r, r];
    const o = rectOutline(w, h, radii);
    return { fills: o.fills.map((f) => ({ path: f.d, windingRule: f.rule === "ODD" ? "EVENODD" : "NONZERO" })), strokeD: o.stroke };
  }
  if (n.type === "ELLIPSE") {
    const o = ellipseOutline(w, h, n.arcData);
    return { fills: o.fills.map((f) => ({ path: f.d, windingRule: f.rule === "ODD" ? "EVENODD" : "NONZERO" })), strokeD: o.stroke };
  }
  if (n.type === "LINE") {
    const o = lineOutline(w);
    return { fills: [], strokeD: o.stroke };
  }
  if (n.type === "STAR") {
    const o = starOutline(w, h, 5, 0.382, n.cornerRadius ?? 0);
    return { fills: o.fills.map((f) => ({ path: f.d, windingRule: "NONZERO" })), strokeD: o.stroke };
  }
  if (n.type === "REGULAR_POLYGON" || n.type === "POLYGON") {
    const o = starOutline(w, h, 3, null, n.cornerRadius ?? 0);
    return { fills: o.fills.map((f) => ({ path: f.d, windingRule: "NONZERO" })), strokeD: o.stroke };
  }
  return { fills: [], strokeD: "" };
}

/** Render a single vector/shape's fillGeometry + strokeGeometry into SVG elements, recording bounds in `boundsAcc`. */
function shapePaths(
  ctx: Ctx,
  n: FigmaNode,
  defs: string[],
  boundsMat: M,
  boundsAcc: { minX: number; minY: number; maxX: number; maxY: number },
): string {
  const { w, h } = sizeOf(n);
  const out: string[] = [];
  const hasStoredFill = (n.fillGeometry?.length ?? 0) > 0;
  const hasStoredStroke = (n.strokeGeometry?.length ?? 0) > 0;
  const prim = !hasStoredFill ? primitivePaths(n, w, h) : null;
  const fillGeos: GeometryPath[] = hasStoredFill ? n.fillGeometry! : prim?.fills ?? [];
  const strokeGeos: GeometryPath[] = hasStoredStroke ? n.strokeGeometry! : [];
  const ownFills = effectiveFills(n);

  // 1. Fills (each region may have its own override paints via fillOverrideTable).
  for (const g of fillGeos) {
    if (!g.path) continue;
    accumulatePathBounds(g.path, boundsMat, boundsAcc);
    let paintList = ownFills;
    if (g.overrideID !== undefined && n.fillOverrideTable && String(g.overrideID) in n.fillOverrideTable) {
      const ov = n.fillOverrideTable[String(g.overrideID)];
      paintList = ov === null ? [] : ov?.fills ? visible(ov.fills) : ownFills;
    }
    for (const p of paintList) {
      const bm = p.blendMode && BLEND[p.blendMode] ? ` style="mix-blend-mode:${BLEND[p.blendMode]}"` : "";
      if (p.type === "IMAGE" || p.type === "VIDEO") {
        const { file, bakedCrop } = resolveImagePaint(p, ctx, w, h);
        if (!file) {
          ctx.warnings.add("Some pictures couldn't be fetched from Figma; they're left empty.");
          continue;
        }
        const cid = `fc${nextUid(ctx)}`;
        defs.push(`<clipPath id="${cid}"><path d="${g.path}"${ruleAttr(g.windingRule)}/></clipPath>`);
        // Baked filtered images already carry per-fill opacity; only apply SVG opacity when unbaked.
        const baked = ctx.filteredImages && paintAdjustOf(p, w, h) && ctx.filteredImages.has(filteredImageKey(p.gifRef || p.imageRef || "", paintAdjustOf(p, w, h)!));
        const op = !baked && p.opacity !== undefined && p.opacity < 1 ? ` opacity="${num(p.opacity)}"` : "";
        const it = toM(p.imageTransform);
        if (bakedCrop) {
          out.push(`<g clip-path="url(#${cid})"${op}${bm}><image href="${attr(file)}" width="${num(w)}" height="${num(h)}" preserveAspectRatio="none"/></g>`);
        } else if (it && (p.scaleMode === "STRETCH" || p.scaleMode === "CROP") && w > 0 && h > 0) {
          const sx = 1 / (Math.abs(it.m00) || 1);
          const sy = 1 / (Math.abs(it.m11) || 1);
          const iw = sx * w;
          const ih = sy * h;
          const ix = -it.m02 * iw;
          const iy = -it.m12 * ih;
          out.push(`<g clip-path="url(#${cid})"${op}${bm}><image href="${attr(file)}" x="${num(ix)}" y="${num(iy)}" width="${num(iw)}" height="${num(ih)}" preserveAspectRatio="none"/></g>`);
        } else {
          const par = p.scaleMode === "FIT" ? "xMidYMid meet" : p.scaleMode === "STRETCH" ? "none" : "xMidYMid slice";
          out.push(`<g clip-path="url(#${cid})"${op}${bm}><image href="${attr(file)}" width="${num(w)}" height="${num(h)}" preserveAspectRatio="${par}"/></g>`);
        }
        continue;
      }
      const sp = svgPaint(ctx, p, w, h, defs);
      if (!sp) continue;
      const op = sp.opacity !== undefined && sp.opacity < 1 ? ` fill-opacity="${num(sp.opacity)}"` : "";
      out.push(`<path d="${g.path}" fill="${sp.fill}"${op}${ruleAttr(g.windingRule)}${bm}/>`);
    }
  }

  // 2. Strokes: `strokeGeometry` is Figma's expanded outline (including arrows, dashes, joins);
  // for INSIDE/OUTSIDE on closed shapes Figma emits a 2× centered band that must be clipped/masked against fillGeometry.
  const strokes = visible(n.strokes);
  const sw = n.strokeWeight ?? 1;
  if (!strokes.length || !(sw > 0)) return out.join("");
  const closed = n.type !== "LINE" && fillGeos.length > 0;
  const align = closed ? n.strokeAlign ?? "CENTER" : "CENTER";
  const area = fillGeos.map((g) => `<path d="${g.path}"${ruleAttr(g.windingRule)}/>`).join("");
  let wrap = (x: string) => x;
  if (align === "INSIDE" && area) {
    const id = `fi${nextUid(ctx)}`;
    defs.push(`<clipPath id="${id}">${area}</clipPath>`);
    wrap = (x) => `<g clip-path="url(#${id})">${x}</g>`;
  } else if (align === "OUTSIDE" && area) {
    const id = svgMaskOf(ctx, defs, fillGeos.map((g) => `<path d="${g.path}"${ruleAttr(g.windingRule)} fill="black"/>`).join(""), w, h, sw);
    wrap = (x) => `<g mask="url(#${id})">${x}</g>`;
  }

  if (strokeGeos.length) {
    for (const g of strokeGeos) if (g.path) accumulatePathBounds(g.path, boundsMat, boundsAcc);
    for (const p of strokes) {
      const sp = svgPaint(ctx, p, w, h, defs);
      if (!sp) continue;
      const op = sp.opacity !== undefined && sp.opacity < 1 ? ` fill-opacity="${num(sp.opacity)}"` : "";
      const bm = p.blendMode && BLEND[p.blendMode] ? ` style="mix-blend-mode:${BLEND[p.blendMode]}"` : "";
      for (const g of strokeGeos) {
        if (g.path) out.push(wrap(`<path d="${g.path}" fill="${sp.fill}"${op}${ruleAttr(g.windingRule)}${bm}/>`));
      }
    }
  } else if (prim?.strokeD) {
    // Fallback stroked primitive (e.g. LINE or RECTANGLE without strokeGeometry).
    const width = align === "CENTER" ? sw : 2 * sw;
    const half = align === "INSIDE" ? 0 : sw;
    accumulatePathBounds(prim.strokeD, boundsMat, boundsAcc);
    if (Number.isFinite(boundsAcc.minX) && half > 0) {
      boundsAcc.minX -= half;
      boundsAcc.minY -= half;
      boundsAcc.maxX += half;
      boundsAcc.maxY += half;
    }
    const dash = n.strokeDashes?.length ? ` stroke-dasharray="${n.strokeDashes.map(num).join(" ")}"` : "";
    const cap = CAPS[n.strokeCap ?? "NONE"] ?? "butt";
    const join = JOINS[n.strokeJoin ?? "MITER"] ?? "miter";
    for (const p of strokes) {
      const sp = svgPaint(ctx, p, w, h, defs);
      if (!sp) continue;
      const op = sp.opacity !== undefined && sp.opacity < 1 ? ` stroke-opacity="${num(sp.opacity)}"` : "";
      out.push(wrap(`<path d="${prim.strokeD}" fill="none" stroke="${sp.fill}" stroke-width="${num(width)}" stroke-linecap="${cap}" stroke-linejoin="${join}" stroke-miterlimit="4"${dash}${op}/>`));
    }
  }
  return out.join("");
}

/** A child node inside a composite `<svg>`, placed relative to its enclosing Figma coordinate container. */
function svgChild(
  ctx: Ctx,
  n: FigmaNode,
  containerMat: M,
  defs: string[],
  boundsAcc: { minX: number; minY: number; maxX: number; maxY: number },
): string {
  if (n.visible === false || n.type === "SLICE") return "";
  const op = n.opacity !== undefined && n.opacity < 1 ? ` opacity="${num(n.opacity)}"` : "";
  const bm = n.blendMode && BLEND[n.blendMode] ? ` style="mix-blend-mode:${BLEND[n.blendMode]}"` : "";
  // A GROUP does not create a new coordinate space in Figma REST API: its children's relativeTransform
  // is still relative to the nearest enclosing FRAME/COMPONENT/INSTANCE/CANVAS.
  if (n.type === "GROUP") {
    const inner = svgChildren(ctx, visible(n.children), containerMat, defs, boundsAcc);
    return op || bm ? `<g${op}${bm}>${inner}</g>` : inner;
  }
  const rt = toM(n.relativeTransform) ?? ID;
  const mat = matMul(containerMat, rt);
  const tf = `matrix(${num(mat.m00)} ${num(mat.m10)} ${num(mat.m01)} ${num(mat.m11)} ${num(mat.m02)} ${num(mat.m12)})`;
  const { w, h } = sizeOf(n);
  if (COORD_CONTAINERS.has(n.type)) {
    const r = n.cornerRadius ? ` rx="${num(n.cornerRadius)}"` : "";
    let inner = effectiveFills(n).length || visible(n.strokes).length ? shapePaths(ctx, { ...n, type: "RECTANGLE" }, defs, mat, boundsAcc) : "";
    const body = svgChildren(ctx, visible(n.children), ID, defs, { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity });
    accumulateSubtreeBounds(n, mat, boundsAcc);
    if (n.clipsContent && w > 0 && h > 0) {
      const cid = `fk${nextUid(ctx)}`;
      defs.push(`<clipPath id="${cid}"><rect width="${num(w)}" height="${num(h)}"${r}/></clipPath>`);
      inner += `<g clip-path="url(#${cid})">${body}</g>`;
    } else {
      inner += body;
    }
    return `<g transform="${tf}"${op}${bm}>${inner}</g>`;
  }
  const inner = shapePaths(ctx, n, defs, mat, boundsAcc);
  return inner ? `<g transform="${tf}"${op}${bm}>${inner}</g>` : "";
}

function accumulateSubtreeBounds(
  container: FigmaNode,
  containerToSvg: M,
  boundsAcc: { minX: number; minY: number; maxX: number; maxY: number },
) {
  const walk = (node: FigmaNode, cm: M) => {
    for (const c of visible(node.children)) {
      if (c.isMask || c.type === "SLICE") continue;
      if (c.type === "GROUP") {
        walk(c, cm);
        continue;
      }
      const m = matMul(cm, toM(c.relativeTransform) ?? ID);
      if (COORD_CONTAINERS.has(c.type)) {
        walk(c, m);
      } else {
        for (const g of c.fillGeometry ?? []) if (g.path) accumulatePathBounds(g.path, m, boundsAcc);
        for (const g of c.strokeGeometry ?? []) if (g.path) accumulatePathBounds(g.path, m, boundsAcc);
      }
    }
  };
  walk(container, containerToSvg);
}

/** Siblings inside a composite `<svg>`, honouring `isMask` layers as `<clipPath>` scopes. */
function svgChildren(
  ctx: Ctx,
  kids: FigmaNode[],
  containerMat: M,
  defs: string[],
  boundsAcc: { minX: number; minY: number; maxX: number; maxY: number },
): string {
  const parts: string[] = [];
  let clip = "";
  for (const k of kids) {
    if (k.type === "SLICE") continue;
    if (k.isMask) {
      const cid = `fm${nextUid(ctx)}`;
      const rt = toM(k.relativeTransform) ?? ID;
      const mat = matMul(containerMat, rt);
      const { w, h } = sizeOf(k);
      const geos = (k.fillGeometry?.length ? k.fillGeometry : primitivePaths(k, w, h).fills).filter((g) => g.path);
      if (geos.length) {
        const tf = `matrix(${num(mat.m00)} ${num(mat.m10)} ${num(mat.m01)} ${num(mat.m11)} ${num(mat.m02)} ${num(mat.m12)})`;
        defs.push(`<clipPath id="${cid}"><g transform="${tf}">${geos.map((g) => `<path d="${g.path}"${ruleAttr(g.windingRule)}/>`).join("")}</g></clipPath>`);
        clip = cid;
      }
      continue;
    }
    const s = svgChild(ctx, k, containerMat, defs, boundsAcc);
    if (s) parts.push(clip ? `<g clip-path="url(#${clip})">${s}</g>` : s);
  }
  return parts.join("");
}

/** Render a standalone vector/shape or composite icon group as an inline `<svg>` element. */
function inlineSvgHtml(
  ctx: Ctx,
  n: FigmaNode,
  st: Record<string, string>,
  b: { x: number; y: number; w: number; h: number },
  turn: M | null,
  groupOriginInContainer: { x: number; y: number } | null,
  maskAttr: string,
  nameAttr: string,
): string {
  const defs: string[] = [];
  const boundsAcc = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  const turnMat: M = turn ? { m00: turn.m00, m01: turn.m01, m02: -b.x, m10: turn.m10, m11: turn.m11, m12: -b.y } : ID;
  let body = "";
  if (n.type === "GROUP") {
    const ox = groupOriginInContainer?.x ?? 0;
    const oy = groupOriginInContainer?.y ?? 0;
    const containerMat: M = { m00: 1, m01: 0, m02: -ox, m10: 0, m11: 1, m12: -oy };
    body = svgChildren(ctx, visible(n.children), containerMat, defs, boundsAcc);
  } else if (COORD_CONTAINERS.has(n.type)) {
    const inner = svgChildren(ctx, visible(n.children), ID, defs, { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity });
    accumulateSubtreeBounds(n, turnMat, boundsAcc);
    if (n.clipsContent && sizeOf(n).w > 0 && sizeOf(n).h > 0) {
      const { w, h } = sizeOf(n);
      const cid = `fk${nextUid(ctx)}`;
      defs.push(`<clipPath id="${cid}"><rect width="${num(w)}" height="${num(h)}"/></clipPath>`);
      body = `<g clip-path="url(#${cid})">${inner}</g>`;
    } else {
      body = inner;
    }
    if (turn) body = `<g transform="matrix(${num(turn.m00)} ${num(turn.m10)} ${num(turn.m01)} ${num(turn.m11)} ${num(-b.x)} ${num(-b.y)})">${body}</g>`;
  } else {
    body = shapePaths(ctx, n, defs, turnMat, boundsAcc);
    if (turn && body) body = `<g transform="matrix(${num(turn.m00)} ${num(turn.m10)} ${num(turn.m01)} ${num(turn.m11)} ${num(-b.x)} ${num(-b.y)})">${body}</g>`;
  }

  // Expand viewBox tightly for any stroke/arrow overhang or zero-thickness LINE, compensating position/margin
  // so layout footprint stays identical to Figma's box.
  const capPad = Math.max(256, Math.max(b.w, b.h) * 2);
  let padL = Number.isFinite(boundsAcc.minX) ? Math.min(capPad, Math.max(0, Math.ceil(-boundsAcc.minX))) : 0;
  let padT = Number.isFinite(boundsAcc.minY) ? Math.min(capPad, Math.max(0, Math.ceil(-boundsAcc.minY))) : 0;
  let padR = Number.isFinite(boundsAcc.maxX) ? Math.min(capPad, Math.max(0, Math.ceil(boundsAcc.maxX - b.w))) : 0;
  let padB = Number.isFinite(boundsAcc.maxY) ? Math.min(capPad, Math.max(0, Math.ceil(boundsAcc.maxY - b.h))) : 0;
  if (b.w + padL + padR < 1 && visible(n.strokes).length) {
    const extra = Math.ceil((n.strokeWeight ?? 1) / 2);
    padL = Math.max(padL, extra);
    padR = Math.max(padR, extra);
  }
  if (b.h + padT + padB < 1 && visible(n.strokes).length) {
    const extra = Math.ceil((n.strokeWeight ?? 1) / 2);
    padT = Math.max(padT, extra);
    padB = Math.max(padB, extra);
  }
  const svgW = Math.max(0.01, b.w + padL + padR);
  const svgH = Math.max(0.01, b.h + padT + padB);
  st.width = px(svgW);
  st.height = px(svgH);
  if (padL || padT || padR || padB) {
    if (st.position === "absolute") {
      st.left = px((parseFloat(st.left ?? "0") || 0) - padL);
      st.top = px((parseFloat(st.top ?? "0") || 0) - padT);
    } else {
      const mT = (parseFloat(st.marginTop ?? "0") || 0) - padT;
      const mL = (parseFloat(st.marginLeft ?? "0") || 0) - padL;
      st.margin = `${px(mT)} ${px(-padR)} ${px(-padB)} ${px(mL)}`;
      delete st.marginTop;
      delete st.marginLeft;
    }
  }

  // Apply Figma effects on vector/SVG layers (blur, drop-shadow, background blur, glass).
  const filters: string[] = [];
  for (const e of [...visible(n.effects)].reverse()) {
    if (e.type === "LAYER_BLUR" && (e.radius ?? 0) > 0) filters.push(`blur(${px((e.radius ?? 0) / 2)})`);
    else if (e.type === "DROP_SHADOW") filters.push(`drop-shadow(${px(e.offset?.x ?? 0)} ${px(e.offset?.y ?? 0)} ${px((e.radius ?? 0) / 2)} ${rgba(e.color)})`);
    else if (e.type === "BACKGROUND_BLUR" && (e.radius ?? 0) > 0) st.backdropFilter = `blur(${px((e.radius ?? 0) / 2)})`;
  }
  if (filters.length) st.filter = filters.join(" ");
  st.overflow = "visible";

  return `<svg${nameAttr}${maskAttr}${glassAttrOf(n)} xmlns="http://www.w3.org/2000/svg" width="${num(svgW)}" height="${num(svgH)}" viewBox="${num(-padL)} ${num(-padT)} ${num(svgW)} ${num(svgH)}" fill="none" style="${attr(css(st))}">${defs.length ? `<defs>${defs.join("")}</defs>` : ""}${body}</svg>`;
}

/**
 * Nodes Figma still needs to draw via `/v1/images?format=svg`: only vectors/shapes that lack inline
 * `fillGeometry`/`strokeGeometry`, use PATTERN fills, use angular gradients on a vector, or are
 * unexpanded `TEXT_PATH`/`CONNECTOR` nodes. With `?geometry=paths`, this returns `[]` for almost all real Figma files.
 */
export function svgNodes(root: FigmaNode, out: string[] = []): string[] {
  for (const c of visible(root.children)) {
    if (c.type === "SLICE") continue;
    if (c.type === "SECTION" && c.sectionContentsHidden) continue;
    const { w, h } = sizeOf(c);
    if (hasPatternPaint(c)) {
      out.push(c.id);
      continue;
    }
    if (canCompositeSvg(c, root, w, h)) continue;
    if (VECTORS.has(c.type)) {
      if (!hasInlineGeometry(c)) out.push(c.id);
      continue;
    }
    if (c.type === "ELLIPSE" && !fullEllipse(c)) {
      if (!hasInlineGeometry(c)) out.push(c.id);
      continue;
    }
    if (c.type === "TRANSFORM_GROUP" && !visible(c.children).length) {
      out.push(c.id);
      continue;
    }
    const box = c.absoluteBoundingBox;
    if (!c.isMask && c.type !== "TEXT" && onlyShapesLegacy(c) && hasVector(c) && box && box.width <= 400 && box.height <= 400 && !canCompositeSubtree(c)) {
      out.push(c.id);
      continue;
    }
    svgNodes(c, out);
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// Node tree conversion

interface SpaceOrigin {
  x: number;
  y: number;
}

/** Resolve horizontal/vertical sizing mode, supporting both modern `layoutSizing*` and legacy `*AxisSizingMode`. */
function ownSizing(n: FigmaNode, axis: "H" | "V"): "FIXED" | "HUG" | "FILL" | undefined {
  const direct = axis === "H" ? n.layoutSizingHorizontal : n.layoutSizingVertical;
  if (direct) return direct;
  if (!isFlex(n.layoutMode)) return undefined;
  const horiz = n.layoutMode === "HORIZONTAL";
  const mode = (axis === "H") === horiz ? n.primaryAxisSizingMode : n.counterAxisSizingMode;
  return mode === "AUTO" ? "HUG" : mode === "FIXED" ? "FIXED" : undefined;
}

/** Determine whether a flex parent hugs along a given axis (has auto CSS size on that axis). */
function parentHugsAxis(parent: FigmaNode, axis: "H" | "V"): boolean {
  if (!isFlex(parent.layoutMode)) return false;
  const kids = visible(parent.children).filter((k) => k.type !== "SLICE");
  if (!kids.some((c) => c.layoutPositioning !== "ABSOLUTE")) return false;
  return ownSizing(parent, axis) === "HUG";
}

/** Compute a node's transform relative to its HTML parent, accounting for Figma `GROUP` pass-through coordinates. */
function localTransform(n: FigmaNode, parent: FigmaNode | null, spaceOrigin: SpaceOrigin): M {
  const rt = toM(n.relativeTransform);
  if (rt) {
    if (!parent) return { ...rt, m02: 0, m12: 0 };
    return { ...rt, m02: rt.m02 - spaceOrigin.x, m12: rt.m12 - spaceOrigin.y };
  }
  const box = n.absoluteBoundingBox;
  const pbox = parent?.absoluteBoundingBox;
  const dx = parent && box && pbox ? box.x - pbox.x : 0;
  const dy = parent && box && pbox ? box.y - pbox.y : 0;
  if (n.rotation && Math.abs(n.rotation) > 1e-4) {
    const rad = n.rotation;
    const c = Math.cos(rad);
    const s = Math.sin(rad);
    return { m00: c, m01: -s, m02: dx, m10: s, m11: c, m12: dy };
  }
  return { m00: 1, m01: 0, m02: dx, m10: 0, m11: 1, m12: dy };
}

/** Apply CSS grid child placement and alignment properties when sitting inside a `GRID` frame. */
function applyGridChildCss(n: FigmaNode, st: Record<string, string>) {
  if (n.gridColumnAnchorIndex !== undefined) {
    const start = n.gridColumnAnchorIndex + 1;
    st.gridColumn = n.gridColumnSpan && n.gridColumnSpan > 1 ? `${start} / span ${n.gridColumnSpan}` : String(start);
  } else if (n.gridColumnSpan && n.gridColumnSpan > 1) {
    st.gridColumn = `span ${n.gridColumnSpan}`;
  }
  if (n.gridRowAnchorIndex !== undefined) {
    const start = n.gridRowAnchorIndex + 1;
    st.gridRow = n.gridRowSpan && n.gridRowSpan > 1 ? `${start} / span ${n.gridRowSpan}` : String(start);
  } else if (n.gridRowSpan && n.gridRowSpan > 1) {
    st.gridRow = `span ${n.gridRowSpan}`;
  }
  if (n.gridChildHorizontalAlign && GRID_ALIGN[n.gridChildHorizontalAlign]) st.justifySelf = GRID_ALIGN[n.gridChildHorizontalAlign];
  if (n.gridChildVerticalAlign && GRID_ALIGN[n.gridChildVerticalAlign]) st.alignSelf = GRID_ALIGN[n.gridChildVerticalAlign];
}

/** One node (and what's in it) as HTML. `parent` is its frame, for where it sits and how it's laid out. */
export function nodeHtml(
  n: FigmaNode,
  parent: FigmaNode | null,
  ctx: Ctx,
  spaceOrigin: SpaceOrigin = { x: 0, y: 0 },
  extraStyle?: Record<string, string>,
): string {
  if (n.visible === false || n.type === "SLICE") return "";
  const box = n.absoluteBoundingBox;
  if (!box && !n.size) return "";
  const { w, h } = sizeOf(n);
  const t = localTransform(n, parent, spaceOrigin);
  const st: Record<string, string> = extraStyle ? { ...extraStyle } : {};
  const inFlex = Boolean(parent && isFlex(parent.layoutMode) && n.layoutPositioning !== "ABSOLUTE");
  const inGrid = Boolean(parent && isGrid(parent.layoutMode) && n.layoutPositioning !== "ABSOLUTE");
  const inFlow = inFlex || inGrid;
  const isGroup = n.type === "GROUP";
  const turned = Boolean(parent) && isTurned(t);
  const bounds = turnedBounds(t, w, h);

  // Whether this node will be drawn as an SVG layer (fetched fallback, inline geometry, or composite icon).
  const fetchedSvg = ctx.svgs[n.id];
  const composite = !fetchedSvg && canCompositeSvg(n, parent, w, h);
  const vectorLeaf = !fetchedSvg && (VECTORS.has(n.type) || (n.type === "ELLIPSE" && !fullEllipse(n)));
  const drawnAsSvg = Boolean(fetchedSvg) || composite || vectorLeaf;

  const maskKind = n.maskType === "ALPHA" ? "alpha" : n.maskType === "LUMINANCE" ? "luminance" : "vector";
  const maskAttr = parent && n.isMask ? ` data-mask="${maskKind}"` : "";
  const nameAttr = ` data-name="${attr(n.name)}"`;

  if (n.opacity !== undefined && n.opacity < 1) st.opacity = num(n.opacity);
  if (n.blendMode && BLEND[n.blendMode]) st.mixBlendMode = BLEND[n.blendMode];
  if (inGrid) applyGridChildCss(n, st);

  // Negative itemSpacing in auto layout (overlapping siblings) → negative margin (CSS gap cannot be negative).
  if (inFlex && parent && (parent.itemSpacing ?? 0) < 0 && parent.primaryAxisAlignItems !== "SPACE_BETWEEN") {
    const row = parent.layoutMode === "HORIZONTAL";
    const flow = visible(parent.children).filter((k) => k.type !== "SLICE" && k.layoutPositioning !== "ABSOLUTE");
    const idx = flow.findIndex((k) => k.id === n.id);
    if (idx > 0) {
      const along = (k: FigmaNode) => (row ? sizeOf(k).w : sizeOf(k).h);
      const overlap = Math.min(-(parent.itemSpacing ?? 0), along(n), along(flow[idx - 1]));
      st[row ? "marginLeft" : "marginTop"] = px(-overlap);
    }
  }

  // SVG layers (inline geometry paths, composite icon groups, or `/v1/images` fallback).
  if (drawnAsSvg) {
    if (parent && !inFlow) {
      st.position = "absolute";
      st.left = px(t.m02 + bounds.x);
      st.top = px(t.m12 + bounds.y);
    }
    if (inFlex && parent) {
      const row = parent.layoutMode === "HORIZONTAL";
      const sizeH = n.layoutSizingHorizontal ?? (row ? (n.layoutGrow ? "FILL" : "FIXED") : n.layoutAlign === "STRETCH" ? "FILL" : "FIXED");
      const sizeV = n.layoutSizingVertical ?? (!row ? (n.layoutGrow ? "FILL" : "FIXED") : n.layoutAlign === "STRETCH" ? "FILL" : "FIXED");
      if (sizeH === "FILL" && row && !parentHugsAxis(parent, "H")) (st.flexGrow = "1"), (st.flexBasis = "0");
      else if (sizeH === "FILL" && !row) st.alignSelf = "stretch";
      if (sizeV === "FILL" && !row && !parentHugsAxis(parent, "V")) (st.flexGrow = "1"), (st.flexBasis = "0");
      else if (sizeV === "FILL" && row) st.alignSelf = "stretch";
      if (!st.alignSelf && n.layoutAlign && ALIGN[n.layoutAlign]) st.alignSelf = ALIGN[n.layoutAlign];
      st.flexShrink = "0";
    }
    if (fetchedSvg) {
      const sw = Math.round(bounds.w * 100) / 100;
      const sh = Math.round(bounds.h * 100) / 100;
      if (!st.flexGrow || parent?.layoutMode !== "HORIZONTAL") st.width = px(bounds.w);
      if (!st.flexGrow || parent?.layoutMode !== "VERTICAL") st.height = px(bounds.h);
      return fetchedSvg.replace(/<svg\b([^>]*)>/i, (_m, a: string) => `<svg${a.replace(/\s(width|height)="[^"]*"/g, "")} width="${sw}" height="${sh}"${nameAttr}${maskAttr} style="${attr(css(st))}">`);
    }
    // Safety guard: a vector leaf with no geometry and no fetched SVG never becomes a solid colored <div> box.
    if (vectorLeaf && !hasInlineGeometry(n) && !(n.fillGeometry?.length || n.strokeGeometry?.length)) {
      if (!["LINE", "STAR", "REGULAR_POLYGON", "POLYGON", "ELLIPSE"].includes(n.type)) {
        if (effectiveFills(n).length || visible(n.strokes).length) {
          ctx.warnings.add("Some vector shapes had no outline data from Figma and couldn't be rendered.");
        }
        st.width = px(Math.max(0.01, bounds.w));
        st.height = px(Math.max(0.01, bounds.h));
        return `<svg${nameAttr}${maskAttr} xmlns="http://www.w3.org/2000/svg" width="${num(Math.max(0.01, bounds.w))}" height="${num(Math.max(0.01, bounds.h))}" viewBox="0 0 ${num(Math.max(0.01, bounds.w))} ${num(Math.max(0.01, bounds.h))}" fill="none" style="${attr(css(st))}"></svg>`;
      }
    }
    const groupOrigin = isGroup
      ? { x: spaceOrigin.x + t.m02 + bounds.x, y: spaceOrigin.y + t.m12 + bounds.y }
      : null;
    return inlineSvgHtml(ctx, n, st, turned ? bounds : { x: 0, y: 0, w, h }, turned && !isGroup ? t : null, groupOrigin, maskAttr, nameAttr);
  }

  // Non-SVG rotated layer inside auto layout: wrap in a holder matching its rotated bounding box so flex/grid allocates Figma's exact room.
  const rotated = !isGroup && turned && (Math.abs(t.m01) > 1e-4 || Math.abs(t.m10) > 1e-4);
  if (rotated && inFlow && parent) {
    const centred: Mat = [
      [t.m00, t.m01, bounds.w / 2 - (t.m00 * w + t.m01 * h) / 2],
      [t.m10, t.m11, bounds.h / 2 - (t.m10 * w + t.m11 * h) / 2],
    ];
    const inner = nodeHtml(
      { ...n, relativeTransform: centred, layoutGrow: undefined, layoutAlign: undefined, layoutPositioning: "ABSOLUTE" },
      { ...parent, layoutMode: "NONE" },
      ctx,
      { x: 0, y: 0 },
    );
    const hold: Record<string, string> = {
      position: "relative",
      width: px(bounds.w),
      height: px(bounds.h),
      ...(inFlex ? { flexShrink: "0" } : {}),
      ...(st.gridColumn ? { gridColumn: st.gridColumn } : {}),
      ...(st.gridRow ? { gridRow: st.gridRow } : {}),
      ...(st.justifySelf ? { justifySelf: st.justifySelf } : {}),
      ...(st.alignSelf ? { alignSelf: st.alignSelf } : {}),
      ...(extraStyle ?? {}),
    };
    return `<div${nameAttr} style="${attr(css(hold))}">${inner}</div>`;
  }

  // Where it sits: by its frame's auto layout, or placed with its transform.
  // For GROUPs, render an upright AABB wrapper (children already carry the group's rotation in their own relativeTransform).
  if (parent && !inFlow) {
    st.position = "absolute";
    if (isGroup) {
      st.left = px(t.m02 + bounds.x);
      st.top = px(t.m12 + bounds.y);
    } else if (turned) {
      // Turned about its centre so it lands exactly where Figma places it.
      const cx = t.m02 + t.m00 * (w / 2) + t.m01 * (h / 2);
      const cy = t.m12 + t.m10 * (w / 2) + t.m11 * (h / 2);
      st.left = px(cx - w / 2);
      st.top = px(cy - h / 2);
    } else {
      st.left = px(t.m02);
      st.top = px(t.m12);
    }
  }
  if (turned && !isGroup) st.transform = cssTransform(t);

  // How big: fixed, hugging what's in it, or filling its frame (in flex or grid auto layout).
  const kids = n.type === "SECTION" && n.sectionContentsHidden ? [] : visible(n.children).filter((k) => k.type !== "SLICE");
  const hasFlowKids = kids.some((c) => c.layoutPositioning !== "ABSOLUTE");
  const row = parent?.layoutMode === "HORIZONTAL";
  const sizeH = ownSizing(n, "H") ?? (inFlex && (row ? n.layoutGrow : n.layoutAlign === "STRETCH") ? "FILL" : "FIXED");
  const sizeV = ownSizing(n, "V") ?? (inFlex && (!row ? n.layoutGrow : n.layoutAlign === "STRETCH") ? "FILL" : "FIXED");
  const isText = n.type === "TEXT";
  const auto = isText ? n.style?.textAutoResize : undefined;
  const effW = isGroup ? bounds.w : w;
  const effH = isGroup ? bounds.h : h;

  if (inGrid) {
    if (sizeH === "FILL") st.justifySelf = "stretch";
    else if (!(sizeH === "HUG" && isFlex(n.layoutMode) && hasFlowKids) && auto !== "WIDTH_AND_HEIGHT") st.width = px(effW);
    if (sizeV === "FILL") st.alignSelf = "stretch";
    else if (!(sizeV === "HUG" && isFlex(n.layoutMode) && hasFlowKids) && !(isText && (auto === "HEIGHT" || auto === "WIDTH_AND_HEIGHT"))) st.height = px(effH);
  } else {
    const fillHInRow = sizeH === "FILL" && inFlex && row && !parentHugsAxis(parent!, "H");
    const fillVInCol = sizeV === "FILL" && inFlex && !row && !parentHugsAxis(parent!, "V");
    const stretchHInCol = sizeH === "FILL" && inFlex && !row;
    const stretchVInRow = sizeV === "FILL" && inFlex && row && !parentHugsAxis(parent!, "V");

    if (fillHInRow) {
      st.flexGrow = "1";
      st.flexBasis = "0";
      st.minWidth = "0";
    } else if (stretchHInCol) {
      st.alignSelf = "stretch";
      if (parentHugsAxis(parent!, "H")) {
        const flowSibs = visible(parent!.children).filter((k) => k.type !== "SLICE" && k.layoutPositioning !== "ABSOLUTE");
        const nonStretch = flowSibs.filter((k) => (ownSizing(k, "H") ?? (k.layoutAlign === "STRETCH" ? "FILL" : "FIXED")) !== "FILL");
        const maxNonStretchW = nonStretch.reduce((m, k) => Math.max(m, sizeOf(k).w), 0);
        if (nonStretch.length > 0 && maxNonStretchW >= effW - 1) {
          st.contain = "inline-size";
        } else if (!isFlex(n.layoutMode) || !hasFlowKids) {
          if (!isText || auto !== "WIDTH_AND_HEIGHT") st.width = px(effW);
        } else if (n.layoutMode === "VERTICAL" && ownSizing(n, "H") !== "HUG") {
          st.minWidth = px(effW);
        } else if (n.layoutMode === "HORIZONTAL" && n.primaryAxisAlignItems === "SPACE_BETWEEN") {
          st.minWidth = px(effW);
        }
      }
    } else if (!(sizeH === "HUG" && isFlex(n.layoutMode) && hasFlowKids) && auto !== "WIDTH_AND_HEIGHT") {
      st.width = px(effW);
    }

    if (fillVInCol) {
      st.flexGrow = "1";
      st.flexBasis = "0";
      st.minHeight = "0";
    } else if (stretchVInRow) {
      st.alignSelf = "stretch";
    } else if (!(sizeV === "HUG" && isFlex(n.layoutMode) && hasFlowKids) && !(isText && (auto === "HEIGHT" || auto === "WIDTH_AND_HEIGHT"))) {
      st.height = px(effH);
    }
    if (inFlex) {
      if (!st.alignSelf && n.layoutAlign && ALIGN[n.layoutAlign]) st.alignSelf = ALIGN[n.layoutAlign];
      st.flexShrink = "0";
    }
  }

  if (n.minWidth && n.minWidth > 0) st.minWidth = px(n.minWidth);
  if (n.maxWidth && n.maxWidth > 0) st.maxWidth = px(n.maxWidth);
  if (n.minHeight && n.minHeight > 0) st.minHeight = px(n.minHeight);
  if (n.maxHeight && n.maxHeight > 0) st.maxHeight = px(n.maxHeight);

  if (isText) {
    textCss(n.style, st, ctx);
    st.WebkitFontSmoothing = "antialiased";
    // Auto line-height from Figma when there are no per-run fontSize changes.
    const hasSizeOverride = Object.values(n.styleOverrideTable ?? {}).some((s) => s?.fontSize && s.fontSize !== n.style?.fontSize);
    if (!st.lineHeight && n.style?.lineHeightUnit === "INTRINSIC_%" && n.style.lineHeightPx && !hasSizeOverride) {
      st.lineHeight = px(n.style.lineHeightPx);
    }
    if (n.style?.leadingTrim === "CAP_HEIGHT") {
      st.textBoxTrim = "trim-both";
      st.textBoxEdge = "cap alphabetic";
    }
    textPaint(effectiveFills(n), ctx, st, effW, effH);
    strokeCss(n, st, true);
    effectsCss(n, st, true, effW, effH);
    const align = n.style?.textAlignHorizontal;
    if (align && align !== "LEFT") st.textAlign = align === "JUSTIFIED" ? "justify" : align.toLowerCase();
    if (auto === "WIDTH_AND_HEIGHT") st.whiteSpace = "nowrap";
    const truncated = auto === "TRUNCATE" || n.style?.textTruncation === "ENDING";
    const maxLines = n.style?.maxLines ?? 0;
    if (truncated && maxLines > 0) {
      st.display = "-webkit-box";
      st.WebkitBoxOrient = "vertical";
      st.WebkitLineClamp = String(maxLines);
      st.overflow = "hidden";
    } else if (truncated) {
      st.overflow = "hidden";
      st.textOverflow = "ellipsis";
    }
    // Fixed-height text keeps its vertical alignment.
    const v = n.style?.textAlignVertical;
    if (st.height && v && v !== "TOP" && !(truncated && maxLines > 0)) {
      st.display = "flex";
      st.flexDirection = "column";
      st.justifyContent = v === "CENTER" ? "center" : "flex-end";
      return `<div${nameAttr}${maskAttr} style="${attr(css({ margin: "0", ...st }))}"><span style="display:block;width:100%">${textHtml(n, ctx, effW, effH)}</span></div>`;
    }
    return `<p${nameAttr}${maskAttr} style="${attr(css({ margin: "0", ...st }))}">${textHtml(n, ctx, effW, effH)}</p>`;
  }

  fillCss(effectiveFills(n), ctx, st, effW, effH);
  const { shadows: strokeShadows, borderInset } = strokeCss(n, st, false);
  effectsCss(n, st, false, effW, effH, strokeShadows);
  radiusCss(n, st);
  if (n.type === "ELLIPSE") st.borderRadius = "50%";
  if (n.clipsContent) st.overflow = "hidden";

  // Auto layout as flex or CSS grid.
  if (isFlex(n.layoutMode)) {
    const horiz = n.layoutMode === "HORIZONTAL";
    st.display = "flex";
    st.flexDirection = horiz ? "row" : "column";
    if (n.layoutWrap === "WRAP") {
      st.flexWrap = "wrap";
      if (n.counterAxisSpacing) st[horiz ? "rowGap" : "columnGap"] = px(n.counterAxisSpacing);
      if (n.counterAxisAlignContent === "SPACE_BETWEEN") st.alignContent = "space-between";
    }
    if (n.primaryAxisAlignItems === "SPACE_BETWEEN") st.justifyContent = "space-between";
    else {
      if (n.primaryAxisAlignItems && n.primaryAxisAlignItems !== "MIN") st.justifyContent = ALIGN[n.primaryAxisAlignItems];
      if ((n.itemSpacing ?? 0) > 0) st[n.layoutWrap === "WRAP" ? (horiz ? "columnGap" : "rowGap") : "gap"] = px(n.itemSpacing!);
    }
    st.alignItems = ALIGN[n.counterAxisAlignItems ?? "MIN"];
    const pad = [n.paddingTop, n.paddingRight, n.paddingBottom, n.paddingLeft].map((v) => Math.max(0, (v ?? 0) - borderInset));
    if (pad.some((v) => v)) st.padding = pad.map(px).join(" ");
    st.boxSizing = "border-box";
    if (n.itemReverseZIndex) st.isolation = "isolate";
  } else if (isGrid(n.layoutMode)) {
    st.display = "grid";
    const cols = n.gridColumnsSizing || (n.gridColumnCount ? `repeat(${n.gridColumnCount}, minmax(0, 1fr))` : "");
    const rows = n.gridRowsSizing || (n.gridRowCount ? `repeat(${n.gridRowCount}, minmax(0, 1fr))` : "");
    if (cols) st.gridTemplateColumns = cols;
    if (rows) st.gridTemplateRows = rows;
    if (n.gridRowGap) st.rowGap = px(n.gridRowGap);
    if (n.gridColumnGap) st.columnGap = px(n.gridColumnGap);
    const pad = [n.paddingTop, n.paddingRight, n.paddingBottom, n.paddingLeft].map((v) => Math.max(0, (v ?? 0) - borderInset));
    if (pad.some((v) => v)) st.padding = pad.map(px).join(" ");
    st.boxSizing = "border-box";
    if (n.itemReverseZIndex) st.isolation = "isolate";
  }

  // Coordinate space origin for children: resets to (0,0) for FRAME/COMPONENT/INSTANCE/SECTION,
  // or advances by this GROUP's AABB origin in its enclosing container.
  const childSpaceOrigin: SpaceOrigin = COORD_CONTAINERS.has(n.type)
    ? { x: 0, y: 0 }
    : parent
      ? { x: spaceOrigin.x + t.m02 + bounds.x, y: spaceOrigin.y + t.m12 + bounds.y }
      : toM(n.relativeTransform)
        ? { x: toM(n.relativeTransform)!.m02 + bounds.x, y: toM(n.relativeTransform)!.m12 + bounds.y }
        : { x: 0, y: 0 };

  const gradStroke = gradientStrokeOverlay(n, effW, effH);
  const progBlur = progressiveBlurOverlays(n, effW, effH);
  const noiseTex = noiseTextureOverlays(n);
  // Placed by hand inside: this frame is what they're placed against.
  if (gradStroke || progBlur || noiseTex || kids.some((c) => !isLayout(n.layoutMode) || c.layoutPositioning === "ABSOLUTE")) {
    st.position ||= "relative";
  }

  const revZ = Boolean(isLayout(n.layoutMode) && n.itemReverseZIndex);
  let inner = kids.map((c, idx) => nodeHtml(c, n, ctx, childSpaceOrigin, revZ ? { zIndex: String(kids.length - idx) } : undefined)).join("");

  // FigJam nodes with built-in text sublayer (STICKY, SHAPE_WITH_TEXT, TABLE_CELL)
  if (!inner && n.characters && ["STICKY", "SHAPE_WITH_TEXT", "TABLE_CELL"].includes(n.type)) {
    if (!st.display) {
      st.display = "flex";
      st.alignItems = "center";
      st.justifyContent = "center";
      st.padding = "12px";
      st.boxSizing = "border-box";
    }
    inner = `<p data-name="Text" style="margin:0;font-size:14px;line-height:1.4;text-align:center;color:rgb(30, 30, 34)">${esc(n.characters).replace(/\n/g, "<br>")}</p>`;
  }

  const compAttr = n.type === "COMPONENT_SET" ? " data-component-set" : n.type === "COMPONENT" ? " data-component" : "";
  return `<div${nameAttr}${compAttr}${maskAttr}${glassAttrOf(n)} style="${attr(css(st))}">${progBlur}${inner}${noiseTex}${gradStroke}</div>`;
}

// ---------------------------------------------------------------------------------------------
// Fetching a file and putting it on a board

export interface FigmaImportResult {
  board: string;
  name: string;
  artboards: { id: string; name: string }[];
  layers: number;
  pictures: number;
  fonts?: number;
  warnings: string[];
  applied?: Op[];
}

const MAX_FRAMES = 12;

/** The frames to bring in: the one linked to, or the top-level frames of the file's first page. */
function framesOf(doc: FigmaNode, node?: string): FigmaNode[] {
  const find = (n: FigmaNode): FigmaNode | undefined => (n.id === node ? n : (n.children ?? []).map(find).find(Boolean));
  if (node) {
    const hit = find(doc);
    if (!hit) throw new Error("That frame isn't in the file any more.");
    // A page: its frames. A frame (or anything in one): itself (only if it has geometry).
    return hit.type === "CANVAS" ? visible(hit.children).filter((c) => c.type !== "SLICE" && c.absoluteBoundingBox) : hit.absoluteBoundingBox ? [hit] : [];
  }
  const page = visible(doc.children)[0];
  return visible(page?.children).filter((c) => c.absoluteBoundingBox && ["FRAME", "COMPONENT", "COMPONENT_SET", "INSTANCE", "SECTION", "GROUP"].includes(c.type));
}

const MIME: Array<[number[], string]> = [
  [[0x89, 0x50, 0x4e, 0x47], ".png"],
  [[0xff, 0xd8, 0xff], ".jpg"],
  [[0x47, 0x49, 0x46], ".gif"],
  [[0x52, 0x49, 0x46, 0x46], ".webp"],
];

/** Pictures Figma holds (image & animated GIF fills), downloaded into the library with bounded concurrency. */
async function fetchImages(
  token: string,
  key: string,
  refs: Set<string>,
): Promise<{ files: Record<string, string>; dims: Map<string, { w: number; h: number }> }> {
  const files: Record<string, string> = {};
  const dims = new Map<string, { w: number; h: number }>();
  if (!refs.size) return { files, dims };
  const got = await figma<{ meta?: { images?: Record<string, string> } }>(token, `${API}/files/${key}/images`);
  const dir = path.join(libraryFolder(), "images", "figma");
  mkdirSync(dir, { recursive: true });
  const queue = [...refs];
  await Promise.all(
    Array.from({ length: Math.min(8, queue.length) }, async () => {
      for (let ref = queue.shift(); ref; ref = queue.shift()) {
        const url = got.meta?.images?.[ref];
        if (!url) continue;
        const hash = createHash("sha1").update(ref).digest("hex").slice(0, 16);
        const existing = MIME.map(([, ext]) => path.join(dir, `${hash}${ext}`)).find((f) => existsSync(f));
        if (existing) {
          files[ref] = existing;
          try {
            const d = imageDimensions(readFileSync(existing));
            if (d) dims.set(ref, d);
          } catch {}
          continue;
        }
        try {
          const res = await fetch(url, { signal: AbortSignal.timeout(60_000) });
          if (!res.ok) continue;
          const buf = Buffer.from(await res.arrayBuffer());
          const ext = MIME.find(([sig]) => sig.every((b, i) => buf[i] === b))?.[1] ?? ".png";
          const file = path.join(dir, `${hash}${ext}`);
          writeFileSync(file, buf);
          files[ref] = file;
          const d = imageDimensions(buf);
          if (d) dims.set(ref, d);
        } catch {
          // One picture failed: the rest still come.
        }
      }
    }),
  );
  return { files, dims };
}

/**
 * Fallback SVG export via `/v1/images?format=svg`: only used for nodes lacking inline geometry.
 * Catches errors per batch so a rate limit on a later batch never discards earlier ones.
 */
async function fetchSvgs(token: string, key: string, ids: string[], warnings: Set<string>): Promise<Record<string, string>> {
  const unique = [...new Set(ids)];
  if (!unique.length) return {};
  const out: Record<string, string> = {};
  for (let i = 0; i < unique.length; i += 60) {
    const batch = unique.slice(i, i + 60);
    let got: { images?: Record<string, string | null> };
    try {
      got = await figma<{ images?: Record<string, string | null> }>(
        token,
        `${API}/images/${key}?ids=${encodeURIComponent(batch.join(","))}&format=svg&svg_include_id=false&svg_simplify_stroke=true`,
      );
    } catch (e) {
      warnings.add(`Icons: ${(e as Error).message}`);
      continue;
    }
    const urls = batch.map((id) => [id, got.images?.[id]] as const).filter((pair): pair is [string, string] => Boolean(pair[1]));
    const queue = [...urls];
    await Promise.all(
      Array.from({ length: Math.min(8, queue.length) }, async () => {
        for (let item = queue.shift(); item; item = queue.shift()) {
          const [id, url] = item;
          try {
            const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
            if (res.ok) out[id] = (await res.text()).replace(/<\?xml[^>]*>\s*/i, "");
          } catch {
            // One icon timed out: keep the rest.
          }
        }
      }),
    );
  }
  return out;
}

const imageRefs = (n: FigmaNode, out = new Set<string>()) => {
  const scan = (ps?: Paint[]) => {
    for (const p of visible(ps)) {
      if (p.type === "IMAGE" || p.type === "VIDEO") {
        if (p.gifRef) out.add(p.gifRef);
        if (p.imageRef) out.add(p.imageRef);
      }
    }
  };
  scan(n.fills);
  scan(n.background);
  scan(n.strokes);
  if (n.fillOverrideTable) for (const ov of Object.values(n.fillOverrideTable)) scan(ov?.fills);
  if (n.styleOverrideTable) for (const st of Object.values(n.styleOverrideTable)) scan(st?.fills);
  for (const c of n.children ?? []) imageRefs(c, out);
  return out;
};

/** Collect non-ASCII code points used in text layers, so Google Fonts downloads cover them. */
function collectNonAscii(nodes: FigmaNode[], out = new Set<number>()): Set<number> {
  for (const n of nodes) {
    if (n.characters) {
      for (const ch of n.characters) {
        const cp = ch.codePointAt(0)!;
        if (cp > 0x7f) out.add(cp);
      }
    }
    if (n.children?.length) collectNonAscii(n.children, out);
  }
  return out;
}

/** Download Google Fonts `.woff2` files for the font families used in the imported frames. */
async function googleFonts(used: Map<string, Set<string>>, nonAscii: Set<number>, warnings: Set<string>): Promise<BoardFont[]> {
  if (!used.size) return [];
  const out: BoardFont[] = [];
  const missing: string[] = [];
  const ua = { "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36" };
  for (const [family, variants] of used) {
    const tuples = [...variants]
      .map((v) => [v.endsWith("i") ? 1 : 0, parseInt(v)] as const)
      .sort((a, b) => a[0] - b[0] || a[1] - b[1])
      .map(([i, w]) => `${i},${w}`);
    const enc = encodeURIComponent(family).replace(/%20/g, "+");
    const url = `https://fonts.googleapis.com/css2?family=${enc}:ital,wght@${[...new Set(tuples)].join(";")}&display=swap`;
    let cssText = "";
    try {
      let r = await fetch(url, { headers: ua, signal: AbortSignal.timeout(15_000) });
      if (!r.ok && r.status === 400) {
        const weights = [...new Set([...variants].map((v) => parseInt(v)).filter((w) => Number.isFinite(w)))].sort((a, b) => a - b);
        if (weights.length) {
          r = await fetch(`https://fonts.googleapis.com/css2?family=${enc}:wght@${weights.join(";")}&display=swap`, { headers: ua, signal: AbortSignal.timeout(15_000) });
        }
      }
      if (!r.ok) {
        missing.push(family);
        continue;
      }
      cssText = await r.text();
    } catch {
      missing.push(family);
      continue;
    }
    for (const m of cssText.matchAll(/@font-face\s*{([^}]*)}/g)) {
      const block = m[1];
      const get = (k: string) => new RegExp(`${k}:\\s*([^;]+);`).exec(block)?.[1].trim();
      const range = get("unicode-range") ?? "";
      if (!forLatin(range) && !rangeCoversCodePoints(range, nonAscii)) continue;
      const src = /url\(([^)]+)\)/.exec(get("src") ?? "")?.[1];
      if (!src) continue;
      try {
        const f = await fetch(src, { signal: AbortSignal.timeout(15_000) });
        if (!f.ok) continue;
        const file = saveAsset(Buffer.from(await f.arrayBuffer()), "woff2");
        const style = get("font-style");
        out.push({ family, weight: get("font-weight"), ...(style && style !== "normal" ? { style } : {}), src: file, ...(range ? { unicodeRange: range } : {}) });
      } catch {
        // One face missing: the rest still come.
      }
    }
  }
  if (missing.length) {
    warnings.add(`${missing.join(", ")} ${missing.length === 1 ? "isn't" : "aren't"} on Google Fonts: ${missing.length === 1 ? "it shows" : "they show"} right where ${missing.length === 1 ? "it's" : "they're"} installed on ${THIS_COMPUTER}.`);
  }
  return out;
}

/** Bring a Figma file (or one frame of it) onto a board: a new one named after the file, unless `boardId`. */
export async function importFigma(boardId: string | null | undefined, opts: { url: string; token?: string; page?: string }, by: "agent" | "studio", progress: Progress = () => undefined): Promise<FigmaImportResult> {
  const token = (opts.token || process.env.FIGMA_TOKEN || "").trim();
  if (!token) throw new Error("Figma needs a personal access token: make one in Figma (Settings › Security › Personal access tokens, with read access to files) and add it in Settings › Figma.");
  const { key, node } = parseFigmaUrl(opts.url);
  progress(0.05, "Reading the file from Figma");
  // Just the frames needed: the one linked to, or (from the file's outline) the first page's.
  let name = "";
  let ids: string[];
  let more = 0;
  if (node) ids = [node];
  else {
    const outline = await figma<{ name: string; document: FigmaNode }>(token, `${API}/files/${key}?depth=2`);
    name = outline.name;
    const all = framesOf(outline.document);
    more = Math.max(0, all.length - MAX_FRAMES);
    ids = all.slice(0, MAX_FRAMES).map((f) => f.id);
    if (!ids.length) throw new Error("There are no frames on the file's first page to bring in.");
  }
  // Request geometry=paths so Figma returns inline fillGeometry, strokeGeometry, size, and relativeTransform
  // directly in the nodes payload (avoiding rate-limited /v1/images SVG calls for icons, logos, and vectors).
  const got = await figma<{ name: string; nodes: Record<string, { document: FigmaNode } | null> }>(
    token,
    `${API}/files/${key}/nodes?ids=${encodeURIComponent(ids.join(","))}&geometry=paths`,
  );
  name ||= got.name;
  const docs = ids.map((i) => got.nodes[i]?.document).filter((d): d is FigmaNode => Boolean(d));
  if (!docs.length) throw new Error("That frame isn't in the file any more.");
  // A link to a page brings its frames; a link to a frame (or anything in one), that.
  const frames = (node ? framesOf({ id: "root", name: "", type: "DOCUMENT", children: docs }, node) : docs).filter((f) => Boolean(f.absoluteBoundingBox)).slice(0, MAX_FRAMES);
  if (!frames.length) throw new Error("There are no frames there to bring in.");
  const warnings = new Set<string>();
  if (more) warnings.add(`The page has ${MAX_FRAMES + more} frames: the first ${MAX_FRAMES} came in. Link to a frame to bring in another.`);
  progress(0.3, "Fetching pictures");
  const refs = new Set<string>();
  for (const f of frames) imageRefs(f, refs);
  const fallbackIds = frames.flatMap((f) => svgNodes(f));
  const [imgRes, svgs] = await Promise.all([
    fetchImages(token, key, refs).catch((e) => (warnings.add(`Pictures: ${(e as Error).message}`), { files: {} as Record<string, string>, dims: new Map<string, { w: number; h: number }>() })),
    fetchSvgs(token, key, fallbackIds, warnings),
  ]);
  const images = imgRes.files;
  const filteredImages = await bakeRestFilteredImages(frames, images).catch(() => new Map<string, string>());
  progress(0.7, "Making the layers");
  const fontsUsed = new Map<string, Set<string>>();
  const ctx: Ctx = { images, svgs, warnings, fonts: fontsUsed, filteredImages, imageDims: imgRes.dims, uid: 0 };
  const id = boardId || createBoard(name || "Figma import", by).id;
  const board = getBoard(id);
  const pid = opts.page && board.pages.some((p) => p.id === opts.page) ? opts.page : board.pages[0].id;
  // The frames keep their places relative to each other, beside what's on the page already.
  const x0 = Math.min(...frames.map((f) => f.absoluteBoundingBox!.x));
  const y0 = Math.min(...frames.map((f) => f.absoluteBoundingBox!.y));
  const spot = freeSpot(board, pid, 0);
  const ops: Op[] = [];
  const artboards: { id: string; name: string }[] = [];
  let layers = 0;
  for (const f of frames) {
    const made = htmlToNodes(nodeHtml(f, null, ctx), { wholeSvg: true });
    for (const w of made.warnings) warnings.add(w);
    const root = made.roots[0];
    if (!root) continue;
    const s = made.nodes[root].style;
    delete s.position;
    s.left = px(spot.left + f.absoluteBoundingBox!.x - x0);
    s.top = px(spot.top + f.absoluteBoundingBox!.y - y0);
    for (const r of made.roots) made.nodes[r].parent = null;
    ops.push({ op: "add", nodes: made.nodes, ids: [root], parent: null, page: pid });
    artboards.push({ id: root, name: made.nodes[root].name });
    layers += Object.keys(made.nodes).length;
  }
  progress(0.85, "Bringing its fonts");
  const fonts = await googleFonts(fontsUsed, collectNonAscii(frames), warnings);
  const have = new Set((board.fonts ?? []).map((f) => [f.family.toLowerCase(), f.weight ?? "", f.style ?? "", f.stretch ?? "", f.unicodeRange ?? ""].join("|")));
  for (const font of fonts) {
    if (!have.has([font.family.toLowerCase(), font.weight ?? "", font.style ?? "", font.stretch ?? "", font.unicodeRange ?? ""].join("|"))) {
      ops.unshift({ op: "font", font });
    }
  }
  const changed = changeBoard(id, ops, by);
  progress(1, "Done");
  return { board: id, name, artboards, layers, pictures: Object.keys(images).length, fonts: fonts.length, warnings: [...warnings].slice(0, 12), applied: changed.applied };
}
