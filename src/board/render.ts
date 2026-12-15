/**
 * Drawing boards in headless Chrome: a layer as a picture (for agents to look at, for exports and
 * thumbnails) and where every layer ended up (for agents to check a layout by numbers).
 *
 * A layer is always drawn inside its whole artboard, so it looks as it does on the canvas (its
 * inherited fonts and colours, a size that fills its parent), then cut out.
 */
import { existsSync, readFileSync } from "node:fs";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { newPage, scriptedDrawingReady, withBrowserLock } from "../render/browser.js";
import { ensureBoardTeamAssets } from "../cloud/client.js";
import { convertImage, longestSide } from "../util/imageops.js";
import { joinPngs, type PngPiece } from "../util/png.js";
import { BOARD_CSS, BOARD_TEXT, fontFaceCss, fontFamilies, fontLinks, nodeHtml, pxValue, rootOf, styleText, tokenCss, type Board } from "./core.js";
import { loadMaskFonts, subtree } from "./core.js";

// ---------------------------------------------------------------------------------------------
// Shaders: a page showing shaders carries the script that draws them (the Studio's own,
// src/studio/ui/board-shader-runtime.js) as its first script.

let runtimeText: string | undefined;
/** The shader runtime's source, read once (from the build, or from the source when running from it). */
export function shaderRuntime(): string {
  if (runtimeText !== undefined) return runtimeText;
  const here = path.dirname(fileURLToPath(import.meta.url));
  const file = [path.join(here, "..", "studio", "ui", "board-shader-runtime.js"), path.join(here, "..", "..", "src", "studio", "ui", "board-shader-runtime.js")].find((f) => existsSync(f));
  runtimeText = file ? readFileSync(file, "utf8") : "";
  return runtimeText;
}

/** Whether any shown layer in these is a shader. */
const hasShaders = (board: Board, ids: string[]) => ids.some((id) => subtree(board, id).some((x) => board.nodes[x]?.shader && !board.nodes[x].hidden));

let effectsRuntimeText: string | undefined;
/** The optical/layer effects runtime's source, read once. */
export function effectsRuntime(): string {
  if (effectsRuntimeText !== undefined) return effectsRuntimeText;
  const here = path.dirname(fileURLToPath(import.meta.url));
  const file = [path.join(here, "..", "studio", "ui", "board-effects-runtime.js"), path.join(here, "..", "..", "src", "studio", "ui", "board-effects-runtime.js")].find((f) => existsSync(f));
  effectsRuntimeText = file ? readFileSync(file, "utf8") : "";
  return effectsRuntimeText;
}

const hasEffects = (board: Board, ids: string[]) => ids.some((id) => subtree(board, id).some((x) => board.nodes[x]?.effects?.some((e) => !e.disabled) && !board.nodes[x].hidden));

/** The script that mounts optical/layer effects (Liquid Glass, Pattern refraction, Bloom, etc.). */
export function effectsScript(board: Board, ids: string[]): string {
  if (!hasEffects(board, ids) || !effectsRuntime()) return "";
  return `<script data-board-effects>${effectsRuntime().replace(/<\/script/gi, "<\\/script")}\nBoardEffects.auto();</script>`;
}

/**
 * The script that draws a page's shaders, or nothing when it has none: "live" plays them
 * (Preview, a page copied out), "still" draws each once at its time (pictures of the board).
 */
export function shaderScript(board: Board, ids: string[], mode: "live" | "still"): string {
  const sh = !hasShaders(board, ids) || !shaderRuntime()
    ? ""
    : `<script data-board-shaders>${shaderRuntime().replace(/<\/script/gi, "<\\/script")}\nBoardShaders.auto(${JSON.stringify(mode === "still" ? { mode, badges: false } : { mode })});</script>`;
  return sh + effectsScript(board, ids);
}

/**
 * The web fonts a board's text masks use, put inside their pictures before the board is drawn (an
 * SVG drawn as an image can't load fonts). Offline, or slow, it gives up after a few seconds and the
 * words draw in the next font of their list.
 */
export async function maskFontsFor(board: Board): Promise<void> {
  if (!Object.values(board.nodes).some((n) => n.mask && n.type === "text")) return;
  await Promise.race([loadMaskFonts(board, globalThis.fetch as never, { node: true }).catch(() => false), new Promise((r) => setTimeout(r, 8000))]);
}

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
  /** A grid's tracks as drawn, in px (grid-template-columns and -rows as the browser worked them out). */
  columns?: string;
  rows?: string;
}

const srcUrl = (src: string, teamAssets?: Map<string, string>) => {
  const mapped = teamAssets?.get(src) ?? src;
  return /^(https?:|data:|blob:|file:)/i.test(mapped) ? mapped : pathToFileURL(mapped).href;
};

