/**
 * Bitmap LOD (Level of Detail) snapshots for root artboards on large multi-artboard pages.
 *
 * When a page has dozens or hundreds of artboards (10k-100k+ layers) zoomed out on screen, rendering
 * every artboard's full DOM subtree at ~100 px tall is wasted work. This module renders lightweight
 * WebP bitmaps (<= 768 px longest edge, transparent corners preserved) in batched headless Chrome
 * passes (up to 24 artboards per page, 2 pages in parallel), cached on disk by each artboard's
 * content hash (excluding root left/top so dragging an artboard never invalidates its bitmap).
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { ensureBoardTeamAssets } from "../cloud/client.js";
import { newPage, scriptedDrawingReady, withBrowserLock } from "../render/browser.js";
import { scaledImage } from "../studio/assets.js";
import { cacheDir } from "../util/files.js";
import { BOARD_CSS, BOARD_TEXT, fontFaceCss, fontFamilies, fontLinks, mapCssUrls, nodeHtml, subtree, tokenCss, type Board, type BoardNode } from "./core.js";
import { effectsScript, maskFontsFor, shaderScript } from "./render.js";
import { getBoard } from "./store.js";

const LOD_VERSION = "v6";
const LOD_BUCKETS = [256, 512, 768];
// Single active capture worker prevents concurrent tabs from occluding each other during
// Page.captureScreenshot (which triggers Chromium tile-wrapping corruption on tall artboards).
const MAX_WORKERS = 1;
const COALESCE_MS = 25;

const maxLongForEdge = (edge: number) => (edge <= 256 ? 768 : edge <= 512 ? 1536 : 3072);
const maxBatchForEdge = (edge: number) => (edge <= 256 ? 24 : edge <= 512 ? 12 : 8);
const maxRowWForEdge = (edge: number) => (edge <= 256 ? 3200 : edge <= 512 ? 4000 : 4800);

export function normalizeLodEdge(w: number | undefined): number {
  const n = Number(w) || 768;
  return LOD_BUCKETS.find((b) => b >= n) ?? 768;
}

export interface LodMeta {
  hash: string;
  ready: boolean;
  width?: number;
  height?: number;
  url: string;
}

interface DiskMeta {
  width: number;
  height: number;
  sw: number;
  sh: number;
}

/** A snapshot that couldn't be made, said once a minute at most in the engine's log (the board shows its live layers instead). */
let lastFailNote = 0;
function lodFailed(what: string, e: unknown) {
  if (Date.now() - lastFailNote < 60_000) return;
  lastFailNote = Date.now();
  console.error(`[lod] couldn't draw the zoomed-out picture of a ${what}: ${(e as Error)?.stack ?? e}`);
}

function lodPaths(hash: string) {
  const dir = cacheDir("lod");
  return {
    webp: path.join(dir, `${hash}.webp`),
    meta: path.join(dir, `${hash}.json`),
  };
}

function readDiskMeta(hash: string): DiskMeta | null {
  const { webp, meta } = lodPaths(hash);
  if (!existsSync(webp) || !existsSync(meta)) return null;
  try {
    const parsed = JSON.parse(readFileSync(meta, "utf8")) as DiskMeta;
    if (typeof parsed.width === "number" && typeof parsed.height === "number" && parsed.width > 0 && parsed.height > 0) return parsed;
  } catch {
    // Corrupted meta; treat as cache miss.
  }
  return null;
}

/** Cached globals hash keyed by (tokens, fonts, shaders) references; untouched globals hit in O(1). */
const globalsHashCache = new WeakMap<object, { fonts: unknown; shaders: unknown; hash: string }>();
function globalsLodHash(board: Board): string {
  const key = board.tokens;
  if (key) {
    const hit = globalsHashCache.get(key);
    if (hit && hit.fonts === board.fonts && hit.shaders === board.shaders) return hit.hash;
  }
  const h = createHash("sha1");
  if (board.tokens?.length) h.update(JSON.stringify(board.tokens));
  h.update("|");
  if (board.fonts?.length) h.update(JSON.stringify(board.fonts));
  h.update("|");
  if (board.shaders?.length) h.update(JSON.stringify(board.shaders));
  const hash = h.digest("hex");
  if (key) globalsHashCache.set(key, { fonts: board.fonts, shaders: board.shaders, hash });
  return hash;
}

