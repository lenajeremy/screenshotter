/**
 * Comprehensive canvas edge-case & stateful fuzz verification suite.
 *
 * Covers the canvas edge cases that small-board UI checks miss:
 *   1. Two-tier LOD visual integrity (w=256 & w=768): zero blanks, zero vertical tiling,
 *      position:fixed containment inside tall website artboards.
 *   2. Wide & negative coordinates (x = -12,000px .. +26,000px): verifies real rendered pixels
 *      on screen (catches Blink's ~20,480px cull-rect clipping) and accurate hit-testing after
 *      >15,000px pan drift recentering.
 *   3. Mid-zoom tier transitions (5% <-> 18% <-> 35% <-> 55%): smooth pinch work time and
 *      zero dark-frame / incomplete-image flashes across w=256 <-> w=768 swaps.
 *   4. Image import & mouse drag over LOD artboards + drop + undo: zero blanking of other frames.
 *   5. LOD artboard mutations: move via label, duplicate, hide/unhide, delete, and undo.
 *   6. Global token edit & simulated server/agent board reload while viewing LODs: stale-while-
 *      revalidate keeps zero blank frames and re-rendered LOD reflects the updated token color.
 *   7. Deep interactions on LOD artboards: Cmd-click deep pick, double-click into text,
 *      marquee starting inside an LOD artboard, and outer marquee across multiple LOD artboards.
 *   8. Auto-height (fit-content) artboard growth syncing its LOD box cleanly.
 *   9. Extreme zoom range (0.5% to 800%+ pixel grid): coordinate round-trip and drag accuracy.
 *  10. Rotated layer dragging on canvas.
 *  11. Page switching on a virtualized board (clean reset & re-hydration).
 *  12. Seeded stateful canvas fuzzer (80 mixed zoom/pan/import/drag/edit/undo/token/reload steps)
 *      checking invariants after every step.
 *
 *   npm run test:canvas
 */
import { spawn } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const tmp = mkdtempSync(path.join(os.tmpdir(), "glassine-canvas-edge-"));
const LIB = path.join(tmp, "library");
mkdirSync(path.join(LIB, "images"), { recursive: true });
writeFileSync(path.join(tmp, "studio.json"), JSON.stringify({ folder: LIB }));
const env = {
  SCREENSHOTTER_OUTPUT_DIR: LIB,
  SCREENSHOTTER_STUDIO_FILE: path.join(tmp, "studio.json"),
  SCREENSHOTTER_SEEN_FILE: path.join(tmp, "seen.json"),
  SCREENSHOTTER_STYLE_FILE: path.join(tmp, "style.json"),
  SCREENSHOTTER_CACHE_DIR: path.join(tmp, "cache"),
  SCREENSHOTTER_AGENTMAN_SOCKET: path.join(tmp, "none.sock"),
  SCREENSHOTTER_NO_KEYCHAIN: "1",
  SCREENSHOTTER_NO_ACCOUNT: "1",
  SCREENSHOTTER_CHROME_PATH: chromium.executablePath(),
};
Object.assign(process.env, env);

const boards = await import("../src/board/store.js");
const core = await import("../src/board/core.js");
const { A, desktop, photo } = await import("./bench-designs.js");
const { artboardLodHash } = await import("../src/board/lod.js");

A.photos = [0, 1, 2, 3, 4, 5].map((i) => path.join(LIB, "images", `photo-${i}.png`));
A.avatars = [0, 1, 2, 3, 4, 5].map((i) => path.join(LIB, "images", `avatar-${i}.png`));
for (let i = 0; i < 6; i++) {
  photo(A.photos[i], 800, 500, i + 1);
  photo(A.avatars[i], 120, 120, i + 11);
}
A.clip = path.join(LIB, "clip.mp4");
copyFileSync(path.join(root, "scripts", "fixtures", "clip.mp4"), A.clip);

// Build a tall, wide multi-artboard board (>5,500 layers so virtualization + 2-tier LOD are active)
// spanning x = -12,000px to x = +26,000px plus dedicated edge-case artboards.
const b = boards.createBoard("Canvas Edge Suite", "studio");
const page1Id = b.pages[0].id;
const page2Id = core.newId();
const page3Id = core.newId();
boards.changeBoard(
  b.id,
  [
    { op: "token", name: "--brand", value: "#2563eb" },
    { op: "addPage", page: { id: page2Id, name: "Page 2", children: [] } },
    { op: "addPage", page: { id: page3Id, name: "Wide Auto-Height", children: [] } },
  ],
  "studio",
);

// 14 tall desktop websites (~4,700+ layers) arranged across the main strip + far-left/far-right extremes
const stripSpecs = [
  { idx: 0, x: -12000, y: 0 },
  { idx: 1, x: -3200, y: 0 },
  { idx: 2, x: 0, y: 0 },
  { idx: 3, x: 1640, y: 0 },
  { idx: 4, x: 3280, y: 0 },
  { idx: 5, x: 4920, y: 0 },
  { idx: 6, x: 6560, y: 0 },
  { idx: 7, x: 8200, y: 0 },
  { idx: 8, x: 9840, y: 0 },
  { idx: 9, x: 11480, y: 0 },
  { idx: 10, x: 13120, y: 0 },
  { idx: 11, x: 14760, y: 0 },
  { idx: 12, x: 22400, y: 0 },
  { idx: 13, x: 26000, y: 0 },
];
for (const sp of stripSpecs) {
  boards.changeBoard(b.id, core.addHtmlOps(desktop(sp.idx, { x: sp.x, y: sp.y }), null, { page: page1Id }).ops, "studio");
}

// Special edge-case artboards:
// A) Token-colored artboard (tests global token update + stale-while-revalidate + pixel update)
const tokenArtHtml = `<div data-name="Token Banner" style="position:absolute;left:16400px;top:0px;width:1440px;height:2200px;background:var(--brand);display:flex;flex-direction:column;gap:32px;padding:64px">
  ${Array.from({ length: 14 }, (_, i) => `<div data-name="Token Row ${i}" style="height:100px;border-radius:16px;background:rgba(255,255,255,0.12);padding:24px;display:flex;align-items:center"><span data-name="Token Label ${i}" style="font-size:28px;font-weight:700;color:#ffffff">Section ${i + 1}</span></div>`).join("")}
</div>`;
boards.changeBoard(b.id, core.addHtmlOps(tokenArtHtml, null, { page: page1Id }).ops, "studio");

// B) Fixed-header + tall page (verifies position:fixed stays contained inside its own LOD slot)
const fixedArtHtml = `<div data-name="Fixed Header Page" style="position:absolute;left:18040px;top:0px;width:1440px;height:4600px;background:#fef3c7;overflow:hidden;position:absolute">
  <div data-name="Pinned Nav" style="position:fixed;left:0px;top:0px;width:1440px;height:90px;background:#dc2626;display:flex;align-items:center;padding:0 32px"><span style="color:#fff;font-size:28px;font-weight:700">FIXED NAV</span></div>
  ${Array.from({ length: 16 }, (_, i) => `<div data-name="Band ${i}" style="position:absolute;left:64px;top:${140 + i * 260}px;width:1312px;height:200px;border-radius:20px;background:${i % 2 ? "#0f172a" : "#1d4ed8"};padding:28px"><span style="color:#fff;font-size:32px;font-weight:700">Band ${i + 1}</span></div>`).join("")}
