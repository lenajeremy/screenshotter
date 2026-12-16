/**
 * The browser that draws boards for screenshots and exports, on the server. The app's own
 * (src/render/browser.ts) draws one person's boards on their computer; this one draws everybody's,
 * from whatever anyone has put on them, so it's shut in:
 *
 * - Chrome reaches no network and no file. It's started behind a proxy that isn't there, and every
 *   request a page makes is answered here: the page itself, the board's own pictures (through the
 *   server's routes, as the person asking, so only what they may open), and public web addresses
 *   (safe-fetch.ts).
 * - It's started without the server's environment, so it holds none of its keys.
 * - Each page has a browser context of its own: nothing is left for the next one.
 */
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { tmpdir, totalmem } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer, { type Browser, type CreatePageOptions, type HTTPRequest, type Page } from "puppeteer-core";
import { ctx, runIn, type McpContext } from "../context.js";
import { ARGS } from "./chrome-args.js";
import { PAGE_ORIGIN } from "./origin.js";
import { safeFetch, type Fetched } from "./safe-fetch.js";

const CHROME = [
  "/usr/bin/chromium-headless-shell",
  "/usr/bin/chromium",
  "/usr/bin/google-chrome",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
];
export function findChrome(): string | null {
  const set = process.env.CHROME_PATH;
  if (set) return existsSync(set) ? set : null;
  return CHROME.find((p) => existsSync(p)) ?? null;
}


let browser: Promise<Browser> | undefined;
let idle: NodeJS.Timeout | undefined;
let openPages = 0;
const IDLE_MS = 5 * 60_000;

function closeWhenIdle() {
  clearTimeout(idle);
  idle = setTimeout(() => (openPages > 0 ? closeWhenIdle() : void closeBrowser()), IDLE_MS);
  idle.unref();
}

/**
 * In the Docker image Chrome runs as a user of its own, so that a page that broke out of it couldn't
 * read this process's keys: start.sh starts it, and again whenever it ends. Elsewhere it's started here.
 */
async function join(browserURL: string): Promise<Browser> {
  for (let tries = 0; ; tries++) {
    try {
      return await puppeteer.connect({ browserURL });
    } catch (e) {
      if (tries >= 40) throw new Error("Glassine can't draw boards right now. Try again in a minute.", { cause: e });
      await new Promise((ok) => setTimeout(ok, 250));
    }
  }
}

async function launch(): Promise<Browser> {
  if (process.env.CHROME_URL) return join(process.env.CHROME_URL);
  const executablePath = findChrome();
  if (!executablePath) throw new Error("This server has no browser to draw boards with.");
  const home = path.join(tmpdir(), "glassine-mcp", "browser");
  mkdirSync(home, { recursive: true });
  const env = { PATH: "/usr/local/bin:/usr/bin:/bin", HOME: home, TMPDIR: tmpdir(), LANG: "C.UTF-8", XDG_CONFIG_HOME: home, XDG_CACHE_HOME: home };
  const start = (args: string[]) => puppeteer.launch({ executablePath, headless: true, env, args: [...ARGS, ...args], timeout: 30_000 });
  try {
    return await start([]);
  } catch (e) {
    if (process.platform !== "linux") throw e;
    // Most containers don't allow what Chrome's own sandbox is made of. The container is the wall then.
    console.warn("[mcp] Chrome's sandbox can't start here; running it without.");
    return await start(["--no-sandbox"]);
  }
}

async function getBrowser(): Promise<Browser> {
  closeWhenIdle();
  const b = await browser?.catch(() => undefined);
  if (b?.connected) return b;
  if (!browser || b) {
    openPages = 0;
    browser = launch();
    browser.catch(() => (browser = undefined));
  }
  return browser;
}

export async function closeBrowser(): Promise<void> {
  const b = browser;
  browser = undefined;
  clearTimeout(idle);
  await (await b?.catch(() => undefined))?.close().catch(() => undefined);
}

// ---------------------------------------------------------------------------------------------
// How many boards are drawn at once, and how big: a screenshot is a few hundred MB of Chrome for a
// second or two. Measured in 1 GB, what Pier gives a container; given more, more and bigger ones fit.

