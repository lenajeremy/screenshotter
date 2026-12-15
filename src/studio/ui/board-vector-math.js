// Vector network and Bezier math for Glassine's Figma-style vector editor.
// Pure ES module (no DOM dependencies) so it can be unit-tested directly in Node.

const EPS = 1e-4;
const KAPPA = 0.5522847498307936; // 4/3 * (sqrt(2) - 1)

export const r2 = (n) => {
  const v = Math.round(n * 100) / 100;
  return Object.is(v, -0) ? 0 : v;
};

export const dist = (ax, ay, bx, by) => Math.hypot(bx - ax, by - ay);
export const len = (x, y) => Math.hypot(x, y);

export function cloneNetwork(net) {
  return {
    nextV: net.nextV,
    nextS: net.nextS,
    vertices: net.vertices.map((v) => ({ id: v.id, x: v.x, y: v.y, mirror: v.mirror ?? "none", radius: v.radius ?? 0 })),
    segments: net.segments.map((s) => ({ id: s.id, a: s.a, b: s.b, ta: { x: s.ta.x, y: s.ta.y }, tb: { x: s.tb.x, y: s.tb.y } })),
  };
}

export function createNetwork() {
  return { nextV: 1, nextS: 1, vertices: [], segments: [] };
}

export function addVertex(net, x, y, mirror = "none", radius = 0) {
  const v = { id: net.nextV++, x, y, mirror, radius };
  net.vertices.push(v);
  return v;
}

export function addSegment(net, a, b, ta = { x: 0, y: 0 }, tb = { x: 0, y: 0 }) {
  const s = { id: net.nextS++, a, b, ta: { x: ta.x, y: ta.y }, tb: { x: tb.x, y: tb.y } };
  net.segments.push(s);
  return s;
}

const vertexIdxCache = new WeakMap();
const segmentIdxCache = new WeakMap();

function vertexMapOf(net) {
  const arr = net.vertices;
  let rec = vertexIdxCache.get(arr);
  if (rec && rec.len === arr.length && rec.last === arr[arr.length - 1]) return rec.map;
  const map = new Map();
  for (let i = 0; i < arr.length; i++) map.set(arr[i].id, arr[i]);
  rec = { len: arr.length, last: arr[arr.length - 1], map };
  vertexIdxCache.set(arr, rec);
  return map;
}

function segmentMapOf(net) {
  const arr = net.segments;
  let rec = segmentIdxCache.get(arr);
  if (rec && rec.len === arr.length && rec.last === arr[arr.length - 1]) return rec.map;
  const map = new Map();
  for (let i = 0; i < arr.length; i++) map.set(arr[i].id, arr[i]);
  rec = { len: arr.length, last: arr[arr.length - 1], map };
  segmentIdxCache.set(arr, rec);
  return map;
}

export const getVertex = (net, id) => {
  const hit = vertexMapOf(net).get(id);
  if (hit && hit.id === id) return hit;
  return net.vertices.find((v) => v.id === id) ?? null;
};
export const getSegment = (net, id) => {
  const hit = segmentMapOf(net).get(id);
  if (hit && hit.id === id) return hit;
  return net.segments.find((s) => s.id === id) ?? null;
};

/** Segments attached to vertex `vid`, each with `{ seg, end: "a"|"b", other: number, tangent: {x,y} }`. */
export function incidentSegments(net, vid) {
  const out = [];
  for (const seg of net.segments) {
    if (seg.a === vid) out.push({ seg, end: "a", other: seg.b, tangent: seg.ta });
    if (seg.b === vid) out.push({ seg, end: "b", other: seg.a, tangent: seg.tb });
  }
  return out;
}

export function isStraightSegment(seg) {
  return Math.abs(seg.ta.x) < EPS && Math.abs(seg.ta.y) < EPS && Math.abs(seg.tb.x) < EPS && Math.abs(seg.tb.y) < EPS;
}

/** Control points [P0, P1, P2, P3] for a segment. */
export function segmentPoints(net, seg) {
  const va = getVertex(net, seg.a);
  const vb = getVertex(net, seg.b);
  if (!va || !vb) return null;
  return [
    { x: va.x, y: va.y },
    { x: va.x + seg.ta.x, y: va.y + seg.ta.y },
    { x: vb.x + seg.tb.x, y: vb.y + seg.tb.y },
    { x: vb.x, y: vb.y },
  ];
}

// =============================================================================================
// Cubic Bezier primitives

export function evalCubic(p0, p1, p2, p3, t) {
  const u = 1 - t;
  const u2 = u * u;
  const t2 = t * t;
  return {
    x: u2 * u * p0.x + 3 * u2 * t * p1.x + 3 * u * t2 * p2.x + t2 * t * p3.x,
    y: u2 * u * p0.y + 3 * u2 * t * p1.y + 3 * u * t2 * p2.y + t2 * t * p3.y,
  };
}

export function cubicDeriv(p0, p1, p2, p3, t) {
  const u = 1 - t;
  return {
    x: 3 * u * u * (p1.x - p0.x) + 6 * u * t * (p2.x - p1.x) + 3 * t * t * (p3.x - p2.x),
    y: 3 * u * u * (p1.y - p0.y) + 6 * u * t * (p2.y - p1.y) + 3 * t * t * (p3.y - p2.y),
  };
}

export function cubicSecondDeriv(p0, p1, p2, p3, t) {
  const u = 1 - t;
  return {
    x: 6 * u * (p2.x - 2 * p1.x + p0.x) + 6 * t * (p3.x - 2 * p2.x + p1.x),
    y: 6 * u * (p2.y - 2 * p1.y + p0.y) + 6 * t * (p3.y - 2 * p2.y + p1.y),
  };
}

/** Exact De Casteljau split of cubic Bezier at parameter `t`. */
export function splitCubic(p0, p1, p2, p3, t) {
  const lerp = (a, b) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  const q0 = lerp(p0, p1);
  const q1 = lerp(p1, p2);
  const q2 = lerp(p2, p3);
  const r0 = lerp(q0, q1);
  const r1 = lerp(q1, q2);
  const s = lerp(r0, r1);
  return {
    left: [p0, q0, r0, s],
    right: [s, r1, q2, p3],
    point: s,
  };
}

