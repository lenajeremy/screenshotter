/**
 * Bakes Figma image paint adjustments (`paintFilter` in .fig / `filters` in REST API: exposure,
 * contrast, vibrance/saturation, highlights, shadows, temperature, tint), per-fill image opacity,
 * image rotation, and rotated/flipped crop transforms into cached PNGs so multi-fill CSS blending
 * matches Figma pixel-for-pixel.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { newPage } from "../render/browser.js";
import { libraryFolder } from "../util/files.js";
import type { FigDoc, FNode } from "./fig-convert.js";

export interface PaintAdjust {
  exposure: number;
  contrast: number;
  vibrance: number;
  saturation: number;
  highlights: number;
  shadows: number;
  temperature: number;
  tint: number;
  opacity: number;
  rotation?: number;
  /** Non-axis-aligned crop matrix (2×3) baked when rotated or flipped in Figma's Crop tool. */
  crop?: [number, number, number, number, number, number];
  /** Target aspect ratio (w/h) when baking a rotated/flipped crop. */
  aspect?: number;
}

const r3 = (n: number) => Math.round(n * 1000) / 1000;

/** Read natural pixel dimensions from a PNG, JPEG, GIF, or WebP buffer (for TILE `scalingFactor`). */
export function imageDimensions(buf: Buffer): { w: number; h: number } | null {
  if (buf.length < 24) return null;
  // PNG
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    const w = buf.readUInt32BE(16);
    const h = buf.readUInt32BE(20);
    return w > 0 && h > 0 ? { w, h } : null;
  }
  // GIF
  if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46) {
    const w = buf.readUInt16LE(6);
    const h = buf.readUInt16LE(8);
    return w > 0 && h > 0 ? { w, h } : null;
  }
  // WebP
  if (buf[0] === 0x52 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x46 && buf.toString("ascii", 8, 12) === "WEBP" && buf.length >= 30) {
    const chunk = buf.toString("ascii", 12, 16);
    if (chunk === "VP8 " && buf.length >= 30) {
      return { w: buf.readUInt16LE(26) & 0x3fff, h: buf.readUInt16LE(28) & 0x3fff };
    }
    if (chunk === "VP8L" && buf.length >= 25) {
      const bits = buf.readUInt32LE(21);
      return { w: (bits & 0x3fff) + 1, h: ((bits >> 14) & 0x3fff) + 1 };
    }
    if (chunk === "VP8X" && buf.length >= 30) {
      return {
        w: 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16)),
        h: 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16)),
      };
    }
  }
  // JPEG
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let p = 2;
    while (p + 8 < buf.length) {
      if (buf[p] !== 0xff) break;
      while (p < buf.length && buf[p] === 0xff) p++;
      if (p >= buf.length) break;
      const marker = buf[p++];
      if (marker === 0xd9 || marker === 0xda) break;
      if ((marker >= 0xd0 && marker <= 0xd8) || marker === 0x01) continue;
      if (p + 2 > buf.length) break;
      const len = buf.readUInt16BE(p);
      if (len < 2 || p + len > buf.length) break;
      if (
        (marker >= 0xc0 && marker <= 0xc3) ||
        (marker >= 0xc5 && marker <= 0xc7) ||
        (marker >= 0xc9 && marker <= 0xcb) ||
        (marker >= 0xcd && marker <= 0xcf)
      ) {
        if (p + 7 <= buf.length) {
          const h = buf.readUInt16BE(p + 3);
          const w = buf.readUInt16BE(p + 5);
          return w > 0 && h > 0 ? { w, h } : null;
        }
      }
      p += len;
    }
  }
  return null;
}

/** Check whether a 2×3 image crop transform rotates or flips the image (cannot be expressed in CSS background-size). */
export function needsBakedCrop(t?: { m00: number; m01: number; m02: number; m10: number; m11: number; m12: number } | number[][] | null): [number, number, number, number, number, number] | undefined {
  if (!t) return undefined;
  const m = Array.isArray(t)
    ? t.length >= 2 && t[0].length >= 3 && t[1].length >= 3
      ? [t[0][0], t[0][1], t[0][2], t[1][0], t[1][1], t[1][2]]
      : null
    : [t.m00, t.m01, t.m02, t.m10, t.m11, t.m12];
  if (!m) return undefined;
  const [m00, m01, m02, m10, m11, m12] = m;
  if (m00 < 0 || m11 < 0 || Math.abs(m01) > 1e-4 || Math.abs(m10) > 1e-4) {
    return [r3(m00), r3(m01), r3(m02), r3(m10), r3(m11), r3(m12)];
  }
  return undefined;
}