/** Memory this server may use, in GB: its container's limit, or (with none) what the machine has. */
function memoryGb(): number {
  let most = totalmem();
  try {
    const limit = Number(readFileSync("/sys/fs/cgroup/memory.max", "utf8"));
    if (limit > 0) most = Math.min(most, limit);
  } catch {}
  return most / 1024 ** 3;
}
const ROOM = Math.max(1, Math.min(3, memoryGb()));
const AT_ONCE = Math.floor(2 * ROOM);
const IN_LINE = 24;
/** The most pixels one drawing may have. */
const MOST_PIXELS = 24_000_000 * ROOM;
/** A drawing with more pixels than this waits for the last one like it: only one is in memory at a time. */
const BIG_PIXELS = 8_000_000 * ROOM;
let bigTurn: Promise<void> = Promise.resolve();
let drawing = 0;
const line: Array<() => void> = [];

export async function withBrowserLock<T>(fn: () => Promise<T>): Promise<T> {
  if (drawing >= AT_ONCE) {
    if (line.length >= IN_LINE) throw new Error("Glassine is drawing a lot of boards right now. Try again in a minute.");
    await new Promise<void>((go) => line.push(go));
  } else drawing++;
  try {
    return await fn();
  } catch (e) {
    // Chrome itself stopped (out of memory, most likely). The next drawing starts a new one.
    if (!/Target closed|Session closed|Connection closed|Page crashed|detached/i.test((e as Error)?.message ?? "")) throw e;
    console.error("[mcp] a drawing stopped part way:", (e as Error).message);
    throw new Error("Glassine couldn't finish drawing that. Try again, or ask for fewer or smaller pictures at a time.");
  } finally {
    const next = line.shift();
    if (next) next();
    else drawing--;
  }
}

// ---------------------------------------------------------------------------------------------
// Web fonts are the same few files for every board that uses them: kept, up to a size.

const fonts = new Map<string, Fetched>();
let fontBytes = 0;
const FONT_CACHE = 48 * 1024 * 1024;
const isFont = (url: string) => /^https:\/\/fonts\.(googleapis|gstatic)\.com\//.test(url);

async function fromTheWeb(url: string, headers: Record<string, string>): Promise<Fetched> {
  if (!isFont(url)) return safeFetch(url, { headers });
  const key = `${url}\n${url.includes("googleapis") ? headers["User-Agent"] ?? "" : ""}`;
  const had = fonts.get(key);
  if (had) {
    fonts.delete(key);
    fonts.set(key, had);
    return had;
  }
  const got = await safeFetch(url, { headers });
  if (got.status === 200) {
    fonts.set(key, got);
    fontBytes += got.body.length;
    for (const [k, f] of fonts) {
      if (fontBytes <= FONT_CACHE) break;
      fonts.delete(k);
      fontBytes -= f.body.length;
    }
  }
  return got;
}

/** fetch(), for what a drawing needs before there's a page (the fonts words used as masks are in). */
export const pageFetch = async (url: string, init?: { headers?: Record<string, string> }): Promise<Response> => {
  const got = await fromTheWeb(String(url), init?.headers ?? {});
  return new Response(new Uint8Array(got.body), { status: got.status, headers: got.headers });
};

// ---------------------------------------------------------------------------------------------
// Pages

/** Inline scripts are the board's own (shaders, effects). Nothing may be framed, posted, or connected to but by plain requests. */
const PAGE_POLICY = "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob:; worker-src blob:; style-src 'unsafe-inline' http: https:; img-src http: https: data: blob:; font-src http: https: data:; media-src http: https: data: blob:; connect-src http: https: data: blob:; base-uri 'none'; form-action 'none'";
const OWN_PICTURE = /^\/api\/(?:assets\/[^/]+|boards\/[^/]+\/assets)\/[a-f0-9]{16,64}$/i;
const ANSWERED = new Set(["image", "font", "stylesheet", "media", "fetch", "xhr", "other"]);

