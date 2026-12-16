// Copied from src/studio/ui/board-effects-runtime.js by server/scripts/shared.mjs: change it there.
// Optical & layer effects runtime for Glassine boards (Liquid Glass, Pattern refraction, Lens
// distortion, Warp, Moving blobs, Slice shift, Pixel stretch, Pixelate, Gooey merge, Bloom, Bokeh
// blur, Gradient map, Color adjust, CRT screen, Outlines and Chromatic metal).
//
// Plain self-contained script (sets globalThis.BoardEffects), shared identically by the Studio
// canvas, Preview, headless Chrome exports / Bitmap LOD and Copy as HTML. Uses Chromium's native
// GPU-composited SVG filter graphs (`backdrop-filter: url(#…)` and `filter: url(#…)`) with cached
// procedural displacement maps and crisp directional Fresnel specular rim canvases.
(function () {
  "use strict";
  const G = typeof globalThis !== "undefined" ? globalThis : window;
  if (G.BoardEffects) return;

  const NS = "http://www.w3.org/2000/svg";
  const MAX_CACHE = 96;
  const mapCache = new Map();
  const filterCounts = new Map();
  let defsSvg = null;
  let defsEl = null;
  let serial = 0;

  function ensureDefs() {
    if (defsEl && defsSvg?.isConnected) return defsEl;
    defsSvg = document.getElementById("bd-fx-defs-svg");
    if (!defsSvg) {
      defsSvg = document.createElementNS(NS, "svg");
      defsSvg.id = "bd-fx-defs-svg";
      defsSvg.setAttribute("width", "0");
      defsSvg.setAttribute("height", "0");
      defsSvg.setAttribute("aria-hidden", "true");
      defsSvg.style.cssText = "position:fixed;left:-9999px;top:-9999px;width:0;height:0;pointer-events:none;overflow:hidden";
      defsEl = document.createElementNS(NS, "defs");
      defsSvg.appendChild(defsEl);
      (document.body || document.documentElement).appendChild(defsSvg);
    } else {
      defsEl = defsSvg.querySelector("defs") || defsSvg.appendChild(document.createElementNS(NS, "defs"));
    }
    return defsEl;
  }

  function cacheGet(key, build) {
    const hit = mapCache.get(key);
    if (hit !== undefined) {
      mapCache.delete(key);
      mapCache.set(key, hit);
      return hit;
    }
    const val = build();
    if (mapCache.size >= MAX_CACHE) {
      const oldest = mapCache.keys().next().value;
      if (oldest !== undefined) mapCache.delete(oldest);
    }
    mapCache.set(key, val);
    return val;
  }

  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const clampByte = (v) => (v <= 0 ? 0 : v >= 255 ? 255 : Math.round(v));

  /** Resolve a CSS colour (including var(--token)) to [r, g, b, a] in 0..1 (cached for literal strings). */
  let probeCtx = null;
  const parsedColorCache = new Map();
  function parseColor(css, el) {
    let val = String(css || "#ffffff").trim();
    // A token on its own, or inside another colour (a faded one is color-mix(in srgb, var(--brand) 40%, transparent)).
    if (/var\(/i.test(val) && el) {
      const cs = getComputedStyle(el);
      val = val.replace(/var\(\s*(--[\w-]+)\s*(?:,\s*([^)]+))?\)/g, (_m, name, fallback) => cs.getPropertyValue(name).trim() || fallback?.trim() || "#ffffff");
    }
    const cached = parsedColorCache.get(val);
    if (cached) return cached;
    if (!probeCtx) {
      const c = document.createElement("canvas");
      c.width = c.height = 1;
      probeCtx = c.getContext("2d", { willReadFrequently: true });
    }
    probeCtx.clearRect(0, 0, 1, 1);
    probeCtx.fillStyle = "#000000";
    probeCtx.fillStyle = val;
    probeCtx.fillRect(0, 0, 1, 1);
    const d = probeCtx.getImageData(0, 0, 1, 1).data;
    const out = [d[0] / 255, d[1] / 255, d[2] / 255, d[3] / 255];
    if (parsedColorCache.size > 400) parsedColorCache.clear();
    parsedColorCache.set(val, out);
    return out;
  }

  // -------------------------------------------------------------------------------------------
  // Glass in the shape of a vector: its real outline, whatever it is (a star, a logo, a letter of
  // any font). The shape is painted once as a silhouette, and from that comes a map of how far every
  // point is from the nearest edge. The glass shader bends and lights along that map, so the bevel
  // follows every curve and every hole.

  const SHAPES = "path, ellipse, circle, rect, polygon, polyline, line, text, use, image";
  const PAINT_HOLDERS = "mask, clipPath, linearGradient, radialGradient, pattern, filter, marker";
  const shapeCache = new Map(); // silhouette markup → its entry: pictures, map, GPU textures
  const svgHostCache = new WeakMap(); // <svg> → what was read from it, until its markup changes

  /** The element's only drawing: a direct `<svg>` child (glass canvases aside). */
  function onlySvgOf(el) {
    if (!el || el.children.length === 0) return null;
    let svg = null;
    for (let i = 0; i < el.children.length; i++) {
      const ch = el.children[i];
      if (ch.tagName === "CANVAS") continue;
      if (ch.tagName !== "svg" || svg) return null;
      svg = ch;
    }
    return svg;
  }

  const paintIsOff = (v) => !v || v === "none" || v === "transparent" || /^rgba\([^)]*,\s*0(?:\.0+)?\)$/.test(v);

  /** A solid white, grey or black: no colour to tint glass with, so what it fills is clear glass. */
  const CLEAR = "rgba(255, 255, 255, 0.1)";
  /** How much a solid colour tints the glass of a shape: enough to be that colour, and still glass. */
  const SOLID = 0.62;
  function isPlain(colour) {
    const c = parseColor(colour);
    return Math.max(c[0], c[1], c[2]) - Math.min(c[0], c[1], c[2]) < 0.05 && c[3] > 0.85;
  }

  /** True when a lone ellipse fills its whole layer, so its glass can use the exact ellipse maths. */
  function isPlainEllipse(svg, shape, W, H) {
    const cs = getComputedStyle(shape);
    if (!paintIsOff(cs.stroke) || shape.getAttribute("transform") || (cs.transform && cs.transform !== "none")) return false;
    const tag = shape.tagName.toLowerCase();
    if (tag !== "ellipse" && tag !== "circle") {
      if (tag !== "path") return false;
      // The four curves an ellipse is drawn with here.
      const segs = (shape.getAttribute("d") || "").match(/[A-Za-z]/g) || [];
      if (segs.join("").toUpperCase() !== "MCCCCZ") return false;
    }
    try {
      const bb = shape.getBBox();
      const vb = svg.viewBox.baseVal;
      const box = vb && vb.width > 0 && vb.height > 0 ? vb : { x: 0, y: 0, width: W, height: H };
      if (svg.getAttribute("preserveAspectRatio") !== "none" && Math.abs(box.width / box.height - W / H) > 0.02 * (W / H)) return false;
      const off = Math.max(Math.abs(bb.x - box.x) / box.width, Math.abs(bb.y - box.y) / box.height, Math.abs(bb.width - box.width) / box.width, Math.abs(bb.height - box.height) / box.height);
      return off < 0.02;
    } catch {
      return false;
    }
  }

  /** Room around a layer for what reaches `far` px past its box, within reason. */
  const roomFor = (far, W, H) => Math.ceil(clamp(far, 0, Math.max(400, W, H))) + 3;

  /** How far a drawing's parts reach past its box, in px. */
  function reachOfSvg(svg, shapes, W, H) {
    let bb;
    try {
      bb = svg.getBBox();
    } catch {
      return 0;
    }
    const vb = svg.viewBox?.baseVal;
    let kx = 1, ky = 1, x = 0, y = 0;
    if (vb && vb.width > 0 && vb.height > 0) {
      kx = W / vb.width;
      ky = H / vb.height;
      if (svg.getAttribute("preserveAspectRatio") !== "none") kx = ky = Math.min(kx, ky);
      x = (W - vb.width * kx) / 2 - vb.x * kx;
      y = (H - vb.height * ky) / 2 - vb.y * ky;
    }
    const pen = Math.max(0, ...shapes.map((s) => (paintIsOff(getComputedStyle(s).stroke) ? 0 : parseFloat(getComputedStyle(s).strokeWidth) || 0)));
    const edge = pen * Math.max(kx, ky, 1);
    return edge + Math.max(-(bb.x * kx + x), -(bb.y * ky + y), (bb.x + bb.width) * kx + x - W, (bb.y + bb.height) * ky + y - H, 0);
  }

  /** The picture of an svg with room around it, for parts that reach past the layer's box. */
  function svgPicture(svg, W, H, room, edit) {
    const clone = svg.cloneNode(true);
    clone.removeAttribute("style");
    clone.removeAttribute("class");
    for (const [k, v] of [["x", 0], ["y", 0], ["width", W], ["height", H], ["overflow", room > 2 ? "visible" : "hidden"]]) clone.setAttribute(k, String(v));
    const from = svg.querySelectorAll("*");
    const to = clone.querySelectorAll("*");
    for (let i = 0; i < from.length; i++) {
      if (!from[i].closest(PAINT_HOLDERS)) edit(from[i], to[i]);
    }
    const w = W + room * 2;
    const h = H + room * 2;
    return `<svg xmlns="${NS}" width="${w}" height="${h}" viewBox="${-room} ${-room} ${w} ${h}">${new XMLSerializer().serializeToString(clone)}</svg>`;
  }

  /** A drawing behind glass, upright and with its colours written out: tokens and currentColor only resolve on the page. */
  const svgPictureCache = new WeakMap();
  function pictureOfSvg(svg, cs, W, H) {
    const sig = `${W}|${H}|${cs.color}|${cs.overflow}|${svg.outerHTML}`;
    const known = svgPictureCache.get(svg);
    if (known && known.sig === sig) return known;
    const shapes = Array.from(svg.querySelectorAll(SHAPES)).filter((s) => !s.closest(PAINT_HOLDERS) && !s.closest("defs, symbol"));
    const room = cs.overflow === "visible" ? roomFor(reachOfSvg(svg, shapes, W, H), W, H) : 0;
    const markup = svgPicture(svg, W, H, room, (was, copy) => {
      const c = getComputedStyle(was);
      for (const p of ["fill", "stroke"]) if (c[p] && !c[p].startsWith("url(")) copy.style[p] = c[p];
      if (was.tagName.toLowerCase() === "text") for (const p of ["fontFamily", "fontSize", "fontWeight", "fontStyle", "letterSpacing"]) copy.style[p] = c[p];
    });
    const made = { sig, markup, room };
    svgPictureCache.set(svg, made);
    return made;
  }

  /**
   * Inspect a layer that is one `<svg>`: what shape its glass takes and the colours it's tinted with.
   * shapeMode 1 is an exact ellipse, 2 follows the drawing's own outline.
   */
  function inspectSvgHost(el, W, H) {
    const svg = onlySvgOf(el);
    if (!svg) return null;
    const sig = `${W}|${H}|${getComputedStyle(svg).color}|${svg.outerHTML}`;
    const known = svgHostCache.get(svg);
    if (known && known.sig === sig) return known.info;

    const shapes = Array.from(svg.querySelectorAll(SHAPES)).filter((s) => !s.closest(PAINT_HOLDERS) && !s.closest("defs, symbol") && s.style.display !== "none" && s.getAttribute("display") !== "none");
    const info = { svg, shapeMode: 0, fillColor: null, colours: null, key: "", load: null };
    if (shapes.length) {
      const paints = new Set();
      let manyColoured = false;
      for (const sh of shapes) {
        const cs = getComputedStyle(sh);
        const tag = sh.tagName.toLowerCase();
        if (tag === "text" || tag === "image" || tag === "use") {
          manyColoured = true; // an emoji, a picture
          continue;
        }
        if (tag !== "line" && !paintIsOff(cs.fill)) paints.add(cs.fill);
        if (!paintIsOff(cs.stroke)) paints.add(cs.stroke);
      }
      const list = [...paints];
      info.fillColor = list.find((p) => !p.startsWith("url(")) ?? null;
      if (list.length > 1 || list.some((p) => p.startsWith("url("))) manyColoured = true;
      const plain = list.length === 1 && isPlain(list[0]) ? list[0] : "";

      if (shapes.length === 1 && isPlainEllipse(svg, shapes[0], W, H)) info.shapeMode = 1;
      else {
        info.shapeMode = 2;
        const room = getComputedStyle(svg).overflow === "visible" ? roomFor(reachOfSvg(svg, shapes, W, H), W, H) : 2;
        const settled = (cs, sh) => {
          if (sh.tagName.toLowerCase() === "text") for (const p of ["fontFamily", "fontSize", "fontWeight", "fontStyle", "letterSpacing"]) sh.style[p] = cs[p];
          if (cs.strokeWidth) sh.style.strokeWidth = cs.strokeWidth;
        };
        const mask = svgPicture(svg, W, H, room, (was, sh) => {
          const cs = getComputedStyle(was);
          settled(cs, sh);
          // A see-through fill is still the whole shape: how strong it is tints the glass.
          sh.style.fill = paintIsOff(cs.fill) ? "none" : "#fff";
          sh.style.stroke = paintIsOff(cs.stroke) ? "none" : "#fff";
          sh.style.fillOpacity = sh.style.strokeOpacity = "1";
          if (parseFloat(cs.opacity) > 0.004) sh.style.opacity = "1";
        });
        const colour = manyColoured
          ? svgPicture(svg, W, H, room, (was, sh) => {
              const cs = getComputedStyle(was);
              settled(cs, sh);
              // Colours from tokens and currentColor only resolve on the page, so they're written out.
              const emoji = was.tagName.toLowerCase() === "text";
              if (!cs.fill.startsWith("url(")) sh.style.fill = cs.fill === plain && !emoji ? CLEAR : cs.fill;
              if (!cs.stroke.startsWith("url(")) sh.style.stroke = cs.stroke === plain ? CLEAR : cs.stroke;
            })
          : "";
        info.colours = manyColoured;
        info.key = `${mask}\n${colour}`;
        info.load = () => loadShape(info.key, W, H, room, mask, colour);
      }
    }
    svgHostCache.set(svg, { sig, info });
    return info;
  }

  /** A shape's pictures, loading them the first time. */
  function loadShape(key, W, H, room, mask, colour) {
    let entry = shapeCache.get(key);
    if (entry) {
      shapeCache.delete(key);
      shapeCache.set(key, entry);
      return entry;
    }
    entry = { W, H, room, ready: false, failed: false, waiters: [], paint: null, paintColour: null, field: null, crop: null, textures: null };
    const picture = (markup) =>
      new Promise((resolve) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`;
      });
    const draws = (img) => (ctx) => ctx.drawImage(img, -room, -room, W + room * 2, H + room * 2);
    const p = Promise.all([picture(mask), colour ? picture(colour) : null]).then(([m, c]) => {
      pendingAssetDecodes.delete(p);
      entry.ready = Boolean(m);
      entry.failed = !m;
      if (m) entry.paint = draws(m);
      if (c) entry.paintColour = draws(c);
      for (const fn of entry.waiters.splice(0)) { try { fn(); } catch {} }
    });
    pendingAssetDecodes.add(p);
    keepShape(key, entry);
    return entry;
  }

  // -------------------------------------------------------------------------------------------
  // Glass letters: a text layer whose words are the glass, and stay words. The browser lays them out in a
  // copy of the layer, off the canvas at its real size, and each word is painted from where it landed.

  const wantsLetters = (fx) => fx?.type === "glass" && fx.shape === "letters";
  const LETTER_STYLE = ["fontFamily", "fontSize", "fontWeight", "fontStyle", "fontStretch", "fontVariantCaps", "fontVariantNumeric", "fontVariantLigatures", "fontFeatureSettings", "fontVariationSettings", "fontKerning", "fontOpticalSizing", "letterSpacing", "wordSpacing", "lineHeight", "textAlign", "textTransform", "textIndent", "whiteSpace", "wordBreak", "overflowWrap", "hyphens", "direction", "writingMode", "tabSize", "textWrap", "color"];
  const PAINT_STYLE = ["background", "backgroundImage", "backgroundClip", "webkitBackgroundClip", "webkitTextFillColor", "webkitTextStroke", "padding", "border", "overflow"];
  const EMOJI = /\p{Extended_Pictographic}|\p{Regional_Indicator}/u;
  const textHostCache = new WeakMap();
  const segmenter = typeof Intl !== "undefined" && Intl.Segmenter ? new Intl.Segmenter(undefined, { granularity: "grapheme" }) : null;
  const graphemes = (str) => (segmenter ? Array.from(segmenter.segment(str), (g) => g.segment) : Array.from(str));
  let fontsLoaded = 0;
  let lettersHooked = false;

  function hookLetters() {
    if (lettersHooked) return;
    lettersHooked = true;
    // While its glass is drawn, the layer's own words are see-through. They're still there to select and read.
    const css = document.createElement("style");
    css.dataset.glassLetters = "1";
    css.textContent =
      "[data-glass-text],[data-glass-text] *{-webkit-text-fill-color:transparent!important;-webkit-text-stroke-color:transparent!important;text-shadow:none!important;text-decoration-color:transparent!important}" +
      "[data-glass-text=clip],[data-glass-text=clip] *{background-image:none!important}";
    (document.head || document.documentElement).appendChild(css);
    document.fonts?.addEventListener?.("loadingdone", () => {
      fontsLoaded++;
      scheduleGlassRefresh(false);
    });
  }

  function inspectTextHost(el, W, H) {
    hookLetters();
    const cs = getComputedStyle(el);
    if (!String(cs.writingMode).startsWith("horizontal")) return null;
    let words = "";
    for (const ch of el.childNodes) words += ch.nodeType === 3 ? ch.nodeValue : ch.tagName === "CANVAS" ? "" : ch.outerHTML ?? "";
    const sig = [W, H, fontsLoaded, words, ...LETTER_STYLE.map((p) => cs[p]), ...PAINT_STYLE.map((p) => el.style[p])].join("|");
    const known = textHostCache.get(el);
    if (known && known.sig === sig) return known.info;
    const laid = layLetters(el, cs, W, H);
    const colours = new Set(laid.runs.map((r) => (r.gradient ? "gradient" : r.colour)));
    const list = [...colours].filter((c) => c !== "gradient" && !paintIsOff(c));
    const plain = list.length === 1 && isPlain(list[0]) ? list[0] : "";
    const many = colours.size > 1 || colours.has("gradient") || laid.runs.some((r) => EMOJI.test(r.text));
    const key = `words|${sig}`;
    const room = cs.overflowX === "visible" ? roomFor(laid.reach, W, H) : 2;
    const info = {
      shapeMode: 2,
      fillColor: list[0] ?? null,
      colours: many,
      gradient: laid.gradients.length > 0,
      key,
      load: () => {
        let entry = shapeCache.get(key);
        if (entry) shapeCache.delete(key);
        else {
          entry = { W, H, room, ready: true, failed: false, waiters: [], field: null, crop: null, textures: null, paint: (ctx) => paintLetters(ctx, laid, W, H, () => "#fff") };
          entry.paintColour = many ? (ctx) => paintLetters(ctx, laid, W, H, (r) => (EMOJI.test(r.text) ? "#000" : r.colour === plain ? CLEAR : r.colour), true) : null;
        }
        keepShape(key, entry);
        return entry;
      },
    };
    textHostCache.set(el, { sig, info });
    return info;
  }

  /** Where every word of a text layer lands, in the layer's own px, with the font and colour it's in. */
  function layLetters(el, cs, W, H) {
    const holder = document.createElement("div");
    holder.style.cssText = "position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;z-index:-1";
    const copy = el.cloneNode(true);
    for (const c of copy.querySelectorAll("canvas")) c.remove();
    for (const x of [copy, ...copy.querySelectorAll("*")]) {
      for (const a of ["data-glass-text", "data-bid", "data-id", "id", "data-effects", "data-glass"]) x.removeAttribute(a);
    }
    // Tokens: inner words may use them, and they're set higher up than the copy is.
    if (el.innerHTML.includes("var(") || (el.getAttribute("style") || "").includes("var(")) {
      try {
        for (const [name, value] of el.computedStyleMap()) if (name.startsWith("--")) holder.style.setProperty(name, String(value));
      } catch {}
    }
    for (const p of LETTER_STYLE) copy.style[p] = cs[p];
    Object.assign(copy.style, { position: "absolute", left: "0", top: "0", right: "auto", bottom: "auto", margin: "0", transform: "none", rotate: "none", scale: "none", translate: "none", filter: "none", backdropFilter: "none", boxSizing: "border-box", width: `${W}px`, height: `${H}px`, minWidth: "0", maxWidth: "none", minHeight: "0", maxHeight: "none" });
    holder.appendChild(copy);
    const probe = document.createElement("canvas");
    holder.appendChild(probe);
    document.body.appendChild(holder);
    const runs = [];
    const gradients = [];
    let reach = 0;
    try {
      const at = copy.getBoundingClientRect();
      const ctx = probe.getContext("2d");
      const range = document.createRange();
      const walker = document.createTreeWalker(copy, NodeFilter.SHOW_TEXT);
      const clips = (x) => {
        for (let p = x; p && p !== holder; p = p.parentElement) {
          const c = getComputedStyle(p);
          if ((c.webkitBackgroundClip || c.backgroundClip) === "text" && c.backgroundImage !== "none") return p;
        }
        return null;
      };
      for (let t = walker.nextNode(); t; t = walker.nextNode()) {
        const str = t.nodeValue;
        if (!str.trim()) continue;
        const ps = getComputedStyle(t.parentElement);
        const size = parseFloat(ps.fontSize) || 16;
        const stroke = parseFloat(ps.webkitTextStrokeWidth) || 0;
        const spaced = ps.fontVariantNumeric !== "normal" || ps.fontFeatureSettings !== "normal";
        const font = {
          font: `${ps.fontStyle} ${ps.fontWeight} ${ps.fontSize} ${ps.fontFamily}`,
          css: { fontFeatureSettings: ps.fontFeatureSettings, fontVariantNumeric: ps.fontVariantNumeric, fontVariationSettings: ps.fontVariationSettings, fontOpticalSizing: ps.fontOpticalSizing, fontVariantLigatures: ps.fontVariantLigatures },
          set: { letterSpacing: ps.letterSpacing === "normal" ? "0px" : ps.letterSpacing, fontKerning: ps.fontKerning, fontStretch: STRETCH[ps.fontStretch] ?? "normal", fontVariantCaps: ps.fontVariantCaps, direction: ps.direction },
        };
        useFont(ctx, font);
        const fm = ctx.measureText("x");
        const up = fm.fontBoundingBoxAscent;
        const down = fm.fontBoundingBoxDescent;
        const holderOfGradient = clips(t.parentElement);
        let gradient = -1;
        if (holderOfGradient) {
          const g = getComputedStyle(holderOfGradient);
          const r = holderOfGradient.getBoundingClientRect();
          gradient = gradients.push({ image: g.backgroundImage, css: { backgroundSize: g.backgroundSize, backgroundPosition: g.backgroundPosition, backgroundRepeat: g.backgroundRepeat }, x: r.left - at.left, y: r.top - at.top, w: r.width, h: r.height }) - 1;
        }
        const colour = paintIsOff(ps.webkitTextFillColor) && !holderOfGradient && stroke ? ps.webkitTextStrokeColor : ps.webkitTextFillColor || ps.color;
        const add = (from, to) => {
          range.setStart(t, from);
          range.setEnd(t, to);
          const rects = range.getClientRects();
          if (!rects.length) return;
          const raw = str.slice(from, to);
          const split = spaced || EMOJI.test(raw) || Array.from(rects).some((r) => Math.abs(r.top - rects[0].top) > size * 0.4);
          if (split && raw.length > 1) {
            const parts = graphemes(raw);
            if (parts.length > 1) {
              let i = from;
              for (const p of parts) {
                add(i, i + p.length);
                i += p.length;
              }
              return;
            }
          }
          const r = rects[0];
          let text = raw;
          const tf = ps.textTransform;
          if (tf === "uppercase") text = raw.toLocaleUpperCase();
          else if (tf === "lowercase") text = raw.toLocaleLowerCase();
          else if (tf === "capitalize" && (from === 0 || /\s/.test(str[from - 1]))) text = raw.charAt(0).toLocaleUpperCase() + raw.slice(1);
          // The line's box is the font's height, rounded the way the browser rounds it.
          const base = Math.abs(Math.round(up) + Math.round(down) - r.height) < 0.6 ? r.top + Math.round(up) : r.top + (r.height + up - down) / 2;
          const x = r.left - at.left;
          const y = Math.round(base - at.top); // (the page paints a line on a whole pixel)
          const ink = ctx.measureText(text);
          reach = Math.max(reach, stroke + Math.max(ink.actualBoundingBoxLeft - x, x + ink.actualBoundingBoxRight - W, ink.actualBoundingBoxAscent - y, y + ink.actualBoundingBoxDescent - H));
          runs.push({ text, x, y, font, colour, stroke, hollow: paintIsOff(ps.webkitTextFillColor) && !holderOfGradient && stroke > 0, gradient: gradient >= 0, g: gradient });
        };
        const word = /\S+/g;
        for (let m = word.exec(str); m; m = word.exec(str)) add(m.index, m.index + m[0].length);
      }
    } finally {
      holder.remove();
    }
    return { runs, gradients, reach };
  }

  const STRETCH = { "50%": "ultra-condensed", "62.5%": "extra-condensed", "75%": "condensed", "87.5%": "semi-condensed", "112.5%": "semi-expanded", "125%": "expanded", "150%": "extra-expanded", "200%": "ultra-expanded" };

  function useFont(ctx, f) {
    // Features a canvas has no setting of its own for are taken from its element's CSS.
    Object.assign(ctx.canvas.style, f.css);
    ctx.font = f.font;
    for (const k in f.set) if (k in ctx) ctx[k] = f.set[k];
  }

  function paintLetters(ctx, laid, W, H, colourOf, withGradients = false) {
    const loose = !ctx.canvas.isConnected;
    if (loose) {
      ctx.canvas.style.cssText = "position:fixed;left:0;top:0;visibility:hidden;pointer-events:none";
      document.body.appendChild(ctx.canvas);
    }
    ctx.save();
    // A canvas moves level text to whole pixels. Leaning it by a hair (a hundredth of a pixel in a thousand)
    // keeps every line exactly where the page has it.
    ctx.transform(1, 1e-5, 0, 1, 0, 0);
    ctx.textBaseline = "alphabetic";
    ctx.textAlign = "left";
    ctx.lineJoin = "round";
    let font = null;
    const draw = (c, r, colour) => {
      if (r.font !== font || c !== ctx) useFont(c, r.font);
      font = c === ctx ? r.font : font;
      c.fillStyle = c.strokeStyle = colour;
      if (!r.hollow) c.fillText(r.text, r.x, r.y);
      if (r.stroke) {
        c.lineWidth = r.stroke;
        c.strokeText(r.text, r.x, r.y);
      }
    };
    for (const r of laid.runs) if (!withGradients || !r.gradient) draw(ctx, r, colourOf(r));
    if (withGradients) {
      laid.gradients.forEach((g, i) => {
        const c = document.createElement("canvas");
        c.width = ctx.canvas.width;
        c.height = ctx.canvas.height;
        c.style.cssText = ctx.canvas.style.cssText;
        document.body.appendChild(c);
        const cc = c.getContext("2d");
        cc.setTransform(ctx.getTransform());
        cc.textBaseline = "alphabetic";
        for (const r of laid.runs) if (r.g === i) draw(cc, r, "#fff");
        cc.globalCompositeOperation = "source-in";
        const layers = splitTopLevel(g.image, ",");
        const over = document.createElement("canvas");
        over.width = c.width;
        over.height = c.height;
        const oc = over.getContext("2d");
        oc.setTransform(ctx.getTransform());
        for (let k = layers.length - 1; k >= 0; k--) paintBgLayer(oc, layers[k], g.x, g.y, g.w, g.h, g.css, null, k);
        cc.setTransform(1, 0, 0, 1, 0, 0);
        cc.drawImage(over, 0, 0);
        c.remove();
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(c, 0, 0);
        ctx.restore();
        font = null;
      });
    }
    ctx.restore();
    if (loose) ctx.canvas.remove();
  }

  function keepShape(key, entry) {
    shapeCache.set(key, entry);
    while (shapeCache.size > 60) {
      const [oldKey, old] = shapeCache.entries().next().value;
      dropShapeTextures(old);
      shapeCache.delete(oldKey);
    }
  }

  function dropShapeTextures(entry) {
    const t = entry?.textures;
    if (t && gGL === t.Gctx && !t.Gctx.gl.isContextLost()) {
      if (t.field) t.Gctx.gl.deleteTexture(t.field);
      if (t.colour) t.Gctx.gl.deleteTexture(t.colour);
    }
    if (entry) entry.textures = null;
  }

  /** How far the edge is from the middle of a pixel covered by `a`, along the edge's normal. */
  function edgeOffset(gx, gy, a) {
    if (gx === 0 || gy === 0) return 0.5 - a;
    let x = Math.abs(gx), y = Math.abs(gy);
    if (x < y) [x, y] = [y, x];
    const a1 = (0.5 * y) / x;
    if (a < a1) return 0.5 * (x + y) - Math.sqrt(2 * x * y * a);
    if (a < 1 - a1) return (0.5 - a) * x;
    return -0.5 * (x + y) + Math.sqrt(2 * x * y * (1 - a));
  }

  /**
   * The shape's map: for every point, how far the edge is (CSS px, negative inside), and a softened copy
   * of it. The softened one has no crease where the two sides of a stroke meet, so light and bend turn over
   * gently in the middle of a letter. `budget` is how many points it may have, `sharp` how many per px it needs
   * (more when it's looked at from close by).
   */
  function shapeField(entry, budget, sharp = 2) {
    const { W, H, room } = entry;
    const fullW = W + room * 2;
    const fullH = H + room * 2;
    const within = (most, points) => Math.min(most, 1600 / Math.max(fullW, fullH), Math.sqrt(points / (fullW * fullH)));
    // From close by, a small shape gets a finer map, but not so fine that making it holds up a frame or two.
    const s = Math.max(within(2, budget), within(clamp(sharp, 2, 4), Math.min(budget, 200_000)));
    if (entry.field && entry.field.scale >= s * 0.9) {
      entry.field.budget = Math.max(entry.field.budget, budget);
      return entry.field;
    }
    if (!entry.paint) return null;
    const cw = Math.max(8, Math.round(fullW * s));
    const ch = Math.max(8, Math.round(fullH * s));
    const c = document.createElement("canvas");
    c.width = cw;
    c.height = ch;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    ctx.setTransform(cw / fullW, 0, 0, ch / fullH, (room * cw) / fullW, (room * ch) / fullH);
    entry.paint(ctx);
    let px;
    try {
      px = ctx.getImageData(0, 0, cw, ch).data;
    } catch {
      entry.failed = true;
      return null;
    }
    // Only as much room as the shape needs, the same on every side so the layer stays in the middle.
    let x0 = cw, x1 = -1, y0 = ch, y1 = -1;
    for (let y = 0, i = 3; y < ch; y++)
      for (let x = 0; x < cw; x++, i += 4)
        if (px[i] > 8) {
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
    if (x1 < 0) return null;
    const rx = room * (cw / fullW), ry = room * (ch / fullH);
    const over = Math.max(rx - x0, x1 + 1 - (cw - rx), ry - y0, y1 + 1 - (ch - ry), 0) / s;
    const m = Math.min(room, Math.ceil(over) + 2);
    const ox = Math.max(0, Math.round((room - m) * (cw / fullW)));
    const oy = Math.max(0, Math.round((room - m) * (ch / fullH)));
    const w = cw - ox * 2;
    const h = ch - oy * 2;
    const n = w * h;
    const a = new Float32Array(n);
    for (let y = 0; y < h; y++) for (let x = 0, i = y * w, j = ((y + oy) * cw + ox) * 4 + 3; x < w; x++, i++, j += 4) a[i] = px[j] / 255;

    // Where the edge crosses each pixel on it, to a fraction of a pixel.
    const sx = new Float32Array(n);
    const sy = new Float32Array(n);
    const best = new Float32Array(n).fill(1e12);
    const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : a[y * w + x]);
    for (let y = 0, i = 0; y < h; y++) {
      for (let x = 0; x < w; x++, i++) {
        const v = a[i];
        if (v <= 0.004) continue;
        if (v >= 0.996 && at(x - 1, y) > 0.004 && at(x + 1, y) > 0.004 && at(x, y - 1) > 0.004 && at(x, y + 1) > 0.004) continue;
        let gx = at(x + 1, y - 1) + 1.41421356 * at(x + 1, y) + at(x + 1, y + 1) - at(x - 1, y - 1) - 1.41421356 * at(x - 1, y) - at(x - 1, y + 1);
        let gy = at(x - 1, y + 1) + 1.41421356 * at(x, y + 1) + at(x + 1, y + 1) - at(x - 1, y - 1) - 1.41421356 * at(x, y - 1) - at(x + 1, y - 1);
        const len = Math.hypot(gx, gy);
        if (len > 1e-3) {
          gx /= len;
          gy /= len;
        } else gx = gy = 0;
        const off = edgeOffset(gx, gy, v);
        sx[i] = x + off * gx;
        sy[i] = y + off * gy;
        best[i] = off * off * (len > 1e-3 ? 1 : 0);
      }
    }
    // Pass the nearest edge point on from pixel to pixel, down the picture and back up.
    const take = (i, j, x, y) => {
      if (best[j] >= 1e12) return;
      const dx = sx[j] - x, dy = sy[j] - y;
      const d = dx * dx + dy * dy;
      if (d < best[i]) {
        best[i] = d;
        sx[i] = sx[j];
        sy[i] = sy[j];
      }
    };
    for (let y = 0; y < h; y++) {
      const r = y * w;
      for (let x = 0; x < w; x++) {
        const i = r + x;
        if (x > 0) take(i, i - 1, x, y);
        if (y > 0) {
          take(i, i - w, x, y);
          if (x > 0) take(i, i - w - 1, x, y);
          if (x < w - 1) take(i, i - w + 1, x, y);
        }
      }
      for (let x = w - 2; x >= 0; x--) take(r + x, r + x + 1, x, y);
    }
    for (let y = h - 1; y >= 0; y--) {
      const r = y * w;
      for (let x = w - 1; x >= 0; x--) {
        const i = r + x;
        if (x < w - 1) take(i, i + 1, x, y);
        if (y < h - 1) {
          take(i, i + w, x, y);
          if (x < w - 1) take(i, i + w + 1, x, y);
          if (x > 0) take(i, i + w - 1, x, y);
        }
      }
      for (let x = 1; x < w; x++) take(r + x, r + x - 1, x, y);
    }
    const sd = new Float32Array(n);
    let deepest = 0, sum = 0, count = 0;
    for (let i = 0; i < n; i++) {
      const d = Math.sqrt(best[i]) / s;
      if (a[i] >= 0.5) {
        sd[i] = -d;
        sum += d;
        count++;
        if (d > deepest) deepest = d;
      } else sd[i] = d;
    }
    if (!count) return null;
    // Half the width of a typical stroke: a straight stroke's points are, on average, half of that from its edge.
    const half = clamp((sum / count) * 2.2, 0.75, Math.max(0.75, deepest));

    const soft = new Float32Array(sd);
    const r = Math.round(clamp(half * 0.3 * s - 0.5, 0, 60));
    if (r >= 1) {
      const line = new Float32Array(Math.max(w, h));
      const blur = (start, step, len) => {
        for (let k = 0; k < len; k++) line[k] = soft[start + k * step];
        let acc = 0;
        for (let k = -r; k <= r; k++) acc += line[clamp(k, 0, len - 1)];
        const inv = 1 / (r * 2 + 1);
        for (let k = 0; k < len; k++) {
          soft[start + k * step] = acc * inv;
          acc += line[Math.min(len - 1, k + r + 1)] - line[Math.max(0, k - r)];
        }
      };
      for (let pass = 0; pass < 3; pass++) {
        for (let y = 0; y < h; y++) blur(y * w, 1, w);
        for (let x = 0; x < w; x++) blur(x, w, h);
      }
    }
    const data = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      data[i * 2] = sd[i];
      data[i * 2 + 1] = soft[i];
    }
    dropShapeTextures(entry);
    entry.crop = null;
    // Where this map lies in the glass (its box and its room), which isn't a whole number of points.
    const kx = cw / fullW, ky = ch / fullH;
    const map = [ox / kx - room + m, oy / ky - room + m, w / kx, h / ky];
    entry.field = { budget, scale: s, data, w, h, margin: m, half, texel: 1 / s, map };
    return entry.field;
  }

  const FIELD_POINTS = 600_000;

  /** The shape's map (and its colours, when it has more than one) as textures on the graphics card. */
  function shapeTextures(Gctx, entry) {
    if (entry.textures && entry.textures.Gctx === Gctx) return entry.textures;
    const { gl, makeTex } = Gctx;
    const f = entry.field;
    const field = makeTex();
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
    gl.bindTexture(gl.TEXTURE_2D, field);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, f.w, f.h, 0, gl.RG, gl.FLOAT, f.data);
    let colour = null;
    if (entry.paintColour) {
      const gw = entry.W + f.margin * 2;
      const gh = entry.H + f.margin * 2;
      const k = Math.min(2, 1400 / Math.max(gw, gh));
      const c = document.createElement("canvas");
      c.width = Math.max(4, Math.round(gw * k));
      c.height = Math.max(4, Math.round(gh * k));
      const ctx = c.getContext("2d");
      ctx.setTransform(c.width / gw, 0, 0, c.height / gh, (f.margin * c.width) / gw, (f.margin * c.height) / gh);
      entry.paintColour(ctx);
      colour = makeTex();
      gl.bindTexture(gl.TEXTURE_2D, colour);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0);
    }
    entry.textures = { Gctx, field, colour };
    return entry.textures;
  }

  /** The silhouette at the size the glass is drawn, which cuts it out with sharp edges at any zoom. */
  function shapeCrop(entry, w, h) {
    if (entry.crop && entry.crop.width === w && entry.crop.height === h) return entry.crop;
    const m = entry.field.margin;
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d");
    const gw = entry.W + m * 2;
    const gh = entry.H + m * 2;
    ctx.setTransform(w / gw, 0, 0, h / gh, (m * w) / gw, (m * h) / gh);
    entry.paint(ctx);
    entry.crop = c;
    return c;
  }

  /** Read actual element geometry & per-corner border radii in local design CSS px. */
  function readGeom(el, fx = null) {
    const cs = getComputedStyle(el);
    const W = Math.max(1, el.offsetWidth || parseFloat(cs.width) || 100);
    const H = Math.max(1, el.offsetHeight || parseFloat(cs.height) || 100);
    const maxR = Math.min(W, H) * 0.5;
    const rad = (prop) => {
      const raw = cs[prop] || "0";
      const n = parseFloat(raw) || 0;
      return clamp(raw.includes("%") ? (n / 100) * Math.min(W, H) : n, 0, maxR);
    };
    // A drawing is measured to a fraction of a pixel: its edges are drawn, not cut by its box.
    const exact = (whole, css) => (Math.abs(parseFloat(css) - whole) < 1 ? parseFloat(css) : whole);
    const outline = wantsLetters(fx) && !onlySvgOf(el) ? inspectTextHost(el, exact(W, cs.width), exact(H, cs.height)) : inspectSvgHost(el, exact(W, cs.width), exact(H, cs.height));
    const shapeMode = outline ? outline.shapeMode : 0;
    const rawShape = String(cs.cornerShape || el.style?.cornerShape || "").trim().toLowerCase();
    let cornerPow = 2;
    if (shapeMode === 0) {
      if (rawShape === "squircle") cornerPow = 4;
      else {
        const se = /^superellipse\(\s*([+-]?(?:\d+\.?\d*|\.\d+))\s*\)/.exec(rawShape);
        if (se) {
          const k = Number(se[1]);
          if (Number.isFinite(k) && k > 0) cornerPow = clamp(Math.pow(2, k), 1.05, 16);
        }
      }
    }
    return {
      W,
      H,
      boxW: shapeMode === 2 ? exact(W, cs.width) : W,
      boxH: shapeMode === 2 ? exact(H, cs.height) : H,
      rTL: shapeMode === 1 ? maxR : rad("borderTopLeftRadius"),
      rTR: shapeMode === 1 ? maxR : rad("borderTopRightRadius"),
      rBR: shapeMode === 1 ? maxR : rad("borderBottomRightRadius"),
      rBL: shapeMode === 1 ? maxR : rad("borderBottomLeftRadius"),
      cornerPow,
      shapeMode,
      outline,
    };
  }

  /** Signed distance (positive inside, 0 at outer rim) & inward unit normal for a 4-corner rounded rect. */
  function rrectSdf(x, y, W, H, rTL, rTR, rBR, rBL) {
    const halfW = W * 0.5;
    const halfH = H * 0.5;
    const px = x - halfW;
    const py = y - halfH;
    const r = px < 0 ? (py < 0 ? rTL : rBL) : py < 0 ? rTR : rBR;
    const bx = halfW - r;
    const by = halfH - r;
    const ax = Math.abs(px) - bx;
    const ay = Math.abs(py) - by;
    const qx = Math.max(ax, 0);
    const qy = Math.max(ay, 0);
    const outLen = Math.hypot(qx, qy);
    const inDist = Math.min(Math.max(ax, ay), 0);
    const sd = r - (outLen + inDist);
    let nx = 0;
    let ny = 0;
    if (outLen > 1e-4) {
      nx = -(qx / outLen) * (px < 0 ? -1 : 1);
      ny = -(qy / outLen) * (py < 0 ? -1 : 1);
    } else if (ax > ay) {
      nx = px < 0 ? 1 : -1;
    } else {
      ny = py < 0 ? 1 : -1;
    }
    return { sd, nx, ny };
  }

  function makePng(w, h, fill) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d");
    const img = ctx.createImageData(w, h);
    fill(img.data, w, h);
    ctx.putImageData(img, 0, 0);
    return c.toDataURL("image/png");
  }

  // Value noise + fbm for Moving blobs
  function hash2(ix, iy) {
    const n = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453123;
    return n - Math.floor(n);
  }
  function noise2(x, y) {
    const ix = Math.floor(x), iy = Math.floor(y);
    const fx = x - ix, fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const a = hash2(ix, iy), b = hash2(ix + 1, iy);
    const c = hash2(ix, iy + 1), d = hash2(ix + 1, iy + 1);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  }
  function fbm2(x, y) {
    let v = 0, amp = 0.5;
    for (let i = 0; i < 4; i++) {
      v += amp * noise2(x, y);
      x = x * 2.02 + 13.7;
      y = y * 2.02 - 9.3;
      amp *= 0.5;
    }
    return v;
  }

  // -------------------------------------------------------------------------------------------
  // Specular rim highlight overlay for Liquid Glass & Pattern Refraction

  function drawGlassSpecular(canvas, geom, fx) {
    const { W, H, rTL, rTR, rBR, rBL } = geom;
    const dpr = Math.min(2, typeof devicePixelRatio === "number" ? devicePixelRatio : 2);
    // Crisp Retina rim up to 512px (interior bounding-box skip keeps CPU work tiny)
    const sW = clamp(Math.round(W * dpr), 64, 512);
    const sH = clamp(Math.round(H * dpr), 64, 512);
    if (canvas.width !== sW) canvas.width = sW;
    if (canvas.height !== sH) canvas.height = sH;
    const ctx = canvas.getContext("2d");
    const img = ctx.createImageData(sW, sH);
    const d = img.data;

    if (fx.type === "glass") {
      const li = clamp(Number(fx.lightIntensity ?? 80) / 100, 0, 1);
      if (li <= 0.005) {
        ctx.clearRect(0, 0, sW, sH);
        return;
      }
      const rad = (Number(fx.lightAngle ?? -60) * Math.PI) / 180;
      const lx = Math.cos(rad);
      const ly = Math.sin(rad);
      const depth = clamp(Number(fx.depth ?? 62) / 100, 0, 1);
      const splay = clamp(Number(fx.splay ?? 0) / 100, 0, 1);
      const maxR = Math.min(W, H) * 0.5;
      const strokeW = clamp(0.55 + maxR * 0.006 * (0.25 + 0.75 * depth) + splay * 0.45, 0.55, 1.6);
      const skipDist = strokeW * 6.5 + 3;
      const innerX0 = skipDist, innerX1 = W - skipDist;
      const innerY0 = skipDist, innerY1 = H - skipDist;
      const hasInner = innerX1 > innerX0 && innerY1 > innerY0;
      const scaleX = W / sW;
      const scaleY = H / sH;
      const peak = strokeW * 0.52;
      const halfW = strokeW * (0.58 + 0.45 * splay);
      const invHalfW = 1 / halfW;
      const bevelAmt = clamp((depth - 0.08) / 0.42, 0, 1);
      for (let j = 0; j < sH; j++) {
        const y = (j + 0.5) * scaleY;
        const yInner = hasInner && y > innerY0 && y < innerY1;
        const rowOff = j * sW;
        for (let i = 0; i < sW; i++) {
          const x = (i + 0.5) * scaleX;
          if (yInner && x > innerX0 && x < innerX1) continue;
          const { sd, nx, ny } = rrectSdf(x, y, W, H, rTL, rTR, rBR, rBL);
          if (sd <= 0 || sd > skipDist) continue;
          const dot = -nx * lx - ny * ly;
          const absDot = Math.abs(dot);
          const curv = Math.min(1, Math.abs(nx * ny) * 3.4);
          const curveGain = 0.68 + 0.48 * curv;
          // Razor-sharp twin opposing diagonal specular arcs (Apple iOS 26 / Figma Liquid Glass)
          const primary = dot > 0 ? Math.pow(dot, 3.6) + Math.pow(dot, 12) * 0.45 : 0;
          const opposite = dot < 0 ? Math.pow(-dot, 4.2) * 0.62 + Math.pow(-dot, 12) * 0.25 : 0;
          const ambient = 0.16 * (0.55 + 0.45 * absDot);
          const uDist = (sd - peak) * invHalfW;
          const razor = Math.exp(-(uDist * uDist)) * (ambient + (0.45 + 0.50 * bevelAmt) * (primary + 0.85 * opposite) * curveGain);
          const causticU = (sd - strokeW * 2.4) / Math.max(1.2, strokeW * 1.45);
          const caustic = Math.exp(-(causticU * causticU)) * (primary * 0.11 + opposite * 0.065) * bevelAmt;
          const a = (razor + caustic) * li;
          if (a < 0.004) continue;
          const idx = (rowOff + i) * 4;
          d[idx] = 255;
          d[idx + 1] = 255;
          d[idx + 2] = 255;
          d[idx + 3] = a >= 1 ? 255 : Math.round(a * 255);
        }
      }
      ctx.putImageData(img, 0, 0);
      return;
    }

    if (fx.type === "pattern-refraction") {
      // Subtle glossy highlight along each optical rib peak
      const strength = clamp(Number(fx.strength ?? 55) / 100, 0, 1);
      if (strength <= 0.02) {
        ctx.clearRect(0, 0, sW, sH);
        return;
      }
      const period = Math.max(6, (Number(fx.scale ?? 12) / 100) * Math.min(W, H));
      const ang = (Number(fx.angle ?? 45) * Math.PI) / 180;
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const pat = fx.pattern || "lenticular";
      const invPeriod = 1 / period;
      const scaleX = W / sW;
      const scaleY = H / sH;
      for (let j = 0; j < sH; j++) {
        const y = (j + 0.5) * scaleY;
        const rowOff = j * sW;
        for (let i = 0; i < sW; i++) {
          const x = (i + 0.5) * scaleX;
          const u = x * ca + y * sa;
          const v = -x * sa + y * ca;
          let sheen = 0;
          if (pat === "lenticular" || pat === "fluted") {
            const ph = ((u * invPeriod) % 1 + 1) % 1;
            const s = Math.sin(ph * Math.PI);
            sheen = s > 0 ? s * s * s * s * s * s * 0.22 : 0;
          } else if (pat === "waves") {
            const wv = u + Math.sin(v * invPeriod * 1.4) * period * 0.65;
            const ph = ((wv * invPeriod) % 1 + 1) % 1;
            const s = Math.sin(ph * Math.PI);
            sheen = s > 0 ? s * s * s * s * s * s * 0.2 : 0;
          } else if (pat === "ripple") {
            const r = Math.hypot(x - W * 0.5, y - H * 0.5);
            const ph = ((r * invPeriod) % 1 + 1) % 1;
            const s = Math.sin(ph * Math.PI);
            sheen = s > 0 ? s * s * s * s * s * s * 0.2 : 0;
          } else if (pat === "mosaic" || pat === "crosshatch") {
            const pu = ((u * invPeriod) % 1 + 1) % 1;
            const pv = ((v * invPeriod) % 1 + 1) % 1;
            const edge = Math.min(pu, 1 - pu, pv, 1 - pv);
            sheen = Math.exp(-edge * 14) * 0.22;
          }
          const a = clamp(sheen * strength, 0, 0.35);
          if (a < 0.004) continue;
          const idx = (rowOff + i) * 4;
          d[idx] = 255;
          d[idx + 1] = 255;
          d[idx + 2] = 255;
          d[idx + 3] = Math.round(a * 255);
        }
      }
      ctx.putImageData(img, 0, 0);
      return;
    }
    ctx.clearRect(0, 0, sW, sH);
  }

  // -------------------------------------------------------------------------------------------
  // SVG <filter> builders for all 16 effects

  /**
   * Emit a displacement + optional continuous spectral chromatic dispersion pipeline from `inName` to `outName`.
   * When `spectral` is true (Liquid Glass), uses 5 energy-conserving spectral bands (Red -> Amber ->
   * Green -> Cyan -> Violet) so dispersion renders as a silky continuous prism rainbow instead of 3
   * hard disconnected RGB ghosts.
   */
  function displaceStage(inName, outName, mapUrl, W, H, scale, dispersionFrac, blurPx, spectral = false, satBoost = 1) {
    let pre = "";
    let src = inName;
    if (blurPx > 0.05) {
      pre += `<feGaussianBlur in="${src}" stdDeviation="${blurPx.toFixed(2)}" result="${outName}_b"/>`;
      src = `${outName}_b`;
    }
    if (satBoost > 1.01) {
      pre += `<feColorMatrix in="${src}" type="saturate" values="${satBoost.toFixed(2)}" result="${outName}_v"/>`;
      src = `${outName}_v`;
    }
    if (Math.abs(scale) < 0.05) {
      return pre ? `${pre}<feOffset in="${src}" dx="0" dy="0" result="${outName}"/>` : `<feOffset in="${inName}" dx="0" dy="0" result="${outName}"/>`;
    }
    const map = `<feImage href="${mapUrl}" x="0" y="0" width="${W}" height="${H}" preserveAspectRatio="none" result="${outName}_m"/>`;
    if (dispersionFrac > 0.004) {
      if (spectral) {
        // 5-band continuous spectral prism (sums: R=1.00, G=1.00, B=1.00 -> exact colour preservation in center)
        const s1 = scale * (1 - dispersionFrac);
        const s2 = scale * (1 - dispersionFrac * 0.5);
        const s3 = scale;
        const s4 = scale * (1 + dispersionFrac * 0.5);
        const s5 = scale * (1 + dispersionFrac);
        return `${pre}${map}
          <feDisplacementMap in="${src}" in2="${outName}_m" scale="${s1.toFixed(2)}" xChannelSelector="R" yChannelSelector="G" result="${outName}_d1"/>
          <feDisplacementMap in="${src}" in2="${outName}_m" scale="${s2.toFixed(2)}" xChannelSelector="R" yChannelSelector="G" result="${outName}_d2"/>
          <feDisplacementMap in="${src}" in2="${outName}_m" scale="${s3.toFixed(2)}" xChannelSelector="R" yChannelSelector="G" result="${outName}_d3"/>
          <feDisplacementMap in="${src}" in2="${outName}_m" scale="${s4.toFixed(2)}" xChannelSelector="R" yChannelSelector="G" result="${outName}_d4"/>
          <feDisplacementMap in="${src}" in2="${outName}_m" scale="${s5.toFixed(2)}" xChannelSelector="R" yChannelSelector="G" result="${outName}_d5"/>
          <feColorMatrix in="${outName}_d1" type="matrix" values="0.58 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="${outName}_c1"/>
          <feColorMatrix in="${outName}_d2" type="matrix" values="0.42 0 0 0 0  0 0.33 0 0 0  0 0 0 0 0  0 0 0 1 0" result="${outName}_c2"/>
          <feColorMatrix in="${outName}_d3" type="matrix" values="0 0 0 0 0  0 0.34 0 0 0  0 0 0 0 0  0 0 0 1 0" result="${outName}_c3"/>
          <feColorMatrix in="${outName}_d4" type="matrix" values="0 0 0 0 0  0 0.33 0 0 0  0 0 0.42 0 0  0 0 0 1 0" result="${outName}_c4"/>
          <feColorMatrix in="${outName}_d5" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0.58 0 0  0 0 0 1 0" result="${outName}_c5"/>
          <feComposite in="${outName}_c1" in2="${outName}_c2" operator="arithmetic" k1="0" k2="1" k3="1" k4="0" result="${outName}_s12"/>
          <feComposite in="${outName}_s12" in2="${outName}_c3" operator="arithmetic" k1="0" k2="1" k3="1" k4="0" result="${outName}_s13"/>
          <feComposite in="${outName}_s13" in2="${outName}_c4" operator="arithmetic" k1="0" k2="1" k3="1" k4="0" result="${outName}_s14"/>
          <feComposite in="${outName}_s14" in2="${outName}_c5" operator="arithmetic" k1="0" k2="1" k3="1" k4="0" result="${outName}"/>`;
      }
      const sR = scale * (1 - dispersionFrac);
      const sG = scale;
      const sB = scale * (1 + dispersionFrac);
      return `${pre}${map}
        <feDisplacementMap in="${src}" in2="${outName}_m" scale="${sR.toFixed(2)}" xChannelSelector="R" yChannelSelector="G" result="${outName}_dr"/>
        <feDisplacementMap in="${src}" in2="${outName}_m" scale="${sG.toFixed(2)}" xChannelSelector="R" yChannelSelector="G" result="${outName}_dg"/>
        <feDisplacementMap in="${src}" in2="${outName}_m" scale="${sB.toFixed(2)}" xChannelSelector="R" yChannelSelector="G" result="${outName}_db"/>
        <feColorMatrix in="${outName}_dr" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="${outName}_r"/>
        <feColorMatrix in="${outName}_dg" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" result="${outName}_g"/>
        <feColorMatrix in="${outName}_db" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" result="${outName}_b"/>
        <feComposite in="${outName}_r" in2="${outName}_g" operator="arithmetic" k1="0" k2="1" k3="1" k4="0" result="${outName}_rg"/>
        <feComposite in="${outName}_rg" in2="${outName}_b" operator="arithmetic" k1="0" k2="1" k3="1" k4="0" result="${outName}"/>`;
    }
    return `${pre}${map}<feDisplacementMap in="${src}" in2="${outName}_m" scale="${scale.toFixed(2)}" xChannelSelector="R" yChannelSelector="G" result="${outName}"/>`;
  }

  function buildStage(fx, inName, outName, geom, el) {
    const { W, H, rTL, rTR, rBR, rBL } = geom;
    // Smooth optical displacement maps interpolate cleanly on GPU at 128px (4x faster to build & decode)
    const mapW = clamp(Math.round(W * 0.5), 48, 128);
    const mapH = clamp(Math.round(H * 0.5), 48, 128);
    const hiW = clamp(Math.round(W * 0.75), 64, 192);
    const hiH = clamp(Math.round(H * 0.75), 64, 192);
    const glassW = clamp(Math.round(W), 128, 320);
    const glassH = clamp(Math.round(H), 128, 320);

    switch (fx.type) {
      case "glass": {
        const refr = clamp(Number(fx.refraction ?? 80) / 100, 0, 1);
        const depth = clamp(Number(fx.depth ?? 65) / 100, 0, 1);
        const disp = clamp(Number(fx.dispersion ?? 50) / 100, 0, 1);
        const frost = clamp(Number(fx.frost ?? 6) / 100, 0, 1);
        const splay = clamp(Number(fx.splay ?? 0) / 100, 0, 1);
        const maxR = Math.min(W, H) * 0.5;
        // Strictly monotonic C1 dome profile: u(s) = s + (a/p)*(1-s)^p with a <= 0.92 guarantees
        // du/ds = 1 - a*(1-s)^(p-1) >= 0.08 > 0 everywhere -> ZERO folding creases or mirrored tears!
        const bevel = Math.max(1.5, maxR * (0.03 + 0.52 * depth + 0.22 * splay));
        const power = 2.85 - splay * 1.05; // 2.85 tight glossy rim -> 1.80 broad dome splay
        const maxDisp = Math.min(bevel * ((refr * 0.92) / power), 68);
        // feDisplacementMap applies scale * (channel/255 - 0.5), so scale = 2 * maxDisp gives exact pixel displacement
        const scale = maxDisp * 2;
        const key = `glass2:${Math.round(W)}x${Math.round(H)}:${Math.round(rTL)},${Math.round(rTR)},${Math.round(rBR)},${Math.round(rBL)}:${bevel.toFixed(1)}:${power.toFixed(2)}`;
        const url = cacheGet(key, () =>
          makePng(glassW, glassH, (data, mw, mh) => {
            for (let j = 0; j < mh; j++) {
              const y = ((j + 0.5) / mh) * H;
              for (let i = 0; i < mw; i++) {
                const x = ((i + 0.5) / mw) * W;
                const { sd, nx, ny } = rrectSdf(x, y, W, H, rTL, rTR, rBR, rBL);
                const idx = (j * mw + i) * 4;
                if (sd >= bevel) {
                  data[idx] = 128; data[idx + 1] = 128; data[idx + 2] = 128; data[idx + 3] = 255;
                  continue;
                }
                // Extrapolate rim vector smoothly past sd <= 0 so bilinear feImage never stair-steps the circular border!
                const t = sd <= 0 ? 0 : sd / bevel;
                const mag = Math.pow(1 - t, power);
                data[idx] = clampByte(128 + nx * mag * 127);
                data[idx + 1] = clampByte(128 + ny * mag * 127);
                data[idx + 2] = 128;
                data[idx + 3] = 255;
              }
            }
          }),
        );
        const dispFrac = disp * 0.24;
        const blurPx = frost * 18;
        const satBoost = frost > 0.02 ? 1 + Math.min(0.24, frost * 0.85) : 1;
        return displaceStage(inName, outName, url, W, H, scale, dispFrac, blurPx, disp > 0.15, satBoost);
      }

      case "pattern-refraction": {
        const pat = String(fx.pattern || "lenticular");
        const strength = clamp(Number(fx.strength ?? 55) / 100, 0, 1);
        const smooth = clamp(Number(fx.smoothness ?? 15) / 100, 0, 1);
        const frost = clamp(Number(fx.frost ?? 0) / 100, 0, 1);
        const disp = clamp(Number(fx.dispersion ?? 25) / 100, 0, 1);
        const sc = clamp(Number(fx.scale ?? 12) / 100, 0.02, 1);
        const angle = Number(fx.angle ?? 45);
        const period = Math.max(6, sc * Math.min(W, H));
        const rad = (angle * Math.PI) / 180;
        const ca = Math.cos(rad), sa = Math.sin(rad);
        const scale = strength * Math.min(period * 1.15, 64);
        const key = `pat:${pat}:${Math.round(W)}x${Math.round(H)}:${period.toFixed(1)}:${Math.round(angle)}:${smooth.toFixed(2)}`;
        const url = cacheGet(key, () =>
          makePng(hiW, hiH, (data, mw, mh) => {
            for (let j = 0; j < mh; j++) {
              const y = ((j + 0.5) / mh) * H;
              for (let i = 0; i < mw; i++) {
                const x = ((i + 0.5) / mw) * W;
                const u = x * ca + y * sa;
                const v = -x * sa + y * ca;
                let du = 0, dv = 0;
                if (pat === "lenticular") {
                  const ph = (((u / period) % 1) + 1) % 1;
                  const saw = (ph - 0.5) * 2;
                  du = saw * (1 - smooth * 0.45) + Math.sin(ph * Math.PI * 2) * smooth * 0.45;
                } else if (pat === "fluted") {
                  du = Math.cos((u / period) * Math.PI * 2);
                } else if (pat === "waves") {
                  const wv = u + Math.sin((v / period) * 1.35) * period * 0.7;
                  const ph = (((wv / period) % 1) + 1) % 1;
                  const saw = (ph - 0.5) * 2;
                  du = saw * (1 - smooth * 0.5) + Math.sin(ph * Math.PI * 2) * smooth * 0.5;
                  dv = Math.cos((v / period) * 1.35) * 0.35;
                } else if (pat === "ripple") {
                  const rx = x - W * 0.5, ry = y - H * 0.5;
                  const r = Math.hypot(rx, ry) || 1;
                  const w = Math.sin((r / period) * Math.PI * 2);
                  du = (rx / r) * w;
                  dv = (ry / r) * w;
                  const idx = (j * mw + i) * 4;
                  data[idx] = clampByte(128 + du * 127);
                  data[idx + 1] = clampByte(128 + dv * 127);
                  data[idx + 2] = 128;
                  data[idx + 3] = 255;
                  continue;
                } else if (pat === "mosaic") {
                  const pu = (((u / period) % 1) + 1) % 1 - 0.5;
                  const pv = (((v / period) % 1) + 1) % 1 - 0.5;
                  du = pu * 2;
                  dv = pv * 2;
                } else {
                  // crosshatch
                  du = Math.sin((u / period) * Math.PI * 2);
                  dv = Math.sin((v / period) * Math.PI * 2);
                }
                const dx = du * ca - dv * sa;
                const dy = du * sa + dv * ca;
                const idx = (j * mw + i) * 4;
                data[idx] = clampByte(128 + dx * 127);
                data[idx + 1] = clampByte(128 + dy * 127);
                data[idx + 2] = 128;
                data[idx + 3] = 255;
              }
            }
          }),
        );
        return displaceStage(inName, outName, url, W, H, scale, disp * 0.22, frost * 16, disp * 0.6);
      }

      case "lens-distortion": {
        const dist = clamp(Number(fx.distortion ?? 0.5), -1, 1);
        const aberr = clamp(Number(fx.aberration ?? 0.25), 0, 1);
        const cx = clamp(Number(fx.centerX ?? 50) / 100, 0, 1);
        const cy = clamp(Number(fx.centerY ?? 50) / 100, 0, 1);
        const mode = String(fx.mode || "lateral");
        const maxScale = Math.min(W, H) * 0.28;
        const scale = (Math.abs(dist) > 0.01 ? dist : aberr * 0.25) * maxScale;
        const key = `lens:${Math.round(W)}x${Math.round(H)}:${cx.toFixed(2)},${cy.toFixed(2)}:${mode}`;
        const url = cacheGet(key, () =>
          makePng(mapW, mapH, (data, mw, mh) => {
            for (let j = 0; j < mh; j++) {
              const ny = (j + 0.5) / mh - cy;
              for (let i = 0; i < mw; i++) {
                const nx = (i + 0.5) / mw - cx;
                const r2 = nx * nx + ny * ny;
                const f = Math.min(1, r2 * 2.2);
                const dx = mode === "lateral" ? nx * f * 2 : nx * Math.sqrt(r2) * 2.2;
                const dy = mode === "lateral" ? ny * f * 2 : ny * Math.sqrt(r2) * 2.2;
                const idx = (j * mw + i) * 4;
                data[idx] = clampByte(128 + clamp(dx, -1, 1) * 127);
                data[idx + 1] = clampByte(128 + clamp(dy, -1, 1) * 127);
                data[idx + 2] = 128;
                data[idx + 3] = 255;
              }
            }
          }),
        );
        return displaceStage(inName, outName, url, W, H, scale, aberr * 0.35, 0, aberr * 0.8);
      }

      case "warp": {
        const style = String(fx.style || "ripple");
        const strength = clamp(Number(fx.strength ?? 55) / 100, 0, 1);
        const freq = clamp(Number(fx.frequency ?? 6), 1, 20);
        const cx = clamp(Number(fx.centerX ?? 50) / 100, 0, 1);
        const cy = clamp(Number(fx.centerY ?? 50) / 100, 0, 1);
        const ang = (Number(fx.angle ?? 0) * Math.PI) / 180;
        const scale = strength * Math.min(W, H) * 0.22;
        const key = `warp:${style}:${Math.round(W)}x${Math.round(H)}:${freq.toFixed(1)}:${cx.toFixed(2)},${cy.toFixed(2)}:${Math.round(Number(fx.angle ?? 0))}`;
        const url = cacheGet(key, () =>
          makePng(mapW, mapH, (data, mw, mh) => {
            const ca = Math.cos(ang), sa = Math.sin(ang);
            for (let j = 0; j < mh; j++) {
              const py = (j + 0.5) / mh - cy;
              for (let i = 0; i < mw; i++) {
                const px = (i + 0.5) / mw - cx;
                const r = Math.hypot(px, py) || 1e-4;
                let dx = 0, dy = 0;
                if (style === "ripple") {
                  const w = Math.sin(r * freq * Math.PI * 2);
                  dx = (px / r) * w;
                  dy = (py / r) * w;
                } else if (style === "swirl") {
                  const fall = Math.max(0, 1 - r * 1.8);
                  const a = fall * fall * freq * 0.6;
                  const rx = px * Math.cos(a) - py * Math.sin(a) - px;
                  const ry = px * Math.sin(a) + py * Math.cos(a) - py;
                  dx = clamp(rx * 3.5, -1, 1);
                  dy = clamp(ry * 3.5, -1, 1);
                } else if (style === "wave") {
                  const u = px * ca + py * sa;
                  const v = -px * sa + py * ca;
                  const w = Math.sin(u * freq * Math.PI * 2);
                  const w2 = Math.cos(v * freq * Math.PI * 1.5) * 0.3;
                  dx = clamp(w * -sa + w2 * ca, -1, 1);
                  dy = clamp(w * ca + w2 * sa, -1, 1);
                } else {
                  // bulge
                  const fall = Math.max(0, 1 - r * 2);
                  const m = fall * fall;
                  dx = clamp(-px * m * 2.5, -1, 1);
                  dy = clamp(-py * m * 2.5, -1, 1);
                }
                const idx = (j * mw + i) * 4;
                data[idx] = clampByte(128 + dx * 127);
                data[idx + 1] = clampByte(128 + dy * 127);
                data[idx + 2] = 128;
                data[idx + 3] = 255;
              }
            }
          }),
        );
        return displaceStage(inName, outName, url, W, H, scale, 0, 0, 0);
      }

      case "moving-blobs": {
        const strength = clamp(Number(fx.strength ?? 55) / 100, 0, 1);
        const sc = clamp(Number(fx.scale ?? 3.5), 0.5, 12);
        const disp = clamp(Number(fx.dispersion ?? 35) / 100, 0, 1);
        const seed = Number(fx.seed ?? 12) * 0.37;
        const scale = strength * Math.min(W, H) * 0.25;
        const key = `blobs:${Math.round(W)}x${Math.round(H)}:${sc.toFixed(2)}:${seed.toFixed(2)}`;
        const url = cacheGet(key, () =>
          makePng(mapW, mapH, (data, mw, mh) => {
            const asp = W / H;
            for (let j = 0; j < mh; j++) {
              const v = ((j + 0.5) / mh) * sc;
              for (let i = 0; i < mw; i++) {
                const u = ((i + 0.5) / mw) * sc * asp;
                const wx = fbm2(u + seed, v - seed * 0.6) - 0.5;
                const wy = fbm2(u + 4.3 - seed * 0.5, v + 2.1 + seed) - 0.5;
                const dx = (fbm2(u + wx * 2.4 + 1.7, v + wy * 2.4) - 0.5) * 2;
                const dy = (fbm2(u + wx * 2.4, v + wy * 2.4 + 8.3) - 0.5) * 2;
                const idx = (j * mw + i) * 4;
                data[idx] = clampByte(128 + clamp(dx, -1, 1) * 127);
                data[idx + 1] = clampByte(128 + clamp(dy, -1, 1) * 127);
                data[idx + 2] = 128;
                data[idx + 3] = 255;
              }
            }
          }),
        );
        return displaceStage(inName, outName, url, W, H, scale, disp * 0.24, 0, disp * 0.5);
      }

      case "slice-shift": {
        const slices = clamp(Math.round(Number(fx.slices ?? 10)), 2, 40);
        const offset = clamp(Number(fx.offset ?? 28), -100, 100);
        const angle = Number(fx.angle ?? 45);
        const dir = String(fx.direction || "parallel");
        const disp = clamp(Number(fx.dispersion ?? 12) / 100, 0, 1);
        const rad = (angle * Math.PI) / 180;
        const ca = Math.cos(rad), sa = Math.sin(rad);
        const scale = (Math.abs(offset) / 100) * Math.min(W, H) * 0.24;
        const sign = offset < 0 ? -1 : 1;
        const key = `slice:${slices}:${Math.round(angle)}:${dir}:${sign}`;
        const url = cacheGet(key, () =>
          makePng(mapW, mapH, (data, mw, mh) => {
            for (let j = 0; j < mh; j++) {
              const y = (j + 0.5) / mh - 0.5;
              for (let i = 0; i < mw; i++) {
                const x = (i + 0.5) / mw - 0.5;
                const across = x * ca + y * sa;
                const band = Math.floor((across + 1) * slices);
                const frac = ((across + 1) * slices) - band;
                let s = 0;
                if (dir === "parallel") s = (frac - 0.5) * 2;
                else if (dir === "zigzag") s = (band % 2 === 0 ? 1 : -1) * 0.85;
                else s = (hash2(band, 3.1) - 0.5) * 2;
                s *= sign;
                // Shift perpendicular to slice boundary
                const dx = -sa * s;
                const dy = ca * s;
                const idx = (j * mw + i) * 4;
                data[idx] = clampByte(128 + clamp(dx, -1, 1) * 127);
                data[idx + 1] = clampByte(128 + clamp(dy, -1, 1) * 127);
                data[idx + 2] = 128;
                data[idx + 3] = 255;
              }
            }
          }),
        );
        return displaceStage(inName, outName, url, W, H, scale, disp * 0.2, 0, disp * 0.4);
      }

      case "pixel-stretch": {
        const pos = clamp(Number(fx.position ?? 50) / 100, 0, 1);
        const dir = String(fx.direction || "right");
        const soft = clamp(Number(fx.smoothness ?? 0) / 100, 0, 1);
        const horiz = dir === "right" || dir === "left";
        const span = horiz ? W : H;
        // scale = span * 2 lets 127/255 encode up to +-span px displacement cleanly!
        const scale = span * 2;
        const key = `stretch:${dir}:${pos.toFixed(3)}:${soft.toFixed(2)}:${Math.round(span)}`;
        const url = cacheGet(key, () =>
          makePng(horiz ? Math.min(256, Math.max(64, Math.round(W))) : 4, horiz ? 4 : Math.min(256, Math.max(64, Math.round(H))), (data, mw, mh) => {
            for (let j = 0; j < mh; j++) {
              const fy = (j + 0.5) / mh;
              for (let i = 0; i < mw; i++) {
                const fx0 = (i + 0.5) / mw;
                let dx = 0, dy = 0;
                if (dir === "right" && fx0 > pos) dx = pos - fx0;
                else if (dir === "left" && fx0 < pos) dx = pos - fx0;
                else if (dir === "down" && fy > pos) dy = pos - fy;
                else if (dir === "up" && fy < pos) dy = pos - fy;
                const idx = (j * mw + i) * 4;
                // feDisplacementMap: P'(x) = P(x + scale * (R/255 - 0.5)); with scale = 2*span, offset = (pos - fx0) * span => R/255 - 0.5 = (pos - fx0) / 2
                data[idx] = clampByte(128 + dx * 127);
                data[idx + 1] = clampByte(128 + dy * 127);
                data[idx + 2] = 128;
                data[idx + 3] = 255;
              }
            }
          }),
        );
        return displaceStage(inName, outName, url, W, H, scale, 0, soft * 6, 0);
      }

      case "pixelate": {
        const size = clamp(Math.round(Number(fx.size ?? 12)), 2, 64);
        const half = Math.max(1, Math.floor(size / 2));
        // Pure GPU SVG mosaic: sample 1px at each cell center and dilate into razor-sharp blocks (zero seam artifacts, zero PNG encode)
        return `<feFlood x="${half}" y="${half}" width="1" height="1" flood-color="#ffffff" result="${outName}_pt"/>
          <feComposite in="${outName}_pt" x="0" y="0" width="${size}" height="${size}" result="${outName}_cell"/>
          <feTile in="${outName}_cell" result="${outName}_grid"/>
          <feComposite in="${inName}" in2="${outName}_grid" operator="in" result="${outName}_samp"/>
          <feMorphology in="${outName}_samp" operator="dilate" radius="${half}" result="${outName}_blk"/>
          <feComposite in="${outName}_blk" in2="${inName}" operator="in" result="${outName}"/>`;
      }

      case "gooey-merge": {
        const blur = clamp(Number(fx.blur ?? 10), 1, 40);
        const thresh = clamp(Number(fx.threshold ?? 50) / 100, 0.05, 0.95);
        const sharp = clamp(Number(fx.sharpness ?? 18), 4, 40);
        const intercept = -thresh * sharp;
        return `<feGaussianBlur in="${inName}" stdDeviation="${blur.toFixed(2)}" result="${outName}_b"/>
          <feColorMatrix in="${outName}_b" type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 ${sharp.toFixed(2)} ${intercept.toFixed(2)}" result="${outName}"/>`;
      }

      case "bloom": {
        const thresh = clamp(Number(fx.threshold ?? 55) / 100, 0, 0.98);
        const intensity = clamp(Number(fx.intensity ?? 95) / 100, 0, 2.5);
        const radius = clamp(Number(fx.radius ?? 18), 1, 60);
        const [tr, tg, tb] = parseColor(fx.tint || "#ffffff", el);
        const slope = 1 / Math.max(0.05, 1 - thresh);
        const intercept = -thresh * slope;
        const rM = (tr * intensity).toFixed(3);
        const gM = (tg * intensity).toFixed(3);
        const bM = (tb * intensity).toFixed(3);
        return `<feComponentTransfer in="${inName}" result="${outName}_hi">
            <feFuncR type="linear" slope="${slope.toFixed(3)}" intercept="${intercept.toFixed(3)}"/>
            <feFuncG type="linear" slope="${slope.toFixed(3)}" intercept="${intercept.toFixed(3)}"/>
            <feFuncB type="linear" slope="${slope.toFixed(3)}" intercept="${intercept.toFixed(3)}"/>
          </feComponentTransfer>
          <feGaussianBlur in="${outName}_hi" stdDeviation="${(radius * 0.45).toFixed(2)}" result="${outName}_b1"/>
          <feGaussianBlur in="${outName}_hi" stdDeviation="${radius.toFixed(2)}" result="${outName}_b2"/>
          <feBlend in="${outName}_b1" in2="${outName}_b2" mode="screen" result="${outName}_b"/>
          <feColorMatrix in="${outName}_b" type="matrix" values="${rM} 0 0 0 0  0 ${gM} 0 0 0  0 0 ${bM} 0 0  0 0 0 1 0" result="${outName}_t"/>
          <feBlend in="${inName}" in2="${outName}_t" mode="screen" result="${outName}"/>`;
      }

      case "bokeh-blur": {
        const radius = clamp(Number(fx.radius ?? 10), 1, 40);
        const boost = clamp(Number(fx.boost ?? 60) / 100, 0, 1);
        const thresh = clamp(Number(fx.threshold ?? 65) / 100, 0.1, 0.95);
        const slope = 1 / Math.max(0.08, 1 - thresh);
        const intercept = -thresh * slope;
        const dil = clamp(radius * 0.38, 1, 14);
        const k = (boost * 0.85).toFixed(3);
        return `<feGaussianBlur in="${inName}" stdDeviation="${(radius * 0.8).toFixed(2)}" result="${outName}_base"/>
          <feComponentTransfer in="${inName}" result="${outName}_hi">
            <feFuncR type="linear" slope="${slope.toFixed(3)}" intercept="${intercept.toFixed(3)}"/>
            <feFuncG type="linear" slope="${slope.toFixed(3)}" intercept="${intercept.toFixed(3)}"/>
            <feFuncB type="linear" slope="${slope.toFixed(3)}" intercept="${intercept.toFixed(3)}"/>
          </feComponentTransfer>
          <feMorphology in="${outName}_hi" operator="dilate" radius="${dil.toFixed(2)}" result="${outName}_disk"/>
          <feGaussianBlur in="${outName}_disk" stdDeviation="${(radius * 0.45).toFixed(2)}" result="${outName}_soft"/>
          <feColorMatrix in="${outName}_soft" type="matrix" values="${k} 0 0 0 0  0 ${k} 0 0 0  0 0 ${k} 0 0  0 0 0 1 0" result="${outName}_bk"/>
          <feBlend in="${outName}_base" in2="${outName}_bk" mode="screen" result="${outName}"/>`;
      }

      case "gradient-map": {
        const c0 = parseColor(fx.shadow || "#1b1464", el);
        const c1 = parseColor(fx.midtone || "#6d28d9", el);
        const c2 = parseColor(fx.highlight || "#f9a8d4", el);
        const mix = clamp(Number(fx.mix ?? 100) / 100, 0, 1);
        const table = (ch) => {
          const vals = [];
          for (let i = 0; i <= 16; i++) {
            const t = i / 16;
            const v = t < 0.5 ? c0[ch] + (c1[ch] - c0[ch]) * (t * 2) : c1[ch] + (c2[ch] - c1[ch]) * ((t - 0.5) * 2);
            vals.push(v.toFixed(4));
          }
          return vals.join(" ");
        };
        const mapped = `<feColorMatrix in="${inName}" type="matrix" values="0.2126 0.7152 0.0722 0 0  0.2126 0.7152 0.0722 0 0  0.2126 0.7152 0.0722 0 0  0 0 0 1 0" result="${outName}_lum"/>
          <feComponentTransfer in="${outName}_lum" result="${outName}_gm">
            <feFuncR type="table" tableValues="${table(0)}"/>
            <feFuncG type="table" tableValues="${table(1)}"/>
            <feFuncB type="table" tableValues="${table(2)}"/>
          </feComponentTransfer>`;
        if (mix >= 0.995) return `${mapped}<feOffset in="${outName}_gm" dx="0" dy="0" result="${outName}"/>`;
        return `${mapped}<feComposite in="${outName}_gm" in2="${inName}" operator="arithmetic" k1="0" k2="${mix.toFixed(3)}" k3="${(1 - mix).toFixed(3)}" k4="0" result="${outName}"/>`;
      }

      case "color-adjust": {
        const exp = Math.pow(2, clamp(Number(fx.exposure ?? 0), -100, 100) / 50);
        const con = 1 + clamp(Number(fx.contrast ?? 15), -100, 100) / 100;
        const sat = Math.max(0, 1 + clamp(Number(fx.saturation ?? 15), -100, 100) / 100);
        const temp = clamp(Number(fx.temperature ?? 0), -100, 100) / 250;
        const tint = clamp(Number(fx.tint ?? 0), -100, 100) / 250;
        const rS = (exp * con * (1 + temp)).toFixed(4);
        const gS = (exp * con * (1 - tint * 0.6)).toFixed(4);
        const bS = (exp * con * (1 - temp + tint * 0.4)).toFixed(4);
        const off = (0.5 * (1 - con)).toFixed(4);
        return `<feColorMatrix in="${inName}" type="saturate" values="${sat.toFixed(3)}" result="${outName}_sat"/>
          <feColorMatrix in="${outName}_sat" type="matrix" values="${rS} 0 0 0 ${off}  0 ${gS} 0 0 ${off}  0 0 ${bS} 0 ${off}  0 0 0 1 0" result="${outName}"/>`;
      }

      case "crt-screen": {
        const pitch = clamp(Math.round(Number(fx.scale ?? 4)), 2, 16);
        const scan = clamp(Number(fx.scanlines ?? 55) / 100, 0, 1);
        const glow = clamp(Number(fx.glow ?? 30) / 100, 0, 1);
        const curv = clamp(Number(fx.curvature ?? 18) / 100, 0, 1);
        const aberr = clamp(Number(fx.aberration ?? 30) / 100, 0, 1);
        // Subtle phosphor aperture grille + scanline tile
        const tileW = pitch * 3;
        const tileH = Math.max(2, pitch);
        const tileUrl = cacheGet(`crt:${tileW}x${tileH}:${scan.toFixed(2)}`, () =>
          makePng(tileW, tileH, (data, mw, mh) => {
            for (let j = 0; j < mh; j++) {
              const rowDim = j === mh - 1 && mh >= 3 ? 1 - scan * 0.72 : 1 - scan * 0.12;
              for (let i = 0; i < mw; i++) {
                const sub = Math.floor(i / pitch) % 3;
                const boost = 1 + scan * 0.25;
                const dim = 1 - scan * 0.55;
                const r = (sub === 0 ? boost : dim) * rowDim;
                const g = (sub === 1 ? boost : dim) * rowDim;
                const b = (sub === 2 ? boost : dim) * rowDim;
                const idx = (j * mw + i) * 4;
                data[idx] = clampByte(r * 255);
                data[idx + 1] = clampByte(g * 255);
                data[idx + 2] = clampByte(b * 255);
                data[idx + 3] = 255;
              }
            }
          }),
        );
        let stage = "";
        let cur = inName;
        if (curv > 0.02 || aberr > 0.02) {
          const lensUrl = cacheGet(`crt-lens:${Math.round(W)}x${Math.round(H)}`, () =>
            makePng(mapW, mapH, (data, mw, mh) => {
              for (let j = 0; j < mh; j++) {
                const ny = (j + 0.5) / mh - 0.5;
                for (let i = 0; i < mw; i++) {
                  const nx = (i + 0.5) / mw - 0.5;
                  const r2 = nx * nx + ny * ny;
                  const idx = (j * mw + i) * 4;
                  data[idx] = clampByte(128 + clamp(nx * r2 * 3, -1, 1) * 127);
                  data[idx + 1] = clampByte(128 + clamp(ny * r2 * 3, -1, 1) * 127);
                  data[idx + 2] = 128;
                  data[idx + 3] = 255;
                }
              }
            }),
          );
          stage += displaceStage(cur, `${outName}_c`, lensUrl, W, H, Math.max(curv * 32, aberr * 8), aberr * 0.28, 0, 0);
          cur = `${outName}_c`;
        }
        stage += `<feImage href="${tileUrl}" x="0" y="0" width="${tileW}" height="${tileH}" result="${outName}_pt"/>
          <feTile in="${outName}_pt" result="${outName}_grid"/>
          <feBlend in="${cur}" in2="${outName}_grid" mode="multiply" result="${outName}_m"/>`;
        if (glow > 0.02) {
          stage += `<feGaussianBlur in="${cur}" stdDeviation="${(glow * 5).toFixed(2)}" result="${outName}_gb"/>
            <feColorMatrix in="${outName}_gb" type="matrix" values="${(glow * 0.55).toFixed(3)} 0 0 0 0  0 ${(glow * 0.55).toFixed(3)} 0 0 0  0 0 ${(glow * 0.55).toFixed(3)} 0 0  0 0 0 1 0" result="${outName}_gt"/>
            <feBlend in="${outName}_m" in2="${outName}_gt" mode="screen" result="${outName}"/>`;
        } else {
          stage += `<feOffset in="${outName}_m" dx="0" dy="0" result="${outName}"/>`;
        }
        return stage;
      }

      case "outlines": {
        const thick = clamp(Number(fx.thickness ?? 2), 1, 8);
        const sens = clamp(Number(fx.threshold ?? 45) / 100, 0, 1);
        const ink = parseColor(fx.color || "#c4b5fd", el);
        const bg = parseColor(fx.background || "#0b0b12", el);
        const mix = clamp(Number(fx.mix ?? 100) / 100, 0, 1);
        const gain = 1.5 + sens * 7;
        const preBlur = thick > 1.5 ? `<feGaussianBlur in="${inName}" stdDeviation="${((thick - 1) * 0.55).toFixed(2)}" result="${outName}_pb"/>` : `<feOffset in="${inName}" dx="0" dy="0" result="${outName}_pb"/>`;
        const table = (ch) => `${bg[ch].toFixed(3)} ${ink[ch].toFixed(3)}`;
        const core = `${preBlur}
          <feColorMatrix in="${outName}_pb" type="matrix" values="0.2126 0.7152 0.0722 0 0  0.2126 0.7152 0.0722 0 0  0.2126 0.7152 0.0722 0 0  0 0 0 1 0" result="${outName}_gr"/>
          <feConvolveMatrix in="${outName}_gr" order="3" kernelMatrix="-1 -1 -1 -1 8 -1 -1 -1 -1" preserveAlpha="true" result="${outName}_ed"/>
          <feComponentTransfer in="${outName}_ed" result="${outName}_ed2">
            <feFuncR type="linear" slope="${gain.toFixed(2)}" intercept="-0.08"/>
            <feFuncG type="linear" slope="${gain.toFixed(2)}" intercept="-0.08"/>
            <feFuncB type="linear" slope="${gain.toFixed(2)}" intercept="-0.08"/>
          </feComponentTransfer>
          <feComponentTransfer in="${outName}_ed2" result="${outName}_col">
            <feFuncR type="table" tableValues="${table(0)}"/>
            <feFuncG type="table" tableValues="${table(1)}"/>
            <feFuncB type="table" tableValues="${table(2)}"/>
          </feComponentTransfer>`;
        if (mix >= 0.995) return `${core}<feComposite in="${outName}_col" in2="${inName}" operator="in" result="${outName}"/>`;
        return `${core}<feComposite in="${outName}_col" in2="${inName}" operator="in" result="${outName}_masked"/>
          <feComposite in="${outName}_masked" in2="${inName}" operator="arithmetic" k1="0" k2="${mix.toFixed(3)}" k3="${(1 - mix).toFixed(3)}" k4="0" result="${outName}"/>`;
      }

      case "chromatic-metal": {
        const depth = clamp(Number(fx.depth ?? 65) / 100, 0, 1);
        const disp = clamp(Number(fx.dispersion ?? 75) / 100, 0, 1);
        const shine = clamp(Number(fx.shine ?? 85) / 100, 0, 1);
        const rad = (Number(fx.lightAngle ?? -45) * Math.PI) / 180;
        const bevelBlur = 2 + depth * 8;
        const surfScale = 3 + depth * 12;
        const lx = Math.round(W * 0.5 + Math.cos(rad) * Math.max(W, H) * 0.85);
        const ly = Math.round(H * 0.5 + Math.sin(rad) * Math.max(W, H) * 0.85);
        const lz = Math.round(Math.min(W, H) * (0.4 + (1 - depth) * 0.35));
        const sp = 0.9 + shine * 1.6;
        // Spectral iridescence LUT: dark chrome shadow -> vivid rainbow mid-band -> hot white specular
        const iridTable = (ch) => {
          const vals = [];
          const phase = [0, 2.094, 4.188][ch];
          for (let i = 0; i <= 16; i++) {
            const t = i / 16;
            const base = Math.pow(t, 1.15);
            const band = Math.sin(t * Math.PI * 3.0 + phase) * 0.5 + 0.5;
            const env = Math.sin(t * Math.PI) * disp * 0.82;
            const v = clamp(base * (1 - env * 0.55) + band * env + Math.pow(t, 3.6) * 0.55, 0, 1);
            vals.push(v.toFixed(3));
          }
          return vals.join(" ");
        };
        // Sculpt 3D metallic height from layer luminance × alpha so inner text, shapes & photos become chrome
        return `<feColorMatrix in="${inName}" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0.299 0.587 0.114 0 0" result="${outName}_la"/>
          <feGaussianBlur in="${outName}_la" stdDeviation="${bevelBlur.toFixed(2)}" result="${outName}_h"/>
          <feSpecularLighting in="${outName}_h" surfaceScale="${surfScale.toFixed(2)}" specularConstant="${sp.toFixed(2)}" specularExponent="${(10 + shine * 24).toFixed(1)}" lighting-color="#ffffff" result="${outName}_sp">
            <fePointLight x="${lx}" y="${ly}" z="${lz}"/>
          </feSpecularLighting>
          <feDiffuseLighting in="${outName}_h" surfaceScale="${(surfScale * 0.8).toFixed(2)}" diffuseConstant="0.95" lighting-color="#d4e0f4" result="${outName}_df">
            <fePointLight x="${lx}" y="${ly}" z="${lz}"/>
          </feDiffuseLighting>
          <feComposite in="${outName}_sp" in2="${outName}_df" operator="arithmetic" k1="0" k2="0.9" k3="0.65" k4="0.04" result="${outName}_lit"/>
          <feComponentTransfer in="${outName}_lit" result="${outName}_ir">
            <feFuncR type="table" tableValues="${iridTable(0)}"/>
            <feFuncG type="table" tableValues="${iridTable(1)}"/>
            <feFuncB type="table" tableValues="${iridTable(2)}"/>
          </feComponentTransfer>
          <feComposite in="${outName}_ir" in2="${inName}" operator="in" result="${outName}"/>`;
      }

      default:
        return `<feOffset in="${inName}" dx="0" dy="0" result="${outName}"/>`;
    }
  }

  function buildFilterXml(list, geom, el, filterId) {
    let stages = "";
    let prev = "SourceGraphic";
    list.forEach((fx, i) => {
      const out = `fx${i}`;
      stages += buildStage(fx, prev, out, geom, el);
      prev = out;
    });
    const pad = list.some((fx) => fx.type === "bloom" || fx.type === "bokeh-blur" || fx.type === "gooey-merge") ? 20 : 0;
    const x = pad ? `-${pad}%` : "0%";
    const wh = pad ? `${100 + pad * 2}%` : "100%";
    return `<filter id="${filterId}" x="${x}" y="${x}" width="${wh}" height="${wh}" color-interpolation-filters="sRGB">${stages}</filter>`;
  }

  // -------------------------------------------------------------------------------------------
  // -------------------------------------------------------------------------------------------
  // True 32-bit Float WebGL2 Physical Liquid Glass v3 Engine:
  // Hardware-mipmapped progressive edge blur, refract-before-frost (vivid refracted color ribbons
  // around frosted cards), Glisse/iOS 26 circular bezel optics, 3-band 3D inner volume shading,
  // top softbox dome reflection, rim environment mirroring, 7-tap spectral dispersion, warm lower
  // caustic, razor directional + Glisse diagonal specular rim, and optional subtle cursor light.

  const GLASS_VERT = "attribute vec2 p;void main(){gl_Position=vec4(p,0.0,1.0);}";
  const GLASS_VERT_GL2 = `#version 300 es
in vec2 p;
void main() { gl_Position = vec4(p, 0.0, 1.0); }`;

  const GLASS_FRAG_V3_GL2 = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;

