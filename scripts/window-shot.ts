/**
 * A picture of the desktop app's whole window, as it looks on the system it runs on (Windows'
 * own buttons, or the Mac's traffic lights), with the welcome board open: for the Downloads pages.
 * A throwaway library and settings, never the person's.
 *
 *   npx tsx scripts/window-shot.ts --out shot.png [--app | --exe=<path>] [--size=1600x1000] [--light]
 *
 * Windows: the screen where the window is, copied (it shows on top for that moment). macOS:
 * screencapture of the window (the terminal needs Screen Recording).
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { _electron } from "playwright";

const ROOT = path.resolve(import.meta.dirname, "..");
const WIN = process.platform === "win32";
const NAME = process.env.SCREENSHOTTER_APP_NAME || "Glassine";
const arg = (k: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const OUT = path.resolve(arg("out") ?? process.argv[process.argv.indexOf("--out") + 1] ?? "window.png");
const [W, H] = (arg("size") ?? "1600x1000").split("x").map(Number);
const LIGHT = process.argv.includes("--light");
const GIVEN = arg("exe");
const BUILT = process.argv.includes("--app") || Boolean(GIVEN);
const exe =
  GIVEN ||
  (BUILT
    ? WIN ? path.join(ROOT, "build", "win-x64", NAME, `${NAME}.exe`) : path.join(ROOT, "build", `${NAME}.app`, "Contents", "MacOS", NAME)
    : WIN ? path.join(ROOT, "node_modules", "electron", "dist", "electron.exe") : path.join(ROOT, "node_modules", "electron", "dist", "Electron.app", "Contents", "MacOS", "Electron"));
if (!existsSync(exe)) throw new Error(`${exe} isn't there`);

const tmp = mkdtempSync(path.join(os.tmpdir(), "glassine-window-shot-"));
const LIB = path.join(tmp, "library");
mkdirSync(path.join(LIB, "images"), { recursive: true });
writeFileSync(path.join(tmp, "studio.json"), JSON.stringify({ folder: LIB }));
const ENV: Record<string, string> = {
  SCREENSHOTTER_OUTPUT_DIR: LIB,
  SCREENSHOTTER_STUDIO_FILE: path.join(tmp, "studio.json"),
  SCREENSHOTTER_SEEN_FILE: path.join(tmp, "seen.json"),
  SCREENSHOTTER_STYLE_FILE: path.join(tmp, "style.json"),
  SCREENSHOTTER_CACHE_DIR: path.join(tmp, "cache"),
  SCREENSHOTTER_AGENTMAN_SOCKET: path.join(tmp, "none.sock"),
  SCREENSHOTTER_NO_KEYCHAIN: "1",
  SCREENSHOTTER_NO_ACCOUNT: "1",
  SCREENSHOTTER_NO_SHELL_ENV: "1",
  SCREENSHOTTER_APP_NAME: NAME,
  GLASSINE_USER_DATA: path.join(tmp, "user-data"),
  GLASSINE_LOG_DIR: path.join(tmp, "logs"),
};
Object.assign(process.env, ENV);
const { createWelcomeBoard } = await import("../src/board/welcome.js");
const board = createWelcomeBoard(NAME);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const app = await _electron.launch({ executablePath: exe, args: BUILT ? [] : [path.join(ROOT, "desktop", "main.js")], env: { ...process.env, ...ENV } as Record<string, string> });
try {
  const page = await app.firstWindow();
  for (let i = 0; i < 600 && !/^http:\/\/127\.0\.0\.1:\d+\//.test(page.url()); i++) await sleep(50);
  await page.waitForFunction(() => Boolean((window as unknown as { studio?: unknown }).studio), undefined, { timeout: 60_000 });
  await page.evaluate("globalThis.__name = globalThis.__name || ((f) => f)");
  // Past first-run steps, in the theme asked for, the board open and fitted.
  await page.evaluate(async (light: boolean) => {
    const store = await import("/ui/store.js" as string);
    store.setTheme(light ? "light" : "dark");
    try {
      localStorage.setItem("onboarded", "1");
    } catch {}
  }, LIGHT);
  await app.evaluate(({ BrowserWindow, screen }, { w, h }) => {
    const win = BrowserWindow.getAllWindows()[0];
    const d = screen.getPrimaryDisplay().workArea;
    win.setBounds({ x: d.x + Math.max(0, Math.round((d.width - w) / 2)), y: d.y + Math.max(0, Math.round((d.height - h) / 2)), width: w, height: h });
  }, { w: W, h: H });
  await page.evaluate(async (id: string) => (await import("/ui/board-state.js" as string)).openBoard(id), board.id);
  await page.waitForSelector(".bd-world [data-bid]", { timeout: 20_000 });
  await sleep(2500);
  await page.evaluate(() => (window as unknown as { studio: { command: (n: string) => unknown } }).studio.command("fit"));
  await page.mouse.move(W - 200, H - 40);
  await sleep(2500);
  const bounds = await app.evaluate(({ BrowserWindow, screen }) => {
    const win = BrowserWindow.getAllWindows()[0];
    win.show();
    win.moveTop();
    win.focus();
    return { b: win.getBounds(), k: screen.getDisplayMatching(win.getBounds()).scaleFactor, media: win.getMediaSourceId() };
  });
  await sleep(800);
  if (WIN) {
    const [x, y, w, h] = [bounds.b.x, bounds.b.y, bounds.b.width, bounds.b.height].map((v) => Math.round(v * bounds.k));
    const ps = `Add-Type -AssemblyName System.Drawing; $b = New-Object System.Drawing.Bitmap ${w}, ${h}; $g = [System.Drawing.Graphics]::FromImage($b); $g.CopyFromScreen(${x}, ${y}, 0, 0, $b.Size); $b.Save($env:SHOT, [System.Drawing.Imaging.ImageFormat]::Png)`;
    execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", ps], { stdio: "inherit", env: { ...process.env, SHOT: OUT } });
  } else {
    execFileSync("screencapture", ["-x", "-o", `-l${bounds.media.split(":")[1]}`, OUT], { stdio: "inherit" });
  }
  console.log(`${OUT} (${bounds.b.width} × ${bounds.b.height} at ${bounds.k}x)`);
} finally {
  await app.close().catch(() => undefined);
  rmSync(tmp, { recursive: true, force: true });
}
