/**
 * The zoomed-out pictures of artboards (board/lod.ts), made directly and their errors shown: for
 * finding out why they aren't made somewhere (a system, a browser), without the Studio around them.
 *
 *   npx tsx scripts/lod-probe.ts
 */
import { copyFileSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { chromium } from "playwright";

const ROOT = path.resolve(import.meta.dirname, "..");
const tmp = mkdtempSync(path.join(os.tmpdir(), "glassine-lod-probe-"));
const LIB = path.join(tmp, "library");
mkdirSync(path.join(LIB, "images"), { recursive: true });
Object.assign(process.env, {
  SCREENSHOTTER_OUTPUT_DIR: LIB,
  SCREENSHOTTER_STUDIO_FILE: path.join(tmp, "studio.json"),
  SCREENSHOTTER_CACHE_DIR: path.join(tmp, "cache"),
  SCREENSHOTTER_NO_KEYCHAIN: "1",
  SCREENSHOTTER_NO_ACCOUNT: "1",
  ...(process.env.SCREENSHOTTER_CHROME_PATH ? {} : { SCREENSHOTTER_CHROME_PATH: chromium.executablePath() }),
});
writeFileSync(path.join(tmp, "studio.json"), JSON.stringify({ folder: LIB }));
const boards = await import("../src/board/store.js");
const core = await import("../src/board/core.js");
const { A, desktop, phone, photo } = await import("./bench-designs.js");
const { warmLodBatch, cachedLodFile } = await import("../src/board/lod.js");
const { closeBrowser, findChrome } = await import("../src/render/browser.js");
for (let i = 0; i < 6; i++) {
  photo(path.join(LIB, "images", `p-${i}.png`), 600, 400, i + 1);
  photo(path.join(LIB, "images", `a-${i}.png`), 80, 80, i + 9);
}
A.photos = [0, 1, 2, 3, 4, 5].map((i) => path.join(LIB, "images", `p-${i}.png`));
A.avatars = [0, 1, 2, 3, 4, 5].map((i) => path.join(LIB, "images", `a-${i}.png`));
A.clip = path.join(LIB, "clip.mp4");
copyFileSync(path.join(ROOT, "scripts", "fixtures", "clip.mp4"), A.clip);

const b = boards.createBoard("LOD probe", "studio");
boards.changeBoard(b.id, core.addHtmlOps(`<div data-name="Plain" style="left:0;top:0;width:390px;height:300px;background:#f6f5f2;padding:20px"><h1 style="margin:0">Plain</h1></div>`, null, { page: b.pages[0].id }).ops, "studio");
boards.changeBoard(b.id, core.addHtmlOps(phone(1, { x: 500, y: 0 }), null, { page: b.pages[0].id }).ops, "studio");
boards.changeBoard(b.id, core.addHtmlOps(desktop(2, { x: 1000, y: 0 }), null, { page: b.pages[0].id }).ops, "studio");
const roots = boards.getBoard(b.id).pages[0].children;
console.log(`browser: ${findChrome()}`);
for (const edge of [256, 768]) {
  const t0 = performance.now();
  const items = await warmLodBatch(b.id, roots, edge);
  const ms = Math.round(performance.now() - t0);
  for (const [root, it] of Object.entries(items)) console.log(`${edge}px ${boards.getBoard(b.id).nodes[root].name}: ${it.ready ? `ready ${it.width}×${it.height} at ${cachedLodFile(it.hash)}` : "NOT MADE"}`);
  console.log(`  (${ms} ms)`);
}
await closeBrowser();
