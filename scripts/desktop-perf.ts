/**
 * What the desktop app itself costs, on the system it runs on (macOS or Windows), as people get it:
 * how long it takes to start (to the Studio, ready), to open a heavy board (16 artboards, ~3,500
 * layers), the engine's picture work (thumbnails and the canvas's smaller copies: sips on a Mac,
 * the headless browser on Windows), exporting artboards, and the memory the app's processes take.
 * The canvas's own smoothness is scripts/canvas-bench.ts's.
 *
 *   npx tsx scripts/desktop-perf.ts                 the app from this checkout
 *   npx tsx scripts/desktop-perf.ts --app           the built one (as desktop-check: build/<name>.app or build/win-x64/<name>/<name>.exe)
 *   npx tsx scripts/desktop-perf.ts --out f.json    saves the numbers
 *
 * A throwaway library, settings and keys: never the person's.
 */
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { _electron, type ElectronApplication, type Page } from "playwright";

const ROOT = path.resolve(import.meta.dirname, "..");
const WIN = process.platform === "win32";
const NAME = process.env.SCREENSHOTTER_APP_NAME || "Glassine";
const BUILT = process.argv.includes("--app");
const OUT = process.argv[process.argv.indexOf("--out") + 1] && process.argv.includes("--out") ? process.argv[process.argv.indexOf("--out") + 1] : "";
const exe = BUILT
  ? WIN ? path.join(ROOT, "build", "win-x64", NAME, `${NAME}.exe`) : path.join(ROOT, "build", `${NAME}.app`, "Contents", "MacOS", NAME)
  : WIN ? path.join(ROOT, "node_modules", "electron", "dist", "electron.exe") : path.join(ROOT, "node_modules", "electron", "dist", "Electron.app", "Contents", "MacOS", "Electron");
const appArgs = BUILT ? [] : [path.join(ROOT, "desktop", "main.js")];
if (!existsSync(exe)) throw new Error(`${exe} isn't there`);

const tmp = mkdtempSync(path.join(os.tmpdir(), "glassine-desktop-perf-"));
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
  SCREENSHOTTER_APP_NAME: "Glassine Perf",
  GLASSINE_USER_DATA: path.join(tmp, "user-data"),
  GLASSINE_LOG_DIR: path.join(tmp, "logs"),
  GLASSINE_BACKGROUND: "1",
};
Object.assign(process.env, ENV);
const boards = await import("../src/board/store.js");
const core = await import("../src/board/core.js");
const { A, desktop, phone, photo } = await import("./bench-designs.js");

// Pictures: 6 for the board, 24 big photo-like ones for thumbnails and 12 for the canvas's copies,
// all different (so nothing is cached), in the library where the engine serves them from.
const PICS = path.join(LIB, "images");
for (let i = 0; i < 6; i++) {
  photo(path.join(PICS, `board-${i}.png`), 1200, 800, i + 1);
  photo(path.join(PICS, `avatar-${i}.png`), 160, 160, i + 11);
}
A.photos = [0, 1, 2, 3, 4, 5].map((i) => path.join(PICS, `board-${i}.png`));
A.avatars = [0, 1, 2, 3, 4, 5].map((i) => path.join(PICS, `avatar-${i}.png`));
A.clip = path.join(LIB, "clip.mp4");
copyFileSync(path.join(ROOT, "scripts", "fixtures", "clip.mp4"), A.clip);
const thumbs = Array.from({ length: 24 }, (_, i) => path.join(PICS, `thumb-${i}.png`));
const mips = Array.from({ length: 12 }, (_, i) => path.join(PICS, `mip-${i}.png`));
thumbs.forEach((f, i) => photo(f, 2400, 1600, 100 + i));
mips.forEach((f, i) => photo(f, 3000, 2000, 200 + i));

const heavy = boards.createBoard("Perf · screens", "studio");
// As the canvas benchmark lays them out: 6 desktop pages in a row, 10 phone screens under them.
for (let k = 0; k < 16; k++) {
  const html = k < 6 ? desktop(k, { x: k * 1640, y: 0 }) : phone(k - 6, { x: (k - 6) * 490, y: 5600 });
  boards.changeBoard(heavy.id, core.addHtmlOps(html, null, { page: heavy.pages[0].id }).ops, "studio");
}
const layers = Object.keys(boards.getBoard(heavy.id).nodes).length;
const artboards = boards.getBoard(heavy.id).pages[0].children.slice(0, 4);

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
const round = (n: number) => Math.round(n);

