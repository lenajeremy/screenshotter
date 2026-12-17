// Shared boards in the browser: what a link shows and saves has to look as the board does in the app.
// Runs the real server (against a throwaway Postgres), puts a board with one of everything on it online,
// opens its link in Chromium (and WebKit, Safari's engine), and compares with the app's own drawing:
//   - the page: tokens, fonts, pictures, masks, shaders, glass, a style with a shorthand in it
//   - PNG 2× and SVG, saved with the panel's buttons: whole artboards (longer and wider than a browser
//     draws at once), a layer in one, a vector
//   - changes arriving live, layer by layer
//   - a board made to attack whoever opens it: nothing in it runs
//
//   npm run test:web            (needs Homebrew's Postgres; WEB_KEEP=dir keeps the pictures)
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { chromium, webkit, type Browser, type Page } from "playwright";
import WebSocket from "ws";
import { applyOps, emptyBoard, htmlToNodes, type Board } from "../src/board/core.js";
import { drawLayers } from "../src/board/render.js";
import { closeBrowser } from "../src/render/browser.js";
import { decodePng, encodePng, type Frame } from "../src/util/png.js";

process.env.QUIET_MAIL = "1";
const { startServer } = await import("../server/src/app.js");
const { readConfig } = await import("../server/src/config.js");
const { outbox } = await import("../server/src/mail.js");
const { setUserPlan } = await import("../server/src/entitlements.js");

let failed = 0;
const check = (ok: unknown, what: string) => {
  console.log(`${ok ? "PASS" : "FAIL"} ${what}`);
  if (!ok) failed++;
};
const freePort = () =>
  new Promise<number>((ok) => {
    const s = net.createServer().listen(0, "127.0.0.1", () => {
      const p = (s.address() as net.AddressInfo).port;
      s.close(() => ok(p));
    });
  });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const dir = mkdtempSync(path.join(os.tmpdir(), "glassine-web-"));
const keep = process.env.WEB_KEEP;
if (keep) mkdirSync(keep, { recursive: true });

// ---------------------------------------------------------------------------------------------
// The board

/** A picture with a different colour in each corner and a ring in the middle: anything drawn in the wrong place shows. */
function picture(w: number, h: number): Buffer {
  const data = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const d = Math.hypot(x - w / 2, y - h / 2);
      const ring = d < h * 0.4 && d > h * 0.28;
      data[i] = ring ? 255 : Math.round((255 * x) / w);
      data[i + 1] = ring ? 255 : Math.round((255 * y) / h);
      data[i + 2] = ring ? 255 : 160;
      data[i + 3] = 255;
    }
  return encodePng({ width: w, height: h, rgba: data });
}
const photo = path.join(dir, "photo.png");
const tile = path.join(dir, "tile.png");
writeFileSync(photo, picture(900, 600));
writeFileSync(tile, picture(60, 60));

const card = (n: number) =>
  `<div data-name="Card ${n}" style="width:200px;height:130px;background:var(--surface);border-radius:16px;box-shadow:0 14px 24px -6px rgba(10,20,60,.45);padding:16px;box-sizing:border-box;display:flex;flex-direction:column;gap:6px"><p style="margin:0;font:700 18px/24px Helvetica">Card ${n}</p><p style="margin:0;color:var(--muted);font-size:13px">Words in the <b>board's</b> own <span style="color:var(--brand)">colour</span></p></div>`;
