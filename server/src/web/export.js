/**
 * Saving a layer of a shared board as a file, all in the browser. Its artboard is drawn at full size
 * in a frame of its own, off screen, with the app's code; what it needs from elsewhere (pictures,
 * fonts, what shaders and effects drew) is put inside it; and that, as an SVG, is the SVG or is drawn
 * as the PNG. A PNG is what the app exports: the layer as it looks on its artboard, cut out, at 2×.
 *
 * An SVG drawn as an image loads nothing from outside itself, so anything not put inside is left out.
 * And it goes to the canvas from a data: address, as a browser won't give back a canvas that an SVG
 * with HTML in it was drawn on from anywhere else.
 */
import { applyMaskFonts, boardCss, boardFontLinks, renderNodeTree, runScript } from "./render.js";

const SCALE = 2;
/** The most pixels a side drawn at once: a graphics card's largest surface is 16,384 on most, 8,192 on some. */
const MAX_SIDE = 8000;
/** The most pixels in all: what a canvas holds on an iPad. */
const MAX_AREA = 16_000_000;
/** CSS px drawn past a strip's ends and cut off, so what blurs its surroundings sees them. */
const AROUND = 300;

const SAFARI = /safari/i.test(navigator.userAgent) && !/chrome|chromium|crios|android|edg/i.test(navigator.userAgent);

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const within = (p, ms) => Promise.race([Promise.resolve(p).catch(() => undefined), wait(ms)]);

/** Save layer `id` of a board's document as "png" or "svg". Returns the file's name and how many pictures couldn't be read. */
export async function exportLayer(doc, boardId, id, format) {
  let root = id;
  for (let i = 0; doc.nodes[root]?.parent && i < 1000; i++) root = doc.nodes[root].parent;
  const stage = await drawStage(doc, boardId, root);
  try {
    const el = stage.doc.querySelector(`[data-node-id="${CSS.escape(id)}"]`);
    const size = el?.getBoundingClientRect();
    if (!size || size.width < 0.5 || size.height < 0.5) throw new Error("this layer is hidden or has no size.");
    const inside = files();
    let blob;
    if (format === "svg") blob = new Blob([await svgOf(stage, el, inside)], { type: "image/svg+xml;charset=utf-8" });
    else blob = await pngOf(stage, el, inside);
    const name = (doc.nodes[id].name || "layer").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").toLowerCase().slice(0, 80) || "layer";
    const file = format === "svg" ? `${name}.svg` : `${name}@${SCALE}x.png`;
    save(blob, file);
    return { file, missing: inside.missing() };
  } finally {
    stage.frame.remove();
  }
}

function save(blob, file) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = file;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30_000);
}

// ---------------------------------------------------------------------------------------------
// The artboard, drawn