/**
 * Cached per-root subtree content hash keyed on the root `BoardNode` reference.
 * `applyOps` replaces ancestor node objects all the way up to the root whenever any descendant
 * changes, so untouched artboards keep the exact same root reference and hit in O(1).
 */
const rootHashCache = new WeakMap<BoardNode, string>();
function rootSubtreeLodHash(board: Board, rootId: string): string {
  const root = board.nodes[rootId];
  if (!root) return "";
  const hit = rootHashCache.get(root);
  if (hit) return hit;
  const h = createHash("sha1");
  const ids = subtree(board, rootId);
  for (const id of ids) {
    const n = board.nodes[id];
    if (!n || n.hidden) continue;
    h.update("\n");
    if (id === rootId) {
      const style: Record<string, string> = {};
      for (const [k, v] of Object.entries(n.style)) if (k !== "left" && k !== "top") style[k] = v;
      h.update(JSON.stringify({ t: n.type, s: style, c: n.children, tx: n.text, src: n.src, p: n.poster, svg: n.svg, d: n.defs, a: n.attrs, g: n.tag, m: n.mask, sh: n.shader, fx: n.effects }));
    } else {
      h.update(JSON.stringify({ t: n.type, s: n.style, c: n.children, tx: n.text, src: n.src, p: n.poster, svg: n.svg, d: n.defs, a: n.attrs, g: n.tag, m: n.mask, sh: n.shader, fx: n.effects }));
    }
  }
  const digest = h.digest("hex");
  rootHashCache.set(root, digest);
  return digest;
}

/**
 * Content hash for one root artboard at `maxEdge`. Strips root `left` and `top` so moving an
 * artboard around the canvas keeps its cached bitmap valid.
 */
export function artboardLodHash(board: Board, rootId: string, maxEdge: number): string {
  const gHash = globalsLodHash(board);
  const rHash = rootSubtreeLodHash(board, rootId);
  return createHash("sha1").update(`${LOD_VERSION}|${maxEdge}|${gHash}|${rHash}`).digest("hex").slice(0, 20);
}

/** Fast disk-only status check for a set of root artboards (zero Chrome). */
export function lodStatus(board: Board, roots: string[], maxEdge = 768): Record<string, LodMeta> {
  const edge = normalizeLodEdge(maxEdge);
  const out: Record<string, LodMeta> = {};
  for (const rootId of roots) {
    const n = board.nodes[rootId];
    if (!n || n.hidden || n.type !== "frame") continue;
    const hash = artboardLodHash(board, rootId, edge);
    const disk = readDiskMeta(hash);
    const url = `/api/board/lod?id=${encodeURIComponent(board.id)}&root=${encodeURIComponent(rootId)}&h=${hash}&w=${edge}`;
    out[rootId] = disk ? { hash, ready: true, width: disk.width, height: disk.height, url } : { hash, ready: false, url };
  }
  return out;
}

/** Direct disk lookup when the client already has a valid hash (fast path: zero board read). */
export function cachedLodFile(hash: string): string | null {
  if (!/^[a-f0-9]{20}$/.test(hash)) return null;
  const { webp } = lodPaths(hash);
  return existsSync(webp) ? webp : null;
}

// ---------------------------------------------------------------------------------------------
// Coalesced batched headless-Chrome LOD renderer (up to MAX_BATCH artboards/page, MAX_WORKERS pages)

interface PendingJob {
  boardId: string;
  board: Board;
  rootId: string;
  hash: string;
  maxEdge: number;
  resolve: (file: string | null) => void;
}

const inflight = new Map<string, Promise<string | null>>();
const pending: PendingJob[] = [];
let coalesceTimer: NodeJS.Timeout | null = null;
let activeWorkers = 0;

function scheduleDrain() {
  if (activeWorkers >= MAX_WORKERS) return;
  if (!coalesceTimer) {
    coalesceTimer = setTimeout(() => {
      coalesceTimer = null;
      while (activeWorkers < MAX_WORKERS && pending.length) void runWorker();
    }, COALESCE_MS);
  }
}