/** Analytical exact bounding box of a single cubic Bezier curve. */
export function cubicBounds(p0, p1, p2, p3) {
  let minX = Math.min(p0.x, p3.x);
  let maxX = Math.max(p0.x, p3.x);
  let minY = Math.min(p0.y, p3.y);
  let maxY = Math.max(p0.y, p3.y);
  const roots = (a, b, c, d) => {
    const A = -a + 3 * b - 3 * c + d;
    const B = 2 * (a - 2 * b + c);
    const C = b - a;
    const ts = [];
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
  for (const t of roots(p0.x, p1.x, p2.x, p3.x)) {
    const x = evalCubic(p0, p1, p2, p3, t).x;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
  }
  for (const t of roots(p0.y, p1.y, p2.y, p3.y)) {
    const y = evalCubic(p0, p1, p2, p3, t).y;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY, maxX, maxY };
}

/** Exact bounding box of a vector network (handles curves and isolated vertices). */
export function networkBounds(net) {
  if (!net.vertices.length) return { x: 0, y: 0, width: 0, height: 0 };
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const expand = (x, y) => {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  };
  for (const v of net.vertices) expand(v.x, v.y);
  for (const seg of net.segments) {
    if (isStraightSegment(seg)) continue;
    const pts = segmentPoints(net, seg);
    if (!pts) continue;
    const b = cubicBounds(pts[0], pts[1], pts[2], pts[3]);
    expand(b.x, b.y);
    expand(b.maxX, b.maxY);
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

/** Closest point on a single segment to `(px, py)`. */
export function closestPointOnSegment(net, seg, px, py) {
  const pts = segmentPoints(net, seg);
  if (!pts) return null;
  const [p0, p1, p2, p3] = pts;
  if (isStraightSegment(seg)) {
    const dx = p3.x - p0.x;
    const dy = p3.y - p0.y;
    const l2 = dx * dx + dy * dy;
    const t = l2 < 1e-9 ? 0 : Math.max(0, Math.min(1, ((px - p0.x) * dx + (py - p0.y) * dy) / l2));
    const x = p0.x + dx * t;
    const y = p0.y + dy * t;
    return { t, x, y, dist: Math.hypot(px - x, py - y) };
  }
  // Coarse sample then Newton-Raphson refinement
  const SAMPLES = 28;
  let bestT = 0;
  let bestD2 = Infinity;
  for (let i = 0; i <= SAMPLES; i++) {
    const t = i / SAMPLES;
    const p = evalCubic(p0, p1, p2, p3, t);
    const d2 = (p.x - px) ** 2 + (p.y - py) ** 2;
    if (d2 < bestD2) {
      bestD2 = d2;
      bestT = t;
    }
  }
  let t = bestT;
  for (let i = 0; i < 6; i++) {
    const p = evalCubic(p0, p1, p2, p3, t);
    const d1 = cubicDeriv(p0, p1, p2, p3, t);
    const d2 = cubicSecondDeriv(p0, p1, p2, p3, t);
    const rx = p.x - px;
    const ry = p.y - py;
    const f = rx * d1.x + ry * d1.y;
    const fp = d1.x * d1.x + d1.y * d1.y + rx * d2.x + ry * d2.y;
    if (Math.abs(fp) < 1e-9) break;
    const next = Math.max(0, Math.min(1, t - f / fp));
    if (Math.abs(next - t) < 1e-6) {
      t = next;
      break;
    }
    t = next;
  }
  const pt = evalCubic(p0, p1, p2, p3, t);
  const d = Math.hypot(pt.x - px, pt.y - py);
  // Make sure Newton didn't jump further away
  if (d * d <= bestD2 + 1e-6) return { t, x: pt.x, y: pt.y, dist: d };
  const bp = evalCubic(p0, p1, p2, p3, bestT);
  return { t: bestT, x: bp.x, y: bp.y, dist: Math.sqrt(bestD2) };
}

export function closestPointOnNetwork(net, px, py) {
  let best = null;
  for (const seg of net.segments) {
    const hit = closestPointOnSegment(net, seg, px, py);
    if (hit && (!best || hit.dist < best.dist)) best = { segId: seg.id, ...hit };
  }
  return best;
}

// =============================================================================================
// SVG Path & Shape -> Vector Network

/** Convert an SVG elliptical arc (x1,y1 -> x2,y2) into 1..4 cubic Bezier tuples [cp1x,cp1y,cp2x,cp2y,x,y]. */
function arcToCubics(x1, y1, rx, ry, phiDeg, largeArc, sweep, x2, y2) {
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

  // Ensure radii are large enough
  let lambda = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry);
  if (lambda > 1) {
    const sq = Math.sqrt(lambda);
    rx *= sq;
    ry *= sq;
  }

  const rx2 = rx * rx;
  const ry2 = ry * ry;
  const x1p2 = x1p * x1p;
  const y1p2 = y1p * y1p;
  const num = Math.max(0, rx2 * ry2 - rx2 * y1p2 - ry2 * x1p2);
  const den = rx2 * y1p2 + ry2 * x1p2;
  const sign = largeArc === sweep ? -1 : 1;
  const coef = den < 1e-12 ? 0 : sign * Math.sqrt(num / den);
  const cxp = (coef * rx * y1p) / ry;
  const cyp = (-coef * ry * x1p) / rx;

  const cx = cosP * cxp - sinP * cyp + (x1 + x2) / 2;
  const cy = sinP * cxp + cosP * cyp + (y1 + y2) / 2;

  const vecAngle = (ux, uy, vx, vy) => {
    const dot = ux * vx + uy * vy;
    const mag = Math.hypot(ux, uy) * Math.hypot(vx, vy);
    const ratio = mag < 1e-12 ? 1 : Math.max(-1, Math.min(1, dot / mag));
    const ang = Math.acos(ratio);
    return ux * vy - uy * vx < 0 ? -ang : ang;
  };

  const ux = (x1p - cxp) / rx;
  const uy = (y1p - cyp) / ry;
  const vx = (-x1p - cxp) / rx;
  const vy = (-y1p - cyp) / ry;
  const theta1 = vecAngle(1, 0, ux, uy);
  let dTheta = vecAngle(ux, uy, vx, vy);
  if (!sweep && dTheta > 0) dTheta -= Math.PI * 2;
  if (sweep && dTheta < 0) dTheta += Math.PI * 2;

  const segs = Math.max(1, Math.ceil(Math.abs(dTheta) / (Math.PI / 2)));
  const delta = dTheta / segs;
  const alpha = (4 / 3) * Math.tan(delta / 4);
  const mapPt = (px, py) => [cosP * (rx * px) - sinP * (ry * py) + cx, sinP * (rx * px) + cosP * (ry * py) + cy];

  const out = [];
  for (let i = 0; i < segs; i++) {
    const a1 = theta1 + i * delta;
    const a2 = a1 + delta;
    const c1 = Math.cos(a1);
    const s1 = Math.sin(a1);
    const c2 = Math.cos(a2);
    const s2 = Math.sin(a2);
    const [p1x, p1y] = mapPt(c1 - alpha * s1, s1 + alpha * c1);
    const [p2x, p2y] = mapPt(c2 + alpha * s2, s2 - alpha * c2);
    const [ex, ey] = i === segs - 1 ? [x2, y2] : mapPt(c2, s2);
    out.push([p1x, p1y, p2x, p2y, ex, ey]);
  }
  return out;
}

/** Tokenize SVG path `d` string accurately (handles compact arc flags like `a5 5 0 0110 10`). */
function tokenizePath(d) {
  const cmds = [];
  const s = String(d ?? "");
  let i = 0;
  const n = s.length;
  const skipWs = () => {
    while (i < n && /[\s,]/.test(s[i])) i++;
  };
  const readNum = () => {
    skipWs();
    const m = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/i.exec(s.slice(i));
    if (!m) return null;
    i += m[0].length;
    return Number(m[0]);
  };
  const readFlag = () => {
    skipWs();
    if (i < n && (s[i] === "0" || s[i] === "1")) return Number(s[i++]);
    return null;
  };
  const ARITY = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };
  let cmd = null;
  while (i < n) {
    skipWs();
    if (i >= n) break;
    const ch = s[i];
    if (/[a-z]/i.test(ch)) {
      cmd = ch;
      i++;
    } else if (!cmd) {
      break;
    }
    const up = cmd.toUpperCase();
    const arity = ARITY[up];
    if (arity === undefined) break;
    if (arity === 0) {
      cmds.push([cmd]);
      cmd = null;
      continue;
    }
    const args = [];
    let ok = true;
    for (let k = 0; k < arity; k++) {
      const v = up === "A" && (k === 3 || k === 4) ? readFlag() : readNum();
      if (v === null || !Number.isFinite(v)) {
        ok = false;
        break;
      }
      args.push(v);
    }
    if (!ok) break;
    cmds.push([cmd, ...args]);
    // Per SVG spec, subsequent coordinate pairs after M/m are treated as L/l
    if (cmd === "M") cmd = "L";
    else if (cmd === "m") cmd = "l";
  }
  return cmds;
}

/** Infer Figma mirror modes on vertices from their incident handles. */
export function inferMirrorModes(net) {
  for (const v of net.vertices) {
    const inc = incidentSegments(net, v.id);
    if (inc.length !== 2) {
      v.mirror = "none";
      continue;
    }
    const t1 = inc[0].tangent;
    const t2 = inc[1].tangent;
    const l1 = len(t1.x, t1.y);
    const l2 = len(t2.x, t2.y);
    if (l1 < 0.25 || l2 < 0.25) {
      v.mirror = "none";
      continue;
    }
    const dot = (t1.x * t2.x + t1.y * t2.y) / (l1 * l2);
    if (dot < -0.996) {
      v.mirror = Math.abs(l1 - l2) <= Math.max(0.5, Math.max(l1, l2) * 0.03) ? "angle-and-length" : "angle";
    } else {
      v.mirror = "none";
    }
  }
  return net;
}

/** Parse any SVG `d` string into an editable Vector Network. */
export function parseSvgToNetwork(d) {
  const net = createNetwork();
  const cmds = tokenizePath(d);
  let cx = 0;
  let cy = 0;
  let startV = null;
  let curV = null;
  let lastCmd = "";
  let lastC2 = null; // absolute last cubic 2nd control point
  let lastQ = null; // absolute last quadratic control point

  const ensureStart = () => {
    if (!curV) {
      curV = addVertex(net, cx, cy);
      startV = curV;
    }
  };

  const pushCubic = (x1, y1, x2, y2, ex, ey) => {
    ensureStart();
    const ta = { x: x1 - curV.x, y: y1 - curV.y };
    const tb = { x: x2 - ex, y: y2 - ey };
    // Avoid zero-length degenerate segment
    if (dist(curV.x, curV.y, ex, ey) < EPS && len(ta.x, ta.y) < EPS && len(tb.x, tb.y) < EPS) {
      cx = ex;
      cy = ey;
      return;
    }
    const nextV = addVertex(net, ex, ey);
    addSegment(net, curV.id, nextV.id, ta, tb);
    curV = nextV;
    cx = ex;
    cy = ey;
  };

  const pushLine = (ex, ey) => {
    ensureStart();
    if (dist(curV.x, curV.y, ex, ey) < EPS) {
      cx = ex;
      cy = ey;
      return;
    }
    const nextV = addVertex(net, ex, ey);
    addSegment(net, curV.id, nextV.id);
    curV = nextV;
    cx = ex;
    cy = ey;
  };

  for (const [cmd, ...a] of cmds) {
    const rel = cmd === cmd.toLowerCase();
    const up = cmd.toUpperCase();
    if (up === "M") {
      cx = rel ? cx + a[0] : a[0];
      cy = rel ? cy + a[1] : a[1];
      curV = addVertex(net, cx, cy);
      startV = curV;
      lastC2 = null;
      lastQ = null;
    } else if (up === "L") {
      const ex = rel ? cx + a[0] : a[0];
      const ey = rel ? cy + a[1] : a[1];
      pushLine(ex, ey);
      lastC2 = null;
      lastQ = null;
    } else if (up === "H") {
      const ex = rel ? cx + a[0] : a[0];
      pushLine(ex, cy);
      lastC2 = null;
      lastQ = null;
    } else if (up === "V") {
      const ey = rel ? cy + a[0] : a[0];
      pushLine(cx, ey);
      lastC2 = null;
      lastQ = null;
    } else if (up === "C") {
      const [x1, y1, x2, y2, ex, ey] = rel ? [cx + a[0], cy + a[1], cx + a[2], cy + a[3], cx + a[4], cy + a[5]] : a;
      pushCubic(x1, y1, x2, y2, ex, ey);
      lastC2 = { x: x2, y: y2 };
      lastQ = null;
    } else if (up === "S") {
      const rx1 = lastCmd === "C" || lastCmd === "S" ? 2 * cx - lastC2.x : cx;
      const ry1 = lastCmd === "C" || lastCmd === "S" ? 2 * cy - lastC2.y : cy;
      const [x2, y2, ex, ey] = rel ? [cx + a[0], cy + a[1], cx + a[2], cy + a[3]] : a;
      pushCubic(rx1, ry1, x2, y2, ex, ey);
      lastC2 = { x: x2, y: y2 };
      lastQ = null;
    } else if (up === "Q") {
      const [qx, qy, ex, ey] = rel ? [cx + a[0], cy + a[1], cx + a[2], cy + a[3]] : a;
      const x1 = cx + (2 / 3) * (qx - cx);
      const y1 = cy + (2 / 3) * (qy - cy);
      const x2 = ex + (2 / 3) * (qx - ex);
      const y2 = ey + (2 / 3) * (qy - ey);
      pushCubic(x1, y1, x2, y2, ex, ey);
      lastQ = { x: qx, y: qy };
      lastC2 = null;
    } else if (up === "T") {
      const qx = lastCmd === "Q" || lastCmd === "T" ? 2 * cx - lastQ.x : cx;
      const qy = lastCmd === "Q" || lastCmd === "T" ? 2 * cy - lastQ.y : cy;
      const [ex, ey] = rel ? [cx + a[0], cy + a[1]] : a;
      const x1 = cx + (2 / 3) * (qx - cx);
      const y1 = cy + (2 / 3) * (qy - cy);
      const x2 = ex + (2 / 3) * (qx - ex);
      const y2 = ey + (2 / 3) * (qy - ey);
      pushCubic(x1, y1, x2, y2, ex, ey);
      lastQ = { x: qx, y: qy };
      lastC2 = null;
    } else if (up === "A") {
      const [rx, ry, phi, largeArc, sweep] = a;
      const ex = rel ? cx + a[5] : a[5];
      const ey = rel ? cy + a[6] : a[6];
      const cubics = arcToCubics(cx, cy, rx, ry, phi, largeArc, sweep, ex, ey);
      for (const [x1, y1, x2, y2, nx, ny] of cubics) pushCubic(x1, y1, x2, y2, nx, ny);
      lastC2 = null;
      lastQ = null;
    } else if (up === "Z") {
      if (startV && curV && curV.id !== startV.id) {
        if (dist(curV.x, curV.y, startV.x, startV.y) < 0.05) {
          // Weld curV into startV so closed curve loops share one anchor cleanly
          const lastSeg = net.segments[net.segments.length - 1];
          if (lastSeg && lastSeg.b === curV.id) lastSeg.b = startV.id;
          net.vertices = net.vertices.filter((v) => v.id !== curV.id);
        } else {
          addSegment(net, curV.id, startV.id);
        }
        curV = startV;
        cx = startV.x;
        cy = startV.y;
      }
      lastC2 = null;
      lastQ = null;
    }
    lastCmd = up;
  }

  return inferMirrorModes(net);
}

/** Convert any SVG vector primitive (`path`, `rect`, `circle`, `ellipse`, `line`, `polyline`, `polygon`) into a VNet. */
export function shapeToNetwork(tag, attrs = {}) {
  const t = String(tag ?? "path").toLowerCase();
  const num = (k, def = 0) => {
    const v = parseFloat(attrs[k]);
    return Number.isFinite(v) ? v : def;
  };
  if (t === "path") return parseSvgToNetwork(attrs.d ?? "");
  if (t === "rect") {
    const x = num("x");
    const y = num("y");
    const w = num("width");
    const h = num("height");
    const rxRaw = attrs.rx !== undefined ? num("rx") : attrs.ry !== undefined ? num("ry") : 0;
    const ryRaw = attrs.ry !== undefined ? num("ry") : rxRaw;
    const rx = Math.min(Math.max(0, rxRaw), w / 2);
    const ry = Math.min(Math.max(0, ryRaw), h / 2);
    const net = createNetwork();
    if (rx < EPS && ry < EPS) {
      const v0 = addVertex(net, x, y);
      const v1 = addVertex(net, x + w, y);
      const v2 = addVertex(net, x + w, y + h);
      const v3 = addVertex(net, x, y + h);
      addSegment(net, v0.id, v1.id);
      addSegment(net, v1.id, v2.id);
      addSegment(net, v2.id, v3.id);
      addSegment(net, v3.id, v0.id);
      return net;
    }
    // Equal circular corner radii: represent as 4 corner vertices with per-vertex radius (Figma-style!)
    if (Math.abs(rx - ry) < 0.05) {
      const v0 = addVertex(net, x, y, "none", rx);
      const v1 = addVertex(net, x + w, y, "none", rx);
      const v2 = addVertex(net, x + w, y + h, "none", rx);
      const v3 = addVertex(net, x, y + h, "none", rx);
      addSegment(net, v0.id, v1.id);
      addSegment(net, v1.id, v2.id);
      addSegment(net, v2.id, v3.id);
      addSegment(net, v3.id, v0.id);
      return net;
    }
    // Elliptical rounded rect -> 8 vertices with cubic arcs
    const kx = rx * KAPPA;
    const ky = ry * KAPPA;
    const pts = [
      [x + rx, y],
      [x + w - rx, y],
      [x + w, y + ry],
      [x + w, y + h - ry],
      [x + w - rx, y + h],
      [x + rx, y + h],
      [x, y + h - ry],
      [x, y + ry],
    ];
    const vs = pts.map(([px, py]) => addVertex(net, px, py));
    addSegment(net, vs[0].id, vs[1].id);
    addSegment(net, vs[1].id, vs[2].id, { x: kx, y: 0 }, { x: 0, y: -ky });
    addSegment(net, vs[2].id, vs[3].id);
    addSegment(net, vs[3].id, vs[4].id, { x: 0, y: ky }, { x: kx, y: 0 });
    addSegment(net, vs[4].id, vs[5].id);
    addSegment(net, vs[5].id, vs[6].id, { x: -kx, y: 0 }, { x: 0, y: ky });
    addSegment(net, vs[6].id, vs[7].id);
    addSegment(net, vs[7].id, vs[0].id, { x: 0, y: -ky }, { x: -kx, y: 0 });
    return net;
  }
  if (t === "circle" || t === "ellipse") {
    const cx = num("cx");
    const cy = num("cy");
    const rx = t === "circle" ? num("r") : num("rx");
    const ry = t === "circle" ? rx : num("ry");
    const kx = rx * KAPPA;
    const ky = ry * KAPPA;
    const net = createNetwork();
    const top = addVertex(net, cx, cy - ry, "angle-and-length");
    const right = addVertex(net, cx + rx, cy, "angle-and-length");
    const bottom = addVertex(net, cx, cy + ry, "angle-and-length");
    const left = addVertex(net, cx - rx, cy, "angle-and-length");
    addSegment(net, top.id, right.id, { x: kx, y: 0 }, { x: 0, y: -ky });
    addSegment(net, right.id, bottom.id, { x: 0, y: ky }, { x: kx, y: 0 });
    addSegment(net, bottom.id, left.id, { x: -kx, y: 0 }, { x: 0, y: ky });
    addSegment(net, left.id, top.id, { x: 0, y: -ky }, { x: -kx, y: 0 });
    return net;
  }
  if (t === "line") {
    const net = createNetwork();
    const a = addVertex(net, num("x1"), num("y1"));
    const b = addVertex(net, num("x2"), num("y2"));
    addSegment(net, a.id, b.id);
    return net;
  }
  if (t === "polyline" || t === "polygon") {
    const nums = String(attrs.points ?? "").match(/[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/gi)?.map(Number) ?? [];
    const net = createNetwork();
    const vs = [];
    for (let i = 0; i + 1 < nums.length; i += 2) vs.push(addVertex(net, nums[i], nums[i + 1]));
    for (let i = 0; i + 1 < vs.length; i++) addSegment(net, vs[i].id, vs[i + 1].id);
    if (t === "polygon" && vs.length >= 3) addSegment(net, vs[vs.length - 1].id, vs[0].id);
    return net;
  }
  return createNetwork();
}

// =============================================================================================
// Vector Network -> SVG `d` string (with per-vertex corner rounding!)

/** Expand per-vertex `radius > 0` corners on degree-2 straight-corner vertices into exact cubic arcs. */
function expandCornerRadii(net) {
  if (!net.vertices.some((v) => (v.radius ?? 0) > EPS)) return net;
  const out = cloneNetwork(net);
  // Precompute desired setback along each segment end so shared edges never overlap
  const cornerInfo = new Map(); // vid -> { segA, endA, otherA, segB, endB, otherB, dMax, theta, uA, uB }
  for (const v of out.vertices) {
    const r = v.radius ?? 0;
    if (r <= EPS) continue;
    const inc = incidentSegments(out, v.id);
    if (inc.length !== 2) continue;
    if (!isStraightSegment(inc[0].seg) || !isStraightSegment(inc[1].seg)) continue;
    const oA = getVertex(out, inc[0].other);
    const oB = getVertex(out, inc[1].other);
    if (!oA || !oB) continue;
    const lA = dist(v.x, v.y, oA.x, oA.y);
    const lB = dist(v.x, v.y, oB.x, oB.y);
    if (lA < EPS || lB < EPS) continue;
    const uA = { x: (oA.x - v.x) / lA, y: (oA.y - v.y) / lA };
    const uB = { x: (oB.x - v.x) / lB, y: (oB.y - v.y) / lB };
    const dot = Math.max(-1, Math.min(1, uA.x * uB.x + uA.y * uB.y));
    const theta = Math.acos(dot); // interior angle in (0, pi)
    if (theta < 0.02 || theta > Math.PI - 0.02) continue;
    const half = theta / 2;
    const wantedD = r / Math.tan(half);
    // Clamp by half-edge if neighbor also has a corner radius, else full edge
    const maxA = (oA.radius ?? 0) > EPS ? lA / 2 : lA;
    const maxB = (oB.radius ?? 0) > EPS ? lB / 2 : lB;
    const d = Math.min(wantedD, maxA, maxB);
    if (d < EPS) continue;
    const kappa = (4 / 3) * Math.tan((Math.PI - theta) / 4);
    const effR = d * Math.tan(half);
    const hLen = effR * kappa;
    cornerInfo.set(v.id, { inc, d, hLen, uA, uB });
  }
  if (!cornerInfo.size) return out;

  for (const [vid, info] of cornerInfo) {
    const v = getVertex(out, vid);
    if (!v) continue;
    const { inc, d, hLen, uA, uB } = info;
    const pA = addVertex(out, v.x + uA.x * d, v.y + uA.y * d);
    const pB = addVertex(out, v.x + uB.x * d, v.y + uB.y * d);
    // Rewire inc[0].seg endpoint vid -> pA, inc[1].seg endpoint vid -> pB
    if (inc[0].end === "a") inc[0].seg.a = pA.id;
    else inc[0].seg.b = pA.id;
    if (inc[1].end === "a") inc[1].seg.a = pB.id;
    else inc[1].seg.b = pB.id;
    // Add arc segment from pA -> pB curving toward v
    addSegment(
      out,
      pA.id,
      pB.id,
      { x: -uA.x * hLen, y: -uA.y * hLen },
      { x: -uB.x * hLen, y: -uB.y * hLen },
    );
    out.vertices = out.vertices.filter((x) => x.id !== vid);
  }
  // Prune zero-length segments produced when two rounded corners met right at midpoint
  const zeroSegs = out.segments.filter((s) => {
    if (!isStraightSegment(s)) return false;
    const va = getVertex(out, s.a);
    const vb = getVertex(out, s.b);
    return va && vb && dist(va.x, va.y, vb.x, vb.y) < 1e-3;
  });
  for (const zs of zeroSegs) {
    if (zs.a === zs.b) continue;
    const keep = zs.a;
    const drop = zs.b;
    for (const s of out.segments) {
      if (s === zs) continue;
      if (s.a === drop) s.a = keep;
      if (s.b === drop) s.b = keep;
    }
    out.segments = out.segments.filter((s) => s !== zs);
    out.vertices = out.vertices.filter((v) => v.id !== drop);
  }
  return out;
}

/** Serialize a Vector Network to a clean, minimal SVG `d` path string. */
export function networkToSvgPath(net) {
  const expanded = expandCornerRadii(net);
  if (!expanded.segments.length) return "";

  const vMap = new Map(expanded.vertices.map((v) => [v.id, v]));
  const adj = new Map();
  for (const v of expanded.vertices) adj.set(v.id, []);
  for (const seg of expanded.segments) {
    adj.get(seg.a)?.push(seg);
    if (seg.b !== seg.a) adj.get(seg.b)?.push(seg);
  }

  const used = new Set();
  const unusedAt = (vid) => (adj.get(vid) ?? []).filter((s) => !used.has(s.id));

  // Walk chains: open endpoints (degree 1) first, then odd-degree junctions, then closed loops
  const parts = [];
  const walkFrom = (startId) => {
    let cur = startId;
    const startV = vMap.get(cur);
    if (!startV) return;
    let first = true;
    const cmds = [];
    while (true) {
      const nextSegs = unusedAt(cur);
      if (!nextSegs.length) break;
      const seg = nextSegs[0];
      used.add(seg.id);
      const forward = seg.a === cur;
      const toId = forward ? seg.b : seg.a;
      const fromV = vMap.get(cur);
      const toV = vMap.get(toId);
      if (!fromV || !toV) break;
      if (first) {
        cmds.push(`M${r2(fromV.x)} ${r2(fromV.y)}`);
        first = false;
      }
      const ta = forward ? seg.ta : seg.tb;
      const tb = forward ? seg.tb : seg.ta;
      const straight = Math.abs(ta.x) < EPS && Math.abs(ta.y) < EPS && Math.abs(tb.x) < EPS && Math.abs(tb.y) < EPS;
      if (straight) {
        if (toId === startId && !unusedAt(toId).length) {
          cmds.push("Z");
          cur = toId;
          break;
        }
        cmds.push(`L${r2(toV.x)} ${r2(toV.y)}`);
      } else {
        cmds.push(
          `C${r2(fromV.x + ta.x)} ${r2(fromV.y + ta.y)} ${r2(toV.x + tb.x)} ${r2(toV.y + tb.y)} ${r2(toV.x)} ${r2(toV.y)}`,
        );
        if (toId === startId && !unusedAt(toId).length) {
          cmds.push("Z");
          cur = toId;
          break;
        }
      }
      cur = toId;
      if (cur === startId) {
        cmds.push("Z");
        break;
      }
    }
    if (cmds.length) parts.push(cmds.join(" "));
  };

  // Pass 1: degree-1 endpoints (open paths start at their natural ends)
  for (const v of expanded.vertices) {
    if (unusedAt(v.id).length === 1) walkFrom(v.id);
  }
  // Pass 2: odd-degree network junctions
  for (const v of expanded.vertices) {
    while (unusedAt(v.id).length % 2 === 1) walkFrom(v.id);
  }
  // Pass 3: closed loops and remaining edges
  for (const seg of expanded.segments) {
    if (!used.has(seg.id)) walkFrom(seg.a);
  }

  return parts.join(" ");
}

// =============================================================================================
// Interactive Vector Editing Operations

/** Split segment `segId` at parameter `t` with exact De Casteljau subdivision. Returns new vertex id. */
export function insertVertexOnSegment(net, segId, t) {
  const seg = getSegment(net, segId);
  if (!seg) return null;
  const pts = segmentPoints(net, seg);
  if (!pts) return null;
  const clampedT = Math.max(0.01, Math.min(0.99, t));
  const straight = isStraightSegment(seg);
  const { left, right, point } = splitCubic(pts[0], pts[1], pts[2], pts[3], clampedT);

  const vNew = addVertex(net, point.x, point.y, straight ? "none" : "angle");
  const ta1 = straight ? { x: 0, y: 0 } : { x: left[1].x - left[0].x, y: left[1].y - left[0].y };
  const tb1 = straight ? { x: 0, y: 0 } : { x: left[2].x - point.x, y: left[2].y - point.y };
  const ta2 = straight ? { x: 0, y: 0 } : { x: right[1].x - point.x, y: right[1].y - point.y };
  const tb2 = straight ? { x: 0, y: 0 } : { x: right[2].x - right[3].x, y: right[2].y - right[3].y };

  const idx = net.segments.findIndex((s) => s.id === segId);
  const s1 = { id: net.nextS++, a: seg.a, b: vNew.id, ta: ta1, tb: tb1 };
  const s2 = { id: net.nextS++, a: vNew.id, b: seg.b, ta: ta2, tb: tb2 };
  net.segments.splice(idx, 1, s1, s2);
  return vNew.id;
}

/**
 * Figma Bend tool: pull a segment at parameter `t` so that `evalCubic(t)` passes through `(targetX, targetY)`.
 * Pass `baseSeg` (the segment snapshot at drag start) so dragging stays smooth and reversible.
 */
export function bendSegment(net, segId, t, targetX, targetY, baseSeg = null) {
  const seg = getSegment(net, segId);
  if (!seg) return;
  const va = getVertex(net, seg.a);
  const vb = getVertex(net, seg.b);
  if (!va || !vb) return;

  const src = baseSeg ?? seg;
  const p0 = { x: va.x, y: va.y };
  const p1 = { x: va.x + src.ta.x, y: va.y + src.ta.y };
  const p2 = { x: vb.x + src.tb.x, y: vb.y + src.tb.y };
  const p3 = { x: vb.x, y: vb.y };

  const tc = Math.max(0.15, Math.min(0.85, t));
  const cur = evalCubic(p0, p1, p2, p3, tc);
  const dx = targetX - cur.x;
  const dy = targetY - cur.y;

  const u = 1 - tc;
  const b1 = 3 * u * u * tc;
  const b2 = 3 * u * tc * tc;
  const denom = b1 * b1 + b2 * b2;
  const w1 = b1 / denom;
  const w2 = b2 / denom;

  seg.ta = { x: src.ta.x + w1 * dx, y: src.ta.y + w1 * dy };
  seg.tb = { x: src.tb.x + w2 * dx, y: src.tb.y + w2 * dy };
  // Bending a segment detaches mirroring at its endpoints so neighboring edges stay fixed
  if (va.mirror !== "none") va.mirror = "none";
  if (vb.mirror !== "none") vb.mirror = "none";
}

/** Move a Bezier handle on `segId` (`end` is `"a"` or `"b"`), respecting vertex mirror mode. */
export function moveHandle(net, segId, end, tx, ty, { breakMirror = false } = {}) {
  const seg = getSegment(net, segId);
  if (!seg) return;
  const vid = end === "a" ? seg.a : seg.b;
  const v = getVertex(net, vid);
  if (!v) return;
  if (end === "a") seg.ta = { x: tx, y: ty };
  else seg.tb = { x: tx, y: ty };

  if (breakMirror) {
    v.mirror = "none";
    return;
  }
  if (v.mirror === "none") return;

  const inc = incidentSegments(net, vid);
  if (inc.length !== 2) return;
  const sib = inc.find((x) => !(x.seg.id === segId && x.end === end));
  if (!sib) return;

  const l = len(tx, ty);
  if (v.mirror === "angle-and-length") {
    const opp = { x: -tx, y: -ty };
    if (sib.end === "a") sib.seg.ta = opp;
    else sib.seg.tb = opp;
  } else if (v.mirror === "angle" && l > EPS) {
    const sibLen = len(sib.tangent.x, sib.tangent.y);
    const opp = { x: (-tx / l) * sibLen, y: (-ty / l) * sibLen };
    if (sib.end === "a") sib.seg.ta = opp;
    else sib.seg.tb = opp;
  }
}

/** Set a vertex's handle mirroring mode (`"none" | "angle" | "angle-and-length"`) and align its handles. */
export function setVertexMirror(net, vid, mode) {
  const v = getVertex(net, vid);
  if (!v) return;
  v.mirror = mode;
  if (mode === "none") return;
  const inc = incidentSegments(net, vid);
  if (inc.length !== 2) return;
  const t1 = inc[0].tangent;
  const t2 = inc[1].tangent;
  const l1 = len(t1.x, t1.y);
  const l2 = len(t2.x, t2.y);

  // If both handles are zero, create smooth Catmull-Rom handles first
  if (l1 < 0.25 && l2 < 0.25) {
    makeVertexSmooth(net, vid, mode);
    return;
  }
  // If one handle is non-zero and the other is zero, mirror the active one
  if (l1 >= 0.25 && l2 < 0.25) {
    const opp = { x: -t1.x, y: -t1.y };
    if (inc[1].end === "a") inc[1].seg.ta = opp;
    else inc[1].seg.tb = opp;
    return;
  }
  if (l2 >= 0.25 && l1 < 0.25) {
    const opp = { x: -t2.x, y: -t2.y };
    if (inc[0].end === "a") inc[0].seg.ta = opp;
    else inc[0].seg.tb = opp;
    return;
  }
  // Both handles non-zero: align along average tangent axis (t1 - t2)
  const ax = t1.x / l1 - t2.x / l2;
  const ay = t1.y / l1 - t2.y / l2;
  const al = len(ax, ay);
  const ux = al > EPS ? ax / al : t1.x / l1;
  const uy = al > EPS ? ay / al : t1.y / l1;
  const avg = (l1 + l2) / 2;
  const n1 = mode === "angle-and-length" ? avg : l1;
  const n2 = mode === "angle-and-length" ? avg : l2;
  const h1 = { x: ux * n1, y: uy * n1 };
  const h2 = { x: -ux * n2, y: -uy * n2 };
  if (inc[0].end === "a") inc[0].seg.ta = h1;
  else inc[0].seg.tb = h1;
  if (inc[1].end === "a") inc[1].seg.ta = h2;
  else inc[1].seg.tb = h2;
}

function makeVertexSmooth(net, vid, mode = "angle-and-length") {
  const v = getVertex(net, vid);
  if (!v) return;
  const inc = incidentSegments(net, vid);
  if (inc.length === 2) {
    const o0 = getVertex(net, inc[0].other);
    const o1 = getVertex(net, inc[1].other);
    if (!o0 || !o1) return;
    const dx = o1.x - o0.x;
    const dy = o1.y - o0.y;
    const dl = len(dx, dy);
    if (dl < EPS) return;
    const ux = dx / dl;
    const uy = dy / dl;
    const d0 = dist(v.x, v.y, o0.x, o0.y);
    const d1 = dist(v.x, v.y, o1.x, o1.y);
    const hl = mode === "angle-and-length" ? Math.min(d0, d1) * 0.33 : null;
    const l0 = hl ?? d0 * 0.33;
    const l1 = hl ?? d1 * 0.33;
    const h0 = { x: -ux * l0, y: -uy * l0 };
    const h1 = { x: ux * l1, y: uy * l1 };
    if (inc[0].end === "a") inc[0].seg.ta = h0;
    else inc[0].seg.tb = h0;
    if (inc[1].end === "a") inc[1].seg.ta = h1;
    else inc[1].seg.tb = h1;
    v.mirror = mode;
    v.radius = 0;
  } else if (inc.length === 1) {
    const o = getVertex(net, inc[0].other);
    if (!o) return;
    const h = { x: (o.x - v.x) * 0.33, y: (o.y - v.y) * 0.33 };
    if (inc[0].end === "a") inc[0].seg.ta = h;
    else inc[0].seg.tb = h;
  }
}

/** Figma ⌘-click on a vertex: toggle between sharp corner and smooth mirrored handles. */
export function toggleVertexSmooth(net, vid) {
  const v = getVertex(net, vid);
  if (!v) return false;
  const inc = incidentSegments(net, vid);
  const hasHandles = inc.some((x) => len(x.tangent.x, x.tangent.y) > 0.5);
  if (hasHandles) {
    for (const x of inc) {
      if (x.end === "a") x.seg.ta = { x: 0, y: 0 };
      else x.seg.tb = { x: 0, y: 0 };
    }
    v.mirror = "none";
    return false;
  }
  makeVertexSmooth(net, vid, "angle-and-length");
  return true;
}

/**
 * Delete vertices.
 * - `heal: false` (⌫): breaks the path by removing incident segments too.
 * - `heal: true` (⇧⌫, Figma Delete & Heal): bridges degree-2 neighbors with a smooth healed segment!
 */
export function deleteVertices(net, vertIds, { heal = false } = {}) {
  const ids = [...new Set(vertIds)];
  if (!ids.length) return;
  if (!heal) {
    const drop = new Set(ids);
    net.segments = net.segments.filter((s) => !drop.has(s.a) && !drop.has(s.b));
    net.vertices = net.vertices.filter((v) => !drop.has(v.id));
    return;
  }
  for (const vid of ids) {
    const v = getVertex(net, vid);
    if (!v) continue;
    const inc = incidentSegments(net, vid);
    if (inc.length === 2 && inc[0].other !== inc[1].other) {
      const i0 = inc[0];
      const i1 = inc[1];
      const uId = i0.other;
      const wId = i1.other;
      // Preserve outer handles at u and w (gently scaled if curve was smooth)
      const tu = i0.end === "a" ? i0.seg.tb : i0.seg.ta;
      const tw = i1.end === "a" ? i1.seg.tb : i1.seg.ta;
      const uV = getVertex(net, uId);
      const wV = getVertex(net, wId);
      let ta = { x: tu.x, y: tu.y };
      let tb = { x: tw.x, y: tw.y };
      // If original legs were curved, gently extend outer handles to preserve curvature
      const lPrev = uV && wV ? dist(uV.x, uV.y, v.x, v.y) + dist(v.x, v.y, wV.x, wV.y) : 0;
      const lNew = uV && wV ? dist(uV.x, uV.y, wV.x, wV.y) : 0;
      if (lPrev > EPS && lNew > EPS && (len(ta.x, ta.y) > EPS || len(tb.x, tb.y) > EPS)) {
        const sU = Math.min(2, lNew / Math.max(EPS, dist(uV.x, uV.y, v.x, v.y)));
        const sW = Math.min(2, lNew / Math.max(EPS, dist(wV.x, wV.y, v.x, v.y)));
        ta = { x: ta.x * (0.5 + 0.5 * sU), y: ta.y * (0.5 + 0.5 * sU) };
        tb = { x: tb.x * (0.5 + 0.5 * sW), y: tb.y * (0.5 + 0.5 * sW) };
      }
      net.segments = net.segments.filter((s) => s.id !== i0.seg.id && s.id !== i1.seg.id);
      const already = net.segments.some((s) => (s.a === uId && s.b === wId) || (s.a === wId && s.b === uId));
      if (!already) addSegment(net, uId, wId, ta, tb);
    } else {
      net.segments = net.segments.filter((s) => s.a !== vid && s.b !== vid);
    }
    net.vertices = net.vertices.filter((x) => x.id !== vid);
  }
}

export function deleteSegments(net, segIds, { pruneOrphans = true } = {}) {
  const drop = new Set(segIds);
  net.segments = net.segments.filter((s) => !drop.has(s.id));
  if (pruneOrphans) {
    const used = new Set();
    for (const s of net.segments) {
      used.add(s.a);
      used.add(s.b);
    }
    net.vertices = net.vertices.filter((v) => used.has(v.id));
  }
}

/** Figma Join Selection (⌘J): weld coincident vertices or connect selected vertices with segments. */
export function joinVertices(net, vertIds, { mergeDist = 2 } = {}) {
  const uniq = [...new Set(vertIds)].filter((id) => getVertex(net, id));
  if (uniq.length < 2) return false;
  if (uniq.length === 2) {
    const [aId, bId] = uniq;
    const va = getVertex(net, aId);
    const vb = getVertex(net, bId);
    const already = net.segments.some((s) => (s.a === aId && s.b === bId) || (s.a === bId && s.b === aId));
    if (already) return false;
    if (dist(va.x, va.y, vb.x, vb.y) <= mergeDist) {
      // Weld vb into va at midpoint
      va.x = (va.x + vb.x) / 2;
      va.y = (va.y + vb.y) / 2;
      for (const s of net.segments) {
        if (s.a === bId) s.a = aId;
        if (s.b === bId) s.b = aId;
      }
      net.segments = net.segments.filter((s) => s.a !== s.b);
      net.vertices = net.vertices.filter((v) => v.id !== bId);
      return true;
    }
    addSegment(net, aId, bId);
    return true;
  }
  // >2 selected: connect open endpoints (degree <= 1) in nearest-pair order
  const open = uniq.filter((id) => incidentSegments(net, id).length <= 1);
  const pool = open.length >= 2 ? open : uniq;
  let joined = false;
  const remaining = [...pool];
  while (remaining.length >= 2) {
    const aId = remaining.shift();
    const va = getVertex(net, aId);
    let bestIdx = 0;
    let bestD = Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const vb = getVertex(net, remaining[i]);
      const d = dist(va.x, va.y, vb.x, vb.y);
      if (d < bestD) {
        bestD = d;
        bestIdx = i;
      }
    }
    const [bId] = remaining.splice(bestIdx, 1);
    const already = net.segments.some((s) => (s.a === aId && s.b === bId) || (s.a === bId && s.b === aId));
    if (!already) {
      addSegment(net, aId, bId);
      joined = true;
    }
  }
  return joined;
}

export function reverseNetwork(net) {
  net.segments.reverse();
  for (const s of net.segments) {
    const tmp = s.a;
    s.a = s.b;
    s.b = tmp;
    const t = s.ta;
    s.ta = s.tb;
    s.tb = t;
  }
}

export function hasClosedLoop(net) {
  // Any connected component with >= 1 cycle (edges >= vertices in component)
  const visited = new Set();
  for (const v of net.vertices) {
    if (visited.has(v.id)) continue;
    const queue = [v.id];
    const compV = new Set([v.id]);
    visited.add(v.id);
    while (queue.length) {
      const cur = queue.shift();
      for (const inc of incidentSegments(net, cur)) {
        if (!compV.has(inc.other)) {
          compV.add(inc.other);
          visited.add(inc.other);
          queue.push(inc.other);
        }
      }
    }
    let edges = 0;
    for (const s of net.segments) if (compV.has(s.a) && compV.has(s.b)) edges++;
    if (edges >= compV.size && compV.size >= 2) return true;
  }
  return false;
}

/** Close an open chain by connecting its endpoints, or open a closed loop by removing its closing segment. */
export function toggleClosePath(net) {
  const openEnds = net.vertices.filter((v) => incidentSegments(net, v.id).length === 1);
  if (openEnds.length >= 2) {
    addSegment(net, openEnds[openEnds.length - 1].id, openEnds[0].id);
    return true;
  }
  if (net.segments.length >= 2 && hasClosedLoop(net)) {
    net.segments.pop();
    return false;
  }
  return hasClosedLoop(net);
}

/** Snap `(x, y)` from `(anchorX, anchorY)` to nearest 45-degree angle (Figma Shift constraint). */
export function snapAngle45(anchorX, anchorY, x, y) {
  const dx = x - anchorX;
  const dy = y - anchorY;
  const d = Math.hypot(dx, dy);
  if (d < EPS) return { x: anchorX, y: anchorY };
  const ang = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
  return { x: anchorX + Math.cos(ang) * d, y: anchorY + Math.sin(ang) * d };
}

// =============================================================================================
// Pencil tool: Freehand polyline -> Smooth Cubic Bezier Vector Network
// Ramer-Douglas-Peucker simplification + Philip Schneider cubic Bezier curve fitting

function rdpSimplify(pts, eps) {
  if (pts.length <= 2) return pts.slice();
  const a = pts[0];
  const b = pts[pts.length - 1];
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  let maxD = -1;
  let maxI = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    let d;
    if (l2 < 1e-9) {
      d = dist(pts[i].x, pts[i].y, a.x, a.y);
    } else {
      const t = Math.max(0, Math.min(1, ((pts[i].x - a.x) * dx + (pts[i].y - a.y) * dy) / l2));
      d = dist(pts[i].x, pts[i].y, a.x + t * dx, a.y + t * dy);
    }
    if (d > maxD) {
      maxD = d;
      maxI = i;
    }
  }
  if (maxD > eps) {
    const left = rdpSimplify(pts.slice(0, maxI + 1), eps);
    const right = rdpSimplify(pts.slice(maxI), eps);
    return [...left.slice(0, -1), ...right];
  }
  return [a, b];
}