/** An artboard at its own size in a frame of its own, with everything in it loaded and drawn. */
async function drawStage(doc, boardId, root) {
  await applyMaskFonts(doc);
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.tabIndex = -1;
  frame.style.cssText = "position:fixed;left:0;top:0;width:1600px;height:1000px;border:0;opacity:0;pointer-events:none;z-index:-1";
  const loaded = new Promise((r) => (frame.onload = r));
  frame.srcdoc = `<!doctype html><html><head><meta charset="utf-8"></head><body></body></html>`;
  document.body.appendChild(frame);
  await loaded;
  const win = frame.contentWindow;
  const d = frame.contentDocument;
  try {
    // Google's stylesheets as text: their rules are read (to keep the fonts used), which a linked one won't allow.
    const google = await Promise.all(boardFontLinks(doc, [root]).map((href) => fetch(href).then((r) => (r.ok ? r.text() : "")).catch(() => "")));
    const style = d.createElement("style");
    style.textContent = `${google.join("\n")}\n${boardCss(doc, boardId, "#bd-root")}\nhtml,body{margin:0;background:transparent}#bd-root{position:absolute;left:0;top:0}#bd-root>*{position:relative!important;left:auto!important;top:auto!important}`;
    d.head.appendChild(style);
    const holder = d.createElement("div");
    holder.id = "bd-root";
    const tree = renderNodeTree(doc, root, boardId, false, { still: true });
    if (!tree) throw new Error("this layer is hidden.");
    holder.appendChild(d.importNode(tree, true));
    d.body.appendChild(holder);
    const art = holder.firstElementChild;

    const settle = async () => {
      void d.body.offsetHeight;
      await within(d.fonts.ready, 8000);
      await within(Promise.all([...d.images].map((i) => (i.complete ? undefined : new Promise((r) => (i.onload = i.onerror = r))))), 20_000);
      await within(d.fonts.ready, 3000);
    };
    await settle();
    // The window is the artboard, as in the app: sizes in vw and vh come out the same.
    const box = art.getBoundingClientRect();
    frame.style.width = `${Math.max(1, Math.ceil(box.width))}px`;
    frame.style.height = `${Math.max(1, Math.ceil(box.height))}px`;
    await settle();
    if (d.querySelector("[data-shader]")) {
      await runScript("/web/board-shader-runtime.js", d);
      win.BoardShaders.configure({ mode: "still", badges: false, zoom: () => SCALE / (win.devicePixelRatio || 1) });
      win.BoardShaders.scan(d);
      await within(win.BoardShaders.ready(), 6000);
    }
    if (d.querySelector("[data-effects], [data-glass]")) {
      await runScript("/web/board-effects-runtime.js", d);
      await within(win.BoardEffects.ready(), 8000);
    }
    return { frame, win, doc: d, art, holder, style };
  } catch (e) {
    frame.remove();
    throw e;
  }
}

// ---------------------------------------------------------------------------------------------
// Putting what it needs inside it

/** Reads files as data: addresses, each once, and counts the pictures it couldn't. */
function files() {
  const got = new Map();
  const bad = new Set();
  const read = (url) => {
    if (/^(data:|#)/i.test(url)) return Promise.resolve(url);
    let at;
    try {
      at = new URL(url, location.href).href;
    } catch {
      return Promise.resolve("");
    }
    if (!got.has(at))
      got.set(
        at,
        fetch(at)
          .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status)))))
          .then(
            (blob) =>
              new Promise((ok, no) => {
                const f = new FileReader();
                f.onload = () => ok(String(f.result));
                f.onerror = () => no(f.error);
                f.readAsDataURL(blob);
              }),
          )
          .catch(() => (bad.add(at), "")),
      );
    return got.get(at);
  };
  // A sprite twenty layers show parts of is written once, not twenty times: a custom property they all
  // name, or a class for a whole background (a browser drops a property's value past 2 MB).
  const names = new Map();
  const share = (data) => {
    if (!names.has(data)) names.set(data, `--gl-file-${names.size + 1}`);
    return `var(${names.get(data)})`;
  };
  const classes = new Map();
  const shareAs = (data) => {
    if (!classes.has(data)) classes.set(data, `gl-file-${classes.size + 1}`);
    return classes.get(data);
  };
  const shared = () =>
    `.gl-page{${[...names].map(([data, name]) => `${name}:url("${data}")`).join(";")}}\n` + [...classes].map(([data, name]) => `.gl-page .${name}{background-image:url("${data}")!important}`).join("\n");
  return { read, share, shareAs, shared, missing: () => bad.size };
}

const CSS_URL = /url\(\s*(?:"([^"]*)"|'([^']*)'|([^"')]*))\s*\)/g;

