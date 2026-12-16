// Copied from src/board/text-outline.ts by server/scripts/shared.mjs: change it there.
/**
 * Text as vector shapes (Illustrator's Create Outlines): the outline of every letter, exactly where
 * the browser draws it, so the shapes look as the words did.
 *
 * The browser does the work. Each letter is painted in a colour of its own, the page is printed to a
 * PDF, and the PDF has every letter's outline from the font itself, already shaped, kerned, spaced
 * and broken into lines (pdf-paths.ts reads it). So any font works, whatever it came from: the web,
 * this computer or the board.
 */
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { ensureBoardTeamAssets } from "../cloud/client.js";
import { newPage, withBrowserLock } from "../render/browser.js";
import { ancestors, rootOf, splitTop, type Board, type OutlinePart, type TextOutline } from "./core.js";
import { boundsOf, readPdf, type Drawn, type Rect, type Seg } from "./pdf-paths.js";
import { artboardDocument } from "./render.js";

/** More letters than this in one go would make a board too heavy to work on. */
const MOST = 6000;

/** What the page says about a text layer before it's drawn (see `prepare`). */
interface Prepared {
  id: string;
  /** Where its padding box starts on the printed page, and how big it is. */
  x: number;
  y: number;
  width: number;
  height: number;
  box: { width: number; height: number };
  /** The numbers its letters (and its lines) are painted in: the first of them, in reading order. */
  from: number;
  letters: Array<{ ch: string; paint: number; /** Its middle. */ x: number; y: number; /** Back to where it sits in the words. */ dx: number; dy: number; /** The line it stands on, as the page has it. */ floor?: number }>;
  /** What the browser adds of its own, the "…" of words cut short: painted in the number after the lines'. */
  rest: { at: number; paint: number };
  paints: Array<{ fill: string; gradient?: { css: string; x: number; y: number; width: number; height: number }; stroke?: string; strokeWidth?: string; order?: string; font: { family: string; size: string; weight: string; style: string } }>;
  lines: Array<{ color: string; wavy: boolean; under: boolean; side: number }>;
  marks: Array<{ x: number; y: number; width: number; height: number; radius: number; fill: string }>;
  shadow: string;
  top?: number;
}

const r3 = (n: number) => String(Math.round(n * 1000) / 1000 + 0);

/** Path data, its points measured from `x`, `y`. */
const data = (segs: Seg[], x: number, y: number) =>
  segs
    .map((s) => {
      if (s[0] === "Z") return "Z";
      const out: string[] = [];
      for (let i = 1; i < s.length; i += 2) out.push(`${r3((s[i] as number) - x)} ${r3((s[i + 1] as number) - y)}`);
      return s[0] + out.join(" ");
    })
    .join("");

const rectOf = (segs: Seg[]): Rect | null => {
  const pts = segs.filter((s) => s[0] !== "Z");
  if (pts.length !== 4 || pts.some((s) => s[0] === "C")) return null;
  const b = boundsOf(segs);
  const near = (a: number, c: number) => Math.abs(a - c) < 0.01;
  return pts.every((s) => (near(s[1] as number, b.x) || near(s[1] as number, b.x + b.width)) && (near(s[2] as number, b.y) || near(s[2] as number, b.y + b.height))) ? b : null;
};

/** A straight line's pieces, with the boxes it steps aside for taken out. */
function cut(line: Rect, holes: Rect[]): Rect[] {
  let parts = [line];
  for (const h of holes) {
    if (h.y >= line.y + line.height || h.y + h.height <= line.y) continue;
    parts = parts.flatMap((p) => {
      const a = { ...p, width: Math.min(p.width, h.x - p.x) };
      const from = Math.max(p.x, h.x + h.width);
      const b = { ...p, x: from, width: p.x + p.width - from };
      return [a, b].filter((q) => q.width > 0.01);
    });
  }
  return parts;
}

