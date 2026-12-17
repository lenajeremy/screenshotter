/**
 * What runs inside a website being brought onto a board: it reads the page as it is drawn (every
 * element's final styles, after the site's own CSS and scripts) and returns it as a tree of plain
 * elements with inline styles, which a board takes as layers. It's a string, so nothing a bundler
 * adds to functions follows it into the page.
 *
 * What it keeps: the layout (flex, grid, block, positions), every box's paint (fills, gradients,
 * borders, radii, shadows, filters, transforms, masks), the words with their type, pictures,
 * vectors (with their styles written onto them), videos, ::before/::after, and fixed headers where
 * they sit at the top. Sizes become pixels at the width it was read at; a box that only fits its
 * content keeps no height. What it can't keep as layers (a <canvas>, an iframe, a form control's
 * native look) is marked for a picture of itself.
 */
/**
 * Before the page is read: down the page and back, so pictures that wait to be scrolled to load and
 * reveal-once animations play. Then, for what's still hidden below the first screen (animations that
 * play backwards when scrolled up, ones tied to the scroll), a slower pass that waits at each step
 * until things stop moving and keeps how each looks when it's in view. A pinned section is kept at
 * one moment as a whole (the one showing the most), so states that take turns never overlap. The
 * chosen looks are left in window.__ssSettled for SNAPSHOT to apply at the top.
 */
export const SETTLE = String.raw`(async function (opts) {
  var css = document.createElement("style");
  css.textContent = "html, body { scroll-behavior: auto !important; }";
  (document.head || document.documentElement).appendChild(css);
  var vh = innerHeight, vw = innerWidth, cap = opts.maxHeight || 16000;
  var wait = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var lenis = window.lenis || window.__lenis;
  function findScroller() {
    var rootH = Math.max(document.documentElement.scrollHeight, document.body ? document.body.scrollHeight : 0);
    if (rootH > vh + 40 || !document.body) return null;
    var best = null, bestH = vh + 80;
    var els = document.body.getElementsByTagName("*");
    for (var i = 0; i < els.length && i < 6000; i++) {
      var el = els[i];
      if (el.scrollHeight <= el.clientHeight + 80) continue;
      var cs = getComputedStyle(el);
      if (cs.overflowY !== "auto" && cs.overflowY !== "scroll") continue;
      var r = el.getBoundingClientRect();
      if (r.width >= vw * 0.85 && r.height >= vh * 0.85 && el.scrollHeight > bestH) { best = el; bestH = el.scrollHeight; }
    }
    return best;
  }
  var scroller = findScroller();
  var scrollPos = function () { return scroller ? scroller.scrollTop : window.scrollY; };
  var go = function (y) {
    if (scroller) scroller.scrollTop = y;
    window.scrollTo({ top: y, left: 0, behavior: "instant" });
    if (lenis && typeof lenis.scrollTo === "function") { try { lenis.scrollTo(y, { immediate: true, force: true }); } catch (e) {} }
  };
  var docH = function () { return Math.min(Math.max(scroller ? scroller.scrollHeight : 0, document.documentElement.scrollHeight, document.body ? document.body.scrollHeight : 0), cap); };
  async function toTop() { for (var i = 0, still = 0; i < 40 && still < 4; i++) { go(0); await wait(100); still = scrollPos() === 0 ? still + 1 : 0; } }
  var moved = false;
  for (var y = 0; y < docH(); y += vh * 0.75) { go(y); await wait(140); if (scrollPos() > 0) moved = true; }
  go(docH()); await wait(300);
  await toTop(); await wait(400);
  window.__ssSettled = []; window.__ssScrolled = moved;
  if (!moved || !document.body) return { scrolled: moved, groups: 0 };

  function inside(r, b) {
    var w = Math.max(0, Math.min(r.right, b.right) - Math.max(r.left, b.left)), h = Math.max(0, Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top));
    return r.width * r.height > 0 ? (w * h) / (r.width * r.height) : 0;
  }
  var screen = { left: 0, right: vw, top: -1e9, bottom: 1e9 };
  function look(el) { var cs = getComputedStyle(el); return { opacity: cs.opacity, visibility: cs.visibility, transform: cs.transform, translate: cs.translate, scale: cs.scale, rotate: cs.rotate, filter: cs.filter }; }
  function score(el, st, clipped) {
    if (st.visibility === "hidden") return 0;
    var r = el.getBoundingClientRect(), s = parseFloat(st.opacity) * inside(r, screen);
    if (clipped && el.parentElement) s *= inside(r, el.parentElement.getBoundingClientRect());
    return s;
  }
  // The pinned section an element is in, if any: a sticky box, or what GSAP pins in its spacer.
  function pinOf(el) {
    for (var a = el.parentElement; a && a !== document.body; a = a.parentElement) {
      if (getComputedStyle(a).position === "sticky") return a;
      if (a.parentElement && a.parentElement.classList.contains("pin-spacer")) return a;
    }
    return null;
  }
  var SVG_NS = "http://www.w3.org/2000/svg";
  var all = document.body.getElementsByTagName("*"), groups = [], byPin = new Map();
  for (var i = 0; i < all.length && i < 25000; i++) {
    var el = all[i];
    if (el.namespaceURI === SVG_NS && el.tagName.toLowerCase() !== "svg") continue;
    var cs = getComputedStyle(el);
    if (cs.display === "none" || cs.position === "fixed") continue;
    var r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    // Seen at the top already (the first screen): kept as it is there.
    if (r.top < vh * 0.75) continue;
    var faded = parseFloat(cs.opacity) < 0.98 || cs.visibility === "hidden", clipped = false;
    // Words that slide up into view from behind their line's edge (a mask reveal). Only upwards: what
    // slides sideways is a marquee or a carousel, whose parts take turns.
    if (!faded && cs.transform !== "none" && el.parentElement && getComputedStyle(el.parentElement).overflow !== "visible") {
      var mt = new DOMMatrixReadOnly(cs.transform);
      clipped = Math.abs(mt.f) > Math.abs(mt.e) && inside(r, el.parentElement.getBoundingClientRect()) < 0.5;
    }
    if (!faded && !clipped) continue;
    var pin = pinOf(el);
    if (pin) {
      if (byPin.has(pin)) continue;
      // The whole section at one moment: every part of it, shown or not.
      var parts = [], inner = pin.getElementsByTagName("*");
      for (var j = 0; j < inner.length && parts.length < 500; j++) if (!(inner[j].namespaceURI === SVG_NS && inner[j].tagName.toLowerCase() !== "svg")) parts.push({ el: inner[j], clipped: false });
      var g = { root: pin, parts: parts, pinned: true };
      byPin.set(pin, g); groups.push(g);
      continue;
    }
    // One of several that take turns in the same place (slides, tabs): left as it is.
    var sibs = el.parentElement ? el.parentElement.children : [], alt = false;
    for (var k = 0; k < sibs.length && !alt; k++) {
      var sb = sibs[k];
      if (sb === el) continue;
      var scs = getComputedStyle(sb);
      if (scs.display === "none" || parseFloat(scs.opacity) < 0.5 || scs.visibility === "hidden") continue;
      if (inside(r, sb.getBoundingClientRect()) > 0.5) alt = true;
    }
    if (alt) continue;
    groups.push({ root: el, parts: [{ el: el, clipped: clipped }], pinned: false });
  }
  if (!groups.length) return { scrolled: true, groups: 0 };
  groups.forEach(function (g) { g.top = 0; g.parts.forEach(function (p) { g.top += score(p.el, look(p.el), p.clipped); }); g.best = null; g.last = null; });

  var spent = 0, budget = opts.budget || 9000, end = docH();
  for (var y2 = vh * 0.4; y2 <= end + vh * 0.6; y2 += vh * 0.6) {
    go(y2); await wait(160);
    for (var round = 0; round < 7; round++) {
      var moving = false, any = false;
      for (var gi = 0; gi < groups.length; gi++) {
        var g2 = groups[gi], rr = g2.root.getBoundingClientRect();
        if (rr.bottom < vh * 0.08 || rr.top > vh * 0.92) continue;
        any = true;
        var looks = [], total = 0, key = "", shown = [], clean = true;
        for (var pi = 0; pi < g2.parts.length; pi++) {
          var lk = look(g2.parts[pi].el), sc = score(g2.parts[pi].el, lk, g2.parts[pi].clipped), op = parseFloat(lk.opacity);
          looks.push(lk);
          total += sc;
          shown.push(sc >= 0.5);
          if (op > 0.1 && op < 0.9) clean = false;
          key += lk.opacity + lk.transform + lk.translate + lk.scale + lk.rotate + lk.filter + lk.visibility;
        }
        if (g2.last !== null && g2.last !== key) moving = true;
        if (g2.last === null) moving = true;
        g2.last = key;
        // A pinned section's moments are taken once the step has settled (below), never halfway through a fade.
        if (g2.pinned) g2.pending = { total: total, looks: looks, key: key, shown: shown, clean: clean };
        else if (!g2.best || total > g2.best.total + 0.02 * g2.parts.length) g2.best = { total: total, looks: looks };
      }
      if (!any || !moving || spent >= budget) break;
      await wait(180); spent += 180;
    }
    groups.forEach(function (g6) {
      if (!g6.pending) return;
      if (!g6.moments) g6.moments = [];
      if (!g6.moments.length || g6.moments[g6.moments.length - 1].key !== g6.pending.key) g6.moments.push(g6.pending);
      g6.pending = null;
    });
    groups.forEach(function (g3) { var b = g3.root.getBoundingClientRect(); if (b.bottom < vh * 0.08 || b.top > vh * 0.92) g3.last = null; });
    if (y2 > docH() + vh) break;
  }
  await toTop(); await wait(300);
  // A pinned section, at one moment with nothing caught halfway through a fade. When it builds up as
  // it's scrolled (what shows early still shows later), its fullest moment; when its parts take turns
  // (slides, a sequence), its first.
  groups.forEach(function (g5) {
    if (!g5.pinned || !g5.moments || !g5.moments.length) return;
    var pool = g5.moments.filter(function (m) { return m.clean; });
    if (!pool.length) pool = g5.moments;
    var full = pool[0];
    pool.forEach(function (m) { if (m.total > full.total + 0.01) full = m; });
    var first = pool[0];
    var builds = first.shown.every(function (v, i) { return !v || full.shown[i]; });
    g5.best = builds ? full : first;
  });
  groups.forEach(function (g4) {
    if (!g4.best || (!g4.pinned && g4.best.total < g4.top + 0.05)) return;
    for (var q = 0; q < g4.parts.length; q++) window.__ssSettled.push([g4.parts[q].el, g4.best.looks[q]]);
  });
  return { scrolled: true, groups: groups.length, settled: window.__ssSettled.length, waited: spent };
})`;