uniform sampler2D uTex;
uniform vec2 uRes;
uniform vec2 uSize;
uniform float uPad;
uniform vec4 uTexRect;
uniform vec2 uTexPx;
uniform vec4 uRadii;
uniform float uCornerPow;
uniform int uShape;
uniform sampler2D uField;
uniform vec4 uFieldInfo;
uniform vec4 uFieldMap;
uniform sampler2D uPaint;
uniform int uStyle;
uniform float uRefraction;
uniform float uDepth;
uniform float uDispersion;
uniform float uFrost;
uniform float uSplay;
uniform vec2 uLightDir;
uniform float uLightIntensity;
uniform vec2 uCursorDir;
uniform float uCursorMix;
uniform vec4 uTint;

out vec4 outColor;

const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);

float sdRoundRect(vec2 p, vec2 b, vec4 r) {
  vec2 rr = (p.x > 0.0) ? r.xy : r.zw;
  float rad = (p.y > 0.0) ? rr.y : rr.x;
  vec2 q = abs(p) - b + rad;
  vec2 qp = max(q, 0.0);
  float corner = (uCornerPow > 2.02 && qp.x > 0.0 && qp.y > 0.0)
    ? pow(pow(qp.x, uCornerPow) + pow(qp.y, uCornerPow), 1.0 / uCornerPow)
    : length(qp);
  return min(max(q.x, q.y), 0.0) + corner - rad;
}