async function answer(req: HTTPRequest, who: McpContext, documents: Map<string, string>): Promise<void> {
  const url = req.url();
  if (/^(data|blob|about):/i.test(url)) return req.continue();
  if (req.method() !== "GET") return req.abort("blockedbyclient");
  const at = new URL(url);
  if (at.origin === PAGE_ORIGIN) {
    const html = documents.get(at.pathname);
    if (html !== undefined) return req.respond({ status: 200, headers: { "Content-Type": "text/html; charset=utf-8", "Content-Security-Policy": PAGE_POLICY }, body: html });
    if (!OWN_PICTURE.test(at.pathname)) return req.respond({ status: 404 });
    const res = await who.api(at.pathname);
    return req.respond({
      status: res.status,
      headers: { "Content-Type": res.headers.get("content-type") ?? "application/octet-stream", "Access-Control-Allow-Origin": "*" },
      body: Buffer.from(await res.arrayBuffer()),
    });
  }
  if (!ANSWERED.has(req.resourceType())) return req.abort("blockedbyclient");
  const got = await fromTheWeb(url, { "User-Agent": req.headers()["user-agent"] ?? "" });
  return req.respond({
    status: got.status,
    // Effects read pictures' pixels, which a page may only do when the picture's site allows it.
    headers: { "Content-Type": got.headers["content-type"] ?? "application/octet-stream", "Access-Control-Allow-Origin": "*" },
    body: got.body,
  });
}

/**
 * A page for one drawing. `goto` takes a file: address, as the app's code gives it: the file is read
 * here (it's one this process just wrote) and the page opened as if from the web.
 */
export async function newPage(options?: CreatePageOptions): Promise<Page> {
  const who = ctx();
  const context = await (await getBrowser()).createBrowserContext();
  const page = await context.newPage(options);
  openPages++;
  page.once("close", () => {
    openPages = Math.max(0, openPages - 1);
    closeWhenIdle();
    void context.close().catch(() => undefined);
  });
  const documents = new Map<string, string>();
  await page.setRequestInterception(true);
  page.on("request", (req) => {
    void runIn(who, () => answer(req, who, documents)).catch(() => req.abort("failed").catch(() => undefined));
  });
  const open = page.goto.bind(page);
  page.goto = async (url, o) => {
    if (!url.startsWith("file:")) return open(url, o);
    const at = `/page/${randomBytes(12).toString("hex")}`;
    documents.set(at, await readFile(fileURLToPath(url), "utf8"));
    return open(PAGE_ORIGIN + at, o);
  };
  const resize = page.setViewport.bind(page);
  let big = false;
  page.setViewport = async (v) => {
    const scale = v?.deviceScaleFactor ?? 1;
    if (v && v.width * v.height * scale * scale > MOST_PIXELS) {
      const fits = Math.floor(Math.sqrt(MOST_PIXELS / (v.width * v.height)) * 10) / 10;
      throw new Error(`That picture would be ${Math.round(v.width * scale)} × ${Math.round(v.height * scale)} pixels, more than can be drawn online. ${fits >= 0.1 ? `Try it at a scale of ${Math.min(fits, 4)} or less.` : "Try a smaller layer."}`);
    }
    if (v && !big && v.width * v.height * scale * scale > BIG_PIXELS) {
      big = true;
      const before = bigTurn;
      bigTurn = new Promise((done) => {
        page.once("close", () => done());
        // Chrome stopping takes its pages with it without a word from them.
        page.browser().once("disconnected", () => done());
      });
      await before;
    }
    return resize(v);
  };
  const shim = "globalThis.__name = globalThis.__name || ((fn) => fn);";
  await page.evaluateOnNewDocument(shim);
  await page.evaluate(shim);
  return page;
}

/** As the app's: wait for shaders and effects to be on screen, never past `ms`. */
export async function scriptedDrawingReady(page: Page, ms = 8000): Promise<void> {
  await page.bringToFront().catch(() => undefined);
  await page.evaluate(`Promise.race([(async () => { if (window.BoardShaders) await BoardShaders.ready(); if (window.BoardEffects) await BoardEffects.ready(); })(), new Promise((r) => setTimeout(r, ${ms}))])`);
}