function normVec(x, y) {
  const l = Math.hypot(x, y);
  return l < 1e-9 ? { x: 1, y: 0 } : { x: x / l, y: y / l };
}

function chordLengthParams(pts) {
  const u = [0];
  for (let i = 1; i < pts.length; i++) {
    u.push(u[i - 1] + dist(pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y));
  }
  const total = u[u.length - 1] || 1;
  return u.map((v) => v / total);
}

function generateBezier(pts, u, tHat1, tHat2) {
  const n = pts.length;
  const first = pts[0];
  const last = pts[n - 1];
  let c00 = 0;
  let c01 = 0;
  let c11 = 0;
  let x0 = 0;
  let x1 = 0;
  for (let i = 0; i < n; i++) {
    const t = u[i];
    const um = 1 - t;
    const b0 = um * um * um;
    const b1 = 3 * um * um * t;
    const b2 = 3 * um * t * t;
    const b3 = t * t * t;
    const a1x = tHat1.x * b1;
    const a1y = tHat1.y * b1;
    const a2x = tHat2.x * b2;
    const a2y = tHat2.y * b2;
    c00 += a1x * a1x + a1y * a1y;
    c01 += a1x * a2x + a1y * a2y;
    c11 += a2x * a2x + a2y * a2y;
    const tmpX = pts[i].x - ((b0 + b1) * first.x + (b2 + b3) * last.x);
    const tmpY = pts[i].y - ((b0 + b1) * first.y + (b2 + b3) * last.y);
    x0 += a1x * tmpX + a1y * tmpY;
    x1 += a2x * tmpX + a2y * tmpY;
  }
  const det = c00 * c11 - c01 * c01;
  const chord = dist(first.x, first.y, last.x, last.y);
  let alphaL = Math.abs(det) < 1e-9 ? chord / 3 : (c11 * x0 - c01 * x1) / det;
  let alphaR = Math.abs(det) < 1e-9 ? chord / 3 : (c00 * x1 - c01 * x0) / det;
  const segEps = 1e-6 * chord;
  if (alphaL < segEps || alphaR < segEps) {
    alphaL = alphaR = chord / 3;
  }
  return [
    first,
    { x: first.x + tHat1.x * alphaL, y: first.y + tHat1.y * alphaL },
    { x: last.x + tHat2.x * alphaR, y: last.y + tHat2.y * alphaR },
    last,
  ];
}