/** A wavy line as the browser makes one (it paints it as a picture, which has no outline): the stretch of it over `part`. */
function wave(line: Rect, part: Rect, side: number): { d: Seg[]; width: number } {
  const t = Math.max(1, Math.round(line.height * 64) / 64);
  const step = 1 + 2 * Math.round(2 * t + 0.5);
  const reach = 0.5 + Math.round(3 * t + 0.5);
  const y = line.y + 0.5 + side * (t + 1);
  const d: Seg[] = [];
  type P = [number, number];
  const mix = (a: P, b: P, k: number): P => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  const split = (c: P[], k: number): [P[], P[]] => {
    const a = [0, 1, 2].map((i) => mix(c[i], c[i + 1], k));
    const b = [0, 1].map((i) => mix(a[i], a[i + 1], k));
    const m = mix(b[0], b[1], k);
    return [[c[0], a[0], b[0], m], [m, b[1], a[2], c[3]]];
  };
  /** How far along a curve it reaches `x` (it only ever goes right). */
  const reachAt = (c: P[], x: number) => {
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 24; i++) {
      const k = (lo + hi) / 2;
      if (split(c, k)[0][3][0] < x) lo = k;
      else hi = k;
    }
    return (lo + hi) / 2;
  };
  const end = part.x + part.width;
  for (let x = line.x + Math.floor((part.x - line.x) / step + 1e-6) * step; x < end - 0.01; x += step) {
    let c: P[] = [[x, y], [x + step / 2, y + reach], [x + step / 2, y - reach], [x + step, y]];
    if (x + step > end) c = split(c, reachAt(c, end))[0];
    if (x < part.x - 0.01) c = split(c, reachAt(c, part.x))[1];
    if (!d.length) d.push(["M", ...c[0]]);
    d.push(["C", ...c[1], ...c[2], ...c[3]]);
  }
  return { d, width: t };
}

const unit = (v: string, whole: number): number | null => {
  const m = /^(-?[\d.]+)(px|%)?$/.exec(v.trim());
  return m ? (m[2] === "%" ? (Number(m[1]) / 100) * whole : Number(m[1])) : null;
};