/** A page of HTML with one artboard at the top left, as the canvas draws it. */
export function artboardDocument(board: Board, rootId: string, teamAssets?: Map<string, string>): string {
  const resolve = (s: string) => srcUrl(s, teamAssets);
  const links = fontLinks(fontFamilies(board, [rootId]), board.fonts)
    .map((href) => `<link rel="stylesheet" href="${href}">`)
    .join("");
  const art = nodeHtml(board, rootId, { ids: true, src: resolve, still: true, code: true });
  return `<!doctype html><html><head><meta charset="utf-8">${shaderScript(board, [rootId], "still")}${links}<style>${fontFaceCss(board, resolve)}${BOARD_CSS}html,body{margin:0;background:transparent}:root{${tokenCss(board)}}#bd-root{position:absolute;left:0;top:0;${BOARD_TEXT}}#bd-root>*{position:relative!important;left:auto!important;top:auto!important}</style></head><body><div id="bd-root">${art}</div></body></html>`;
}

/** What a layer takes from the layers around it, so a frame previewed by itself still looks as it does in place. */
const INHERITED = ["fontFamily", "fontSize", "fontWeight", "fontStyle", "lineHeight", "letterSpacing", "wordSpacing", "color", "textAlign", "textTransform", "whiteSpace", "direction"];

/**
 * A frame by itself as a web page, to open in a browser and use: the board's fonts and tokens,
 * pictures from `src`, and what it inherits from its parents. A desktop-size frame (PAGE_WIDTH or
 * wider) is the page: it fills the window, edge to edge and at least as tall. Anything smaller (a
 * phone, a card) keeps its size, centred on a quiet backdrop. Neither is ever wider than the window,
 * so narrowing it shows how the frame reflows. It updates itself when the board changes.
 */
const PAGE_WIDTH = 1024;