function reparameterize(pts, u, bez) {
  return u.map((t, i) => {
    const q = evalCubic(bez[0], bez[1], bez[2], bez[3], t);
    const d1 = cubicDeriv(bez[0], bez[1], bez[2], bez[3], t);
    const d2 = cubicSecondDeriv(bez[0], bez[1], bez[2], bez[3], t);
    const rx = q.x - pts[i].x;
    const ry = q.y - pts[i].y;
    const num = rx * d1.x + ry * d1.y;
    const den = d1.x * d1.x + d1.y * d1.y + rx * d2.x + ry * d2.y;
    if (Math.abs(den) < 1e-9) return t;
    return Math.max(0, Math.min(1, t - num / den));
  });
}

function maxError(pts, bez, u) {
  let maxDist = 0;
  let split = Math.floor(pts.length / 2);
  for (let i = 1; i < pts.length - 1; i++) {
    const p = evalCubic(bez[0], bez[1], bez[2], bez[3], u[i]);
    const d2 = (p.x - pts[i].x) ** 2 + (p.y - pts[i].y) ** 2;
    if (d2 >= maxDist) {
      maxDist = d2;
      split = i;
    }
  }
  return { err: maxDist, split };
}

function fitCubicRange(pts, tHat1, tHat2, err2, out) {
  if (pts.length === 2) {
    const d = dist(pts[0].x, pts[0].y, pts[1].x, pts[1].y) / 3;
    out.push([
      pts[0],
      { x: pts[0].x + tHat1.x * d, y: pts[0].y + tHat1.y * d },
      { x: pts[1].x + tHat2.x * d, y: pts[1].y + tHat2.y * d },
      pts[1],
    ]);
    return;
  }
  let u = chordLengthParams(pts);
  let bez = generateBezier(pts, u, tHat1, tHat2);
  let { err, split } = maxError(pts, bez, u);
  if (err < err2) {
    out.push(bez);
    return;
  }
  if (err < err2 * 4) {
    for (let i = 0; i < 4; i++) {
      u = reparameterize(pts, u, bez);
      bez = generateBezier(pts, u, tHat1, tHat2);
      ({ err, split } = maxError(pts, bez, u));
      if (err < err2) {
        out.push(bez);
        return;
      }
    }
  }
  const prev = pts[Math.max(0, split - 1)];
  const next = pts[Math.min(pts.length - 1, split + 1)];
  const tCenter = normVec(prev.x - next.x, prev.y - next.y);
  fitCubicRange(pts.slice(0, split + 1), tHat1, tCenter, err2, out);
  fitCubicRange(pts.slice(split), { x: -tCenter.x, y: -tCenter.y }, tHat2, err2, out);
}

