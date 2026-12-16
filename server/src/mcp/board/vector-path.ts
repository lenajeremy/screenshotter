// Copied from src/board/vector-path.ts by server/scripts/shared.mjs: change it there.
/**
 * Node-side SVG path & Bezier geometry helpers for MCP vector authoring and boolean ops.
 * Converts structured Bezier points or SVG shapes into clean paths, computes exact cubic bounds,
 * and maps paths between coordinate spaces.
 */
import { mapPath, parsePath, pxValue, type Board, type BoardNode } from "./core.js";

const EPS = 1e-4;
const KAPPA = 0.5522847498307936;

export interface VectorPointInput {
  x: number;
  y: number;
  /** Relative incoming Bezier tangent [dx, dy] from this point. */
  handleIn?: [number, number];
  /** Relative outgoing Bezier tangent [dx, dy] from this point. */
  handleOut?: [number, number];
  /** Corner radius applied when adjacent legs are straight lines. */
  radius?: number;
}

export interface RectBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

const r2 = (n: number) => {
  const v = Math.round(n * 100) / 100;
  return Object.is(v, -0) ? 0 : v;
};

/** Exact bounding box of a single cubic Bezier curve. */
function cubicBounds(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  x3: number,
  y3: number,
) {
  let minX = Math.min(x0, x3);
  let maxX = Math.max(x0, x3);
  let minY = Math.min(y0, y3);
  let maxY = Math.max(y0, y3);
  const eval1 = (a: number, b: number, c: number, d: number, t: number) => {
    const u = 1 - t;
    return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d;
  };
  const roots = (a: number, b: number, c: number, d: number) => {
    const A = -a + 3 * b - 3 * c + d;
    const B = 2 * (a - 2 * b + c);
    const C = b - a;
    const ts: number[] = [];
    if (Math.abs(A) < 1e-9) {
      if (Math.abs(B) > 1e-9) {
        const t = -C / B;
        if (t > 0 && t < 1) ts.push(t);
      }
      return ts;
    }
    const disc = B * B - 4 * A * C;
    if (disc < 0) return ts;
    const sq = Math.sqrt(disc);
    const t1 = (-B + sq) / (2 * A);
    const t2 = (-B - sq) / (2 * A);
    if (t1 > 0 && t1 < 1) ts.push(t1);
    if (t2 > 0 && t2 < 1) ts.push(t2);
    return ts;
  };
  for (const t of roots(x0, x1, x2, x3)) {
    const x = eval1(x0, x1, x2, x3, t);
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
  }
  for (const t of roots(y0, y1, y2, y3)) {
    const y = eval1(y0, y1, y2, y3, t);
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  return { minX, minY, maxX, maxY };
}

/** Convert an SVG elliptical arc into 1..4 cubic tuples [x1, y1, x2, y2, x, y]. */
function arcToCubics(
  x1: number,
  y1: number,
  rx: number,
  ry: number,
  phiDeg: number,
  largeArc: number,
  sweep: number,
  x2: number,
  y2: number,
): Array<[number, number, number, number, number, number]> {
  if (Math.abs(x1 - x2) < 1e-7 && Math.abs(y1 - y2) < 1e-7) return [];
  rx = Math.abs(rx);
  ry = Math.abs(ry);
  if (rx < 1e-7 || ry < 1e-7) return [[x1, y1, x2, y2, x2, y2]];
  const phi = (phiDeg * Math.PI) / 180;
  const cosP = Math.cos(phi);
  const sinP = Math.sin(phi);
  const dx2 = (x1 - x2) / 2;
  const dy2 = (y1 - y2) / 2;
  const x1p = cosP * dx2 + sinP * dy2;
  const y1p = -sinP * dx2 + cosP * dy2;
  const lambda = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry);
  if (lambda > 1) {
    const sq = Math.sqrt(lambda);
    rx *= sq;
    ry *= sq;
  }
  const rx2 = rx * rx;
  const ry2 = ry * ry;
  const num = Math.max(0, rx2 * ry2 - rx2 * y1p * y1p - ry2 * x1p * x1p);
  const den = rx2 * y1p * y1p + ry2 * x1p * x1p;
  const sign = largeArc === sweep ? -1 : 1;
  const coef = den < 1e-12 ? 0 : sign * Math.sqrt(num / den);
  const cxp = (coef * rx * y1p) / ry;
  const cyp = (-coef * ry * x1p) / rx;
  const cx = cosP * cxp - sinP * cyp + (x1 + x2) / 2;
  const cy = sinP * cxp + cosP * cyp + (y1 + y2) / 2;
  const ang = (ux: number, uy: number, vx: number, vy: number) => {
    const mag = Math.hypot(ux, uy) * Math.hypot(vx, vy);
    const a = Math.acos(mag < 1e-12 ? 1 : Math.max(-1, Math.min(1, (ux * vx + uy * vy) / mag)));
    return ux * vy - uy * vx < 0 ? -a : a;
  };
  const ux = (x1p - cxp) / rx;
  const uy = (y1p - cyp) / ry;
  const vx = (-x1p - cxp) / rx;
  const vy = (-y1p - cyp) / ry;
  const theta1 = ang(1, 0, ux, uy);
  let dTheta = ang(ux, uy, vx, vy);
  if (!sweep && dTheta > 0) dTheta -= Math.PI * 2;
  if (sweep && dTheta < 0) dTheta += Math.PI * 2;
  const segs = Math.max(1, Math.ceil(Math.abs(dTheta) / (Math.PI / 2)));
  const delta = dTheta / segs;
  const alpha = (4 / 3) * Math.tan(delta / 4);
  const mapPt = (px: number, py: number): [number, number] => [cosP * (rx * px) - sinP * (ry * py) + cx, sinP * (rx * px) + cosP * (ry * py) + cy];
  const out: Array<[number, number, number, number, number, number]> = [];
  for (let i = 0; i < segs; i++) {
    const a1 = theta1 + i * delta;
    const a2 = a1 + delta;
    const [p1x, p1y] = mapPt(Math.cos(a1) - alpha * Math.sin(a1), Math.sin(a1) + alpha * Math.cos(a1));
    const [p2x, p2y] = mapPt(Math.cos(a2) + alpha * Math.sin(a2), Math.sin(a2) - alpha * Math.cos(a2));
    const [ex, ey] = i === segs - 1 ? [x2, y2] : mapPt(Math.cos(a2), Math.sin(a2));
    out.push([p1x, p1y, p2x, p2y, ex, ey]);
  }
  return out;
}