export function previewDocument(board: Board, id: string, opts: { width?: number; src: (src: string) => string }): string {
  const n = board.nodes[id];
  const inherit: Record<string, string> = {};
  for (let p = n.parent ? board.nodes[n.parent] : undefined; p; p = p.parent ? board.nodes[p.parent] : undefined)
    for (const k of INHERITED) if (p.style?.[k] && !(k in inherit)) inherit[k] = String(p.style[k]);
  const own = /^\s*[\d.]+px\s*$/.test(String(n.style?.width ?? "")) ? pxValue(n.style.width) : undefined;
  const w = Math.round(own ?? opts.width ?? 0) || undefined;
  const links = fontLinks(fontFamilies(board, [rootOf(board, id)]), board.fonts)
    .map((href) => `<link rel="stylesheet" href="${href}">`)
    .join("");
  const body = nodeHtml(board, id, { ids: true, hidden: true, src: opts.src, code: true });
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const page = (w ?? 0) >= PAGE_WIDTH;
  const css =
    `${fontFaceCss(board, opts.src)}${BOARD_CSS}:root{${tokenCss(board)}}html,body{margin:0}body{min-height:100vh;background:#e9e9ec;` +
    (page
      ? `}#bd-frame{width:100%;`
      : w
        ? `padding:clamp(0px,calc((100vw - ${w}px) / 2),48px) 0;}#bd-frame{width:${w}px;`
        : `padding:48px 0;}#bd-frame{width:fit-content;`) +
    `max-width:100%;margin:0 auto;${BOARD_TEXT};${styleText(inherit)}}#bd-frame>*{position:relative!important;left:auto!important;top:auto!important;max-width:100%${page ? ";width:100%!important;min-height:100vh" : ""}}[data-gp-click]{cursor:pointer}video{cursor:pointer}.bd-pov{position:fixed;inset:0;z-index:999;display:flex}.bd-pov.center{align-items:center;justify-content:center}.bd-pov.top{align-items:flex-start;justify-content:center}.bd-pov.bottom{align-items:flex-end;justify-content:center}.bd-pov.left{align-items:stretch;justify-content:flex-start}.bd-pov.right{align-items:stretch;justify-content:flex-end}.bd-pov-bg{position:absolute;inset:0;background:#000}.bd-pov-body{position:relative;z-index:1;max-width:100%;max-height:100%;overflow:auto}.bd-pov-body>*{position:relative!important;left:auto!important;top:auto!important;margin:0!important}`;
  // Videos that autoplay with sound start without it when the browser won't allow sound before a click.
  // Supports structured prototype interactions (click, hover, press, enter) and live-reloads when the board changes.
  const bid = encodeURIComponent(board.id);
  const live = `<script>(()=>{const bid=${JSON.stringify(bid)};const safeUrl=(u)=>{if(!u||typeof u!=="string")return false;try{const p=new URL(u.trim()).protocol;return p==="http:"||p==="https:"||p==="mailto:"}catch{return false}};const ixOf=(el,tr)=>{const raw=el?.getAttribute?.("data-interactions");if(!raw)return[];try{return JSON.parse(raw).filter((x)=>x&&!x.disabled&&(!tr||x.trigger===tr))}catch{return[]}};const mark=(r)=>{for(const el of r.querySelectorAll("[data-interactions]")){if(ixOf(el).some((x)=>x.trigger==="click"||x.trigger==="press"))el.setAttribute("data-gp-click","1")}};const play=(r=document)=>{for(const v of r.querySelectorAll("video[autoplay]"))if(v.offsetParent!==null)v.play().catch(()=>{v.muted=true;v.play().catch(()=>{})})};const shaders=(d,r=document)=>{if(window.BoardShaders)return BoardShaders.scan(r);const s=d?.querySelector("script[data-board-shaders]");if(s){const n=document.createElement("script");n.textContent=s.textContent;document.head.appendChild(n)}};const effects=(d,r=document)=>{if(window.BoardEffects)return BoardEffects.scan(r);const s=d?.querySelector("script[data-board-effects]");if(s){const n=document.createElement("script");n.textContent=s.textContent;document.head.appendChild(n)}};let timers=[],ovs=[],hovers=new Map(),presses=new Map(),protoDoc=null,coreMod=null;const clearT=()=>{timers.forEach(clearTimeout);timers=[]};const closeOv=()=>{const o=ovs.pop();if(!o)return false;o.remove();return true};const swapFrame=async(url,push)=>{try{const res=await fetch(url,{cache:"no-store"});if(!res.ok)return;const d=new DOMParser().parseFromString(await res.text(),"text/html");const f=d.getElementById("bd-frame");if(!f)return;while(ovs.length)ovs.pop().remove();clearT();hovers.clear();presses.clear();document.getElementById("bd-frame").replaceWith(f);const c=d.getElementById("bd-css");if(c)document.getElementById("bd-css").textContent=c.textContent;document.title=d.title;if(push)history.pushState({},"",url);window.scrollTo(0,0);boot(f,d)}catch{}};const ensureCore=async()=>{if(!coreMod)coreMod=await import("/ui/board-core.js");if(!protoDoc){const r=await fetch("/api/board?id="+bid,{cache:"no-store"});if(r.ok)protoDoc=await r.json()}return coreMod&&protoDoc};const runVar=async(tid,ix)=>{if(!await ensureCore())return null;const findInst=(id)=>{let c=id;for(let i=0;i<64&&c;i++){const n=protoDoc.nodes?.[c];if(!n)return null;if(n.instanceOf)return c;c=n.parent}return null};const instId=ix.target&&protoDoc.nodes?.[ix.target]?.instanceOf?ix.target:findInst(tid);if(!instId)return null;const prev=protoDoc.nodes[instId].instanceOf;let next=ix.variantId;if(!next&&ix.variant){const sid=coreMod.componentSetOf(protoDoc,prev);if(!sid)return null;const cur={...coreMod.variantPropsOf(protoDoc,prev),...ix.variant};next=coreMod.findVariant(protoDoc,sid,cur)?.id}if(!next||next===prev)return null;const swap=(to)=>{const ops=coreMod.swapVariantOps(protoDoc,instId,to);protoDoc=coreMod.applyOps(protoDoc,ops).board;const h=coreMod.nodeHtml(protoDoc,instId,{ids:true,hidden:true,code:true,src:(s)=>/^(https?:|data:|blob:|\\/)/.test(s)?s:"/file?path="+encodeURIComponent(s)});const t=document.createElement("template");t.innerHTML=h.trim();const old=document.querySelector('[data-id="'+CSS.escape(instId)+'"]');if(old&&t.content.firstElementChild){const ne=t.content.firstElementChild;old.replaceWith(ne);mark(ne.parentElement||document);play(ne);shaders(null,ne);effects(null,ne)}};swap(next);return()=>{if(protoDoc.nodes?.[instId]?.instanceOf===next)swap(prev)}};const tog=(id,mode)=>{const el=document.querySelector('[data-id="'+CSS.escape(id)+'"]');if(!el)return null;const was=getComputedStyle(el).display==="none";const hide=mode==="hide"?true:mode==="show"?false:!was;if(hide===was)return null;if(hide){if(el.dataset.gpDisp===undefined)el.dataset.gpDisp=el.style.display;el.style.display="none"}else{el.style.display=el.dataset.gpDisp||"";play(el);shaders(null,el);effects(null,el)}return()=>{const cur=getComputedStyle(el).display==="none";if(cur===hide)tog(id,was?"hide":"show")}};const run=async(id,ix)=>{if(ix.action==="navigate"&&ix.target){const u=new URL(location.href);u.searchParams.set("board",decodeURIComponent(bid));u.searchParams.set("node",ix.target);u.searchParams.delete("w");swapFrame(u.toString(),true)}else if(ix.action==="back"){if(!closeOv())history.back()}else if(ix.action==="overlay"&&ix.target){const u="/board/preview?board="+bid+"&node="+encodeURIComponent(ix.target);const res=await fetch(u,{cache:"no-store"});if(!res.ok)return;const d=new DOMParser().parseFromString(await res.text(),"text/html");const inner=d.querySelector("#bd-frame>*");if(!inner)return;const ov=document.createElement("div");ov.className="bd-pov "+(ix.position||"center");const bg=document.createElement("div");bg.className="bd-pov-bg";bg.style.opacity=String(ix.backdrop??0.45);if(ix.closeOutside!==false)bg.onclick=()=>closeOv();const bd=document.createElement("div");bd.className="bd-pov-body";bd.appendChild(inner);ov.append(bg,bd);document.body.appendChild(ov);ovs.push(ov);boot(bd,d)}else if(ix.action==="closeOverlay"){closeOv()}else if(ix.action==="toggle"){return tog(ix.target||id,ix.mode||"toggle")}else if(ix.action==="scroll"&&ix.target){document.querySelector('[data-id="'+CSS.escape(ix.target)+'"]')?.scrollIntoView({behavior:"smooth",block:"start"})}else if(ix.action==="url"&&safeUrl(ix.url)){window.open(ix.url,"_blank","noopener,noreferrer")}else if(ix.action==="variant"){return await runVar(id,ix)}return null};const boot=(r,d)=>{mark(r);play(r);if(d){shaders(d,r);effects(d,r)}for(const el of r.querySelectorAll("[data-interactions]")){const id=el.getAttribute("data-id");for(const ix of ixOf(el,"enter"))timers.push(setTimeout(()=>{if(el.isConnected)run(id,ix)},Math.max(0,Number(ix.delay)||0)))}};const chain=(t)=>{const a=[];let el=t instanceof Element?t.closest("[data-id]"):null;while(el){a.push(el);el=el.parentElement?.closest("[data-id]")}return a};document.addEventListener("click",(e)=>{const els=chain(e.target);for(const el of els){const list=ixOf(el,"click");if(list.length){e.preventDefault();list.forEach((ix)=>run(el.getAttribute("data-id"),ix));return}}const v=e.target instanceof Element?e.target.closest("video"):null;if(v){if(v.paused)v.play().catch(()=>{v.muted=true;v.play().catch(()=>{})});else v.pause()}});document.addEventListener("pointermove",(e)=>{const els=chain(e.target);const set=new Set(els.map((x)=>x.getAttribute("data-id")));for(const[id,fns]of[...hovers.entries()])if(!set.has(id)){hovers.delete(id);fns.forEach((f)=>f())}for(const el of els){const id=el.getAttribute("data-id");if(!id||hovers.has(id))continue;const list=ixOf(el,"hover");if(!list.length)continue;const fns=[];hovers.set(id,fns);list.forEach((ix)=>{Promise.resolve(run(id,ix)).then((fn)=>{if(fn&&ix.revert!==false){if(hovers.has(id))fns.push(fn);else fn()}})})}});document.addEventListener("pointerdown",(e)=>{for(const el of chain(e.target)){const list=ixOf(el,"press");if(!list.length)continue;const id=el.getAttribute("data-id");const fns=[];presses.set(id,fns);list.forEach((ix)=>{Promise.resolve(run(id,ix)).then((fn)=>{if(fn&&ix.revert!==false){if(presses.has(id))fns.push(fn);else fn()}})});break}});const rel=()=>{for(const[,fns]of presses)fns.forEach((f)=>f());presses.clear()};addEventListener("pointerup",rel);addEventListener("pointercancel",rel);addEventListener("keydown",(e)=>{if(e.key==="Escape")closeOv()});addEventListener("popstate",()=>swapFrame(location.href,false));boot(document.getElementById("bd-frame"));let rev=${board.rev};setInterval(async()=>{if(document.hidden)return;try{const r=await(await fetch("/api/board/rev?id="+bid)).json();if(r.rev<=rev)return;rev=r.rev;protoDoc=null;await swapFrame(location.href,false)}catch{}},1000)})()</script>`;
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(n.name)} · ${esc(board.name)}</title>${shaderScript(board, [id], "live")}${links}<style id="bd-css">${css}</style></head><body><div id="bd-frame">${body}</div>${live}</body></html>`;
}

/**
 * The most pixels a side drawn at once. The browser draws a picture on one surface of the graphics
 * card, and past the card's largest (16,384 px on most, 8,192 drawn in software) it starts again from
 * the top without a word: a 7,283 px page at 3× came out as its first 5,461 px and then its top again.
 */
const MAX_SIDE = 8000;

interface Piece {
  /** What to draw, in CSS px from the start. */
  from: number;
  size: number;
  /** The pixels of it to use: the rest is there for what's beside it to show through (below). */
  skip: number;
  keep?: number;
}

/**
 * Cut a length of CSS px into pieces of no more than `most` pixels. Each is drawn with `around` CSS
 * px of its neighbours at either end, to be trimmed off: a layer that blurs what's behind it
 * (backdrop-filter) sees only what's drawn, so a piece cut exactly would show a line where it ends.
 * Pieces start and meet on whole pixels.
 */
export function pieces(length: number, scale: number, most = MAX_SIDE, around = 0): Piece[] {
  if (length * scale <= most) return [{ from: 0, size: length, skip: 0 }];
  let unit = 1;
  while (unit < 100 && Math.abs(unit * scale - Math.round(unit * scale)) > 1e-6) unit++;
  const fits = Math.floor(most / scale / unit);
  const edge = Math.min(Math.ceil(around / unit), Math.floor(fits / 4));
  const step = Math.max(1, fits - 2 * edge) * unit;
  const out: Piece[] = [];
  for (let at = 0; at < length; at += step) {
    const from = Math.max(0, at - edge * unit);
    const last = at + step >= length;
    out.push({ from, size: Math.min(length, at + step + edge * unit) - from, skip: Math.round((at - from) * scale), keep: last ? undefined : Math.round(step * scale) });
  }
  return out;
}

interface Drawn {
  /** Each layer's box, relative to the artboard's top left. */
  boxes: Record<string, Box>;
  /** PNG or JPEG bytes of each layer asked for. */
  images: Record<string, Buffer>;
}

/**
 * Draw an artboard and cut out the layers asked for (all on that artboard). `scale` is pixels per
 * CSS pixel; `maxEdge` shrinks it so no picture is longer than that on its longer side.
 */
export async function drawArtboard(board: Board, rootId: string, ids: string[], opts: { scale?: number; maxEdge?: number; format?: "png" | "jpeg"; quality?: number; transparent?: boolean; /** The most pixels a side drawn at once (tests make it small). */ maxSide?: number } = {}): Promise<Drawn> {
  const dir = await mkdtemp(path.join(tmpdir(), "screenshotter-board-"));
  const file = path.join(dir, "board.html");
  const teamAssets = await ensureBoardTeamAssets(board).catch(() => new Map<string, string>());
  await maskFontsFor(board);
  await writeFile(file, artboardDocument(board, rootId, teamAssets));
  try {
    return await withBrowserLock(async () => {
      const page = await newPage();
      try {
        await page.setViewport({ width: 1600, height: 1000, deviceScaleFactor: 1 });
        await page.goto(pathToFileURL(file).href, { waitUntil: "load", timeout: 60_000 });
        const settle = () =>
          page
            .evaluate(async () => {
              await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 6000))]);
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
            })
            .then(() => scriptedDrawingReady(page));
        await settle();
        const measure = () =>
          page.evaluate(() => {
            const out: Record<string, { x: number; y: number; width: number; height: number; columns?: string; rows?: string }> = {};
            const root = document.querySelector("#bd-root > [data-id]") as HTMLElement | null;
            const o = root?.getBoundingClientRect() ?? { left: 0, top: 0 };
            for (const el of Array.from(document.querySelectorAll<HTMLElement>("[data-id]"))) {
              const r = el.getBoundingClientRect();
              out[el.dataset.id!] = { x: Math.round((r.left - o.left) * 100) / 100, y: Math.round((r.top - o.top) * 100) / 100, width: Math.round(r.width * 100) / 100, height: Math.round(r.height * 100) / 100 };
              // A grid's tracks as drawn (px), for agents measuring one.
              const cs = getComputedStyle(el);
              if (/grid/.test(cs.display)) Object.assign(out[el.dataset.id!], { columns: cs.gridTemplateColumns, rows: cs.gridTemplateRows });
            }
            return out;
          });
        let boxes = await measure();
        const art = boxes[rootId] ?? { x: 0, y: 0, width: 1, height: 1 };
        // Room for the whole artboard, drawn at the scale asked for.
        let scale = opts.scale ?? 1;
        if (opts.maxEdge) {
          const longest = Math.max(1, ...ids.map((id) => Math.max(boxes[id]?.width ?? 0, boxes[id]?.height ?? 0)));
          scale = Math.min(scale, opts.maxEdge / longest);
        }
        scale = Math.max(0.05, Math.min(4, scale));
        await page.setViewport({ width: Math.max(1, Math.ceil(art.width)), height: Math.max(1, Math.ceil(art.height)), deviceScaleFactor: scale });
        await page.bringToFront().catch(() => undefined);
        await settle();
        boxes = await measure();
        const images: Record<string, Buffer> = {};
        // How far a layer sees past itself, for pictures drawn in pieces: a blur reaches three times its radius.
        const around = await page.evaluate(() => Math.max(200, ...Array.from(document.querySelectorAll("[data-id]"), (el) => 3 * Math.max(0, ...Array.from(getComputedStyle(el).backdropFilter.matchAll(/blur\(([\d.]+)px\)/g), (m) => Number(m[1]))))));
        for (const id of ids) {
          const b = boxes[id];
          if (!b || b.width < 0.5 || b.height < 0.5) continue;
          const jpeg = opts.format === "jpeg";
          const quality = opts.quality ?? 90;
          // Whole CSS px, as page.screenshot rounds a clip itself.
          const x = Math.round(b.x);
          const y = Math.round(b.y);
          const across = pieces(Math.round(b.x + b.width - x), scale, opts.maxSide, around);
          const down = pieces(Math.round(b.y + b.height - y), scale, opts.maxSide, around);
          const shot = async (h: Piece, v: Piece, type: "png" | "jpeg") =>
            Buffer.from(
              await page.screenshot({
                type,
                quality: type === "jpeg" ? quality : undefined,
                clip: { x: x + h.from, y: y + v.from, width: h.size, height: v.size },
                omitBackground: opts.transparent ?? true,
                captureBeyondViewport: true,
              }),
            );
          if (across.length === 1 && down.length === 1) {
            images[id] = await shot(across[0], down[0], jpeg ? "jpeg" : "png");
            continue;
          }
          const longest = Math.round(Math.max(b.width, b.height) * scale);
          if (jpeg && longest > longestSide()) throw new Error(`"${board.nodes[id]?.name ?? id}" would be ${longest.toLocaleString("en")} px long, and a JPEG made here can't be over ${longestSide().toLocaleString("en")}. Export it as a PNG, or at a smaller size.`);
          const rows: PngPiece[][] = [];
          for (const v of down) {
            const row: PngPiece[] = [];
            for (const h of across) row.push({ png: await shot(h, v, "png"), left: h.skip, width: h.keep, top: v.skip, height: v.keep });
            rows.push(row);
          }
          images[id] = jpeg ? await jpegOf(await joinPngs(rows, { level: 1 }), quality, dir) : await joinPngs(rows);
        }
        return { boxes, images };
      } finally {
        await page.close().catch(() => undefined);
      }
    });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/** A PNG as a JPEG, by way of files in `dir`. */
