// Copied from src/util/imageops.ts by server/scripts/shared.mjs: change it there.
/**
 * Pictures made smaller or turned into another format: thumbnails, canvas mipmaps, previews for
 * agents, a HEIC or TIFF made a PNG. On macOS by `sips` (the system's own, fast, reads everything
 * Preview does); elsewhere by the engine's headless browser, which decodes PNG, JPEG, WebP, GIF,
 * BMP, AVIF and ICO (not HEIC or TIFF) and encodes PNG and JPEG.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { run } from "./exec.js";
import { cacheDir } from "./files.js";
import { IS_MAC } from "./platform.js";

export interface ConvertOptions {
  format: "jpeg" | "png";
  /** JPEG quality, 0–100. */
  quality?: number;
  /** Longest edge, in pixels: a bigger picture is scaled down to it (never up). */
  maxEdge?: number;
}

/** The backend in use: `SCREENSHOTTER_IMAGE_BACKEND=browser` tries the browser's on a Mac. */
const useSips = () => IS_MAC && process.env.SCREENSHOTTER_IMAGE_BACKEND !== "browser";

/** The longest side a picture made here can have: what a JPEG can hold, or a browser's canvas where that does it. */
export const longestSide = () => (useSips() ? 65_500 : 32_767);

/** Write `file` as `out`, in the format and size asked for. */
export async function convertImage(file: string, out: string, o: ConvertOptions): Promise<void> {
  if (useSips()) {
    const args = ["-s", "format", o.format];
    if (o.format === "jpeg" && o.quality !== undefined) args.push("-s", "formatOptions", String(Math.round(o.quality)));
    if (o.maxEdge) args.push("-Z", String(Math.round(o.maxEdge)));
    await run("sips", [...args, file, "--out", out]);
    return;
  }
  const r = await inBrowser(file, o);
  writeFileSync(out, Buffer.from(r.data, "base64"));
}

/** A picture's size in pixels, for the formats whose headers util/image.ts doesn't read itself. */
export async function measureImage(file: string): Promise<{ width: number; height: number }> {
  if (useSips()) {
    const { stdout } = await run("sips", ["-g", "pixelWidth", "-g", "pixelHeight", file]);
    const width = Number(/pixelWidth:\s*(\d+)/.exec(stdout)?.[1]);
    const height = Number(/pixelHeight:\s*(\d+)/.exec(stdout)?.[1]);
    if (!width || !height) throw new Error(`Could not read image size of ${file}`);
    return { width, height };
  }
  const r = await inBrowser(file, { format: "png", measureOnly: true });
  return { width: r.width, height: r.height };
}

const MIME: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".bmp": "image/bmp",
  ".avif": "image/avif",
  ".ico": "image/x-icon",
  ".svg": "image/svg+xml",
};

/**
 * Decode, scale and encode in the headless browser. The page is a file: page (the browser runs with
 * --allow-file-access-from-files), so it reads the picture itself, straight from the disk; only
 * when it can't are the bytes handed over (as base64, turned back into bytes by the browser's own
 * data: URL reader). createImageBitmap decodes and scales off the page's thread with its
 * high-quality filter; an OffscreenCanvas encodes the result, which comes back as base64 from
 * FileReader. Nothing here walks the bytes in JavaScript.
 */
