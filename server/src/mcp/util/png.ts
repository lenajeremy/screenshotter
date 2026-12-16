// Copied from src/util/png.ts by server/scripts/shared.mjs: change it there.
import { once } from "node:events";
import { promisify } from "node:util";
import { crc32, createDeflate, deflateSync, inflate, inflateSync } from "node:zlib";

/** A decoded image: width × height RGBA pixels, rows top to bottom. */
export interface Frame {
  width: number;
  height: number;
  rgba: Buffer;
}

const byteIndex = (mask: number) => (mask ? Math.log2(mask & -mask) / 8 : -1);

/**
 * Decode an uncompressed 24/32-bit BMP (what `simctl io screenshot --type=bmp` writes). Raw
 * pixels make it much cheaper to capture than PNG and trivial to compare.
 */
export function readBmp(buf: Buffer): Frame {
  if (buf.toString("ascii", 0, 2) !== "BM") throw new Error("Not a BMP file");
  const offset = buf.readUInt32LE(10);
  const headerSize = buf.readUInt32LE(14);
  const width = buf.readInt32LE(18);
  const rawHeight = buf.readInt32LE(22);
  const bpp = buf.readUInt16LE(28);
  const compression = buf.readUInt32LE(30);
  if (bpp !== 32 && bpp !== 24) throw new Error(`Unsupported BMP depth ${bpp}`);
  const height = Math.abs(rawHeight);
  const topDown = rawHeight < 0;
  // Channel byte positions: from bit masks when present, else the standard BGR(A) order.
  let [ri, gi, bi, ai] = [2, 1, 0, bpp === 32 ? 3 : -1];
  if ((compression === 3 || compression === 6) && headerSize >= 52) {
    ri = byteIndex(buf.readUInt32LE(54));
    gi = byteIndex(buf.readUInt32LE(58));
    bi = byteIndex(buf.readUInt32LE(62));
    ai = headerSize >= 56 ? byteIndex(buf.readUInt32LE(66)) : -1;
  }
  const bytes = bpp / 8;
  const rowSize = Math.ceil((bpp * width) / 32) * 4;
  const rgba = Buffer.allocUnsafe(width * height * 4);
  for (let y = 0; y < height; y++) {
    let src = offset + (topDown ? y : height - 1 - y) * rowSize;
    let dst = y * width * 4;
    for (let x = 0; x < width; x++, src += bytes, dst += 4) {
      rgba[dst] = buf[src + ri];
      rgba[dst + 1] = buf[src + gi];
      rgba[dst + 2] = buf[src + bi];
      rgba[dst + 3] = ai >= 0 ? buf[src + ai] : 255;
    }
  }
  return { width, height, rgba };
}