/**
 * Fit raw freehand pointer points into a clean, smooth cubic Bezier Vector Network.
 * Detects sharp corners naturally so deliberate turns stay crisp while strokes stay silky smooth.
 */
export function simplifyAndFitFreehand(rawPoints, { tolerance = 2.5, closed = false } = {}) {
  const net = createNetwork();
  if (!rawPoints || rawPoints.length < 2) return net;

  // Deduplicate near-identical consecutive samples
  const clean = [rawPoints[0]];
  for (let i = 1; i < rawPoints.length; i++) {
    if (dist(clean[clean.length - 1].x, clean[clean.length - 1].y, rawPoints[i].x, rawPoints[i].y) >= 1.5) {
      clean.push(rawPoints[i]);
    }
  }
  if (clean.length < 2) return net;
  if (closed && dist(clean[0].x, clean[0].y, clean[clean.length - 1].x, clean[clean.length - 1].y) > 1.5) {
    clean.push({ x: clean[0].x, y: clean[0].y });
  }

  // Light pre-smoothing + RDP thinning so high-frequency jitter doesn't over-segment
  const thinned = rdpSimplify(clean, Math.max(0.6, tolerance * 0.45));
  if (thinned.length === 2) {
    const a = addVertex(net, thinned[0].x, thinned[0].y);
    const b = addVertex(net, thinned[1].x, thinned[1].y);
    addSegment(net, a.id, b.id);
    return net;
  }

  // Split at sharp corner vertices (turn angle > 65 deg) so corners stay sharp
  const chunks = [];
  let start = 0;
  for (let i = 1; i < thinned.length - 1; i++) {
    const v1 = normVec(thinned[i].x - thinned[i - 1].x, thinned[i].y - thinned[i - 1].y);
    const v2 = normVec(thinned[i + 1].x - thinned[i].x, thinned[i + 1].y - thinned[i].y);
    const dot = v1.x * v2.x + v1.y * v2.y;
    if (dot < 0.42) {
      chunks.push(thinned.slice(start, i + 1));
      start = i;
    }
  }
  chunks.push(thinned.slice(start));

  const cubics = [];
  const err2 = tolerance * tolerance;
  for (const ch of chunks) {
    if (ch.length < 2) continue;
    if (ch.length === 2) {
      cubics.push([ch[0], ch[0], ch[1], ch[1]]);
      continue;
    }
    const tHat1 = normVec(ch[1].x - ch[0].x, ch[1].y - ch[0].y);
    const tHat2 = normVec(ch[ch.length - 2].x - ch[ch.length - 1].x, ch[ch.length - 2].y - ch[ch.length - 1].y);
    fitCubicRange(ch, tHat1, tHat2, err2, cubics);
  }

  if (!cubics.length) return net;
  const firstV = addVertex(net, cubics[0][0].x, cubics[0][0].y);
  let curV = firstV;
  for (let i = 0; i < cubics.length; i++) {
    const [p0, p1, p2, p3] = cubics[i];
    const isLastClose = closed && i === cubics.length - 1 && dist(p3.x, p3.y, firstV.x, firstV.y) <= tolerance * 2 + 4;
    const nextV = isLastClose ? firstV : addVertex(net, p3.x, p3.y);
    const ta = { x: p1.x - p0.x, y: p1.y - p0.y };
    const tb = { x: p2.x - nextV.x, y: p2.y - nextV.y };
    addSegment(net, curV.id, nextV.id, ta, tb);
    curV = nextV;
  }
  return inferMirrorModes(net);
}
