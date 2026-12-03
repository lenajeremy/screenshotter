/**
 * Bringing a website onto a board: the page is opened in a browser of its own, read as it's drawn
 * (web-snapshot.ts), and becomes an artboard of ordinary layers, with its pictures and typefaces
 * copied into the library, so the person (or their agents) can change it like anything else.
 *
 * The browser here is not the engine's usual one: that one draws our own boards with web security
 * off. A website is someone else's code, so it runs with security on, can't read files, and can't
 * reach this Mac's own services or its network, apart from the site asked for (so a site running
 * on localhost can still be brought in).
 */
import { createHash } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";
import path from "node:path";
import puppeteer, { type Browser, type Page } from "puppeteer-core";
import { findChrome } from "../render/browser.js";
import { freeSpot, htmlToNodes, type BoardFont, type Op } from "./core.js";
import { assetDir, changeBoard, createBoard, getBoard } from "./store.js";
import { SETTLE, SNAPSHOT } from "./web-snapshot.js";

/** A cookie to sign in with: the page's own host unless a domain is given. */
export interface ImportCookie {
  name: string;
  value: string;
  domain?: string;
  path?: string;
  secure?: boolean;
  httpOnly?: boolean;
  sameSite?: "Strict" | "Lax" | "None";
}

export interface WebImportOptions {
  url: string;
  /** The window's width the page is read at (its breakpoints follow it). */
  width?: number;
  /** The whole page (the default), or just the first screen. */
  fullPage?: boolean;
  /** For a page behind a sign-in: cookies, as a Cookie header ("a=1; b=2") or one by one. */
  cookies?: string | ImportCookie[];
  /** Headers sent with every request to the page's own origin (never to other sites). */
  headers?: Record<string, string>;
  /** A CSS selector to wait for (shown) before the page is read: a dialog or panel opened by script. */
  waitFor?: string;
  /** Milliseconds to wait once the page has settled, before it's read. */
  wait?: number;
}

export interface WebImportResult {
  board: string;
  artboard: string;
  name: string;
  layers: number;
  pictures: number;
  fonts: number;
  warnings: string[];
  applied?: Op[];
}

type Progress = (fraction: number, step: string) => void;

interface SnapNode {
  tag: string;
  name?: string;
  style?: Record<string, string>;
  attrs?: Record<string, string | null>;
  children?: Array<SnapNode | string>;
  markup?: string;
}

interface Face {
  family: string;
  weight: string;
  style: string;
  unicodeRange: string;
  src: string;
  base: string;
}

interface Snapshot {
  root: SnapNode;
  width: number;
  height: number;
  title: string;
  warnings: string[];
  shots: number;
  faces: Face[];
  unread: string[];
  families: string[];
  count: number;
}

export const IMPORT_WIDTHS = { desktop: 1440, tablet: 834, phone: 390 } as const;

/** What the person typed, as a web address: "example.com" is https://example.com/. */
export function websiteUrl(input: string): URL {
  const t = String(input ?? "").trim();
  if (!t) throw new Error("Type the website's address, like example.com.");
  let u: URL;
  try {
    u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(t) ? t : `https://${t}`);
  } catch {
    throw new Error(`"${t.slice(0, 80)}" isn't a web address. Try one like example.com.`);
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") throw new Error("Only web pages (http or https) can be brought in.");
  return u;
}

/** A host on this Mac or its local network, which a page from elsewhere mustn't reach. */
export function privateHost(host: string): boolean {
  const h = host.replace(/^\[|\]$/g, "").toLowerCase();
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h === "0.0.0.0" || h === "::" || h === "::1") return true;
  const v4 = /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(h);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    return a === 127 || a === 10 || a === 0 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254) || (a === 100 && b >= 64 && b <= 127);
  }
  return /^(fc|fd|fe80)/.test(h) || h.startsWith("::ffff:");
}

const bare = (host: string) => host.replace(/^\[|\]$/g, "").toLowerCase();
const loopback = (host: string) => {
  const h = bare(host);
  return h === "localhost" || h.endsWith(".localhost") || /^127\.\d+\.\d+\.\d+$/.test(h) || h === "::1";
};

