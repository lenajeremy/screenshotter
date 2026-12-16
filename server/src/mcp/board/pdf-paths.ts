// Copied from src/board/pdf-paths.ts by server/scripts/shared.mjs: change it there.
/**
 * Reads what Chrome drew into a PDF back as paths: every glyph as the Bézier outline of its font,
 * where it was placed, with the colour it was painted in, and every filled shape (an underline).
 *
 * Skia, which writes Chrome's PDFs, puts glyphs in them in one of two ways: as drawing commands (a
 * Type 3 font: variable fonts, web fonts, OpenType ones with PostScript outlines), or as a part of
 * the TrueType font itself (most of a computer's own fonts). Both are outlines, exact ones; a colour
 * glyph (an emoji) is a picture, and has none.
 */
import { inflateSync } from "node:zlib";

export type Matrix = [number, number, number, number, number, number];

/** `a`, then `b`. */
const mul = (a: Matrix, b: Matrix): Matrix => [
  a[0] * b[0] + a[1] * b[2],
  a[0] * b[1] + a[1] * b[3],
  a[2] * b[0] + a[3] * b[2],
  a[2] * b[1] + a[3] * b[3],
  a[4] * b[0] + a[5] * b[2] + b[4],
  a[4] * b[1] + a[5] * b[3] + b[5],
];

/** Path data as numbers: M x y, L x y, C x1 y1 x2 y2 x y, Z. */
export type Seg = ["M" | "L", number, number] | ["C", number, number, number, number, number, number] | ["Z"];