// Fast accurate signed distance for an axis-aligned ellipse of half-axes ab.
float sdEllipse(vec2 p, vec2 ab) {
  vec2 a = max(ab, vec2(1.0));
  vec2 q = p / a;
  float k0 = length(q);
  float k1 = length(p / (a * a));
  return k0 * (k0 - 1.0) / max(k1, 1e-5);
}

// A drawn shape's map: x is the true distance to its edge, y the same softened across the middle of a stroke.
vec2 fieldAt(vec2 p, vec2 b) { return texture(uField, (p + b - uFieldMap.xy) / uFieldMap.zw).xy; }

float shapeSdf(vec2 p, vec2 b) {
  if (uShape == 2) return fieldAt(p, b).x;
  return (uShape == 1) ? sdEllipse(p, b) : sdRoundRect(p, b, uRadii);
}

// Which way is out of the shape, from the softened map: shorter where two sides meet, so nothing flips over.
vec2 softOut(vec2 p, vec2 b, float e) {
  vec2 g = vec2(
    fieldAt(p + vec2(e, 0.0), b).y - fieldAt(p - vec2(e, 0.0), b).y,
    fieldAt(p + vec2(0.0, e), b).y - fieldAt(p - vec2(0.0, e), b).y
  ) / (2.0 * e);
  return g / max(length(g), 0.6);
}