function chunk(type: string, data: Buffer): Buffer {
  const out = Buffer.allocUnsafe(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}

/** Encode RGBA pixels as an sRGB PNG, the same flavour simctl writes. */
export function encodePng(frame: Frame): Buffer {
  const { width, height, rgba } = frame;
  const stride = width * 4;
  // "Up" filter on every row: screenshots are full of flat areas, so it compresses well and fast.
  const raw = Buffer.allocUnsafe((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const dst = y * (stride + 1);
    const row = y * stride;
    if (y === 0) {
      raw[dst] = 0;
      rgba.copy(raw, dst + 1, row, row + stride);
      continue;
    }
    raw[dst] = 2;
    for (let i = 0; i < stride; i++) raw[dst + 1 + i] = (rgba[row + i] - rgba[row - stride + i]) & 0xff;
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("sRGB", Buffer.from([0])),
    chunk("IDAT", deflateSync(raw, { level: 5 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/** A PNG's size, its channels and its pixels, still compressed. 8-bit, non-interlaced ones: what browsers' screenshots and encodePng write. */
function readPng(buf: Buffer): { width: number; height: number; channels: number; idat: Buffer } {
  let p = 8;
  let width = 0;
  let height = 0;
  let type = 6;
  const idat: Buffer[] = [];
  while (p + 8 <= buf.length) {
    const len = buf.readUInt32BE(p);
    const kind = buf.toString("ascii", p + 4, p + 8);
    const data = buf.subarray(p + 8, p + 8 + len);
    if (kind === "IHDR") {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      if (data[8] !== 8 || data[12] !== 0) throw new Error("Only 8-bit, non-interlaced PNGs are read here.");
      type = data[9];
    } else if (kind === "IDAT") idat.push(data);
    else if (kind === "IEND") break;
    p += 12 + len;
  }
  const channels = ({ 0: 1, 2: 3, 4: 2, 6: 4 } as Record<number, number>)[type];
  if (!channels) throw new Error(`PNG colour type ${type} isn't read here.`);
  return { width, height, channels, idat: Buffer.concat(idat) };
}

const paeth = (a: number, b: number, c: number) => {
  const pa = Math.abs(b - c);
  const pb = Math.abs(a - c);
  const pc = Math.abs(a + b - c - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
};

/** Turn row `y` of a PNG's rows (each a filter byte, then `stride` bytes) into plain pixels, in place. The row above must be plain already. */
function plainRow(raw: Buffer, y: number, stride: number, channels: number) {
  const at = y * (stride + 1) + 1;
  const up = at - stride - 1;
  const filter = raw[at - 1];
  raw[at - 1] = 0;
  if (!filter) return;
  for (let i = 0; i < stride; i++) {
    const a = i >= channels ? raw[at + i - channels] : 0;
    const b = y ? raw[up + i] : 0;
    if (filter === 1) raw[at + i] += a;
    else if (filter === 2) raw[at + i] += b;
    else if (filter === 3) raw[at + i] += (a + b) >> 1;
    else raw[at + i] += paeth(a, b, y && i >= channels ? raw[up + i - channels] : 0);
  }
}

/**
 * Decode an 8-bit, non-interlaced PNG (RGB, RGBA, grey or grey+alpha: what browsers' screenshots
 * and encodePng write) into RGBA pixels. For tests that check what was drawn, pixel by pixel.
 */
export function decodePng(buf: Buffer): Frame {
  const { width, height, channels, idat } = readPng(buf);
  const raw = inflateSync(idat);
  const stride = width * channels;
  const rgba = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y++) {
    plainRow(raw, y, stride, channels);
    let s = y * (stride + 1) + 1;
    for (let o = y * width * 4, end = o + width * 4; o < end; o += 4, s += channels) {
      rgba[o] = raw[s];
      rgba[o + 1] = raw[channels >= 3 ? s + 1 : s];
      rgba[o + 2] = raw[channels >= 3 ? s + 2 : s];
      rgba[o + 3] = channels === 4 ? raw[s + 3] : channels === 2 ? raw[s + 1] : 255;
    }
  }
  return { width, height, rgba };
}

/** A piece of a picture: a PNG, and the part of it to use (to its right and bottom edges unless it says). */
export interface PngPiece {
  png: Buffer;
  left?: number;
  top?: number;
  width?: number;
  height?: number;
}

/**
 * One PNG from a picture taken in pieces: rows of pieces, top to bottom, each row's pieces left to
 * right, all RGB or RGBA (a browser leaves the alpha out of a piece that has no see-through pixels,
 * so one picture's pieces can be both). No pixel changes. One row is unpacked at a time, so a
 * picture of a hundred million pixels is joined without holding them all.
 */
export async function joinPngs(rows: PngPiece[][], o: { level?: number } = {}): Promise<Buffer> {
  const read = rows.map((r) =>
    r.map((t) => {
      const p = readPng(t.png);
      const left = t.left ?? 0;
      const top = t.top ?? 0;
      return { ...p, left, top, w: t.width ?? p.width - left, h: t.height ?? p.height - top };
    }),
  );
  const width = read[0].reduce((w, t) => w + t.w, 0);
  const height = read.reduce((h, r) => h + r[0].h, 0);
  const fits = (r: (typeof read)[number]) => r.reduce((w, t) => w + t.w, 0) === width && r.every((t) => t.h === r[0].h && t.top === r[0].top && t.h > 0 && t.w > 0 && t.left + t.w <= t.width && t.top + t.h <= t.height && t.channels >= 3);
  if (!read.every(fits)) throw new Error("The picture's pieces don't fit together.");
  const channels = read.some((r) => r.some((t) => t.channels === 4)) ? 4 : 3;
  const stride = width * channels;
  const z = createDeflate({ level: o.level ?? 6, chunkSize: 1 << 18 });
  const packed: Buffer[] = [];
  z.on("data", (d: Buffer) => packed.push(d));
  const done = once(z, "end");
  for (const r of read) {
    const raws = await Promise.all(r.map((t) => promisify(inflate)(t.idat)));
    const t = r[0];
    let out: Buffer;
    if (r.length === 1 && t.channels === channels && t.w === t.width) {
      // Its rows can stay packed as they are, but the first one used: that can't lean on a row above.
      for (let y = 0; y <= t.top; y++) plainRow(raws[0], y, stride, channels);
      out = raws[0].subarray(t.top * (stride + 1), (t.top + t.h) * (stride + 1));
    } else {
      out = Buffer.allocUnsafe((stride + 1) * t.h);
      const line = Buffer.alloc(stride);
      const above = Buffer.alloc(stride);
      // (A row's pieces are cut alike, so they all start at the same row.)
      for (let y = 0; y < t.top + t.h; y++) {
        let d = 0;
        r.forEach((p, i) => {
          const raw = raws[i];
          const own = p.width * p.channels;
          plainRow(raw, y, own, p.channels);
          if (y < t.top) return;
          const s = y * (own + 1) + 1 + p.left * p.channels;
          const end = s + p.w * p.channels;
          if (p.channels === channels) d += raw.copy(line, d, s, end);
          else
            for (let q = s; q < end; q += 3, d += 4) {
              line[d] = raw[q];
              line[d + 1] = raw[q + 1];
              line[d + 2] = raw[q + 2];
              line[d + 3] = 255;
            }
        });
        if (y < t.top) continue;
        const at = (y - t.top) * (stride + 1);
        out[at] = y > t.top ? 4 : 0;
        if (y > t.top) for (let i = 0; i < stride; i++) out[at + 1 + i] = line[i] - (i >= channels ? paeth(line[i - channels], above[i], above[i - channels]) : above[i]);
        else line.copy(out, at + 1);
        line.copy(above);
      }
    }
    if (!z.write(out)) await once(z, "drain");
  }
  z.end();
  await done;
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = channels === 4 ? 6 : 2;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr), chunk("IDAT", Buffer.concat(packed)), chunk("IEND", Buffer.alloc(0))]);
}

/** The RGBA of one pixel of a frame. */
export const pixelAt = (f: Frame, x: number, y: number): [number, number, number, number] => {
  const i = (Math.round(y) * f.width + Math.round(x)) * 4;
  return [f.rgba[i], f.rgba[i + 1], f.rgba[i + 2], f.rgba[i + 3]];
};

/** Fraction of sampled pixels that differ noticeably between two frames (1 if sizes differ). */
export function frameDifference(a: Frame, b: Frame, step = 5): number {
  if (a.width !== b.width || a.height !== b.height) return 1;
  let differ = 0;
  let total = 0;
  for (let y = 0; y < a.height; y += step) {
    for (let x = 0; x < a.width; x += step) {
      const i = (y * a.width + x) * 4;
      const d = Math.abs(a.rgba[i] - b.rgba[i]) + Math.abs(a.rgba[i + 1] - b.rgba[i + 1]) + Math.abs(a.rgba[i + 2] - b.rgba[i + 2]);
      if (d > 24) differ++;
      total++;
    }
  }
  return differ / total;
}

/**
 * True when the screen below the status bar is (almost) a single colour: an app that is still
 * starting up. Genuinely sparse screens still have some content and don't count.
 */
export function isBlankFrame(f: Frame, step = 6): boolean {
  const counts = new Map<number, number>();
  let total = 0;
  for (let y = Math.floor(f.height * 0.08); y < f.height; y += step) {
    for (let x = 0; x < f.width; x += step) {
      const i = (y * f.width + x) * 4;
      const key = ((f.rgba[i] >> 3) << 10) | ((f.rgba[i + 1] >> 3) << 5) | (f.rgba[i + 2] >> 3);
      counts.set(key, (counts.get(key) ?? 0) + 1);
      total++;
    }
  }
  const dominant = Math.max(...counts.values());
  return dominant / total > 0.992;
}