/** Exact analytical bounding box of any SVG `d` string. */
export function pathBounds(d: string): RectBox {
  const cmds = parsePath(d);
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const expand = (x: number, y: number) => {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  };
  let cx = 0;
  let cy = 0;
  let sx = 0;
  let sy = 0;
  let lastCmd = "";
  let c2x = 0;
  let c2y = 0;
  let qx = 0;
  let qy = 0;

  for (const { c: cmd, a } of cmds) {
    const rel = cmd === cmd.toLowerCase();
    const up = cmd.toUpperCase();
    if (up === "M") {
      cx = rel ? cx + a[0] : a[0];
      cy = rel ? cy + a[1] : a[1];
      sx = cx;
      sy = cy;
      expand(cx, cy);
    } else if (up === "L") {
      cx = rel ? cx + a[0] : a[0];
      cy = rel ? cy + a[1] : a[1];
      expand(cx, cy);
    } else if (up === "H") {
      cx = rel ? cx + a[0] : a[0];
      expand(cx, cy);
    } else if (up === "V") {
      cy = rel ? cy + a[0] : a[0];
      expand(cx, cy);
    } else if (up === "C") {
      const [x1, y1, x2, y2, ex, ey] = rel ? [cx + a[0], cy + a[1], cx + a[2], cy + a[3], cx + a[4], cy + a[5]] : a;
      const b = cubicBounds(cx, cy, x1, y1, x2, y2, ex, ey);
      expand(b.minX, b.minY);
      expand(b.maxX, b.maxY);
      c2x = x2;
      c2y = y2;
      cx = ex;
      cy = ey;
    } else if (up === "S") {
      const x1 = lastCmd === "C" || lastCmd === "S" ? 2 * cx - c2x : cx;
      const y1 = lastCmd === "C" || lastCmd === "S" ? 2 * cy - c2y : cy;
      const [x2, y2, ex, ey] = rel ? [cx + a[0], cy + a[1], cx + a[2], cy + a[3]] : a;
      const b = cubicBounds(cx, cy, x1, y1, x2, y2, ex, ey);
      expand(b.minX, b.minY);
      expand(b.maxX, b.maxY);
      c2x = x2;
      c2y = y2;
      cx = ex;
      cy = ey;
    } else if (up === "Q") {
      const [px, py, ex, ey] = rel ? [cx + a[0], cy + a[1], cx + a[2], cy + a[3]] : a;
      const b = cubicBounds(cx, cy, cx + (2 / 3) * (px - cx), cy + (2 / 3) * (py - cy), ex + (2 / 3) * (px - ex), ey + (2 / 3) * (py - ey), ex, ey);
      expand(b.minX, b.minY);
      expand(b.maxX, b.maxY);
      qx = px;
      qy = py;
      cx = ex;
      cy = ey;
    } else if (up === "T") {
      const px = lastCmd === "Q" || lastCmd === "T" ? 2 * cx - qx : cx;
      const py = lastCmd === "Q" || lastCmd === "T" ? 2 * cy - qy : cy;
      const [ex, ey] = rel ? [cx + a[0], cy + a[1]] : a;
      const b = cubicBounds(cx, cy, cx + (2 / 3) * (px - cx), cy + (2 / 3) * (py - cy), ex + (2 / 3) * (px - ex), ey + (2 / 3) * (py - ey), ex, ey);
      expand(b.minX, b.minY);
      expand(b.maxX, b.maxY);
      qx = px;
      qy = py;
      cx = ex;
      cy = ey;
    } else if (up === "A") {
      const ex = rel ? cx + a[5] : a[5];
      const ey = rel ? cy + a[6] : a[6];
      for (const [x1, y1, x2, y2, nx, ny] of arcToCubics(cx, cy, a[0], a[1], a[2], a[3], a[4], ex, ey)) {
        const b = cubicBounds(cx, cy, x1, y1, x2, y2, nx, ny);
        expand(b.minX, b.minY);
        expand(b.maxX, b.maxY);
        cx = nx;
        cy = ny;
      }
      cx = ex;
      cy = ey;
    } else if (up === "Z") {
      cx = sx;
      cy = sy;
    }
    lastCmd = up;
  }
  if (!Number.isFinite(minX)) return { x: 0, y: 0, width: 0, height: 0 };
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

/** Build an SVG `d` path string from structured Figma-style Bezier points (with optional corner radius). */
export function pointsToSvgPath(points: VectorPointInput[], closed = false): string {
  if (points.length < 2) return "";
  const isZero = (h?: [number, number]) => !h || (Math.abs(h[0]) < EPS && Math.abs(h[1]) < EPS);
  const segCount = closed ? points.length : points.length - 1;
  const allStraight = points.every((p) => isZero(p.handleIn) && isZero(p.handleOut));
  const hasRadius = allStraight && points.some((p) => (p.radius ?? 0) > EPS);

  // Corner-rounded polygon/polyline support
  if (hasRadius) {
    const n = points.length;
    const cmds: string[] = [];
    for (let i = 0; i < n; i++) {
      const p = points[i];
      const r = p.radius ?? 0;
      const canRound = r > EPS && (closed || (i > 0 && i < n - 1));
      if (!canRound) {
        cmds.push(`${i === 0 ? "M" : "L"}${r2(p.x)} ${r2(p.y)}`);
        continue;
      }
      const prev = points[(i - 1 + n) % n];
      const next = points[(i + 1) % n];
      const l1 = Math.hypot(prev.x - p.x, prev.y - p.y);
      const l2 = Math.hypot(next.x - p.x, next.y - p.y);
      if (l1 < EPS || l2 < EPS) {
        cmds.push(`${i === 0 ? "M" : "L"}${r2(p.x)} ${r2(p.y)}`);
        continue;
      }
      const u1x = (prev.x - p.x) / l1;
      const u1y = (prev.y - p.y) / l1;
      const u2x = (next.x - p.x) / l2;
      const u2y = (next.y - p.y) / l2;
      const theta = Math.acos(Math.max(-1, Math.min(1, u1x * u2x + u1y * u2y)));
      if (theta < 0.02 || theta > Math.PI - 0.02) {
        cmds.push(`${i === 0 ? "M" : "L"}${r2(p.x)} ${r2(p.y)}`);
        continue;
      }
      const d = Math.min(r / Math.tan(theta / 2), l1 / 2, l2 / 2);
      const kappa = (4 / 3) * Math.tan((Math.PI - theta) / 4);
      const hLen = d * Math.tan(theta / 2) * kappa;
      const ax = p.x + u1x * d;
      const ay = p.y + u1y * d;
      const bx = p.x + u2x * d;
      const by = p.y + u2y * d;
      cmds.push(`${i === 0 ? "M" : "L"}${r2(ax)} ${r2(ay)}`);
      cmds.push(`C${r2(ax - u1x * hLen)} ${r2(ay - u1y * hLen)} ${r2(bx - u2x * hLen)} ${r2(by - u2y * hLen)} ${r2(bx)} ${r2(by)}`);
    }
    if (closed) cmds.push("Z");
    return cmds.join(" ");
  }

  const cmds: string[] = [`M${r2(points[0].x)} ${r2(points[0].y)}`];
  for (let i = 0; i < segCount; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    const ta = a.handleOut ?? [0, 0];
    const tb = b.handleIn ?? [0, 0];
    if (isZero(ta) && isZero(tb)) {
      if (closed && i === segCount - 1) cmds.push("Z");
      else cmds.push(`L${r2(b.x)} ${r2(b.y)}`);
    } else {
      cmds.push(`C${r2(a.x + ta[0])} ${r2(a.y + ta[1])} ${r2(b.x + tb[0])} ${r2(b.y + tb[1])} ${r2(b.x)} ${r2(b.y)}`);
      if (closed && i === segCount - 1) cmds.push("Z");
    }
  }
  return cmds.join(" ");
}

/** Convert an SVG primitive tag + attributes into an SVG `d` path string. */
export function shapeTagToPathD(tag: string, attrs: Record<string, string> = {}): string {
  const t = tag.toLowerCase();
  const num = (k: string, def = 0) => {
    const v = parseFloat(attrs[k]);
    return Number.isFinite(v) ? v : def;
  };
  if (t === "path") return attrs.d ?? "";
  if (t === "rect") {
    const x = num("x");
    const y = num("y");
    const w = num("width");
    const h = num("height");
    const rxRaw = attrs.rx !== undefined ? num("rx") : attrs.ry !== undefined ? num("ry") : 0;
    const ryRaw = attrs.ry !== undefined ? num("ry") : rxRaw;
    const rx = Math.min(Math.max(0, rxRaw), w / 2);
    const ry = Math.min(Math.max(0, ryRaw), h / 2);
    if (rx < EPS && ry < EPS) return `M${r2(x)} ${r2(y)} L${r2(x + w)} ${r2(y)} L${r2(x + w)} ${r2(y + h)} L${r2(x)} ${r2(y + h)} Z`;
    const kx = rx * KAPPA;
    const ky = ry * KAPPA;
    return [
      `M${r2(x + rx)} ${r2(y)}`,
      `L${r2(x + w - rx)} ${r2(y)}`,
      `C${r2(x + w - rx + kx)} ${r2(y)} ${r2(x + w)} ${r2(y + ry - ky)} ${r2(x + w)} ${r2(y + ry)}`,
      `L${r2(x + w)} ${r2(y + h - ry)}`,
      `C${r2(x + w)} ${r2(y + h - ry + ky)} ${r2(x + w - rx + kx)} ${r2(y + h)} ${r2(x + w - rx)} ${r2(y + h)}`,
      `L${r2(x + rx)} ${r2(y + h)}`,
      `C${r2(x + rx - kx)} ${r2(y + h)} ${r2(x)} ${r2(y + h - ry + ky)} ${r2(x)} ${r2(y + h - ry)}`,
      `L${r2(x)} ${r2(y + ry)}`,
      `C${r2(x)} ${r2(y + ry - ky)} ${r2(x + rx - kx)} ${r2(y)} ${r2(x + rx)} ${r2(y)}`,
      "Z",
    ].join(" ");
  }
  if (t === "circle" || t === "ellipse") {
    const cx = num("cx");
    const cy = num("cy");
    const rx = t === "circle" ? num("r") : num("rx");
    const ry = t === "circle" ? rx : num("ry");
    const kx = rx * KAPPA;
    const ky = ry * KAPPA;
    return [
      `M${r2(cx)} ${r2(cy - ry)}`,
      `C${r2(cx + kx)} ${r2(cy - ry)} ${r2(cx + rx)} ${r2(cy - ky)} ${r2(cx + rx)} ${r2(cy)}`,
      `C${r2(cx + rx)} ${r2(cy + ky)} ${r2(cx + kx)} ${r2(cy + ry)} ${r2(cx)} ${r2(cy + ry)}`,
      `C${r2(cx - kx)} ${r2(cy + ry)} ${r2(cx - rx)} ${r2(cy + ky)} ${r2(cx - rx)} ${r2(cy)}`,
      `C${r2(cx - rx)} ${r2(cy - ky)} ${r2(cx - kx)} ${r2(cy - ry)} ${r2(cx)} ${r2(cy - ry)}`,
      "Z",
    ].join(" ");
  }
  if (t === "line") return `M${r2(num("x1"))} ${r2(num("y1"))} L${r2(num("x2"))} ${r2(num("y2"))}`;
  if (t === "polyline" || t === "polygon") {
    const nums = String(attrs.points ?? "").match(/[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/gi)?.map(Number) ?? [];
    if (nums.length < 4) return "";
    const cmds = [`M${r2(nums[0])} ${r2(nums[1])}`];
    for (let i = 2; i + 1 < nums.length; i += 2) cmds.push(`L${r2(nums[i])} ${r2(nums[i + 1])}`);
    if (t === "polygon") cmds.push("Z");
    return cmds.join(" ");
  }
  return "";
}

/** Shift & scale an SVG path `d` from `(srcX, srcY, srcW, srcH)` into `(dstX, dstY, dstW, dstH)`. */
export function fitPathToBox(d: string, src: RectBox, dst: RectBox): string {
  const sx = src.width > EPS ? dst.width / src.width : 1;
  const sy = src.height > EPS ? dst.height / src.height : 1;
  return mapPath(
    d,
    (x, y) => [r2(dst.x + (x - src.x) * sx), r2(dst.y + (y - src.y) * sy)],
    sx,
    sy,
  );
}

/** Normalize a path `d` so its exact bounding box starts at `(0, 0)`. */
export function normalizePath(d: string): { d: string; bounds: RectBox; width: number; height: number } {
  const bounds = pathBounds(d);
  const width = Math.max(1, r2(bounds.width));
  const height = Math.max(1, r2(bounds.height));
  const shifted =
    Math.abs(bounds.x) > EPS || Math.abs(bounds.y) > EPS
      ? mapPath(d, (x, y) => [r2(x - bounds.x), r2(y - bounds.y)], 1, 1)
      : d;
  return { d: shifted, bounds, width, height };
}

/** Parse SVG viewBox from attrs or `<svg ...>` markup. */
function parseViewBoxFrom(attrs?: Record<string, string>, rawSvg?: string, fallbackW = 100, fallbackH = 100): RectBox {
  let vb = attrs?.viewBox ?? "";
  if (!vb && rawSvg) {
    const m = /\bviewBox\s*=\s*["']([^"']+)["']/i.exec(rawSvg);
    if (m) vb = m[1];
  }
  const nums = vb.trim().split(/[\s,]+/).map(Number);
  if (nums.length === 4 && nums.every(Number.isFinite) && nums[2] > 0 && nums[3] > 0) {
    return { x: nums[0], y: nums[1], width: nums[2], height: nums[3] };
  }
  return { x: 0, y: 0, width: Math.max(1, fallbackW), height: Math.max(1, fallbackH) };
}

/** Extract SVG geometry elements from raw `<svg>` markup (excluding `<defs>` / `<mask>` / `<clipPath>`). */
function extractPathsFromSvgMarkup(rawSvg: string): Array<{ d: string; fillRule: string; fill?: string; stroke?: string; strokeWidth?: string }> {
  const stripped = rawSvg.replace(/<(defs|clipPath|mask)\b[\s\S]*?<\/\1>/gi, "");
  const out: Array<{ d: string; fillRule: string; fill?: string; stroke?: string; strokeWidth?: string }> = [];
  const re = /<(path|rect|circle|ellipse|polygon)\b([^>]*)\/?>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(stripped))) {
    const tag = m[1].toLowerCase();
    const attrStr = m[2];
    const attrs: Record<string, string> = {};
    for (const a of attrStr.matchAll(/([a-zA-Z_:][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
      attrs[a[1]] = a[2] ?? a[3] ?? "";
    }
    const d = shapeTagToPathD(tag, attrs);
    if (!d) continue;
    out.push({
      d,
      fillRule: attrs["fill-rule"] ?? "nonzero",
      fill: attrs.fill,
      stroke: attrs.stroke,
      strokeWidth: attrs["stroke-width"],
    });
  }
  return out;
}

/** Extract world-coordinate SVG path + primary paint for a board node given its layout box. */
export function extractNodePathInBox(
  board: Board,
  id: string,
  box: RectBox,
): { d: string; fillRule: string; paint: { fill: string; stroke?: string; strokeWidth?: string } } | null {
  const n: BoardNode | undefined = board.nodes[id];
  if (!n) return null;

  if (n.type === "frame") {
    const rxRaw = pxValue(n.style.borderRadius) ?? 0;
    const rx = Math.min(Math.max(0, rxRaw), box.width / 2, box.height / 2);
    const d = shapeTagToPathD("rect", {
      x: String(box.x),
      y: String(box.y),
      width: String(box.width),
      height: String(box.height),
      rx: String(rx),
    });
    const fill = n.style.backgroundColor || n.style.background || "#d9d9de";
    const bw = pxValue(n.style.borderWidth);
    const stroke = bw && bw > 0 ? n.style.borderColor || "#111111" : undefined;
    return { d, fillRule: "nonzero", paint: { fill, ...(stroke ? { stroke, strokeWidth: String(bw) } : {}) } };
  }

  if (n.type === "svg") {
    const vb = parseViewBoxFrom(n.attrs, n.svg, box.width, box.height);
    if (n.svg) {
      const items = extractPathsFromSvgMarkup(n.svg);
      if (!items.length) return null;
      const mapped = items.map((it) => fitPathToBox(it.d, vb, box)).join(" ");
      return {
        d: mapped,
        fillRule: items[0].fillRule,
        paint: {
          fill: items[0].fill && items[0].fill !== "none" ? items[0].fill : "#d9d9de",
          ...(items[0].stroke && items[0].stroke !== "none" ? { stroke: items[0].stroke, strokeWidth: items[0].strokeWidth ?? "1" } : {}),
        },
      };
    }
    // Split SVG: collect all descendant vector shapes
    const ds: string[] = [];
    let fillRule = "nonzero";
    let paint: { fill: string; stroke?: string; strokeWidth?: string } | null = null;
    const walk = (nid: string) => {
      const c = board.nodes[nid];
      if (!c || c.hidden) return;
      if (c.type === "vector" && c.tag && c.tag !== "g") {
        const raw = shapeTagToPathD(c.tag, c.attrs ?? {});
        if (raw) {
          ds.push(fitPathToBox(raw, vb, box));
          if (!paint) {
            fillRule = c.attrs?.["fill-rule"] ?? "nonzero";
            paint = {
              fill: c.attrs?.fill && c.attrs.fill !== "none" ? c.attrs.fill : "#d9d9de",
              ...(c.attrs?.stroke && c.attrs.stroke !== "none" ? { stroke: c.attrs.stroke, strokeWidth: c.attrs["stroke-width"] ?? "1" } : {}),
            };
          }
        }
      }
      for (const ch of c.children ?? []) walk(ch);
    };
    for (const ch of n.children ?? []) walk(ch);
    if (!ds.length) return null;
    return { d: ds.join(" "), fillRule, paint: paint ?? { fill: "#d9d9de" } };
  }

  if (n.type === "vector" && n.tag && n.tag !== "g") {
    // Locate owning svg to map viewBox -> parent box
    let svgId = n.parent;
    while (svgId && board.nodes[svgId]?.type === "vector") svgId = board.nodes[svgId].parent;
    const svg = svgId ? board.nodes[svgId] : null;
    const raw = shapeTagToPathD(n.tag, n.attrs ?? {});
    if (!raw) return null;
    const vb = svg ? parseViewBoxFrom(svg.attrs, svg.svg, box.width, box.height) : pathBounds(raw);
    const mapped = fitPathToBox(raw, vb, box);
    return {
      d: mapped,
      fillRule: n.attrs?.["fill-rule"] ?? "nonzero",
      paint: {
        fill: n.attrs?.fill && n.attrs.fill !== "none" ? n.attrs.fill : "#d9d9de",
        ...(n.attrs?.stroke && n.attrs.stroke !== "none" ? { stroke: n.attrs.stroke, strokeWidth: n.attrs["stroke-width"] ?? "1" } : {}),
      },
    };
  }

  return null;
}

/** Merge a CSS transform update (`rotate` deg, `flip: "x" | "y"`) cleanly without losing existing transforms. */
export function applyTransformCss(
  existing: string | undefined,
  opts: { rotate?: number; rotateBy?: number; flip?: "x" | "y" },
): string | null {
  let rot = 0;
  let sx = 1;
  let sy = 1;
  const s = String(existing ?? "").trim();
  const rm = /rotate\(\s*([+-]?\d*\.?\d+)deg\s*\)/i.exec(s);
  if (rm) rot = parseFloat(rm[1]) || 0;
  const sm = /scale\(\s*([+-]?\d*\.?\d+)\s*(?:,\s*([+-]?\d*\.?\d+)\s*)?\)/i.exec(s);
  if (sm) {
    sx = parseFloat(sm[1]) || 1;
    sy = sm[2] !== undefined ? parseFloat(sm[2]) || 1 : sx;
  }
  const sxm = /scaleX\(\s*([+-]?\d*\.?\d+)\s*\)/i.exec(s);
  if (sxm) sx = parseFloat(sxm[1]) || 1;
  const sym = /scaleY\(\s*([+-]?\d*\.?\d+)\s*\)/i.exec(s);
  if (sym) sy = parseFloat(sym[1]) || 1;

  if (opts.rotate !== undefined) rot = opts.rotate;
  if (opts.rotateBy !== undefined) rot += opts.rotateBy;
  rot = ((rot % 360) + 360) % 360;
  if (rot > 180) rot -= 360;
  if (opts.flip === "x") sx = -sx;
  if (opts.flip === "y") sy = -sy;

  const parts: string[] = [];
  if (Math.abs(rot) > 1e-3) parts.push(`rotate(${r2(rot)}deg)`);
  if (sx !== 1 || sy !== 1) parts.push(`scale(${r2(sx)}, ${r2(sy)})`);
  return parts.length ? parts.join(" ") : null;
}