async function launch(): Promise<{ app: ElectronApplication; page: Page; ms: number }> {
  const t0 = performance.now();
  const app = await _electron.launch({ executablePath: exe, args: appArgs, env: { ...process.env, ...ENV } as Record<string, string> });
  const page = await app.firstWindow();
  for (let i = 0; i < 600 && !/^http:\/\/127\.0\.0\.1:\d+\//.test(page.url()); i++) await sleep(25);
  await page.waitForFunction(() => Boolean((window as unknown as { studio?: unknown }).studio && document.querySelector("#root")?.children.length), undefined, { timeout: 60_000 });
  const ms = performance.now() - t0;
  await page.evaluate("globalThis.__name = globalThis.__name || ((f) => f)");
  return { app, page, ms };
}

/** Memory of the app and everything it started (the engine, its headless browser), in MB. */
function memoryOf(rootPid: number): { total: number; processes: number } {
  const rows: Array<{ pid: number; ppid: number; kb: number }> = [];
  if (WIN) {
    const out = execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", 'Get-CimInstance Win32_Process | ForEach-Object { "$($_.ProcessId) $($_.ParentProcessId) $([math]::Round($_.WorkingSetSize / 1024))" }'], { encoding: "utf8" });
    for (const l of out.split(/\r?\n/)) {
      const m = /^(\d+) (\d+) (\d+)$/.exec(l.trim());
      if (m) rows.push({ pid: +m[1], ppid: +m[2], kb: +m[3] });
    }
  } else {
    for (const l of execFileSync("ps", ["-axo", "pid=,ppid=,rss="], { encoding: "utf8" }).split("\n")) {
      const m = /^\s*(\d+)\s+(\d+)\s+(\d+)/.exec(l);
      if (m) rows.push({ pid: +m[1], ppid: +m[2], kb: +m[3] });
    }
  }
  const mine = new Set([rootPid]);
  for (let grew = true; grew; ) {
    grew = false;
    for (const r of rows) if (!mine.has(r.pid) && mine.has(r.ppid)) (mine.add(r.pid), (grew = true));
  }
  const kb = rows.filter((r) => mine.has(r.pid)).reduce((n, r) => n + r.kb, 0);
  return { total: round(kb / 1024), processes: mine.size };
}

const results: Record<string, unknown> = { system: `${process.platform} ${os.release()} ${process.arch}`, cpus: `${os.cpus().length} × ${os.cpus()[0]?.model?.trim()}`, memoryGB: round(os.totalmem() / 2 ** 30), built: BUILT, layers };
const say = (k: string, v: unknown, unit = "") => {
  results[k] = v;
  console.log(`${k.padEnd(34)} ${typeof v === "number" ? `${v}${unit}` : JSON.stringify(v)}`);
};

console.log(`${NAME} on ${results.system}, ${results.cpus}, ${results.memoryGB} GB\n`);
try {
  // Start-up: three launches, each to a Studio ready to use (the first pays for a cold disk cache).
  const starts: number[] = [];
  for (let i = 0; i < 3; i++) {
    const { app, ms } = await launch();
    starts.push(round(ms));
    await app.close();
    await sleep(1500);
  }
  say("start to Studio, first (ms)", starts[0]);
  say("start to Studio, median (ms)", median(starts));

  const { app, page } = await launch();
  const pid = app.process().pid!;
  await sleep(3000);
  say("memory at Home (MB, all processes)", memoryOf(pid).total);

  // A heavy board: open to drawn.
  const open = await page.evaluate(async (id: string) => {
    const t0 = performance.now();
    await (await import("/ui/board-state.js" as string)).openBoard(id);
    const deadline = performance.now() + 30_000;
    let last = -1;
    let still = 0;
    while (performance.now() < deadline) {
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      const n = document.querySelectorAll(".bd-world [data-bid]").length;
      if (n > 0 && n === last) {
        if (++still >= 10) break;
      } else still = 0;
      last = n;
    }
    return { ms: performance.now() - t0, drawn: last };
  }, heavy.id);
  say(`open a ${layers}-layer board (ms)`, round(open.ms));
  await sleep(4000);
  const mem = memoryOf(pid);
  say("memory with it open (MB, all processes)", mem.total);
  say("processes", mem.processes);

  // Thumbnails: one at a time, then 24 at once (a grid of pictures opening), then again (cached).
  const thumb = (files: string[], parallel: boolean) =>
    page.evaluate(
      async ({ files, parallel }) => {
        const one = async (f: string) => {
          const t = performance.now();
          const r = await fetch(`/thumb?path=${encodeURIComponent(f)}&w=360`);
          if (!r.ok || r.headers.get("content-type") !== "image/jpeg") throw new Error(`thumbnail ${r.status} ${r.headers.get("content-type")}`);
          await r.arrayBuffer();
          return performance.now() - t;
        };
        const t0 = performance.now();
        const each = parallel ? await Promise.all(files.map(one)) : await (async () => { const out: number[] = []; for (const f of files) out.push(await one(f)); return out; })();
        return { total: performance.now() - t0, each };
      },
      { files, parallel },
    );
  const seq = await thumb(thumbs.slice(0, 8), false);
  say("thumbnail, one at a time (ms each)", round(median(seq.each)));
  const par = await thumb(thumbs.slice(8), true);
  say("16 thumbnails at once (ms in all)", round(par.total));
  const cached = await thumb(thumbs.slice(8), true);
  say("16 thumbnails again, cached (ms)", round(cached.total));

  // The canvas's smaller copies of big pictures (3000 × 2000 to 512).
  const mipTimes = await page.evaluate(async (files: string[]) => {
    const t0 = performance.now();
    await Promise.all(files.map(async (f) => (await fetch(`/file?path=${encodeURIComponent(f)}&w=512`)).arrayBuffer()));
    return performance.now() - t0;
  }, mips);
  say("12 canvas copies at once (ms in all)", round(mipTimes));

  // Exporting four artboards at 2x.
  const exp = await page.evaluate(
    async ({ id, nodes }) => {
      const { api } = await import("/ui/store.js" as string);
      const t0 = performance.now();
      const r = await api("/api/board/export", { id, nodes, scale: 2, format: "png" });
      return { ms: performance.now() - t0, files: r.files.length };
    },
    { id: heavy.id, nodes: artboards },
  );
  say(`export ${exp.files} artboards at 2x (ms)`, round(exp.ms));
  say("memory after all that (MB)", memoryOf(pid).total);

  await app.close();
} finally {
  if (OUT) {
    mkdirSync(path.dirname(path.resolve(OUT)), { recursive: true });
    writeFileSync(OUT, JSON.stringify({ at: new Date().toISOString(), ...results }, null, 2) + "\n");
    console.log(`\nsaved ${OUT}`);
  }
  rmSync(tmp, { recursive: true, force: true });
}
