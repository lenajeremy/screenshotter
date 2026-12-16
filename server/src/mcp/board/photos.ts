// Copied from src/board/photos.ts by server/scripts/shared.mjs: change it there.
/**
 * Unsplash photos and AI-generated images on boards.
 *
 * - "unsplash:<words>" (or url(unsplash:<words>)) gets the top free Unsplash photo shaped to the layer.
 * - "gpt-image:<prompt>", "nano-banana:<prompt>", "gemini:<prompt>", or "ai:<prompt>" generates a
 *   new image through the Glassine API shaped to the layer.
 */
import { writeFileSync } from "../memory-fs.js";
import path from "node:path";
import { generateCloudImage, type CloudImageAspect, type CloudImageProvider } from "../cloud/client.js";
import { resolvePhoto } from "../render/photos.js";
import { ensureDir, libraryFolder, slug, timestamp } from "../util/files.js";
import { adoptImage } from "./store.js";
import { pxValue, type BoardNode } from "./core.js";

const PHOTO_ID = /^[A-Za-z0-9_-]{11}$/;
const AI_REF = /^\s*(gpt-image|openai|nano-banana|gemini|ai):(.+)$/i;

export const isUnsplash = (ref: string) => /^\s*unsplash:/i.test(ref) || /unsplash\.com\/photos\//i.test(ref);
export const isAiImage = (ref: string) => AI_REF.test(ref);
export const isDynamicPicture = (ref: string) => isUnsplash(ref) || isAiImage(ref);

function nearestAspect(width: number, height: number): CloudImageAspect {
  const r = Math.max(0.2, Math.min(5, width / Math.max(1, height)));
  const options: Array<{ a: CloudImageAspect; ratio: number }> = [
    { a: "9:16", ratio: 9 / 16 },
    { a: "2:3", ratio: 2 / 3 },
    { a: "3:4", ratio: 3 / 4 },
    { a: "1:1", ratio: 1 },
    { a: "4:3", ratio: 4 / 3 },
    { a: "3:2", ratio: 3 / 2 },
    { a: "16:9", ratio: 16 / 9 },
  ];
  return options.reduce((best, o) => (Math.abs(Math.log(o.ratio / r)) < Math.abs(Math.log(best.ratio / r)) ? o : best)).a;
}

export async function aiPicture(ref: string, box: { width: number; height: number }): Promise<{ src: string; credit?: string }> {
  const m = AI_REF.exec(ref);
  if (!m) throw new Error("Not an AI image reference.");
  const scheme = m[1].toLowerCase();
  const prompt = m[2].trim();
  if (!prompt) throw new Error("AI image reference needs a description after ':'.");
  const provider: CloudImageProvider = scheme === "nano-banana" || scheme === "gemini" ? "gemini" : "openai";
  const got = await generateCloudImage({ prompt, provider, aspect: nearestAspect(box.width, box.height) });
  const ext = got.mimeType === "image/jpeg" ? ".jpg" : got.mimeType === "image/webp" ? ".webp" : ".png";
  const dir = ensureDir(path.join(libraryFolder(), "images"));
  const file = path.join(dir, `ai-${slug(prompt.slice(0, 32)) || provider}-${timestamp()}${ext}`);
  writeFileSync(file, got.bytes);
  return { src: adoptImage(file).src, credit: `Generated with ${got.model || provider}` };
}

/**
 * What an "unsplash:…" source asks for, as the photo code takes it: a search ("unsplash:search:…")
 * or a photo by its id, and which result (0 = the first).
 */
export function unsplashRef(ref: string): { ref: string; pick: number } {
  const r = ref.trim();
  if (!/^unsplash:/i.test(r)) return { ref: r, pick: 0 };
  let words = r.slice("unsplash:".length).trim();
  let pick = 0;
  const n = /\s*#(\d+)$/.exec(words);
  if (n) {
    pick = Math.max(0, Number(n[1]) - 1);
    words = words.slice(0, n.index).trim();
  }
  if (words.startsWith("search:")) return { ref: `unsplash:${words}`, pick };
  // An id is 11 characters with capitals, digits, - or _ in it ("TWTxHN2QIGc"); a word that long isn't.
  if (PHOTO_ID.test(words) && /[A-Z0-9_-]/.test(words)) return { ref: `unsplash:${words}`, pick: 0 };
  return { ref: `unsplash:search:${words.replace(/[-_]+/g, " ")}`, pick };
}

/** The photo for a source, in the board's own pictures, and who took it. */
export async function unsplashPicture(ref: string, box: { width: number; height: number }): Promise<{ src: string; credit?: string }> {
  const r = unsplashRef(ref);
  // Twice the layer's size, so it's sharp on a Retina screen and in 2× exports.
  const photo = await resolvePhoto(r.ref, { width: box.width * 2, height: box.height * 2 }, r.pick);
  return { src: adoptImage(photo.path).src, credit: photo.credit };
}

/** Resolve either an Unsplash photo or an AI-generated image (gpt-image:, nano-banana:, gemini:, ai:). */
export async function dynamicPicture(ref: string, box: { width: number; height: number }): Promise<{ src: string; credit?: string }> {
  return isAiImage(ref) ? aiPicture(ref, box) : unsplashPicture(ref, box);
}

const CSS_DYNAMIC = /url\(\s*(['"]?)((?:unsplash:|https?:\/\/unsplash\.com\/photos\/|(?:gpt-image|openai|nano-banana|gemini|ai):)[^'")]+)\1\s*\)/gi;

/**
 * CSS with each url(unsplash:…) or url(gpt-image:/nano-banana:…) made the photo's file; null when
 * one couldn't be had, so the layer keeps what it had rather than losing its picture.
 */
export async function cssWithPhotos(
  value: string,
  box: { width: number; height: number },
  warnings: string[],
  credits: string[],
  picture: typeof dynamicPicture = dynamicPicture,
): Promise<string | null> {
  let out = value;
  let failed = false;
  for (const m of [...value.matchAll(CSS_DYNAMIC)]) {
    try {
      const p = await picture(m[2], box);
      out = out.replace(m[0], `url("${p.src}")`);
      if (p.credit) credits.push(p.credit);
    } catch (e) {
      warnings.push(`${m[2]}: ${(e as Error).message} The layer keeps what it had.`);
      failed = true;
    }
  }
  return failed ? null : out;
}

const boxOf = (n: BoardNode) => ({ width: pxValue(n.style.width) ?? 1200, height: pxValue(n.style.height) ?? 800 });

/** New layers' Unsplash and AI image sources made photos (the ones that can't be are left empty, with why). */
export async function placePhotos(nodes: Record<string, BoardNode>, warnings: string[], credits: string[]): Promise<void> {
  for (const n of Object.values(nodes)) {
    if (n.type === "image" && n.src && isDynamicPicture(n.src)) {
      try {
        const p = await dynamicPicture(n.src, boxOf(n));
        n.src = p.src;
        if (p.credit) credits.push(p.credit);
      } catch (e) {
        warnings.push(`${n.src}: ${(e as Error).message}`);
        n.src = "";
      }
    }
    for (const [k, v] of Object.entries(n.style)) {
      if (!/url\(\s*['"]?(unsplash:|https?:\/\/unsplash\.com\/photos\/|(?:gpt-image|openai|nano-banana|gemini|ai):)/i.test(v)) continue;
      const done = await cssWithPhotos(v, boxOf(n), warnings, credits);
      if (done === null) delete n.style[k];
      else n.style[k] = done;
    }
  }
}