async function jpegOf(png: Buffer, quality: number, dir: string): Promise<Buffer> {
  const from = path.join(dir, "joined.png");
  const to = path.join(dir, "joined.jpg");
  await writeFile(from, png);
  await convertImage(from, to, { format: "jpeg", quality });
  return readFile(to);
}

/** Draw layers that may be on different artboards. */
export async function drawLayers(board: Board, ids: string[], opts: Parameters<typeof drawArtboard>[3] = {}) {
  const byRoot = new Map<string, string[]>();
  for (const id of ids) {
    if (!board.nodes[id]) throw new Error(`There's no layer ${id} on this board.`);
    const r = rootOf(board, id);
    byRoot.set(r, [...(byRoot.get(r) ?? []), id]);
  }
  const images: Record<string, Buffer> = {};
  const boxes: Record<string, Box> = {};
  for (const [root, list] of byRoot) {
    const d = await drawArtboard(board, root, list, opts);
    Object.assign(images, d.images);
    for (const id of list) if (d.boxes[id]) boxes[id] = d.boxes[id];
    for (const [k, v] of Object.entries(d.boxes)) boxes[k] ??= v;
  }
  return { images, boxes };
}

export interface LayoutIssue {
  kind: "clipped-text" | "overflow" | "overlap" | "zero-size";
  id: string;
  name: string;
  artboard: string;
  detail: string;
  withId?: string;
  withName?: string;
}

