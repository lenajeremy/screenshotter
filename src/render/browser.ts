import { existsSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import puppeteer, { type Browser, type CreatePageOptions, type Page } from "puppeteer-core";

const MAC = [
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  "/Applications/Google Chrome Canary.app/Contents/MacOS/Google Chrome Canary",
  "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
  "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
  "/Applications/Arc.app/Contents/MacOS/Arc",
];

/** Windows: each browser where its installer puts it, for everyone or just this person. Edge comes with Windows. */
function windowsCandidates(): string[] {
  const roots = [process.env.ProgramFiles, process.env["ProgramFiles(x86)"], process.env.LOCALAPPDATA].filter(Boolean) as string[];
  const apps = ["Google\\Chrome\\Application\\chrome.exe", "Chromium\\Application\\chrome.exe", "BraveSoftware\\Brave-Browser\\Application\\brave.exe", "Microsoft\\Edge\\Application\\msedge.exe"];
  return apps.flatMap((app) => roots.map((root) => path.win32.join(root, app)));
}

const LINUX = ["/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser", "/snap/bin/chromium", "/usr/bin/microsoft-edge", "/usr/bin/brave-browser"];

function candidates(): string[] {
  if (process.platform === "win32") return windowsCandidates();
  if (process.platform === "darwin") return [...MAC, ...MAC.map((p) => p.replace("/Applications/", `${homedir()}/Applications/`))];
  return LINUX;
}

export function findChrome(): string {
  const configured = process.env.SCREENSHOTTER_CHROME_PATH ?? process.env.CHROME_PATH;
  if (configured) {
    if (!existsSync(configured)) throw new Error(`SCREENSHOTTER_CHROME_PATH points to a missing file: ${configured}`);
    return configured;
  }
  const found = candidates().find((p) => existsSync(p));
  if (!found) {
    throw new Error(
      `No Chromium-based browser found for rendering. Install Google Chrome${process.platform === "win32" ? " or Microsoft Edge" : ""}, or set ` +
        "SCREENSHOTTER_CHROME_PATH to a Chrome/Chromium executable " +
        "(e.g. `npx @puppeteer/browsers install chrome-headless-shell@stable`).",
    );
  }
  return found;
}

let browserPromise: Promise<Browser> | undefined;
let idleTimer: NodeJS.Timeout | undefined;
let openPages = 0;
const IDLE_MS = 5 * 60_000;

/** Close the browser after a few idle minutes, but never while a page is still in use. */
function scheduleIdleClose() {
  if (idleTimer) clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    if (openPages > 0) scheduleIdleClose();
    else void closeBrowser();
  }, IDLE_MS);
  idleTimer.unref();
}

/** A shared headless browser, launched on first use and closed after a few idle minutes. */
export async function getBrowser(): Promise<Browser> {
  scheduleIdleClose();
  if (browserPromise) {
    const b = await browserPromise.catch(() => undefined);
    if (b?.connected) return b;
    openPages = 0;
  }
  browserPromise = puppeteer.launch({
    executablePath: findChrome(),
    headless: true,
    args: [
      "--allow-file-access-from-files",
      "--disable-web-security",
      "--font-render-hinting=none",
      "--force-color-profile=srgb",
      "--hide-scrollbars",
      "--no-first-run",
      "--no-default-browser-check",
      // Start with a generous window size so macOS --headless=new never clamps compositor capture
      // surfaces to Chrome's 800x600 default window (outerWidth ~756px) during wide LOD batches.
      "--window-size=4096,4096",
      // Never throttle or occlude background tabs when multiple renders (LOD, thumbs, exports) share
      // the headless browser — occluded-tab throttling corrupts Page.captureScreenshot tiles on macOS.
      "--disable-backgrounding-occluded-windows",
      "--disable-renderer-backgrounding",
      "--disable-background-timer-throttling",
      // 3D-tilted devices are stacks of composited layers, rendered at 2x. Chrome's default
      // graphics-memory budget can't hold them and silently drops tiles (black screens, missing
      // backgrounds), so give the compositor room.
      "--force-gpu-mem-available-mb=4096",
      // Boards' shaders draw with WebGL: where there's no graphics card to use (a VM, a
      // server), Chrome may fall back to drawing it in software (SwiftShader), which is plenty for stills.
      "--enable-unsafe-swiftshader",
    ],
  });
  return browserPromise;
}

export async function closeBrowser(): Promise<void> {
  const p = browserPromise;
  browserPromise = undefined;
  if (!p) return;
  const b = await p.catch(() => undefined);
  await b?.close().catch(() => undefined);
}

/** Fetching what a page being pictured needs (a web font). Glassine's server has its own, which won't reach its own network. */
export const pageFetch: typeof fetch = (input, init) => fetch(input, init);

let browserLock: Promise<void> = Promise.resolve();

/**
 * Serialize headless Chrome screenshot captures (LOD batches, board thumbnails, exports) so two
 * tabs in the shared browser window never steal focus or occlude each other mid-capture.
 */
export function withBrowserLock<T>(fn: () => Promise<T>): Promise<T> {
  const run = browserLock.then(fn, fn);
  browserLock = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

/**
 * Wait until what a board page draws by script (shaders, effects) is on screen, before a picture of
 * it is taken. A page gets animation frames only while it's the one in front, and the shared browser
 * opens other pages (pictures being resized, another render) at any moment, so the page is brought
 * to the front first, and the wait never runs past `ms`: a frame that never comes delays one picture,
 * never the queue behind it.
 */
export async function scriptedDrawingReady(page: Page, ms = 8000): Promise<void> {
  await page.bringToFront().catch(() => undefined);
  await page.evaluate(`Promise.race([(async () => { if (window.BoardShaders) await BoardShaders.ready(); if (window.BoardEffects) await BoardEffects.ready(); })(), new Promise((r) => setTimeout(r, ${ms}))])`);
}

/**
 * Open a page ready for `page.evaluate` with local functions. Bundlers like esbuild (used by
 * tsx in development) wrap functions in a `__name` helper that doesn't exist in the page.
 */
export async function newPage(options?: CreatePageOptions): Promise<Page> {
  const page = await (await getBrowser()).newPage(options);
  openPages++;
  page.once("close", () => {
    openPages = Math.max(0, openPages - 1);
    scheduleIdleClose();
  });
  const shim = "globalThis.__name = globalThis.__name || ((fn) => fn);";
  await page.evaluateOnNewDocument(shim);
  await page.evaluate(shim);
  return page;
}