function enqueueLod(board: Board, rootId: string, edge: number): Promise<string | null> {
  const n = board.nodes[rootId];
  if (!n || n.hidden || n.type !== "frame") return Promise.resolve(null);
  const hash = artboardLodHash(board, rootId, edge);
  const hit = cachedLodFile(hash);
  if (hit) return Promise.resolve(hit);
  const running = inflight.get(hash);
  if (running) return running;

  const job = new Promise<string | null>((resolve) => {
    pending.push({ boardId: board.id, board, rootId, hash, maxEdge: edge, resolve });
    scheduleDrain();
  }).finally(() => inflight.delete(hash));
  inflight.set(hash, job);
  return job;
}

export function ensureLodFile(boardId: string, rootId: string, requestedHash?: string, maxEdge = 768): Promise<string | null> {
  const edge = normalizeLodEdge(maxEdge);
  if (requestedHash) {
    const hit = cachedLodFile(requestedHash);
    if (hit) return Promise.resolve(hit);
  }
  let board: Board;
  try {
    board = getBoard(boardId);
  } catch {
    return Promise.resolve(null);
  }
  return enqueueLod(board, rootId, edge);
}

/**
 * Render and cache LOD bitmaps for a batch of root artboards on one board, returning their updated
 * metadata (including exact measured natural dimensions).
 */
export async function warmLodBatch(boardId: string, roots: string[], maxEdge = 768): Promise<Record<string, LodMeta>> {
  const edge = normalizeLodEdge(maxEdge);
  const board = getBoard(boardId);
  const list = roots.slice(0, 24);
  await Promise.all(list.map((rootId) => enqueueLod(board, rootId, edge)));
  return lodStatus(board, list, edge);
}

async function runWorker() {
  if (activeWorkers >= MAX_WORKERS || !pending.length) return;
  activeWorkers++;
  try {
    while (pending.length) {
      const first = pending[0];
      const limit = maxBatchForEdge(first.maxEdge);
      const batch: PendingJob[] = [];
      for (let i = 0; i < pending.length && batch.length < limit; ) {
        if (pending[i].boardId === first.boardId && pending[i].maxEdge === first.maxEdge) {
          batch.push(pending.splice(i, 1)[0]);
        } else {
          i++;
        }
      }
      await renderBatch(batch);
    }
  } finally {
    activeWorkers--;
    if (pending.length) scheduleDrain();
  }
}

/** Collect local raster image paths inside a batch so we can swap in cached mipmaps before rendering. */
function collectLocalImages(board: Board, roots: string[], teamAssets: Map<string, string>): Set<string> {
  const files = new Set<string>();
  const add = (raw: string | undefined) => {
    if (!raw) return;
    const mapped = teamAssets.get(raw) ?? raw;
    if (/^(https?:|data:|blob:|file:)/i.test(mapped)) return;
    if (/\.(png|jpe?g|webp|heic)$/i.test(mapped) && existsSync(mapped)) files.add(mapped);
  };
  for (const rootId of roots) {
    for (const id of subtree(board, rootId)) {
      const n = board.nodes[id];
      if (!n || n.hidden) continue;
      add(n.src);
      add(n.poster);
      for (const v of Object.values(n.style)) {
        if (v.includes("url(")) {
          mapCssUrls(v, (u) => {
            add(u);
            return u;
          });
        }
      }
    }
  }
  return files;
}