/**
 * What a page being read may load. The web, always. This Mac and its network only when the page is
 * there itself: its own host on any port (a storage stand-in or an API beside a site in
 * development), and this Mac's other ports when it runs on this Mac. A page from the web never
 * reaches them.
 */
export function mayReach(page: URL, u: URL): boolean {
  if (!privateHost(u.hostname) || u.origin === page.origin) return true;
  return bare(u.hostname) === bare(page.hostname) || (loopback(page.hostname) && loopback(u.hostname));
}

/** "a=1; b=2", or cookies one by one, as the browser takes them: on the page's own host unless they say. */
export function importCookies(cookies: string | ImportCookie[] | undefined, page: URL): Array<ImportCookie & { domain: string; path: string }> {
  if (!cookies) return [];
  const list: ImportCookie[] =
    typeof cookies === "string"
      ? cookies
          .split(";")
          .map((p) => p.trim())
          .filter((p) => p.includes("="))
          .map((p) => ({ name: p.slice(0, p.indexOf("=")).trim(), value: p.slice(p.indexOf("=") + 1).trim() }))
      : cookies;
  return list.filter((c) => c && c.name).map((c) => ({ ...c, value: String(c.value ?? ""), domain: c.domain || bare(page.hostname), path: c.path || "/" }));
}

const EXT: Record<string, string> = {
  "image/png": "png", "image/jpeg": "jpg", "image/jpg": "jpg", "image/gif": "gif", "image/webp": "webp", "image/avif": "avif", "image/svg+xml": "svg",
  "image/x-icon": "ico", "image/vnd.microsoft.icon": "ico", "font/woff2": "woff2", "font/woff": "woff", "application/font-woff": "woff", "font/ttf": "ttf",
  "font/otf": "otf", "application/x-font-ttf": "ttf", "application/x-font-otf": "otf", "application/font-sfnt": "ttf",
};
const KNOWN = /\.(png|jpe?g|gif|webp|avif|svg|ico|woff2?|ttf|otf)$/i;