// How deep inside the shape a point is, without a crease where two sides meet, and easing out into the thin tips.
float depthAt(vec2 p, vec2 b) {
  if (uShape != 2) return -shapeSdf(p, b);
  float x = -fieldAt(p, b).y;
  float k = uFieldInfo.x * 0.16;
  return 0.5 * (x + sqrt(x * x + k * k));
}

float bevelHeight(vec2 p, vec2 b, float bevel, float flatPow) {
  float t = pow(clamp(depthAt(p, b) / max(bevel, 1.0), 0.0, 1.0), flatPow);
  return sqrt(max(1.0 - (1.0 - t) * (1.0 - t), 0.0));
}

// Gamma-correct sRGB darkening matching linear optical attenuation.
float dimf(float k) { return pow(clamp(k, 0.0, 1.0), 0.45454545); }
vec3 dim3(vec3 k) { return pow(clamp(k, 0.0, 1.0), vec3(0.45454545)); }

vec2 pxToUv(vec2 px) {
  vec2 uv = (px + uTexRect.xy) / uTexRect.zw;
  return clamp(vec2(uv.x, 1.0 - uv.y), vec2(0.001), vec2(0.999));
}

vec3 sampleLodPx(vec2 px, float lod) {
  return textureLod(uTex, pxToUv(px), max(lod, 0.0)).rgb;
}

// 16-tap golden-angle Vogel disk Gaussian blur sampled AFTER refraction (mip-accelerated).
vec3 frostedAt(vec2 centerPx, float sigma, float texPxPerCss) {
  float lod = max(log2(max(sigma * texPxPerCss * 0.46, 1.0)) - 0.35, 0.0);
  vec3 acc = vec3(0.0);
  float wSum = 0.0;
  float inv2s2 = 0.5 / max(sigma * sigma, 0.25);
  for (int i = 0; i < 16; i++) {
    float fi = float(i) + 0.5;
    float r = sqrt(fi / 16.0) * 2.25 * sigma;
    float ang = fi * 2.39996323;
    vec2 ofs = vec2(cos(ang), sin(ang)) * r;
    float w = exp(-r * r * inv2s2);
    acc += sampleLodPx(centerPx + ofs, lod) * w;
    wSum += w;
  }
  return acc / max(wSum, 1e-4);
}