async function renderBatch(batch: PendingJob[]) {
  const byHash = new Map<string, PendingJob[]>();
  for (const job of batch) {
    const hit = cachedLodFile(job.hash);
    if (hit) {
      job.resolve(hit);
      continue;
    }
    const list = byHash.get(job.hash);
    if (list) list.push(job);
    else byHash.set(job.hash, [job]);
  }
  if (!byHash.size) return;

  const unique = [...byHash.values()].map((list) => list[0]);
  const failAll = () => {
    for (const list of byHash.values()) for (const j of list) j.resolve(null);
  };

  const board = unique[0].board;
  const maxEdge = unique[0].maxEdge;
  const valid = unique.filter((j) => board.nodes[j.rootId] && !board.nodes[j.rootId].hidden);
  if (!valid.length) return failAll();

  const dir = await mkdtemp(path.join(tmpdir(), "glassine-lod-"));
  const file = path.join(dir, "batch.html");
  try {
    const teamAssets = await ensureBoardTeamAssets(board).catch(() => new Map<string, string>());
    await maskFontsFor(board);

    const localImgs = collectLocalImages(board, valid.map((j) => j.rootId), teamAssets);
    const mipMap = new Map<string, string>();
    await Promise.all(
      [...localImgs].map(async (p) => {
        try {
          mipMap.set(p, await scaledImage(p, maxEdge));
        } catch {
          mipMap.set(p, p);
        }
      }),
    );

    const resolve = (s: string) => {
      const mapped = teamAssets.get(s) ?? s;
      if (/^(https?:|data:|blob:|file:)/i.test(mapped)) return mapped;
      const mip = mipMap.get(mapped) ?? mapped;
      return pathToFileURL(mip).href;
    };

    const roots = valid.map((j) => j.rootId);
    const links = fontLinks(fontFamilies(board, roots), board.fonts)
      .map((href) => `<link rel="stylesheet" href="${href}">`)
      .join("");
    const slots = valid
      .map((j) => `<div class="lod-slot" data-lod-hash="${j.hash}"><div class="lod-inner">${nodeHtml(board, j.rootId, { ids: true, src: resolve, still: true, code: true })}</div></div>`)
      .join("");
    const html = `<!doctype html><html><head><meta charset="utf-8">${shaderScript(board, roots, "still")}${effectsScript(board, roots)}${links}<style>${fontFaceCss(board, resolve)}${BOARD_CSS}html,body{margin:0;background:transparent}:root{${tokenCss(board)}}#bd-batch{position:relative}.lod-slot{position:relative;display:inline-block;vertical-align:top}.lod-inner{${BOARD_TEXT}}.lod-inner>*{position:relative!important;left:auto!important;top:auto!important}</style></head><body><div id="bd-batch">${slots}</div></body></html>`;
    await writeFile(file, html);

    await withBrowserLock(async () => {
      const page = await newPage();
      try {
        await page.setViewport({ width: 1600, height: 1200, deviceScaleFactor: 1 });
      await page.goto(pathToFileURL(file).href, { waitUntil: "load", timeout: 45_000 });
      await page.evaluate(async () => {
        await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 4000))]);
        // Always decode every <img> unconditionally: local file:// images below the initial fold
        // report `img.complete === true` before Blink decodes their pixels.
        await Promise.all(
          Array.from(document.images).map((img) =>
            Promise.race([
              (img.complete
                ? Promise.resolve()
                : new Promise<void>((res) => {
                    img.addEventListener("load", () => res(), { once: true });
                    img.addEventListener("error", () => res(), { once: true });
                  })
              ).then(() => (img.decode ? img.decode().catch(() => undefined) : undefined)),
              new Promise<void>((res) => setTimeout(res, 4000)),
            ]),
          ),
        );
      });
      await scriptedDrawingReady(page);

      // Pack scaled slots into a compact 2D grid (always well under Chromium's 16,384px GPU texture
      // limit). Scale artboards by their shorter edge up to `edge`, capping long edge per tier so
      // overview LODs (w=256, maxLong=768) keep GPU RAM tiny across 160+ artboards while mid-zoom
      // LODs (w=768, maxLong=3072) keep tall 1440×5500 web pages Retina-crisp through ~36% zoom.
      const layout = await page.evaluate(
        (edge: number, maxLong: number, maxRowW: number) => {
          const GAP = 16;
          const out: Array<{ hash: string; width: number; height: number; sw: number; sh: number; x: number; y: number }> = [];
          let x = 0;
          let y = 0;
          let rowH = 0;
          let maxW = 100;
          for (const slot of Array.from(document.querySelectorAll<HTMLElement>(".lod-slot"))) {
            const inner = slot.firstElementChild as HTMLElement | null;
            const art = inner?.firstElementChild as HTMLElement | null;
            if (!inner || !art) continue;
            const r = art.getBoundingClientRect();
            const width = Math.round(r.width * 100) / 100;
            const height = Math.round(r.height * 100) / 100;
            if (width < 0.5 || height < 0.5) continue;
            const shortEdge = Math.min(width, height);
            const longEdge = Math.max(width, height);
            const s = Math.min(1, edge / shortEdge, maxLong / longEdge);
            const sw = Math.max(1, Math.round(width * s));
            const sh = Math.max(1, Math.round(height * s));
            if (x > 0 && x + sw > maxRowW) {
              x = 0;
              y += rowH + GAP;
              rowH = 0;
            }
            slot.style.cssText = `position:absolute;left:${x}px;top:${y}px;width:${sw}px;height:${sh}px;overflow:hidden`;
            inner.style.cssText = `transform-origin:0 0;transform:scale(${s});width:${width}px;height:${height}px`;
            out.push({ hash: slot.dataset.lodHash!, width, height, sw, sh, x, y });
            x += sw + GAP;
            maxW = Math.max(maxW, x);
            rowH = Math.max(rowH, sh);
          }
          const totalH = Math.max(100, y + rowH + GAP);
          document.body.style.minWidth = `${maxW}px`;
          document.body.style.minHeight = `${totalH}px`;
          return { items: out, maxW, totalH };
        },
        maxEdge,
        maxLongForEdge(maxEdge),
        maxRowWForEdge(maxEdge),
      );

      // Resize BOTH the OS Chrome window (Browser.setWindowBounds) and the emulated viewport to
      // encompass the full 2D grid so macOS --headless=new never clips wide rows at the default
      // 800x600 window width (outerWidth ~756px).
      const cdp = await page.createCDPSession();
      const targetW = Math.max(800, Math.ceil(layout.maxW));
      const targetH = Math.max(600, Math.ceil(layout.totalH));
      const { windowId } = await cdp.send("Browser.getWindowForTarget").catch(() => ({ windowId: 0 }));
      if (windowId) {
        await cdp.send("Browser.setWindowBounds", { windowId, bounds: { width: targetW + 80, height: targetH + 140 } }).catch(() => undefined);
      }
      await page.setViewport({ width: targetW, height: targetH, deviceScaleFactor: 1 });
      await page.bringToFront().catch(() => undefined);
      await cdp.send("Emulation.setDefaultBackgroundColorOverride", { color: { r: 0, g: 0, b: 0, a: 0 } });
      await page.evaluate(
        () =>
          new Promise<void>((r) => {
            void document.body.offsetHeight;
            requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => r())));
            // In front (above) it gets its frames; if another page took the front meanwhile, it goes on anyway.
            setTimeout(r, 1500);
          }),
      );
      const fitsWindow = await page.evaluate(
        (w: number, h: number) => window.innerWidth >= w && window.innerHeight >= h && window.outerWidth >= w && window.outerHeight >= h,
        targetW,
        targetH,
      );

      const done = new Set<string>();
      for (const item of layout.items) {
        try {
          const { data } = await cdp.send("Page.captureScreenshot", {
            format: "webp",
            quality: 85,
            clip: { x: item.x, y: item.y, width: item.sw, height: item.sh, scale: 1 },
            captureBeyondViewport: !fitsWindow,
            optimizeForSpeed: true,
          });
          const { webp, meta } = lodPaths(item.hash);
          const suffix = `${process.pid}.${Math.random().toString(36).slice(2, 6)}.tmp`;
          const tmpWebp = `${webp}.${suffix}`;
          const tmpMeta = `${meta}.${suffix}`;
          writeFileSync(tmpWebp, Buffer.from(data, "base64"));
          writeFileSync(tmpMeta, JSON.stringify({ width: item.width, height: item.height, sw: item.sw, sh: item.sh }));
          renameSync(tmpWebp, webp);
          renameSync(tmpMeta, meta);
          done.add(item.hash);
          for (const j of byHash.get(item.hash) ?? []) j.resolve(webp);
        } catch (e) {
          lodFailed(`artboard ${item.hash}`, e);
          for (const j of byHash.get(item.hash) ?? []) j.resolve(null);
          done.add(item.hash);
        }
      }
      await cdp.detach().catch(() => undefined);
      for (const [hash, list] of byHash) if (!done.has(hash)) for (const j of list) j.resolve(null);
      } finally {
        await page.close().catch(() => undefined);
      }
    });
  } catch (e) {
    lodFailed(`batch of ${valid.length}`, e);
    failAll();
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}