const PAGE = `<div data-name="Everything" style="width:900px;height:1500px;background:#f2f5fb;position:relative;overflow:hidden;font-family:var(--face)">
<div data-name="Hero" style="position:absolute;left:40px;top:40px;width:820px;height:300px;border-radius:24px;overflow:hidden"><img data-name="Photo" src="${photo}" style="position:absolute;left:0;top:0;width:820px;height:300px;object-fit:cover"><p data-name="Headline" style="position:absolute;left:30px;top:30px;margin:0;font-size:20px;font:700 56px/60px Helvetica;color:#fff">As in the app</p><div data-name="Frosted" style="position:absolute;left:30px;top:190px;width:300px;height:80px;border-radius:20px;background:rgba(255,255,255,.25);backdrop-filter:blur(14px);border:1px solid rgba(255,255,255,.5);box-sizing:border-box"></div></div>
<div data-name="Cards" style="position:absolute;left:40px;top:370px;display:flex;gap:30px">${card(1)}${card(2)}${card(3)}</div>
<div data-name="Tiled" style="position:absolute;left:40px;top:540px;width:380px;height:140px;background:url('${tile}') 0 0/60px 60px,var(--brand);border-radius:12px"></div>
<div data-name="Masked" style="position:absolute;left:460px;top:540px;width:400px;height:140px"><div data-name="Pill" data-mask="alpha" style="position:absolute;left:0;top:0;width:400px;height:140px;border-radius:70px;background:#000"></div><img data-name="Masked photo" src="${photo}" style="position:absolute;left:0;top:0;width:400px;height:140px;object-fit:cover"></div>
<svg data-name="Badge" width="140" height="140" viewBox="0 0 28 28" fill="none" style="position:absolute;left:40px;top:720px;color:var(--brand)"><circle cx="14" cy="14" r="12" fill="currentColor"/><path d="M8 14l4 4 8-8" stroke="var(--surface)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>
<div data-name="Shader" data-shader="mesh-gradient" data-paused style="position:absolute;left:220px;top:720px;width:300px;height:140px;border-radius:14px;overflow:hidden"></div>
<div data-name="Turned" style="position:absolute;left:600px;top:740px;width:200px;height:100px;background:var(--brand);transform:rotate(-12deg);border-radius:10px"></div>
<div data-name="Glass ground" style="position:absolute;left:40px;top:900px;width:820px;height:260px;border-radius:24px;overflow:hidden"><img data-name="Photo under glass" src="${photo}" style="position:absolute;left:0;top:0;width:820px;height:260px;object-fit:cover"><div data-name="Glass" data-glass style="position:absolute;left:260px;top:70px;width:300px;height:120px;border-radius:60px"></div></div>
<div data-name="Wide units" style="position:absolute;left:0;top:1200px;width:50vw;height:60px;background:#14213d"></div>
<p data-name="Plain" style="position:absolute;left:40px;top:1290px;margin:0;font-size:30px;font-family:Helvetica">Emoji 🌿 &amp; “quotes” &lt;tags&gt;</p></div>`;
// Longer than 16,384 px at 2×, every band its own colour and number: one drawn twice, or out of place, shows.
const bands = (n: number, px: number, across: boolean) => Array.from({ length: n }, (_, i) => `<div data-name="Band ${i + 1}" style="${across ? `width:${px}px;height:300px` : `width:600px;height:${px}px`};flex-shrink:0;background:hsl(${(i * 47) % 360} 70% 55%);padding:20px;box-sizing:border-box;display:flex"><p style="margin:0;font:700 60px/70px Helvetica;color:#fff">${i + 1}</p></div>`).join("");
const LONG = `<div data-name="Long" style="width:600px;height:9600px;display:flex;flex-direction:column;background:#fff">${bands(24, 400, false)}</div>`;
const WIDE = `<div data-name="Wide" style="width:9600px;height:300px;display:flex;background:#fff">${bands(24, 400, true)}</div>`;

const made = htmlToNodes(PAGE + LONG + WIDE);
const [everything, long, wide] = made.roots;
let board: Board = emptyBoard("web", "Web test", new Date().toISOString());
board = applyOps(board, [
  ...[["--brand", "#e4572e"], ["--surface", "#ffffff"], ["--muted", "#5b6475"], ["--face", "Helvetica, Arial, sans-serif"]].map(([name, value]) => ({ op: "token" as const, name, value })),
  { op: "add", nodes: made.nodes, ids: made.roots, parent: null, page: board.pages[0].id },
]).board;
const layer = (name: string) => Object.values(board.nodes).find((n) => n.name === name)!.id;