void main() {
  vec2 fragNorm = gl_FragCoord.xy / uRes;
  vec2 px = vec2(fragNorm.x * uSize.x, (1.0 - fragNorm.y) * uSize.y);
  vec2 halfSize = uSize * 0.5;
  vec2 p = px - halfSize;
  // Half the width of a drawn shape's strokes, or half the short side of a box.
  float maxR = (uShape == 2) ? uFieldInfo.x : min(halfSize.x, halfSize.y);
  float pxPerCss = max(uRes.x / max(uSize.x, 1.0), 0.5);

  float sd = shapeSdf(p, halfSize);
  float aa = max(fwidth(sd), 0.65 / pxPerCss);
  // A drawn shape is cut out afterwards by its own silhouette: the glass reaches a little past the edge.
  float shapeAlpha = (uShape == 2) ? 1.0 - step(3.0 / pxPerCss + uFieldInfo.y, sd) : smoothstep(aa, -aa, sd);
  if (shapeAlpha <= 0.001) discard;

  float d = max(0.0, -sd);
  // What shapes the body of the glass. Only the thin lines of light along the edge use the exact distance.
  float dIn = (uShape == 2) ? depthAt(p, halfSize) : d;
  vec2 rrQ = (p.x > 0.0) ? uRadii.xy : uRadii.zw;
  float localRad = (uShape == 2) ? 44.0 : (uShape == 1) ? maxR : ((p.y > 0.0) ? rrQ.y : rrQ.x);
  float roundness = smoothstep(0.0, 22.0, localRad);

  // Scale bevel smoothly from wafer-thin 1.5px hairline (Depth = 0) to full sculpted crystal meniscus (Depth = 1).
  float depthEase = pow(uDepth, 1.15);
  float rawBevel = clamp(maxR * (0.025 + 0.575 * depthEase + 0.32 * uSplay), 1.5, maxR);
  // Strokes are narrow: their two bevels take up most of the width, as on a moulded letter.
  if (uShape == 2) rawBevel = clamp(maxR * (0.05 + 1.05 * depthEase + 0.30 * uSplay), 1.5, maxR * 1.15);
  float sharpCap = max(12.0, localRad * 1.35 + 12.0);
  float bevel = mix(min(rawBevel, sharpCap), rawBevel, roundness);
  float flatPow = 1.0 / mix(1.45, 0.92, uSplay);

  // Symmetric central-difference normal & outward edge direction following the exact shape boundary.
  float eps = max(0.40, 0.75 / pxPerCss);
  if (uShape == 2) eps = max(eps, uFieldInfo.y);
  float h = bevelHeight(p, halfSize, bevel, flatPow);
  vec2 grad = vec2(
    bevelHeight(p + vec2(eps, 0.0), halfSize, bevel, flatPow) - bevelHeight(p - vec2(eps, 0.0), halfSize, bevel, flatPow),
    bevelHeight(p + vec2(0.0, eps), halfSize, bevel, flatPow) - bevelHeight(p - vec2(0.0, eps), halfSize, bevel, flatPow)
  ) / (2.0 * eps);
  vec3 N = normalize(vec3(-grad * 40.0, 1.0));
  float depth = clamp(1.0 - h, 0.0, 1.0);
  vec2 dir = normalize(vec2(
    shapeSdf(p + vec2(eps, 0.0), halfSize) - shapeSdf(p - vec2(eps, 0.0), halfSize),
    shapeSdf(p + vec2(0.0, eps), halfSize) - shapeSdf(p - vec2(0.0, eps), halfSize)
  ) + vec2(1e-6));

  if (uShape == 2) dir = mix(dir, softOut(p, halfSize, eps), smoothstep(0.8, 3.2, d));

  // Gently smoothed refraction direction across 90-degree corner miters while strictly preserving exact edge distance d.
  float epsB = clamp(bevel * 0.12, eps, 3.0);
  vec2 bendDir = normalize(vec2(
    shapeSdf(p + vec2(epsB, 0.0), halfSize) - shapeSdf(p - vec2(epsB, 0.0), halfSize),
    shapeSdf(p + vec2(0.0, epsB), halfSize) - shapeSdf(p - vec2(0.0, epsB), halfSize)
  ) + vec2(1e-6));
  if (uShape == 2) bendDir = softOut(p, halfSize, epsB);

  // Circular Glisse bezel pull curve using TRUE edge distance d (scales cleanly down to thin 1.5px rim).
  float bezelW = clamp(bevel * mix(0.68, 1.0, uSplay), 1.5, maxR);
  float bx = clamp(dIn / bezelW, 0.0, 1.0);
  float bezelPull = 1.0 - sqrt(max((2.0 - bx) * bx, 0.0));
  float edgeSmooth = 1.0 - smoothstep(0.0, max(1.5, bevel * mix(0.55, 0.94, uSplay)), dIn);
  float pull = mix(bezelPull, pow(edgeSmooth, 1.65), 0.35);

  float texPxPerCss = min(uTexPx.x / max(uTexRect.z, 1.0), uTexPx.y / max(uTexRect.w, 1.0));
  float lodShift = max(log2(max(texPxPerCss / 2.27, 0.25)), 0.0);

  // Center lens magnification when splay > 0, plus true 0..100% curved bezel pull (0 = zero bend).
  vec2 magnified = (uShape == 2) ? p : p / (1.0 + uSplay * 0.24 * h * (0.25 + 0.75 * uRefraction));
  float refractPx = clamp(bevel * (1.36 * uRefraction), 0.0, uPad * 0.94);
  vec2 bend = -bendDir * refractPx * pull;
  vec2 baseAt = halfSize + magnified + bend;

  // Frost responds continuously from 0..100 in EVERY style (no hidden floor at 28).
  float effFrost = uFrost;
  float frostCardAmt = (uStyle == 1)
    ? clamp(0.32 + effFrost * 0.68, 0.0, 1.0)
    : smoothstep(0.22, 0.60, effFrost) * 0.76;
  float clearAmt = 1.0 - frostCardAmt * 0.85;
  // Smooth ramp from thin flat glass (0..0.12) to thick sculptural 3D bevel (0.45..1.0).
  float bevelSculpt = smoothstep(0.06, 0.45, uDepth);

  vec2 spread = bend * (uDispersion * 0.64);
  bool doSplit = uDispersion > 0.005 && dot(spread, spread) * texPxPerCss * texPxPerCss >= 0.04;

  vec3 col;
  // Clear sample (used at Frost = 0 and blended smoothly over Frost 0..6 so there is no jump).
  float edgeLod = mix(0.10 + effFrost * 2.4, 0.16 + (1.65 + 0.80 * uDepth) * bevelSculpt, pow(pull, 1.3)) + lodShift;
  vec3 clearCol;
  if (doSplit) {
    float wide = max(log2(max(length(spread) * texPxPerCss / 5.5, 1.0)), edgeLod * 0.82);
    vec3 a = sampleLodPx(baseAt + spread, wide);
    vec3 b = sampleLodPx(baseAt + spread * 0.6667, wide);
    vec3 c = sampleLodPx(baseAt + spread * 0.3333, wide);
    vec3 m = sampleLodPx(baseAt, wide);
    vec3 f = sampleLodPx(baseAt - spread * 0.3333, wide);
    vec3 g = sampleLodPx(baseAt - spread * 0.6667, wide);
    vec3 k = sampleLodPx(baseAt - spread, wide);
    clearCol = vec3(
      (a.r + b.r * 0.6667 + c.r * 0.3333) * 0.5,
      (b.g * 0.3333 + c.g * 0.6667 + m.g + f.g * 0.6667 + g.g * 0.3333) / 3.0,
      (f.b * 0.3333 + g.b * 0.6667 + k.b) * 0.5
    );
  } else {
    clearCol = sampleLodPx(baseAt, edgeLod);
  }

  if (effFrost > 0.005) {
    // Refract-before-frost: blur is gathered around the ALREADY-BENT coordinates so vibrant
    // shapes behind a frosted card's rim stay luminous & bent along the edge.
    float sigma = pow(effFrost, 1.15) * 18.0;
    vec3 blurCol;
    if (doSplit) {
      blurCol = vec3(
        frostedAt(baseAt + spread * 0.82, sigma, texPxPerCss).r,
        frostedAt(baseAt, sigma, texPxPerCss).g,
        frostedAt(baseAt - spread * 0.82, sigma, texPxPerCss).b
      );
    } else {
      blurCol = frostedAt(baseAt, sigma, texPxPerCss);
    }
    float blurBlend = smoothstep(0.005, 0.06, effFrost);
    col = mix(clearCol, blurCol, blurBlend);
    // Glossy edge polish on lightly frosted deep glass lets crisp rim refraction peek through.
    float rimPolish = (1.0 - smoothstep(0.06, 0.38, effFrost)) * pow(pull, 2.2) * 0.34 * bevelSculpt;
    if (rimPolish > 0.01) {
      float pLod = mix(0.20, 1.35, pow(pull, 1.25)) + lodShift;
      col = mix(col, sampleLodPx(baseAt, pLod), rimPolish);
    }
  } else {
    col = clearCol;
  }

  // Optical glass vibrancy scaled cleanly with refraction, depth, and frost (neutral when all 0).
  float rawLum = dot(col, LUMA);
  float baseSat = mix(1.0, 1.20, clamp(uRefraction * 0.65 + uDepth * 0.35, 0.0, 1.0));
  float sat = mix(baseSat, 1.46, clamp(effFrost * 2.2, 0.0, 1.0)) + pow(pull, 2.0) * 0.16 * uRefraction * bevelSculpt;
  col = clamp(mix(vec3(rawLum), col, sat), 0.0, 1.0);

  // Sample ambient underlying scene brightness via a single high-LOD mip fetch.
  float sceneLum = dot(sampleLodPx(halfSize, 5.0), LUMA);
  float onLight = smoothstep(0.36, 0.70, sceneLum);

  // Directional light vector (with subtle 40% cursor lean when interactive in Preview/Play).
  vec2 effLight = normalize(mix(uLightDir, uCursorDir, clamp(uCursorMix, 0.0, 1.0) * 0.40) + vec2(1e-6));
  float lightCos = dot(dir, effLight);
  float facing = clamp(lightCos, 0.0, 1.0);
  float away = clamp(-lightCos, 0.0, 1.0);
  float side = clamp(abs(dir.x * effLight.y - dir.y * effLight.x), 0.0, 1.0);

  // Directional studio softbox dome reflection (rotates with Light angle, scales 0..100% with Light intensity & Depth).
  vec2 normPos = p / max(max(halfSize.x, halfSize.y), 1.0);
  float lightSide = dot(normPos, effLight);
  float domeAmt = (smoothstep(-0.78, 0.65, lightSide) * 0.14 + 0.012) * uLightIntensity * clearAmt * (0.25 + 0.75 * bevelSculpt);
  col *= dim3(vec3(1.0) - vec3(1.0, 1.0, 0.76) * domeAmt);

  // Material tinting: Clear veil, Frosted airy/smoked card, or vivid Tinted crystal.
  // A drawing in several colours tints each part with its own.
  vec4 tint = uTint;
  if (uShape == 2 && uFieldInfo.z > 0.5) {
    vec4 paint = texture(uPaint, (p + halfSize) / uSize);
    tint = vec4(paint.rgb / max(paint.a, 0.004), paint.a * uFieldInfo.w);
  }
  float tLum = dot(tint.rgb, LUMA);
  float tChroma = max(tint.r, max(tint.g, tint.b)) - min(tint.r, min(tint.g, tint.b));
  float bevelThin = 1.0 - pow(pull, 1.75) * 0.56 * uRefraction * bevelSculpt;

  if (uStyle == 1) {
    // Frosted card mode: airy milky veil on light scenes, rich smoked veil on dark scenes, scaling cleanly with Frost.
    bool hasCustomTint = tint.a > 0.02 && (tChroma >= 0.12 || (onLight > 0.5 && tLum < 0.75) || (onLight <= 0.5 && tLum > 0.45));
    vec3 cardRgb = hasCustomTint ? tint.rgb : mix(vec3(0.157, 0.157, 0.175), vec3(0.995, 0.995, 1.0), onLight);
    float frostCoverScale = 0.38 + 0.62 * clamp(effFrost * 1.8, 0.0, 1.0);
    float baseCover = (hasCustomTint ? clamp(tint.a, 0.22, 0.84) : mix(0.54, 0.76, onLight)) * frostCoverScale;
    float effA = clamp(baseCover * (1.0 - pow(pull, 1.55) * 0.62 * bevelSculpt), 0.0, 0.90);
    if (tChroma >= 0.14 && hasCustomTint) {
      vec3 normT = cardRgb / max(max(cardRgb.r, max(cardRgb.g, cardRgb.b)), 0.001);
      vec3 trans = col * mix(vec3(1.0), normT * 0.92 + 0.08, effA * 0.55);
      col = mix(trans, cardRgb, effA * 0.72);
    } else if (dot(cardRgb, LUMA) < 0.34) {
      vec3 absorbed = col * mix(vec3(1.0), cardRgb * 1.15 + vec3(0.16), effA);
      col = mix(mix(col, cardRgb, effA * 0.72), absorbed, 0.45);
    } else {
      vec3 lifted = mix(col, max(col, cardRgb), effA * 0.58);
      col = mix(lifted, cardRgb, effA * 0.76);
    }
  } else if (uStyle == 2) {
    // Tinted crystal glass: respects user fill color/opacity while giving rich chromatic absorption (even on unfilled frames).
    bool hasFill = tint.a > 0.005;
    vec3 tintRgb = hasFill ? tint.rgb : mix(vec3(0.32, 0.58, 0.98), vec3(0.16, 0.36, 0.78), onLight);
    float rawA = hasFill ? tint.a : 0.36;
    float bodyCover = clamp((rawA * 1.15 + 0.18) * (1.0 - pow(pull, 1.75) * 0.36 * bevelSculpt), 0.18, 0.92);
    vec3 normT = tintRgb / max(max(tintRgb.r, max(tintRgb.g, tintRgb.b)), 0.001);
    vec3 trans = col * mix(vec3(1.0), normT * 0.88 + 0.12, bodyCover * 0.62);
    vec3 litTint = mix(tintRgb, clamp(tintRgb * 1.14 + vec3(0.04), 0.0, 1.0), pow(pull, 2.0) * 0.42 * bevelSculpt);
    col = mix(trans, litTint, bodyCover * 0.76);
  } else if (tint.a > 0.002) {
    // Clear glass: subtle optical tinting (guards against accidental opaque default grey fill).
    bool isDefaultNeutral = tChroma < 0.05 && tLum > 0.65 && tLum < 0.92 && tint.a > 0.85;
    float safeAlpha = isDefaultNeutral ? 0.12 : tint.a;
    float effA = clamp(safeAlpha * bevelThin, 0.0, 0.86);
    if (tLum < 0.34 && tChroma < 0.16) {
      vec3 absorbed = col * mix(vec3(1.0), tint.rgb * 1.15 + vec3(0.18), effA);
      col = mix(mix(col, tint.rgb, effA * 0.66), absorbed, 0.54);
    } else if (tChroma >= 0.16 && uShape == 2) {
      col = mix(col, tint.rgb, effA * 0.85);
    } else if (tChroma >= 0.16) {
      vec3 normT = tint.rgb / max(max(tint.r, max(tint.g, tint.b)), 0.001);
      vec3 trans = col * mix(vec3(1.0), normT * 0.92 + 0.08, effA * 0.60);
      col = mix(trans, tint.rgb, effA * 0.52);
    } else {
      vec3 lifted = mix(col, max(col, tint.rgb), effA * 0.42);
      col = mix(lifted, tint.rgb, effA * 0.54);
    }
  }

  // Light gathers inside a drawn shape: its colours come up brighter than the scene around it, most along the
  // edges. It's what makes letters readable on any picture without a fill.
  if (uShape == 2 && uStyle != 1) {
    float plain = 1.0 - smoothstep(0.04, 0.20, tChroma) * 0.6;
    vec3 lit = 1.0 - (1.0 - col) * (1.0 - col);
    col = mix(col, lit, 0.44 * uLightIntensity * plain);
    float edgeGlow = pow(1.0 - clamp(dIn / max(maxR * 0.55, 1.5), 0.0, 1.0), 2.2) * bevelSculpt * uLightIntensity;
    vec3 glowHue = mix(vec3(1.0), clamp(col * 1.5 + 0.12, 0.0, 1.0), 0.65);
    col = 1.0 - (1.0 - col) * (1.0 - glowHue * edgeGlow * (0.16 + 0.34 * facing + 0.22 * away));
  }

  // 3-band 3D inner bevel volume shading: rotates with Light angle and scales smoothly to ZERO at Depth = 0.
  float inner = (0.132 * pow(uDepth, 1.35)) * (1.0 - frostCardAmt * 0.78) * (0.48 + 0.52 * onLight) * (0.25 + 0.75 * uLightIntensity);
  // Strokes are narrow: more than a hint of shading reads as dirt on the glass, except on white, where it draws them.
  float onWhite = smoothstep(0.80, 0.94, sceneLum);
  if (uShape == 2) inner *= mix(0.22, 1.15, onWhite);
  if (inner > 0.002 && bevel > 2.5) {
    // Band 1: tight inner rim bevel lip on lit & grazing edges
    float innerBand = smoothstep(bevel * -0.20, bevel * -0.024, sd);
    col *= dimf(1.0 - innerBand * (facing * 0.95 + side * 0.45 + away * 0.22) * inner * 2.1);
    // Band 2: sculptural side-thickness band along grazing wall
    float deepBand = smoothstep(bevel * -0.73, bevel * -0.13, sd);
    col *= dimf(1.0 - deepBand * side * inner * 1.65);
    // Band 3: soft internal dark refractive ring at 0.44 * bevel
    float rx = (sd + bevel * 0.44) / max(bevel * 0.26, 1.0);
    float ring = exp(-rx * rx);
    col *= dimf(1.0 - ring * (away * 0.78 + facing * 0.48 + side * 0.36) * inner * 1.45);
  }

  // Rim environment mirroring: scales cleanly to ZERO when Depth is thin so thin-rim pills stay crisp & unbloated.
  float mirrorScale = smoothstep(0.08, 0.42, uDepth) * smoothstep(0.04, 0.25, uRefraction);
  float mirrorDepth = clamp(bevel * 0.56, 1.5, 26.0);
  float into = clamp(d / mirrorDepth, 0.0, 1.0);
  float mirrorReach = min(uPad * 0.78, max(20.0, maxR * 0.65));
  vec3 bounce = vec3(1.0);
  if (uStyle != 2 && into < 1.0 && mirrorScale > 0.01) {
    float look = mirrorReach * (1.0 - into);
    vec2 rimAt = halfSize + p - dir * sd;
    vec2 across = vec2(-dir.y, dir.x) * 4.5;
    float mLod = 2.4 + lodShift;
    vec3 seen = vec3(0.0);
    vec3 under = vec3(0.0);
    float wts[3];
    wts[0] = 0.44; wts[1] = 0.34; wts[2] = 0.22;
    for (int i = 0; i < 3; i++) {
      float ahead = look * (0.35 + 0.32 * float(i));
      vec2 atOut = rimAt + dir * ahead;
      seen += (sampleLodPx(atOut, mLod) * 0.5 + sampleLodPx(atOut + across, mLod) * 0.25 + sampleLodPx(atOut - across, mLod) * 0.25) * wts[i];
      vec2 atIn = rimAt - dir * min(ahead, maxR * 0.82);
      under += (sampleLodPx(atIn, mLod) * 0.5 + sampleLodPx(atIn + across, mLod) * 0.25 + sampleLodPx(atIn - across, mLod) * 0.25) * wts[i];
    }
    float seenMax = max(max(seen.r, seen.g), seen.b);
    bounce = mix(vec3(1.0), seen / max(seenMax, 0.001), smoothstep(0.10, 0.52, seenMax) * 0.65);

    vec3 differs = (seen - under) * (1.25 * (0.45 + 0.55 * uRefraction));
    float much = min(max(max(abs(differs.r), abs(differs.g)), abs(differs.b)), 1.0);
    vec3 hue = differs / max(max(max(abs(differs.r), abs(differs.g)), abs(differs.b)), 1e-4);
    float mBand = pow(1.0 - into, 2.2) * (0.28 + 0.14 * frostCardAmt) * smoothstep(0.0, 2.2, d);
    float mAmt = clamp(mBand * much * mirrorScale, 0.0, 0.46);
    col *= 1.0 - max(-hue, 0.0) * mAmt * 0.26;
    col += max(clamp(under + hue, 0.0, 1.0) - col, 0.0) * mAmt;
  }

  // Specular rim: razor-thin 1px translucent glass hairline at low Depth (like "December"),
  // building smoothly into a sculpted dual-arc 3D crystal bevel lip as Depth increases (like "November").
  float hairW = max(0.95 / pxPerCss, 0.72);
  float hairLine = exp(-pow((d - hairW * 0.55) / max(hairW * 0.62, 0.35 / pxPerCss), 2.0));

  float rimW = max(1.05 / pxPerCss, 0.72) * (1.0 + uSplay * 0.85);
  float rimLine = 1.0 - smoothstep(0.0, rimW * 1.65, abs(sd + rimW * 1.55));
  float fresnel = pow(clamp(1.0 - N.z, 0.0, 1.0), 5.0);

  // Dual opposing specular arcs (primary lit side clearly leads; softer opposing bounce arc follows).
  float rimDir = facing * facing * 0.98 + away * away * 0.36;
  vec3 rimCol = mix(vec3(1.0), bounce, away * 0.55 + side * 0.20);
  if (uDispersion > 0.02) {
    float prismPhase = dir.x * effLight.y - dir.y * effLight.x;
    vec3 prismTint = vec3(1.0 + prismPhase * 0.18, 1.0, 1.0 - prismPhase * 0.18);
    rimCol = mix(rimCol, clamp(rimCol * prismTint, 0.0, 1.0), uDispersion * 0.58 * (facing + away));
  }
  float rimGain = uLightIntensity * mix(0.68, 0.95, 1.0 - onLight * 0.25);
  // Hairline glass perimeter scales gently with Light intensity so thin-depth pills keep a refined 1px outline.
  float hairAmp = (0.20 + 0.42 * (facing + away * 0.42)) * mix(1.0, 0.55, bevelSculpt) * rimGain;
  // Sculpted inner rim arc & Fresnel scale with Depth.
  float thickRimAmp = (rimLine * rimDir * rimGain + fresnel * facing * 0.075 * uLightIntensity) * bevelSculpt;
  col += rimCol * (hairLine * hairAmp + thickRimAmp);

  // Warm internal caustic pooling softly inside the rim opposite the light (scales with Depth & Light).
  float causticAmt = 0.11 * uLightIntensity * bevelSculpt * (1.0 - frostCardAmt * 0.55);
  col += vec3(1.0, 0.92, 0.85) * smoothstep(0.70, 0.98, depth) * away * causticAmt;

  // Glisse / iOS 26 razor outer diagonal bezel lip shine (primary lit pole brightest, softer opposite bounce).
  float toLight = abs(dot(dir, effLight));
  float dirShine = pow(facing, 1.45) + pow(away, 2.2) * 0.42;
  float lipW = mix(0.85, 1.35 + uSplay * 0.55, bevelSculpt);
  float along = d / (lipW * sqrt(max(1.0, toLight)));
  if (along < 1.0 && uLightIntensity > 0.005) {
    float bezelShine = mix(0.64, 0.88, 1.0 - onLight * 0.35) * uLightIntensity * (1.0 - frostCardAmt * 0.30) * mix(0.28, 1.0, bevelSculpt);
    col = mix(col, vec3(1.0), clamp(bezelShine * dirShine * (1.0 - pow(along, 1.5)), 0.0, 0.92));
  }

  // Adaptive hairline separation on bright light surfaces so clear glass stays crisp on white paper
  // (skipped on light Frosted cards so their pure white rims melt into the soft elevation shadow).
  float finalLum = dot(col, LUMA);
  float brightEdge = smoothstep(0.62, 0.90, finalLum) * (1.0 - frostCardAmt * onLight * 0.92);
  if (brightEdge > 0.005) {
    float grazing = 1.0 - abs(lightCos);
    float darkHair = exp(-d / max(0.62, 0.62 / pxPerCss)) * brightEdge * (0.12 + 0.08 * grazing) * (1.0 - 0.50 * pow(toLight, 3.0));
    col *= (1.0 - darkHair);
  }

  outColor = vec4(clamp(col, 0.0, 1.0), shapeAlpha);
}`;

  const BLUR_FRAG_EXACT = `
    precision highp float;
    uniform sampler2D uTex;
    uniform vec2 uRes;
    uniform vec2 uDir;
    void main() {
      vec2 uv = gl_FragCoord.xy / uRes;
      vec3 sum = texture2D(uTex, uv).rgb * 0.163;
      sum += (texture2D(uTex, clamp(uv + uDir * 1.4, vec2(0.002), vec2(0.998))).rgb
            + texture2D(uTex, clamp(uv - uDir * 1.4, vec2(0.002), vec2(0.998))).rgb) * 0.151;
      sum += (texture2D(uTex, clamp(uv + uDir * 3.3, vec2(0.002), vec2(0.998))).rgb
            + texture2D(uTex, clamp(uv - uDir * 3.3, vec2(0.002), vec2(0.998))).rgb) * 0.119;
      sum += (texture2D(uTex, clamp(uv + uDir * 5.3, vec2(0.002), vec2(0.998))).rgb
            + texture2D(uTex, clamp(uv - uDir * 5.3, vec2(0.002), vec2(0.998))).rgb) * 0.079;
      sum += (texture2D(uTex, clamp(uv + uDir * 7.3, vec2(0.002), vec2(0.998))).rgb
            + texture2D(uTex, clamp(uv - uDir * 7.3, vec2(0.002), vec2(0.998))).rgb) * 0.044;
      sum += (texture2D(uTex, clamp(uv + uDir * 9.3, vec2(0.002), vec2(0.998))).rgb
            + texture2D(uTex, clamp(uv - uDir * 9.3, vec2(0.002), vec2(0.998))).rgb) * 0.025;
      gl_FragColor = vec4(sum, 1.0);
    }
  `;

  const GLASS_FRAG = `
    precision highp float;
    uniform sampler2D uTex;
    uniform sampler2D uTexSharp;
    uniform vec2 uRes;
    uniform vec2 uSize;
    uniform float uPad;
    uniform vec4 uTexRect;
    uniform vec4 uRadii;
    uniform float uCornerPow;
    uniform float uRefraction;
    uniform float uDepth;
    uniform float uDispersion;
    uniform float uFrost;
    uniform float uSplay;
    uniform vec2 uLightDir;
    uniform float uLightIntensity;
    uniform vec4 uTint;

    float sdRoundRect(vec2 p, vec2 halfSize, vec4 r) {
      vec2 rr = (p.x > 0.0) ? r.xy : r.zw;
      float rad = (p.y > 0.0) ? rr.y : rr.x;
      vec2 q = abs(p) - halfSize + rad;
      vec2 qp = max(q, 0.0);
      float corner = (uCornerPow > 2.02 && qp.x > 0.0 && qp.y > 0.0)
        ? pow(pow(qp.x, uCornerPow) + pow(qp.y, uCornerPow), 1.0 / uCornerPow)
        : length(qp);
      return min(max(q.x, q.y), 0.0) + corner - rad;
    }

    // Continuous-curvature corner SDF (G2-like smooth transition along rounded rect joins)
    // used strictly for the internal bevel normal field so highlights glide smoothly around corners.
    float sdSmoothCorner(vec2 p, vec2 halfSize, vec4 r) {
      vec2 rr = (p.x > 0.0) ? r.xy : r.zw;
      float rad = (p.y > 0.0) ? rr.y : rr.x;
      float maxR = min(halfSize.x, halfSize.y);
      float effR = min(maxR, rad * 1.18);
      vec2 q = abs(p) - halfSize + effR;
      vec2 qp = max(q, 0.0);
      float k = mix(2.0, 2.55, smoothstep(0.0, maxR, rad) * (1.0 - smoothstep(maxR * 0.72, maxR, rad)));
      float corner = (qp.x > 0.0 && qp.y > 0.0) ? pow(pow(qp.x, k) + pow(qp.y, k), 1.0 / k) : length(qp);
      return min(max(q.x, q.y), 0.0) + corner - effR;
    }

    vec3 spectral(float w) {
      float r = smoothstep(0.62, 0.06, w);
      float g = sin(w * 3.14159265);
      g = g * g;
      float b = smoothstep(0.38, 0.94, w);
      return vec3(r, g, b);
    }

    vec2 pxToUv(vec2 px) {
      vec2 uv = (px + uTexRect.xy) / uTexRect.zw;
      return clamp(vec2(uv.x, 1.0 - uv.y), vec2(0.002), vec2(0.998));
    }

    vec3 sampleBackdrop(vec2 px, float edgeCrisp) {
      vec2 uv = pxToUv(px);
      vec3 blurred = texture2D(uTex, uv).rgb;
      if (edgeCrisp <= 0.004 || uFrost <= 0.005) return blurred;
      return mix(blurred, texture2D(uTexSharp, uv).rgb, edgeCrisp);
    }

    void main() {
      vec2 fragNorm = gl_FragCoord.xy / uRes;
      vec2 px = vec2(fragNorm.x * uSize.x, (1.0 - fragNorm.y) * uSize.y);
      vec2 halfSize = uSize * 0.5;
      vec2 p = px - halfSize;

      float sd = sdRoundRect(p, halfSize, uRadii);
      float pxPerCss = max(uRes.x / max(uSize.x, 1.0), 0.5);
      float aa = 0.68 / pxPerCss;
      float shapeAlpha = 1.0 - smoothstep(-aa, aa, sd);
      if (shapeAlpha <= 0.001) discard;

      float d = max(0.0, -sd);
      float maxR = min(halfSize.x, halfSize.y);

      // Exact outward normal with gentle G2 continuous corner normal smoothing so speculars wrap like iOS squircles
      float eps = max(0.28, 0.55 / pxPerCss);
      vec2 gExact = vec2(
        sdRoundRect(p + vec2(eps, 0.0), halfSize, uRadii) - sdRoundRect(p - vec2(eps, 0.0), halfSize, uRadii),
        sdRoundRect(p + vec2(0.0, eps), halfSize, uRadii) - sdRoundRect(p - vec2(0.0, eps), halfSize, uRadii)
      );
      vec2 gSmooth = vec2(
        sdSmoothCorner(p + vec2(eps, 0.0), halfSize, uRadii) - sdSmoothCorner(p - vec2(eps, 0.0), halfSize, uRadii),
        sdSmoothCorner(p + vec2(0.0, eps), halfSize, uRadii) - sdSmoothCorner(p - vec2(0.0, eps), halfSize, uRadii)
      );
      vec2 nExact = length(gExact) > 1e-4 ? normalize(gExact) : vec2(0.0);
      vec2 nSmooth = length(gSmooth) > 1e-4 ? normalize(gSmooth) : nExact;
      vec2 outN = normalize(mix(nExact, nSmooth, 0.42) + vec2(1e-6));

      // Local corner curvature (0 on flat straight walls, 1 wrapping around rounded corners & pill caps)
      float cornerMix = clamp(abs(outN.x * outN.y) * 2.8, 0.0, 1.0);
      vec2 rrC = (p.x > 0.0) ? uRadii.xy : uRadii.zw;
      float localRad = (p.y > 0.0) ? rrC.y : rrC.x;
      float capZone = smoothstep(halfSize.x - localRad * 1.15, halfSize.x - localRad * 0.2, abs(p.x))
                    * smoothstep(halfSize.y - localRad * 1.15, halfSize.y - localRad * 0.2, abs(p.y));
      float isPillCap = (localRad > maxR * 0.85) ? max(cornerMix, capZone * 0.85) : cornerMix;

      // Apple iOS 26 / Figma Liquid Glass heightfield: scales cleanly from thin 1.5px rim to thick meniscus.
      float bevel = clamp(maxR * (0.025 + 0.50 * pow(uDepth, 1.15) + 0.34 * uSplay), 1.5, maxR);
      float t = clamp(d / bevel, 0.0, 1.0);
      float u = 1.0 - t;
      float bevelSculpt = smoothstep(0.06, 0.45, uDepth);

      // h(t) = (1 - u^n)^(1/n): n = 4.6 (crisp flat-face liquid bevel) .. 2.0 (broad spherical dome)
      float nExp = mix(4.6, 2.0, uSplay);
      float un = pow(max(u, 0.0), nExp);
      float domeH = pow(max(1.0 - un, 0.0001), 1.0 / nExp);
      float rawSlope = u > 0.0001 ? pow(u, nExp - 1.0) / pow(max(1.0 - un, 0.022), 1.0 - 1.0 / nExp) : 0.0;
      float slope = rawSlope / (1.0 + rawSlope * 0.19);

      // 3D outward surface normal on the curved glass meniscus
      vec3 N = normalize(vec3(outN * slope * (0.98 + 1.18 * uRefraction), 1.0));
      float refrStrength = uRefraction * (0.34 + 0.66 * uDepth);
      float rayDist = bevel * (0.96 * refrStrength) * (0.34 + 0.66 * domeH);

      // Polished outer bevel stays crisper than the frosted interior slab (real optical glass rim gleam)
      float edgeCrisp = pow(u, 3.2) * (1.0 - uFrost * 0.48) * (0.32 + 0.68 * uRefraction) * 0.42;

      float baseIor = 1.0 + uRefraction * 0.72;
      float dispDelta = uDispersion * uRefraction * 0.34;

      vec3 col = vec3(0.0);
      if (uRefraction < 0.002 || slope < 0.0006) {
        col = sampleBackdrop(px, edgeCrisp);
      } else if (dispDelta < 0.006 || u < 0.08) {
        vec3 ray = refract(vec3(0.0, 0.0, -1.0), N, 1.0 / baseIor);
        vec2 shift = (ray.xy / max(-ray.z, 0.16)) * rayDist;
        col = sampleBackdrop(px + shift, edgeCrisp);
      } else {
        // 9-tap continuous Cauchy spectral dispersion concentrated on the curved bevel slope
        vec3 acc = vec3(0.0);
        vec3 wSum = vec3(0.0);
        for (int i = 0; i < 9; i++) {
          float w = (float(i) + 0.5) / 9.0;
          float ior = max(1.005, baseIor + (w - 0.5) * dispDelta * 2.0);
          vec3 ray = refract(vec3(0.0, 0.0, -1.0), N, 1.0 / ior);
          vec2 shift = (ray.xy / max(-ray.z, 0.16)) * rayDist;
          vec3 sw = spectral(w);
          acc += sampleBackdrop(px + shift, edgeCrisp) * sw;
          wSum += sw;
        }
        col = acc / max(wSum, vec3(1e-4));
      }

      // Subtle outer-edge meniscus internal reflection: wraps live surrounding color into the curved lip (scales to 0 on thin rims)
      float rimPickMask = pow(u, 4.5) * (0.28 * uRefraction) * bevelSculpt;
      if (rimPickMask > 0.005) {
        float pickDist = clamp(bevel * 0.34, 2.0, min(uPad * 0.75, 16.0));
        vec3 edgeExt = sampleBackdrop(px + outN * pickDist, 0.45);
        col = mix(col, edgeExt, rimPickMask);
      }

      // Optical glass vibrancy: preserves vivid hues & subtle internal scatter in deep shadows
      const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);
      float rawLum = dot(col, LUMA);
      float rimSatBoost = pow(u, 2.2) * 0.18 * uRefraction;
      float sat = 1.15 + min(0.32, uFrost * 0.52) + rimSatBoost;
      col = clamp(mix(vec3(rawLum), col, sat), 0.0, 1.0);

      // Gentle adaptive shadow clarity inside very dark scenes so glass never dies flat
      float darkScene = 1.0 - smoothstep(0.02, 0.28, rawLum);
      col = clamp(col + (col * 0.10 + vec3(0.010)) * darkScene * (0.45 + 0.55 * uLightIntensity), 0.0, 1.0);

      // Physical edge-thinned glass tinting (smoked optical absorption for dark tints, airy frost for white tints,
      // dichroic transmission for colored tints) so background light glows through instead of turning matte flat
      if (uTint.a > 0.001) {
        float bevelThin = 1.0 - pow(u, 2.5) * 0.46 * (0.35 + 0.65 * uRefraction);
        float effA = clamp(uTint.a * bevelThin, 0.0, 1.0);
        float tLum = dot(uTint.rgb, LUMA);
        float tMax = max(uTint.r, max(uTint.g, uTint.b));
        float tMin = min(uTint.r, min(uTint.g, uTint.b));
        float tChroma = tMax - tMin;

        if (tLum < 0.34 && tChroma < 0.18) {
          // Dark smoked Apple Liquid Glass: rich contrast for labels while highlights & glows shine through
          vec3 absorbed = col * mix(vec3(1.0), uTint.rgb * 1.15 + vec3(0.18), effA);
          vec3 tinted = mix(col, uTint.rgb, effA * 0.68);
          col = mix(tinted, absorbed, 0.56);
        } else if (tChroma >= 0.18) {
          // Colored crystal glass (amber, blue, emerald, rose): transmissive multiply + soft scatter
          vec3 normTint = uTint.rgb / max(tMax, 0.001);
          vec3 trans = col * mix(vec3(1.0), normTint * 0.92 + 0.08, effA * 0.62);
          col = mix(trans, uTint.rgb, effA * 0.54);
        } else {
          // Light airy iOS 26 glass: soft luminous lift preserving refracted chroma underneath
          vec3 lifted = mix(col, max(col, uTint.rgb), effA * 0.44);
          col = mix(lifted, uTint.rgb, effA * 0.56);
        }
      }

      // Compute tight, jewelry-crisp Apple iOS 26 / Figma Liquid Glass specular rim (zero wide pillow glow)
      float lDot = dot(outN, uLightDir);
      float absDot = abs(lDot);
      float grazingSide = 1.0 - absDot;
      float strokeW = clamp(0.60 + maxR * 0.0072, 0.56, 1.28);

      // Dual opposing diagonal specular arcs with tight corner hotspot glints
      float primary = pow(max(0.0, lDot), 3.0);
      float primaryHot = pow(max(0.0, lDot), 14.0);
      float opposite = pow(max(0.0, -lDot), 3.6) * 0.60;
      float oppositeHot = pow(max(0.0, -lDot), 14.0) * 0.32;
      float curveGain = mix(0.58, 1.24, isPillCap);

      // Crisp micro-dark refractive trough tucked just inside the bright 1px lip (scales to 0 on thin rims)
      float troughU = (d - strokeW * 2.15) / max(0.95, strokeW * 1.25);
      float trough = exp(-(troughU * troughU)) * (0.12 * grazingSide + 0.035) * bevelSculpt * (1.0 - uFrost * 0.58);
      col *= (1.0 - trough);

      // Delicate colored internal caustic right inside the lip (scales to 0 on thin rims)
      float causticU = (d - strokeW * 2.5) / max(1.4, min(bevel * 0.15, 4.0));
      float caustic = exp(-(causticU * causticU)) * (primary * 0.22 + opposite * 0.13) * uLightIntensity * bevelSculpt;
      vec3 causticColor = mix(col * 1.3 + vec3(0.07), vec3(1.0), 0.26);
      col = clamp(col + causticColor * caustic * 0.38, 0.0, 1.0);

      // Whisper-thin studio skylight glaze across the flat upper-lit glass face (no pillowing)
      vec2 normPos = p / max(max(halfSize.x, halfSize.y), 1.0);
      float topGlaze = smoothstep(-0.35, 0.95, dot(normPos, uLightDir)) * 0.032 * uLightIntensity * (1.0 - uFrost * 0.35);
      col = 1.0 - (1.0 - col) * (1.0 - vec3(topGlaze));

      // Ultra-crisp ~0.75..1.25px outer polished glass specular stroke
      float rimPeak = strokeW * 0.54;
      float rimHalf = max(strokeW * 0.54, 0.40 / pxPerCss);
      float rimU = (d - rimPeak) / rimHalf;
      float rimLine = exp(-(rimU * rimU));

      // Secondary hair-thin micro-lip right on d = 0..strokeW*0.5 for crisp Retina definition
      float outerLip = exp(-d / max(strokeW * 0.40, 0.36 / pxPerCss));

      // Delicate continuous crystal hairline dipping quietly at perpendicular dark tangents (bright-dark-bright-dark)
      float ambientRim = (0.085 + 0.095 * absDot * absDot) * (0.72 + 0.28 * uLightIntensity);
      float specAmp = (rimLine * (ambientRim + (0.82 * primary + 0.62 * primaryHot + 0.74 * opposite + 0.42 * oppositeHot) * curveGain)
                     + outerLip * (0.05 + 0.20 * primary + 0.12 * opposite)) * uLightIntensity;

      // Subtle refracted-color + iridescent dispersion tint on the specular rim
      vec3 rimHue = mix(vec3(1.0), clamp(col * 1.65 + vec3(0.28), 0.0, 1.0), 0.24);
      if (uDispersion > 0.02) {
        float prismPhase = outN.x * uLightDir.y - outN.y * uLightDir.x;
        vec3 prismTint = vec3(1.0 + prismPhase * 0.14, 1.0, 1.0 - prismPhase * 0.14);
        rimHue = mix(rimHue, clamp(rimHue * prismTint, 0.0, 1.0), uDispersion * 0.55 * (primary + opposite));
      }

      // Adaptive hairline separation on bright light-mode backgrounds (like Apple iOS 26 on white paper)
      float finalLum = dot(col, LUMA);
      float onLight = smoothstep(0.64, 0.90, finalLum);
      if (onLight > 0.005) {
        float darkEdge = exp(-d / max(0.55, 0.55 / pxPerCss)) * onLight * (0.11 + 0.08 * grazingSide) * (1.0 - min(0.55, primaryHot + oppositeHot));
        col *= (1.0 - darkEdge);
        // Subtle crisp white inner bevel right beside the dark outer contour
        float innerWhiteU = (d - strokeW * 1.45) / max(0.55, strokeW * 0.65);
        float innerWhite = exp(-(innerWhiteU * innerWhiteU)) * onLight * (0.34 + 0.42 * (primary + opposite)) * uLightIntensity;
        col = mix(col, vec3(1.0), clamp(innerWhite, 0.0, 0.72));
      }

      vec3 specCol = clamp(rimHue * specAmp, 0.0, 0.96);
      col = 1.0 - (1.0 - col) * (1.0 - specCol);

      gl_FragColor = vec4(col, shapeAlpha);
    }
  `;

  let gGL = null;
  let gGLTried = false;

  function ensureGlassGL() {
    if (gGL && !gGL.gl.isContextLost()) return gGL;
    if (gGLTried) return gGL && !gGL.gl.isContextLost() ? gGL : null;
    gGLTried = true;
    try {
      const canvas = document.createElement("canvas");
      canvas.width = 256;
      canvas.height = 256;
      const attrs = { alpha: true, premultipliedAlpha: false, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: false };
      let gl = canvas.getContext("webgl2", attrs);
      const isGL2 = Boolean(gl);
      if (!gl) gl = canvas.getContext("webgl", attrs) || canvas.getContext("experimental-webgl", attrs);
      if (!gl) return null;

      const makeProg = (vertSrc, fragSrc) => {
        const vs = gl.createShader(gl.VERTEX_SHADER);
        gl.shaderSource(vs, vertSrc);
        gl.compileShader(vs);
        const fs = gl.createShader(gl.FRAGMENT_SHADER);
        gl.shaderSource(fs, fragSrc);
        gl.compileShader(fs);
        const prog = gl.createProgram();
        gl.attachShader(prog, vs);
        gl.attachShader(prog, fs);
        gl.bindAttribLocation(prog, 0, "p");
        gl.linkProgram(prog);
        gl.deleteShader(vs);
        gl.deleteShader(fs);
        if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
        return prog;
      };

      const glassProg = isGL2 ? makeProg(GLASS_VERT_GL2, GLASS_FRAG_V3_GL2) : makeProg(GLASS_VERT, GLASS_FRAG);
      const blurProg = isGL2 ? null : makeProg(GLASS_VERT, BLUR_FRAG_EXACT);
      if (!glassProg || (!isGL2 && !blurProg)) return null;

      const vbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

      const makeTex = (mipmapped = false) => {
        const t = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mipmapped && isGL2 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        return t;
      };

      const uLocs = (prog, names) => Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(prog, n)]));
      const glassU = isGL2
        ? uLocs(glassProg, ["uTex", "uRes", "uSize", "uPad", "uTexRect", "uTexPx", "uRadii", "uCornerPow", "uShape", "uField", "uFieldInfo", "uFieldMap", "uPaint", "uStyle", "uRefraction", "uDepth", "uDispersion", "uFrost", "uSplay", "uLightDir", "uLightIntensity", "uCursorDir", "uCursorMix", "uTint"])
        : uLocs(glassProg, ["uTex", "uTexSharp", "uRes", "uSize", "uPad", "uTexRect", "uRadii", "uCornerPow", "uRefraction", "uDepth", "uDispersion", "uFrost", "uSplay", "uLightDir", "uLightIntensity", "uTint"]);
      const blurU = blurProg ? uLocs(blurProg, ["uTex", "uRes", "uDir"]) : null;

      const fboAtlas = isGL2 ? null : gl.createFramebuffer();
      gGL = { canvas, gl, isGL2, glassProg, blurProg, glassU, blurU, makeTex, fboAtlas, fboPool: new Map(), inPool: new Map() };
      canvas.addEventListener("webglcontextlost", (e) => {
        e.preventDefault();
        gGL = null;
        gGLTried = false;
      });
      return gGL;
    } catch {
      return null;
    }
  }

  /** Reuse pre-allocated blur FBO pairs by (w, h) to avoid reallocating GPU textures across differently sized glass layers every frame. */
  function getBlurPair(Gctx, w, h) {
    const key = `${w}x${h}`;
    const pool = Gctx.fboPool;
    const hit = pool.get(key);
    if (hit) {
      pool.delete(key);
      pool.set(key, hit);
      return hit;
    }
    const { gl, makeTex } = Gctx;
    if (pool.size >= 16) {
      const [oldKey, old] = pool.entries().next().value;
      pool.delete(oldKey);
      gl.deleteFramebuffer(old.fboA);
      gl.deleteFramebuffer(old.fboB);
      gl.deleteTexture(old.texA);
      gl.deleteTexture(old.texB);
    }
    const texA = makeTex();
    const texB = makeTex();
    const fboA = gl.createFramebuffer();
    const fboB = gl.createFramebuffer();
    for (const [tex, fbo] of [[texA, fboA], [texB, fboB]]) {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const pair = { texA, texB, fboA, fboB };
    pool.set(key, pair);
    return pair;
  }

  /** Reuse pre-allocated input textures by (w, h) so live frames update via texSubImage2D + hardware mipmap with zero GPU allocation. */
  function uploadPooledTex(Gctx, srcCanvas) {
    const w = srcCanvas.width;
    const h = srcCanvas.height;
    const key = `${w}x${h}`;
    const pool = Gctx.inPool;
    const { gl, isGL2, makeTex } = Gctx;
    let tex = pool.get(key);
    gl.activeTexture(gl.TEXTURE0);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
    if (tex) {
      pool.delete(key);
      pool.set(key, tex);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, srcCanvas);
    } else {
      if (pool.size >= 16) {
        const [oldKey, oldTex] = pool.entries().next().value;
        pool.delete(oldKey);
        gl.deleteTexture(oldTex);
      }
      tex = makeTex(isGL2);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, srcCanvas);
      pool.set(key, tex);
    }
    if (isGL2) gl.generateMipmap(gl.TEXTURE_2D);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
    return tex;
  }

  const ctx2dCache = new WeakMap();
  function getCtx2d(c) {
    let ctx = ctx2dCache.get(c);
    if (!ctx) {
      ctx = c.getContext("2d");
      if (ctx) ctx2dCache.set(c, ctx);
    }
    return ctx;
  }

  /** Blit only the intersecting sub-rect of `src` into `dst` (full resolution, zero wasted off-crop pixels). */
  function drawCroppedCanvas(ctx, src, dx, dy, dw, dh, dstW, dstH) {
    if (!(dw > 0 && dh > 0 && src.width > 0 && src.height > 0)) return;
    const x0 = Math.max(0, dx);
    const y0 = Math.max(0, dy);
    const x1 = Math.min(dstW, dx + dw);
    const y1 = Math.min(dstH, dy + dh);
    if (x1 <= x0 || y1 <= y0) return;
    const sx = ((x0 - dx) / dw) * src.width;
    const sy = ((y0 - dy) / dh) * src.height;
    const sw = ((x1 - x0) / dw) * src.width;
    const sh = ((y1 - y0) / dh) * src.height;
    ctx.drawImage(src, sx, sy, sw, sh, x0, y0, x1 - x0, y1 - y0);
  }

  function glassStyleCode(fx) {
    const st = typeof fx?.style === "string" ? fx.style.toLowerCase() : "";
    if (st === "frosted") return 1;
    if (st === "tinted") return 2;
    return 0;
  }

  /**
   * How many pixels a glass layer is drawn with. A box keeps its sharp edges from CSS, but a drawn shape's
   * edges are in this picture, so a wide word gets more of them.
   */
  const SHAPE_MAX = 3072;
  function glassPixels(geom, zoom) {
    const dpr = Math.min(2, typeof devicePixelRatio === "number" ? devicePixelRatio : 2);
    const close = geom.shape ? Math.min(16, dpr * zoom) : Math.min(4, dpr * Math.min(zoom, 2.5));
    const scale = zoom > 1.05 ? close : zoom < 0.85 ? Math.max(0.5, dpr * Math.max(zoom, 0.35)) : dpr;
    const most = geom.shape ? SHAPE_MAX : 1024;
    if (!geom.shape) return [clamp(Math.round(geom.W * scale), 32, most), clamp(Math.round(geom.H * scale), 32, most)];
    const k = Math.min(scale, most / Math.max(geom.W, geom.H), Math.sqrt(5e6 / (geom.W * geom.H)));
    return [Math.max(4, Math.round(geom.W * k)), Math.max(4, Math.round(geom.H * k))];
  }

  function drawGlassPass(Gctx, outCanvas, srcTex, sharpTex, geom, pad, fx, tintRgba, zoom, texOriginX, texOriginY, texSpanX, texSpanY, texPxW = 0, texPxH = 0, cursorDir = null, cursorMix = 0) {
    const { gl, isGL2, canvas, glassProg, glassU } = Gctx;
    const { W, H, rTL, rTR, rBR, rBL } = geom;
    const [outW, outH] = glassPixels(geom, Number.isFinite(zoom) && zoom > 0 ? zoom : 1);

    if (canvas.width < outW || canvas.height < outH) {
      canvas.width = Math.min(SHAPE_MAX, Math.max(canvas.width, outW));
      canvas.height = Math.min(SHAPE_MAX, Math.max(canvas.height, outH));
    }
    if (outCanvas.width !== outW) outCanvas.width = outW;
    if (outCanvas.height !== outH) outCanvas.height = outH;

    const frost = clamp(Number(fx.frost ?? 4) / 100, 0, 1);
    const rad = (Number(fx.lightAngle ?? -55) * Math.PI) / 180;

    // Scissor strictly to (outW, outH) so small pills never clear the full shared WebGL backbuffer.
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.disable(gl.BLEND);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(0, 0, outW, outH);
    gl.viewport(0, 0, outW, outH);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(glassProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, srcTex);
    gl.uniform1i(glassU.uTex, 0);
    if (!isGL2) {
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, sharpTex);
      gl.uniform1i(glassU.uTexSharp, 1);
      gl.activeTexture(gl.TEXTURE0);
    }
    gl.uniform2f(glassU.uRes, outW, outH);
    gl.uniform2f(glassU.uSize, W, H);
    gl.uniform1f(glassU.uPad, pad);
    gl.uniform4f(glassU.uTexRect, texOriginX, texOriginY, texSpanX, texSpanY);
    gl.uniform4f(glassU.uRadii, rTR, rBR, rTL, rBL);
    gl.uniform1f(glassU.uCornerPow, geom.cornerPow || 2.0);
    if (isGL2) {
      gl.uniform2f(glassU.uTexPx, texPxW || outW, texPxH || outH);
      const shape = geom.shape ? shapeTextures(Gctx, geom.shape) : null;
      if (shape) {
        gl.activeTexture(gl.TEXTURE2);
        gl.bindTexture(gl.TEXTURE_2D, shape.field);
        gl.activeTexture(gl.TEXTURE3);
        gl.bindTexture(gl.TEXTURE_2D, shape.colour);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, srcTex);
        gl.uniform4f(glassU.uFieldInfo, geom.shape.field.half, geom.shape.field.texel, shape.colour ? 1 : 0, SOLID);
        gl.uniform4f(glassU.uFieldMap, ...geom.shape.field.map);
      }
      gl.uniform1i(glassU.uField, 2);
      gl.uniform1i(glassU.uPaint, 3);
      gl.uniform1i(glassU.uShape, shape ? 2 : geom.shapeMode === 1 ? 1 : 0);
      gl.uniform1i(glassU.uStyle, glassStyleCode(fx));
      gl.uniform2f(glassU.uCursorDir, cursorDir ? cursorDir[0] : Math.cos(rad), cursorDir ? cursorDir[1] : Math.sin(rad));
      gl.uniform1f(glassU.uCursorMix, cursorMix || 0);
    }
    gl.uniform1f(glassU.uRefraction, clamp(Number(fx.refraction ?? 82) / 100, 0, 1));
    gl.uniform1f(glassU.uDepth, clamp(Number(fx.depth ?? 62) / 100, 0, 1));
    gl.uniform1f(glassU.uDispersion, clamp(Number(fx.dispersion ?? 28) / 100, 0, 1));
    gl.uniform1f(glassU.uFrost, frost);
    gl.uniform1f(glassU.uSplay, clamp(Number(fx.splay ?? 0) / 100, 0, 1));
    gl.uniform2f(glassU.uLightDir, Math.cos(rad), Math.sin(rad));
    gl.uniform1f(glassU.uLightIntensity, clamp(Number(fx.lightIntensity ?? 85) / 100, 0, 1));
    gl.uniform4f(glassU.uTint, tintRgba[0], tintRgba[1], tintRgba[2], tintRgba[3]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    const outCtx = getCtx2d(outCanvas);
    outCtx.globalCompositeOperation = "copy";
    outCtx.drawImage(canvas, 0, canvas.height - outH, outW, outH, 0, 0, outW, outH);
    if (geom.shape) {
      outCtx.globalCompositeOperation = "destination-in";
      outCtx.drawImage(shapeCrop(geom.shape, outW, outH), 0, 0);
    }
    outCtx.globalCompositeOperation = "source-over";
    return true;
  }

  /** Upload backdrop canvas into dedicated WebGL2 mipmapped texture for 120fps sliding drag refraction. */
  function buildAtlasTextures(atlasCanvas, spanW, fx, reuse = null) {
    const Gctx = ensureGlassGL();
    if (!Gctx) return null;
    const { gl, isGL2, blurProg, blurU, makeTex, fboAtlas } = Gctx;
    const aw = atlasCanvas.width;
    const ah = atlasCanvas.height;
    const canReuseSharp = Boolean(reuse?.texSharp && reuse.aw === aw && reuse.ah === ah);
    const texSharp = canReuseSharp ? reuse.texSharp : makeTex(isGL2);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texSharp);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
    if (canReuseSharp) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, atlasCanvas);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlasCanvas);
    if (isGL2) gl.generateMipmap(gl.TEXTURE_2D);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);

    if (isGL2) {
      return { texSharp, texBlur: texSharp, aw, ah, bw: aw, bh: ah };
    }

    const frost = clamp(Number(fx.frost ?? 4) / 100, 0, 1);
    let texBlur = texSharp;
    let bw = 0, bh = 0;
    if (frost > 0.005) {
      const blurDown = frost > 0.22 ? 0.5 : 1;
      bw = Math.max(16, Math.round(aw * blurDown));
      bh = Math.max(16, Math.round(ah * blurDown));
      const { texA, texB, fboA, fboB } = getBlurPair(Gctx, bw, bh);
      const canReuseBlur = Boolean(reuse?.texBlur && reuse.texBlur !== reuse.texSharp && reuse.bw === bw && reuse.bh === bh);
      texBlur = canReuseBlur ? reuse.texBlur : makeTex(false);
      if (!canReuseBlur) {
        gl.bindTexture(gl.TEXTURE_2D, texBlur);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, bw, bh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, fboAtlas);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texBlur, 0);

      gl.useProgram(blurProg);
      gl.uniform1i(blurU.uTex, 0);
      gl.uniform2f(blurU.uRes, bw, bh);
      gl.disable(gl.SCISSOR_TEST);
      gl.disable(gl.BLEND);
      gl.viewport(0, 0, bw, bh);

      const radius = Math.pow(frost, 1.28) * 1.9 * (bw / Math.max(spanW, 1));
      const passes = frost > 0.34 ? 2 : 1;
      let curTex = texSharp;
      for (let p = 0; p < passes; p++) {
        const mult = p === 0 ? radius : radius * 1.65;
        gl.bindFramebuffer(gl.FRAMEBUFFER, fboA);
        gl.bindTexture(gl.TEXTURE_2D, curTex);
        gl.uniform2f(blurU.uDir, mult / bw, 0);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        const isLast = p === passes - 1;
        gl.bindFramebuffer(gl.FRAMEBUFFER, isLast ? fboAtlas : fboB);
        gl.bindTexture(gl.TEXTURE_2D, texA);
        gl.uniform2f(blurU.uDir, 0, mult / bh);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        curTex = isLast ? texBlur : texB;
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    return { texSharp, texBlur, aw, ah, bw, bh };
  }

  function renderGlassWebGL(outCanvas, backdropCanvas, geom, pad, fx, tintRgba, zoom = 1, cursorDir = null, cursorMix = 0) {
    const Gctx = ensureGlassGL();
    if (!Gctx) return false;
    const { gl, isGL2, blurProg, blurU } = Gctx;
    const { W, H } = geom;

    // Upload backdrop texture (flipped so V=1 is top) reusing same-size pooled storage via texSubImage2D + hardware mipmaps.
    const texIn = uploadPooledTex(Gctx, backdropCanvas);

    if (isGL2) {
      return drawGlassPass(Gctx, outCanvas, texIn, texIn, geom, pad, fx, tintRgba, zoom, pad, pad, W + pad * 2, H + pad * 2, backdropCanvas.width, backdropCanvas.height, cursorDir, cursorMix);
    }

    const frost = clamp(Number(fx.frost ?? 4) / 100, 0, 1);
    let srcTex = texIn;

    // WebGL1 fallback: 2-pass separable GPU Gaussian blur
    if (frost > 0.005) {
      const blurDown = frost > 0.22 ? 0.5 : 1;
      const bw = Math.max(16, Math.round(backdropCanvas.width * blurDown));
      const bh = Math.max(16, Math.round(backdropCanvas.height * blurDown));
      const { texA, texB, fboA, fboB } = getBlurPair(Gctx, bw, bh);
      gl.useProgram(blurProg);
      gl.uniform1i(blurU.uTex, 0);
      gl.uniform2f(blurU.uRes, bw, bh);
      gl.disable(gl.SCISSOR_TEST);
      gl.disable(gl.BLEND);
      gl.viewport(0, 0, bw, bh);

      const radius = Math.pow(frost, 1.28) * 1.9 * (bw / Math.max(W + pad * 2, 1));
      const passes = frost > 0.34 ? 2 : 1;
      let curTex = texIn;
      for (let p = 0; p < passes; p++) {
        const mult = p === 0 ? radius : radius * 1.65;
        gl.bindFramebuffer(gl.FRAMEBUFFER, fboA);
        gl.bindTexture(gl.TEXTURE_2D, curTex);
        gl.uniform2f(blurU.uDir, mult / bw, 0);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.bindFramebuffer(gl.FRAMEBUFFER, fboB);
        gl.bindTexture(gl.TEXTURE_2D, texA);
        gl.uniform2f(blurU.uDir, 0, mult / bh);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        curTex = texB;
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      srcTex = texB;
    }

    return drawGlassPass(Gctx, outCanvas, srcTex, texIn, geom, pad, fx, tintRgba, zoom, pad, pad, W + pad * 2, H + pad * 2, backdropCanvas.width, backdropCanvas.height, cursorDir, cursorMix);
  }

  // -------------------------------------------------------------------------------------------
  // High-fidelity DOM Backdrop Compositor (paints behind-layers in exact CSS paint order into a
  // padded Canvas2D texture for WebGL Liquid Glass: supports live WebGL shaders, photos, SVGs,
  // gradients, videos, Glass-over-Glass, rotated frames, and exact browser-laid-out typography).

  const assetImgCache = new Map();
  const pendingAssetDecodes = new Set();

  function loadCachedImage(key, src, onReady) {
    const hit = assetImgCache.get(key);
    if (hit) {
      if (hit.loaded) return hit.img;
      if (onReady) hit.waiters.push(onReady);
      return null;
    }
    const img = new Image();
    img.crossOrigin = "anonymous";
    const entry = { img, loaded: false, failed: false, waiters: onReady ? [onReady] : [] };
    if (assetImgCache.size > 160) {
      const oldest = assetImgCache.keys().next().value;
      if (oldest !== undefined) assetImgCache.delete(oldest);
    }
    assetImgCache.set(key, entry);
    const p = new Promise((resolve) => {
      const done = (ok) => {
        entry.loaded = ok;
        entry.failed = !ok;
        pendingAssetDecodes.delete(p);
        const ws = entry.waiters.splice(0);
        for (const fn of ws) fn();
        resolve();
      };
      img.onload = () => done(true);
      img.onerror = () => done(false);
    });
    pendingAssetDecodes.add(p);
    img.src = src;
    return null;
  }

  function splitTopLevel(str, sep = ",") {
    const out = [];
    let depth = 0, start = 0;
    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      if (ch === "(") depth++;
      else if (ch === ")") depth = Math.max(0, depth - 1);
      else if (ch === sep && depth === 0) {
        out.push(str.slice(start, i).trim());
        start = i + 1;
      }
    }
    const last = str.slice(start).trim();
    if (last) out.push(last);
    return out;
  }

  function parseGradientStops(parts, axisLen = 0) {
    const stops = [];
    for (const rawPart of parts) {
      const p = rawPart.trim();
      // Support CSS double-position stops like `#fff 10px 20px` or `#fff 10% 20%` as well as single stops.
      const m2 = /^(.*)\s+(-?[\d.]+)(%|px|deg|turn|rad)\s+(-?[\d.]+)(%|px|deg|turn|rad)$/i.exec(p);
      const toFrac = (val, unit) => {
        const n = parseFloat(val);
        const u = unit.toLowerCase();
        if (u === "%") return n / 100;
        if (u === "px") return axisLen > 0 ? n / axisLen : null;
        if (u === "deg") return n / 360;
        if (u === "turn") return n;
        if (u === "rad") return n / (Math.PI * 2);
        return null;
      };
      if (m2) {
        const col = m2[1].trim();
        stops.push({ color: col, pos: toFrac(m2[2], m2[3]) });
        stops.push({ color: col, pos: toFrac(m2[4], m2[5]) });
        continue;
      }
      const m = /^(.*)\s+(-?[\d.]+)(%|px|deg|turn|rad)$/i.exec(p);
      if (m) stops.push({ color: m[1].trim(), pos: toFrac(m[2], m[3]) });
      else stops.push({ color: p, pos: null });
    }
    if (!stops.length) return [];
    if (stops[0].pos === null) stops[0].pos = 0;
    if (stops[stops.length - 1].pos === null) stops[stops.length - 1].pos = 1;
    let lastKnown = 0;
    for (let i = 1; i < stops.length; i++) {
      if (stops[i].pos !== null) {
        const span = i - lastKnown;
        if (span > 1) {
          const p0 = stops[lastKnown].pos, p1 = stops[i].pos;
          for (let j = 1; j < span; j++) stops[lastKnown + j].pos = p0 + ((p1 - p0) * j) / span;
        }
        lastKnown = i;
      }
    }
    // Match CSS premultiplied gradient interpolation: replace `transparent` / `rgba(0,0,0,0)` stops
    // with the nearest visible neighbor's RGB at alpha 0 so Canvas2D never fades through muddy black.
    const isZeroBlack = (c) => /^transparent$/i.test(c) || /^rgba\(\s*0\s*,\s*0\s*,\s*0\s*,\s*0(?:\.0+)?\s*\)$/i.test(c);
    for (let i = 0; i < stops.length; i++) {
      if (!isZeroBlack(stops[i].color)) continue;
      let ref = null;
      for (let d = 1; d < stops.length; d++) {
        if (i - d >= 0 && !isZeroBlack(stops[i - d].color)) { ref = stops[i - d].color; break; }
        if (i + d < stops.length && !isZeroBlack(stops[i + d].color)) { ref = stops[i + d].color; break; }
      }
      if (ref) {
        const rgba = parseColor(ref);
        stops[i].color = `rgba(${Math.round(rgba[0] * 255)}, ${Math.round(rgba[1] * 255)}, ${Math.round(rgba[2] * 255)}, 0)`;
      }
    }
    return stops;
  }

  function addStops(g, stops, repeating) {
    if (!stops.length) return;
    if (!repeating) {
      for (const s of stops) {
        try { g.addColorStop(clamp(s.pos, 0, 1), s.color); } catch {}
      }
      return;
    }
    const p0 = stops[0].pos;
    const p1 = stops[stops.length - 1].pos;
    const period = p1 - p0;
    if (period <= 1e-4) {
      try { g.addColorStop(0, stops[stops.length - 1].color); g.addColorStop(1, stops[stops.length - 1].color); } catch {}
      return;
    }
    const kStart = Math.floor((0 - p1) / period);
    const kEnd = Math.min(kStart + 80, Math.ceil((1 - p0) / period));
    for (let k = kStart; k <= kEnd; k++) {
      const off = k * period;
      for (const s of stops) {
        const pos = s.pos + off;
        if (pos < -0.02 || pos > 1.02) continue;
        try { g.addColorStop(clamp(pos, 0, 1), s.color); } catch {}
      }
    }
  }

  /** One value of a CSS position or size, in px: a length, a share of `whole`, or both in a calc(). */
  function cssLength(value, whole, zoom) {
    let sum = 0;
    for (const [, sign, n, unit] of String(value).matchAll(/([+-]\s+)?(-?[\d.]+(?:e-?\d+)?)(px|%)/g)) {
      sum += (sign?.startsWith("-") ? -1 : 1) * (unit === "%" ? (Number(n) / 100) * whole : Number(n) * zoom);
    }
    return sum;
  }

  /** The two values of "50% 10px", "center" or "calc(100% - 4px) 0px". */
  function cssPair(value, missing) {
    const parts = splitTopLevel(String(value || "").trim(), " ").filter(Boolean);
    return [parts[0] ?? missing, parts[1] ?? missing];
  }

  /** Where a background picture or gradient starts and how big one of it is, when it doesn't simply fill its box. */
  function bgTile(cs, i, w, h, zoom, natural) {
    const nth = (list, d) => {
      const all = splitTopLevel(String(list || d), ",");
      return all[i % all.length] || d;
    };
    const size = nth(cs.backgroundSize, "auto");
    let tw = w, th = h;
    if (size === "cover" || size === "contain") {
      if (natural) {
        const s = size === "cover" ? Math.max(w / natural[0], h / natural[1]) : Math.min(w / natural[0], h / natural[1]);
        tw = natural[0] * s;
        th = natural[1] * s;
      }
    } else {
      const [sw, sh] = cssPair(size, "auto");
      const autoW = sw === "auto", autoH = sh === "auto";
      if (!autoW) tw = cssLength(sw, w, zoom);
      if (!autoH) th = cssLength(sh, h, zoom);
      if (natural) {
        if (autoW && autoH) [tw, th] = [natural[0] * zoom, natural[1] * zoom];
        else if (autoW) tw = (natural[0] / natural[1]) * th;
        else if (autoH) th = (natural[1] / natural[0]) * tw;
      }
    }
    if (!(tw > 0.05) || !(th > 0.05)) return null;
    const [px, py] = cssPair(nth(cs.backgroundPosition, "0% 0%"), "50%");
    const repeat = nth(cs.backgroundRepeat, "repeat").split(/\s+/);
    const again = (v) => v !== "no-repeat";
    const rx = repeat[0] === "repeat-y" ? false : again(repeat[0]);
    const ry = repeat[0] === "repeat-x" ? false : again(repeat[1] ?? repeat[0]);
    return { x: cssLength(px, w - tw, zoom), y: cssLength(py, h - th, zoom), w: tw, h: th, rx: rx || repeat[0] === "repeat-x", ry: ry || repeat[0] === "repeat-y" };
  }

  /** Paint one background layer of a box the way CSS does: at its size, in its place, repeated or not. */
  function paintBgLayer(ctx, layerStr, x, y, w, h, cs, onAssetLoad, i = 0, zoom = 1) {
    if (!layerStr || layerStr === "none") return;
    let img = null;
    if (layerStr.startsWith("url(")) {
      const m = /^url\(\s*["']?([^"')]+)["']?\s*\)/.exec(layerStr);
      img = m && loadCachedImage(`bg:${m[1]}`, m[1], onAssetLoad);
      if (!img || !(img.naturalWidth > 0)) return;
    }
    const t = bgTile(cs, i, w, h, zoom, img ? [img.naturalWidth, img.naturalHeight] : null);
    if (!t) return;
    const paint = (c, px, py, pw, ph) => (img ? c.drawImage(img, px, py, pw, ph) : paintGradient(c, layerStr, px, py, pw, ph));
    const covers = t.x <= 0.5 && t.y <= 0.5 && t.x + t.w >= w - 0.5 && t.y + t.h >= h - 0.5;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    if (covers || (!t.rx && !t.ry)) {
      ctx.beginPath();
      ctx.rect(x + t.x, y + t.y, t.w, t.h);
      ctx.clip();
      paint(ctx, x + t.x, y + t.y, t.w, t.h);
    } else {
      // Many small ones (a dot grid, stripes): drawn once, then repeated.
      const m = ctx.getTransform();
      const s = Math.max(0.1, Math.hypot(m.a, m.b));
      const one = document.createElement("canvas");
      one.width = clamp(Math.round(t.w * s), 1, 2048);
      one.height = clamp(Math.round(t.h * s), 1, 2048);
      const oc = one.getContext("2d");
      oc.scale(one.width / t.w, one.height / t.h);
      paint(oc, 0, 0, t.w, t.h);
      const tile = ctx.createPattern(one, t.rx && t.ry ? "repeat" : t.rx ? "repeat-x" : "repeat-y");
      tile.setTransform(new DOMMatrix().translate(x + t.x, y + t.y).scale(t.w / one.width, t.h / one.height));
      ctx.fillStyle = tile;
      ctx.fillRect(x, y, w, h);
    }
    ctx.restore();
  }

  function paintGradient(ctx, layerStr, x, y, w, h) {
    const isRepLinear = layerStr.startsWith("repeating-linear-gradient(");
    if (isRepLinear || layerStr.startsWith("linear-gradient(")) {
      const inner = layerStr.slice(isRepLinear ? 26 : 16, -1);
      const parts = splitTopLevel(inner, ",");
      if (parts.length < 2) return;
      let deg = 180;
      let stopStart = 0;
      const first = parts[0].trim();
      if (/^-?[\d.]+(deg|rad|turn|grad)$/i.test(first)) {
        const n = parseFloat(first);
        if (/rad$/i.test(first)) deg = (n * 180) / Math.PI;
        else if (/turn$/i.test(first)) deg = n * 360;
        else if (/grad$/i.test(first)) deg = n * 0.9;
        else deg = n;
        stopStart = 1;
      } else if (/^to\s+/i.test(first)) {
        const dir = first.toLowerCase();
        const right = dir.includes("right"), left = dir.includes("left");
        const top = dir.includes("top"), bottom = dir.includes("bottom");
        if (right && top) deg = 45;
        else if (right && bottom) deg = 135;
        else if (left && bottom) deg = 225;
        else if (left && top) deg = 315;
        else if (right) deg = 90;
        else if (left) deg = 270;
        else if (top) deg = 0;
        else deg = 180;
        stopStart = 1;
      }
      const rad = ((deg - 90) * Math.PI) / 180;
      const dx = Math.cos(rad), dy = Math.sin(rad);
      const L = (Math.abs(w * dx) + Math.abs(h * dy)) * 0.5;
      const cx = x + w * 0.5, cy = y + h * 0.5;
      const g = ctx.createLinearGradient(cx - dx * L, cy - dy * L, cx + dx * L, cy + dy * L);
      addStops(g, parseGradientStops(parts.slice(stopStart), L * 2), isRepLinear);
      ctx.fillStyle = g;
      ctx.fillRect(x, y, w, h);
      return;
    }
    const isRepRadial = layerStr.startsWith("repeating-radial-gradient(");
    if (isRepRadial || layerStr.startsWith("radial-gradient(")) {
      const inner = layerStr.slice(isRepRadial ? 26 : 16, -1);
      const parts = splitTopLevel(inner, ",");
      if (parts.length < 2) return;
      let cx = x + w * 0.5, cy = y + h * 0.5;
      let rx = w * 0.5, ry = h * 0.5;
      let stopStart = 0;
      const first = parts[0].trim();
      if (/^(circle|ellipse|closest|farthest|at\b)/i.test(first) || /\bat\b/i.test(first)) {
        const atM = /\bat\s+([^\s]+)(?:\s+([^\s]+))?/i.exec(first);
        const parsePos = (tok, base, len) => {
          if (!tok || tok === "center") return base + len * 0.5;
          if (tok === "left" || tok === "top") return base;
          if (tok === "right" || tok === "bottom") return base + len;
          if (tok.endsWith("%")) return base + (parseFloat(tok) / 100) * len;
          return base + (parseFloat(tok) || 0);
        };
        if (atM) {
          cx = parsePos(atM[1], x, w);
          cy = parsePos(atM[2] || "50%", y, h);
        }
        const szM = /^ellipse\s+([\d.]+)%\s+([\d.]+)%/i.exec(first);
        if (szM) {
          rx = (parseFloat(szM[1]) / 100) * w;
          ry = (parseFloat(szM[2]) / 100) * h;
        } else {
          const r = Math.hypot(Math.max(cx - x, x + w - cx), Math.max(cy - y, y + h - cy));
          rx = ry = r;
        }
        stopStart = 1;
      } else {
        rx = ry = Math.hypot(w * 0.5, h * 0.5);
      }
      ctx.save();
      const maxR = Math.max(rx, ry, 1);
      ctx.translate(cx, cy);
      ctx.scale(rx / maxR, ry / maxR);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, maxR);
      addStops(g, parseGradientStops(parts.slice(stopStart), maxR), isRepRadial);
      ctx.fillStyle = g;
      ctx.fillRect(-maxR * 2, -maxR * 2, maxR * 4, maxR * 4);
      ctx.restore();
      return;
    }
    const isRepConic = layerStr.startsWith("repeating-conic-gradient(");
    if ((isRepConic || layerStr.startsWith("conic-gradient(")) && typeof ctx.createConicGradient === "function") {
      const inner = layerStr.slice(isRepConic ? 25 : 15, -1);
      const parts = splitTopLevel(inner, ",");
      if (parts.length < 2) return;
      let startDeg = 0;
      let cx = x + w * 0.5, cy = y + h * 0.5;
      let stopStart = 0;
      const first = parts[0].trim();
      if (/^(from|at)\b/i.test(first)) {
        const fromM = /\bfrom\s+(-?[\d.]+)(deg|rad|turn)?/i.exec(first);
        if (fromM) {
          const n = parseFloat(fromM[1]);
          const u = (fromM[2] || "deg").toLowerCase();
          startDeg = u === "rad" ? (n * 180) / Math.PI : u === "turn" ? n * 360 : n;
        }
        const atM = /\bat\s+([^\s]+)(?:\s+([^\s]+))?/i.exec(first);
        const parsePos = (tok, base, len) => {
          if (!tok || tok === "center") return base + len * 0.5;
          if (tok === "left" || tok === "top") return base;
          if (tok === "right" || tok === "bottom") return base + len;
          if (tok.endsWith("%")) return base + (parseFloat(tok) / 100) * len;
          return base + (parseFloat(tok) || 0);
        };
        if (atM) {
          cx = parsePos(atM[1], x, w);
          cy = parsePos(atM[2] || "50%", y, h);
        }
        stopStart = 1;
      }
      const g = ctx.createConicGradient(((startDeg - 90) * Math.PI) / 180, cx, cy);
      addStops(g, parseGradientStops(parts.slice(stopStart), 0), isRepConic);
      ctx.fillStyle = g;
      ctx.fillRect(x, y, w, h);
    }
  }

  /** A picture or a film in its box: object-fit, and the focal point from object-position. */
  function drawFittedImage(ctx, img, x, y, w, h, cs, zoom) {
    const iw = img.naturalWidth || img.videoWidth || img.width || 1;
    const ih = img.naturalHeight || img.videoHeight || img.height || 1;
    const fit = cs.objectFit || "fill";
    if (fit === "fill") return ctx.drawImage(img, x, y, w, h);
    const inside = Math.min(w / iw, h / ih);
    const s = fit === "cover" ? Math.max(w / iw, h / ih) : fit === "contain" ? inside : fit === "scale-down" ? Math.min(zoom, inside) : zoom;
    const dw = iw * s, dh = ih * s;
    const [px, py] = cssPair(cs.objectPosition, "50%");
    ctx.drawImage(img, x + cssLength(px, w - dw, zoom), y + cssLength(py, h - dh, zoom), dw, dh);
  }

  function roundRectPath(ctx, x, y, w, h, cs, zoom) {
    const maxR = Math.min(w, h) * 0.5;
    const rad = (prop) => {
      const raw = cs[prop] || "0";
      const n = parseFloat(raw) || 0;
      return clamp(raw.includes("%") ? (n / 100) * Math.min(w, h) : n * zoom, 0, maxR);
    };
    const tl = rad("borderTopLeftRadius"), tr = rad("borderTopRightRadius");
    const br = rad("borderBottomRightRadius"), bl = rad("borderBottomLeftRadius");
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, [tl, tr, br, bl]);
    else ctx.rect(x, y, w, h);
  }

  /** What a layer's own CSS does to its box besides moving it (turned, mirrored, scaled, slanted), or null. */
  function ownTransform(cs) {
    let css = "";
    if (cs.rotate && cs.rotate !== "none") {
      const r = cs.rotate.split(/\s+/);
      css += r.length === 1 ? `rotate(${r[0]})` : r.length === 2 ? `rotate${r[0].toUpperCase()}(${r[1]})` : `rotate3d(${r.join(",")})`;
    }
    if (cs.scale && cs.scale !== "none") css += ` scale(${cs.scale.split(/\s+/).slice(0, 2).join(",")})`;
    if (cs.transform && cs.transform !== "none") css += ` ${cs.transform}`;
    if (!css) return null;
    try {
      const m = new DOMMatrix(css);
      return new DOMMatrix([m.a, m.b, m.c, m.d, 0, 0]);
    } catch {
      return null;
    }
  }

  function ancestorMatrix(el) {
    const chain = [];
    for (let cur = el; cur && cur.nodeType === 1; cur = cur.parentElement) chain.push(cur);
    let m = new DOMMatrix();
    for (let i = chain.length - 1; i >= 0; i--) {
      const own = ownTransform(getComputedStyle(chain[i]));
      if (own) m = m.multiply(own);
    }
    return m;
  }

  /** How much a matrix enlarges, and what else it does: null when it only enlarges. */
  function splitMatrix(m) {
    const zoom = Math.max(0.01, Math.hypot(m.a, m.b));
    const turn = new DOMMatrix([m.a / zoom, m.b / zoom, m.c / zoom, m.d / zoom, 0, 0]);
    const straight = Math.abs(turn.a - 1) < 1e-4 && Math.abs(turn.b) < 1e-4 && Math.abs(turn.c) < 1e-4 && Math.abs(turn.d - 1) < 1e-4;
    return { zoom, turn: straight ? null : turn };
  }

  function undo(turn) {
    if (!turn) return null;
    const det = turn.a * turn.d - turn.b * turn.c;
    return Math.abs(det) < 1e-5 ? null : turn.inverse();
  }

  /**
   * Where a layer's box is before it's turned. The browser only gives the upright box around a turned layer,
   * but the two share their middle. `turn` is then what to draw it with (screen px), or null when it's upright.
   */
  function boxOf(el, cs, rect, m) {
    const { zoom, turn } = splitMatrix(m);
    if (!turn) return { box: rect, zoom, turn: null };
    const side = (css, whole, pads) => {
      const v = parseFloat(css);
      if (!Number.isFinite(v)) return whole || 0;
      return cs.boxSizing === "border-box" ? v : v + pads.reduce((sum, p) => sum + (parseFloat(cs[p]) || 0), 0);
    };
    const w = side(cs.width, el.offsetWidth, ["paddingLeft", "paddingRight", "borderLeftWidth", "borderRightWidth"]) * zoom;
    const h = side(cs.height, el.offsetHeight, ["paddingTop", "paddingBottom", "borderTopWidth", "borderBottomWidth"]) * zoom;
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    return {
      box: { left: cx - w / 2, top: cy - h / 2, right: cx + w / 2, bottom: cy + h / 2, width: w, height: h },
      zoom,
      turn: new DOMMatrix().translate(cx, cy).multiply(turn).translate(-cx, -cy),
    };
  }

  function paintTextNode(ctx, textNode, parentCs, zoom, cull, colour = "", turn = null) {
    const raw = textNode.nodeValue;
    if (!raw || !raw.trim()) return;
    const ws = parentCs.whiteSpace || "normal";
    const text = ws.startsWith("pre") ? raw : raw.replace(/\s+/g, " ");
    const tf = parentCs.textTransform || "none";
    const xform = (s) => (tf === "uppercase" ? s.toUpperCase() : tf === "lowercase" ? s.toLowerCase() : s);

    const range = document.createRange();
    range.selectNodeContents(textNode);
    const allRects = range.getClientRects();
    if (!allRects.length) return;
    const bb = range.getBoundingClientRect();
    if (bb.right < cull.left || bb.left > cull.right || bb.bottom < cull.top || bb.top > cull.bottom) return;

    const fontSize = (parseFloat(parentCs.fontSize) || 16) * zoom;
    const fontWeight = parentCs.fontWeight || "400";
    const fontStyle = parentCs.fontStyle || "normal";
    const fontFamily = parentCs.fontFamily || "sans-serif";
    ctx.font = `${fontStyle} ${fontWeight} ${fontSize}px ${fontFamily}`;
    ctx.fillStyle = colour || parentCs.webkitTextFillColor || parentCs.color || "#ffffff";
    ctx.textBaseline = "alphabetic";
    const ls = parseFloat(parentCs.letterSpacing);
    if ("letterSpacing" in ctx) ctx.letterSpacing = Number.isFinite(ls) ? `${ls * zoom}px` : "0px";

    const drawChunk = (str, r) => {
      const s = xform(str.trim());
      if (!s) return;
      const m = ctx.measureText(s);
      const asc = m.fontBoundingBoxAscent || fontSize * 0.8;
      const desc = m.fontBoundingBoxDescent || fontSize * 0.2;
      const baseY = r.top + (r.height + asc - desc) * 0.5;
      ctx.fillText(s, r.left, baseY);
    };

    // In a turned layer, words are found by their middle, which is the same before and after it's turned.
    const back = undo(turn);
    const upright = (r, str) => {
      if (!back) return r;
      const p = back.transformPoint(new DOMPoint(r.left + r.width / 2, r.top + r.height / 2));
      const m = ctx.measureText(xform(str.trim()));
      const height = (m.fontBoundingBoxAscent || fontSize * 0.8) + (m.fontBoundingBoxDescent || fontSize * 0.2);
      return { left: p.x - m.width / 2, right: p.x + m.width / 2, width: m.width, top: p.y - height / 2, bottom: p.y + height / 2, height };
    };

    if (allRects.length === 1) {
      drawChunk(text, upright(allRects[0], text));
      return;
    }
    // Multi-line wrapped text: walk word spans to group words on each visual line accurately
    const len = raw.length;
    let lineStart = 0;
    let curLineTop = null;
    let curLineRect = null;
    const wordRe = /\S+\s*/g;
    let m;
    while ((m = wordRe.exec(raw))) {
      range.setStart(textNode, m.index);
      range.setEnd(textNode, Math.min(len, m.index + m[0].trimEnd().length));
      const seen = range.getBoundingClientRect();
      if (!seen.width && !seen.height) continue;
      const wr = upright(seen, m[0]);
      if (curLineTop === null) {
        curLineTop = wr.top;
        curLineRect = { left: wr.left, top: wr.top, right: wr.right, bottom: wr.bottom, height: wr.height };
        lineStart = m.index;
      } else if (Math.abs(wr.top - curLineTop) > fontSize * 0.45) {
        drawChunk(raw.slice(lineStart, m.index).replace(/\s+/g, " "), curLineRect);
        curLineTop = wr.top;
        curLineRect = { left: wr.left, top: wr.top, right: wr.right, bottom: wr.bottom, height: wr.height };
        lineStart = m.index;
      } else {
        curLineRect.right = Math.max(curLineRect.right, wr.right);
        curLineRect.bottom = Math.max(curLineRect.bottom, wr.bottom);
        curLineRect.height = Math.max(curLineRect.height, wr.height);
      }
    }
    if (curLineRect) drawChunk(raw.slice(lineStart).replace(/\s+/g, " "), curLineRect);
  }

  /** Words filled by their layer's background (background-clip: text). */
  function paintGradientWords(ctx, node, nr, cs, zoom, cull, onAssetLoad, turn = null) {
    const c = document.createElement("canvas");
    c.width = ctx.canvas.width;
    c.height = ctx.canvas.height;
    const words = c.getContext("2d");
    words.setTransform(ctx.getTransform());
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    for (let t = walker.nextNode(); t; t = walker.nextNode()) paintTextNode(words, t, getComputedStyle(t.parentElement), zoom, cull, "#fff", turn);
    words.globalCompositeOperation = "source-in";
    const fill = document.createElement("canvas");
    fill.width = c.width;
    fill.height = c.height;
    const f = fill.getContext("2d");
    f.setTransform(ctx.getTransform());
    if (!paintIsOff(cs.backgroundColor)) {
      f.fillStyle = cs.backgroundColor;
      f.fillRect(nr.left, nr.top, nr.width, nr.height);
    }
    if (cs.backgroundImage !== "none") {
      const layers = splitTopLevel(cs.backgroundImage, ",");
      for (let i = layers.length - 1; i >= 0; i--) paintBgLayer(f, layers[i], nr.left, nr.top, nr.width, nr.height, cs, onAssetLoad, i, zoom);
    }
    words.setTransform(1, 0, 0, 1, 0, 0);
    words.drawImage(fill, 0, 0);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(c, 0, 0);
    ctx.restore();
  }

  function findBackdropRoot(el) {
    const world = el.closest(".bd-world");
    if (world) {
      let cur = el;
      while (cur.parentElement && cur.parentElement !== world) cur = cur.parentElement;
      // When glass is placed directly on the canvas page (root level), capture earlier sibling artboards from `.bd-world`.
      if (cur.parentElement === world) return cur === el ? world : cur;
    }
    return document.body?.firstElementChild || document.body || document.documentElement;
  }

  function paintBorders(ctx, nr, cs, zoom) {
    const bt = parseFloat(cs.borderTopWidth) || 0;
    const br = parseFloat(cs.borderRightWidth) || 0;
    const bb = parseFloat(cs.borderBottomWidth) || 0;
    const bl = parseFloat(cs.borderLeftWidth) || 0;
    if (bt <= 0 && br <= 0 && bb <= 0 && bl <= 0) return;
    const uniform = bt === br && br === bb && bb === bl && cs.borderTopColor === cs.borderRightColor && cs.borderRightColor === cs.borderBottomColor && cs.borderBottomColor === cs.borderLeftColor && cs.borderTopStyle === "solid";
    if (uniform && bt > 0) {
      const c = cs.borderTopColor;
      if (c && c !== "transparent" && c !== "rgba(0, 0, 0, 0)") {
        const lw = bt * zoom;
        ctx.save();
        roundRectPath(ctx, nr.left + lw * 0.5, nr.top + lw * 0.5, Math.max(0, nr.width - lw), Math.max(0, nr.height - lw), cs, zoom);
        ctx.strokeStyle = c;
        ctx.lineWidth = lw;
        ctx.stroke();
        ctx.restore();
      }
      return;
    }
    const drawSide = (w, style, col, x1, y1, x2, y2) => {
      if (w <= 0 || style === "none" || !col || col === "transparent" || col === "rgba(0, 0, 0, 0)") return;
      ctx.save();
      ctx.strokeStyle = col;
      ctx.lineWidth = w * zoom;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.restore();
    };
    drawSide(bt, cs.borderTopStyle, cs.borderTopColor, nr.left, nr.top + bt * zoom * 0.5, nr.right, nr.top + bt * zoom * 0.5);
    drawSide(bb, cs.borderBottomStyle, cs.borderBottomColor, nr.left, nr.bottom - bb * zoom * 0.5, nr.right, nr.bottom - bb * zoom * 0.5);
    drawSide(bl, cs.borderLeftStyle, cs.borderLeftColor, nr.left + bl * zoom * 0.5, nr.top, nr.left + bl * zoom * 0.5, nr.bottom);
    drawSide(br, cs.borderRightStyle, cs.borderRightColor, nr.right - br * zoom * 0.5, nr.top, nr.right - br * zoom * 0.5, nr.bottom);
  }

  function captureBackdrop(targetEl, geom, pad, outCanvas, onAssetLoad, regionOpts = null) {
    const { W, H } = geom;
    const elRect = targetEl.getBoundingClientRect();
    if (!elRect.width || !elRect.height) return { ok: false, hasLiveShader: false };

    // The picture is taken the way the glass lies: what's behind it is turned back by as much as the glass is turned.
    const { zoom, turn: glassTurn } = splitMatrix(ancestorMatrix(targetEl));
    const back = undo(glassTurn);
    const cx = regionOpts ? regionOpts.cx : elRect.left + elRect.width * 0.5;
    const cy = regionOpts ? regionOpts.cy : elRect.top + elRect.height * 0.5;

    const totalW = regionOpts ? regionOpts.totalW : W + pad * 2;
    const totalH = regionOpts ? regionOpts.totalH : H + pad * 2;
    const maxDim = regionOpts?.maxDim || (geom.shape ? 1600 : 768);
    const dpr = Math.min(2, typeof devicePixelRatio === "number" ? devicePixelRatio : 2);
    const targetScale = zoom > 1.05 ? (geom.shape ? Math.min(12, dpr * zoom) : Math.min(3, dpr * Math.min(zoom, 2))) : zoom < 0.85 ? Math.max(0.5, dpr * Math.max(zoom, 0.35)) : dpr;
    const texScale = Math.min(targetScale, maxDim / Math.max(totalW, totalH));
    const capW = Math.max(32, Math.round(totalW * texScale));
    const capH = Math.max(32, Math.round(totalH * texScale));
    if (outCanvas.width !== capW) outCanvas.width = capW;
    if (outCanvas.height !== capH) outCanvas.height = capH;

    const ctx = outCanvas.getContext("2d");
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    // Fill canvas neutral backdrop matching root/canvas/page so outside-artboard padding never bleeds dark black on light themes.
    const root = findBackdropRoot(targetEl);
    let rootBg = root ? getComputedStyle(root).backgroundColor : "";
    if (!rootBg || rootBg === "rgba(0, 0, 0, 0)" || rootBg === "transparent") {
      const stage = root?.closest?.(".bd-canvas") || document.body;
      rootBg = stage ? getComputedStyle(stage).backgroundColor : "";
    }
    ctx.fillStyle = rootBg && rootBg !== "rgba(0, 0, 0, 0)" && rootBg !== "transparent" ? rootBg : "#08090e";
    ctx.fillRect(0, 0, capW, capH);

    // Map screen pixel space -> targetEl's padded local canvas coordinates
    ctx.translate(capW * 0.5, capH * 0.5);
    ctx.scale(texScale / zoom, texScale / zoom);
    if (back) ctx.transform(back.a, back.b, back.c, back.d, 0, 0);
    ctx.translate(-cx, -cy);

    // Generous screen-space culling AABB covering rotated + padded capture bounds
    const diag = Math.hypot(totalW, totalH) * 0.55 * zoom * (glassTurn ? Math.max(1, Math.hypot(glassTurn.c, glassTurn.d)) : 1);
    const cull = { left: cx - diag, right: cx + diag, top: cy - diag, bottom: cy + diag };
    let hasLiveShader = false;

    // Fast cached live-shader repaint plan: when a single shader canvas sits behind glass with no
    // blended/complex layers after it, live ticks just blit that shader + optional static overlay
    // with zero DOM walks, zero getComputedStyle, and zero getBoundingClientRect calls.
    const shaderCanvases = [];
    const shaderGens = [];
    const csCache = new WeakMap();
    const getCs = (el) => {
      let c = csCache.get(el);
      if (!c) {
        c = getComputedStyle(el);
        csCache.set(el, c);
      }
      return c;
    };
    let fastShader = null;
    let fastFailed = false;
    let overCanvas = null;
    let overCtx = null;
    let baseCanvas = null;
    let drawCtx = ctx;

    const clipStack = [];
    const turnBy = (c, t) => t && c.transform(t.a, t.b, t.c, t.d, t.e, t.f);
    const clipTo = (c, { box, cs, zoom: z, turn }) => {
      turnBy(c, turn);
      roundRectPath(c, box.left, box.top, box.width, box.height, cs, z);
      c.clip();
      turnBy(c, undo(turn));
    };
    const ensureOverCtx = () => {
      if (overCtx) return overCtx;
      overCanvas = document.createElement("canvas");
      overCanvas.width = capW;
      overCanvas.height = capH;
      overCtx = overCanvas.getContext("2d");
      overCtx.setTransform(1, 0, 0, 1, 0, 0);
      overCtx.translate(capW * 0.5, capH * 0.5);
      overCtx.scale(texScale / zoom, texScale / zoom);
      if (back) overCtx.transform(back.a, back.b, back.c, back.d, 0, 0);
      overCtx.translate(-cx, -cy);
      for (let i = 0; i < clipStack.length; i++) {
        clipTo(overCtx, clipStack[i]);
      }
      return overCtx;
    };

    // Precompute ancestor chain of targetEl once so contains-checks stay O(1) during backdrop walk.
    const ancestorsOfTarget = new Set();
    for (let p = targetEl.parentElement; p; p = p.parentElement) ancestorsOfTarget.add(p);

    const walk = (node, outer) => {
      if (node === targetEl) return true;
      if (node.nodeType !== 1) return false;
      const tag = node.tagName;
      if (tag === "SCRIPT" || tag === "STYLE" || tag === "DEFS" || node.dataset?.glassRim === "1") return false;
      const cs = getCs(node);
      if (cs.display === "none" || cs.visibility === "hidden") return false;
      const op = parseFloat(cs.opacity);
      if (op <= 0.001) return false;

      const nr = node.getBoundingClientRect();
      const containsTarget = ancestorsOfTarget.has(node);
      const overlaps = nr.width > 0 && nr.height > 0 && nr.right >= cull.left && nr.left <= cull.right && nr.bottom >= cull.top && nr.top <= cull.bottom;
      const isWorldChild = node.parentElement?.classList?.contains("bd-world");
      if (!containsTarget && !overlaps && (isWorldChild || cs.overflow === "hidden" || cs.overflow === "clip" || tag === "IMG" || tag === "CANVAS" || tag === "svg" || tag === "SVG" || tag === "VIDEO")) {
        return false;
      }

      const own = ownTransform(cs);
      const m = own ? outer.multiply(own) : outer;
      const placed = boxOf(node, cs, nr, m);
      const { box, turn, zoom: z } = placed;
      if (turn && !undo(turn)) return false; // edge-on: there's nothing of it to see

      const activeCtx = drawCtx;
      activeCtx.save();
      if (op < 0.999) activeCtx.globalAlpha *= op;
      const hasBlend = cs.mixBlendMode && cs.mixBlendMode !== "normal";
      if (hasBlend) {
        if (fastShader) fastFailed = true;
        try { activeCtx.globalCompositeOperation = cs.mixBlendMode; } catch {}
      }
      /** Paint in the layer's own upright box, cut to its corners. */
      const inBox = (paint, cut = true) => {
        activeCtx.save();
        turnBy(activeCtx, turn);
        if (cut) {
          roundRectPath(activeCtx, box.left, box.top, box.width, box.height, cs, z);
          activeCtx.clip();
        }
        try { paint(); } catch {}
        activeCtx.restore();
      };

      // Paint node's own box (solid fill + CSS gradients / background-image)
      const bgCol = cs.backgroundColor;
      const bgImg = cs.backgroundImage;
      const hasFill = (bgCol && bgCol !== "rgba(0, 0, 0, 0)" && bgCol !== "transparent") || (bgImg && bgImg !== "none");
      if (overlaps && hasFill && (cs.webkitBackgroundClip || cs.backgroundClip) === "text") {
        inBox(() => paintGradientWords(activeCtx, node, box, cs, z, cull, onAssetLoad, turn), false);
      } else if (overlaps && hasFill) {
        inBox(() => {
          if (bgCol && bgCol !== "rgba(0, 0, 0, 0)" && bgCol !== "transparent") {
            activeCtx.fillStyle = bgCol;
            activeCtx.fillRect(box.left, box.top, box.width, box.height);
          }
          if (bgImg && bgImg !== "none") {
            const layers = splitTopLevel(bgImg, ",");
            for (let i = layers.length - 1; i >= 0; i--) paintBgLayer(activeCtx, layers[i], box.left, box.top, box.width, box.height, cs, onAssetLoad, i, z);
          }
        });
      }
      if (overlaps) inBox(() => paintBorders(activeCtx, box, cs, z), false);

      // Paint replaced media elements: <canvas> (all 24 WebGL Shaders & lower Glass layers!), <img>, <video>, <svg>
      if (overlaps && tag === "CANVAS") {
        if (node.width > 0 && node.height > 0) {
          const isShader = node.dataset?.shaderState !== undefined || node.dataset?.layer !== undefined;
          if (isShader) {
            shaderCanvases.push(node);
            shaderGens.push(node.dataset?.shaderGen || "");
            if (node.dataset?.shaderState === "playing") hasLiveShader = true;
            if (!regionOpts?.skipFastShader && !fastFailed && !fastShader && !hasBlend && !glassTurn && !turn && op >= 0.999 && node.parentElement?.contains(targetEl)) {
              const s = texScale / zoom;
              const dx = capW * 0.5 + (nr.left - cx) * s;
              const dy = capH * 0.5 + (nr.top - cy) * s;
              const dw = nr.width * s;
              const dh = nr.height * s;
              const coversAll = dx <= 0.5 && dy <= 0.5 && dx + dw >= capW - 0.5 && dy + dh >= capH - 0.5;
              if (!coversAll) {
                baseCanvas = document.createElement("canvas");
                baseCanvas.width = capW;
                baseCanvas.height = capH;
                baseCanvas.getContext("2d").drawImage(outCanvas, 0, 0);
              }
              fastShader = { canvas: node, dx, dy, dw, dh, coversAll, baseCanvas };
            } else {
              fastFailed = true;
            }
          } else if (fastShader) {
            fastFailed = true;
          }
          inBox(() => activeCtx.drawImage(node, box.left, box.top, box.width, box.height));
          if (fastShader && !fastFailed && isShader) {
            drawCtx = ensureOverCtx();
          }
        }
        activeCtx.restore();
        return false;
      }
      if (overlaps && tag === "IMG") {
        if (node.complete && node.naturalWidth > 0) inBox(() => drawFittedImage(activeCtx, node, box.left, box.top, box.width, box.height, cs, z));
        else if (onAssetLoad) node.addEventListener("load", onAssetLoad, { once: true });
        activeCtx.restore();
        return false;
      }
      if (overlaps && tag === "VIDEO") {
        if (node.readyState >= 2) {
          if (fastShader) fastFailed = true;
          inBox(() => drawFittedImage(activeCtx, node, box.left, box.top, box.width, box.height, cs, z));
        }
        activeCtx.restore();
        return false;
      }
      if (overlaps && tag === "svg") {
        const pic = pictureOfSvg(node, cs, box.width / z, box.height / z);
        const svgImg = loadCachedImage(`svg:${pic.markup}`, `data:image/svg+xml;charset=utf-8,${encodeURIComponent(pic.markup)}`, onAssetLoad);
        const far = pic.room * z;
        if (svgImg) inBox(() => activeCtx.drawImage(svgImg, box.left - far, box.top - far, box.width + far * 2, box.height + far * 2), false);
        activeCtx.restore();
        return false;
      }

      // Clip children if overflow is hidden/clip
      const clipped = overlaps && (cs.overflow === "hidden" || cs.overflow === "clip" || cs.overflowX === "hidden");
      if (clipped) {
        activeCtx.save();
        clipTo(activeCtx, { box, cs, zoom: z, turn });
        if (activeCtx === ctx) clipStack.push({ box, cs, zoom: z, turn });
      }

      // Walk children in CSS stacking order (read inline zIndex directly instead of eager getComputedStyle on every sibling).
      const kids = [];
      let anyNonZeroZ = false;
      for (let i = 0; i < node.childNodes.length; i++) {
        const ch = node.childNodes[i];
        if (ch.nodeType === 3) {
          kids.push({ ch, z: 0, order: i });
        } else if (ch.nodeType === 1) {
          const inlineZ = ch.style?.zIndex;
          const z = inlineZ && inlineZ !== "auto" ? parseInt(inlineZ, 10) || 0 : 0;
          if (z !== 0) anyNonZeroZ = true;
          kids.push({ ch, z, order: i });
        }
      }
      if (anyNonZeroZ) kids.sort((a, b) => a.z - b.z || a.order - b.order);

      let found = false;
      for (const item of kids) {
        if (item.ch.nodeType === 3) {
          if (overlaps) {
            const words = drawCtx;
            words.save();
            turnBy(words, turn);
            paintTextNode(words, item.ch, cs, z, cull, "", turn);
            words.restore();
          }
        } else {
          if (walk(item.ch, m)) {
            found = true;
            break;
          }
        }
      }

      if (clipped) {
        activeCtx.restore();
        if (activeCtx === ctx && clipStack.length) clipStack.pop();
      }

      activeCtx.restore();
      return found;
    };

    if (root) walk(root, root.parentElement ? ancestorMatrix(root.parentElement) : new DOMMatrix());
    if (overCanvas) {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(overCanvas, 0, 0);
      ctx.restore();
    }
    const shaderPlan = fastShader && !fastFailed ? { ...fastShader, overCanvas } : null;
    return { ok: true, hasLiveShader, zoom, shaderCanvases, shaderGens, shaderPlan, root };
  }

  // -------------------------------------------------------------------------------------------
  // Active WebGL Liquid Glass registry (paint-order refresh, live shader ticker, board edits)

  const runtimeOpts = {
    zoom: () => 1,
  };
  function configure(o) {
    if (o && typeof o === "object") Object.assign(runtimeOpts, o);
  }

  const glassHandles = new Set();
  let glassRaf = 0;
  let glassTickRaf = 0;
  let lastLiveTick = 0;
  let sortedCache = null;

  function invalidateGlassOrder() {
    sortedCache = null;
  }

  function compareDomOrder(a, b) {
    if (a.el === b.el) return 0;
    const pos = a.el.compareDocumentPosition(b.el);
    return pos & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
  }

  function orderedGlassHandles() {
    if (!sortedCache) {
      sortedCache = [...glassHandles].filter((h) => h.el.isConnected).sort(compareDomOrder);
    } else if (sortedCache.some((h) => !h.el.isConnected)) {
      sortedCache = sortedCache.filter((h) => h.el.isConnected);
    }
    return sortedCache;
  }

  function flushGlassBatch(forceCapture = false) {
    glassRaf = 0;
    const list = orderedGlassHandles();
    let anyLive = false;
    for (const h of list) {
      h.renderGlass(forceCapture);
      if (h.hasLiveShader) anyLive = true;
    }
    if (anyLive) ensureGlassLiveTick();
  }

  function scheduleGlassRefresh(forceCapture = false) {
    if (!glassHandles.size) return;
    if (forceCapture) {
      for (const h of glassHandles) h.markBackdropDirty();
    }
    if (!glassRaf && typeof requestAnimationFrame === "function") {
      glassRaf = requestAnimationFrame(() => flushGlassBatch(false));
    }
  }

  function refreshGlassForRoots(rootEls) {
    if (!glassHandles.size || !rootEls?.length) return;
    let dirty = false;
    for (const h of orderedGlassHandles()) {
      if (!h.el.isConnected) continue;
      const r = h.backdropRoot || findBackdropRoot(h.el);
      if (r && rootEls.includes(r)) {
        h.markBackdropDirty();
        dirty = true;
      }
    }
    if (dirty && !glassRaf && typeof requestAnimationFrame === "function") {
      glassRaf = requestAnimationFrame(() => flushGlassBatch(false));
    }
  }

  // -------------------------------------------------------------------------------------------
  // Real-time 60-120fps sliding backdrop atlas while dragging a Liquid Glass layer (zero DOM walk,
  // zero blur recomputation per frame!) + scoped live refresh for stationary glass over dragged layers.

  let dragSession = null;

  function disposeAtlasEntry(entry) {
    if (!entry?.atlas) return;
    const Gctx = gGL;
    if (Gctx && !Gctx.gl.isContextLost()) {
      if (entry.atlas.texBlur && entry.atlas.texBlur !== entry.atlas.texSharp) Gctx.gl.deleteTexture(entry.atlas.texBlur);
      if (entry.atlas.texSharp) Gctx.gl.deleteTexture(entry.atlas.texSharp);
    }
    entry.atlas = null;
  }

  function buildHandleAtlas(h) {
    const info = h.getDragInfo?.();
    if (!info || !info.glCanvas || !info.fx) return null;
    const { el, geom, pad, fx, tint, glCanvas } = info;
    const root = findBackdropRoot(el);
    if (!root) return null;
    const er = el.getBoundingClientRect();
    const isWorldRoot = root.classList?.contains("bd-world");
    const rr = isWorldRoot ? null : root.getBoundingClientRect();
    if (!er.width || !er.height || (!isWorldRoot && (!rr.width || !rr.height))) return null;
    const { zoom, turn } = splitMatrix(ancestorMatrix(el));
    const back = undo(turn) || new DOMMatrix();
    const erCx = er.left + er.width * 0.5;
    const erCy = er.top + er.height * 0.5;
    const margin = pad + 48;
    const rootW = isWorldRoot ? 1600 : rr.width / zoom + margin * 2;
    const rootH = isWorldRoot ? 1400 : rr.height / zoom + margin * 2;
    // Cap atlas window to keep crisp pixel density on giant tall landing pages; seamlessly re-centers if dragged past edge.
    // A drawn shape seen from close by gets a smaller window, so what's in it stays as sharp as it is at rest.
    const near = geom.shape ? Math.max(1, zoom / 1.4) : 1;
    const mostW = 1800 / near;
    const mostH = 1600 / near;
    const aW = Math.max(geom.W + pad * 2 + 128, Math.min(rootW, mostW));
    const aH = Math.max(geom.H + pad * 2 + 128, Math.min(rootH, mostH));
    const aCx = !isWorldRoot && rootW <= mostW ? rr.left + rr.width * 0.5 : erCx;
    const aCy = !isWorldRoot && rootH <= mostH ? rr.top + rr.height * 0.5 : erCy;

    const atlasCanvas = document.createElement("canvas");
    const cap = captureBackdrop(el, geom, pad, atlasCanvas, null, {
      cx: aCx,
      cy: aCy,
      totalW: aW,
      totalH: aH,
      maxDim: geom.shape ? 2048 : 1536,
      skipFastShader: false,
    });
    if (!cap.ok) return null;
    const textures = buildAtlasTextures(atlasCanvas, aW, fx);
    if (!textures) return null;

    const dxW = (erCx - aCx) / zoom;
    const dyW = (erCy - aCy) / zoom;
    const dxL = back.a * dxW + back.c * dyW;
    const dyL = back.b * dxW + back.d * dyW;
    return {
      atlasCanvas,
      texSharp: textures.texSharp,
      texBlur: textures.texBlur,
      aw: textures.aw,
      ah: textures.ah,
      bw: textures.bw,
      bh: textures.bh,
      aW,
      aH,
      baseOriginX: aW * 0.5 + dxL - geom.W * 0.5,
      baseOriginY: aH * 0.5 + dyL - geom.H * 0.5,
      zoom,
      back,
      geom,
      pad,
      fx,
      tint,
      glCanvas,
      originWdx: 0,
      originWdy: 0,
      shaderCanvases: cap.shaderCanvases || null,
      shaderGens: cap.shaderGens ? cap.shaderGens.slice() : null,
      shaderPlan: cap.shaderPlan || null,
      hasLiveShader: Boolean(cap.hasLiveShader),
    };
  }

  function dragContainerHasOwnPaintBefore(containerEl, glassEl) {
    if (!containerEl || containerEl === glassEl) return false;
    const cs = getComputedStyle(containerEl);
    const bgCol = cs.backgroundColor;
    const bgImg = cs.backgroundImage;
    if ((bgCol && bgCol !== "rgba(0, 0, 0, 0)" && bgCol !== "transparent") || (bgImg && bgImg !== "none")) return true;
    const walker = document.createTreeWalker(containerEl, NodeFilter.SHOW_ELEMENT);
    let cur = walker.nextNode();
    while (cur && cur !== glassEl) {
      if (cur.contains(glassEl)) {
        const ccs = getComputedStyle(cur);
        if ((ccs.backgroundColor && ccs.backgroundColor !== "rgba(0, 0, 0, 0)" && ccs.backgroundColor !== "transparent") || (ccs.backgroundImage && ccs.backgroundImage !== "none")) return true;
      } else {
        return true;
      }
      cur = walker.nextNode();
    }
    return false;
  }

  function rectsOverlap(a, b) {
    return a.right >= b.left && a.left <= b.right && a.bottom >= b.top && a.top <= b.bottom;
  }

  function beginDrag(draggedEls) {
    endDrag(false);
    if (!glassHandles.size || !draggedEls?.length) return false;
    const els = draggedEls.filter((e) => e && e.isConnected);
    if (!els.length) return false;
    const list = orderedGlassHandles();
    const moving = [];
    const under = [];
    const dragRects = els.map((e) => {
      const r = e.getBoundingClientRect();
      return { el: e, left: r.left, top: r.top, right: r.right, bottom: r.bottom };
    });

    for (const h of list) {
      if (!h.el.isConnected) continue;
      const root = h.backdropRoot || findBackdropRoot(h.el);
      if (!root) continue;
      // Dragging the entire root artboard keeps everything inside fixed relative to its glass.
      if (els.some((d) => d === root || d.contains(root))) continue;
      const holder = els.find((d) => d === h.el || d.contains(h.el));
      if (holder) {
        const compound = holder !== h.el && dragContainerHasOwnPaintBefore(holder, h.el);
        const multiEarlier = els.some((d) => d !== holder && (d.compareDocumentPosition(h.el) & Node.DOCUMENT_POSITION_FOLLOWING));
        const atlas = !compound && !multiEarlier ? buildHandleAtlas(h) : null;
        moving.push({ h, atlas, touched: false, fallback: !atlas });
        continue;
      }
      // Stationary glass sitting on the same root AFTER at least one dragged element in DOM order.
      const relevant = els.filter((d) => root.contains(d) && (d.compareDocumentPosition(h.el) & Node.DOCUMENT_POSITION_FOLLOWING));
      if (relevant.length) {
        const hr = h.el.getBoundingClientRect();
        const padPx = Math.max(24, Math.min(hr.width, hr.height) * 0.45);
        under.push({
          h,
          padRect: { left: hr.left - padPx, top: hr.top - padPx, right: hr.right + padPx, bottom: hr.bottom + padPx },
          wasOver: false,
          touched: false,
        });
      }
    }
    if (!moving.length && !under.length) return false;
    // Measure initial overlap so dragging a layer *out* from under stationary glass updates it too.
    for (const u of under) {
      u.wasOver = dragRects.some((r) => rectsOverlap(r, u.padRect));
    }
    dragSession = { els, startRects: dragRects, moving, under, lastWdx: 0, lastWdy: 0, zoom: runtimeOpts.zoom ? Math.max(0.01, Number(runtimeOpts.zoom()) || 1) : 1 };
    if (moving.some((m) => m.atlas?.hasLiveShader || m.h.hasLiveShader)) ensureGlassLiveTick();
    return true;
  }

  /**
   * Re-stamp a live animated shader frame into an active drag atlas without walking the DOM.
   * Returns 0 if unchanged, 1 if atlas updated in place, or -1 if live shaders changed without a
   * single-shader fast plan (caller drops the stale atlas and falls back to live renderGlass).
   */
  function syncAtlasLiveShaders(m) {
    const a = m?.atlas;
    if (!a || !a.shaderCanvases?.length) return 0;
    let changed = false;
    for (let i = 0; i < a.shaderCanvases.length; i++) {
      const sc = a.shaderCanvases[i];
      if (!sc.isConnected || (sc.dataset?.shaderGen || "") !== a.shaderGens[i]) {
        changed = true;
        break;
      }
    }
    if (!changed) return 0;
    if (a.shaderPlan && a.shaderPlan.canvas.isConnected && a.shaderPlan.canvas.width > 0 && a.shaderPlan.canvas.height > 0) {
      const actx = getCtx2d(a.atlasCanvas);
      actx.setTransform(1, 0, 0, 1, 0, 0);
      if (!a.shaderPlan.coversAll && a.shaderPlan.baseCanvas) {
        actx.drawImage(a.shaderPlan.baseCanvas, 0, 0);
      }
      try {
        drawCroppedCanvas(actx, a.shaderPlan.canvas, a.shaderPlan.dx, a.shaderPlan.dy, a.shaderPlan.dw, a.shaderPlan.dh, a.atlasCanvas.width, a.atlasCanvas.height);
      } catch {}
      if (a.shaderPlan.overCanvas) actx.drawImage(a.shaderPlan.overCanvas, 0, 0);
      const nextTex = buildAtlasTextures(a.atlasCanvas, a.aW, a.fx, a);
      if (nextTex) {
        const Gctx = gGL;
        if (Gctx && !Gctx.gl.isContextLost()) {
          if (a.texBlur && a.texBlur !== a.texSharp && a.texBlur !== nextTex.texBlur) Gctx.gl.deleteTexture(a.texBlur);
          if (a.texSharp && a.texSharp !== nextTex.texSharp) Gctx.gl.deleteTexture(a.texSharp);
        }
        a.texSharp = nextTex.texSharp;
        a.texBlur = nextTex.texBlur;
        a.aw = nextTex.aw;
        a.ah = nextTex.ah;
        a.bw = nextTex.bw;
        a.bh = nextTex.bh;
      }
      for (let i = 0; i < a.shaderCanvases.length; i++) a.shaderGens[i] = a.shaderCanvases[i].dataset?.shaderGen || "";
      return 1;
    }
    return -1;
  }

  /** Where the glass now is in its drag picture, after moving this far on the board. */
  function atlasOrigin(a, worldDx, worldDy, zoom) {
    const dx = ((worldDx - a.originWdx) * zoom) / a.zoom;
    const dy = ((worldDy - a.originWdy) * zoom) / a.zoom;
    return [a.baseOriginX + a.back.a * dx + a.back.c * dy, a.baseOriginY + a.back.b * dx + a.back.d * dy];
  }

  function updateDrag(worldDx, worldDy) {
    if (!dragSession) return;
    dragSession.lastWdx = worldDx;
    dragSession.lastWdy = worldDy;
    const Gctx = ensureGlassGL();
    const { moving, under, startRects, zoom } = dragSession;
    // 1. Update dragged glass layers via O(1) GPU sliding atlas UV offset (zero DOM walks!).
    for (let i = 0; i < moving.length; i++) {
      const m = moving[i];
      if (!m.h.el.isConnected) continue;
      m.touched = true;
      if (m.atlas && Gctx) {
        const sync = syncAtlasLiveShaders(m);
        if (sync < 0) {
          disposeAtlasEntry(m);
          m.fallback = true;
        }
      }
      if (m.atlas && Gctx) {
        const a = m.atlas;
        const [ox, oy] = atlasOrigin(a, worldDx, worldDy, zoom);
        const marginOk = ox >= a.pad * 0.5 && oy >= a.pad * 0.5 && ox + a.geom.W + a.pad * 0.5 <= a.aW && oy + a.geom.H + a.pad * 0.5 <= a.aH;
        if (marginOk) {
          drawGlassPass(Gctx, a.glCanvas, a.texBlur, a.texSharp, a.geom, a.pad, a.fx, a.tint, a.zoom, ox, oy, a.aW, a.aH, a.aw, a.ah, null, 0);
          continue;
        }
        // Dragged past a capped atlas window on a huge artboard: recenter once at the new position.
        disposeAtlasEntry(m);
        const rebuilt = buildHandleAtlas(m.h);
        if (rebuilt) {
          rebuilt.originWdx = worldDx;
          rebuilt.originWdy = worldDy;
          m.atlas = rebuilt;
          drawGlassPass(Gctx, rebuilt.glCanvas, rebuilt.texBlur, rebuilt.texSharp, rebuilt.geom, rebuilt.pad, rebuilt.fx, rebuilt.tint, rebuilt.zoom, rebuilt.baseOriginX, rebuilt.baseOriginY, rebuilt.aW, rebuilt.aH, rebuilt.aw, rebuilt.ah, null, 0);
          continue;
        }
      }
      m.h.renderGlass(true);
    }
    // 2. Refresh stationary glass sitting *on top of* dragged layers strictly when overlapping.
    if (under.length) {
      const sdx = worldDx * zoom;
      const sdy = worldDy * zoom;
      for (let i = 0; i < under.length; i++) {
        const u = under[i];
        if (!u.h.el.isConnected) continue;
        let isOver = false;
        for (let j = 0; j < startRects.length; j++) {
          const sr = startRects[j];
          if (sr.right + sdx >= u.padRect.left && sr.left + sdx <= u.padRect.right && sr.bottom + sdy >= u.padRect.top && sr.top + sdy <= u.padRect.bottom) {
            isOver = true;
            break;
          }
        }
        if (isOver || u.wasOver) {
          u.h.renderGlass(true);
          u.touched = true;
        }
        u.wasOver = isOver;
      }
    }
  }

  function endDrag(refreshTouched = true) {
    if (!dragSession) return;
    const s = dragSession;
    dragSession = null;
    let dirty = false;
    for (const m of s.moving) {
      disposeAtlasEntry(m);
      if (refreshTouched && m.touched && m.h.el.isConnected) {
        m.h.markBackdropDirty();
        dirty = true;
      }
    }
    for (const u of s.under) {
      if (refreshTouched && u.touched && u.h.el.isConnected) {
        u.h.markBackdropDirty();
        dirty = true;
      }
    }
    if (dirty && !glassRaf && typeof requestAnimationFrame === "function") {
      glassRaf = requestAnimationFrame(() => flushGlassBatch(false));
    }
  }

  function onZoomSettled(z) {
    if (!glassHandles.size || !Number.isFinite(z) || z <= 0) return;
    const vw = G.innerWidth || 2000;
    const vh = G.innerHeight || 2000;
    let queued = false;
    for (const h of orderedGlassHandles()) {
      if (!h.needsZoomSharpen(z)) continue;
      const r = h.el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0 || r.right <= 0 || r.bottom <= 0 || r.left >= vw || r.top >= vh) continue;
      h.markBackdropDirty();
      queued = true;
    }
    if (queued) scheduleGlassRefresh(false);
  }

  function onShaderFirstDraw(shaderCanvas) {
    if (!shaderCanvas || !glassHandles.size) return;
    let dirty = false;
    for (const h of glassHandles) {
      if (!h.el.isConnected) continue;
      const r = h.backdropRoot || findBackdropRoot(h.el);
      if (r && r.contains(shaderCanvas)) {
        h.markBackdropDirty();
        dirty = true;
      }
    }
    if (dirty) scheduleGlassRefresh(false);
  }

  let glassOffscreenTimer = 0;
  function ensureGlassLiveTick() {
    if (glassTickRaf || glassOffscreenTimer || !glassHandles.size || typeof requestAnimationFrame !== "function") return;
    const tick = (now) => {
      glassTickRaf = 0;
      const list = orderedGlassHandles();
      const liveList = list.filter((h) => h.hasLiveShader || dragSession?.moving?.some((m) => m.h === h && m.atlas?.hasLiveShader));
      if (!liveList.length) return;

      // Full 30fps live glass sync — matched directly to BoardShaders' 30fps cadence.
      // Never freezes during pan, zoom, or drag; skips zero-cost when a shader frame didn't change.
      if (now - lastLiveTick < 32) {
        glassTickRaf = requestAnimationFrame(tick);
        return;
      }
      lastLiveTick = now;

      const vw = G.innerWidth || 2000;
      const vh = G.innerHeight || 2000;
      let anyVisible = false;
      for (let i = 0; i < liveList.length; i++) {
        const h = liveList[i];
        // If this glass layer is actively dragged with a sliding atlas, update its live shader inside
        // the atlas at its current cursor position so refraction and shader motion both stay live.
        const dragEntry = dragSession?.moving?.find((m) => m.h === h);
        if (dragEntry) {
          anyVisible = true;
          if (dragEntry.atlas) {
            const sync = syncAtlasLiveShaders(dragEntry);
            if (sync > 0) {
              const Gctx = ensureGlassGL();
              const a = dragEntry.atlas;
              const [ox, oy] = atlasOrigin(a, dragSession.lastWdx, dragSession.lastWdy, dragSession.zoom);
              if (Gctx) drawGlassPass(Gctx, a.glCanvas, a.texBlur, a.texSharp, a.geom, a.pad, a.fx, a.tint, a.zoom, ox, oy, a.aW, a.aH, a.aw, a.ah, null, 0);
            } else if (sync < 0) {
              disposeAtlasEntry(dragEntry);
              dragEntry.fallback = true;
              h.renderGlass(true);
            }
          } else if (h.shaderFrameChanged()) {
            h.renderGlass(true);
          }
          continue;
        }
        const r = h.el.getBoundingClientRect();
        const vis = r.width > 0 && r.height > 0 && r.right > 0 && r.bottom > 0 && r.left < vw && r.top < vh;
        if (!vis) continue;
        anyVisible = true;
        if (!h.shaderFrameChanged()) continue;
        h.renderGlassLive();
      }

      if (anyVisible && glassHandles.size) {
        glassTickRaf = requestAnimationFrame(tick);
      } else if (glassHandles.size) {
        // Off-screen glass over a live shader: pause RAF and check calmly until panned back into view.
        glassOffscreenTimer = setTimeout(() => {
          glassOffscreenTimer = 0;
          ensureGlassLiveTick();
        }, 400);
      }
    };
    glassTickRaf = requestAnimationFrame(tick);
  }

  // -------------------------------------------------------------------------------------------
  // Handle lifecycle: attach to an element, track resize / corner-radius / params, clean up on unmount

  const handles = new WeakMap();
  let ro = null;

  function ensureRo() {
    if (ro || typeof ResizeObserver === "undefined") return ro;
    ro = new ResizeObserver((entries) => {
      for (const e of entries) {
        const h = handles.get(e.target);
        if (!h) continue;
        const w = Math.round(e.contentRect?.width ?? 0);
        const hh = Math.round(e.contentRect?.height ?? 0);
        const key = `${w}x${hh}`;
        if (h.lastRoSize === key) continue;
        h.lastRoSize = key;
        h.refresh(false, true);
      }
    });
    return ro;
  }

  const filterByXml = new Map();
  const filterXmlById = new Map();
  function removeFilterNode(id) {
    if (!id) return;
    const n = (filterCounts.get(id) || 1) - 1;
    if (n <= 0) {
      filterCounts.delete(id);
      const xml = filterXmlById.get(id);
      if (xml) {
        filterByXml.delete(xml);
        filterXmlById.delete(id);
      }
      document.getElementById(id)?.remove();
    } else {
      filterCounts.set(id, n);
    }
  }

  function mountFilter(xml, prevId) {
    const existingId = filterByXml.get(xml);
    if (existingId) {
      if (existingId === prevId) return existingId;
      if (prevId) removeFilterNode(prevId);
      filterCounts.set(existingId, (filterCounts.get(existingId) || 0) + 1);
      return existingId;
    }
    const defs = ensureDefs();
    if (prevId) removeFilterNode(prevId);
    const id = `bd-fx-${++serial}`;
    const full = xml.replace("__ID__", id);
    const wrap = document.createElementNS(NS, "svg");
    wrap.innerHTML = full;
    const f = wrap.firstElementChild;
    if (f) {
      defs.appendChild(f);
      filterCounts.set(id, 1);
      filterByXml.set(xml, id);
      filterXmlById.set(id, xml);
      return id;
    }
    return null;
  }

  let interactiveGlassCount = 0;
  function recountInteractiveGlass() {
    let n = 0;
    for (const h of glassHandles) {
      if (h.el.isConnected && !h.el.closest?.(".bd-canvas")) n++;
    }
    interactiveGlassCount = n;
  }

  // Subtle cursor-leaning specular light in Preview, Play Mode, shared links & HTML exports
  // (never interferes with design-mode Light Pad on `.bd-canvas`, and stays 0 until real pointer movement
  // so headless exports stay 100% deterministic).
  const cursorState = {
    x: 0,
    y: 0,
    mix: 0,
    active: false,
    hooked: false,
    raf: 0,
    dirFor(el) {
      if (!interactiveGlassCount || !this.active || this.mix <= 0.002 || el.closest?.(".bd-canvas")) return null;
      const r = el.getBoundingClientRect();
      const dx = this.x - (r.left + r.width * 0.5);
      const dy = this.y - (r.top + r.height * 0.5);
      const d = Math.hypot(dx, dy);
      return d > 1 ? [dx / d, dy / d] : null;
    },
  };

  function ensureCursorLightHook() {
    if (cursorState.hooked || typeof G.addEventListener !== "function") return;
    cursorState.hooked = true;
    const schedule = () => {
      if (cursorState.raf || !interactiveGlassCount) return;
      cursorState.raf = requestAnimationFrame(() => {
        cursorState.raf = 0;
        if (!interactiveGlassCount) return;
        const target = cursorState.active ? 1 : 0;
        cursorState.mix += (target - cursorState.mix) * 0.28;
        if (Math.abs(target - cursorState.mix) < 0.01) cursorState.mix = target;
        const vw = G.innerWidth || 2000;
        const vh = G.innerHeight || 2000;
        let anyInteractive = false;
        for (const h of orderedGlassHandles()) {
          if (!h.el.isConnected || h.el.closest?.(".bd-canvas")) continue;
          const r = h.el.getBoundingClientRect();
          if (r.right > 0 && r.bottom > 0 && r.left < vw && r.top < vh) {
            anyInteractive = true;
            h.relightGlass?.();
          }
        }
        if (anyInteractive && cursorState.mix !== target) schedule();
      });
    };
    G.addEventListener("pointermove", (e) => {
      if (!interactiveGlassCount) return;
      cursorState.x = e.clientX;
      cursorState.y = e.clientY;
      cursorState.active = true;
      schedule();
    }, { passive: true });
    document.documentElement?.addEventListener("pointerleave", () => {
      if (!interactiveGlassCount || !cursorState.active) return;
      cursorState.active = false;
      schedule();
    }, { passive: true });
  }

  function attach(el, effects, opts = {}) {
    if (!el) return { update() {}, detach() {} };
    const existing = handles.get(el);
    if (existing) {
      existing.update(effects, opts);
      return existing;
    }
    let curEffects = [];
    let curOpts = opts;
    let behindId = null;
    let layerId = null;
    let specCanvas = null;
    let glCanvas = null;
    let backdropCanvas = null;
    let backdropDirty = true;
    let glGlassFx = null;
    let glActive = false;
    let savedIso = "";
    let savedBoxShadow = "";
    let savedHasUserShadow = false;
    let appliedBoxShadow = false;
    let hiddenSvg = null;
    let savedSvgVis = "";
    let lastShapeKey = "";
    let lastShapeAt = 0;
    let coarseUntil = 0;
    let refineTimer = 0;
    let lastBehindKey = "";
    let lastLayerKey = "";
    let lastSpecKey = "";
    let lastGlKey = "";
    let lastFxRef = null;
    let lastStyleHint = "";
    let lastPosHint = "";
    let lastTokenKey = "";
    let lastGeom = null;

    function clearSpec() {
      if (specCanvas) {
        specCanvas.remove();
        specCanvas = null;
      }
      lastSpecKey = "";
    }

    function restoreHiddenSvg() {
      if (hiddenSvg) {
        hiddenSvg.style.visibility = savedSvgVis;
        hiddenSvg = null;
        savedSvgVis = "";
      }
    }

    function clearGL() {
      if (glCanvas) {
        glCanvas.remove();
        glCanvas = null;
      }
      restoreHiddenSvg();
      delete el.dataset.glassText;
      if (appliedBoxShadow) {
        el.style.boxShadow = savedBoxShadow;
        appliedBoxShadow = false;
      }
      if (glActive) {
        glActive = false;
        glassHandles.delete(h);
        recountInteractiveGlass();
        invalidateGlassOrder();
        el.style.isolation = savedIso;
      }
      clearTimeout(refineTimer);
      lastShapeKey = "";
      shaderPlan = null;
      shaderCanvases = null;
      shaderGens = null;
      glGlassFx = null;
      lastGlKey = "";
    }

    function glassElevationCss(geom, fx) {
      const s = clamp(Number(fx?.shadow ?? 55) / 100, 0, 1);
      if (s <= 0.01 || !geom) return { box: "", drop: "" };
      // A shape's shadow fits its strokes, not the box around them.
      if (geom.shape) {
        const t = clamp(geom.shape.field.half, 2, 60);
        const far = `0 ${(0.5 + t * 0.22 * s).toFixed(1)}px ${(1.5 + t * 0.45 * s).toFixed(1)}px rgba(0, 0, 0, ${(0.18 * s).toFixed(3)})`;
        return { box: "", drop: `drop-shadow(${far}) drop-shadow(0 0.5px 1px rgba(0, 0, 0, ${(0.08 * s).toFixed(3)}))` };
      }
      const minDim = Math.min(geom.W || 100, geom.H || 100);
      const isCard = minDim > 90;
      const a1 = (isCard ? 0.16 : 0.22) * s;
      const a2 = (isCard ? 0.11 : 0.14) * s;
      const a3 = 0.08 * s;
      const box = isCard
        ? `0 ${Math.round(14 * s)}px ${Math.round(32 * s)}px rgba(0, 0, 0, ${a1.toFixed(3)}), 0 ${Math.round(24 * s)}px ${Math.round(52 * s)}px rgba(0, 0, 0, ${a2.toFixed(3)}), 0 2px 6px rgba(0, 0, 0, ${a3.toFixed(3)})`
        : `0 ${Math.round(8 * s)}px ${Math.round(20 * s)}px rgba(0, 0, 0, ${a1.toFixed(3)}), 0 ${Math.round(2 * s)}px ${Math.round(6 * s)}px rgba(0, 0, 0, ${a2.toFixed(3)})`;
      const drop = `drop-shadow(0 ${Math.round((isCard ? 12 : 7) * s)}px ${Math.round((isCard ? 22 : 13) * s)}px rgba(0, 0, 0, ${(a1 * 1.15).toFixed(3)})) drop-shadow(0 2px 5px rgba(0, 0, 0, ${a2.toFixed(3)}))`;
      return { box, drop };
    }

    function applyCss() {
      const baseBack = curOpts.baseBackdropFilter || "";
      const baseLayer = curOpts.baseFilter || "";
      const baseShadow = curOpts.baseBoxShadow !== undefined ? curOpts.baseBoxShadow : savedHasUserShadow ? savedBoxShadow : "";
      const nextBack = behindId ? `url(#${behindId})${baseBack ? ` ${baseBack}` : ""}` : baseBack;
      const isSvgShape = Boolean(glActive && lastGeom?.outline);
      const elev = glActive && glGlassFx ? glassElevationCss(lastGeom, glGlassFx) : { box: "", drop: "" };
      let nextLayer = layerId ? `url(#${layerId})${baseLayer ? ` ${baseLayer}` : ""}` : baseLayer;
      if (isSvgShape && elev.drop) nextLayer = nextLayer ? `${nextLayer} ${elev.drop}` : elev.drop;
      if (el.style.backdropFilter !== nextBack) {
        el.style.backdropFilter = nextBack;
        el.style.webkitBackdropFilter = nextBack;
      }
      if (el.style.filter !== nextLayer) el.style.filter = nextLayer;
      if (glActive && !isSvgShape && elev.box) {
        const combined = baseShadow ? `${baseShadow}, ${elev.box}` : elev.box;
        if (el.style.boxShadow !== combined) el.style.boxShadow = combined;
        appliedBoxShadow = true;
      } else if (appliedBoxShadow) {
        el.style.boxShadow = baseShadow;
        appliedBoxShadow = false;
      }
    }

    function filterSig(list) {
      return list.map((e) => {
        if (e.type !== "glass") return e;
        const { lightAngle: _a, lightIntensity: _i, ...rest } = e;
        return rest;
      });
    }

    function specSig(fx) {
      if (!fx) return "";
      if (fx.type === "glass") return `g:${fx.lightAngle ?? -60}:${fx.lightIntensity ?? 80}:${fx.depth ?? 65}:${fx.splay ?? 0}`;
      if (fx.type === "pattern-refraction") return `p:${fx.pattern || "lenticular"}:${fx.strength ?? 55}:${fx.scale ?? 12}:${fx.angle ?? 45}`;
      return "";
    }

    let lastZoom = 1;
    let lastPad = 24;
    let lastTint = null;
    let shaderPlan = null;
    let shaderCanvases = null;
    let shaderGens = null;

    function shaderFrameChanged() {
      if (!shaderCanvases || !shaderCanvases.length) return false;
      for (let i = 0; i < shaderCanvases.length; i++) {
        const sc = shaderCanvases[i];
        if (!sc.isConnected) return true;
        if ((sc.dataset?.shaderGen || "") !== shaderGens[i]) return true;
      }
      return false;
    }

    function renderGlassLive() {
      if (!glActive || !glGlassFx || !el.isConnected) return;
      if (shaderPlan && shaderPlan.canvas.isConnected && shaderPlan.canvas.width > 0 && shaderPlan.canvas.height > 0 && backdropCanvas && lastGeom && lastTint) {
        // Full-resolution cached shader plan with exact sub-rect cropping (zero DOM walk, zero quality loss).
        const bctx = getCtx2d(backdropCanvas);
        bctx.setTransform(1, 0, 0, 1, 0, 0);
        if (!shaderPlan.coversAll && shaderPlan.baseCanvas) {
          bctx.drawImage(shaderPlan.baseCanvas, 0, 0);
        }
        try {
          drawCroppedCanvas(bctx, shaderPlan.canvas, shaderPlan.dx, shaderPlan.dy, shaderPlan.dw, shaderPlan.dh, backdropCanvas.width, backdropCanvas.height);
        } catch {}
        if (shaderPlan.overCanvas) {
          bctx.drawImage(shaderPlan.overCanvas, 0, 0);
        }
        for (let i = 0; i < shaderCanvases.length; i++) {
          shaderGens[i] = shaderCanvases[i].dataset?.shaderGen || "";
        }
        h.hasLiveShader = shaderCanvases.some((sc) => sc.dataset?.shaderState === "playing");
        renderGlassWebGL(glCanvas, backdropCanvas, lastGeom, lastPad, glGlassFx, lastTint, lastZoom, cursorState.dirFor(el), cursorState.mix);
        return;
      }
      backdropDirty = true;
      renderGlass(false);
    }

    function relightGlass() {
      if (!glActive || !glGlassFx || !el.isConnected || !glCanvas || !backdropCanvas || !backdropCanvas.width || !lastGeom || !lastTint) return;
      renderGlassWebGL(glCanvas, backdropCanvas, lastGeom, lastPad, glGlassFx, lastTint, lastZoom, cursorState.dirFor(el), cursorState.mix);
    }

    function resolveHostTint(geom) {
      if (geom?.outline) {
        // Plain shapes are clear glass, except in Tinted, which takes the colour as it is. A see-through one is
        // tinted by as much as it's filled.
        const fill = geom.outline.fillColor;
        if (!fill || (isPlain(fill) && glassStyleCode(glGlassFx) !== 2)) return parseColor(CLEAR, el);
        const c = parseColor(fill, el);
        return geom.shapeMode === 2 ? [c[0], c[1], c[2], c[3] * SOLID] : c;
      }
      return parseColor(getComputedStyle(el).backgroundColor || "rgba(0,0,0,0)", el);
    }

    function needsZoomSharpen(z) {
      if (!glActive || !lastGeom || !glCanvas) return false;
      const [wantW, wantH] = glassPixels(lastGeom, z);
      return wantW > glCanvas.width * 1.12 || wantH > glCanvas.height * 1.12;
    }

    /**
     * The geometry of glass that follows a drawing's outline: the layer's box, and room for what reaches past
     * it. While a shape keeps changing (its points are dragged, its box is resized) it's drawn from a coarser
     * map, and again from the full one when it rests.
     */
    /** What was last drawn, when this is the same shape at the same size. */
    function sameShape(geom) {
      return lastGeom?.shape && geom.outline?.key === lastGeom.outline?.key && geom.boxW === lastGeom.boxW && geom.boxH === lastGeom.boxH ? lastGeom : geom;
    }

    function shapedGeom(geom) {
      const { outline } = geom;
      const entry = outline.load();
      if (!entry.ready && !entry.failed) {
        entry.waiters.push(() => {
          if (!glActive) return;
          renderGlass(false);
          applyCss();
        });
        return null;
      }
      const now = performance.now();
      if (outline.key !== lastShapeKey) {
        coarseUntil = lastShapeKey && now - lastShapeAt < 400 ? now + 200 : 0;
        lastShapeKey = outline.key;
        lastShapeAt = now;
      }
      const field = shapeField(entry, now < coarseUntil ? 60_000 : FIELD_POINTS, 2 * splitMatrix(ancestorMatrix(el)).zoom);
      clearTimeout(refineTimer);
      if (field && field.budget < FIELD_POINTS) refineTimer = setTimeout(() => glActive && el.isConnected && renderGlass(false), 240);
      const m = field?.margin ?? 0;
      return { ...geom, W: geom.boxW + m * 2, H: geom.boxH + m * 2, shape: field ? entry : null, margin: m, empty: !field };
    }

    function renderGlass(forceCapture = false, geomArg = null) {
      if (!glActive || !glGlassFx || !el.isConnected) return;
      let geom = geomArg || readGeom(el, glGlassFx);
      if (geom.shapeMode === 2 && !geom.shape) {
        geom = shapedGeom(geom);
        if (!geom) return; // its picture is loading: the layer stays as it was till then
      }
      if (lastGeom?.W !== geom.W || lastGeom?.H !== geom.H) backdropDirty = true;
      lastGeom = geom;
      h.lastRoSize = `${Math.round(geom.boxW)}x${Math.round(geom.boxH)}`;
      const pad = clamp(Math.round(Math.min(geom.W, geom.H) * 0.42), 28, 104);
      lastPad = pad;
      if (!glCanvas || !glCanvas.isConnected) {
        glCanvas = el.querySelector(":scope > canvas[data-glass-gl]");
        if (!glCanvas) {
          glCanvas = document.createElement("canvas");
          glCanvas.dataset.glassGl = "1";
          glCanvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;border-radius:inherit;corner-shape:inherit;pointer-events:none;z-index:-1;display:block";
          const pos = getComputedStyle(el).position;
          if (pos === "static") el.style.position = "relative";
          el.prepend(glCanvas);
        }
      }
      // A vector's own flat drawing steps aside while its glass is drawn.
      const room = geom.margin ?? 0;
      const inset = room ? `${-room}px` : "0px";
      if (glCanvas.style.inset !== inset) {
        glCanvas.style.inset = inset;
        glCanvas.style.width = glCanvas.style.height = room ? `calc(100% + ${room * 2}px)` : "100%";
      }
      if (geom.outline?.svg) {
        if (hiddenSvg && hiddenSvg !== geom.outline.svg) restoreHiddenSvg();
        if (!hiddenSvg) {
          hiddenSvg = geom.outline.svg;
          savedSvgVis = hiddenSvg.style.visibility;
        }
        if (hiddenSvg.style.visibility !== "hidden") hiddenSvg.style.visibility = "hidden";
        glCanvas.style.borderRadius = geom.shapeMode === 1 ? "50%" : "0";
        glCanvas.style.cornerShape = "round";
        glCanvas.style.display = geom.empty ? "none" : "block";
      } else {
        restoreHiddenSvg();
        if (geom.shape) el.dataset.glassText = geom.outline.gradient ? "clip" : "1";
        else delete el.dataset.glassText;
        glCanvas.style.display = geom.empty ? "none" : "block";
        if (glCanvas.style.borderRadius !== "inherit") glCanvas.style.borderRadius = "inherit";
        if (glCanvas.style.cornerShape !== "inherit") glCanvas.style.cornerShape = "inherit";
      }

      if (!backdropCanvas) backdropCanvas = document.createElement("canvas");
      const needCapture = forceCapture || backdropDirty || !backdropCanvas.width;
      if (needCapture) {
        backdropDirty = false;
        const cap = captureBackdrop(el, geom, pad, backdropCanvas, () => {
          backdropDirty = true;
          shaderPlan = null;
          scheduleGlassRefresh(false);
        });
        if (!cap.ok) return;
        lastZoom = cap.zoom || 1;
        shaderCanvases = cap.shaderCanvases || null;
        shaderGens = cap.shaderGens || null;
        shaderPlan = cap.shaderPlan || null;
        h.backdropRoot = cap.root || null;
        h.hasLiveShader = cap.hasLiveShader;
        if (cap.hasLiveShader) ensureGlassLiveTick();
      }
      lastTint = resolveHostTint(geom);
      renderGlassWebGL(glCanvas, backdropCanvas, geom, pad, glGlassFx, lastTint, lastZoom, cursorState.dirFor(el), cursorState.mix);
    }

    function refresh(force = false, fromResize = false) {
      if (!el.isConnected) return;
      // Glass in the shape of words or a drawing needs WebGL2: without it they're drawn as they are.
      const shaped = (e) => e.type === "glass" && e.target !== "layer" && (wantsLetters(e) || onlySvgOf(el));
      const active = (curEffects || []).filter((e) => e && !e.disabled && (!shaped(e) || ensureGlassGL()?.isGL2));
      if (!active.length) {
        if (behindId) (removeFilterNode(behindId), (behindId = null));
        if (layerId) (removeFilterNode(layerId), (layerId = null));
        clearSpec();
        clearGL();
        lastBehindKey = "";
        lastLayerKey = "";
        lastGeom = null;
        applyCss();
        return;
      }
      const geom = !fromResize && !force && lastGeom && curOpts.styleHint && curOpts.styleHint === lastStyleHint && !active.some(wantsLetters) ? lastGeom : sameShape(readGeom(el, active.find(wantsLetters)));
      lastGeom = geom;
      const geomKey = `${Math.round(geom.boxW)}x${Math.round(geom.boxH)}:${Math.round(geom.rTL)},${Math.round(geom.rTR)},${Math.round(geom.rBR)},${Math.round(geom.rBL)}:${Math.round((geom.cornerPow || 2) * 100)}`;
      const behind = active.filter((e) => e.target === "behind" || (e.type === "glass" && e.target !== "layer"));
      const layer = active.filter((e) => !behind.includes(e));

      // Use true 32-bit float WebGL2 Liquid Glass whenever `glass` is the behind optical effect and WebGL is available!
      const pureGlass = behind.length === 1 && behind[0].type === "glass" ? behind[0] : null;
      const useGL = Boolean(pureGlass && ensureGlassGL());

      if (useGL) {
        if (behindId) (removeFilterNode(behindId), (behindId = null), (lastBehindKey = ""));
        clearSpec();
        if (!glActive) {
          savedIso = el.style.isolation;
          savedBoxShadow = el.style.boxShadow;
          const computedShadow = getComputedStyle(el).boxShadow;
          savedHasUserShadow = Boolean(computedShadow && computedShadow !== "none");
          el.style.isolation = "isolate";
          glActive = true;
          glassHandles.add(h);
          recountInteractiveGlass();
          invalidateGlassOrder();
          backdropDirty = true;
          if (interactiveGlassCount > 0) ensureCursorLightHook();
        }
        glGlassFx = pureGlass;
        const glKey = `${geomKey}:${JSON.stringify(pureGlass)}:${curOpts.tokenKey || ""}:${curOpts.posHint || ""}:${geom.outline?.key || ""}`;
        if (force || fromResize) backdropDirty = true;
        if (force || fromResize || glKey !== lastGlKey || (glCanvas && !glCanvas.isConnected)) {
          lastGlKey = glKey;
          renderGlass(false, geom);
        }
      } else {
        clearGL();
        const behindKey = behind.length ? `${geomKey}:${JSON.stringify(filterSig(behind))}:${curOpts.tokenKey || ""}` : "";
        if (force || behindKey !== lastBehindKey) {
          lastBehindKey = behindKey;
          if (behind.length) {
            const xml = buildFilterXml(behind, geom, el, "__ID__");
            behindId = mountFilter(xml, behindId);
          } else if (behindId) {
            removeFilterNode(behindId);
            behindId = null;
          }
        }
        const specFx = behind.find((e) => e.type === "glass" || e.type === "pattern-refraction");
        const sKey = specFx ? `${geomKey}:${specSig(specFx)}` : "";
        if (specFx) {
          if (!specCanvas || !specCanvas.isConnected) {
            specCanvas = el.querySelector(":scope > canvas[data-glass-rim]");
            if (!specCanvas) {
              specCanvas = document.createElement("canvas");
              specCanvas.dataset.glassRim = "1";
              specCanvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;border-radius:inherit;corner-shape:inherit;pointer-events:none;z-index:2;mix-blend-mode:screen";
              const pos = getComputedStyle(el).position;
              if (pos === "static") el.style.position = "relative";
              el.appendChild(specCanvas);
            }
            lastSpecKey = "";
          }
          if (force || sKey !== lastSpecKey) {
            lastSpecKey = sKey;
            drawGlassSpecular(specCanvas, geom, specFx);
          }
        } else {
          clearSpec();
        }
      }

      const layerKey = layer.length ? `${geomKey}:${JSON.stringify(layer)}:${curOpts.tokenKey || ""}` : "";
      if (force || layerKey !== lastLayerKey) {
        lastLayerKey = layerKey;
        if (layer.length) {
          const xml = buildFilterXml(layer, geom, el, "__ID__");
          layerId = mountFilter(xml, layerId);
        } else if (layerId) {
          removeFilterNode(layerId);
          layerId = null;
        }
      }

      applyCss();
    }

    const h = {
      el,
      isGlass: () => glActive,
      hasLiveShader: false,
      backdropRoot: null,
      markBackdropDirty() {
        backdropDirty = true;
        shaderPlan = null;
      },
      shaderFrameChanged,
      needsZoomSharpen,
      renderGlassLive,
      renderGlass,
      relightGlass,
      getDragInfo() {
        if (!glActive || !glGlassFx || !el.isConnected) return null;
        const geom = lastGeom || readGeom(el, glGlassFx);
        const pad = lastPad || clamp(Math.round(Math.min(geom.W, geom.H) * 0.42), 28, 104);
        const tint = lastTint || resolveHostTint(geom);
        if (!glCanvas || !glCanvas.isConnected) renderGlass(false);
        return glCanvas ? { el, geom, pad, fx: glGlassFx, tint, glCanvas } : null;
      },
      refresh: () => refresh(false, true),
      update(nextEffects, nextOpts) {
        const prevFx = lastFxRef;
        const prevHint = lastStyleHint;
        const prevPos = lastPosHint;
        const prevTok = lastTokenKey;
        curEffects = Array.isArray(nextEffects) ? nextEffects : [];
        if (nextOpts) curOpts = nextOpts;
        const nextHint = curOpts.styleHint || "";
        const nextPos = curOpts.posHint || "";
        const nextTok = curOpts.tokenKey || "";
        if (prevPos !== nextPos || prevHint !== nextHint) backdropDirty = true;
        // O(1) fast path when nothing changed (e.g. canvas pan/zoom): zero DOM reads!
        // Also confirm any mounted overlay canvases weren't wiped by a text innerHTML update.
        const overlaysIntact = (!glCanvas || glCanvas.isConnected) && (!specCanvas || specCanvas.isConnected);
        if (prevFx === nextEffects && nextHint && prevHint === nextHint && prevPos === nextPos && prevTok === nextTok && lastGeom && el.isConnected && overlaysIntact) {
          applyCss();
          return;
        }
        lastFxRef = nextEffects;
        lastStyleHint = nextHint;
        lastPosHint = nextPos;
        lastTokenKey = nextTok;
        refresh(false, false);
      },
      detach() {
        ro?.unobserve(el);
        handles.delete(el);
        if (behindId) (removeFilterNode(behindId), (behindId = null));
        if (layerId) (removeFilterNode(layerId), (layerId = null));
        clearSpec();
        clearGL();
        el.style.backdropFilter = curOpts.baseBackdropFilter || "";
        el.style.webkitBackdropFilter = curOpts.baseBackdropFilter || "";
        el.style.filter = curOpts.baseFilter || "";
      },
    };
    handles.set(el, h);
    ensureRo()?.observe(el);
    h.update(effects, opts);
    return h;
  }

  /** Scan a document/container for `[data-effects]` or `[data-glass]` elements (Preview, exports, Copy as HTML). */
  function scan(root = document) {
    for (const el of Array.from(root.querySelectorAll("[data-effects], [data-glass]"))) {
      let list = [];
      if (el.dataset.glass !== undefined && el.dataset.glass !== "false") {
        try {
          const p = el.dataset.glass && el.dataset.glass !== "true" ? JSON.parse(el.dataset.glass) : {};
          list.push({ type: "glass", target: "behind", lightAngle: -60, lightIntensity: 80, refraction: 80, depth: 65, dispersion: 50, frost: 6, splay: 0, ...p });
        } catch {}
      }
      if (el.dataset.effects) {
        try {
          const parsed = JSON.parse(el.dataset.effects);
          if (Array.isArray(parsed)) list = list.concat(parsed);
        } catch {}
      }
      if (list.length) {
        attach(el, list, { baseBackdropFilter: el.style.backdropFilter || "", baseFilter: el.style.filter || "" });
      }
    }
  }

  function auto() {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => scan(document), { once: true });
    else scan(document);
  }

  async function ready() {
    scan(document);
    try {
      if (document.fonts && document.fonts.ready) await document.fonts.ready;
      fontsLoaded++;
    } catch {}
    // First pass triggers any lazy SVG / background-image loads, then await them & paint back-to-front!
    flushGlassBatch(true);
    if (pendingAssetDecodes.size) {
      await Promise.race([Promise.all([...pendingAssetDecodes]), new Promise((r) => setTimeout(r, 1500))]);
      flushGlassBatch(true);
    }
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  }

  G.BoardEffects = {
    attach,
    scan,
    auto,
    ready,
    configure,
    hasGlass: () => glassHandles.size > 0,
    isGlassEl: (el) => Boolean(el && handles.get(el)?.isGlass?.()),
    onZoomSettled,
    onShaderFirstDraw,
    beginDrag,
    updateDrag,
    endDrag,
    refreshGlassForRoots,
    refreshGlass: () => scheduleGlassRefresh(true),
  };
})();