/** CSS with every file it names put inside it. `share`: a large file used by several layers is written once, in `inside.shared()`. */
async function inlineCss(css, inside, share = false) {
  const urls = [...new Set([...css.matchAll(CSS_URL)].map((m) => (m[1] ?? m[2] ?? m[3]).trim()))].filter((u) => u && !/^(data:|#)/i.test(u));
  if (!urls.length) return css;
  const data = new Map(await Promise.all(urls.map(async (u) => [u, await inside.read(u)])));
  return css.replace(CSS_URL, (m, a, b, c) => {
    const to = data.get((a ?? b ?? c).trim());
    return to === undefined ? m : !to ? "none" : share && to.length > 4096 && to.length < 500_000 ? inside.share(to) : `url("${to}")`;
  });
}

/** Sizes in vw, vh and the like as px: inside an SVG they'd be of the SVG's size, not the artboard's. */
function fixedUnits(css, win) {
  const w = win.innerWidth;
  const h = win.innerHeight;
  const of = { vw: w, vh: h, vmin: Math.min(w, h), vmax: Math.max(w, h) };
  return css
    .split(/(url\((?:"[^"]*"|'[^']*'|[^)]*)\))/)
    .map((part, i) => (i % 2 ? part : part.replace(/(-?\d*\.?\d+)[sdl]?(vw|vh|vmin|vmax)\b/gi, (_, n, u) => `${Math.round(Number(n) * of[u.toLowerCase()] * 100) / 1e4}px`)))
    .join("");
}

/** Everything under `root` (in the frame, which is thrown away after) made to stand by itself. */
async function standAlone(stage, root, inside, share = true) {
  // What shaders and effects drew, as pictures.
  for (const c of [...root.querySelectorAll("canvas")]) {
    const img = stage.doc.createElement("img");
    for (const { name, value } of [...c.attributes]) if (name !== "width" && name !== "height") img.setAttribute(name, value);
    if (!c.style.width) img.style.width = `${c.offsetWidth}px`;
    if (!c.style.height) img.style.height = `${c.offsetHeight}px`;
    try {
      if (c.width && c.height) img.src = c.toDataURL();
    } catch {
      // (Drawn from a picture another site won't let us read.)
    }
    if (img.src) c.replaceWith(img);
    else c.remove();
  }
  const jobs = [];
  const repeated = share ? repeatedPictures(stage, root) : new Map();
  for (const el of [root, ...root.querySelectorAll("*")]) {
    // Names only an HTML page takes (inkscape:label, @click): in an SVG they'd be an error.
    if (/:/.test(el.localName)) {
      el.remove();
      continue;
    }
    for (const { name } of [...el.attributes]) if (!/^[A-Za-z_][\w.-]*$/.test(name) && !/^(xlink:href|xml:space|xmlns|xmlns:xlink)$/.test(name)) el.removeAttribute(name);
    const css = el.getAttribute("style");
    if (css) {
      const fixed = fixedUnits(css, stage.win);
      if (fixed !== css) el.setAttribute("style", fixed);
      if (/url\(/i.test(fixed)) jobs.push(inlineCss(fixed, inside, share).then((v) => el.setAttribute("style", v)));
    }
    const tag = el.localName.toLowerCase();
    if (tag === "img") {
      el.removeAttribute("srcset");
      el.removeAttribute("loading");
      const src = el.getAttribute("src");
      if (src && !repeated.has(el)) jobs.push(inside.read(src).then((v) => (v ? el.setAttribute("src", v) : el.removeAttribute("src"))));
    } else if (tag === "image" || tag === "feimage") {
      const href = el.getAttribute("href") ?? el.getAttribute("xlink:href");
      if (href && !href.startsWith("#")) jobs.push(inside.read(href).then((v) => (el.removeAttribute("xlink:href"), el.setAttribute("href", v))));
    } else if (tag === "style") jobs.push(inlineCss(el.textContent, inside).then((v) => (el.textContent = v)));
  }
  await Promise.all(jobs);
  for (const [img, look] of repeated) {
    const data = await inside.read(img.getAttribute("src"));
    if (data.length <= 4096) {
      if (data) img.setAttribute("src", data);
      else img.removeAttribute("src");
      continue;
    }
    const box = stage.doc.createElement("div");
    for (const { name, value } of [...img.attributes]) if (name === "style" || name === "class" || name.startsWith("data-")) box.setAttribute(name, value);
    for (const [k, v] of Object.entries(look)) box.style.setProperty(k, v);
    box.classList.add(inside.shareAs(data));
    img.replaceWith(box);
  }
}

const FIT = { cover: "cover", contain: "contain", fill: "100% 100%", none: "auto" };

/**
 * The pictures (<img>) that show a file others show too, each with the CSS that draws it as a background
 * instead: an <img> can only hold its own copy, and a background can name a shared one.
 */
function repeatedPictures(stage, root) {
  const of = new Map();
  for (const img of root.querySelectorAll("img")) {
    const src = img.getAttribute("src");
    if (src) of.set(src, [...(of.get(src) ?? []), img]);
  }
  const out = new Map();
  for (const imgs of of.values()) {
    if (imgs.length < 2) continue;
    for (const img of imgs) {
      const cs = stage.win.getComputedStyle(img);
      const size = FIT[cs.objectFit];
      if (!size || !img.naturalWidth || cs.display === "none" || cs.backgroundImage !== "none") continue;
      out.set(img, {
        display: cs.display === "inline" ? "inline-block" : cs.display,
        width: cs.width,
        height: cs.height,
        "min-width": "0",
        "max-width": "none",
        "min-height": "0",
        "max-height": "none",
        "flex-shrink": "0",
        "background-size": size,
        "background-position": cs.objectPosition,
        "background-repeat": "no-repeat",
        "background-origin": "content-box",
        "background-clip": "content-box",
      });
    }
  }
  return out;
}

const unquoted = (s) => String(s).trim().replace(/^["']|["']$/g, "").toLowerCase();
const faceKey = (family, weight, style, range) =>
  [unquoted(family), String(weight || "normal").replace("normal", "400").replace("bold", "700"), style || "normal", String(range || "U+0-10FFFF").toUpperCase().replace(/\s/g, "")].join("|");

/** The @font-face rules of the faces these layers draw with, their files inside. */
async function usedFonts(stage, root, inside) {
  const families = new Set();
  for (const el of [root, ...root.querySelectorAll("*")]) for (const f of stage.win.getComputedStyle(el).fontFamily.split(",")) families.add(unquoted(f));
  const used = new Set([...stage.doc.fonts].filter((f) => f.status === "loaded").map((f) => faceKey(f.family, f.weight, f.style, f.unicodeRange)));
  const rules = [...stage.style.sheet.cssRules].filter((r) => {
    if (r.constructor.name !== "CSSFontFaceRule" && r.type !== 5) return false;
    const v = (p) => r.style.getPropertyValue(p);
    return families.has(unquoted(v("font-family"))) && used.has(faceKey(v("font-family"), v("font-weight"), v("font-style"), v("unicode-range")));
  });
  return (await Promise.all(rules.map((r) => inlineCss(r.cssText, inside)))).join("\n");
}

const xmlOf = (el) => new XMLSerializer().serializeToString(el).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/g, "");
const round = (n) => Math.round(n * 100) / 100;

/** The board's CSS without its font rules (those come from usedFonts). */
const plainCss = (stage) => [...stage.style.sheet.cssRules].filter((r) => r.type !== 5).map((r) => r.cssText).join("\n");

// ---------------------------------------------------------------------------------------------
// PNG

/** The layer as it looks on its artboard, cut out, at 2×. */
async function pngOf(stage, el, inside) {
  const art = stage.art.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  // Whole CSS px, as the app cuts a layer out.
  const x = Math.round(r.left - art.left);
  const y = Math.round(r.top - art.top);
  const w = Math.max(1, Math.round(r.right - art.left - x));
  const h = Math.max(1, Math.round(r.bottom - art.top - y));
  if (w * SCALE > 32_000) throw new Error("this layer is too wide to save as one picture.");
  const fonts = await usedFonts(stage, stage.holder, inside);
  const css = await inlineCss(fixedUnits(plainCss(stage), stage.win), inside);
  if (SAFARI) holdLines(stage);
  await standAlone(stage, stage.doc.body, inside);
  const page = stage.doc.createElement("div");
  // Moved by margins, as Safari leaves HTML in an SVG where it was when the SVG's own view is moved or scaled.
  page.setAttribute("style", `position:relative;margin:${-y}px 0 0 ${-x}px;width:${round(art.width)}px;height:${round(art.height)}px`);
  const style = stage.doc.createElement("style");
  style.textContent = `${fonts}\n${inside.shared()}\n${css}`;
  page.className = "gl-page";
  page.append(style, ...stage.doc.body.childNodes);
  // Drawn at 2× by the canvas. Safari doesn't scale shadows then, so there the page is made twice the size.
  const own = SAFARI ? SCALE : 1;
  if (SAFARI) page.style.setProperty("zoom", String(SCALE));
  const cut = stage.doc.createElement("div");
  cut.setAttribute("style", `width:${w * own}px;height:${h * own}px;overflow:hidden;display:flow-root`);
  cut.append(page);
  return rasterize(`<svg xmlns="http://www.w3.org/2000/svg" width="${w * own}" height="${h * own}"><foreignObject x="0" y="0" width="${w * own}" height="${h * own}">${xmlOf(cut)}</foreignObject></svg>`, w, h, own);
}

/** The height of lines that go by their font ("normal"), written down: at twice the size they'd round to another, and add up down a page. */
function holdLines(stage) {
  const d = stage.doc;
  const probe = d.createElement("div");
  probe.style.cssText = "position:absolute;left:0;top:0;white-space:nowrap;visibility:hidden;line-height:normal";
  stage.holder.after(probe);
  const known = new Map();
  const lines = [];
  for (const el of stage.holder.querySelectorAll("*")) {
    const words = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.data).join("").trim();
    if (!words || el.namespaceURI !== "http://www.w3.org/1999/xhtml") continue;
    const cs = stage.win.getComputedStyle(el);
    if (cs.lineHeight !== "normal") continue;
    const key = [cs.fontStyle, cs.fontWeight, cs.fontSize, cs.fontFamily, words].join("|");
    if (!known.has(key)) {
      for (const p of ["fontStyle", "fontWeight", "fontSize", "fontFamily"]) probe.style[p] = cs[p];
      probe.textContent = words;
      known.set(key, probe.getBoundingClientRect().height);
    }
    lines.push([el, known.get(key)]);
  }
  probe.remove();
  for (const [el, height] of lines) if (height) el.style.lineHeight = `${height}px`;
}

/** An SVG of w × h CSS px, itself `own` times that size, drawn at 2×. */
async function rasterize(svg, w, h, own) {
  const url = await new Promise((ok, no) => {
    const f = new FileReader();
    f.onload = () => ok(String(f.result));
    f.onerror = () => no(f.error);
    f.readAsDataURL(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }));
  });
  const img = new Image();
  img.decoding = "sync";
  await new Promise((ok, no) => {
    img.onload = ok;
    img.onerror = () => no(new Error("the browser couldn't draw this layer."));
    img.src = url;
  });
  await within(img.decode(), 20_000);
  const canvas = (height) => {
    const c = document.createElement("canvas");
    c.width = w * SCALE;
    c.height = height * SCALE;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("the browser has no room left to draw it.");
    return { c, ctx };
  };
  /** `height` CSS px of it from `top` down. */
  const draw = (top, height) => {
    const to = canvas(height);
    const k = SCALE / own;
    if (!SAFARI) {
      to.ctx.setTransform(k, 0, 0, k, 0, 0);
      to.ctx.drawImage(img, 0, -top * own, w * own, h * own);
      return to;
    }
    // Safari casts shadows upwards on a canvas, whichever way up the canvas is: drawn upside down, then turned back, they fall right.
    const over = canvas(height);
    over.ctx.setTransform(k, 0, 0, -k, 0, height * SCALE);
    over.ctx.drawImage(img, 0, -top * own, w * own, h * own);
    to.ctx.setTransform(1, 0, 0, -1, 0, height * SCALE);
    to.ctx.drawImage(over.c, 0, 0);
    over.c.width = 0;
    return to;
  };
  const W = w * SCALE;
  const H = h * SCALE;
  const most = Math.min(MAX_SIDE, Math.max(2 * AROUND * SCALE + 400, Math.floor(MAX_AREA / W)));
  if (W <= MAX_SIDE && H <= most) {
    const { c } = await settled(() => draw(0, h));
    const blob = await new Promise((r) => c.toBlob(r, "image/png"));
    if (!blob) throw new Error("the browser couldn't make the picture.");
    return blob;
  }
  // Longer than a browser draws at once: in strips, each with some of its neighbours, written as one PNG.
  const step = Math.floor(most / SCALE) - 2 * AROUND;
  const png = pngWriter(W, H);
  for (let y = 0; y < h; y += step) {
    const top = Math.max(0, y - AROUND);
    const rows = Math.min(step, h - y);
    const { c, ctx } = await settled(() => draw(top, Math.min(h, y + rows + AROUND) - top));
    await png.rows(ctx.getImageData(0, (y - top) * SCALE, W, rows * SCALE).data);
    c.width = 0;
  }
  return png.end();
}

/**
 * The same picture, whole. Safari reads the pictures inside an SVG once it's drawn, for the size it's
 * drawn at, and doesn't say when it has them: there it's drawn until it has come out the same for half a second.
 */
async function settled(draw) {
  let now = draw();
  if (!SAFARI) return now;
  const small = document.createElement("canvas");
  small.width = small.height = 160;
  const ctx = small.getContext("2d", { willReadFrequently: true });
  const seen = (c) => {
    ctx.clearRect(0, 0, 160, 160);
    ctx.drawImage(c, 0, 0, 160, 160);
    return ctx.getImageData(0, 0, 160, 160).data.join();
  };
  let last = seen(now.c);
  let since = performance.now();
  const until = since + 8000;
  while (performance.now() < until && performance.now() - since < 500) {
    await wait(90);
    now.c.width = 0;
    now = draw();
    const look = seen(now.c);
    if (look !== last) since = performance.now();
    last = look;
  }
  return now;
}

const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

/** A PNG of any size, written some rows at a time. */
function pngWriter(width, height) {
  const stride = width * 4;
  const zip = new CompressionStream("deflate");
  const to = zip.writable.getWriter();
  const packed = new Response(zip.readable).arrayBuffer();
  let above = new Uint8Array(stride);
  const chunk = (type, data) => {
    const out = new Uint8Array(12 + data.length);
    const view = new DataView(out.buffer);
    view.setUint32(0, data.length);
    for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
    out.set(data, 8);
    let c = 0xffffffff;
    for (let i = 4; i < 8 + data.length; i++) c = CRC[(c ^ out[i]) & 255] ^ (c >>> 8);
    view.setUint32(8 + data.length, (c ^ 0xffffffff) >>> 0);
    return out;
  };
  return {
    async rows(rgba) {
      const n = rgba.length / stride;
      const out = new Uint8Array(n * (stride + 1));
      for (let y = 0; y < n; y++) {
        const from = y * stride;
        const at = y * (stride + 1);
        out[at] = 2; // each row as its difference from the one above
        for (let i = 0; i < stride; i++) out[at + 1 + i] = rgba[from + i] - (y ? rgba[from + i - stride] : above[i]);
      }
      above = new Uint8Array(rgba.subarray((n - 1) * stride));
      await to.write(out);
    },
    async end() {
      await to.close();
      const head = new Uint8Array(13);
      const view = new DataView(head.buffer);
      view.setUint32(0, width);
      view.setUint32(4, height);
      head[8] = 8;
      head[9] = 6;
      return new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", new Uint8Array(await packed)), chunk("IEND", new Uint8Array())], { type: "image/png" });
    },
  };
}

// ---------------------------------------------------------------------------------------------
// SVG

/** A vector as a real vector, for any design tool; anything else as an SVG holding its HTML, which browsers show. */
async function svgOf(stage, el, inside) {
  const svg = el.ownerSVGElement ?? (el.localName === "svg" ? el : el.children.length === 1 && el.firstElementChild.localName === "svg" ? el.firstElementChild : null);
  return svg ? vectorOf(stage, svg, el.ownerSVGElement ? el : null, inside) : pageOf(stage, el, inside);
}

const PAINT = ["fill", "stroke", "stop-color", "flood-color", "lighting-color", "color"];

/** An <svg> by itself, or only `part` of it: its tokens and currentColor written out as colours. */
async function vectorOf(stage, svg, part, inside) {
  const size = (part ?? svg).getBoundingClientRect();
  for (const el of [svg, ...svg.querySelectorAll("*")]) {
    const cs = stage.win.getComputedStyle(el);
    for (const p of PAINT) {
      const own = el.style.getPropertyValue(p);
      const attr = el.getAttribute(p);
      if (/var\(|currentcolor/i.test(own)) el.style.setProperty(p, cs.getPropertyValue(p));
      else if (attr && /var\(|currentcolor/i.test(attr)) el.setAttribute(p, cs.getPropertyValue(p));
    }
    // Layers without a colour of their own take the one around them, which isn't coming along.
    if (el === svg && !el.getAttribute("fill") && !el.style.fill && cs.fill !== "rgb(0, 0, 0)") el.setAttribute("fill", cs.fill);
  }
  let view = svg.getAttribute("viewBox") ?? `0 0 ${round(size.width)} ${round(size.height)}`;
  if (part) {
    const m = svg.getScreenCTM().inverse();
    const at = (x, y) => new DOMPoint(x, y).matrixTransform(m);
    const a = at(size.left, size.top);
    const b = at(size.right, size.bottom);
    view = `${round(a.x)} ${round(a.y)} ${round(b.x - a.x)} ${round(b.y - a.y)}`;
    for (const x of [...svg.querySelectorAll("*")]) if (x.isConnected && !x.contains(part) && !part.contains(x) && !x.closest("defs,clipPath,mask,linearGradient,radialGradient,pattern,filter,symbol,marker")) x.remove();
  }
  const fonts = svg.querySelector("text") ? await usedFonts(stage, svg, inside) : "";
  await standAlone(stage, svg, inside, false);
  for (const el of [svg, ...svg.querySelectorAll("*")]) for (const { name } of [...el.attributes]) if (name.startsWith("data-")) el.removeAttribute(name);
  for (const p of ["display", "width", "height"]) svg.style.removeProperty(p);
  if (!svg.getAttribute("style")) svg.removeAttribute("style");
  svg.setAttribute("viewBox", view);
  svg.setAttribute("width", String(round(size.width)));
  svg.setAttribute("height", String(round(size.height)));
  if (fonts) {
    const style = stage.doc.createElementNS("http://www.w3.org/2000/svg", "style");
    style.textContent = fonts;
    svg.prepend(style);
  }
  return xmlOf(svg);
}

/** What a layer takes from the layers around it. */
const INHERITED = ["font-family", "font-size", "font-weight", "font-style", "line-height", "letter-spacing", "word-spacing", "color", "text-align", "text-transform", "white-space", "direction", "-webkit-font-smoothing"];

/** A layer by itself, its HTML inside an SVG of its size. */
async function pageOf(stage, el, inside) {
  const r = el.getBoundingClientRect();
  const w = el.offsetWidth;
  const h = el.offsetHeight;
  const around = stage.win.getComputedStyle(el.parentElement);
  const inherit = INHERITED.map((p) => `${p}:${around.getPropertyValue(p)}`).join(";");
  const fonts = await usedFonts(stage, el, inside);
  const css = await inlineCss(fixedUnits(plainCss(stage), stage.win), inside);
  const defs = stage.doc.getElementById("bd-fx-defs-svg");
  if (defs) await standAlone(stage, defs, inside);
  await standAlone(stage, el, inside);
  // At its own size whatever it was in; turned, in the middle of the room its corners need.
  const place = { position: "relative", inset: "auto", margin: "0", width: `${w}px`, height: `${h}px`, "min-width": "0", "max-width": "none", "min-height": "0", "max-height": "none", flex: "none", left: `${round((r.width - w) / 2)}px`, top: `${round((r.height - h) / 2)}px` };
  for (const [k, v] of Object.entries(place)) el.style.setProperty(k, v, "important");
  const page = stage.doc.createElement("div");
  const style = stage.doc.createElement("style");
  style.textContent = `${fonts}\n${inside.shared()}\n${css}`;
  page.className = "gl-page";
  const holder = stage.doc.createElement("div");
  holder.id = "bd-root";
  holder.setAttribute("style", inherit);
  holder.append(el);
  page.append(style, ...(defs ? [defs] : []), holder);
  const W = round(Math.max(r.width, 1));
  const H = round(Math.max(r.height, 1));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><foreignObject x="0" y="0" width="${W}" height="${H}">${xmlOf(page)}</foreignObject></svg>`;
}