/** The colours of a CSS gradient and where they sit along it, from 0 to 1. */
function stopsOf(list: string[], length: number): Array<{ color: string; at: number }> {
  const out: Array<{ color: string; at: number | null }> = [];
  for (const item of list) {
    const bits = splitTop(item).filter(Boolean);
    const places: number[] = [];
    while (bits.length > 1) {
      const p = unit(bits[bits.length - 1], length);
      if (p === null) break;
      places.unshift(length ? p / length : 0);
      bits.pop();
    }
    const color = bits.join(" ");
    if (unit(color, 1) !== null) continue; // a place halfway between two colours
    if (places.length) for (const at of places) out.push({ color, at });
    else out.push({ color, at: null });
  }
  if (!out.length) return [];
  out[0].at ??= 0;
  out[out.length - 1].at ??= 1;
  for (let i = 1, most = out[0].at!; i < out.length; i++) if (out[i].at !== null) out[i].at = most = Math.max(most, out[i].at!);
  for (let i = 1; i < out.length; i++) {
    if (out[i].at !== null) continue;
    const to = out.findIndex((s, k) => k > i && s.at !== null);
    const a = out[i - 1].at!;
    for (let k = i; k < to; k++) out[k].at = a + ((out[to].at! - a) * (k - i + 1)) / (to - i + 1);
  }
  return out as Array<{ color: string; at: number }>;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

/**
 * A CSS gradient over a box, as an SVG one (its id written as {id}). Linear and radial ones come out
 * the same; a conic one has no SVG form (null), nor does a picture.
 */
export function svgGradient(css: string, box: Rect): string | null {
  const m = /^(repeating-)?(linear|radial)-gradient\(([\s\S]*)\)$/.exec(css.trim());
  if (!m) return null;
  const { x, y, width: w, height: h } = box;
  const args = splitTop(m[3], ",").map((s) => s.trim());
  // "in oklab": SVG mixes colours its own way.
  const head = args[0].replace(/\bin\s+[a-z0-9-]+(\s+(shorter|longer|increasing|decreasing)\s+hue)?/i, "").trim();
  const spread = m[1] ? ' spreadMethod="repeat"' : "";
  const stops = (list: string[], length: number) => {
    const s = stopsOf(list, length);
    // A repeating one repeats what's between its first colour and its last.
    const a = m[1] ? s[0]?.at ?? 0 : 0;
    const z = m[1] ? s[s.length - 1]?.at ?? 1 : 1;
    const span = z - a || 1;
    return { a, z, markup: s.map((q) => `<stop offset="${r3((q.at - a) / span)}" stop-color="${esc(q.color)}"/>`).join("") };
  };
  if (m[2] === "linear") {
    let angle = 180;
    let rest = args;
    const deg = /^(-?[\d.]+)(deg|turn|rad|grad)$/.exec(head);
    if (deg) angle = Number(deg[1]) * { deg: 1, turn: 360, rad: 180 / Math.PI, grad: 0.9 }[deg[2] as "deg"];
    else if (/^to\s/.test(head)) {
      const up = /top/.test(head), down = /bottom/.test(head), left = /left/.test(head), right = /right/.test(head);
      // Into a corner: the halfway colour crosses the other two corners.
      const corner = (Math.atan2(h, w) * 180) / Math.PI;
      angle = up && right ? corner : down && right ? 180 - corner : down && left ? 180 + corner : up && left ? 360 - corner : up ? 0 : right ? 90 : left ? 270 : 180;
    }
    if (deg || /^to\s/.test(head) || !head) rest = args.slice(1);
    const rad = (angle * Math.PI) / 180;
    const length = Math.abs(w * Math.sin(rad)) + Math.abs(h * Math.cos(rad));
    const s = stops(rest, length);
    const at = (k: number) => [x + w / 2 + Math.sin(rad) * length * (k - 0.5), y + h / 2 - Math.cos(rad) * length * (k - 0.5)];
    const [x1, y1] = at(s.a);
    const [x2, y2] = at(s.z);
    return `<linearGradient id="{id}" gradientUnits="userSpaceOnUse" x1="${r3(x1)}" y1="${r3(y1)}" x2="${r3(x2)}" y2="${r3(y2)}"${spread}>${s.markup}</linearGradient>`;
  }
  const shaped = !head || /^(circle|ellipse|closest|farthest|at\b|-?[\d.]+(px|%)?(\s|$))/.test(head);
  const [size, place = "center"] = shaped ? head.split(/\bat\b/).map((s) => s.trim()) : [""];
  const where = place.split(/\s+/);
  const spot = (v: string | undefined, whole: number) => (v === undefined || v === "center" ? whole / 2 : /left|top/.test(v) ? 0 : /right|bottom/.test(v) ? whole : (unit(v, whole) ?? whole / 2));
  const flip = /top|bottom/.test(where[0]) || /left|right/.test(where[1] ?? "");
  const cx = spot(flip ? where[1] : where[0], w);
  const cy = spot(flip ? where[0] : where[1], h);
  const given = size.split(/\s+/).map((v) => v && unit(v, w)).filter((v): v is number => typeof v === "number");
  const near = /closest/.test(size);
  const pick = near ? Math.min : Math.max;
  let rx = pick(Math.abs(cx), Math.abs(w - cx));
  let ry = pick(Math.abs(cy), Math.abs(h - cy));
  const circle = /circle/.test(size) || given.length === 1;
  if (given.length) (rx = given[0]), (ry = given[1] === undefined ? given[0] : (unit(size.split(/\s+/).filter((v) => unit(v, 1) !== null)[1], h) ?? given[1]));
  else if (circle) rx = ry = /side/.test(size) ? pick(rx, ry) : Math.hypot(rx, ry);
  else if (!/side/.test(size)) (rx *= Math.SQRT2), (ry *= Math.SQRT2);
  const s = stops(shaped ? args.slice(1) : args, rx);
  // A repeating one starts over from its last colour; what's inside its first is the same again.
  return `<radialGradient id="{id}" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="${r3(s.z || 1)}" gradientTransform="translate(${r3(x + cx)} ${r3(y + cy)}) scale(${r3(Math.max(0.01, rx))} ${r3(Math.max(0.01, ry))})"${spread}>${s.markup}</radialGradient>`;
}

/** `text-shadow` as drop shadows, which a vector can have (their blur is measured as half as much). */
function dropShadows(css: string): string {
  if (!css || css === "none") return "";
  return splitTop(css, ",")
    .map((one) => {
      const bits = splitTop(one.trim()).filter(Boolean);
      const sizes = bits.filter((b) => /^-?[\d.]+(px|em|rem)?$/.test(b));
      const color = bits.filter((b) => !sizes.includes(b)).join(" ");
      if (sizes.length < 2) return "";
      const blur = sizes[2] ? sizes[2].replace(/[\d.]+/, (n) => r3(Number(n) / 2)) : "0";
      return `drop-shadow(${sizes[0]} ${sizes[1]} ${blur} ${color || "currentColor"})`;
    })
    .filter(Boolean)
    .join(" ");
}

/**
 * In the page: every text layer asked for is frozen at the size it's drawn at and moved to a spot of
 * its own, its letters each in their own colour. Nothing else is drawn.
 */
function prepare(ids: string[]): { texts: Prepared[]; width: number; height: number; count: number } {
  const clear = (c: string) => /^(transparent|rgba\(.*,\s*0\)|.*\/\s*0\s*\))$/.test(c);
  const px = (v: string) => parseFloat(v) || 0;
  const layers = ids.map((id) => document.querySelector<HTMLElement>(`[data-id="${id}"]`)!);

  // What colours the words, read before anything is changed. As it was written (a token stays one).
  const said = (from: Element, el: Element, prop: "color" | "webkitTextFillColor"): { raw: string; own: boolean } | null => {
    for (let e: Element | null = from; e && e !== document.documentElement; e = e.parentElement) {
      const v = (e as HTMLElement).style?.[prop];
      if (v && !/^(inherit|unset|currentcolor)$/i.test(v)) return { raw: v, own: e !== el && el.contains(e) };
    }
    return null;
  };
  const clips = (e: Element) => /text/.test(getComputedStyle(e).backgroundClip || getComputedStyle(e).getPropertyValue("-webkit-background-clip"));
  const layerInfo = layers.map((el) => {
    const cs = getComputedStyle(el);
    const paints: Array<Prepared["paints"][number] & { clip: Element | null }> = [];
    const paintOf = new Map<Element, number>();
    const paint = (e: Element): number => {
      if (paintOf.has(e)) return paintOf.get(e)!;
      const s = getComputedStyle(e);
      const fillColor = s.getPropertyValue("-webkit-text-fill-color");
      const over = said(e, el, "webkitTextFillColor");
      const color = said(e, el, "color");
      let clip: Element | null = null;
      if (clear(fillColor)) for (let x: Element | null = e; x && !clip; x = x === el ? null : x.parentElement) if (clips(x)) clip = x;
      // Words in the layer's own colour follow it: the vector keeps that colour, for all of them at once.
      const pick = over ?? color;
      const stroke = px(s.getPropertyValue("-webkit-text-stroke-width"));
      const strokeColor = (e.closest("[style*='text-stroke']") as HTMLElement | null)?.style.webkitTextStrokeColor || s.getPropertyValue("-webkit-text-stroke-color");
      paints.push({
        clip,
        fill: over ? over.raw : pick?.own ? pick.raw : "currentColor",
        ...(clip ? { gradient: { css: (clip as HTMLElement).style.backgroundImage || getComputedStyle(clip).backgroundImage, x: 0, y: 0, width: 0, height: 0 } } : {}),
        ...(stroke ? { stroke: strokeColor === s.color ? "currentColor" : strokeColor, strokeWidth: String(stroke), order: s.paintOrder } : {}),
        font: { family: s.fontFamily, size: s.fontSize, weight: s.fontWeight, style: s.fontStyle },
      });
      // A clipped background with no gradient on it: its colour.
      if (clip && getComputedStyle(clip).backgroundImage === "none") {
        paints[paints.length - 1].fill = (clip as HTMLElement).style.backgroundColor || getComputedStyle(clip).backgroundColor;
        delete paints[paints.length - 1].gradient;
      }
      paintOf.set(e, paints.length - 1);
      return paints.length - 1;
    };
    const texts: Text[] = [];
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) texts.push(walk.currentNode as Text);
    const boxy = /flex|grid/.test(cs.display);
    const words = texts.filter((t) => t.parentElement && !(boxy && !t.data.trim())).map((t) => ({ t, paint: t.data.trim() ? paint(t.parentElement!) : 0 }));
    const all = [el, ...Array.from(el.querySelectorAll<HTMLElement>("*"))];
    const lined = all.flatMap((e, i) => {
      const s = getComputedStyle(e);
      const line = s.textDecorationLine;
      if (!line || line === "none") return [];
      const own = e.style.textDecorationColor;
      const color = own && !/currentcolor/i.test(own) ? own : s.textDecorationColor !== s.color ? s.textDecorationColor : paints.length ? paints[paint(e)].fill : "currentColor";
      return [{ i, color, wavy: s.textDecorationStyle === "wavy", under: !/through/.test(line), side: /underline/.test(line) ? 1 : /overline/.test(line) ? -1 : 0 }];
    });
    // Words with a colour behind them (a highlight).
    const marked = all.slice(1).flatMap((e) => {
      const s = getComputedStyle(e);
      return clear(s.backgroundColor) || clips(e) ? [] : [{ e, fill: e.style.backgroundColor || s.backgroundColor, radius: px(s.borderTopLeftRadius) }];
    });
    const shadow = el.style.textShadow && !/var\(/.test(el.style.textShadow) ? cs.textShadow.replace(/(rgba?\([^)]*\))\s*([^,]*)/g, "$2 $1") : el.style.textShadow || (cs.textShadow === "none" ? "" : cs.textShadow);
    const rest = words.length ? paint(el) : 0;
    return { cs, paints, words, lined, marked, shadow, rest };
  });

  // Nothing but the words, as they're laid out: no effect that would print as a picture or move them.
  const sheet = document.createElement("style");
  const off = "transition:none;animation:none;transform:none;rotate:none;scale:none;translate:none;filter:none;backdrop-filter:none;opacity:1;mask:none;-webkit-mask:none;clip-path:none;mix-blend-mode:normal;perspective:none;will-change:auto;contain:none;text-shadow:none;box-shadow:none;background:none;border-color:transparent;visibility:hidden;print-color-adjust:exact";
  sheet.textContent = `@page{margin:0}*,*::before,*::after{${off.replace(/;|$/g, "!important;")}}[data-words],[data-words] *{visibility:visible!important}`;
  document.head.append(sheet);

  const size = layers.map((el) => {
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    const up = el.parentElement;
    const ps = up && getComputedStyle(up);
    const align = cs.alignSelf === "auto" ? ps?.alignItems : cs.alignSelf;
    // Lined up with its neighbours by its baseline, which a vector doesn't have: where that put it.
    const top = up && ps && /flex|grid/.test(ps.display) && /baseline/.test(align ?? "") && cs.position !== "absolute" ? r.top - up.getBoundingClientRect().top - up.clientTop - px(ps.paddingTop) : undefined;
    return { width: r.width, height: r.height, top, was: r.top };
  });

  const keep = new Set<Element>();
  for (const el of layers) for (let e: Element | null = el; e; e = e.parentElement) keep.add(e);
  // What holds them only passes its styles on from here. (A page with something wider than it on it is printed smaller.)
  for (const e of keep) {
    if (layers.includes(e as HTMLElement) || !document.body.contains(e) || e === document.body) continue;
    for (const k of ["width", "height", "min-width", "min-height", "padding", "gap", "margin", "border-width"]) (e as HTMLElement).style.setProperty(k, "0", "important");
  }
  let y = 0;
  let wide = 0;
  let count = 0;
  const seg = new Intl.Segmenter(undefined, { granularity: "grapheme" });
  const color = (n: number) => `rgb(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255})`;
  const texts = layers.map((el, i): Prepared => {
    const { paints, words, lined, marked, shadow, rest } = layerInfo[i];
    const { width, height, top, was } = size[i];
    // Room for what reaches past the box: an italic's end, a tall accent.
    const room = Math.ceil(2 * Math.max(16, px(layerInfo[i].cs.fontSize)));
    const place = (e: HTMLElement, at: number) => {
      const set = (k: string, v: string) => e.style.setProperty(k, v, "important");
      set("position", "fixed");
      set("inset", "auto");
      set("left", `${room}px`);
      set("top", `${at}px`);
      set("margin", "0");
      set("box-sizing", "border-box");
      // Rounded up to the 1/64 px the browser lays out in, so the last word of a line isn't pushed off it.
      set("width", `${Math.ceil(width * 64) / 64 + 1 / 64}px`);
      set("height", `${height}px`);
      for (const k of ["min-width", "min-height"]) set(k, "0");
      for (const k of ["max-width", "max-height"]) set(k, "none");
      set("align-self", "start");
      set("justify-self", "start");
      e.setAttribute("data-words", "");
    };
    const spot = y + room;
    y = spot + height + room;
    wide = Math.max(wide, width + room * 2);
    place(el, spot);
    // The lines (under, over or through the words) are drawn from a copy of their own, whole.
    const lines: Prepared["lines"] = [];
    const letters: Prepared["letters"] = [];
    const spans: HTMLElement[] = [];
    const from = count + 1;
    let copy: HTMLElement | null = null;
    if (lined.length) {
      copy = el.cloneNode(true) as HTMLElement;
      const all = [copy, ...Array.from(copy.querySelectorAll<HTMLElement>("*"))];
      for (const e of all) e.style.setProperty("-webkit-text-fill-color", "rgb(0,0,0)", "important");
    }
    const left = room + el.clientLeft;
    const upper = spot + el.clientTop;
    const inBox = (e: Element): DOMRect[] => Array.from(e.getClientRects());
    const marks = marked.flatMap((m) => inBox(m.e).map((r) => ({ x: r.left - left, y: r.top - upper, width: r.width, height: r.height, radius: m.radius, fill: m.fill })));
    for (const p of paints)
      if (p.gradient && p.clip) {
        const r = p.clip === el ? { left, top: upper, width: el.clientWidth || width, height: el.clientHeight || height } : p.clip.getBoundingClientRect();
        Object.assign(p.gradient, { x: r.left - left, y: r.top - upper, width: r.width, height: r.height });
      }
    // Letters on their own are each rounded to the browser's grid, which can nudge them along (and the
    // last word of a tight line onto the next one): where each one sits in the words is what counts.
    const range = document.createRange();
    const pen = document.createElement("canvas").getContext("2d")!;
    const seat = (t: Text, from: number, to: number) => {
      range.setStart(t, from);
      range.setEnd(t, to);
      const rects = Array.from(range.getClientRects());
      return rects.reverse().find((r) => r.width > 0) ?? rects[0] ?? null;
    };
    const seats: Array<DOMRect | null> = [];
    // The line a letter stands on, as the page paints it: on a whole pixel, which paper doesn't have. (A drawing's
    // box is put on one too.)
    const landed = (y: number) => Math.round(was + y - spot) - Math.round(was) + spot;
    const floors: Array<number | undefined> = [];
    for (const { t } of words) {
      const cs = getComputedStyle(t.parentElement!);
      pen.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      const m = pen.measureText("x");
      const up = Math.round(m.fontBoundingBoxAscent);
      const tall = up + Math.round(m.fontBoundingBoxDescent);
      for (const { segment, index } of seg.segment(t.data)) {
        if (!segment.trim()) continue;
        const s = seat(t, index, index + segment.length);
        seats.push(s);
        floors.push(s && cs.writingMode.startsWith("horizontal") && Math.abs(s.height - tall) < 0.6 ? landed(s.top + up) : undefined);
      }
    }
    for (const { t, paint } of words) {
      const span = document.createElement("span");
      for (const { segment } of seg.segment(t.data)) {
        if (!segment.trim()) {
          span.append(segment);
          continue;
        }
        const one = document.createElement("span");
        one.textContent = segment;
        one.style.setProperty("-webkit-text-fill-color", color(++count), "important");
        one.style.setProperty("-webkit-text-stroke", "0", "important");
        letters.push({ ch: segment, paint, x: 0, y: 0, dx: 0, dy: 0 });
        span.append(one);
        spans.push(one);
      }
      t.replaceWith(span);
    }
    for (const e of [el, ...Array.from(el.querySelectorAll<HTMLElement>("*"))]) e.style.setProperty("text-decoration-line", "none", "important");
    if (copy) {
      const all = [copy, ...Array.from(copy.querySelectorAll<HTMLElement>("*"))];
      for (const l of lined) {
        const e = all[l.i];
        e.style.setProperty("text-decoration-color", color(++count), "important");
        if (l.wavy) e.style.setProperty("text-decoration-style", "solid", "important");
        lines.push({ color: l.color, wavy: l.wavy, under: l.under, side: l.side });
      }
      el.after(copy);
      place(copy, spot);
      keep.add(copy);
    }
    el.style.setProperty("-webkit-text-fill-color", color(++count), "important");
    spans.forEach((one, k) => {
      const r = one.getBoundingClientRect();
      const sat = seats[k] ?? r;
      Object.assign(letters[k], { x: sat.left + sat.width / 2, y: sat.top + sat.height / 2, dx: sat.left - r.left, dy: sat.top - r.top, floor: floors[k] });
    });
    const bx = px(getComputedStyle(el).borderLeftWidth) + px(getComputedStyle(el).borderRightWidth);
    const by = px(getComputedStyle(el).borderTopWidth) + px(getComputedStyle(el).borderBottomWidth);
    return { id: ids[i], x: left, y: upper, width: width - bx, height: height - by, box: { width, height }, from, letters, rest: { at: count, paint: rest }, paints: paints.map(({ clip: _, ...p }) => p), lines, marks, shadow, ...(top === undefined ? {} : { top }) };
  });
  // The rest of the artboard would only be more to lay out: the words have the size they had.
  const hide = (e: Element) => {
    for (const c of Array.from(e.children)) {
      if (c.hasAttribute("data-words") || c.tagName === "STYLE" || c.tagName === "SCRIPT") continue;
      if (keep.has(c)) hide(c);
      else (c as HTMLElement).style.setProperty("display", "none", "important");
    }
  };
  hide(document.body);
  return { texts, width: Math.max(800, Math.ceil(wide) + 8), height: Math.max(600, Math.ceil(y) + 8), count: texts.reduce((n, t) => n + t.letters.length, 0) };
}