// ---------------------------------------------------------------------------------------------
// The server, and the board on it

const pgPort = await freePort();
execFileSync("initdb", ["-D", path.join(dir, "data"), "-U", "test", "--auth=trust", "-E", "UTF8"], { stdio: "ignore" });
const pg = spawn("postgres", ["-D", path.join(dir, "data"), "-p", String(pgPort), "-k", dir, "-c", "listen_addresses=127.0.0.1"], { stdio: "ignore" });
for (let i = 0; i < 100; i++) {
  try {
    execFileSync("pg_isready", ["-h", "127.0.0.1", "-p", String(pgPort)], { stdio: "ignore" });
    break;
  } catch {
    await sleep(100);
  }
}
execFileSync("createdb", ["-h", "127.0.0.1", "-p", String(pgPort), "-U", "test", "glassine"]);
const port = await freePort();
const base = `http://localhost:${port}`;
const server = await startServer(readConfig({ DATABASE_URL: `postgres://test@127.0.0.1:${pgPort}/glassine`, PORT: String(port), BASE_URL: base, PLANS: "enforce" }));

const call = async (p: string, o: { method?: string; token?: string; body?: unknown; raw?: Buffer; type?: string } = {}) => {
  const r = await fetch(base + p, {
    method: o.method ?? (o.body || o.raw ? "POST" : "GET"),
    headers: { Origin: base, ...(o.token ? { Authorization: `Bearer ${o.token}` } : {}), ...(o.body ? { "Content-Type": "application/json" } : o.type ? { "Content-Type": o.type } : {}) },
    body: o.body ? JSON.stringify(o.body) : o.raw ? new Uint8Array(o.raw) : undefined,
  });
  const text = await r.text();
  return { status: r.status, headers: r.headers, json: text.startsWith("{") ? JSON.parse(text) : text };
};
/** Sign in with the code that's emailed; `post` is what asks (a browser's own requests keep its cookies). */
async function signIn<T>(email: string, post: (path: string, body: object) => Promise<T>): Promise<T> {
  const before = outbox.length;
  await post("/api/auth/email-otp/send-verification-otp", { email, type: "sign-in" });
  for (let i = 0; i < 40 && outbox.length === before; i++) await sleep(100);
  return post("/api/auth/sign-in/email-otp", { email, otp: outbox.at(-1)!.text.match(/\b(\d{3}) (\d{3})\b/)!.slice(1).join("") });
}
const token = (await signIn("owner@example.com", (p, body) => call(p, { body }))).headers.get("set-auth-token")!;
await setUserPlan(server.pool, (await call("/api/me", { token })).json.user.id, "pro");

/** Put a board online with a link anyone can open, inspect and save from. */
async function share(b: Pick<Board, "pages" | "nodes" | "tokens">, files: string[] = []): Promise<{ id: string; text: string }> {
  const id = (await call("/api/boards", { token, body: { name: "Web test" } })).json.id as string;
  let text = JSON.stringify({ pages: b.pages, nodes: b.nodes, tokens: b.tokens, fonts: [], shaders: [] });
  for (const f of files) text = text.replaceAll(f, (await call(`/api/boards/${id}/assets`, { token, raw: readFileSync(f), type: "image/png" })).json.url);
  const put = await call(`/api/boards/${id}/doc`, { method: "PUT", token, body: { name: "Web test", board: JSON.parse(text) } });
  if (put.status >= 300) throw new Error(`Couldn't put the board online: ${put.status} ${JSON.stringify(put.json)}`);
  await call(`/api/boards/${id}/share`, { method: "PATCH", token, body: { linkEnabled: true, allowInspect: true, allowExport: true } });
  return { id, text };
}
const { id: boardId } = await share(board, [photo, tile]);

// ---------------------------------------------------------------------------------------------
// Comparing