/**
 * Fast text-only layout audit: lays out the requested artboards/subtrees in headless Chrome
 * without taking screenshots, and flags clipped text, overflowing children, colliding siblings,
 * and zero-size visible layers.
 */
export async function auditLayers(board: Board, ids: string[]): Promise<{ checked: number; issues: LayoutIssue[] }> {
  const byRoot = new Map<string, string[]>();
  for (const id of ids) {
    if (!board.nodes[id]) throw new Error(`There's no layer ${id} on this board.`);
    const r = rootOf(board, id);
    byRoot.set(r, [...(byRoot.get(r) ?? []), id]);
  }
  const teamAssets = await ensureBoardTeamAssets(board).catch(() => new Map<string, string>());
  await maskFontsFor(board);
  const allIssues: LayoutIssue[] = [];
  let checked = 0;

  for (const [rootId, scopeIds] of byRoot) {
    const allowedSet = new Set<string>();
    for (const sid of scopeIds) for (const x of subtree(board, sid)) allowedSet.add(x);
    const allowed = [...allowedSet];
    const nodeMeta: Record<string, { type: string; name: string; parent: string | null; children: string[]; hasMaskChild: boolean }> = {};
    for (const id of allowed) {
      const n = board.nodes[id];
      if (!n || n.hidden) continue;
      const kids = (n.children ?? []).filter((c) => allowedSet.has(c) && board.nodes[c] && !board.nodes[c].hidden);
      nodeMeta[id] = {
        type: n.type,
        name: n.name,
        parent: n.parent && allowedSet.has(n.parent) ? n.parent : null,
        children: kids,
        hasMaskChild: (n.children ?? []).some((c) => Boolean(board.nodes[c]?.mask)),
      };
    }

    const dir = await mkdtemp(path.join(tmpdir(), "screenshotter-audit-"));
    const file = path.join(dir, "board.html");
    await writeFile(file, artboardDocument(board, rootId, teamAssets));
    try {
      const found = await withBrowserLock(async () => {
        const page = await newPage();
        try {
          await page.setViewport({ width: 1600, height: 1000, deviceScaleFactor: 1 });
          await page.goto(pathToFileURL(file).href, { waitUntil: "load", timeout: 60_000 });
          await page.evaluate(async () => {
            await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 6000))]);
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
          return await page.evaluate(
            (meta: typeof nodeMeta, artboardId: string) => {
              const issues: Array<{ kind: "clipped-text" | "overflow" | "overlap" | "zero-size"; id: string; name: string; artboard: string; detail: string; withId?: string; withName?: string }> = [];
              const els = new Map<string, HTMLElement>();
              const rects = new Map<string, DOMRect>();
              const styles = new Map<string, CSSStyleDeclaration>();
              for (const el of Array.from(document.querySelectorAll<HTMLElement>("[data-id]"))) {
                const id = el.dataset.id;
                if (!id || !meta[id]) continue;
                const cs = getComputedStyle(el);
                if (cs.display === "none" || cs.visibility === "hidden") continue;
                els.set(id, el);
                rects.set(id, el.getBoundingClientRect());
                styles.set(id, cs);
              }

              const num = (v: string) => {
                const n = parseFloat(v);
                return Number.isFinite(n) ? n : 0;
              };
              const isClip = (ov: string) => ov === "hidden" || ov === "clip";
              const isScroll = (ov: string) => ov === "auto" || ov === "scroll";

              for (const [id, info] of Object.entries(meta)) {
                const el = els.get(id);
                const r = rects.get(id);
                const cs = styles.get(id);
                if (!el || !r || !cs) continue;

                // 1. Zero-size visible layers (ignore 1px dividers / border-only rules and vector subparts)
                if (info.type !== "vector") {
                  const hasBorderH = num(cs.borderTopWidth) + num(cs.borderBottomWidth) > 0;
                  const hasBorderW = num(cs.borderLeftWidth) + num(cs.borderRightWidth) > 0;
                  if ((r.width < 0.5 && !hasBorderW) || (r.height < 0.5 && !hasBorderH)) {
                    issues.push({
                      kind: "zero-size",
                      id,
                      name: info.name,
                      artboard: artboardId,
                      detail: `rendered ${Math.round(r.width)}×${Math.round(r.height)}px`,
                    });
                    continue;
                  }
                }

                // 2. Clipped / overflowing text inside its own box
                if (info.type === "text") {
                  const overH = el.clientHeight > 0 ? Math.round(el.scrollHeight - el.clientHeight) : 0;
                  const overW = el.clientWidth > 0 && cs.textOverflow !== "ellipsis" ? Math.round(el.scrollWidth - el.clientWidth) : 0;
                  if (overH > 3 || overW > 3) {
                    const parts: string[] = [];
                    if (overH > 3) parts.push(`height +${overH}px (box ${Math.round(el.clientHeight)}px, content ${Math.round(el.scrollHeight)}px)`);
                    if (overW > 3) parts.push(`width +${overW}px (box ${Math.round(el.clientWidth)}px, content ${Math.round(el.scrollWidth)}px)`);
                    issues.push({
                      kind: "clipped-text",
                      id,
                      name: info.name,
                      artboard: artboardId,
                      detail: `text overflows ${parts.join(" and ")}`,
                    });
                  }
                }

                // 3. Child extending outside its parent (when parent clips or is the artboard)
                if (info.parent && info.type !== "vector") {
                  const pInfo = meta[info.parent];
                  const pRect = rects.get(info.parent);
                  const pCs = styles.get(info.parent);
                  if (pInfo && pRect && pCs && !pInfo.hasMaskChild) {
                    const checkX = (info.parent === artboardId || isClip(pCs.overflowX)) && !isScroll(pCs.overflowX);
                    const checkY = (info.parent === artboardId || isClip(pCs.overflowY)) && !isScroll(pCs.overflowY);
                    const sides: string[] = [];
                    if (checkX) {
                      const oL = Math.round(pRect.left - r.left);
                      const oR = Math.round(r.right - pRect.right);
                      if (oL > 2) sides.push(`left +${oL}px`);
                      if (oR > 2) sides.push(`right +${oR}px`);
                    }
                    if (checkY) {
                      const oT = Math.round(pRect.top - r.top);
                      const oB = Math.round(r.bottom - pRect.bottom);
                      if (oT > 2) sides.push(`top +${oT}px`);
                      if (oB > 2) sides.push(`bottom +${oB}px`);
                    }
                    if (sides.length) {
                      issues.push({
                        kind: "overflow",
                        id,
                        name: info.name,
                        artboard: artboardId,
                        detail: `extends past "${pInfo.name}" (#${info.parent}) on ${sides.join(", ")}`,
                      });
                    }
                  }
                }

                // 4. Unintentional sibling overlap inside the same frame
                if (info.type === "frame" && !info.hasMaskChild && info.children.length > 1) {
                  const kids = info.children
                    .filter((cid) => meta[cid]?.type !== "vector" && rects.has(cid) && (rects.get(cid)!.width >= 1 && rects.get(cid)!.height >= 1))
                    .slice(0, 60);
                  for (let i = 0; i < kids.length; i++) {
                    const aId = kids[i];
                    const ra = rects.get(aId)!;
                    const csa = styles.get(aId)!;
                    const aAbs = csa.position === "absolute" || csa.position === "fixed";
                    const aNegMargin = num(csa.marginTop) < -0.5 || num(csa.marginRight) < -0.5 || num(csa.marginBottom) < -0.5 || num(csa.marginLeft) < -0.5;
                    for (let j = i + 1; j < kids.length; j++) {
                      const bId = kids[j];
                      const rb = rects.get(bId)!;
                      const csb = styles.get(bId)!;
                      const ix = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
                      const iy = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
                      if (ix <= 2 || iy <= 2) continue;
                      const bAbs = csb.position === "absolute" || csb.position === "fixed";
                      if (!aAbs && !bAbs) {
                        const bNegMargin = num(csb.marginTop) < -0.5 || num(csb.marginRight) < -0.5 || num(csb.marginBottom) < -0.5 || num(csb.marginLeft) < -0.5;
                        if (aNegMargin || bNegMargin) continue;
                      } else {
                        const bothText = meta[aId].type === "text" && meta[bId].type === "text";
                        if (!bothText) {
                          const interArea = ix * iy;
                          const minArea = Math.min(ra.width * ra.height, rb.width * rb.height);
                          if (minArea <= 0) continue;
                          const ratio = interArea / minArea;
                          // Skip intentional full-containment overlays (background behind content, badge on card)
                          if (ratio >= 0.85 || ratio <= 0.15 || ix <= 4 || iy <= 4) continue;
                        }
                      }
                      issues.push({
                        kind: "overlap",
                        id: aId,
                        name: meta[aId].name,
                        withId: bId,
                        withName: meta[bId].name,
                        artboard: artboardId,
                        detail: `overlaps "${meta[bId].name}" (#${bId}) by ${Math.round(ix)}×${Math.round(iy)}px`,
                      });
                    }
                  }
                }
              }
              return { checked: els.size, issues };
            },
            nodeMeta,
            rootId,
          );
        } finally {
          await page.close().catch(() => undefined);
        }
      });
      checked += found.checked;
      allIssues.push(...found.issues);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }
  return { checked, issues: allIssues };
}