async function inBrowser(file: string, o: Partial<ConvertOptions> & { measureOnly?: boolean }): Promise<{ data: string; width: number; height: number }> {
  const ext = path.extname(file).toLowerCase();
  const type = MIME[ext];
  if (!type) throw new Error(`${path.basename(file)}: ${ext || "this"} pictures can't be read on this computer. Use PNG, JPEG, WebP or GIF.`);
  const page = await imagePage();
  const work = (source: { url?: string; b64?: string }) =>
    page.evaluate(
      async (src: { url?: string; b64?: string }, mime: string, fmt: string, quality: number, maxEdge: number, measureOnly: boolean) => {
        let blob: Blob;
        try {
          blob = src.url
            ? await new Promise<Blob>((ok, fail) => {
                const x = new XMLHttpRequest();
                x.open("GET", src.url!);
                x.responseType = "blob";
                x.onload = () => (x.response?.size ? ok(x.response) : fail(new Error("empty")));
                x.onerror = () => fail(new Error("unreadable"));
                x.send();
              })
            : await (await fetch(`data:${mime};base64,${src.b64}`)).blob();
        } catch {
          return { unread: true };
        }
        let full: ImageBitmap;
        try {
          full = await createImageBitmap(blob);
        } catch {
          return { error: "The browser couldn't read this picture." };
        }
        const w0 = full.width;
        const h0 = full.height;
        if (measureOnly) {
          full.close();
          return { data: "", width: w0, height: h0 };
        }
        const k = maxEdge > 0 && Math.max(w0, h0) > maxEdge ? maxEdge / Math.max(w0, h0) : 1;
        const w = Math.max(1, Math.round(w0 * k));
        const h = Math.max(1, Math.round(h0 * k));
        let bmp = full;
        if (k !== 1) {
          full.close();
          bmp = await createImageBitmap(blob, { resizeWidth: w, resizeHeight: h, resizeQuality: "high" });
        }
        const canvas = new OffscreenCanvas(w, h);
        const ctx = canvas.getContext("2d")!;
        // JPEG has no transparency: what's see-through lands on white, not black.
        if (fmt === "jpeg") {
          ctx.fillStyle = "#fff";
          ctx.fillRect(0, 0, w, h);
        }
        ctx.drawImage(bmp, 0, 0);
        bmp.close();
        const out = await canvas.convertToBlob({ type: `image/${fmt}`, quality: fmt === "jpeg" ? quality / 100 : undefined });
        const url = await new Promise<string>((ok) => {
          const r = new FileReader();
          r.onload = () => ok(String(r.result));
          r.readAsDataURL(out);
        });
        return { data: url.slice(url.indexOf(",") + 1), width: w, height: h };
      },
      source,
      type,
      o.format ?? "png",
      o.quality ?? 85,
      o.maxEdge ?? 0,
      Boolean(o.measureOnly),
    );
  let r = await work({ url: pathToFileURL(file).href });
  if ("unread" in r) r = await work({ b64: readFileSync(file).toString("base64") });
  if ("unread" in r) throw new Error(`${path.basename(file)}: the browser couldn't read the file.`);
  if ("error" in r) throw new Error(`${path.basename(file)}: ${r.error}`);
  return r as { data: string; width: number; height: number };
}

type Page = Awaited<ReturnType<typeof import("../render/browser.js").newPage>>;
let pagePromise: Promise<Page> | undefined;
let idle: NodeJS.Timeout | undefined;

/**
 * One page kept for picture work (a board's worth of thumbnails shares it), closed after a quiet
 * minute so the browser can close when nothing else needs it, and opened again when it's needed.
 */
async function imagePage(): Promise<Page> {
  clearTimeout(idle);
  idle = setTimeout(() => {
    const p = pagePromise;
    pagePromise = undefined;
    void p?.then((page) => page.close()).catch(() => undefined);
  }, 60_000);
  idle.unref?.();
  const current = await pagePromise?.catch(() => undefined);
  if (current && !current.isClosed()) return current;
  const { newPage } = await import("../render/browser.js");
  // In the background: it needs no frames, and must never take the front from a page being
  // pictured (a page behind another gets no animation frames, and would wait for them).
  const opening = newPage({ background: true }).then(async (p) => {
    p.once("close", () => pagePromise === opening && (pagePromise = undefined));
    // A page of its own on disk: a file: page may read other files (the browser allows it).
    const blank = path.join(cacheDir("imageops"), "page.html");
    if (!existsSync(blank)) writeFileSync(blank, "<!doctype html><title>pictures</title>");
    await p.goto(pathToFileURL(blank).href).catch(() => undefined);
    return p;
  });
  pagePromise = opening;
  return opening;
}