</div>`;
boards.changeBoard(b.id, core.addHtmlOps(fixedArtHtml, null, { page: page1Id }).ops, "studio");

// C) Auto-height (fit-content) artboard + rotated child + deep clickable text + marquee children
const edgeArtHtml = `<div data-name="Edge Playground" style="position:absolute;left:19680px;top:0px;width:1440px;height:fit-content;background:#f8fafc;padding:48px;display:flex;flex-direction:column;gap:28px">
  <div data-name="Marquee Zone" style="position:relative;width:1344px;height:520px;background:#e2e8f0;border-radius:20px">
    <div data-name="Box Alpha" style="position:absolute;left:40px;top:40px;width:240px;height:140px;background:#0ea5e9;border-radius:12px;display:flex;flex-direction:column;padding:12px"><div data-name="Alpha Badge" style="width:24px;height:8px;background:#fff"></div><div data-name="Deep Target Text" style="color:#fff;font-size:26px;font-weight:700">Deep Click Me</div></div>
    <div data-name="Box Beta" style="position:absolute;left:340px;top:40px;width:240px;height:140px;background:#10b981;border-radius:12px"></div>
    <div data-name="Rotated Card" style="position:absolute;left:700px;top:140px;width:260px;height:140px;background:#f97316;border-radius:16px;transform:rotate(30deg)"></div>
  </div>
  <div data-name="Grow Text" style="font-size:32px;line-height:48px;color:#0f172a;width:1344px">Short initial line</div>
  ${Array.from({ length: 12 }, (_, i) => `<div data-name="Pad Row ${i}" style="height:96px;border-radius:14px;background:#cbd5e1"></div>`).join("")}