/** What a file is by its first bytes (a stored upload served as octet-stream, with no extension). */
export function sniffExt(buf: Buffer): string | undefined {
  const at = (s: string, i = 0) => buf.subarray(i, i + s.length).toString("latin1") === s;
  if (at("\x89PNG")) return "png";
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpg";
  if (at("GIF8")) return "gif";
  if (at("RIFF") && at("WEBP", 8)) return "webp";
  if (at("ftyp", 4) && /^(avif|avis)$/.test(buf.subarray(8, 12).toString("latin1"))) return "avif";
  if (at("wOF2")) return "woff2";
  if (at("wOFF")) return "woff";
  if (at("OTTO")) return "otf";
  if (buf[0] === 0 && buf[1] === 1 && buf[2] === 0 && buf[3] === 0) return "ttf";
  if (buf[0] === 0 && buf[1] === 0 && buf[2] === 1 && buf[3] === 0) return "ico";
  if (/^\s*(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*<svg[\s>]/i.test(buf.subarray(0, 1024).toString("utf8"))) return "svg";
  return undefined;
}

function extOf(url: string, type?: string, buf?: Buffer): string {
  const t = (type ?? "").split(";")[0].trim().toLowerCase();
  if (EXT[t]) return EXT[t];
  const m = KNOWN.exec(new URL(url, "https://x/").pathname);
  return m ? m[1].toLowerCase().replace("jpeg", "jpg") : (buf && sniffExt(buf)) || "bin";
}

/** Keep bytes in the library, by their contents (the same picture once). */
export function saveAsset(buf: Buffer, ext: string): string {
  const hash = createHash("sha1").update(buf).digest("hex").slice(0, 16);
  const out = path.join(assetDir(), `${hash}.${ext}`);
  if (!existsSync(out)) writeFileSync(out, buf);
  return out;
}

const LIMIT = 25 * 1024 * 1024;

type Got = Map<string, { buf: Buffer; type?: string }>;

/** How files are fetched for a page: as its browser would, with its cookies and the headers it was given. */
interface Fetching {
  got: Got;
  page: URL;
  ua: string;
  /** Headers for the page's own origin (see WebImportOptions.headers). */
  headers: Record<string, string>;
  /** The browser's cookies for an address, as a Cookie header. */
  cookie: (url: string) => Promise<string>;
}

/** The Referer a browser sends by default (strict-origin-when-cross-origin). */
function referrer(page: URL, u: URL): string | undefined {
  if (u.origin === page.origin) return page.href;
  if (page.protocol === "https:" && u.protocol === "http:") return undefined;
  return `${page.origin}/`;
}

const ACCEPT = { image: "image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8", font: "*/*", style: "text/css,*/*;q=0.1" };

/**
 * A file the page loaded (kept as it came in), else fetched now as the page's browser would: a plain
 * GET with its cookies for that address, the referrer it sends, an Origin only for fonts (fetched
 * in CORS mode; a signed storage link must not get one), and the given headers on the page's origin.
 */
async function getFile(url: string, f: Fetching, kind: keyof typeof ACCEPT = "image"): Promise<{ buf: Buffer; type?: string } | null> {
  const had = f.got.get(url);
  if (had) return had;
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  try {
    // Redirects followed one at a time, so none leads somewhere the page couldn't go.
    let r: Response | undefined;
    for (let hop = 0; hop < 6; hop++) {
      if (!/^https?:$/.test(u.protocol) || !mayReach(f.page, u)) return null;
      const headers: Record<string, string> = { "User-Agent": f.ua, Accept: ACCEPT[kind] };
      const ref = referrer(f.page, u);
      if (ref) headers.Referer = ref;
      if (kind === "font" && u.origin !== f.page.origin) headers.Origin = f.page.origin;
      if (u.origin === f.page.origin) Object.assign(headers, f.headers);
      const cookie = await f.cookie(u.href).catch(() => "");
      if (cookie) headers.Cookie = cookie;
      r = await fetch(u, { headers, signal: AbortSignal.timeout(15_000), redirect: "manual" });
      const to = r.status >= 300 && r.status < 400 ? r.headers.get("location") : null;
      if (!to) break;
      u = new URL(to, u);
      r = undefined;
    }
    if (!r || !r.ok) return null;
    const len = Number(r.headers.get("content-length") ?? 0);
    if (len > LIMIT) return null;
    const buf = Buffer.from(await r.arrayBuffer());
    return buf.length > LIMIT ? null : { buf, type: r.headers.get("content-type") ?? undefined };
  } catch {
    return null;
  }
}

/** Run jobs a few at a time. */
async function inTurn<T>(items: T[], n: number, job: (item: T, i: number) => Promise<void>) {
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      await job(items[i], i);
    }
  }));
}