/** Extract active Figma paint adjustments, opacity, rotation, or rotated/flipped crop from an IMAGE or VIDEO paint, or null if untouched. */
export function paintAdjustOf(p: any, w = 0, h = 0): PaintAdjust | null {
  if (!p || (p.type !== "IMAGE" && p.type !== "VIDEO")) return null;
  const f = p.paintFilter ?? p.filters ?? {};
  const rawRot = typeof p.rotation === "number" ? ((p.rotation % 360) + 360) % 360 : 0;
  const rotation = rawRot > 0.01 && rawRot < 359.99 ? r3(rawRot) : 0;
  const mode = p.imageScaleMode ?? p.scaleMode ?? "FILL";
  const crop = mode === "STRETCH" || mode === "CROP" ? needsBakedCrop(p.transform ?? p.imageTransform) : undefined;
  const adj: PaintAdjust = {
    exposure: r3(f.exposure ?? 0),
    contrast: r3(f.contrast ?? 0),
    vibrance: r3(f.vibrance ?? 0),
    saturation: r3(f.saturation ?? 0),
    highlights: r3(f.highlights ?? 0),
    shadows: r3(f.shadows ?? 0),
    temperature: r3(f.temperature ?? 0),
    tint: r3(f.tint ?? 0),
    opacity: r3(p.opacity ?? 1),
    ...(rotation ? { rotation } : {}),
    ...(crop ? { crop, ...(w > 0 && h > 0 ? { aspect: r3(w / h) } : {}) } : {}),
  };
  const active =
    Math.abs(adj.exposure) > 0.002 ||
    Math.abs(adj.contrast) > 0.002 ||
    Math.abs(adj.vibrance) > 0.002 ||
    Math.abs(adj.saturation) > 0.002 ||
    Math.abs(adj.highlights) > 0.002 ||
    Math.abs(adj.shadows) > 0.002 ||
    Math.abs(adj.temperature) > 0.002 ||
    Math.abs(adj.tint) > 0.002 ||
    adj.opacity < 0.998 ||
    Boolean(rotation) ||
    Boolean(crop);
  return active ? adj : null;
}

export function hashHexOf(hash: Uint8Array | string | undefined): string {
  if (!hash) return "";
  if (typeof hash === "string") return hash;
  return Buffer.from(hash).toString("hex");
}

export function filteredImageKey(hex: string, adj: PaintAdjust): string {
  const sig = createHash("sha1").update(JSON.stringify(adj)).digest("hex").slice(0, 12);
  return `${hex}:${sig}`;
}

interface BakeJob {
  key: string;
  adj: PaintAdjust;
  file: string;
  bytes: Buffer;
}