export const SNAPSHOT = String.raw`(function (opts) {
  // As each part looks when it's scrolled to (see SETTLE), with transitions that are halfway done finished.
  (window.__ssSettled || []).forEach(function (s) {
    var el = s[0], lk = s[1];
    if (!el.isConnected || !el.style) return;
    el.style.setProperty("transition", "none", "important");
    el.style.setProperty("opacity", lk.opacity, "important");
    el.style.setProperty("visibility", lk.visibility, "important");
    el.style.setProperty("transform", lk.transform, "important");
    ["translate", "scale", "rotate"].forEach(function (k) { if (lk[k] !== undefined) el.style.setProperty(k, lk[k], "important"); });
    el.style.setProperty("filter", lk.filter, "important");
  });
  try {
    document.getAnimations().forEach(function (a) {
      var t = a.effect && a.effect.getComputedTiming ? a.effect.getComputedTiming() : null;
      if (a.playState === "running" && t && typeof t.endTime === "number" && isFinite(t.endTime) && t.endTime < 6000) a.finish();
    });
  } catch (e) {}
  // A pinned section's runway (a tall box a sticky child scrolls through, GSAP's pin-spacer) is only
  // room for an animation to play in: it goes, and what follows moves up to meet the section.
  (function () {
    var els = document.body ? document.body.getElementsByTagName("*") : [], runways = [];
    for (var i = 0; i < els.length && i < 25000; i++) {
      var e = els[i], cl = e.classList;
      if (cl && (cl.contains("pin-spacer") || cl.contains("scrollmagic-pin-spacer"))) runways.push([e, true]);
      else if (getComputedStyle(e).position === "sticky" && e.parentElement && e.parentElement !== document.body) runways.push([e.parentElement, false]);
    }
    // A footer revealed from under the section before it (sticky, pulled up beneath it by a negative
    // margin, uncovered as the page scrolls on): it's shown whole, after that section. And an empty
    // ::before or ::after that only makes room to scroll through (a spacer as tall as the window).
    var hide = [];
    runways.forEach(function (rw, n) {
      if (rw[1]) return;
      ["before", "after"].forEach(function (which) {
        var pcs = getComputedStyle(rw[0], "::" + which);
        var empty = pcs.content === '""' || pcs.content === "''";
        var bare = /rgba\(0, 0, 0, 0\)|transparent/.test(pcs.backgroundColor) && pcs.backgroundImage === "none" && pcs.borderTopStyle === "none" && pcs.boxShadow === "none";
        if (empty && bare && parseFloat(pcs.height) > window.innerHeight * 0.3) {
          rw[0].setAttribute("data-ss-spacer", (rw[0].getAttribute("data-ss-spacer") || "") + which + " ");
          hide.push("[data-ss-spacer~=" + which + "]::" + which);
        }
      });
    });
    if (hide.length) {
      var sp = document.createElement("style");
      sp.textContent = hide.join(", ") + " { display: none !important; }";
      document.head.appendChild(sp);
    }
    runways.forEach(function (rw) {
      if (rw[1]) return;
      for (var k = 0; k < rw[0].children.length; k++) {
        var st = rw[0].children[k];
        if (getComputedStyle(st).position === "sticky" && parseFloat(getComputedStyle(st).marginTop) < 0) st.style.setProperty("margin-top", "0px", "important");
      }
    });
    runways.forEach(function (rw) {
      var p = rw[0], before = p.getBoundingClientRect().height, old = p.getAttribute("style");
      p.style.setProperty("height", "auto", "important");
      if (rw[1]) { p.style.setProperty("padding-top", "0px", "important"); p.style.setProperty("padding-bottom", "0px", "important"); }
      if (before - p.getBoundingClientRect().height < window.innerHeight * 0.3) { if (old === null) p.removeAttribute("style"); else p.setAttribute("style", old); }
    });
  })();

  // A box pulled up (or left) over what comes before it by a negative margin, with a background:
  // in the page's flow, words and inline boxes paint above every box's background, so what it
  // slides over still shows (Flutterwave's hero buttons, under the next section's white). On a
  // board each layer paints whole, in order: what it slides over is lifted to stay on top.
  (function () {
    if (!document.body) return;
    var all = document.body.getElementsByTagName("*");
    var INLINE_REPLACED = { IMG: 1, SVG: 1, svg: 1, VIDEO: 1, CANVAS: 1, INPUT: 1, BUTTON: 1, SELECT: 1, TEXTAREA: 1 };
    var hit = function (a, b) { return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom; };
    var paints = function (cs) { return (cs.backgroundColor && !/rgba\(.*,\s*0\)$|transparent/.test(cs.backgroundColor)) || cs.backgroundImage !== "none"; };
    var ownWords = function (el) { for (var c = el.firstChild; c; c = c.nextSibling) if (c.nodeType === 3 && c.textContent.trim()) return true; return false; };
    for (var i = 0; i < all.length && i < 25000; i++) {
      var e = all[i], ecs = getComputedStyle(e);
      if (ecs.position !== "static" || !(parseFloat(ecs.marginTop) < 0 || parseFloat(ecs.marginLeft) < 0) || !paints(ecs)) continue;
      var er = e.getBoundingClientRect();
      if (er.width < 1 || er.height < 1) continue;
      // What comes before it: its earlier siblings (and its parents' earlier siblings), and all inside them.
      for (var a = e, up = 0; a && a !== document.body && up < 4; a = a.parentElement, up++) {
        for (var sib = a.previousElementSibling; sib; sib = sib.previousElementSibling) {
          var list = [sib].concat([].slice.call(sib.getElementsByTagName("*"), 0, 3000));
          for (var k = 0; k < list.length; k++) {
            var c = list[k], ccs = getComputedStyle(c);
            if (ccs.position !== "static" || ccs.display === "none") continue;
            var inlineBox = ccs.display.indexOf("inline") === 0 || INLINE_REPLACED[c.tagName];
            // Words in a box with nothing painted of its own: only the words are content.
            var bareWords = !inlineBox && ownWords(c) && !paints(ccs) && ccs.borderTopStyle === "none";
            if ((inlineBox || bareWords) && hit(c.getBoundingClientRect(), er)) c.setAttribute("data-ss-lift", "");
          }
        }
      }
    }
  })();

  var MAX = opts.maxNodes || 6000;
  var CUT = opts.maxHeight || 16000;
  var VIEW_H = window.innerHeight;
  var W = document.documentElement.clientWidth;
  // Pages whose scroll lives inside a full-viewport inner wrapper (html/body locked to 100vh):
  // expand that wrapper when capturing fullPage so the whole page lays out instead of clipping at 1 viewport.
  if (opts.fullPage && document.body) {
    var rootH0 = Math.max(document.documentElement.scrollHeight, document.body.scrollHeight);
    if (rootH0 <= VIEW_H + 40) {
      var scBest = null, scBestH = VIEW_H + 80;
      var scEls = document.body.getElementsByTagName("*");
      for (var sci = 0; sci < scEls.length && sci < 6000; sci++) {
        var sce = scEls[sci];
        if (sce.scrollHeight <= sce.clientHeight + 80) continue;
        var sccs = getComputedStyle(sce);
        if (sccs.overflowY !== "auto" && sccs.overflowY !== "scroll") continue;
        var scr = sce.getBoundingClientRect();
        if (scr.width >= W * 0.85 && scr.height >= VIEW_H * 0.85 && sce.scrollHeight > scBestH) { scBest = sce; scBestH = sce.scrollHeight; }
      }
      if (scBest) {
        scBest.scrollTop = 0;
        for (var anc = scBest; anc && anc !== document.documentElement.parentElement; anc = anc.parentElement) {
          if (!anc.style) continue;
          anc.style.setProperty("height", "auto", "important");
          anc.style.setProperty("max-height", "none", "important");
          var acs = getComputedStyle(anc);
          if (acs.position === "fixed") {
            anc.style.setProperty("position", "relative", "important");
            anc.style.setProperty("inset", "auto", "important");
          }
          if (acs.overflowY === "auto" || acs.overflowY === "scroll" || acs.overflowY === "hidden") anc.style.setProperty("overflow-y", "visible", "important");
        }
      }
    }
  }
  var docH = Math.max(document.documentElement.scrollHeight, document.body ? document.body.scrollHeight : 0);
  var limitY = opts.fullPage ? Math.min(docH, CUT) : VIEW_H;
  var count = 0, warnings = [], shots = [], families = {}, cutOff = false;

  var INHERITED = ["color", "font-family", "font-size", "font-weight", "font-style", "font-stretch", "line-height", "letter-spacing", "word-spacing",
    "text-align", "text-transform", "text-indent", "white-space", "text-shadow", "font-variant-caps", "font-variant-numeric", "font-feature-settings",
    "font-variation-settings", "overflow-wrap", "word-break", "hyphens", "text-wrap-mode", "text-wrap-style", "list-style-type", "list-style-position", "direction",
    "-webkit-text-stroke-width", "-webkit-text-stroke-color", "-webkit-text-fill-color"];
  var BOX = ["display", "position", "top", "right", "bottom", "left", "z-index", "float", "clear", "box-sizing", "min-width", "max-width", "max-height",
    "margin-top", "margin-right", "margin-bottom", "margin-left", "padding-top", "padding-right", "padding-bottom", "padding-left",
    "border-top-width", "border-right-width", "border-bottom-width", "border-left-width", "border-top-style", "border-right-style", "border-bottom-style",
    "border-left-style", "border-top-color", "border-right-color", "border-bottom-color", "border-left-color",
    "border-top-left-radius", "border-top-right-radius", "border-bottom-right-radius", "border-bottom-left-radius",
    "background-color", "background-image", "background-size", "background-position", "background-repeat", "background-clip", "background-origin",
    "box-shadow", "opacity", "overflow-x", "overflow-y", "flex-direction", "flex-wrap", "justify-content", "align-items", "align-content", "align-self",
    "justify-items", "justify-self", "row-gap", "column-gap", "flex-grow", "flex-shrink", "flex-basis", "order",
    "grid-template-columns", "grid-template-rows", "grid-template-areas", "grid-auto-flow", "grid-auto-rows", "grid-auto-columns",
    "grid-column-start", "grid-column-end", "grid-row-start", "grid-row-end",
    "transform", "translate", "scale", "rotate", "transform-origin", "filter", "backdrop-filter", "mix-blend-mode", "isolation", "object-fit", "object-position", "aspect-ratio",
    "vertical-align", "text-decoration-line", "text-decoration-color", "text-decoration-style", "text-decoration-thickness", "text-underline-offset",
    "text-overflow", "clip-path", "mask-image", "-webkit-mask-image", "mask-size", "-webkit-mask-size", "mask-position", "-webkit-mask-position",
    "mask-repeat", "-webkit-mask-repeat", "mask-mode", "-webkit-mask-mode", "mask-composite", "-webkit-mask-composite", "outline-width", "outline-style", "outline-color", "outline-offset", "-webkit-line-clamp", "-webkit-box-orient",
    "border-collapse", "border-spacing", "column-count", "visibility"];
  var SVG_PROPS = ["fill", "fill-opacity", "fill-rule", "stroke", "stroke-width", "stroke-opacity", "stroke-linecap", "stroke-linejoin", "stroke-dasharray",
    "stroke-dashoffset", "stroke-miterlimit", "opacity", "stop-color", "stop-opacity", "font-family", "font-size", "font-weight", "text-anchor", "dominant-baseline", "visibility"];
  var SKIP = { SCRIPT: 1, STYLE: 1, NOSCRIPT: 1, TEMPLATE: 1, META: 1, LINK: 1, HEAD: 1, TITLE: 1, BASE: 1, SOURCE: 1, TRACK: 1, PARAM: 1, MAP: 1, AREA: 1, DATALIST: 1, OPTION: 1 };
  var PICTURED = { CANVAS: 1, IFRAME: 1, EMBED: 1, OBJECT: 1, METER: 1, PROGRESS: 1 };

  // The browser's own styles for each kind of element we write, from a clean page: what to leave out.
  var frame = document.createElement("iframe");
  frame.style.cssText = "position:absolute;left:-9999px;top:0;width:10px;height:10px;border:0;visibility:hidden";
  document.documentElement.appendChild(frame);
  var fdoc = frame.contentDocument;
  fdoc.open();
  fdoc.write("<!doctype html><html><head><style>*,*::before,*::after{box-sizing:border-box}img,video{display:block}</style></head><body></body></html>");
  fdoc.close();
  var defaults = {};
  function defaultsFor(tag) {
    if (defaults[tag]) return defaults[tag];
    var el = fdoc.createElement(tag);
    fdoc.body.appendChild(el);
    var cs = fdoc.defaultView.getComputedStyle(el), o = {};
    for (var i = 0; i < BOX.length; i++) o[BOX[i]] = cs.getPropertyValue(BOX[i]);
    for (var j = 0; j < INHERITED.length; j++) o[INHERITED[j]] = cs.getPropertyValue(INHERITED[j]);
    el.remove();
    return (defaults[tag] = o);
  }

  function px(v) { var n = parseFloat(v); return isFinite(n) ? n : 0; }
  function r1(n) { return Math.round(n * 100) / 100; }
  // Sizes round up: a box a hair narrower than its words would wrap them.
  function up(n) { return Math.ceil(n * 100 - 0.001) / 100; }
  var measured = 0;
  /** As wide as its content, with nothing setting its width: it can go without one, and fit its words whatever the type does. */
  function fitsContent(el, rect) {
    if (measured++ > 900) return false;
    var s = el.style, keep = [s.getPropertyValue("width"), s.getPropertyPriority("width"), s.getPropertyValue("max-width"), s.getPropertyPriority("max-width"), s.getPropertyValue("flex-basis"), s.getPropertyPriority("flex-basis")];
    s.setProperty("width", "max-content", "important");
    s.setProperty("max-width", "none", "important");
    s.setProperty("flex-basis", "auto", "important");
    var w = el.getBoundingClientRect().width;
    s.setProperty("width", keep[0], keep[1]);
    s.setProperty("max-width", keep[2], keep[3]);
    s.setProperty("flex-basis", keep[4], keep[5]);
    return Math.abs(w - rect.width) < 1;
  }
  function abs(u) { try { return new URL(u, document.baseURI).href; } catch (e) { return u; } }
  function inlineLevel(d) { return d.indexOf("inline") === 0 || d === "ruby" || d === "contents"; }
  function noteFamily(ff) { var first = (ff || "").split(",")[0].trim().replace(/^["']|["']$/g, ""); if (first) families[first.toLowerCase()] = first; }
  // "Mmx1Wq_navItem" is a nav item: bits with letters and digits mixed are a build's hashes, not names.
  function pretty(s) {
    var words = String(s).split(/[-_\s]+/).filter(function (w) { return w && !(/\d/.test(w) && /[a-z]/i.test(w)) && w.length < 24; });
    s = words.join(" ").replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase().trim();
    return s ? s.charAt(0).toUpperCase() + s.slice(1, 48) : "";
  }
  var NOISE = /^(css|sc|jsx|svelte|astro|framer|tw|chakra|mui|ant|v)-|__|--|[0-9]{3,}|^_|^(flex|grid|block|inline|hidden|relative|absolute|fixed|sticky|w-|h-|p[xytrbl]?-|m[xytrbl]?-|text-|bg-|items-|justify-|content-|self-|place-|gap-|rounded|border|shadow|font-|leading-|tracking-|max-|min-|overflow|z-|top-|left-|right-|bottom-|inset|space-|col-|row-|order-|opacity|transition|duration|ease|transform|translate|scale|rotate|cursor|select|pointer|container|mx-|my-|sm:|md:|lg:|xl:|2xl:|hover:|group|peer|dark:|sr-only|visible|invisible|truncate|uppercase|lowercase|capitalize|italic|underline|antialiased|isolate|object-|aspect-|fill-|stroke-|ring|outline|decoration|whitespace|break-|align-|list-|from-|via-|to-)/;
  var NAMES = { HEADER: "Header", NAV: "Navigation", MAIN: "Main", FOOTER: "Footer", SECTION: "Section", ARTICLE: "Article", ASIDE: "Aside", FORM: "Form",
    BUTTON: "Button", UL: "List", OL: "List", LI: "Item", A: "Link", FIGURE: "Figure", TABLE: "Table", BLOCKQUOTE: "Quote" };
  function nameOf(el) {
    var aria = el.getAttribute("aria-label");
    if (aria) return pretty(aria);
    if (el.tagName === "IMG") return el.alt ? "Image: " + el.alt.slice(0, 40) : "Image";
    var id = el.id && !/[0-9]{3,}|^[a-f0-9-]{10,}$|^:/i.test(el.id) ? el.id : "";
    var cls = "";
    for (var i = 0; i < el.classList.length; i++) { var c = el.classList[i]; if (c.length > 2 && c.length < 40 && !NOISE.test(c)) { cls = c; break; } }
    var base = NAMES[el.tagName] || "";
    var pid = id ? pretty(id) : "", pcls = cls ? pretty(cls) : "";
    if (pid) return pid;
    if (base && pcls && pcls.toLowerCase() !== base.toLowerCase()) return base + " · " + pcls;
    return base || pcls;
  }

  // Positioned holders, for fixed elements moved into the page: their top left in the document.
  function docRect(el) { var r = el.getBoundingClientRect(); return { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height }; }

  function hasAnyTransform(cs) {
    return cs.getPropertyValue("transform") !== "none" ||
      (cs.getPropertyValue("translate") && cs.getPropertyValue("translate") !== "none") ||
      (cs.getPropertyValue("scale") && cs.getPropertyValue("scale") !== "none") ||
      (cs.getPropertyValue("rotate") && cs.getPropertyValue("rotate") !== "none");
  }
  function hasScaleOrRotate(cs) {
    var tf = cs.getPropertyValue("transform");
    if (tf !== "none") {
      try {
        var mt = new DOMMatrixReadOnly(tf);
        if (Math.abs(mt.a - 1) > 1e-4 || Math.abs(mt.b) > 1e-4 || Math.abs(mt.c) > 1e-4 || Math.abs(mt.d - 1) > 1e-4) return true;
      } catch (e) {}
    }
    var sc = cs.getPropertyValue("scale");
    if (sc && sc !== "none" && sc !== "1") return true;
    var rot = cs.getPropertyValue("rotate");
    if (rot && rot !== "none" && rot !== "0deg") return true;
    return false;
  }

  function styleOf(el, cs, parentCs, tag, pseudo) {
    var d = defaultsFor(tag), out = {};
    for (var i = 0; i < INHERITED.length; i++) {
      var p = INHERITED[i], v = cs.getPropertyValue(p);
      if (v !== (parentCs ? parentCs.getPropertyValue(p) : d[p])) out[p] = v;
    }
    for (var j = 0; j < BOX.length; j++) {
      var q = BOX[j], w = cs.getPropertyValue(q);
      if (w !== d[q]) out[q] = w;
    }
    // Always preserve transform-origin on transformed elements (defaultsFor's 0x0 iframe has "0px 0px",
    // which would otherwise strip a real transform-origin: 0 0 and fall back to 50% 50%!).
    if (hasAnyTransform(cs)) out["transform-origin"] = cs.getPropertyValue("transform-origin");
    else delete out["transform-origin"];
    // Lines that aren't drawn need no colour or style; nor do outlines, decorations or clamps that aren't there.
    ["top", "right", "bottom", "left"].forEach(function (s) {
      if (px(cs.getPropertyValue("border-" + s + "-width")) === 0 || cs.getPropertyValue("border-" + s + "-style") === "none") {
        delete out["border-" + s + "-width"]; delete out["border-" + s + "-style"]; delete out["border-" + s + "-color"];
      }
    });
    if (cs.getPropertyValue("outline-style") === "none") { delete out["outline-width"]; delete out["outline-color"]; delete out["outline-style"]; delete out["outline-offset"]; }
    if (cs.getPropertyValue("text-decoration-line") === "none") { delete out["text-decoration-color"]; delete out["text-decoration-style"]; delete out["text-decoration-thickness"]; delete out["text-underline-offset"]; }
    if (cs.getPropertyValue("-webkit-line-clamp") === "none") delete out["-webkit-box-orient"];
    // Words filled in their own colour (as they are, unless a page fills them otherwise) need no fill
    // of their own: a fill written out would outlast the colour (a placeholder's, or one changed later).
    if (out["-webkit-text-fill-color"] !== undefined && cs.getPropertyValue("-webkit-text-fill-color") === cs.getPropertyValue("color") && (!parentCs || parentCs.getPropertyValue("-webkit-text-fill-color") === parentCs.getPropertyValue("color"))) delete out["-webkit-text-fill-color"];
    if (px(cs.getPropertyValue("-webkit-text-stroke-width")) === 0) delete out["-webkit-text-stroke-color"];
    var pos = cs.getPropertyValue("position");
    if (pos === "static") { delete out.top; delete out.right; delete out.bottom; delete out.left; delete out["z-index"]; }
    if (pos === "sticky") { out.position = "relative"; delete out.top; delete out.right; delete out.bottom; delete out.left; }
    if (pos === "relative") ["top", "right", "bottom", "left"].forEach(function (s) { if (px(out[s]) === 0) delete out[s]; });
    if (cs.getPropertyValue("display").indexOf("flex") < 0 && cs.getPropertyValue("display").indexOf("grid") < 0) {
      ["flex-direction", "flex-wrap", "justify-content", "align-items", "align-content", "justify-items", "row-gap", "column-gap", "grid-template-columns", "grid-template-rows", "grid-template-areas", "grid-auto-flow", "grid-auto-rows", "grid-auto-columns"].forEach(function (k) { delete out[k]; });
    }
    if (out["font-family"]) noteFamily(out["font-family"]);
    return out;
  }

  /** A colour at a share of its strength (a placeholder's opacity, folded into its words' colour). */
  function fade(c, a) {
    var m = /^rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)$/.exec(c);
    if (!m) return "color-mix(in srgb, " + c + " " + r1(a * 100) + "%, transparent)";
    return "rgba(" + m[1] + ", " + m[2] + ", " + m[3] + ", " + r1((m[4] === undefined ? 1 : parseFloat(m[4])) * a) + ")";
  }
  /** An empty field shows its placeholder: in the placeholder's colour, fill, opacity and type, not the field's. */
  function hintLook(style, hcs, cs) {
    var op = hcs.opacity === "" ? 1 : px(hcs.opacity);
    style.color = op < 1 ? fade(hcs.color, op) : hcs.color;
    var fill = hcs.getPropertyValue("-webkit-text-fill-color");
    if (fill && fill !== hcs.color) style["-webkit-text-fill-color"] = op < 1 ? fade(fill, op) : fill;
    else delete style["-webkit-text-fill-color"];
    ["font-family", "font-size", "font-weight", "font-style", "letter-spacing", "text-transform"].forEach(function (k) {
      var v = hcs.getPropertyValue(k);
      if (v && v !== cs.getPropertyValue(k)) style[k] = v;
    });
  }

  /** A line of words as tall as its line height, round where its letters are drawn. */
  function lineBox(r, lh) {
    var mid = (r.top + r.bottom) / 2, half = Math.max(r.height, lh) / 2;
    return [mid - half, mid + half];
  }
  var remeasured = 0;
  /**
   * How much taller a box is than its content needs (null when it isn't), and how much of that room
   * is above the content. First a cheap look at where its words and children sit; then, for a box
   * with room, exactly: the box measured with no height of its own (not stretched by its row, not
   * grown in its column) and put back as it was.
   */
  function roomOf(el, cs, rect, parentCs) {
    var tf = cs.getPropertyValue("transform");
    if (tf !== "none") { var mt = new DOMMatrixReadOnly(tf); if (mt.a !== 1 || mt.b !== 0 || mt.c !== 0 || mt.d !== 1) return null; }
    var boxTop = rect.top + px(cs.borderTopWidth) + px(cs.paddingTop), boxBottom = rect.bottom - px(cs.borderBottomWidth) - px(cs.paddingBottom);
    var top = Infinity, bottom = -Infinity, lh = cs.lineHeight === "normal" ? 0 : px(cs.lineHeight);
    for (var c = el.firstChild; c; c = c.nextSibling) {
      if (c.nodeType === 3) {
        if (!c.textContent.trim()) continue;
        var tr = document.createRange();
        tr.selectNodeContents(c);
        var rs = tr.getClientRects();
        for (var i = 0; i < rs.length; i++) { if (!rs[i].height) continue; var lb = lineBox(rs[i], lh); top = Math.min(top, lb[0]); bottom = Math.max(bottom, lb[1]); }
      } else if (c.nodeType === 1) {
        var ccs = getComputedStyle(c);
        if (ccs.position === "absolute" || ccs.position === "fixed" || ccs.display === "none") continue;
        var cr = c.getBoundingClientRect(), t = cr.top - Math.max(0, px(ccs.marginTop)), b = cr.bottom + Math.max(0, px(ccs.marginBottom));
        if (ccs.display === "inline") { var lb2 = lineBox(cr, ccs.lineHeight === "normal" ? 0 : px(ccs.lineHeight)); t = Math.min(t, lb2[0]); b = Math.max(b, lb2[1]); }
        top = Math.min(top, t); bottom = Math.max(bottom, b);
      }
    }
    // Nothing in its flow (only boxes laid over it): its height is all its own.
    if (top === Infinity) return { room: boxBottom - boxTop, above: 0 };
    if (boxBottom - boxTop - (bottom - top) <= 2) return null;
    if (remeasured++ > 1500) return { room: boxBottom - boxTop - (bottom - top), above: Math.max(0, top - boxTop) };
    var old = el.getAttribute("style"), s = el.style;
    var put = function () { if (old === null) el.removeAttribute("style"); else el.setAttribute("style", old); };
    var all = document.createRange();
    all.selectNodeContents(el);
    var r1b = el.getBoundingClientRect(), w1 = all.getBoundingClientRect();
    var pd = parentCs ? parentCs.getPropertyValue("display") : "";
    s.setProperty("transition", "none", "important");
    s.setProperty("height", "auto", "important");
    s.setProperty("min-height", "0px", "important");
    if (/flex/.test(pd) && /column/.test(parentCs.getPropertyValue("flex-direction"))) { s.setProperty("flex-grow", "0", "important"); s.setProperty("flex-basis", "auto", "important"); }
    else if (/flex/.test(pd)) s.setProperty("align-self", "flex-start", "important");
    else if (/grid/.test(pd)) s.setProperty("align-self", "start", "important");
    var r2b = el.getBoundingClientRect(), w2 = all.getBoundingClientRect();
    // Back as it was, without a transition starting on the way.
    put();
    s.setProperty("transition", "none", "important");
    void el.offsetHeight;
    put();
    var shown = w1.width > 0 || w1.height > 0;
    return { room: r1b.height - r2b.height, above: shown ? Math.max(0, (w1.top - r1b.top) - (w2.top - r2b.top)) : 0 };
  }

  /** Width and height: pixels where the box has its own size; nothing where it fills its holder or fits its content. */
  function sizeOf(el, cs, style, rect, parentCs, replaced, inTransform) {
    var disp = cs.getPropertyValue("display"), pos = cs.getPropertyValue("position");
    var w = rect.width, h = rect.height;
    if (disp === "inline" && !replaced) return;
    var out = pos === "absolute" || pos === "fixed";
    var pd = parentCs ? parentCs.getPropertyValue("display") : "block";
    var inFlex = pd.indexOf("flex") >= 0 || pd.indexOf("grid") >= 0;
    var bs = cs.getPropertyValue("box-sizing") === "border-box";
    var padX = px(cs.paddingLeft) + px(cs.paddingRight) + px(cs.borderLeftWidth) + px(cs.borderRightWidth);
    var padY = px(cs.paddingTop) + px(cs.paddingBottom) + px(cs.borderTopWidth) + px(cs.borderBottomWidth);
    var ownScaled = hasScaleOrRotate(cs);
    var unscaled = Boolean(inTransform || ownScaled);
    // Inside a transformed/scaled subtree (or on a transformed box itself), getBoundingClientRect() returns
    // the screen-scaled box; use the element's unscaled local CSS box size so it never double-scales.
    if (unscaled || cs.getPropertyValue("transform") !== "none") {
      if (typeof el.offsetWidth === "number") {
        w = el.offsetWidth;
        h = el.offsetHeight;
      } else {
        var csw = px(cs.width), csh = px(cs.height);
        if (csw > 0 || csh > 0) { w = bs ? csw : csw + padX; h = bs ? csh : csh + padY; }
      }
    }
    var cw = bs ? w : w - padX, ch = bs ? h : h - padY;
    var fills = false;
    if (!out && !inFlex && !inlineLevel(disp) && el.parentElement) {
      var inner;
      if (unscaled && typeof el.parentElement.clientWidth === "number") {
        inner = el.parentElement.clientWidth - px(parentCs.paddingLeft) - px(parentCs.paddingRight);
      } else {
        var pr = el.parentElement.getBoundingClientRect();
        inner = pr.width - px(parentCs.paddingLeft) - px(parentCs.paddingRight) - px(parentCs.borderLeftWidth) - px(parentCs.borderRightWidth);
      }
      fills = Math.abs(w + px(cs.marginLeft) + px(cs.marginRight) - inner) < 1.5;
    }
    var hasWords = !replaced && (el.textContent || "").trim().length > 0;
    var shrinkWrap = !unscaled && (inFlex || disp.indexOf("inline") === 0 || out) && hasWords && px(cs.flexGrow) === 0 && cs.getPropertyValue("flex-basis") === "auto";
    if (shrinkWrap && fitsContent(el, rect)) { /* it sizes itself to its words */ }
    else if (replaced || out || !fills) style.width = up(cw) + "px";
    var kids = el.children.length > 0 || (el.textContent || "").trim().length > 0;
    var clips = cs.getPropertyValue("overflow-x") !== "visible" || cs.getPropertyValue("overflow-y") !== "visible";
    if (replaced || out || !kids) style.height = up(ch) + "px";
    else if (clips && !inFlex) style.height = up(ch) + "px";
    else if (!unscaled) {
      // Room the content doesn't explain (a 32px button round one line of words, a tab bar whose tabs
      // stretch to fill it, a hero at least as tall as the window). A flex or grid box keeps it as a
      // minimum and places its content itself; anything else (a button centres its words, a table
      // cell its content) keeps it as padding where the content sits, above and below it.
      var room = roomOf(el, cs, rect, parentCs);
      if (room && room.room > 1.5) {
        if (/flex|grid/.test(disp) || room.above < 1) style["min-height"] = up(ch) + "px";
        else {
          style["padding-top"] = r1(px(cs.paddingTop) + room.above) + "px";
          style["padding-bottom"] = r1(px(cs.paddingBottom) + Math.max(0, room.room - room.above)) + "px";
        }
      }
    }
    // Resolved CSSOM right/bottom on an absolute box with explicit width/height over-constrains it
    // (e.g. negative right/bottom on a wide transformed canvas). Keep left+width / top+height clean.
    if (out) {
      if (style.width !== undefined && style.left !== undefined && style.right !== undefined && cs.marginLeft !== "auto" && cs.marginRight !== "auto") delete style.right;
      if (style.height !== undefined && style.top !== undefined && style.bottom !== undefined && cs.marginTop !== "auto" && cs.marginBottom !== "auto") delete style.bottom;
    }
    // Centred with auto margins: kept centred, not at today's pixels. Told by where it sits (an
    // equal gap each side of its holder), as the browser can report auto margins as 0.
    if (!unscaled && !out && !inFlex && !inlineLevel(disp) && style.width && el.parentElement && parentCs) {
      var hr = el.parentElement.getBoundingClientRect();
      var gapL = rect.left - (hr.left + px(parentCs.paddingLeft) + px(parentCs.borderLeftWidth));
      var gapR = hr.right - px(parentCs.paddingRight) - px(parentCs.borderRightWidth) - rect.right;
      if (gapL > 1 && Math.abs(gapL - gapR) < 1.5) { style["margin-left"] = "auto"; style["margin-right"] = "auto"; }
      else if (gapL > px(cs.marginLeft) + 1 && cs.getPropertyValue("transform") === "none" && px(cs.left) === 0) style["margin-left"] = r1(gapL) + "px";
    }
  }

  var positioned = [{ x: 0, y: 0, bt: 0, bl: 0 }];

  function textNode(t, parentDisplay) {
    var s = t.textContent;
    if (!s) return null;
    // The line break between two lines of a code block is a line break, not a space.
    if (!s.trim()) return t.parentElement && /pre|break-spaces/.test(getComputedStyle(t.parentElement).whiteSpace) ? s : " ";
    return s;
  }

  function pseudo(el, which, parentCs, rectOf) {
    var cs = getComputedStyle(el, which);
    var content = cs.getPropertyValue("content");
    if (!content || content === "none" || content === "normal") return null;
    var words = "";
    var m = /^"((?:[^"\\]|\\.)*)"$/.exec(content);
    if (m) words = m[1].replace(/\\([0-9a-fA-F]{1,6})\s?/g, function (_, h) { return String.fromCodePoint(parseInt(h, 16)); }).replace(/\\(.)/g, "$1");
    else if (/^url\(/.test(content)) words = "";
    else if (content !== '""') return null;
    var disp = cs.getPropertyValue("display");
    var tag = inlineLevel(disp) ? "span" : "div";
    var style = styleOf(null, cs, parentCs, tag);
    if (!words) {
      var w = px(cs.width), h = px(cs.height);
      var hasBorder = Boolean(style["border-top-width"] || style["border-right-width"] || style["border-bottom-width"] || style["border-left-width"]);
      if (!(w > 0 && h > 0) && style["background-color"] === undefined && style["background-image"] === undefined && !hasBorder) return null;
      if (w > 0) style.width = cs.width;
      if (h > 0) style.height = cs.height;
      if (/^url\(/.test(content) && style["background-image"] === undefined) { style["background-image"] = content; style["background-size"] = "contain"; style["background-repeat"] = "no-repeat"; }
    }
    count++;
    return { tag: tag, name: which === "::before" ? "Before" : "After", style: style, children: words ? [words] : [] };
  }

  function svgOf(el, rect, inTransform) {
    var clone = el.cloneNode(true);
    var src = el.querySelectorAll("*"), dst = clone.querySelectorAll("*");
    for (var i = 0; i < src.length && i < 4000; i++) {
      var cs = getComputedStyle(src[i]), parts = [];
      for (var j = 0; j < SVG_PROPS.length; j++) {
        var p = SVG_PROPS[j], v = cs.getPropertyValue(p);
        if (v && v !== "normal" && !(p === "visibility" && v === "visible")) parts.push(p + ":" + v);
      }
      dst[i].setAttribute("style", parts.join(";"));
      dst[i].removeAttribute("class");
    }
    // Icons drawn from a sprite elsewhere on the page (<use href="#icon">): the drawing itself comes along.
    var uses = clone.querySelectorAll("use");
    for (var k = 0; k < uses.length; k++) {
      var ref = uses[k].getAttribute("href") || uses[k].getAttribute("xlink:href") || "";
      if (ref.charAt(0) !== "#") continue;
      var target = document.getElementById(ref.slice(1));
      var here = null;
      try { here = clone.querySelector("#" + CSS.escape(ref.slice(1))); } catch (e) {}
      if (!target || here) continue;
      var ttag = target.tagName.toLowerCase();
      var g = document.createElementNS("http://www.w3.org/2000/svg", ttag === "symbol" ? "svg" : "g");
      if (ttag === "symbol") {
        if (target.getAttribute("viewBox")) g.setAttribute("viewBox", target.getAttribute("viewBox"));
        ["x", "y", "width", "height"].forEach(function (a) { if (uses[k].getAttribute(a)) g.setAttribute(a, uses[k].getAttribute(a)); });
        g.innerHTML = target.innerHTML;
      } else {
        var ux = px(uses[k].getAttribute("x")), uy = px(uses[k].getAttribute("y"));
        var ut = uses[k].getAttribute("transform") || "";
        if (ux || uy) g.setAttribute("transform", (ut ? ut + " " : "") + "translate(" + ux + "," + uy + ")");
        else if (ut) g.setAttribute("transform", ut);
        var tClone = target.cloneNode(true);
        tClone.removeAttribute("id");
        g.appendChild(tClone);
      }
      if (uses[k].getAttribute("style")) g.setAttribute("style", uses[k].getAttribute("style"));
      uses[k].replaceWith(g);
    }
    var ecs = getComputedStyle(el);
    var sw = inTransform ? (px(ecs.width) || rect.width) : rect.width;
    var sh = inTransform ? (px(ecs.height) || rect.height) : rect.height;
    clone.removeAttribute("class");
    clone.setAttribute("width", r1(sw));
    clone.setAttribute("height", r1(sh));
    clone.setAttribute("style", "color:" + ecs.color + ";fill:" + ecs.fill + ";stroke:" + ecs.stroke);
    if (!clone.getAttribute("xmlns")) clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    return new XMLSerializer().serializeToString(clone);
  }

  // A country or region picker, a cookie notice by its usual names: left out wherever it sits.
  var HOUSEKEEPING = /onetrust|cookiebot|cookieyes|localeswitcher|locale-switcher|cookie-?(banner|consent|notice|bar)|consent-?(banner|bar|manager)/i;
  var CONSENT_ID = /cookie|consent|gdpr|onetrust|cookiebot|cookieyes|cmp-|cc-window|cc-banner|truste|didomi|usercentrics|termly|iubenda|osano/i;
  var CONSENT_WORDS = /\b(cookies?|consent|gdpr|tracking technologies)\b/i;
  var CONSENT_ACT = /\b(accept|reject|decline|agree|allow|deny|got it|i understand|preferences|customi[sz]e)\b/i;
  function isConsent(el) {
    var id = (el.id || "") + " " + (typeof el.className === "string" ? el.className : "") + " " + (el.getAttribute("aria-label") || "");
    if (CONSENT_ID.test(id)) return true;
    var text = (el.textContent || "").slice(0, 3000);
    if (text.length > 1500 || !CONSENT_WORDS.test(text) || !CONSENT_ACT.test(text)) return false;
    // A site's header or footer that links to its cookie policy isn't a banner.
    return !el.querySelector("nav") && Boolean(el.querySelector("button, [role=button], a"));
  }
  function inPopover(el) {
    for (var a = el.parentElement, i = 0; a && a !== document.body && i < 8; a = a.parentElement, i++) {
      var p = getComputedStyle(a).position;
      if (p === "absolute" || p === "fixed") return true;
    }
    return false;
  }
  function takesTurns(el, rect) {
    var p = el.parentElement;
    if (!p || rect.width * rect.height === 0) return false;
    for (var i = 0; i < p.children.length; i++) {
      var o = p.children[i];
      if (o === el) continue;
      var ocs = getComputedStyle(o);
      if (ocs.display === "none" || ocs.visibility === "hidden" || px(ocs.opacity) < 0.5) continue;
      var r = o.getBoundingClientRect();
      var w = Math.max(0, Math.min(r.right, rect.right) - Math.max(r.left, rect.left)), h = Math.max(0, Math.min(r.bottom, rect.bottom) - Math.max(r.top, rect.top));
      if (w * h > 0.5 * rect.width * rect.height) return true;
    }
    return false;
  }
  function isAnimation(svg) {
    if (svg.querySelector("image, foreignObject")) return true;
    if (/translate3d/.test(svg.getAttribute("style") || "")) return true;
    return svg.getElementsByTagName("*").length > 1200;
  }
  function walk(el, parentCs, depth, inTransform) {
    if (SKIP[el.tagName] || depth > 60) return null;
    if (count >= MAX) { cutOff = true; return null; }
    var cs = getComputedStyle(el);
    var disp = cs.getPropertyValue("display");
    if (disp === "none") return null;
    if (el.getAttribute && el.getAttribute("aria-hidden") === "true" && el.offsetWidth === 0) return null;
    var rect = el.getBoundingClientRect();
    var top = rect.top + scrollY;
    if (top > limitY) return null;
    var lifted = cs.position === "absolute" || cs.position === "fixed";
    if (!inTransform && lifted && (rect.right < -2 || rect.left > W + 2 || rect.bottom + scrollY <= 0)) return null;
    // Kept for screen readers only (clipped to nothing, a pixel square): not drawn, so not a layer.
    if (cs.clip === "rect(0px, 0px, 0px, 0px)" || /^inset\(50%/.test(cs.clipPath) || (lifted && rect.width <= 1 && rect.height <= 1 && cs.overflow === "hidden")) return null;
    if (disp === "contents") {
      var flat = [];
      for (var c = el.firstChild; c; c = c.nextSibling) {
        if (c.nodeType === 3) { var t = textNode(c); if (t) flat.push(t); }
        else if (c.nodeType === 1) { var k = walk(c, parentCs, depth + 1, inTransform); if (k && k.tag === "#contents") flat.push.apply(flat, k.children); else if (k) flat.push(k); }
      }
      return { tag: "#contents", children: flat };
    }
    var tagName = el.tagName;
    if (tagName === "BR") return { tag: "br" };
    if (tagName === "WBR") return null;
    // A cookie or consent banner: the site's housekeeping, not its design.
    if ((lifted || cs.position === "sticky") && isConsent(el)) { warnings.indexOf("consent") < 0 && warnings.push("consent"); return null; }
    if (HOUSEKEEPING.test((el.id || "") + " " + (typeof el.className === "string" ? el.className : ""))) return null;
    var isSvg = el instanceof SVGElement;
    if (isSvg && tagName.toLowerCase() !== "svg") return null;
    if (rect.width === 0 && rect.height === 0 && cs.overflow !== "visible") return null;
    if (cs.getPropertyValue("visibility") === "hidden" && el.children.length === 0) return null;
    count++;
    var name = nameOf(el);
    var node, hintCs = null;

    if (tagName === "IMG") {
      var src = el.currentSrc || el.src || el.getAttribute("data-src") || "";
      if (!src) return null;
      node = { tag: "img", attrs: { src: abs(src), alt: el.alt || "" } };
    } else if (tagName === "VIDEO") {
      node = { tag: "video", attrs: { src: abs(el.currentSrc || el.src || ""), poster: el.poster ? abs(el.poster) : "", muted: "", loop: el.loop ? "" : null, autoplay: el.autoplay ? "" : null, playsinline: "" } };
      // A film streamed in pieces (a blob: link) can't be played from anywhere else: its picture instead.
      if (!node.attrs.src || /^blob:/.test(node.attrs.src)) { node = { tag: "img", attrs: { src: "shot:" + shots.length, alt: "" } }; el.setAttribute("data-ss-shot", shots.length); shots.push(shots.length); }
      // Its still is a frame of it as it's seen (see the pictures in web-import), not the site's poster.
      else if (el.readyState >= 2 && el.videoWidth) { el.setAttribute("data-ss-shot", shots.length); node.attrs.poster = "shot:" + shots.length; shots.push(shots.length); }
    } else if (isSvg && isAnimation(el)) {
      // An animation drawn in SVG (Lottie and the like, with its pictures inside): a picture of how it's drawn.
      el.setAttribute("data-ss-shot", shots.length);
      node = { tag: "img", attrs: { src: "shot:" + shots.length, alt: "" } };
      shots.push(shots.length);
    } else if (isSvg) {
      node = { tag: "svg", markup: svgOf(el, rect, inTransform) };
    } else if (PICTURED[tagName] || (tagName === "INPUT" && /^(checkbox|radio|range|color|file)$/i.test(el.type))) {
      el.setAttribute("data-ss-shot", shots.length);
      node = { tag: "img", attrs: { src: "shot:" + shots.length, alt: "" } };
      shots.push(shots.length);
    } else if (tagName === "INPUT" || tagName === "TEXTAREA" || tagName === "SELECT") {
      var words = tagName === "SELECT" ? (el.options[el.selectedIndex] || {}).text || "" : el.value || el.placeholder || "";
      if (tagName !== "SELECT" && !el.value && el.placeholder) hintCs = getComputedStyle(el, "::placeholder");
      node = { tag: "div", children: [], words: words };
    } else {
      node = { tag: tagName === "A" && el.getAttribute("href") ? "a" : inlineLevel(disp) ? "span" : "div", children: [] };
      if (node.tag === "a") node.attrs = { href: abs(el.getAttribute("href")) };
    }
    var outTag = node.tag === "a" ? (inlineLevel(disp) ? "span" : "div") : node.tag === "svg" ? "div" : node.tag;
    var style = styleOf(el, cs, parentCs, outTag === "img" || outTag === "video" ? "img" : outTag);
    // A link's colour and underline are its own, not the browser's blue.
    if (node.tag === "a") { style.color = cs.color; style["text-decoration-line"] = cs.getPropertyValue("text-decoration-line"); }
    var replaced = node.tag === "img" || node.tag === "video" || node.tag === "svg";
    sizeOf(el, cs, style, rect, parentCs, replaced, inTransform);
    // Kept back by a reveal-on-scroll script that didn't run: shown as it's meant to be seen.
    // (Not when something else shows in its place, one of several that take turns, nor a menu or a
    // tooltip waiting to be opened: hidden, inert, or in a box floated over the page.)
    if (px(cs.opacity) < 0.05 && !lifted && cs.pointerEvents !== "none" && (el.textContent || "").trim() && !el.closest("[aria-hidden=true]") && !takesTurns(el, rect) && !inPopover(el)) { delete style.opacity; delete style.transform; }
    if (el.hasAttribute && el.hasAttribute("data-ss-lift") && !style.position) style.position = "relative";
    // Fixed (a header that stays put): where it sits at the top of the page, in its holder.
    if (cs.position === "fixed") {
      var holder = positioned[positioned.length - 1];
      style.position = "absolute";
      // On the screen is where it sits at the top of the page, however far the page is scrolled.
      style.top = r1(rect.top - holder.y - holder.bt) + "px";
      style.left = r1(rect.left + scrollX - holder.x - holder.bl) + "px";
      delete style.right; delete style.bottom;
    }
    node.style = style;
    if (name) node.name = name;
    if (node.words !== undefined) {
      node.children = [node.words];
      if (hintCs) hintLook(style, hintCs, cs);
      if (!style["white-space"]) style["white-space"] = "nowrap";
      if (!style.overflow && !style["overflow-x"]) style["overflow-x"] = "hidden";
      if (tagName === "INPUT") {
        style.display = /^inline/.test(disp) ? "inline-flex" : "flex";
        style["align-items"] = "center";
        var ta = cs.textAlign;
        if (ta === "center") style["justify-content"] = "center";
        else if (ta === "right" || ta === "end") style["justify-content"] = "flex-end";
      }
    }
    if (node.tag === "div" || node.tag === "span" || node.tag === "a") {
      var pushed = cs.position !== "static" || cs.transform !== "none" || cs.filter !== "none" || (cs.backdropFilter && cs.backdropFilter !== "none") || (cs.perspective && cs.perspective !== "none");
      if (pushed) { var dr = docRect(el); positioned.push({ x: dr.x, y: dr.y, bt: px(cs.borderTopWidth), bl: px(cs.borderLeftWidth) }); }
      var before = pseudo(el, "::before", cs);
      if (before) node.children.push(before);
      var childInTransform = Boolean(inTransform || hasScaleOrRotate(cs));
      for (var ch = el.firstChild; ch; ch = ch.nextSibling) {
        if (ch.nodeType === 3) { var tx = textNode(ch); if (tx) node.children.push(tx); }
        else if (ch.nodeType === 1) {
          var kid = walk(ch, cs, depth + 1, childInTransform);
          if (kid && kid.tag === "#contents") node.children.push.apply(node.children, kid.children);
          else if (kid) node.children.push(kid);
        }
      }
      var after = pseudo(el, "::after", cs);
      if (after) node.children.push(after);
      if (pushed) positioned.pop();
      // Spaces only between words: none at the edges of a block.
      while (node.children.length && node.children[0] === " ") node.children.shift();
      while (node.children.length && node.children[node.children.length - 1] === " ") node.children.pop();
      if ((el.textContent || "").trim()) noteFamily(cs.fontFamily);
    }
    return node;
  }

  scrollTo(0, 0);
  var body = document.body, html = document.documentElement;
  var bcs = getComputedStyle(body), hcs = getComputedStyle(html);
  var bg = bcs.backgroundColor;
  if (!bg || bg === "rgba(0, 0, 0, 0)") bg = hcs.backgroundColor;
  if (!bg || bg === "rgba(0, 0, 0, 0)") bg = "rgb(255, 255, 255)";
  var rootStyle = styleOf(body, bcs, null, "div");
  ["margin-top", "margin-right", "margin-bottom", "margin-left", "width", "height", "min-height", "max-width", "position", "top", "left", "right", "bottom", "overflow-x", "overflow-y", "display", "transform"].forEach(function (k) { delete rootStyle[k]; });
  if (bcs.display === "flex" || bcs.display === "grid") rootStyle.display = bcs.display;
  rootStyle["padding-top"] = r1(px(bcs.marginTop) + px(bcs.paddingTop)) + "px";
  rootStyle["padding-right"] = r1(px(bcs.marginRight) + px(bcs.paddingRight)) + "px";
  rootStyle["padding-bottom"] = r1(px(bcs.marginBottom) + px(bcs.paddingBottom)) + "px";
  rootStyle["padding-left"] = r1(px(bcs.marginLeft) + px(bcs.paddingLeft)) + "px";
  rootStyle.position = "relative";
  rootStyle.width = W + "px";
  rootStyle["min-height"] = limitY + "px";
  if (!opts.fullPage) rootStyle.height = VIEW_H + "px";
  rootStyle.overflow = "hidden";
  rootStyle["background-color"] = bg;
  if (bcs.backgroundImage !== "none") rootStyle["background-image"] = bcs.backgroundImage;
  for (var i = 0; i < INHERITED.length; i++) if (!rootStyle[INHERITED[i]]) rootStyle[INHERITED[i]] = bcs.getPropertyValue(INHERITED[i]);
  // Its words' fill and outline follow their colour (see styleOf), unless the page set them.
  if (rootStyle["-webkit-text-fill-color"] === bcs.color) delete rootStyle["-webkit-text-fill-color"];
  if (px(bcs.getPropertyValue("-webkit-text-stroke-width")) === 0) delete rootStyle["-webkit-text-stroke-color"];
  noteFamily(bcs.fontFamily);
  var root = { tag: "div", name: document.title || location.hostname, style: rootStyle, children: [] };
  for (var c2 = body.firstChild; c2; c2 = c2.nextSibling) {
    if (c2.nodeType === 3) { var t2 = textNode(c2); if (t2 && t2 !== " ") root.children.push(t2); }
    else if (c2.nodeType === 1) {
      var k2 = walk(c2, bcs, 1);
      if (k2 && k2.tag === "#contents") root.children.push.apply(root.children, k2.children);
      else if (k2) root.children.push(k2);
    }
  }
  frame.remove();
  if (cutOff) warnings.push("The page has more than " + MAX + " elements: the rest were left out.");
  if (opts.fullPage && docH > CUT) warnings.push("The page is " + Math.round(docH) + " px long: it was cut at " + CUT + " px.");

  // The site's typefaces, from the stylesheets this page can read (the rest, from other sites, are read by the engine).
  var faces = [], unread = [];
  function ruleFaces(rules, base) {
    for (var i = 0; i < rules.length; i++) {
      var r = rules[i];
      if (r.type === 5) {
        var s = r.style;
        faces.push({ family: s.getPropertyValue("font-family").replace(/^["']|["']$/g, "").trim(), weight: s.getPropertyValue("font-weight") || "", style: s.getPropertyValue("font-style") || "", unicodeRange: s.getPropertyValue("unicode-range") || "", src: s.getPropertyValue("src") || "", base: base });
      } else if (r.cssRules) {
        ruleFaces(r.cssRules, r.styleSheet && r.styleSheet.href ? r.styleSheet.href : base);
      } else if (r.styleSheet) {
        try { ruleFaces(r.styleSheet.cssRules, r.styleSheet.href || base); } catch (e) { if (r.styleSheet.href) unread.push(r.styleSheet.href); }
      }
    }
  }
  for (var si = 0; si < document.styleSheets.length; si++) {
    var sh = document.styleSheets[si];
    try { ruleFaces(sh.cssRules, sh.href || document.baseURI); } catch (e) { if (sh.href) unread.push(sh.href); }
  }
  var used = [];
  for (var key in families) used.push(families[key]);
  return { root: root, width: W, height: opts.fullPage ? Math.min(docH, CUT) : VIEW_H, title: document.title || location.hostname, warnings: warnings, shots: shots.length, faces: faces, unread: unread, families: used, count: count };
})`;