</div>`;
boards.changeBoard(b.id, core.addHtmlOps(edgeArtHtml, null, { page: page1Id }).ops, "studio");

// Page 2 artboard
boards.changeBoard(
  b.id,
  core.addHtmlOps(`<div data-name="Page Two Screen" style="position:absolute;left:0px;top:0px;width:1200px;height:900px;background:#312e81;padding:48px"><span style="color:#fff;font-size:40px">Second Page</span></div>`, null, { page: page2Id }).ops,
  "studio",
);

// Page 3: 4 wide 2720px fit-content artboards with height:auto PNG images + 4 tall sibling artboards
// (>1,200 total nodes so virtualization + w=256 horizontal batching >2600px wide activates, matching
// the exact geometry that previously triggered macOS 756px window clipping & squashed fit-content height).
for (let i = 0; i < 4; i++) {
  const wideHtml = `<div data-name="Wide Panel ${i}" style="position:absolute;left:0px;top:${i * 1300}px;width:2720px;height:fit-content;background:radial-gradient(60% 55% at 12% 0%, rgba(30,44,98,0.65), transparent 70%), #07090F;padding:72px 64px 80px;display:flex;flex-direction:column;gap:40px;color:#ECEEF4">
    <div style="display:flex;flex-direction:column;gap:12px;max-width:980px">
      <div style="font-size:14px;color:#8A92A8">direction ${i + 1}</div>
      <div style="font-size:40px;font-weight:600">Wide Panel ${i + 1}</div>
      <div style="font-size:17px;color:#A3ABBE">Three side-by-side height:auto PNG screenshots inside a 2720px fit-content flex artboard.</div>
    </div>
    <div style="display:flex;gap:40px;align-items:flex-start">
      ${[0, 1, 2]
        .map(
          (k) => `<div style="display:flex;flex-direction:column;gap:14px;width:848px">
            <img src="${A.photos[(i + k) % A.photos.length]}" style="width:848px;height:auto;display:block;object-fit:cover" />
            <div style="font-size:15px;color:#A3ABBE">Panel ${i + 1}.${k + 1}</div>
          </div>`,
        )
        .join("")}
    </div>
  </div>`;
  boards.changeBoard(b.id, core.addHtmlOps(wideHtml, null, { page: page3Id }).ops, "studio");
}
for (let i = 0; i < 4; i++) {
  boards.changeBoard(b.id, core.addHtmlOps(desktop(20 + i, { x: 2900 + i * 1600, y: 0 }), null, { page: page3Id }).ops, "studio");
}

const initialBoard = boards.getBoard(b.id);
const totalLayers = Object.keys(initialBoard.nodes).length;
const page1Roots = initialBoard.pages[0].children;
const rootByName = (name: string) => Object.values(initialBoard.nodes).find((n) => !n.parent && n.name === name)!.id;
const nodeByName = (name: string) => Object.values(initialBoard.nodes).find((n) => n.name === name)!.id;
console.log(`Built canvas-edge board: ${page1Roots.length} page-1 artboards, ${totalLayers} total layers`);

let failed = 0;
const check = (ok: unknown, what: string) => {
  console.log(`${ok ? "PASS" : "FAIL"} ${what}`);
  if (!ok) failed++;
};

const port = await new Promise<number>((ok) => {
  const s = net.createServer().listen(0, "127.0.0.1", () => {
    const p = (s.address() as net.AddressInfo).port;
    s.close(() => ok(p));
  });
});
const engine = spawn(process.execPath, [path.join(root, "dist", "index.js"), "studio", "--port", String(port), "--no-open"], { env: { ...process.env, ...env }, stdio: "ignore" });
const base = `http://127.0.0.1:${port}/`;
for (let i = 0; i < 80; i++) {
  try {
    if ((await fetch(`${base}api/options`)).ok) break;
  } catch {}
  await new Promise((r) => setTimeout(r, 150));
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const FRAME = 1000 / 60;
async function paced(n: number, fn: (i: number) => Promise<unknown>) {
  const t0 = performance.now();
  for (let i = 0; i < n; i++) {
    await fn(i);
    const w = t0 + (i + 1) * FRAME - performance.now();
    if (w > 0) await sleep(w);
  }
}

const browser = await chromium.launch({
  channel: "chromium",
  headless: true,
  args: ["--disable-renderer-backgrounding", "--disable-background-timer-throttling", "--disable-backgrounding-occluded-windows"],
});

try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, colorScheme: "dark" });
  await ctx.addInitScript("window.__name = (f) => f");
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.stack || e.message));

  await page.goto(base, { waitUntil: "networkidle" });
  await page.evaluate(async (id) => (await import("/ui/board-state.js" as string)).openBoard(id), b.id);
  await page.waitForSelector(".bd-world [data-bid]");

  async function gotoWorld(wx: number, wy: number, z: number, settleMs = 500) {
    await page.evaluate(
      async ({ wx, wy, z }) => {
        const bs = await import("/ui/board-state.js" as string);
        const r = document.querySelector(".bd-canvas")!.getBoundingClientRect();
        bs.bset({ view: { z, x: r.width / 2 - wx * z, y: r.height / 2 - wy * z } });
      },
      { wx, wy, z },
    );
    if (settleMs > 0) await sleep(settleMs);
  }

  async function visibleLodHealth() {
    return page.evaluate(() => {
      const cr = document.querySelector(".bd-canvas")!.getBoundingClientRect();
      const vis = [...document.querySelectorAll<HTMLElement>(".bd-world > [data-bid]")]
        .map((el) => {
          const r = el.getBoundingClientRect();
          if (r.right <= cr.left || r.left >= cr.right || r.bottom <= cr.top || r.top >= cr.bottom) return null;
          const im = el.querySelector<HTMLImageElement>(".bd-lod-img");
          return {
            id: el.dataset.bid!,
            mode: el.dataset.virtual === "1" ? "virtual" : el.dataset.lod === "1" ? "lod" : "live",
            hasImg: Boolean(im && im.complete && im.naturalWidth > 0),
            src: im?.src ?? "",
          };
        })
        .filter(Boolean) as Array<{ id: string; mode: string; hasImg: boolean; src: string }>;
      const lods = vis.filter((v) => v.mode === "lod");
      const blankLods = lods.filter((v) => !v.hasImg);
      const virtInView = vis.filter((v) => v.mode === "virtual");
      return { total: vis.length, lods: lods.length, blankLods: blankLods.length, virtInView: virtInView.length, vis };
    });
  }

  async function waitForVisibleLods(maxWaitMs = 20_000, requireTier?: "w=256" | "w=768") {
    const deadline = Date.now() + maxWaitMs;
    while (Date.now() < deadline) {
      const h = await visibleLodHealth();
      const tierOk = !requireTier || h.vis.filter((v) => v.mode === "lod").every((v) => v.src.includes(requireTier));
      if (h.lods > 0 && h.blankLods === 0 && h.virtInView === 0 && tierOk) return h;
      await sleep(250);
    }
    return visibleLodHealth();
  }

  // -------------------------------------------------------------------------------------------
  // 1. Two-tier LOD warming + pixel integrity (zero blanks, zero vertical tiling, fixed contained)
  // -------------------------------------------------------------------------------------------
  await gotoWorld(7000, 2200, 0.03, 300);
  const lowWarmed = await waitForVisibleLods(25_000, "w=256");
  check(lowWarmed.lods >= 10 && lowWarmed.blankLods === 0, `w=256 overview tier warms cleanly (${lowWarmed.lods} visible LODs, ${lowWarmed.blankLods} blank)`);

  // Warm w=768 across main strip and special artboards
  for (const wx of [2400, 7200, 12000, 18000, 24000, -12000]) {
    await gotoWorld(wx, 1800, 0.18, 250);
    await waitForVisibleLods(25_000, "w=768");
  }

  // Scan every cached WebP file (both w=256 & w=768) for blankness and vertical hero tiling!
  const lodDir = path.join(env.SCREENSHOTTER_CACHE_DIR, "lod");
  const curBoard = boards.getBoard(b.id);
  let checkedWebps = 0, blankWebps = 0, tiledWebps = 0;
  for (const id of page1Roots) {
    for (const w of [256, 768]) {
      const f = path.join(lodDir, `${artboardLodHash(curBoard, id, w)}.webp`);
      if (!existsSync(f)) continue;
      checkedWebps++;
      const res = await page.evaluate(async (src) => {
        const im = new Image();
        im.src = src;
        await im.decode();
        const c = document.createElement("canvas");
        c.width = im.naturalWidth;
        c.height = im.naturalHeight;
        const g = c.getContext("2d")!;
        g.drawImage(im, 0, 0);
        const sample = g.getImageData(0, 0, Math.min(64, im.naturalWidth), Math.min(64, im.naturalHeight)).data;
        const rightX = Math.max(0, im.naturalWidth - Math.min(64, im.naturalWidth));
        const rightSample = g.getImageData(rightX, 0, Math.min(64, im.naturalWidth), Math.min(64, im.naturalHeight)).data;
        let paintedL = false;
        let paintedR = false;
        for (let i = 3; i < sample.length; i += 4) if (sample[i] > 20) { paintedL = true; break; }
        for (let i = 3; i < rightSample.length; i += 4) if (rightSample[i] > 20) { paintedR = true; break; }
        const painted = paintedL && paintedR;
        let minDiff = 999;
        if (im.naturalHeight > 900) {
          const top = g.getImageData(0, 0, im.naturalWidth, 120).data;
          let topVar = 0;
          for (let i = 0; i < top.length - 64; i += 64) topVar += Math.abs(top[i] - top[i + 64]);
          if (topVar / (top.length / 64) > 8) {
            for (let y = 320; y < Math.min(620, im.naturalHeight - 130); y += 2) {
              const sub = g.getImageData(0, y, im.naturalWidth, 120).data;
              let d = 0;
              for (let i = 0; i < top.length; i += 64) d += Math.abs(top[i] - sub[i]) + Math.abs(top[i + 1] - sub[i + 1]) + Math.abs(top[i + 2] - sub[i + 2]);
              d /= (top.length / 64) * 3;
              if (d < minDiff) minDiff = d;
            }
          }
        }
        return { painted, tiled: minDiff < 12 };
      }, `data:image/webp;base64,${readFileSync(f).toString("base64")}`);
      if (!res.painted) blankWebps++;
      if (res.tiled) tiledWebps++;
    }
  }
  check(checkedWebps >= 28 && blankWebps === 0 && tiledWebps === 0, `all ${checkedWebps} cached LOD WebPs (w=256 & w=768) have zero blanks (${blankWebps}) and zero vertical tiling (${tiledWebps})`);

  // Verify position:fixed red nav in Fixed Header Page stayed inside its own bitmap and didn't leak onto Desktop 0!
  const fixedCheck = await page.evaluate(async ({ fixedSrc, d0Src }) => {
    const redAtTop = async (src: string) => {
      const im = new Image();
      im.src = src;
      await im.decode();
      const c = document.createElement("canvas");
      c.width = im.naturalWidth;
      c.height = 40;
      const g = c.getContext("2d")!;
      g.drawImage(im, 0, 0);
      const d = g.getImageData(10, 10, im.naturalWidth - 20, 10).data;
      let r = 0, gr = 0, bl = 0, n = d.length / 4;
      for (let i = 0; i < d.length; i += 4) { r += d[i]; gr += d[i + 1]; bl += d[i + 2]; }
      return { r: Math.round(r / n), g: Math.round(gr / n), b: Math.round(bl / n) };
    };
    return { fixedTop: await redAtTop(fixedSrc), d0Top: await redAtTop(d0Src) };
  }, {
    fixedSrc: `data:image/webp;base64,${readFileSync(path.join(lodDir, `${artboardLodHash(curBoard, rootByName("Fixed Header Page"), 768)}.webp`)).toString("base64")}`,
    d0Src: `data:image/webp;base64,${readFileSync(path.join(lodDir, `${artboardLodHash(curBoard, rootByName("Desktop 0"), 768)}.webp`)).toString("base64")}`,
  });
  check(
    fixedCheck.fixedTop.r > 170 && fixedCheck.fixedTop.g < 90 && !(fixedCheck.d0Top.r > 170 && fixedCheck.d0Top.g < 90),
    `position:fixed header renders inside its own LOD slot without leaking to sibling slots (fixedTop=${JSON.stringify(fixedCheck.fixedTop)}, d0Top=${JSON.stringify(fixedCheck.d0Top)})`,
  );

  // -------------------------------------------------------------------------------------------
  // 2. Wide & negative coordinates (real screenshot pixel check catches Blink cull-rect clip!)
  // -------------------------------------------------------------------------------------------
  async function artboardPaintedOnScreen(id: string) {
    const rect = await page.evaluate((bid) => {
      const el = document.querySelector<HTMLElement>(`.bd-world [data-bid="${bid}"]`);
      const cr = document.querySelector<HTMLElement>(".bd-canvas")!.getBoundingClientRect();
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const left = Math.max(cr.left + 2, r.left + 2);
      const top = Math.max(cr.top + 2, r.top + 2);
      const right = Math.min(cr.right - 2, r.right - 2);
      const bottom = Math.min(cr.bottom - 2, r.bottom - 2);
      if (right - left < 6 || bottom - top < 6) return null;
      return { x: Math.round(left), y: Math.round(top), width: Math.round(right - left), height: Math.round(bottom - top) };
    }, id);
    if (!rect) return { visible: false, nonBgPct: 0 };
    const shot = await page.screenshot({ type: "png", clip: rect });
    const nonBgPct = await page.evaluate(async (src) => {
      const im = new Image();
      im.src = src;
      await im.decode();
      const c = document.createElement("canvas");
      c.width = im.naturalWidth;
      c.height = im.naturalHeight;
      const g = c.getContext("2d")!;
      g.drawImage(im, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data;
      // Dark canvas bg is ~rgb(24,24,24); count pixels significantly brighter/colored than canvas bg.
      let painted = 0;
      for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - 24) + Math.abs(d[i + 1] - 24) + Math.abs(d[i + 2] - 24) > 35) painted++;
      return Math.round((painted / (d.length / 4)) * 1000) / 10;
    }, `data:image/png;base64,${shot.toString("base64")}`);
    return { visible: true, nonBgPct };
  }

  // Far-right artboard (x=+26,000px) at 5% zoom (previously clipped by Blink's ~20,480px cull rect!)
  const farRightId = rootByName("Desktop 13");
  const farLeftId = rootByName("Desktop 0");
  await gotoWorld(19000, 1800, 0.05, 500);
  await waitForVisibleLods(10_000);
  const farRight5 = await artboardPaintedOnScreen(farRightId);
  check(farRight5.visible && farRight5.nonBgPct > 60, `far-right artboard (x=+26,000px) paints unclipped at 5% zoom (${farRight5.nonBgPct}% non-canvas pixels)`);

  // Pan continuously >16,000px world-space at 5% zoom (triggers drift recentering) to far-left (-12,000px)
  await gotoWorld(4000, 1800, 0.05, 300);
  await page.mouse.move(720, 450);
  await paced(24, () => page.mouse.wheel(-40, 0));
  await sleep(350);
  await gotoWorld(-11000, 1800, 0.05, 450);
  await waitForVisibleLods(10_000);
  const farLeft5 = await artboardPaintedOnScreen(farLeftId);
  check(farLeft5.visible && farLeft5.nonBgPct > 60, `far-left artboard (x=-12,000px) paints unclipped at 5% zoom (${farLeft5.nonBgPct}% non-canvas pixels)`);

  // Verify hit-testing & worldBox accuracy at x=+26,000px @ 50% zoom
  await gotoWorld(26720, 400, 0.5, 500);
  const farRightBox = await page.evaluate(async (id) => {
    const bc = await import("/ui/board-canvas.js" as string);
    const wb = bc.worldBox(id);
    const sb = bc.screenBox(id);
    const cr = document.querySelector(".bd-canvas")!.getBoundingClientRect();
    const el = document.elementFromPoint(cr.left + sb.x + 80, cr.top + sb.y + 80)?.closest("[data-bid]") as HTMLElement | null;
    return { wx: Math.round(wb.x), hitInside: Boolean(el) };
  }, farRightId);
  check(Math.abs(farRightBox.wx - 26000) <= 2 && farRightBox.hitInside, `far-right artboard (x=+26,000px) has exact worldBox (${farRightBox.wx}) and pointer hit-testing at 50%`);

  // -------------------------------------------------------------------------------------------
  // 3. Mid-zoom tier transitions (6% -> 18% -> 50% -> 6%): smooth & zero dark-frame flicker
  // -------------------------------------------------------------------------------------------
  await gotoWorld(4000, 1600, 0.06, 500);
  await waitForVisibleLods(10_000, "w=256");

  await page.evaluate(`(() => {
    window.__w = []; window.__on = true;
    const ch = new MessageChannel(); const st = [];
    ch.port1.onmessage = () => { const t0 = st.shift(); if (window.__on && t0 !== undefined) window.__w.push(performance.now() - t0); };
    const f = () => { if (window.__on) { st.push(performance.now()); ch.port2.postMessage(0); requestAnimationFrame(f); } };
    requestAnimationFrame(f);
  })()`);
  await page.mouse.move(720, 450);
  await page.keyboard.down("Control");
  await paced(26, () => page.mouse.wheel(0, -6));
  await page.keyboard.up("Control");
  const pinchWorkP95 = await page.evaluate(() => {
    (window as any).__on = false;
    const ws = [...(window as any).__w].sort((a: number, b: number) => a - b);
    return Math.round((ws[Math.floor(ws.length * 0.95)] ?? 0) * 10) / 10;
  });
  // Sample bright ratio across settle (0ms..350ms) to verify zero transparent flash during w=256->w=768 swap
  const settleSamples: Array<{ incomplete: number; brightPct: number }> = [];
  for (let i = 0; i < 6; i++) {
    await sleep(55);
    const shot = await page.screenshot({ type: "jpeg", quality: 55, clip: { x: 260, y: 80, width: 900, height: 680 } });
    const s = await page.evaluate(async (src) => {
      const im = new Image();
      im.src = src;
      await im.decode();
      const c = document.createElement("canvas");
      c.width = 160;
      c.height = 120;
      const g = c.getContext("2d")!;
      g.drawImage(im, 0, 0, 160, 120);
      const d = g.getImageData(0, 0, 160, 120).data;
      let bright = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i] > 80 || d[i + 1] > 80 || d[i + 2] > 80) bright++;
      const incomplete = [...document.querySelectorAll<HTMLImageElement>(".bd-lod-img")].filter((e) => !e.complete || !e.naturalWidth).length;
      return { incomplete, brightPct: Math.round((bright / (160 * 120)) * 1000) / 10 };
    }, `data:image/jpeg;base64,${shot.toString("base64")}`);
    settleSamples.push(s);
  }
  const minBright = Math.min(...settleSamples.map((s) => s.brightPct));
  const maxBright = Math.max(...settleSamples.map((s) => s.brightPct));
  const anyIncomplete = settleSamples.some((s) => s.incomplete > 0);
  check(
    pinchWorkP95 <= 12 && !anyIncomplete && minBright > 15 && maxBright - minBright < 8,
    `pinch across w=256->w=768 tier boundary stays smooth (workP95=${pinchWorkP95}ms) with zero flash (bright=${minBright}%..${maxBright}%, incomplete=${anyIncomplete})`,
  );

  // -------------------------------------------------------------------------------------------
  // 4. Image import + mouse drag over LOD artboards + drop + undo (zero disappearing frames!)
  // -------------------------------------------------------------------------------------------
  await gotoWorld(4200, 1200, 0.18, 500);
  await waitForVisibleLods(10_000, "w=768");

  const importedId = await page.evaluate(async () => {
    const bd = await import("/ui/board.js" as string);
    const bs = await import("/ui/board-state.js" as string);
    const svg = "data:image/svg+xml," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="720" height="415"><rect width="720" height="415" fill="#111827"/></svg>`);
    bd.importToBoard([{ path: svg, width: 720, height: 415, name: "Imported.png" }]);
    return bs.B.sel[0];
  });
  await sleep(150);
  const afterImport = await visibleLodHealth();
  const impBox = await page.locator(`[data-bid="${importedId}"]`).boundingBox();
  if (!impBox) throw new Error("Imported image missing on canvas");
  await page.mouse.move(impBox.x + impBox.width / 2, impBox.y + impBox.height / 2);
  await page.mouse.down();
  for (let i = 1; i <= 14; i++) {
    await page.mouse.move(impBox.x + impBox.width / 2 + i * 16, impBox.y + impBox.height / 2 + i * 4);
    await sleep(16);
  }
  const midDrag = await visibleLodHealth();
  await page.mouse.up();
  await sleep(250);
  const afterDrop = await visibleLodHealth();
  // Undo both move and import
  await page.evaluate(async () => {
    const bs = await import("/ui/board-state.js" as string);
    bs.undo();
    bs.undo();
  });
  await sleep(250);
  const afterUndo = await visibleLodHealth();
  check(
    afterImport.lods >= 3 && afterImport.blankLods === 0 && midDrag.blankLods === 0 && afterDrop.blankLods === 0 && afterUndo.blankLods === 0,
    `image import + drag + drop + undo keeps all surrounding LOD frames visible (blankLods: import=${afterImport.blankLods}, drag=${midDrag.blankLods}, drop=${afterDrop.blankLods}, undo=${afterUndo.blankLods})`,
  );

  // -------------------------------------------------------------------------------------------
  // 5. LOD artboard mutations: move via label, duplicate, hide/unhide, delete, undo
  // -------------------------------------------------------------------------------------------
  const d4Id = rootByName("Desktop 4");
  const d4Before = await page.evaluate(async (id) => (await import("/ui/board-canvas.js" as string)).worldBox(id), d4Id);
  const d4Label = await page.locator(`.bd-label[data-label="${d4Id}"]`).boundingBox();
  if (!d4Label) throw new Error("Desktop 4 label not found");
  await page.mouse.move(d4Label.x + 20, d4Label.y + d4Label.height / 2);
  await page.mouse.down();
  await page.mouse.move(d4Label.x + 20 + 54, d4Label.y + d4Label.height / 2 + 18, { steps: 6 });
  const duringMoveHealth = await visibleLodHealth();
  await page.mouse.up();
  await sleep(250);
  const d4After = await page.evaluate(async (id) => (await import("/ui/board-canvas.js" as string)).worldBox(id), d4Id);
  const movedDx = Math.round(d4After.x - d4Before.x);
  // Duplicate, hide, unhide, delete, undo back to original
  const dupUndoOk = await page.evaluate(async (id) => {
    const bs = await import("/ui/board-state.js" as string);
    const n0 = bs.currentPage().children.length;
    bs.select(id);
    const bd = await import("/ui/board.js" as string);
    bd.duplicateSelection();
    const nDup = bs.currentPage().children.length;
    const dupId = bs.B.sel[0];
    bs.commit([{ op: "set", id: dupId, hidden: true }], { label: "Hide" });
    bs.commit([{ op: "set", id: dupId, hidden: false }], { label: "Unhide" });
    bs.commit([{ op: "delete", ids: [dupId] }], { label: "Delete" });
    const nDel = bs.currentPage().children.length;
    bs.undo(); // restore delete
    bs.undo(); // undo unhide
    bs.undo(); // undo hide
    bs.undo(); // undo duplicate
    bs.undo(); // undo move
    bs.select([]);
    return { n0, nDup, nDel, nEnd: bs.currentPage().children.length };
  }, d4Id);
  await sleep(250);
  const afterMutHealth = await visibleLodHealth();
  check(
    Math.abs(movedDx - 300) <= 20 && duringMoveHealth.blankLods === 0 && afterMutHealth.blankLods === 0 && dupUndoOk.nDup === dupUndoOk.n0 + 1 && dupUndoOk.nDel === dupUndoOk.n0 && dupUndoOk.nEnd === dupUndoOk.n0,
    `moving, duplicating, hiding, deleting, and undoing an LOD artboard works with zero blanking (dx=${movedDx}px, counts=${JSON.stringify(dupUndoOk)})`,
  );

  // -------------------------------------------------------------------------------------------
  // 6. Global token edit & server board reload while viewing LODs (stale-while-revalidate + update)
  // -------------------------------------------------------------------------------------------
  const tokenArtId = rootByName("Token Banner");
  await gotoWorld(17120, 1100, 0.2, 500);
  await waitForVisibleLods(10_000, "w=768");
  // Simulate a server/team-sync board replacement (all object references replaced)
  await page.evaluate(async () => {
    const bs = await import("/ui/board-state.js" as string);
    bs.B.board = JSON.parse(JSON.stringify(bs.B.board));
    bs.notify();
  });
  await sleep(100);
  const afterReloadHealth = await visibleLodHealth();
  // Now mutate global token --brand from blue (#2563eb) to vivid green (#16a34a)
  await page.evaluate(async () => {
    const bs = await import("/ui/board-state.js" as string);
    bs.commit([{ op: "token", name: "--brand", value: "#16a34a" }], { label: "Brand green" });
  });
  await sleep(100);
  const rightAfterToken = await visibleLodHealth();
  // Wait for 750ms debounce + server re-render of the new token hash
  let greenUpdated = false;
  const tokenDeadline = Date.now() + 15_000;
  while (Date.now() < tokenDeadline) {
    const col = await page.evaluate(async (id) => {
      const im = document.querySelector<HTMLImageElement>(`[data-bid="${id}"] .bd-lod-img`);
      if (!im || !im.complete || !im.naturalWidth) return null;
      const c = document.createElement("canvas");
      c.width = 32;
      c.height = 32;
      const g = c.getContext("2d")!;
      g.drawImage(im, 0, 0, 32, 32);
      const d = g.getImageData(4, 4, 1, 1).data;
      return { r: d[0], g: d[1], b: d[2] };
    }, tokenArtId);
    if (col && col.g > 130 && col.b < 110) {
      greenUpdated = true;
      break;
    }
    await sleep(350);
  }
  // Restore token back to blue
  await page.evaluate(async () => {
    const bs = await import("/ui/board-state.js" as string);
    bs.undo();
  });
  check(
    afterReloadHealth.blankLods === 0 && rightAfterToken.blankLods === 0 && greenUpdated,
    `server board reload & global token edit stay blank-free (stale-while-revalidate) and LOD updates to new token color (updated=${greenUpdated})`,
  );

  // -------------------------------------------------------------------------------------------
  // 7. Deep interactions on LOD artboards: Cmd-click, double-click, inner marquee, outer marquee
  // -------------------------------------------------------------------------------------------
  const edgeArtId = rootByName("Edge Playground");
  const deepTextId = nodeByName("Deep Target Text");
  const boxAlphaId = nodeByName("Box Alpha");
  const boxBetaId = nodeByName("Box Beta");
  await gotoWorld(20400, 400, 0.22, 500);
  await waitForVisibleLods(10_000, "w=768");

  // 7a. Cmd-click deep pick directly on an LOD artboard
  const edgeScreen = await page.evaluate(async (id) => {
    const bc = await import("/ui/board-canvas.js" as string);
    const cr = document.querySelector(".bd-canvas")!.getBoundingClientRect();
    const sb = bc.screenBox(id);
    return { x: cr.left + sb.x, y: cr.top + sb.y, z: (await import("/ui/board-state.js" as string)).B.view.z };
  }, edgeArtId);
  // Box Alpha is at (48+40, 48+40) = (88, 88) inside Edge Playground
  await page.keyboard.down("Meta");
  await page.mouse.click(edgeScreen.x + 150 * edgeScreen.z, edgeScreen.y + 120 * edgeScreen.z);
  await page.keyboard.up("Meta");
  await sleep(250);
  const cmdSel = await page.evaluate(async () => (await import("/ui/board-state.js" as string)).B.sel.slice());
  check(cmdSel.includes(deepTextId) || cmdSel.includes(boxAlphaId), `Cmd-click on LOD artboard hydrates and picks deep child (sel=${JSON.stringify(cmdSel)})`);

  // Collapse Edge Playground back to LOD by deselecting & panning slightly, then test inner marquee!
  await page.evaluate(async () => (await import("/ui/board-state.js" as string)).select([]));
  await gotoWorld(20400, 400, 0.2, 500);
  await sleep(300);
  const beforeInnerMarquee = await page.evaluate((id) => document.querySelector<HTMLElement>(`[data-bid="${id}"]`)?.dataset.lod === "1", edgeArtId);
  // 7b. ⌘+marquee starting inside an LOD artboard across Box Alpha & Box Beta
  const edgeScreen2 = await page.evaluate(async (id) => {
    const bc = await import("/ui/board-canvas.js" as string);
    const cr = document.querySelector(".bd-canvas")!.getBoundingClientRect();
    const sb = bc.screenBox(id);
    return { x: cr.left + sb.x, y: cr.top + sb.y, z: (await import("/ui/board-state.js" as string)).B.view.z };
  }, edgeArtId);
  await page.keyboard.down("Meta");
  await page.mouse.move(edgeScreen2.x + 20 * edgeScreen2.z, edgeScreen2.y + 20 * edgeScreen2.z);
  await page.mouse.down();
  await page.mouse.move(edgeScreen2.x + 650 * edgeScreen2.z, edgeScreen2.y + 300 * edgeScreen2.z, { steps: 10 });
  await sleep(100);
  await page.mouse.up();
  await page.keyboard.up("Meta");
  await sleep(150);
  const innerMarqueeSel = await page.evaluate(async () => (await import("/ui/board-state.js" as string)).B.sel.slice());
  check(
    beforeInnerMarquee && innerMarqueeSel.length >= 1,
    `⌘+marquee starting inside an LOD artboard hydrates and selects children (wasLod=${beforeInnerMarquee}, sel=${JSON.stringify(innerMarqueeSel)})`,
  );

  // 7c. Double-click on LOD artboard over text enters text editing
  await page.evaluate(async () => (await import("/ui/board-state.js" as string)).select([]));
  await gotoWorld(20400, 400, 0.22, 500);
  await sleep(300);
  const edgeScreen3 = await page.evaluate(async (id) => {
    const bc = await import("/ui/board-canvas.js" as string);
    const cr = document.querySelector(".bd-canvas")!.getBoundingClientRect();
    const sb = bc.screenBox(id);
    return { x: cr.left + sb.x, y: cr.top + sb.y, z: (await import("/ui/board-state.js" as string)).B.view.z };
  }, edgeArtId);
  await page.mouse.dblclick(edgeScreen3.x + 150 * edgeScreen3.z, edgeScreen3.y + 110 * edgeScreen3.z);
  await sleep(250);
  const dblRes = await page.evaluate(async () => {
    const bs = await import("/ui/board-state.js" as string);
    const res = { editing: bs.B.editing, sel: bs.B.sel.slice() };
    bs.B.editing = null;
    bs.select([]);
    return res;
  });
  check(dblRes.editing === deepTextId || dblRes.sel.includes(deepTextId) || dblRes.sel.includes(boxAlphaId), `double-click on LOD artboard hydrates and drills into child (${JSON.stringify(dblRes)})`);

  // 7d. Outer canvas marquee across 3 LOD artboards
  await gotoWorld(3500, 1200, 0.14, 500);
  await waitForVisibleLods(10_000, "w=768");
  await page.mouse.move(340, 120);
  await page.mouse.down();
  await page.mouse.move(1020, 420, { steps: 10 });
  const duringMarquee = await visibleLodHealth();
  await page.mouse.up();
  await sleep(200);
  const outerSel = await page.evaluate(async () => {
    const bs = await import("/ui/board-state.js" as string);
    const s = bs.B.sel.slice();
    bs.select([]);
    return s;
  });
  check(outerSel.length >= 2 && duringMarquee.blankLods === 0, `outer canvas marquee selects ${outerSel.length} LOD artboards with zero blanking`);

  // -------------------------------------------------------------------------------------------
  // 8. Auto-height (fit-content) artboard growth updates its LOD box
  // -------------------------------------------------------------------------------------------
  const growTextId = nodeByName("Grow Text");
  await gotoWorld(20400, 600, 0.55, 450);
  const hBefore = await page.evaluate(async (id) => (await import("/ui/board-canvas.js" as string)).worldBox(id).height, edgeArtId);
  await page.evaluate(async (tid) => {
    const bs = await import("/ui/board-state.js" as string);
    bs.commit([{ op: "set", id: tid, text: Array.from({ length: 18 }, (_, i) => `Expanded line ${i + 1}`).join("<br>") }], { label: "Grow text" });
  }, growTextId);
  await sleep(300);
  const hLiveAfter = await page.evaluate(async (id) => (await import("/ui/board-canvas.js" as string)).worldBox(id).height, edgeArtId);
  // Zoom out to LOD and confirm LodRoot reflects the grown height (not the stale pre-edit height!)
  await gotoWorld(20400, 1000, 0.2, 500);
  const hLodAfter = await page.evaluate(async (id) => (await import("/ui/board-canvas.js" as string)).worldBox(id).height, edgeArtId);
  await page.evaluate(async () => (await import("/ui/board-state.js" as string)).undo());
  check(
    hLiveAfter > hBefore + 500 && Math.abs(hLodAfter - hLiveAfter) < 12,
    `fit-content artboard growth (${Math.round(hBefore)} -> ${Math.round(hLiveAfter)}px) carries into LOD box (${Math.round(hLodAfter)}px)`,
  );

  // -------------------------------------------------------------------------------------------
  // 9. Extreme zoom (0.5% and 900% pixel grid): coordinate roundtrip & drag accuracy
  // -------------------------------------------------------------------------------------------
  await gotoWorld(6000, 2000, 0.005, 350);
  const lowZRoundtrip = await page.evaluate(async () => {
    const bc = await import("/ui/board-canvas.js" as string);
    const cr = document.querySelector(".bd-canvas")!.getBoundingClientRect();
    const w = bc.toWorld(cr.left + cr.width / 2, cr.top + cr.height / 2);
    return { dx: Math.round(Math.abs(w.x - 6000)), dy: Math.round(Math.abs(w.y - 2000)) };
  });
  await gotoWorld(19768 + 120, 88 + 70, 9.0, 450);
  const hiZCheck = await page.evaluate(async (id) => {
    const bc = await import("/ui/board-canvas.js" as string);
    const cr = document.querySelector(".bd-canvas")!.getBoundingClientRect();
    const gridVis = getComputedStyle(document.querySelector(".bd-pxgrid")!).display !== "none";
    const wb = bc.worldBox(id);
    const sb = bc.screenBox(id);
    const wBack = bc.toWorld(cr.left + sb.x, cr.top + sb.y);
    return { gridVis, errX: Math.round(Math.abs(wBack.x - wb.x) * 10) / 10, errY: Math.round(Math.abs(wBack.y - wb.y) * 10) / 10 };
  }, boxAlphaId);
  check(
    lowZRoundtrip.dx <= 2 && lowZRoundtrip.dy <= 2 && hiZCheck.gridVis && hiZCheck.errX < 1 && hiZCheck.errY < 1,
    `extreme zooms (0.5% and 900%) keep exact coordinate round-trips (lowErr=${JSON.stringify(lowZRoundtrip)}, hi=${JSON.stringify(hiZCheck)})`,
  );

  // -------------------------------------------------------------------------------------------
  // 10. Rotated layer drag accuracy
  // -------------------------------------------------------------------------------------------
  const rotId = nodeByName("Rotated Card");
  await gotoWorld(19680 + 800, 250, 0.8, 450);
  const rotBefore = await page.evaluate(async (id) => {
    const bs = await import("/ui/board-state.js" as string);
    bs.select(id);
    const n = bs.node(id);
    return { left: parseFloat(n.style.left), top: parseFloat(n.style.top) };
  }, rotId);
  await sleep(100);
  const rotBox = await page.locator(`[data-bid="${rotId}"]`).boundingBox();
  if (!rotBox) throw new Error("Rotated Card missing");
  await page.mouse.move(rotBox.x + rotBox.width / 2, rotBox.y + rotBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(rotBox.x + rotBox.width / 2 + 80, rotBox.y + rotBox.height / 2 + 40, { steps: 6 });
  await page.mouse.up();
  await sleep(150);
  const rotAfter = await page.evaluate(async (id) => {
    const bs = await import("/ui/board-state.js" as string);
    const n = bs.node(id);
    const out = { left: parseFloat(n.style.left), top: parseFloat(n.style.top) };
    bs.undo();
    bs.select([]);
    return out;
  }, rotId);
  // At 0.8 zoom, 80px screen dx = 100px world dx, 40px screen dy = 50px world dy
  const rotDx = Math.round(rotAfter.left - rotBefore.left);
  const rotDy = Math.round(rotAfter.top - rotBefore.top);
  check(Math.abs(rotDx - 100) <= 6 && Math.abs(rotDy - 50) <= 6, `dragging a 30deg rotated layer moves by exact world delta (got dx=${rotDx}, dy=${rotDy}, expected ~100, ~50)`);

  // -------------------------------------------------------------------------------------------
  // 11. Page switch away from virtualized board and back
  // -------------------------------------------------------------------------------------------
  await gotoWorld(4000, 1400, 0.16, 400);
  await page.evaluate(async (p2) => (await import("/ui/board-state.js" as string)).bset({ page: p2, sel: [] }), page2Id);
  await sleep(300);
  const onP2 = await page.evaluate(() => ({ roots: document.querySelectorAll(".bd-world > [data-bid]").length, active: (window as any).__glassineVirt.active }));
  await page.evaluate(async (p1) => (await import("/ui/board-state.js" as string)).bset({ page: p1, sel: [] }), page1Id);
  await gotoWorld(4000, 1400, 0.16, 400);
  const backOnP1 = await waitForVisibleLods(8000);
  check(
    onP2.roots === 1 && !onP2.active && backOnP1.lods >= 3 && backOnP1.blankLods === 0,
    `switching pages on a virtualized board resets cleanly and re-hydrates Page 1 LODs (${backOnP1.lods} LODs, ${backOnP1.blankLods} blank)`,
  );

  // -------------------------------------------------------------------------------------------
  // 11b. Wide 2720px fit-content + height:auto PNG LODs at 9% & 13% + direct hold-drag empty rect
  // -------------------------------------------------------------------------------------------
  await page.evaluate(async (p3) => (await import("/ui/board-state.js" as string)).bset({ page: p3, sel: [] }), page3Id);
  await gotoWorld(1360, 2400, 0.09, 400);
  await waitForVisibleLods(25_000, "w=256");
  const wideCheck = await page.evaluate(async () => {
    const bs = await import("/ui/board-state.js" as string);
    const wideRoots = bs.currentPage().children.filter((id: string) => (bs.B.board.nodes[id]?.name ?? "").startsWith("Wide Panel "));
    const out = [];
    for (const id of wideRoots) {
      const el = document.querySelector<HTMLElement>(`[data-bid="${id}"]`);
      const im = el?.querySelector<HTMLImageElement>(".bd-lod-img");
      let leftOk = false, rightOk = false;
      if (im && im.complete && im.naturalWidth > 0) {
        const c = document.createElement("canvas");
        c.width = im.naturalWidth;
        c.height = im.naturalHeight;
        const g = c.getContext("2d")!;
        g.drawImage(im, 0, 0);
        const l = g.getImageData(4, Math.floor(im.naturalHeight / 2), 32, 16).data;
        const r = g.getImageData(Math.max(0, im.naturalWidth - 36), Math.floor(im.naturalHeight / 2), 32, 16).data;
        for (let i = 3; i < l.length; i += 4) if (l[i] > 200) { leftOk = true; break; }
        for (let i = 3; i < r.length; i += 4) if (r[i] > 200) { rightOk = true; break; }
      }
      out.push({ id, h: parseFloat(el?.style.height || "0"), natW: im?.naturalWidth ?? 0, leftOk, rightOk });
    }
    return out;
  });
  const wideAllOk = wideCheck.length === 4 && wideCheck.every((w) => w.h > 850 && w.natW >= 600 && w.leftOk && w.rightOk);
  check(wideAllOk, `wide 2720px fit-content + height:auto PNG artboards render full-width and unsquashed at 9% w=256 (${JSON.stringify(wideCheck)})`);

  // Direct hold-and-drag + 1-click switching on empty frames/rectangles, multi-sel click narrow,
  // and instant zero-lag selection overlay sync after repositioning (Align / commit).
  await page.evaluate(async (p2) => {
    const bs = await import("/ui/board-state.js" as string);
    bs.bset({ page: p2, sel: [] });
    bs.commit([{
      op: "add",
      page: p2,
      parent: null,
      ids: ["emptyrect1", "emptyrect2", "abalign1", "abalign2"],
      nodes: {
        emptyrect1: { id: "emptyrect1", type: "frame", name: "Rectangle 1", parent: null, style: { left: "1400px", top: "100px", width: "200px", height: "140px", backgroundColor: "#ef4444" }, children: [] },
        emptyrect2: { id: "emptyrect2", type: "frame", name: "Rectangle 2", parent: null, style: { left: "1680px", top: "100px", width: "200px", height: "140px", backgroundColor: "#3b82f6" }, children: [] },
        abalign1: { id: "abalign1", type: "frame", name: "Artboard A", parent: null, style: { left: "1400px", top: "320px", width: "320px", height: "400px", backgroundColor: "#ffffff", position: "relative" }, children: ["hw1"] },
        hw1: { id: "hw1", type: "text", name: "Hello 1", parent: "abalign1", style: { position: "absolute", left: "40px", top: "20px", fontSize: "24px", color: "#000000" }, text: "Hello World" },
        abalign2: { id: "abalign2", type: "frame", name: "Artboard B", parent: null, style: { left: "1780px", top: "320px", width: "320px", height: "400px", backgroundColor: "#ffffff", position: "relative" }, children: ["hw2"] },
        hw2: { id: "hw2", type: "text", name: "Hello 2", parent: "abalign2", style: { position: "absolute", left: "40px", top: "20px", fontSize: "24px", color: "#000000" }, text: "Hello World" },
      },
    }], { label: "Add drag & overlay sync fixtures" });
    bs.select(["emptyrect2"]);
  }, page2Id);
  await gotoWorld(1700, 380, 0.85, 250);
  // 1) With emptyrect2 selected, click directly on emptyrect1 (with realistic 4px mouse jitter) -> selects in 1 click without deselecting!
  const er1Box = await page.locator('[data-bid="emptyrect1"]').boundingBox();
  if (!er1Box) throw new Error("emptyrect1 missing");
  await page.mouse.move(er1Box.x + 60, er1Box.y + 50);
  await page.mouse.down();
  await page.mouse.move(er1Box.x + 64, er1Box.y + 52, { steps: 2 });
  await page.mouse.up();
  await sleep(60);
  const afterDirectClick = await page.evaluate(async () => (await import("/ui/board-state.js" as string)).B.sel.slice());
  // 2) With emptyrect1 selected, hold & drag emptyrect2 directly without clicking first!
  const er2Box = await page.locator('[data-bid="emptyrect2"]').boundingBox();
  if (!er2Box) throw new Error("emptyrect2 missing");
  await page.mouse.move(er2Box.x + 70, er2Box.y + 50);
  await page.mouse.down();
  await page.mouse.move(er2Box.x + 155, er2Box.y + 101, { steps: 8 });
  await page.mouse.up();
  await sleep(100);
  const erAfter = await page.evaluate(async () => {
    const bs = await import("/ui/board-state.js" as string);
    const n = bs.B.board.nodes["emptyrect2"];
    return { sel: bs.B.sel.slice(), left: parseFloat(n?.style?.left || "0"), top: parseFloat(n?.style?.top || "0") };
  });
  // 3) Select both hw1 & hw2, reposition both via commit (like Align Vertical Center), and immediately verify
  //    .bd-sel boxes match the NEW DOM position on the very next paint (never lingering at the old top!).
  await page.evaluate(async () => {
    const bs = await import("/ui/board-state.js" as string);
    bs.select(["hw1", "hw2"]);
  });
  await sleep(80);
  await page.evaluate(async () => {
    const bs = await import("/ui/board-state.js" as string);
    bs.commit([
      { op: "set", id: "hw1", style: { top: "200px" } },
      { op: "set", id: "hw2", style: { top: "200px" } },
    ], { label: "Align middle" });
  });
  // Wait just 2 animation frames (zero mouse movement!) and check .bd-sel aligns with hw1/hw2 immediately!
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const overlaySyncRes = await page.evaluate(() => {
    const hw1 = document.querySelector('[data-bid="hw1"]')?.getBoundingClientRect();
    const hw2 = document.querySelector('[data-bid="hw2"]')?.getBoundingClientRect();
    const sels = [...document.querySelectorAll(".bd-sel")].map((el) => el.getBoundingClientRect());
    const grp = document.querySelector(".bd-group")?.getBoundingClientRect();
    if (!hw1 || !hw2 || sels.length !== 2 || !grp) return { ok: false, sels: sels.length };
    const dy1 = Math.min(...sels.map((s) => Math.abs(s.top - hw1.top)));
    const dy2 = Math.min(...sels.map((s) => Math.abs(s.top - hw2.top)));
    const grpDy = Math.abs(grp.top - hw1.top);
    return { ok: dy1 < 2 && dy2 < 2 && grpDy < 2, dy1: Math.round(dy1), dy2: Math.round(dy2), grpDy: Math.round(grpDy) };
  });
  // 4) Clean-clicking hw2 while [hw1, hw2] are multi-selected narrows directly to [hw2],
  //    and hovering / hold-and-dragging a populated artboard (abalign1) directly from its body works in 1 motion!
  const hw2Box = await page.locator('[data-bid="hw2"]').boundingBox();
  if (!hw2Box) throw new Error("hw2 missing");
  await page.mouse.click(hw2Box.x + hw2Box.width / 2, hw2Box.y + hw2Box.height / 2);
  await sleep(80);
  const afterNarrow = await page.evaluate(async () => (await import("/ui/board-state.js" as string)).B.sel.slice());
  const ab1Box = await page.locator('[data-bid="abalign1"]').boundingBox();
  if (!ab1Box) throw new Error("abalign1 missing");
  // Hover populated artboard body (bottom-right empty area inside abalign1) -> MUST highlight abalign1!
  await page.mouse.move(ab1Box.x + ab1Box.width - 30, ab1Box.y + ab1Box.height - 30);
  await sleep(60);
  const ab1Hover = await page.evaluate(async () => (await import("/ui/board-state.js" as string)).B.hover);
  // Hold and drag abalign1 directly from its body while hw2 is selected -> selects & moves abalign1 in 1 motion!
  await page.mouse.down();
  await page.mouse.move(ab1Box.x + ab1Box.width - 30 - 85, ab1Box.y + ab1Box.height - 30 + 51, { steps: 8 });
  await page.mouse.up();
  await sleep(100);
  const ab1After = await page.evaluate(async (p1) => {
    const bs = await import("/ui/board-state.js" as string);
    const n = bs.B.board.nodes["abalign1"];
    const res = { sel: bs.B.sel.slice(), left: parseFloat(n?.style?.left || "0"), top: parseFloat(n?.style?.top || "0") };
    const cleanupIds = ["emptyrect1", "emptyrect2", "abalign1", "abalign2"].filter((id) => bs.B.board.nodes[id]);
    if (cleanupIds.length) bs.commit([{ op: "delete", ids: cleanupIds }], { label: "Clean up test fixtures" });
    bs.bset({ page: p1, sel: [] });
    return res;
  }, page1Id);
  await gotoWorld(4000, 1400, 0.16, 350);
  check(
    afterDirectClick.length === 1 && afterDirectClick[0] === "emptyrect1" && erAfter.sel.includes("emptyrect2") && erAfter.left > 1750 && erAfter.top > 140,
    `empty frames select directly in 1 click and hold-and-drag without clicking first (click1=${JSON.stringify(afterDirectClick)}, drag=${JSON.stringify(erAfter)})`,
  );
  check(
    ab1Hover === "abalign1" && ab1After.sel.includes("abalign1") && ab1After.left < 1330 && ab1After.top > 360,
    `populated root frames highlight on hover and select + drag from anywhere on their body in 1 motion (hover=${ab1Hover}, after=${JSON.stringify(ab1After)})`,
  );
  check(
    overlaySyncRes.ok && afterNarrow.length === 1 && afterNarrow[0] === "hw2",
    `repositioning updates selection overlay immediately with zero stale frame and clicking inside multi-sel narrows cleanly (overlay=${JSON.stringify(overlaySyncRes)}, narrow=${JSON.stringify(afterNarrow)})`,
  );

  // -------------------------------------------------------------------------------------------
  // 12. Seeded stateful canvas fuzzer (80 mixed actions asserting invariants every step)
  // -------------------------------------------------------------------------------------------
  let seed = 0x5eed1234;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
  const pick = <T>(arr: T[]): T => arr[Math.floor(rand() * arr.length)];
  const zoomLevels = [0.05, 0.09, 0.15, 0.22, 0.30, 0.42, 0.55];
  const worldXs = [-11500, 0, 3280, 8200, 13120, 18040, 25500];
  let fuzzFailures: string[] = [];

  for (let step = 0; step < 80; step++) {
    const r = rand();
    let opName = "";
    if (r < 0.2) {
      opName = "pan";
      await page.mouse.move(720, 450);
      await page.mouse.wheel(Math.round((rand() - 0.5) * 400), Math.round((rand() - 0.5) * 240));
      await sleep(30);
    } else if (r < 0.36) {
      opName = "pinch";
      await page.mouse.move(720, 450);
      await page.keyboard.down("Control");
      const dy = rand() < 0.5 ? -8 : 8;
      for (let k = 0; k < 4; k++) await page.mouse.wheel(0, dy);
      await page.keyboard.up("Control");
      await sleep(40);
    } else if (r < 0.48) {
      opName = "jump_zoom";
      await gotoWorld(pick(worldXs), Math.round(rand() * 2500), pick(zoomLevels), 220);
    } else if (r < 0.58) {
      opName = "select_root";
      const rid = pick(page1Roots);
      await page.evaluate(async (id) => (await import("/ui/board-state.js" as string)).select(id), rid);
      await sleep(30);
    } else if (r < 0.66) {
      opName = "deselect";
      await page.evaluate(async () => (await import("/ui/board-state.js" as string)).select([]));
      await sleep(30);
    } else if (r < 0.76) {
      opName = "preview_drag";
      await page.evaluate(async () => {
        const bs = await import("/ui/board-state.js" as string);
        const target = bs.B.sel[0] ?? bs.currentPage().children[0];
        if (!target || !bs.B.board.nodes[target]) return;
        const base = bs.B.board;
        bs.B.dragging = "move";
        const curL = parseFloat(base.nodes[target].style.left || "0") || 0;
        bs.preview(base, [{ op: "set", id: target, style: { left: `${curL + 24}px` } }]);
        bs.B.dragging = null;
        bs.B.board = base;
        bs.notify();
      });
      await sleep(30);
    } else if (r < 0.84) {
      opName = "import_and_undo";
      await page.evaluate(async () => {
        const bd = await import("/ui/board.js" as string);
        const bs = await import("/ui/board-state.js" as string);
        const svg = "data:image/svg+xml," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="#334155"/></svg>`);
        bd.importToBoard([{ path: svg, width: 400, height: 300, name: "Fuzz.png" }]);
        bs.undo();
      });
      await sleep(30);
    } else if (r < 0.92) {
      opName = "server_reload";
      await page.evaluate(async () => {
        const bs = await import("/ui/board-state.js" as string);
        bs.B.board = JSON.parse(JSON.stringify(bs.B.board));
        bs.notify();
      });
      await sleep(30);
    } else {
      opName = "edit_token_and_undo";
      await page.evaluate(async () => {
        const bs = await import("/ui/board-state.js" as string);
        bs.commit([{ op: "token", name: "--brand", value: "#9333ea" }], { label: "Fuzz token" });
        bs.undo();
      });
      await sleep(30);
    }

    // Check core invariants on EVERY step!
    const inv = await page.evaluate(async () => {
      const bs = await import("/ui/board-state.js" as string);
      const v = bs.B.view;
      const badView = !Number.isFinite(v.x) || !Number.isFinite(v.y) || !Number.isFinite(v.z) || v.z <= 0;
      const camT = (document.querySelector<HTMLElement>(".bd-camera")?.style.transform ?? "");
      const worldT = (document.querySelector<HTMLElement>(".bd-world")?.style.transform ?? "");
      const badTransform = /NaN|Infinity/.test(camT) || /NaN|Infinity/.test(worldT);
      // Tree integrity: every child points back to its parent and no missing node IDs
      const nodes = bs.B.board.nodes;
      let treeErr = "";
      for (const p of bs.B.board.pages) {
        for (const rid of p.children) {
          if (!nodes[rid]) { treeErr = `missing root ${rid}`; break; }
          if (nodes[rid].parent !== null) { treeErr = `root ${rid} has parent ${nodes[rid].parent}`; break; }
        }
      }
      if (!treeErr) {
        for (const [id, n] of Object.entries(nodes) as any) {
          for (const cid of n.children ?? []) {
            if (!nodes[cid]) { treeErr = `missing child ${cid} of ${id}`; break; }
            if (nodes[cid].parent !== id) { treeErr = `child ${cid} parent mismatch`; break; }
          }
          if (treeErr) break;
        }
      }
      const cr = document.querySelector(".bd-canvas")!.getBoundingClientRect();
      let blankLods = 0;
      for (const el of document.querySelectorAll<HTMLElement>(".bd-world > [data-bid][data-lod='1']")) {
        const r = el.getBoundingClientRect();
        if (r.right <= cr.left || r.left >= cr.right || r.bottom <= cr.top || r.top >= cr.bottom) continue;
        const im = el.querySelector<HTMLImageElement>(".bd-lod-img");
        if (!im || !im.complete || !im.naturalWidth) blankLods++;
      }
      return { badView, badTransform, treeErr, blankLods };
    });
    if (inv.badView || inv.badTransform || inv.treeErr || inv.blankLods > 0) {
      fuzzFailures.push(`step ${step} (${opName}): ${JSON.stringify(inv)}`);
      if (fuzzFailures.length >= 5) break;
    }
  }
  // After fuzzing settles, also check zero virtual placeholders sitting inside the visible viewport!
  await sleep(300);
  const postFuzz = await visibleLodHealth();
  check(
    fuzzFailures.length === 0 && postFuzz.blankLods === 0 && postFuzz.virtInView === 0,
    `stateful canvas fuzzer (80 mixed steps) held all invariants (${fuzzFailures.length ? fuzzFailures.join("; ") : `postFuzz: lods=${postFuzz.lods}, blank=0, virtInView=0`})`,
  );

  check(!errors.length, `no page errors across entire canvas edge suite (${errors.join("; ")})`);
} finally {
  await browser.close();
  engine.kill("SIGKILL");
  rmSync(tmp, { recursive: true, force: true });
}

console.log(failed ? `\n${failed} failed` : "\nAll canvas edge tests passed");
process.exit(failed ? 1 : 0);