const onWhite = (f: Frame): Frame => {
  const data = Buffer.from(f.rgba);
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3] / 255;
    for (let k = 0; k < 3; k++) data[i + k] = Math.round(data[i + k] * a + 255 * (1 - a));
    data[i + 3] = 255;
  }
  return { ...f, rgba: data };
};
/** The share (%) of small blocks that clearly differ; a block's mean, so how an engine smooths letters doesn't count. 100 when the sizes do. */
function differs(one: Buffer, two: Buffer, block = 8, tell = 22): number {
  const a = onWhite(decodePng(one));
  const b = onWhite(decodePng(two));
  if (a.width !== b.width || a.height !== b.height) return 100;
  let off = 0;
  let all = 0;
  for (let y = 0; y + block <= a.height; y += block)
    for (let x = 0; x + block <= a.width; x += block) {
      const s = [0, 0, 0];
      for (let j = 0; j < block; j++)
        for (let i = 0; i < block; i++) {
          const at = ((y + j) * a.width + x + i) * 4;
          for (let k = 0; k < 3; k++) s[k] += a.rgba[at + k] - b.rgba[at + k];
        }
      all++;
      if (s.some((v) => Math.abs(v) / (block * block) > tell)) off++;
    }
  return Math.round((10_000 * off) / all) / 100;
}
const save = (name: string, png: Buffer | string) => void (keep && writeFileSync(path.join(keep, name), png));

const at2 = await drawLayers(board, [everything, long, wide, layer("Masked"), layer("Headline"), layer("Turned"), layer("Glass ground")], { scale: 2 });
const want = (id: string) => at2.images[id];
const at1 = (await drawLayers(board, [everything], { scale: 1 })).images[everything];
save("app.png", want(everything));
save("app-1x.png", at1);

/** The panel's button for `format`, with `id` selected. */
async function exported(page: Page, id: string, format: "PNG" | "SVG"): Promise<Buffer> {
  await page.evaluate((id) => {
    const row = () => document.querySelector<HTMLElement>(`.vw-layer-row[data-id="${id}"]`);
    for (let i = 0; i < 400 && !row(); i++) document.querySelector<HTMLElement>(".vw-layer-row button.tw:not(.open)")?.click();
    row()!.click();
  }, id);
  const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 60_000 }), page.locator(".vw-export-foot button", { hasText: format }).click()]);
  await page.locator(".vw-export-foot button:not([disabled])", { hasText: format }).waitFor();
  return readFileSync(await dl.path());
}
/** An SVG opened by itself, with nothing else to load from. */
async function alone(browser: Browser, svg: string): Promise<Buffer> {
  const m = /width="([\d.]+)" height="([\d.]+)"/.exec(svg)!;
  const ctx = await browser.newContext({ viewport: { width: Math.ceil(Number(m[1])), height: Math.ceil(Number(m[2])) } });
  const page = await ctx.newPage();
  const asked: string[] = [];
  await page.route("**/*", (r) => {
    if (r.request().url() === "http://alone.test/x.svg") return r.fulfill({ contentType: "image/svg+xml", body: svg });
    asked.push(r.request().url());
    return r.abort();
  });
  await page.goto("http://alone.test/x.svg");
  await sleep(700);
  const png = await page.screenshot();
  await ctx.close();
  if (asked.length) console.log("     it asked for", asked.slice(0, 3));
  return asked.length ? Buffer.from(encodePng({ width: 1, height: 1, rgba: Buffer.alloc(4) })) : png;
}