/** Bake a list of image adjustment/rotation/crop jobs in one shared headless browser pass. */
async function runBakeJobs(todo: Map<string, BakeJob>, out: Map<string, string>): Promise<Map<string, string>> {
  if (!todo.size) return out;
  const dir = path.join(libraryFolder(), "images", "figma");
  mkdirSync(dir, { recursive: true });

  const page = await newPage();
  try {
    await page.setContent("<!doctype html><html><body></body></html>");
    for (const [key, job] of todo) {
      const mime =
        job.bytes[0] === 0xff && job.bytes[1] === 0xd8
          ? "image/jpeg"
          : job.bytes[0] === 0x52 && job.bytes[1] === 0x49
            ? "image/webp"
            : job.bytes[0] === 0x47 && job.bytes[1] === 0x49
              ? "image/gif"
              : "image/png";
      const dataUrl = `data:${mime};base64,${job.bytes.toString("base64")}`;
      const pngBase64: string | null = await page.evaluate(
        async (src: string, adj: PaintAdjust) => {
          const img = new Image();
          await new Promise<void>((ok, no) => {
            img.onload = () => ok();
            img.onerror = () => no(new Error("decode failed"));
            img.src = src;
          });
          const nw = img.naturalWidth;
          const nh = img.naturalHeight;
          if (!nw || !nh) return null;
          let w = nw;
          let h = nh;
          const cv = document.createElement("canvas");
          const ctx = cv.getContext("2d")!;
          if (adj.crop) {
            // Invert Figma's node-UV → image-UV matrix to draw the exact rotated/flipped crop onto the output box.
            const [m00, m01, m02, m10, m11, m12] = adj.crop;
            const det = m00 * m11 - m01 * m10 || 1e-9;
            const i00 = m11 / det;
            const i01 = -m01 / det;
            const i02 = (m01 * m12 - m11 * m02) / det;
            const i10 = -m10 / det;
            const i11 = m00 / det;
            const i12 = (m10 * m02 - m00 * m12) / det;
            const maxDim = Math.min(2048, Math.max(nw, nh));
            const aspect = adj.aspect && adj.aspect > 0 ? adj.aspect : nw / nh;
            if (aspect >= 1) {
              w = maxDim;
              h = Math.max(1, Math.round(maxDim / aspect));
            } else {
              h = maxDim;
              w = Math.max(1, Math.round(maxDim * aspect));
            }
            cv.width = w;
            cv.height = h;
            ctx.setTransform((i00 * w) / nw, (i10 * h) / nw, (i01 * w) / nh, (i11 * h) / nh, i02 * w, i12 * h);
            ctx.drawImage(img, 0, 0);
            ctx.setTransform(1, 0, 0, 1, 0, 0);
          } else if (adj.rotation) {
            const rad = (adj.rotation * Math.PI) / 180;
            const c = Math.abs(Math.cos(rad));
            const s = Math.abs(Math.sin(rad));
            w = Math.max(1, Math.round(nw * c + nh * s));
            h = Math.max(1, Math.round(nw * s + nh * c));
            cv.width = w;
            cv.height = h;
            ctx.translate(w / 2, h / 2);
            ctx.rotate(rad);
            ctx.drawImage(img, -nw / 2, -nh / 2);
            ctx.setTransform(1, 0, 0, 1, 0, 0);
          } else {
            cv.width = w;
            cv.height = h;
            ctx.drawImage(img, 0, 0);
          }

          const hasPixelAdjust =
            Math.abs(adj.exposure) > 0.002 ||
            Math.abs(adj.contrast) > 0.002 ||
            Math.abs(adj.vibrance) > 0.002 ||
            Math.abs(adj.saturation) > 0.002 ||
            Math.abs(adj.highlights) > 0.002 ||
            Math.abs(adj.shadows) > 0.002 ||
            Math.abs(adj.temperature) > 0.002 ||
            Math.abs(adj.tint) > 0.002 ||
            adj.opacity < 0.998;

          if (hasPixelAdjust) {
            const id = ctx.getImageData(0, 0, w, h);
            const d = id.data;
            const expMul = Math.pow(2, adj.exposure * 1.15);
            const conMul = adj.contrast >= 0 ? 1 + adj.contrast * 1.15 : 1 + adj.contrast * 0.65;
            const satMul = Math.max(0, 1 + adj.vibrance + adj.saturation);
            const hl = adj.highlights;
            const sh = adj.shadows;
            const temp = adj.temperature * 0.18;
            const tint = adj.tint * 0.18;
            const op = adj.opacity;
            for (let i = 0; i < d.length; i += 4) {
              let r = d[i] / 255;
              let g = d[i + 1] / 255;
              let b = d[i + 2] / 255;
              if (adj.exposure) {
                r *= expMul;
                g *= expMul;
                b *= expMul;
              }
              if (temp || tint) {
                r += temp + tint * 0.4;
                g -= tint * 0.6;
                b -= temp - tint * 0.4;
              }
              if (hl || sh) {
                const l = Math.max(0, Math.min(1, 0.2126 * r + 0.7152 * g + 0.0722 * b));
                const sw = (1 - l) * (1 - l);
                const hw = l * l;
                const delta = sh * sw * 0.42 + hl * hw * 0.42;
                r += delta;
                g += delta;
                b += delta;
              }
              if (adj.contrast) {
                r = (r - 0.5) * conMul + 0.5;
                g = (g - 0.5) * conMul + 0.5;
                b = (b - 0.5) * conMul + 0.5;
              }
              if (adj.vibrance || adj.saturation) {
                const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
                r = l + (r - l) * satMul;
                g = l + (g - l) * satMul;
                b = l + (b - l) * satMul;
              }
              d[i] = r <= 0 ? 0 : r >= 1 ? 255 : Math.round(r * 255);
              d[i + 1] = g <= 0 ? 0 : g >= 1 ? 255 : Math.round(g * 255);
              d[i + 2] = b <= 0 ? 0 : b >= 1 ? 255 : Math.round(b * 255);
              if (op < 0.998) d[i + 3] = Math.round(d[i + 3] * op);
            }
            ctx.putImageData(id, 0, 0);
          }
          return cv.toDataURL("image/png").split(",")[1] ?? null;
        },
        dataUrl,
        job.adj,
      );
      if (pngBase64) {
        writeFileSync(job.file, Buffer.from(pngBase64, "base64"));
        out.set(key, job.file);
      }
    }
  } finally {
    await page.close().catch(() => undefined);
  }
  return out;
}