const move = (segs: Seg[], m: Matrix): Seg[] =>
  segs.map((s) => {
    if (s[0] === "Z") return s;
    const out: Array<string | number> = [s[0]];
    for (let i = 1; i < s.length; i += 2) {
      const x = s[i] as number;
      const y = s[i + 1] as number;
      out.push(m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]);
    }
    return out as unknown as Seg;
  });

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The box around a path's points (its curves' handles included). */
export function boundsOf(segs: Seg[]): Rect {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const s of segs)
    for (let i = 1; i < s.length; i += 2) {
      const x = s[i] as number;
      const y = s[i + 1] as number;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  return x0 === Infinity ? { x: 0, y: 0, width: 0, height: 0 } : { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}

/** Something drawn, in CSS px from the page's top left. */
export interface Drawn {
  kind: "glyph" | "shape";
  /** The colour it was painted in, as 0xrrggbb. */
  color: number;
  segs: Seg[];
  evenodd?: boolean;
  /** A glyph's origin: where it sits on the baseline. */
  x: number;
  y: number;
  /** A glyph with no outline to read: a colour one, or in a font of a kind that isn't read. */
  picture?: boolean;
  /** Boxes cut out of a shape (where an underline steps aside for a letter's tail). */
  holes?: Rect[];
}

// ---------------------------------------------------------------------------------------------
// PDF objects

class Name {
  constructor(readonly v: string) {}
}
class Ref {
  constructor(readonly n: number) {}
}
/** A word that isn't a value: an operator in a drawing, `obj` or `stream` in the file. */
class Word {
  constructor(readonly v: string) {}
}
type Dict = Map<string, Value>;
type Value = number | string | boolean | null | Name | Ref | Word | Dict | Value[] | Buffer;
interface Stream {
  dict: Dict;
  data: Buffer;
}

const SPACE = new Set([0, 9, 10, 12, 13, 32]);
const DELIM = new Set([...SPACE, ...Array.from("()<>[]{}/%", (c) => c.charCodeAt(0))]);

/** Reads values one after another: in the file, and in a drawing's commands. */
class Reader {
  constructor(readonly b: Buffer, public i = 0) {}
  skip() {
    for (;;) {
      while (this.i < this.b.length && SPACE.has(this.b[this.i])) this.i++;
      if (this.b[this.i] !== 37) return;
      while (this.i < this.b.length && this.b[this.i] !== 10 && this.b[this.i] !== 13) this.i++;
    }
  }
  /** The next value, or undefined at the end (and at a closing bracket, which it steps over). */
  next(refs = true): Value | undefined {
    this.skip();
    const { b } = this;
    if (this.i >= b.length) return undefined;
    const c = b[this.i];
    if (c === 47) {
      const from = ++this.i;
      while (this.i < b.length && !DELIM.has(b[this.i])) this.i++;
      return new Name(b.toString("latin1", from, this.i));
    }
    if (c === 60 && b[this.i + 1] === 60) {
      this.i += 2;
      const d: Dict = new Map();
      for (;;) {
        this.skip();
        if (this.i >= b.length) return d;
        if (b[this.i] === 62) {
          this.i += 2;
          return d;
        }
        const k = this.next(refs);
        const v = this.next(refs);
        if (k instanceof Name && v !== undefined) d.set(k.v, v);
      }
    }
    if (c === 60) {
      const to = b.indexOf(62, this.i);
      const hex = b.toString("latin1", this.i + 1, to < 0 ? b.length : to).replace(/\s+/g, "");
      this.i = to < 0 ? b.length : to + 1;
      return Buffer.from(hex.length % 2 ? `${hex}0` : hex, "hex");
    }
    if (c === 40) return this.literal();
    if (c === 91) {
      this.i++;
      const list: Value[] = [];
      for (;;) {
        this.skip();
        if (this.i >= b.length) return list;
        if (b[this.i] === 93) {
          this.i++;
          return list;
        }
        const v = this.next(refs);
        if (v !== undefined) list.push(v);
      }
    }
    if (DELIM.has(c)) {
      this.i++;
      return this.next(refs);
    }
    const from = this.i;
    while (this.i < b.length && !DELIM.has(b[this.i])) this.i++;
    const t = b.toString("latin1", from, this.i);
    if (/^[-+]?(\d+\.?\d*|\.\d+)$/.test(t)) {
      // "12 0 R" is another object.
      if (refs && /^\d+$/.test(t)) {
        const m = /^\s+\d+\s+R(?![A-Za-z0-9])/.exec(b.toString("latin1", this.i, this.i + 16));
        if (m) {
          this.i += m[0].length;
          return new Ref(Number(t));
        }
      }
      return Number(t);
    }
    if (t === "true" || t === "false") return t === "true";
    if (t === "null") return null;
    return new Word(t);
  }
  private literal(): Buffer {
    const out: number[] = [];
    let depth = 1;
    this.i++;
    while (this.i < this.b.length) {
      let c = this.b[this.i++];
      if (c === 92) {
        c = this.b[this.i++];
        const plain: Record<number, number> = { 110: 10, 114: 13, 116: 9, 98: 8, 102: 12 };
        if (c >= 48 && c <= 55) {
          let v = c - 48;
          for (let k = 0; k < 2 && this.b[this.i] >= 48 && this.b[this.i] <= 55; k++) v = v * 8 + this.b[this.i++] - 48;
          out.push(v & 255);
        } else if (c !== 10 && c !== 13) out.push(plain[c] ?? c);
        continue;
      }
      if (c === 40) depth++;
      if (c === 41 && --depth === 0) break;
      out.push(c);
    }
    return Buffer.from(out);
  }
}

class Pdf {
  private at = new Map<number, number>();
  private got = new Map<number, Value | Stream>();
  trailer: Dict = new Map();
  constructor(readonly b: Buffer) {
    const tail = b.lastIndexOf("startxref");
    const from = tail < 0 ? -1 : Number(/startxref\s+(\d+)/.exec(b.toString("latin1", tail, tail + 40))?.[1] ?? -1);
    const r = new Reader(b, from);
    const first = from < 0 ? undefined : r.next();
    if (!(first instanceof Word) || first.v !== "xref") throw new Error("Chrome's PDF isn't laid out as expected.");
    for (;;) {
      const start = r.next(false);
      if (typeof start !== "number") break; // "trailer"
      const count = r.next(false) as number;
      for (let k = 0; k < count; k++) {
        const pos = r.next(false) as number;
        r.next(false);
        const use = r.next(false);
        if (use instanceof Word && use.v === "n") this.at.set(start + k, pos);
      }
    }
    this.trailer = r.next() as Dict;
  }
  /** What a reference points at (a value that isn't one is itself). */
  get(v: Value | undefined): Value | Stream | undefined {
    if (!(v instanceof Ref)) return v;
    if (this.got.has(v.n)) return this.got.get(v.n);
    const pos = this.at.get(v.n);
    if (pos === undefined) return undefined;
    const r = new Reader(this.b, pos);
    r.next(false);
    r.next(false);
    r.next(false); // "12 0 obj"
    let out: Value | Stream | undefined = r.next();
    if (out instanceof Map) {
      r.skip();
      if (this.b.toString("latin1", r.i, r.i + 6) === "stream") {
        let i = r.i + 6;
        if (this.b[i] === 13) i++;
        if (this.b[i] === 10) i++;
        const len = this.get(out.get("Length"));
        const raw = this.b.subarray(i, i + (typeof len === "number" ? len : 0));
        const f = this.get(out.get("Filter"));
        const flate = [f].flat().some((x) => x instanceof Name && x.v === "FlateDecode");
        out = { dict: out, data: flate ? inflateSync(raw) : raw };
      }
    }
    this.got.set(v.n, out as Value);
    return out;
  }
  dict(v: Value | undefined): Dict | undefined {
    const x = this.get(v);
    return x instanceof Map ? x : x && typeof x === "object" && "dict" in x ? x.dict : undefined;
  }
  stream(v: Value | undefined): Stream | undefined {
    const x = this.get(v);
    return x && typeof x === "object" && "data" in x && "dict" in x ? (x as Stream) : undefined;
  }
  list(v: Value | undefined): Value[] {
    const x = this.get(v);
    return Array.isArray(x) ? x : [];
  }
  num(v: Value | undefined, or = 0): number {
    const x = this.get(v);
    return typeof x === "number" ? x : or;
  }
}

// ---------------------------------------------------------------------------------------------
// TrueType outlines

/** The glyphs of a TrueType font, as outlines in the font's units. */
class TrueType {
  readonly unitsPerEm: number;
  private t: Record<string, { at: number; length: number }> = {};
  private long: boolean;
  private hMetrics: number;
  constructor(readonly b: Buffer) {
    const n = b.readUInt16BE(4);
    for (let i = 0; i < n; i++) this.t[b.toString("latin1", 12 + i * 16, 16 + i * 16)] = { at: b.readUInt32BE(20 + i * 16), length: b.readUInt32BE(24 + i * 16) };
    if (!this.t.head || !this.t.glyf || !this.t.loca) throw new Error("no TrueType outlines");
    this.unitsPerEm = b.readUInt16BE(this.t.head.at + 18);
    this.long = b.readInt16BE(this.t.head.at + 50) === 1;
    this.hMetrics = this.t.hhea && this.t.hmtx ? b.readUInt16BE(this.t.hhea.at + 34) : 0;
  }
  private range(g: number): [number, number] | null {
    const { at, length } = this.t.loca;
    const size = this.long ? 4 : 2;
    if ((g + 2) * size > length) return null;
    const read = (i: number) => (this.long ? this.b.readUInt32BE(at + i * 4) : this.b.readUInt16BE(at + i * 2) * 2);
    return [this.t.glyf.at + read(g), this.t.glyf.at + read(g + 1)];
  }
  /** How far the font says a glyph's left edge sits from its origin. */
  private bearing(g: number): number | null {
    if (!this.hMetrics) return null;
    const at = this.t.hmtx.at + (g < this.hMetrics ? g * 4 + 2 : this.hMetrics * 4 + (g - this.hMetrics) * 2);
    return at + 2 <= this.t.hmtx.at + this.t.hmtx.length ? this.b.readInt16BE(at) : null;
  }
  glyph(g: number): Seg[] {
    const range = this.range(g);
    if (!range || range[1] - range[0] < 10) return [];
    const segs = this.outline(g, 0);
    const bearing = this.bearing(g);
    const shift = bearing === null ? 0 : bearing - this.b.readInt16BE(range[0] + 2);
    return shift ? move(segs, [1, 0, 0, 1, shift, 0]) : segs;
  }
  private outline(g: number, depth: number): Seg[] {
    const range = this.range(g);
    if (!range || range[1] - range[0] < 10 || depth > 6) return [];
    const { b } = this;
    let i = range[0];
    const contours = b.readInt16BE(i);
    i += 10;
    if (contours < 0) {
      // Made of other glyphs (é is e and ´).
      const out: Seg[] = [];
      for (;;) {
        const flags = b.readUInt16BE(i);
        const child = b.readUInt16BE(i + 2);
        i += 4;
        let dx = 0;
        let dy = 0;
        if (flags & 1) {
          if (flags & 2) (dx = b.readInt16BE(i)), (dy = b.readInt16BE(i + 2));
          i += 4;
        } else {
          if (flags & 2) (dx = b.readInt8(i)), (dy = b.readInt8(i + 1));
          i += 2;
        }
        const m: Matrix = [1, 0, 0, 1, dx, dy];
        const f2 = () => ((i += 2), b.readInt16BE(i - 2) / 16384);
        if (flags & 8) m[0] = m[3] = f2();
        else if (flags & 0x40) (m[0] = f2()), (m[3] = f2());
        else if (flags & 0x80) (m[0] = f2()), (m[1] = f2()), (m[2] = f2()), (m[3] = f2());
        for (const s of move(this.outline(child, depth + 1), m)) out.push(s);
        if (!(flags & 0x20)) return out;
      }
    }
    const ends: number[] = [];
    for (let k = 0; k < contours; k++, i += 2) ends.push(b.readUInt16BE(i));
    i += 2 + b.readUInt16BE(i);
    const count = (ends[ends.length - 1] ?? -1) + 1;
    const flags: number[] = [];
    while (flags.length < count) {
      const f = b[i++];
      flags.push(f);
      if (f & 8) for (let r = b[i++]; r > 0; r--) flags.push(f);
    }
    const axis = (short: number, same: number) => {
      const out: number[] = [];
      let v = 0;
      for (let k = 0; k < count; k++) {
        if (flags[k] & short) v += flags[k] & same ? b[i++] : -b[i++];
        else if (!(flags[k] & same)) (v += b.readInt16BE(i)), (i += 2);
        out.push(v);
      }
      return out;
    };
    const xs = axis(2, 16);
    const ys = axis(4, 32);
    const out: Seg[] = [];
    let from = 0;
    for (const end of ends) {
      const pts = [];
      for (let k = from; k <= end; k++) pts.push({ x: xs[k], y: ys[k], on: Boolean(flags[k] & 1) });
      from = end + 1;
      if (pts.length < 2) continue;
      const mid = (p: { x: number; y: number }, q: { x: number; y: number }) => ({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, on: true });
      // Start on the outline: between two handles, halfway is on it.
      const first = pts.findIndex((p) => p.on);
      const ring = first < 0 ? [mid(pts[0], pts[pts.length - 1]), ...pts] : [...pts.slice(first), ...pts.slice(0, first)];
      let cur = ring[0];
      out.push(["M", cur.x, cur.y]);
      const curve = (q: { x: number; y: number }, to: { x: number; y: number; on: boolean }) => {
        out.push(["C", cur.x + (2 / 3) * (q.x - cur.x), cur.y + (2 / 3) * (q.y - cur.y), to.x + (2 / 3) * (q.x - to.x), to.y + (2 / 3) * (q.y - to.y), to.x, to.y]);
        cur = to;
      };
      for (let k = 1; k <= ring.length; k++) {
        const p = ring[k % ring.length];
        if (p.on) {
          if (k < ring.length) out.push(["L", p.x, p.y]);
          cur = p;
          continue;
        }
        const next = ring[(k + 1) % ring.length];
        if (next.on) {
          curve(p, next);
          k++;
        } else curve(p, mid(p, next));
      }
      out.push(["Z"]);
    }
    return out;
  }
}

// ---------------------------------------------------------------------------------------------
// Drawings

interface Glyph {
  segs: Seg[];
  evenodd?: boolean;
  picture?: boolean;
}
interface Font {
  /** Bytes in a glyph's number. */
  bytes: 1 | 2;
  /** From the glyph's units to the size's. */
  matrix: Matrix;
  width: (code: number) => number;
  glyph: (code: number) => Glyph;
}

function readFont(pdf: Pdf, d: Dict): Font {
  const none: Font = { bytes: 1, matrix: [0.001, 0, 0, 0.001, 0, 0], width: () => 0, glyph: () => ({ segs: [], picture: true }) };
  const kind = (pdf.get(d.get("Subtype")) as Name | undefined)?.v;
  const kept = new Map<number, Glyph>();
  const keep = (read: (code: number) => Glyph) => (code: number) => {
    if (!kept.has(code)) kept.set(code, read(code));
    return kept.get(code)!;
  };
  if (kind === "Type3") {
    const matrix = pdf.list(d.get("FontMatrix")).map((v) => pdf.num(v)) as Matrix;
    const procs = pdf.dict(d.get("CharProcs")) ?? new Map();
    const names = new Map<number, string>();
    let at = 0;
    for (const v of pdf.list(pdf.dict(d.get("Encoding"))?.get("Differences"))) {
      if (typeof v === "number") at = v;
      else if (v instanceof Name) names.set(at++, v.v);
    }
    const first = pdf.num(d.get("FirstChar"));
    const widths = pdf.list(d.get("Widths")).map((v) => pdf.num(v));
    return {
      bytes: 1,
      matrix,
      width: (c) => (widths[c - first] ?? 0) * matrix[0],
      glyph: keep((c) => {
        const s = pdf.stream(procs.get(names.get(c) ?? ""));
        if (!s) return { segs: [], picture: true };
        const out: Drawn[] = [];
        // A glyph in colours of its own (d0), or with a picture in it, has no one outline.
        const picture = draw(pdf, s, d, [1, 0, 0, 1, 0, 0], out);
        return { segs: out.flatMap((o) => o.segs), evenodd: out.some((o) => o.evenodd), picture };
      }),
    };
  }
  if (kind !== "Type0") return none;
  const inner = pdf.dict(pdf.list(d.get("DescendantFonts"))[0]);
  const wide = pdf.num(inner?.get("DW"), 1000);
  const widths = new Map<number, number>();
  const w = pdf.list(inner?.get("W")).map((v) => pdf.get(v));
  for (let i = 0; i < w.length; ) {
    const from = w[i] as number;
    if (Array.isArray(w[i + 1])) {
      (w[i + 1] as Value[]).forEach((v, k) => widths.set(from + k, pdf.num(v)));
      i += 2;
    } else {
      for (let c = from; c <= (w[i + 1] as number); c++) widths.set(c, w[i + 2] as number);
      i += 3;
    }
  }
  const width = (c: number) => (widths.get(c) ?? wide) / 1000;
  const file = pdf.stream(pdf.dict(inner?.get("FontDescriptor"))?.get("FontFile2"));
  let font: TrueType | null = null;
  try {
    font = file ? new TrueType(file.data) : null;
  } catch {
    font = null;
  }
  if (!font) return { ...none, bytes: 2, width };
  const tt = font;
  return { bytes: 2, matrix: [1 / tt.unitsPerEm, 0, 0, 1 / tt.unitsPerEm, 0, 0], width, glyph: keep((c) => ({ segs: tt.glyph(c) })) };
}

interface State {
  m: Matrix;
  color: number;
  font: Font | null;
  size: number;
  holes: Rect[];
}

const fonts = new WeakMap<Dict, Font>();

/** Runs a drawing's commands, adding what they draw to `out`. True when there was a picture in it, or colours of its own. */
function draw(pdf: Pdf, s: Stream, resources: Dict | undefined, base: Matrix, out: Drawn[], depth = 0): boolean {
  const res = pdf.dict(s.dict.get("Resources")) ?? pdf.dict(resources?.get("Resources")) ?? resources;
  const r = new Reader(s.data);
  let st: State = { m: base, color: 0, font: null, size: 0, holes: [] };
  const stack: State[] = [];
  let args: Value[] = [];
  let path: Seg[] = [];
  let x = 0, y = 0;
  let clip = false;
  let picture = false;
  let tm: Matrix = [1, 0, 0, 1, 0, 0];
  let line: Matrix = tm;
  const n = (i: number) => (typeof args[i] === "number" ? (args[i] as number) : 0);
  const paint = (evenodd: boolean) => {
    if (path.length) out.push({ kind: "shape", color: st.color, segs: move(path, st.m), evenodd, x: 0, y: 0, ...(st.holes.length ? { holes: st.holes } : {}) });
  };
  const done = () => {
    if (clip) {
      // An underline steps aside for a letter's tail: everything, less a box.
      const start = path.findIndex((p, i) => i > 0 && p[0] === "M");
      if (start > 0) {
        const all = boundsOf(move(path.slice(0, start), st.m));
        const hole = boundsOf(move(path.slice(start), st.m));
        if (all.width > hole.width && all.height > hole.height) st.holes = [...st.holes, hole];
      }
    }
    clip = false;
    path = [];
  };
  const show = (v: Value | undefined) => {
    if (!(v instanceof Buffer) || !st.font) return;
    const f = st.font;
    for (let i = 0; i + f.bytes <= v.length; i += f.bytes) {
      const code = f.bytes === 2 ? v.readUInt16BE(i) : v[i];
      const g = f.glyph(code);
      const at = mul([st.size, 0, 0, st.size, 0, 0], mul(tm, st.m));
      out.push({ kind: "glyph", color: st.color, segs: move(g.segs, mul(f.matrix, at)), x: at[4], y: at[5], ...(g.evenodd ? { evenodd: true } : {}), ...(g.picture ? { picture: true } : {}) });
      tm = mul([1, 0, 0, 1, f.width(code) * st.size, 0], tm);
    }
  };
  for (;;) {
    const v = r.next(false);
    if (v === undefined) break;
    if (!(v instanceof Word)) {
      args.push(v);
      continue;
    }
    switch (v.v) {
      case "q":
        stack.push({ ...st });
        break;
      case "Q":
        st = stack.pop() ?? st;
        break;
      case "cm":
        st.m = mul([n(0), n(1), n(2), n(3), n(4), n(5)], st.m);
        break;
      case "m":
        path.push(["M", (x = n(0)), (y = n(1))]);
        break;
      case "l":
        path.push(["L", (x = n(0)), (y = n(1))]);
        break;
      case "c":
        path.push(["C", n(0), n(1), n(2), n(3), n(4), n(5)]);
        (x = n(4)), (y = n(5));
        break;
      case "v":
        path.push(["C", x, y, n(0), n(1), n(2), n(3)]);
        (x = n(2)), (y = n(3));
        break;
      case "y":
        path.push(["C", n(0), n(1), n(2), n(3), n(2), n(3)]);
        (x = n(2)), (y = n(3));
        break;
      case "h":
        path.push(["Z"]);
        break;
      case "re":
        path.push(["M", n(0), n(1)], ["L", n(0) + n(2), n(1)], ["L", n(0) + n(2), n(1) + n(3)], ["L", n(0), n(1) + n(3)], ["Z"]);
        break;
      case "f":
      case "F":
      case "B":
      case "b":
        paint(false);
        done();
        break;
      case "f*":
      case "B*":
      case "b*":
        paint(true);
        done();
        break;
      case "S":
      case "s":
      case "n":
        done();
        break;
      case "W":
      case "W*":
        clip = true;
        break;
      case "rg":
        st.color = (Math.round(n(0) * 255) << 16) | (Math.round(n(1) * 255) << 8) | Math.round(n(2) * 255);
        break;
      case "g":
        st.color = Math.round(n(0) * 255) * 0x010101;
        break;
      case "d0":
        picture = true;
        break;
      case "BT":
        tm = line = [1, 0, 0, 1, 0, 0];
        break;
      case "Tf": {
        const d = args[0] instanceof Name ? pdf.dict(pdf.dict(res?.get("Font"))?.get(args[0].v)) : undefined;
        if (d && !fonts.has(d)) fonts.set(d, readFont(pdf, d));
        st.font = d ? fonts.get(d)! : null;
        st.size = n(1);
        break;
      }
      case "Tm":
        tm = line = [n(0), n(1), n(2), n(3), n(4), n(5)];
        break;
      case "Td":
      case "TD":
        tm = line = mul([1, 0, 0, 1, n(0), n(1)], line);
        break;
      case "Tj":
        show(args[0]);
        break;
      case "TJ":
        for (const item of Array.isArray(args[0]) ? args[0] : [])
          if (typeof item === "number") tm = mul([1, 0, 0, 1, (-item / 1000) * st.size, 0], tm);
          else show(item);
        break;
      case "Do": {
        const form = args[0] instanceof Name ? pdf.stream(pdf.dict(res?.get("XObject"))?.get(args[0].v)) : undefined;
        if ((form?.dict.get("Subtype") as Name | undefined)?.v !== "Form") picture = true;
        else if (form && depth < 8) {
          const m = pdf.list(form.dict.get("Matrix")).map((q) => pdf.num(q));
          if (draw(pdf, form, res, m.length === 6 ? mul(m as Matrix, st.m) : st.m, out, depth + 1)) picture = true;
        }
        break;
      }
      case "BI":
        // A picture written in place: its bytes aren't commands.
        picture = true;
        r.i = Math.max(r.i, s.data.indexOf("EI", r.i) + 2);
        break;
    }
    args = [];
  }
  return picture;
}

/** Everything drawn on the first page of a PDF Chrome printed, back to front. */
export function readPdf(file: Buffer): Drawn[] {
  const pdf = new Pdf(file);
  let page = pdf.dict(pdf.dict(pdf.trailer.get("Root"))?.get("Pages"));
  for (let i = 0; i < 20 && page?.has("Kids"); i++) page = pdf.dict(pdf.list(page.get("Kids"))[0]);
  const content = page && pdf.stream(page.get("Contents"));
  if (!page || !content) throw new Error("Chrome's PDF has no page to read.");
  const box = pdf.list(page.get("MediaBox")).map((v) => pdf.num(v));
  const out: Drawn[] = [];
  // PDF pages count up from the bottom, in points: 96 px to 72 of them.
  draw(pdf, content, page, [4 / 3, 0, 0, -4 / 3, (-box[0] * 4) / 3, (box[3] * 4) / 3], out);
  return out;
}