try {
  for (const [name, kind, limit] of [["Chromium", chromium, 0.4], ["WebKit", webkit, 2.5]] as const) {
    const browser = await kind.launch();
    const ctx = await browser.newContext({ viewport: { width: 1500, height: 1600 }, acceptDownloads: true });
    await ctx.addInitScript("globalThis.__name = (f) => f"); // (tsx's name helper, for code run in the page)
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => m.type() === "error" && !/Failed to load resource.*(401|404)/.test(m.text()) && errors.push(m.text()));
    await page.goto(`${base}/b/${boardId}`);
    await page.locator(".vw-live-tree [data-node-id]").first().waitFor({ state: "attached" });
    await sleep(1200);

    // The page, its artboard put by itself at 1×.
    const shown = await ctx.newPage();
    await shown.goto(`${base}/b/${boardId}`);
    await shown.locator(".vw-live-tree [data-node-id]").first().waitFor({ state: "attached" });
    await shown.setViewportSize({ width: 900, height: 1500 });
    await shown.evaluate((id) => {
      const live = document.querySelector<HTMLElement>(`.vw-live-tree[data-node-id="${id}"]`)!;
      const wrap = live.closest<HTMLElement>(".vw-artboard-wrap")!;
      live.closest(".vw-artboard-box")!.classList.remove("lod");
      for (const x of wrap.querySelectorAll(".vw-lod-img,.vw-artboard-lbl")) x.remove();
      document.body.replaceChildren(wrap);
      wrap.style.cssText = "position:absolute;left:0;top:0";
      document.documentElement.style.cssText = document.body.style.cssText = "overflow:visible;height:auto;background:#fff";
    }, everything);
    await sleep(1500);
    const seen = await shown.screenshot();
    save(`${name}-page.png`, seen);
    // (What's in vw is of the window, 900 wide here as in the app's picture.)
    const d1 = differs(at1, seen, 4, 30);
    check(d1 < Math.max(limit, 0.8), `${name}: the shared page looks as the board does in the app (${d1}% differs)`);
    await shown.close();

    for (const [what, id] of [["an artboard with one of everything", everything], ["one 19,200 px long", long], ["one 19,200 px wide", wide], ["a frame with a mask in it", layer("Masked")], ["words over a picture", layer("Headline")], ["a turned layer", layer("Turned")], ["glass over a picture", layer("Glass ground")]] as const) {
      const png = await exported(page, id, "PNG");
      save(`${name}-${what.replace(/\W+/g, "-")}.png`, png);
      save(`want-${what.replace(/\W+/g, "-")}.png`, want(id));
      const d = differs(want(id), png);
      const f = decodePng(png);
      // (WebKit sets letters a pixel apart here and there: where big ones are all there is, more of it differs.)
      check(d < (name === "WebKit" && id === layer("Headline") ? 8 : limit), `${name}: PNG 2× of ${what} is the app's export (${f.width}×${f.height}, ${d}% differs)`);
    }
    const svg = (await exported(page, everything, "SVG")).toString("utf8");
    save(`${name}.svg`, svg);
    const own = await alone(browser, svg);
    save(`${name}-svg.png`, own);
    const d2 = differs(at1, own, 4, 30);
    check(d2 < Math.max(limit, 0.8), `${name}: the SVG looks the same opened by itself, with nothing from outside it (${d2}% differs)`);
    const uses = svg.match(/data:image\/png;base64,/g)?.length ?? 0;
    check(uses <= 4 && svg.length < 1.5 * (4 / 3) * (readFileSync(photo).length * 1 + readFileSync(tile).length) + 1_500_000, `${name}: a picture three layers show is in the file once (${uses} pictures, ${(svg.length / 1e6).toFixed(2)} MB)`);
    const vector = (await exported(page, layer("Badge"), "SVG")).toString("utf8");
    check(/^<svg /.test(vector) && !/foreignObject|var\(|currentcolor|data-/i.test(vector) && /228, 87, 46|e4572e/i.test(vector) && /viewBox="0 0 28 28"/.test(vector), `${name}: a vector saves as a plain vector, its tokens as colours`);
    check(!errors.length, `${name}: no errors on the way${errors.length ? `: ${errors.slice(0, 3).join(" | ").slice(0, 300)}` : ""}`);

    await browser.close();
  }

  // Changes arriving live, each drawn as the whole would be.
  {
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1500, height: 1600 } });
    await page.addInitScript("globalThis.__name = (f) => f");
    // (Changes arrive live for people who are signed in.)
    await signIn("viewer@example.com", (p, data) => page.context().request.post(base + p, { headers: { Origin: base }, data }));
    await page.goto(`${base}/b/${boardId}`);
    await page.locator(".vw-live-tree [data-node-id]").first().waitFor({ state: "attached" });
    await sleep(1200);
    // Zoomed far out, artboards show as their pictures: a click still finds the layer under it, and shows its artboard live.
    await page.evaluate(() => {
      for (const box of document.querySelectorAll(".vw-artboard-box")) box.append(Object.assign(document.createElement("img"), { className: "vw-lod-img", src: "data:image/gif;base64,R0lGODlhAQABAAAAACw=" }));
    });
    const spot = await page.evaluate((id) => {
      const r = document.querySelector(`[data-node-id="${id}"]`)!.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }, layer("Turned"));
    await page.mouse.move(spot.x, spot.y);
    await page.mouse.wheel(0, 0.01);
    await sleep(200);
    const far = await page.locator(".vw-artboard-box.lod").count();
    const now = await page.evaluate((id) => {
      const box = document.querySelector(`[data-node-id="${id}"]`)!.closest(".vw-artboard-box")!;
      box.classList.remove("lod");
      const r = document.querySelector(`[data-node-id="${id}"]`)!.getBoundingClientRect();
      box.classList.add("lod");
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }, layer("Turned"));
    await page.mouse.click(now.x, now.y);
    await sleep(200);
    const picked = await page.evaluate(() => {
      const r = document.querySelector(".vw-sel-box:not(.hover)")?.getBoundingClientRect();
      return { id: document.querySelector<HTMLElement>(".vw-layer-row.on")?.dataset.id, w: r?.width ?? 0, x: r ? r.left + r.width / 2 : 0, y: r ? r.top + r.height / 2 : 0 };
    });
    check(
      far === 3 && picked.id === layer("Turned") && picked.w > 3 && Math.hypot(picked.x - now.x, picked.y - now.y) < 2 && (await page.locator(".vw-artboard-box.lod").count()) === 3,
      `zoomed far out, a click finds the layer in an artboard's picture, and its box is drawn round it (${JSON.stringify({ far, ...picked })})`,
    );

    // The Code tab gives a vector as the app does (its size and its parts), laid out and coloured.
    await page.evaluate((id) => {
      const row = () => document.querySelector<HTMLElement>(`.vw-layer-row[data-id="${id}"]`);
      for (let i = 0; i < 400 && !row(); i++) document.querySelector<HTMLElement>(".vw-layer-row button.tw:not(.open)")?.click();
      row()!.click();
    }, layer("Badge"));
    await page.locator(".vw-rtab", { hasText: "Code" }).click();
    const code = await page.evaluate(() => {
      const lines = [...document.querySelectorAll<HTMLElement>(".vw-code .cv-line")];
      return { text: lines.map((l) => l.textContent).join("\n"), colours: new Set([".cv-t", ".cv-a", ".cv-v"].map((q) => getComputedStyle(document.querySelector(`.vw-code ${q}`)!).color)).size };
    });
    save("code.png", await page.screenshot());
    check(/\n  width: 140px;\n/.test(code.text) && code.text.includes("--brand:") && /<circle\b/.test(code.text) && /<path\b/.test(code.text) && code.colours === 3, `the Code tab gives a vector with its size and its parts, laid out and coloured (${code.text.split("\n").length} lines, ${code.colours} colours)`);
    await page.locator(".vw-rtab", { hasText: "Inspect" }).click();

    const ws = new WebSocket(`ws://localhost:${port}/live?board=${boardId}`, { headers: { Authorization: `Bearer ${token}` } });
    const acks: string[] = [];
    let welcome = false;
    ws.on("message", (d) => {
      const m = JSON.parse(String(d));
      if (m.t === "welcome") welcome = true;
      if (m.t === "ack") acks.push(m.id);
    });
    for (let i = 0; i < 60 && !welcome; i++) await sleep(100);
    const steps: [string, unknown[]][] = [
      ["a colour and a size", [{ op: "set", id: layer("Turned"), style: { background: "#0a7d4f", width: "240px" } }]],
      ["words", [{ op: "set", id: layer("Headline"), text: "Changed <b>live</b>" }]],
      ["a token", [{ op: "token", name: "--brand", value: "#2f4bff" }]],
      ["a layer inside a mask", [{ op: "set", id: layer("Pill"), style: { borderRadius: "10px" } }]],
      ["a shader's place", [{ op: "set", id: layer("Shader"), style: { borderRadius: "70px" } }]],
      ["a property taken off", [{ op: "set", id: layer("Plain"), style: { fontSize: null } }]],
    ];
    for (const [what, ops] of steps) {
      ws.send(JSON.stringify({ t: "ops", id: what, ops }));
      for (let i = 0; i < 60 && !acks.includes(what); i++) await sleep(50);
      await sleep(250);
      const off = await page.evaluate(async (root) => {
        // What's on the page against the board drawn afresh, leaving out what the runtimes write.
        const { renderNodeTree } = (await import("/web/render.js" as string)) as { renderNodeTree: (...a: unknown[]) => HTMLElement };
        const id = location.pathname.split("/").pop()!;
        const r = (await (await fetch(`/api/boards/${id}`)).json()) as Record<string, unknown>;
        const doc = (r.doc ?? (r.board as Record<string, unknown>)?.doc ?? r.board) as object;
        const live = document.querySelector(`.vw-live-tree[data-node-id="${root}"]`)!;
        const strip = (el: Element) => {
          const c = el.cloneNode(true) as HTMLElement;
          c.classList.remove("vw-live-tree");
          for (const x of [c, ...c.querySelectorAll<HTMLElement>("*")]) {
            if (x.dataset?.shader !== undefined || x.dataset?.glass !== undefined || x.dataset?.effects !== undefined) x.replaceChildren(), x.removeAttribute("style");
            if (!x.getAttribute("class")) x.removeAttribute("class");
            if (x.style) x.setAttribute("style", x.style.cssText);
          }
          for (const a of ["style", "class"]) c.removeAttribute(a);
          return c.innerHTML;
        };
        const [a, b] = [strip(live), strip(renderNodeTree(doc, root, id, true))];
          let i = 0;
          while (a[i] === b[i] && i < a.length) i++;
          return a === b ? "" : `…${a.slice(Math.max(0, i - 60), i + 90)}\n     ≠ …${b.slice(Math.max(0, i - 60), i + 90)}`;
      }, everything);
      check(acks.includes(what) && !off, `a live change (${what}) draws as the whole board would${off ? `\n     ${off}` : ""}`);
    }
    ws.close();
    await browser.close();
  }

  // A board made to run something in whoever opens it.
  const bad = (id: string, over: object) => ({ id, type: "frame", name: id, parent: "root", children: [], style: { width: "100px", height: "40px" }, ...over });
  const P = "window.__ran=1";
  const nodes = {
    root: { id: "root", type: "frame", name: `"><img src=x onerror="${P}">`, parent: null, children: ["a", "b", "c", "d", "e", "f", "g"], style: { width: "600px", height: "600px", background: `#fff"><script>${P}</script>` } },
    a: bad("a", { type: "text", text: `<img src=x onerror="${P}"><script>${P}</script><a href="javascript:${P}">press</a><iframe srcdoc="<script>parent.__ran=1</script>"></iframe><form action="https://evil.test"><input name="password"></form>` }),
    b: bad("b", { type: "svg", svg: `<svg viewBox="0 0 10 10" onload="${P}"><script>${P}</script><foreignObject width="10" height="10"><body xmlns="http://www.w3.org/1999/xhtml"><img src="x" onerror="${P}"/></body></foreignObject><a href="javascript:${P}"><rect width="10" height="10"/></a><animate attributeName="href" to="javascript:${P}"/><image href="x" onerror="${P}"/></svg>` }),
    c: bad("c", { type: "image", src: `x" onerror="${P}` }),
    d: bad("d", { type: "vector", tag: `rect onload=${P}`, attrs: { onload: P, width: "10", "x onclick": P } }),
    e: bad("e", { style: { width: `10px;background:url("javascript:${P}")`, 'x" onclick="window.__ran=1': "1" } }),
    f: bad("f", { shader: { preset: `x" onclick="${P}`, code: `</canvas><script>${P}</script>` } }),
    g: bad("g", { type: "video", src: `javascript:${P}`, poster: `x" onerror="${P}` }),
  };
  const { id: badId } = await share({ pages: [{ id: "p1", name: "Page 1", children: ["root"] }], nodes: nodes as unknown as Board["nodes"], tokens: [{ name: `--x`, value: `red}</style><script>${P}</script><style>{` }] });
  const browser = await chromium.launch();
  const page = await browser.newPage({ acceptDownloads: true });
  await page.addInitScript("globalThis.__name = (f) => f");
  await page.goto(`${base}/b/${badId}`);
  await page.locator(".vw-live-tree").first().waitFor({ state: "attached" });
  await sleep(800);
  const saved = await exported(page, "root", "SVG").catch(() => Buffer.from(""));
  // Its code is shown as words, never as a part of the page.
  await page.locator(".vw-rtab", { hasText: "Code" }).click();
  const shownCode = await page.evaluate(() => {
    const pre = document.querySelector(".vw-code")!;
    const odd = [...pre.querySelectorAll("*")].filter((x) => x.localName !== "span" || [...x.attributes].some((a) => !["class", "style"].includes(a.name)) || !/^(--in:\d+|--c:[#\w(),.%\s/]+)?$/.test(x.getAttribute("style") ?? ""));
    return { lines: pre.children.length, odd: odd.length };
  });
  check(shownCode.lines > 3 && !shownCode.odd, `and a hostile board's code shows as words (${JSON.stringify(shownCode)})`);
  const found = await page.evaluate(() => {
    const t = document.querySelector(".vw-live-tree")!;
    const all = [t, ...t.querySelectorAll("*")];
    return {
      ran: (window as unknown as { __ran?: number }).__ran,
      tags: all.map((x) => x.localName).filter((n) => /^(script|iframe|form|input|foreignobject|animate|object|embed|style|link|meta|base)$/i.test(n)),
      attrs: all.flatMap((x) => [...x.attributes].filter((a) => /^on/i.test(a.name) || /^\s*javascript:/i.test(a.value) || (x.localName === "a" && /href/.test(a.name))).map((a) => `${x.localName} ${a.name}`)),
      text: t.textContent?.includes("press"),
    };
  });
  check(!found.ran && !found.tags.length && !found.attrs.length && found.text, `nothing in a hostile board runs, and its words still show (${JSON.stringify(found)})`);
  save("hostile.svg", saved);
  const left = await page.evaluate((svg) => {
    const doc = new DOMParser().parseFromString(svg, "image/svg+xml");
    return [...doc.querySelectorAll("*")].flatMap((x) => [...(/^(script|iframe|form|input|animate|parsererror)$/i.test(x.localName) ? [x.localName] : []), ...[...x.attributes].filter((a) => /^on/i.test(a.name) || /^\s*javascript:/i.test(a.value)).map((a) => `${x.localName} ${a.name}`)]);
  }, saved.toString("utf8"));
  check(saved.length > 500 && !left.length, `nor is any of it in what's saved from it${left.length ? ` (${left.join(", ")})` : ""}`);
  await browser.close();
} catch (e) {
  console.error(e);
  failed++;
} finally {
  await closeBrowser();
  await server.close?.();
  pg.kill("SIGINT");
  await sleep(600);
  rmSync(dir, { recursive: true, force: true });
}
console.log(failed ? `\n${failed} web check${failed === 1 ? "" : "s"} failed.` : "\nAll web checks passed.");
process.exit(failed ? 1 : 0);