/** Collect and bake every adjusted image/video fill used in `.fig` `trees` into cached PNGs in one browser pass. */
export async function bakeFilteredImages(d: FigDoc, trees: FNode[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const todo = new Map<string, BakeJob>();
  const dir = path.join(libraryFolder(), "images", "figma");

  const inspectPaints = (list: any[] | undefined, w: number, h: number) => {
    for (const p of list ?? []) {
      if (!p || p.visible === false) continue;
      const adj = paintAdjustOf(p, w, h);
      if (!adj) continue;
      const hex = hashHexOf(p.image?.hash) || hashHexOf(p.imageThumbnail?.hash);
      if (!hex) continue;
      const key = filteredImageKey(hex, adj);
      if (out.has(key) || todo.has(key)) continue;
      const sig = key.split(":")[1];
      const file = path.join(dir, `${hex.slice(0, 20)}_${sig}.png`);
      if (existsSync(file)) {
        out.set(key, file);
        continue;
      }
      const bytes = d.images.get(hex);
      if (bytes) todo.set(key, { key, adj, file, bytes });
    }
  };

  const walk = (n: FNode) => {
    if (n.visible === false) return;
    const w = n.size?.x ?? 0;
    const h = n.size?.y ?? 0;
    inspectPaints(n.fillPaints, w, h);
    inspectPaints(n.strokePaints, w, h);
    if (n.styleIdForFill) {
      const ref = n.styleIdForFill;
      const style = (ref.guid ? d.byId.get(`${ref.guid.sessionID}:${ref.guid.localID}`) : undefined) ?? (ref.assetRef?.key ? d.styles.get(ref.assetRef.key) : undefined);
      inspectPaints(style?.fillPaints, w, h);
    }
    for (const c of n.children ?? []) walk(c);
  };
  for (const t of trees) walk(t);
  return runBakeJobs(todo, out);
}

/** Collect and bake adjusted/rotated/cropped REST API image fills (`imageRef` → local file) in one browser pass. */
export async function bakeRestFilteredImages(nodes: any[], images: Record<string, string>): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const todo = new Map<string, BakeJob>();
  const dir = path.join(libraryFolder(), "images", "figma");

  const inspectPaints = (list: any[] | undefined, w: number, h: number) => {
    for (const p of list ?? []) {
      if (!p || p.visible === false) continue;
      const ref = p.gifRef || p.imageRef;
      if (!ref || !images[ref]) continue;
      const adj = paintAdjustOf(p, w, h);
      if (!adj) continue;
      const key = filteredImageKey(ref, adj);
      if (out.has(key) || todo.has(key)) continue;
      const sig = key.split(":")[1];
      const hash = createHash("sha1").update(ref).digest("hex").slice(0, 16);
      const file = path.join(dir, `${hash}_${sig}.png`);
      if (existsSync(file)) {
        out.set(key, file);
        continue;
      }
      try {
        if (existsSync(images[ref])) todo.set(key, { key, adj, file, bytes: readFileSync(images[ref]) });
      } catch {
        // Ignore unreadable image path.
      }
    }
  };

  const walk = (n: any) => {
    if (!n || n.visible === false) return;
    const w = n.size?.x ?? n.absoluteBoundingBox?.width ?? 0;
    const h = n.size?.y ?? n.absoluteBoundingBox?.height ?? 0;
    inspectPaints(n.fills, w, h);
    inspectPaints(n.strokes, w, h);
    if (n.fillOverrideTable) for (const ov of Object.values<any>(n.fillOverrideTable)) inspectPaints(ov?.fills, w, h);
    if (n.styleOverrideTable) for (const st of Object.values<any>(n.styleOverrideTable)) inspectPaints(st?.fills, w, h);
    for (const c of n.children ?? []) walk(c);
  };
  for (const r of nodes) walk(r);
  return runBakeJobs(todo, out);
}