/** A solid colour as it's written on a board: the browser says every colour it's asked for as "rgb(…)". */
const hex = (c: string) => c.replace(/\brgb\((\d+), (\d+), (\d+)\)/g, (_, ...v) => `#${v.slice(0, 3).map((n) => Number(n).toString(16).padStart(2, "0")).join("")}`);

/** One text layer's shapes, out of everything drawn. */
function gather(t: Prepared, drawn: Map<number, Drawn[]>): TextOutline {
  const defs: string[] = [];
  const gradients = new Map<number, string>();
  let approximate = false;
  const fillOf = (i: number): string => {
    const p = t.paints[i];
    if (!p.gradient) return p.fill;
    if (!gradients.has(i)) {
      const top = splitTop(p.gradient.css, ",").map((s) => s.trim()).find((s) => /gradient\(/.test(s)) ?? "";
      const def = svgGradient(top, p.gradient);
      if (!def) approximate = true;
      // What can't be a vector's fill (a picture, a conic gradient) is its first colour.
      gradients.set(i, def ? `url(#{id}${defs.length})` : (/(?:rgba?|hsla?|oklch|oklab|lab|lch|color|color-mix|var)\((?:[^()]|\([^()]*\))*\)|#[0-9a-f]{3,8}\b/i.exec(top)?.[0] ?? "currentColor"));
      if (def) defs.push(def.replace("{id}", `{id}${defs.length}`));
    }
    return gradients.get(i)!;
  };
  const parts: OutlinePart[] = t.marks.map((m) => ({ name: "Highlight", tag: "rect", attrs: { x: r3(m.x), y: r3(m.y), width: r3(m.width), height: r3(m.height), ...(m.radius ? { rx: r3(Math.min(m.radius, m.width / 2, m.height / 2)) } : {}), fill: m.fill } }));
  const after: OutlinePart[] = [];
  const lines = t.lines.map((l, i) => ({ l, shapes: drawn.get(t.from + t.letters.length + i) ?? [] }));
  for (const { l, shapes } of lines) {
    const list = l.under ? parts : after;
    const name = l.side > 0 ? "Underline" : l.side < 0 ? "Overline" : "Line through";
    for (const s of shapes) {
      const r = rectOf(s.segs);
      if (r && l.wavy) {
        for (const p of cut(r, s.holes ?? [])) {
          const w = wave(r, p, l.side);
          list.push({ name, tag: "path", attrs: { d: data(w.d, t.x, t.y), fill: "none", stroke: l.color, "stroke-width": r3(w.width) } });
        }
      } else if (r) for (const p of cut(r, s.holes ?? [])) list.push({ name, tag: "rect", attrs: { x: r3(p.x - t.x), y: r3(p.y - t.y), width: r3(p.width), height: r3(p.height), fill: l.color } });
      else list.push({ name, tag: "path", attrs: { d: data(s.segs, t.x, t.y), ...(s.evenodd ? { "fill-rule": "evenodd" } : {}), fill: l.color } });
    }
  }
  let words = 0;
  let last: { part: OutlinePart; at: Rect } | null = null;
  [...t.letters.map((l, i) => ({ ...l, n: t.from + i })), { ch: "…", paint: t.rest.paint, x: 0, y: 0, dx: 0, dy: 0, floor: undefined, n: t.rest.at }].forEach(({ ch, paint, x, y, dx, dy: nudge, floor, n }) => {
    // (The spaces between words are drawn too, as nothing, in the colour of the rest.)
    const got = (drawn.get(n) ?? []).filter((g) => n !== t.rest.at || g.segs.length);
    if (!got.length) {
      // Joined to the letter before it (the "i" of an "fi" drawn as one), not cut off.
      if (last && n !== t.rest.at && x > last.at.x && x < last.at.x + last.at.width && y > last.at.y - last.at.height && y < last.at.y + last.at.height * 2) last.part.name += ch;
      return;
    }
    const off = floor === undefined ? Infinity : floor - got[0].y;
    const dy = Math.abs(off) < 1.5 ? off : nudge;
    const p = t.paints[paint];
    const fill = fillOf(paint);
    const edge: Record<string, string> = p.stroke ? { stroke: p.stroke, "stroke-width": p.strokeWidth!, ...(p.order && p.order !== "normal" ? { "paint-order": p.order } : {}) } : {};
    if (got.some((g) => g.picture) || !got.some((g) => g.segs.length)) {
      // An emoji is a picture in its font, not an outline: it stays a character, in its place.
      words++;
      last = { at: { x: got[0].x + dx, y: got[0].y + dy, width: 0, height: 0 }, part: { name: ch, tag: "text", text: ch, attrs: { x: r3(got[0].x + dx - t.x), y: r3(got[0].y + dy - t.y), "font-family": p.font.family, "font-size": p.font.size, ...(p.font.weight !== "400" ? { "font-weight": p.font.weight } : {}), ...(p.font.style !== "normal" ? { "font-style": p.font.style } : {}), fill } } };
    } else {
      const b = boundsOf(got.flatMap((g) => g.segs));
      last = { at: { ...b, x: b.x + dx, y: b.y + dy }, part: { name: ch, tag: "path", attrs: { d: got.map((g) => data(g.segs, t.x - dx, t.y - dy)).join(""), ...(got.some((g) => g.evenodd) ? { "fill-rule": "evenodd" } : {}), fill, ...edge } } };
    }
    parts.push(last.part);
  });
  const shadow = dropShadows(t.shadow);
  return {
    width: t.width,
    height: t.height,
    box: t.box,
    parts: [...parts, ...after].map((p) => ({ ...p, attrs: Object.fromEntries(Object.entries(p.attrs).map(([k, v]) => [k, k === "fill" || k === "stroke" ? hex(v) : v])) })),
    ...(defs.length ? { defs: hex(defs.join("")) } : {}),
    ...(gradients.size ? { painted: true } : {}),
    ...(shadow ? { shadow } : {}),
    ...(t.top === undefined ? {} : { top: t.top }),
    ...(words ? { words } : {}),
    ...(approximate ? { approximate } : {}),
  };
}

/** The outlines of text layers, by layer: what `outlineTextOps` (core.ts) puts in their place. */
export async function outlineText(input: Board, ids: string[]): Promise<Record<string, TextOutline>> {
  const wanted = [...new Set(ids)];
  for (const id of wanted) {
    const n = input.nodes[id];
    if (!n) throw new Error(`There's no layer ${id}.`);
    if (n.type !== "text") throw new Error(`${n.name} isn't a text layer.`);
  }
  // A hidden layer has no place on the page: it's drawn for this, and stays hidden on the board.
  const nodes = { ...input.nodes };
  const roots = new Map<string, string[]>();
  for (const id of wanted) {
    for (const x of [id, ...ancestors(input, id)]) {
      const { display, ...shown } = nodes[x].style;
      if (nodes[x].hidden || display === "none") nodes[x] = { ...nodes[x], hidden: undefined, ...(display === "none" ? { style: shown } : {}) };
    }
    const root = rootOf(input, id);
    roots.set(root, [...(roots.get(root) ?? []), id]);
  }
  const board: Board = { ...input, nodes };
  const teamAssets = await ensureBoardTeamAssets(board).catch(() => new Map<string, string>());
  const out: Record<string, TextOutline> = {};
  const dir = await mkdtemp(path.join(tmpdir(), "screenshotter-outline-"));
  try {
    for (const [root, list] of roots) {
      const file = path.join(dir, `${root}.html`);
      await writeFile(file, artboardDocument(board, root, teamAssets));
      await withBrowserLock(async () => {
        const page = await newPage();
        try {
          const lost: string[] = [];
          page.on("requestfailed", (r) => {
            // (Google answering that it has no such font is something else: the words never had it.)
            const unreachable = /DISCONNECTED|RESOLVED|CONNECTION|TIMED_OUT|NETWORK|UNREACHABLE|PROXY|SSL|CERT/.test(r.failure()?.errorText ?? "");
            if (unreachable && (r.resourceType() === "font" || /^https:\/\/fonts\.googleapis\.com\//.test(r.url()))) lost.push(r.url());
          });
          await page.setViewport({ width: 1600, height: 1000, deviceScaleFactor: 2 });
          await page.emulateMediaType("screen");
          await page.goto(pathToFileURL(file).href, { waitUntil: "load", timeout: 60_000 });
          const fontsReady = () => page.evaluate(() => Promise.race([document.fonts.ready.then(() => undefined), new Promise<void>((r) => setTimeout(r, 8000))]));
          await fontsReady();
          // Without its font, the words would be outlined in another one, for good.
          if (lost.length) throw new Error("A font this text uses couldn't be loaded, so its letters would come out in another one. Check the connection and try again.");
          const got = await page.evaluate(prepare, list);
          if (got.texts.some((t) => !t.letters.length)) throw new Error("There are no words to turn into shapes.");
          if (got.count > MOST) throw new Error(`That's ${got.count.toLocaleString("en")} letters, and each becomes a shape of its own. Pick fewer layers at a time (up to ${MOST.toLocaleString("en")} letters).`);
          await fontsReady();
          const pdf = await page.pdf({ width: `${got.width}px`, height: `${got.height}px`, printBackground: true, pageRanges: "1", tagged: false, outline: false, margin: { top: 0, right: 0, bottom: 0, left: 0 } });
          const drawn = new Map<number, Drawn[]>();
          for (const d of readPdf(Buffer.from(pdf))) {
            if (!drawn.has(d.color)) drawn.set(d.color, []);
            drawn.get(d.color)!.push(d);
          }
          for (const t of got.texts) {
            const o = gather(t, drawn);
            if (!o.parts.some((p) => p.tag === "path" || p.tag === "text")) throw new Error(`Couldn't read the letters of “${board.nodes[t.id].name}”.`);
            out[t.id] = o;
          }
        } finally {
          await page.close().catch(() => undefined);
        }
      });
    }
    return out;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