const CSS_URL = /url\(\s*(['"]?)([^'")]+)\1\s*\)/g;

/** Does a @font-face unicode-range overlap any of the given Unicode code points? */
export function rangeCoversCodePoints(range: string, codes: Set<number>): boolean {
  if (!range.trim()) return true;
  if (!codes.size) return false;
  for (const part of range.split(",")) {
    const m = /U\+([0-9A-F?]+)(?:-([0-9A-F]+))?/i.exec(part.trim());
    if (!m) continue;
    const lo = parseInt(m[1].replace(/\?/g, "0"), 16);
    const hi = m[2] ? parseInt(m[2], 16) : parseInt(m[1].replace(/\?/g, "F"), 16);
    for (const cp of codes) if (cp >= lo && cp <= hi) return true;
  }
  return false;
}

/** A typeface's ranges: does it hold Latin letters (A, or the accented ones)? Faces for other scripts stay behind unless used. */
export function forLatin(range: string): boolean {
  if (!range.trim()) return true;
  for (const part of range.split(",")) {
    const m = /U\+([0-9A-F?]+)(?:-([0-9A-F]+))?/i.exec(part.trim());
    if (!m) continue;
    const lo = parseInt(m[1].replace(/\?/g, "0"), 16);
    const hi = m[2] ? parseInt(m[2], 16) : parseInt(m[1].replace(/\?/g, "F"), 16);
    if ((lo <= 0x41 && hi >= 0x41) || (lo <= 0x100 && hi >= 0x100)) return true;
  }
  return false;
}

/** @font-face rules in a stylesheet's text (one the page couldn't read itself), and the sheets it @imports. */
function facesIn(css: string, base: string): { faces: Face[]; imports: string[] } {
  const faces: Face[] = [];
  for (const m of css.matchAll(/@font-face\s*{([^}]*)}/gi)) {
    const get = (p: string) => new RegExp(`(?:^|[;{\\s])${p}\\s*:\\s*([^;]+)`, "i").exec(m[1])?.[1].trim() ?? "";
    faces.push({ family: get("font-family").replace(/^["']|["']$/g, ""), weight: get("font-weight"), style: get("font-style"), unicodeRange: get("unicode-range"), src: get("src"), base });
  }
  const imports = [...css.matchAll(/@import\s+(?:url\(\s*)?['"]?([^'")\s;]+)/gi)]
    .map((m) => {
      try {
        return new URL(m[1], base).href;
      } catch {
        return null;
      }
    })
    .filter((u): u is string => Boolean(u));
  return { faces, imports };
}

/** The best file a face offers: woff2, then woff, then the rest. */
function bestSrc(face: Face): string | null {
  const all = [...face.src.matchAll(/url\(\s*(['"]?)([^'")]+)\1\s*\)\s*(?:format\(\s*['"]?([\w-]+)['"]?\s*\))?/g)].map((m) => ({ url: m[2], format: (m[3] ?? "").toLowerCase() }));
  if (!all.length) return null;
  const rank = (f: { url: string; format: string }) => {
    const k = f.format || (/\.woff2(\?|$)/i.test(f.url) ? "woff2" : /\.woff(\?|$)/i.test(f.url) ? "woff" : "");
    return ({ woff2: 0, woff: 1, truetype: 2, opentype: 3 } as Record<string, number>)[k] ?? 4;
  };
  const pick = all.sort((a, b) => rank(a) - rank(b))[0].url;
  if (/^data:/i.test(pick)) return pick;
  try {
    return new URL(pick, face.base).href;
  } catch {
    return null;
  }
}

const escText = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const escAttr = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
/** Colours as people write them: rgb(255, 255, 255) is #ffffff, and a solid rgba() is too. */
const hexColours = (v: string) =>
  v.replace(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*(1|0?\.\d+))?\)/g, (m, r: string, g: string, b: string, a?: string) =>
    a !== undefined && a !== "1" ? m : `#${[r, g, b].map((x) => Number(x).toString(16).padStart(2, "0")).join("")}`,
  );
const styleText = (style: Record<string, string> = {}) =>
  Object.entries(style)
    .filter(([, v]) => v !== undefined && v !== null && v !== "")
    .map(([k, v]) => `${k}:${hexColours(v)}`)
    .join(";");

/** A wrapper that does nothing (no box, no paint, one child) is left out, so the layers stay shallow. */
function unwrap(n: SnapNode): SnapNode {
  for (;;) {
    const kids = n.children ?? [];
    if (n.tag !== "div" || kids.length !== 1 || typeof kids[0] === "string" || Object.keys(n.style ?? {}).length || n.attrs) return n;
    const only = kids[0] as SnapNode;
    if (only.tag !== "div" && only.tag !== "a") return n;
    if (!only.name && n.name) only.name = n.name;
    n = only;
  }
}

function toHtml(n: SnapNode | string): string {
  if (typeof n === "string") return escText(n);
  if (n.tag === "svg") {
    const style = styleText(n.style);
    return (n.markup ?? "").replace(/^<svg\b([^>]*?)\sstyle="([^"]*)"/, (_m, before: string, own: string) => `<svg${before} style="${escAttr(own)};${escAttr(style)}"${n.name ? ` data-name="${escAttr(n.name)}"` : ""}`);
  }
  const attrs = Object.entries(n.attrs ?? {})
    .filter(([, v]) => v !== null && v !== undefined)
    .map(([k, v]) => (v === "" && /^(muted|loop|autoplay|playsinline)$/.test(k) ? ` ${k}` : v ? ` ${k}="${escAttr(String(v))}"` : ""))
    .join("");
  const named = n.name ? ` data-name="${escAttr(n.name)}"` : "";
  const style = styleText(n.style);
  const open = `<${n.tag}${named}${attrs}${style ? ` style="${escAttr(style)}"` : ""}>`;
  if (n.tag === "img" || n.tag === "br") return open;
  return `${open}${(n.children ?? []).map((c) => toHtml(typeof c === "string" ? c : unwrap(c))).join("")}</${n.tag}>`;
}

function walkTree(n: SnapNode, fn: (n: SnapNode) => void) {
  fn(n);
  for (const c of n.children ?? []) if (typeof c !== "string") walkTree(c, fn);
}

async function launch(): Promise<Browser> {
  return puppeteer.launch({
    executablePath: findChrome(),
    headless: true,
    args: ["--no-first-run", "--no-default-browser-check", "--hide-scrollbars", "--force-color-profile=srgb", "--font-render-hinting=none", "--mute-audio"],
  });
}

/** Read a website as it's drawn at `width`, with its pictures and typefaces brought into the library. */
export async function snapshotWebsite(opts: WebImportOptions, progress: Progress = () => undefined): Promise<{ html: string; title: string; width: number; height: number; fonts: BoardFont[]; pictures: number; warnings: string[] }> {
  const url = websiteUrl(opts.url);
  const width = Math.round(Math.min(2560, Math.max(320, opts.width ?? IMPORT_WIDTHS.desktop)));
  const fullPage = opts.fullPage !== false;
  const warnings: string[] = [];
  progress(0.03, `Opening ${url.hostname}`);
  const browser = await launch();
  try {
    const context = await browser.createBrowserContext();
    const page: Page = await context.newPage();
    const ua = (await browser.userAgent()).replace(/HeadlessChrome/g, "Chrome");
    await page.setUserAgent(ua);
    await page.setViewport({ width, height: width >= 1024 ? 900 : width >= 700 ? 1112 : 844, deviceScaleFactor: 1, isMobile: width < 700, hasTouch: width < 700 });
    // Signed in, when it's behind a sign-in: its cookies in the browser, its headers on its own origin.
    const cookies = importCookies(opts.cookies, url);
    if (cookies.length) await context.setCookie(...cookies);
    const extra = Object.fromEntries(Object.entries(opts.headers ?? {}).filter(([k, v]) => k && typeof v === "string" && !/^(host|content-length|connection)$/i.test(k)).map(([k, v]) => [k.toLowerCase(), v]));
    // Only the web, and nothing on this Mac or its network but what the site is on (see mayReach).
    await page.setRequestInterception(true);
    page.on("request", (req) => {
      let u: URL;
      try {
        u = new URL(req.url());
      } catch {
        return void req.abort().catch(() => undefined);
      }
      if (u.protocol === "data:" || u.protocol === "blob:") return void req.continue().catch(() => undefined);
      if (!/^https?:$/.test(u.protocol) || !mayReach(url, u)) return void req.abort().catch(() => undefined);
      if (u.origin === url.origin && Object.keys(extra).length) return void req.continue({ headers: { ...req.headers(), ...extra } }).catch(() => undefined);
      req.continue().catch(() => undefined);
    });
    // Pictures, typefaces and stylesheets as the page loads them, so they aren't fetched twice (by
    // the address the page asked for, too, when it was sent on elsewhere).
    const got: Got = new Map();
    page.on("response", (res) => {
      const kind = res.request().resourceType();
      if (kind !== "image" && kind !== "font" && kind !== "stylesheet") return;
      res.buffer().then(
        (buf) => {
          if (buf.length > LIMIT) return;
          const file = { buf, type: res.headers()["content-type"] };
          for (const u of [res.url(), ...res.request().redirectChain().map((q) => q.url())]) got.set(u, file);
        },
        () => undefined,
      );
    });
    const cdp = await page.createCDPSession();
    const fetching: Fetching = {
      got,
      page: url,
      ua,
      headers: extra,
      cookie: async (u) => {
        const { cookies: jar } = (await cdp.send("Network.getCookies", { urls: [u] })) as { cookies: Array<{ name: string; value: string }> };
        return jar.map((c) => `${c.name}=${c.value}`).join("; ");
      },
    };
    let answer;
    try {
      answer = await page.goto(url.href, { waitUntil: "networkidle2", timeout: 45_000 });
    } catch (e) {
      // Some sites never go quiet: what's there after the wait is what's taken.
      if (!/timeout/i.test(String(e))) throw new Error(`Couldn't open ${url.hostname}: ${(e as Error).message.replace(/^net::/, "")}`);
    }
    if (answer && answer.status() >= 400) throw new Error(`${url.hostname} answered ${answer.status()}${answer.status() === 401 || answer.status() === 403 ? (cookies.length || Object.keys(extra).length ? ": the cookies or headers given didn't let it in" : ": it may be behind a sign-in (give it cookies or headers), or not let browsers like this one in") : ""}.`);
    // A state the page opens by script (a dialog, a side panel): read once it's there.
    if (opts.waitFor) {
      progress(0.2, `Waiting for ${opts.waitFor.slice(0, 60)}`);
      const bad = await page.evaluate((s: string) => { try { document.querySelector(s); return ""; } catch (e) { return String((e as Error).message); } }, opts.waitFor);
      if (bad) throw new Error(`waitFor "${opts.waitFor}" isn't a CSS selector: ${bad}`);
      const shown = await page.waitForSelector(opts.waitFor, { visible: true, timeout: 30_000 }).catch(() => null);
      if (!shown) throw new Error(`Waited 30 seconds for "${opts.waitFor}" on ${url.hostname} and it never showed, so nothing was brought in.`);
    }
    progress(0.3, "Scrolling through it");
    // Down the page and back, so pictures and sections that wait to be scrolled to are drawn.
    const settled = (await page.evaluate(`${SETTLE}(${JSON.stringify({ maxHeight: 16000 })})`).catch(() => null)) as { settled?: number } | null;
    if (process.env.SCREENSHOTTER_DEBUG) console.error("settle", settled);
    await page.waitForNetworkIdle({ idleTime: 500, timeout: 10_000 }).catch(() => undefined);
    await page.evaluate("document.fonts.ready.then(() => true)").catch(() => undefined);
    if (opts.wait && opts.wait > 0) await new Promise((ok) => setTimeout(ok, Math.min(30_000, opts.wait!)));
    progress(0.5, "Reading the layout");
    const snap = (await page.evaluate(`${SNAPSHOT}(${JSON.stringify({ fullPage, maxNodes: 6000, maxHeight: 16000 })})`)) as Snapshot;
    warnings.push(...snap.warnings.map((w) => (w === "consent" ? "Its cookie banner was left out." : w)));

    // What can't be layers (a <canvas>, an iframe, a native control): a picture of itself.
    // Each taken on its own: everything else on the page hidden, so nothing over it (a header, a
    // cookie banner, the page's own words) gets into its picture.
    const shots = new Map<string, string>();
    if (snap.shots) {
      await page.evaluate(`(() => {
        const s = document.createElement("style");
        s.textContent = "html.ss-iso, html.ss-iso body { background: transparent !important; } html.ss-iso body * { visibility: hidden !important; } html.ss-iso [data-ss-now], html.ss-iso [data-ss-now] * { visibility: visible !important; }";
        document.head.appendChild(s);
        document.documentElement.classList.add("ss-iso");
        // The looks SETTLE pinned on are inline and would show through: hidden like the rest.
        (window.__ssSettled || []).forEach((p) => p[0].style && p[0].style.removeProperty("visibility"));
      })()`);
      for (let i = 0; i < snap.shots; i++) {
        const el = await page.$(`[data-ss-shot="${i}"]`);
        try {
          await page.evaluate(`(async () => {
            document.querySelectorAll("[data-ss-now]").forEach((e) => e.removeAttribute("data-ss-now"));
            const e = document.querySelector('[data-ss-shot="${i}"]');
            if (!e) return;
            e.setAttribute("data-ss-now", "");
            // A film is pictured as a visitor is left with it: at its end, unless it loops.
            if (e.tagName === "VIDEO" && isFinite(e.duration) && e.duration > 0) {
              e.pause();
              const at = e.loop ? Math.min(e.currentTime || e.duration / 2, e.duration) : Math.max(0, e.duration - 0.05);
              if (Math.abs(e.currentTime - at) > 0.02) {
                e.currentTime = at;
                await new Promise((ok) => { e.addEventListener("seeked", ok, { once: true }); setTimeout(ok, 3000); });
              }
              await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
            }
          })()`);
          const buf = el ? Buffer.from(await el.screenshot({ type: "png", omitBackground: true })) : null;
          if (buf) shots.set(`shot:${i}`, saveAsset(buf, "png"));
        } catch {
          // Off the page, or not drawn: it's left empty.
        }
      }
      await page.evaluate(`document.documentElement.classList.remove("ss-iso")`);
    }

    // Pictures: into the library, so the board has them for good.
    progress(0.6, "Copying pictures");
    const urls = new Set<string>();
    walkTree(snap.root, (n) => {
      for (const k of ["src", "poster"]) {
        const v = n.attrs?.[k];
        if (v && /^https?:/.test(v) && !(n.tag === "video" && k === "src")) urls.add(v);
      }
      for (const v of Object.values(n.style ?? {})) for (const m of v.matchAll(CSS_URL)) if (/^https?:/.test(m[2])) urls.add(m[2]);
    });
    const local = new Map<string, string>();
    const localMaskData = new Map<string, string>();
    const MASK_MIME: Record<string, string> = { svg: "image/svg+xml", png: "image/png", webp: "image/webp", gif: "image/gif", jpg: "image/jpeg", avif: "image/avif" };
    const list = [...urls].slice(0, 600);
    let done = 0;
    await inTurn(list, 8, async (u) => {
      const f = await getFile(u, fetching, "image");
      if (f) {
        const ext = extOf(u, f.type, f.buf);
        local.set(u, saveAsset(f.buf, ext));
        if (MASK_MIME[ext] && f.buf.length <= 64 * 1024) localMaskData.set(u, `data:${MASK_MIME[ext]};base64,${f.buf.toString("base64")}`);
      }
      progress(0.6 + 0.25 * (++done / list.length), `Copying pictures (${done} of ${list.length})`);
    });
    const missed = list.length - local.size;
    if (missed) warnings.push(`${missed} picture${missed === 1 ? "" : "s"} couldn't be copied, so ${missed === 1 ? "it stays" : "they stay"} linked to the site.`);
    walkTree(snap.root, (n) => {
      if (n.attrs?.src) n.attrs.src = shots.get(n.attrs.src) ?? local.get(n.attrs.src) ?? (n.attrs.src.startsWith("shot:") ? "" : n.attrs.src);
      if (n.attrs?.poster) n.attrs.poster = shots.get(n.attrs.poster) ?? local.get(n.attrs.poster) ?? (n.attrs.poster.startsWith("shot:") ? "" : n.attrs.poster);
      if (n.attrs && n.tag === "img" && !n.attrs.src) n.attrs.src = null;
      for (const [k, v] of Object.entries(n.style ?? {})) {
        if (!v.includes("url(")) continue;
        const isMask = k === "mask-image" || k === "-webkit-mask-image";
        n.style![k] = v.replace(CSS_URL, (m, _q, u: string) => {
          if (isMask && localMaskData.has(u)) return `url("${localMaskData.get(u)}")`;
          return local.has(u) ? `url("${local.get(u)}")` : m;
        });
      }
    });

    // Typefaces the page uses, from its own stylesheets and the ones it loads from elsewhere.
    progress(0.86, "Copying fonts");
    const faces = [...snap.faces];
    const sheets = [...new Set(snap.unread)];
    for (let i = 0; i < sheets.length && i < 40; i++) {
      const f = await getFile(sheets[i], fetching, "style");
      if (!f) continue;
      const found = facesIn(f.buf.toString("utf8"), sheets[i]);
      faces.push(...found.faces);
      for (const imp of found.imports) if (!sheets.includes(imp)) sheets.push(imp);
    }
    const used = new Set(snap.families.map((f) => f.toLowerCase()));
    const nonAscii = new Set<number>();
    walkTree(snap.root, (n) => {
      for (const c of n.children ?? []) {
        if (typeof c !== "string") continue;
        for (const ch of c) {
          const cp = ch.codePointAt(0)!;
          if (cp > 0x7f) nonAscii.add(cp);
        }
      }
    });
    const fonts: BoardFont[] = [];
    const seen = new Set<string>();
    for (const face of faces) {
      if (!face.family || !used.has(face.family.toLowerCase())) continue;
      if (!forLatin(face.unicodeRange) && !rangeCoversCodePoints(face.unicodeRange, nonAscii)) continue;
      const key = [face.family.toLowerCase(), face.weight, face.style, face.unicodeRange].join("|");
      if (seen.has(key) || fonts.length >= 48) continue;
      seen.add(key);
      const src = bestSrc(face);
      if (!src) continue;
      let file: string | undefined;
      if (/^data:/i.test(src)) {
        const m = /^data:([^;,]+)?(;base64)?,(.*)$/i.exec(src);
        if (m) {
          try {
            const raw = m[2] ? m[3].replace(/\s+/g, "") : decodeURIComponent(m[3]);
            const buf = Buffer.from(raw, m[2] ? "base64" : "utf8");
            const ext = extOf("", m[1], buf);
            file = saveAsset(buf, ext === "bin" ? "woff2" : ext);
          } catch {
            // Malformed data URI: skip this face.
          }
        }
      } else {
        const got2 = await getFile(src, fetching, "font");
        if (got2) file = saveAsset(got2.buf, extOf(src, got2.type, got2.buf));
      }
      if (file) fonts.push({ family: face.family, ...(face.weight && face.weight !== "normal" ? { weight: face.weight } : {}), ...(face.style && face.style !== "normal" ? { style: face.style } : {}), ...(face.unicodeRange ? { unicodeRange: face.unicodeRange } : {}), src: file });
    }
    const html = toHtml(unwrap(snap.root));
    return { html, title: snap.title, width: snap.width, height: snap.height, fonts, pictures: local.size + shots.size, warnings };
  } finally {
    await browser.close().catch(() => undefined);
  }
}

/**
 * Bring a website onto a board, as a new artboard beside the others (or onto a new board named
 * after the site, with `board` left out). One step to undo.
 */
export async function importWebsite(boardId: string | null | undefined, opts: WebImportOptions & { page?: string }, by: "agent" | "studio", progress: Progress = () => undefined): Promise<WebImportResult> {
  const snap = await snapshotWebsite(opts, progress);
  progress(0.95, "Making the layers");
  const host = websiteUrl(opts.url).hostname.replace(/^www\./, "");
  const id = boardId || createBoard(snap.title || host, by).id;
  const board = getBoard(id);
  const pid = opts.page && board.pages.some((p) => p.id === opts.page) ? opts.page : board.pages[0].id;
  const got = htmlToNodes(snap.html, { wholeSvg: true });
  if (!got.roots.length) throw new Error(`${host} had nothing to draw.`);
  const root = got.roots[0];
  const spot = freeSpot(board, pid, snap.width);
  const rs = got.nodes[root].style;
  rs.left = `${Math.round(spot.left)}px`;
  rs.top = `${Math.round(spot.top)}px`;
  delete rs.position;
  got.nodes[root].name = (snap.title || host).slice(0, 60);
  for (const r of got.roots) got.nodes[r].parent = null;
  const have = new Set((board.fonts ?? []).map((f) => [f.family.toLowerCase(), f.weight ?? "", f.style ?? "", f.unicodeRange ?? ""].join("|")));
  const ops: Op[] = [
    ...snap.fonts.filter((f) => !have.has([f.family.toLowerCase(), f.weight ?? "", f.style ?? "", f.unicodeRange ?? ""].join("|"))).map((font) => ({ op: "font" as const, font })),
    { op: "add", nodes: got.nodes, ids: [root], parent: null, page: pid },
  ];
  const changed = changeBoard(id, ops, by);
  progress(1, "Done");
  return { board: id, artboard: root, name: got.nodes[root].name, layers: Object.keys(got.nodes).length, pictures: snap.pictures, fonts: snap.fonts.length, warnings: [...snap.warnings, ...got.warnings].slice(0, 12), applied: changed.applied };
}
