// The landing page's motion. One drawing runs through the whole page: a shape you draw, which an agent
// repeats into a ring of 144, which your comment turns green, and which ends as one shape again.
//
// Everything on screen is worked out from two numbers, the time and how far you've scrolled, so it runs
// backwards as happily as forwards. Nothing overshoots. With reduced motion (or a very short window) the
// page is a plain one: no held scenes, every picture finished. landing.css has both layouts; `motion` on
// <html> picks this one.
(() => {
  const root = document.documentElement;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];

  // ------------------------------------------------------------------ links that depend on who's here
  // Signed in on this site already: "Log in" becomes the way back to your boards.
  fetch("/api/auth/get-session", { credentials: "same-origin" })
    .then((r) => (r.ok ? r.json() : null))
    .then((s) => {
      if (!s?.user) return;
      for (const a of $$("[data-account]")) {
        a.textContent = "Your boards";
        a.href = "/boards";
      }
    })
    .catch(() => {});
  // On a Windows PC the downloads are on its own page.
  if (/Windows NT/i.test(navigator.userAgent || "")) for (const a of $$('a[href="downloads/"]')) a.setAttribute("href", "downloads/windows/");

  // ------------------------------------------------------------------ the menu on a phone
  const menu = $("#menu");
  const menuButtons = $$(".menu-btn");
  const openMenu = (on) => {
    menu.hidden = !on;
    menuButtons.forEach((b) => b.setAttribute("aria-expanded", String(on)));
  };
  menuButtons.forEach((b) => b.addEventListener("click", () => openMenu(menu.hidden)));
  menu.addEventListener("click", (e) => e.target.closest("a") && openMenu(false));
  addEventListener("keydown", (e) => e.key === "Escape" && openMenu(false));
  document.addEventListener("click", (e) => !menu.hidden && !e.target.closest("#menu, .menu-btn") && openMenu(false));

  // ------------------------------------------------------------------ numbers
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const lerp = (a, b, t) => a + (b - a) * t;
  /** How far p is from a to b, 0 to 1. */
  const seg = (p, a, b) => clamp((p - a) / (b - a));
  const out = (t) => 1 - Math.pow(1 - t, 3);
  const inOut = (t) => t * t * t * (t * (6 * t - 15) + 10);
  const sine = (t) => 0.5 - 0.5 * Math.cos(Math.PI * t);
  /** From a to b by equal ratios, so a zoom looks steady. */
  const zoom = (a, b, t) => a * Math.pow(b / a, t);
  const mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
  const rgb = (c) => `rgb(${c[0] | 0} ${c[1] | 0} ${c[2] | 0})`;

  // ------------------------------------------------------------------ the drawing
  const N = 144;
  const [TWISTED, PLAIN] = window.RINGS.map((a) => a.map((r) => ({ p: r.slice(0, 20), w: r[20], t: r[21], fill: r.slice(22, 25), line: r.slice(25, 28) })));
  // The logo's greens, dark to light.
  const FILLS = [[6, 21, 15], [11, 53, 34], [31, 106, 34], [98, 165, 27]];
  const LINES = [[15, 122, 74], [56, 173, 71], [180, 234, 56], [239, 255, 176]];
  const ramp = (stops, t) => {
    t = clamp(t) * (stops.length - 1);
    const i = Math.min(stops.length - 2, t | 0);
    return mix(stops[i], stops[i + 1], t - i);
  };
  const between = (a, b, m) => ({ p: mix(a.p, b.p, m), w: lerp(a.w, b.w, m), t: lerp(a.t, b.t, m), fill: mix(a.fill, b.fill, m), line: mix(a.line, b.line, m) });
  /** The ring at u (0 to 1) around a drawing's loop, between the two nearest. */
  const ringAt = (art, u) => {
    const x = (((u % 1) + 1) % 1) * art.length;
    const i = x | 0;
    return between(art[i], art[(i + 1) % art.length], x - i);
  };
  const twisted = (u) => ringAt(TWISTED, u);
  const middle = ({ p }) => [(p[0] + p[6] + p[10] + p[14]) / 4, (p[1] + p[7] + p[11] + p[15]) / 4];

  function trace(c, p) {
    c.beginPath();
    c.moveTo(p[0], p[1]);
    c.bezierCurveTo(p[2], p[3], p[4], p[5], p[6], p[7]);
    let [cx, cy, x, y] = [p[4], p[5], p[6], p[7]];
    for (let i = 8; i < 20; i += 4) {
      c.bezierCurveTo(2 * x - cx, 2 * y - cy, p[i], p[i + 1], p[i + 2], p[i + 3]);
      [cx, cy, x, y] = [p[i], p[i + 1], p[i + 2], p[i + 3]];
    }
  }

  /**
   * The rings, flowing along the loop: one is always fading in under the first as another fades out over
   * the last, so the flow has no seam. `show` draws only the first so many; `green` says how far each ring
   * has gone from its first colour to green; `seen` says how much of each shows, by its place and its number.
   */
  function rings(c, { n = N, show = n, flow = 0, ring = twisted, green, glow, seen, alpha = 1, fill = 0.29, width = 1 }) {
    const step = ((flow % 1) + 1) % 1;
    const gone = Math.floor(flow);
    for (let s = 0; s < Math.min(n, show); s++) {
      let a = alpha;
      if (s === 0) a *= step;
      if (s >= n - 1) a *= 1 - step;
      if (s > show - 1) a *= show - s;
      if (seen) a *= seen((s + step) / n, s - gone);
      if (a <= 0.003) continue;
      const r = ring((s + step) / n);
      const t = r.t + (glow ? glow(s / n) : 0);
      const g = green ? green(s / n) : 1;
      trace(c, r.p);
      c.globalAlpha = a * fill;
      c.fillStyle = rgb(g >= 1 ? ramp(FILLS, t) : mix(r.fill, ramp(FILLS, t), g));
      c.fill();
      c.globalAlpha = a;
      c.strokeStyle = rgb(g >= 1 ? ramp(LINES, t) : mix(r.line, ramp(LINES, t), g));
      c.lineWidth = r.w * width;
      c.stroke();
    }
    c.globalAlpha = 1;
  }

  /** A tilted ellipse, as a ring's 20 numbers. */
  function ellipse(x, y, rx, ry, angle) {
    const [cos, sin, k] = [Math.cos(angle), Math.sin(angle), 0.5523];
    const at = (u, v) => [x + u * rx * cos - v * ry * sin, y + u * rx * sin + v * ry * cos];
    return [[1, 0], [1, k], [k, 1], [0, 1], [-1, k], [-1, 0], [-k, -1], [0, -1], [1, -k], [1, 0]].flatMap(([u, v]) => at(u, v));
  }

  // A canvas the size of its box, cleared, in CSS pixels.
  const density = (max) => Math.min(max, devicePixelRatio || 1);
  function sheet(canvas, max = 2) {
    const [w, h, d] = [canvas.clientWidth, canvas.clientHeight, density(max)];
    const [W, H] = [Math.round(w * d), Math.round(h * d)];
    if (canvas.width !== W || canvas.height !== H) Object.assign(canvas, { width: W, height: H });
    const c = canvas.getContext("2d");
    c.setTransform(d, 0, 0, d, 0, 0);
    c.clearRect(0, 0, w, h);
    return { c, w, h, d };
  }
  /** Draw in the artwork's own units: its point (ax, ay) at (x, y) on the sheet, s times the size. */
  const frameOn = ({ c, d }, x, y, s, ax = 320, ay = 320) => c.setTransform(d * s, 0, 0, d * s, d * (x - ax * s), d * (y - ay * s));
  const turn = (c, angle) => {
    c.translate(320, 320);
    c.rotate(angle);
    c.translate(-320, -320);
  };

  // ------------------------------------------------------------------ words
  // Each letter arrives as a hairline and fills out to its full weight: a line becoming a shape.
  const WEIGHT = 530;
  for (const head of $$("h1, h2")) {
    const lines = $$("[data-wave]", head);
    if (!lines.length) continue;
    head.setAttribute("aria-label", lines.map((l) => l.textContent.trim()).join(" "));
    for (const line of lines) {
      const text = line.textContent;
      line.setAttribute("aria-hidden", "true");
      line.textContent = "";
      line.letters = [...text].map((ch) => {
        const s = document.createElement("s");
        s.textContent = ch === " " ? " " : ch;
        line.append(s);
        return s;
      });
    }
  }
  /** A line's letters at q (0 hidden, 1 all there). `from` and `to` are its opacity before and after. */
  function wave(line, q, from = 0, to = 1) {
    const n = line.letters.length;
    line.letters.forEach((s, i) => {
      const k = out(clamp((q * 1.45 - i / n) / 0.45));
      const weight = Math.round(lerp(100, WEIGHT, k));
      const opacity = lerp(from, to, clamp(k * 2.2)).toFixed(3);
      if (s.weight !== weight) s.style.fontWeight = s.weight = weight;
      if (s.seen !== opacity) s.style.opacity = s.seen = opacity;
    });
  }

  const show = (el, opacity, y = 0) => {
    el.style.opacity = opacity.toFixed(3);
    el.style.transform = `translateY(${y.toFixed(2)}px)`;
  };
  const put = (el, x, y, opacity = 1, scale = 1) => {
    el.style.opacity = opacity.toFixed(3);
    el.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) scale(${scale.toFixed(3)})`;
  };

  // ------------------------------------------------------------------ where things are
  let still = false;
  let [vw, vh, pad, phone] = [0, 0, 0, false];
  const held = (scene) => scene.firstElementChild;
  /** How far through a held scene the scroll is: 0 when it stops, 1 when it's let go (before and after that, below 0 and above 1). */
  const through = (scene) => -scene.getBoundingClientRect().top / Math.max(1, scene.offsetHeight - held(scene).offsetHeight);
  /** How far up the window something has come, from a to b (fractions of the window's height). */
  const entered = (el, a = 0.95, b = 0.55) => (still ? 1 : clamp((vh * a - el.getBoundingClientRect().top) / (vh * (a - b))));
  const onScreen = (el) => {
    const r = el.getBoundingClientRect();
    return r.top < vh && r.bottom > 0;
  };
  const pointer = { x: 0, y: 0, at: -1e9, px: 0, py: 0 };
  if (matchMedia("(hover: hover) and (pointer: fine)").matches) {
    addEventListener("pointermove", (e) => Object.assign(pointer, { x: e.clientX, y: e.clientY, at: performance.now() }), { passive: true });
  }

  // ------------------------------------------------------------------ 1. the opening, and out to the app
  const open = $("#open");
  const desk = $(".desk", open);
  const page = $(".page", open);
  const cap = $(".cap", open);
  const bar = $(".bar");
  const openUI = { art: $(".art", open), sel: $(".sel", open), nav: $(".nav", page), h1: $$("h1 [data-wave]"), text: $(".intro p", open), get: $(".intro .get", open), capLines: $$("[data-wave]", cap), capText: $("p", cap), codex: $(".cur.ai", page), you: $(".cur.me", page) };
  // The drawing's edges, so it can be sized and centred by what you see.
  const EDGE = TWISTED.reduce(([a, b, c, d], { p }) => [0, 6, 10, 14].reduce(([a, b, c, d], j) => [Math.min(a, p[j]), Math.min(b, p[j + 1]), Math.max(c, p[j]), Math.max(d, p[j + 1])], [a, b, c, d]), [1e9, 1e9, -1e9, -1e9]);
  // Where the homepage's artboards are in the picture of the app (1440 × 900): the desktop one, and the phone's.
  const BOARD = { x: 264, y: 98, w: 665.28 };
  const BOARD_PHONE = { x: 961.6, y: 98, w: 180.18 };
  const CAP_TOP = 128;

  function opening(t) {
    const p = still ? 0 : clamp(through(open));
    // The slim menu takes over from the page's own once that has shrunk away.
    const slim = still ? 1 : seg(p, 0.95, 1);
    bar.style.transform = `translateY(${((slim - 1) * 76).toFixed(1)}px)`;
    if (bar.inert !== slim < 0.5) bar.inert = slim < 0.5;
    if (!onScreen(open)) return;
    const { art, sel, nav, h1, text, get, capLines, capText, codex, you } = openUI;

    if (!still) {
      // The page shrinks until it sits exactly on its own artboard in the app.
      const board = phone ? BOARD_PHONE : BOARD;
      const W = phone ? 1500 : vw - 2 * pad;
      const [big, small] = [vw / board.w, W / 1440];
      const left = phone ? vw / 2 - (board.x + board.w / 2) * small : pad;
      const top = phone ? 92 + cap.offsetHeight + 30 : CAP_TOP + cap.offsetHeight + 56;
      const e = inOut(seg(p, 0.04, 0.74));
      const s = zoom(big, small, e);
      const k = s / big;
      const fix = (edge) => (edge / (1 - small / big)) * (1 - k);
      const [x, y] = [fix(left + board.x * small), fix(top + board.y * small)];
      page.style.transform = `translate(${x}px, ${y}px) scale(${k})`;
      desk.style.transform = `translate(${x - board.x * s}px, ${y - board.y * s}px) scale(${s})`;
      // What's on screen and what's in the picture are the same page at the same width. Where the window
      // is a very different shape from the picture's, the two don't line up, so one fades out before the
      // other fades in.
      const tall = vh / vw;
      const same = phone ? tall > 2.1 && tall < 2.4 : tall > 0.56 && tall < 0.85;
      const gone = same ? seg(e, 0.95, 1) : seg(p, 0.02, 0.11);
      desk.style.opacity = same ? 1 : seg(p, 0.085, 0.2);
      page.style.clipPath = !phone && same && tall > 0.69 ? `inset(0 0 ${((vh - vw * 0.69) * seg(p, 0.04, 0.12)).toFixed(1)}px)` : "";
      page.style.opacity = 1 - gone;
      page.style.visibility = gone >= 1 ? "hidden" : "visible";
      if (nav.inert !== e > 0.02) nav.inert = e > 0.02;
      capLines.forEach((l, i) => wave(l, seg(p, 0.56 + i * 0.1, 0.8 + i * 0.1)));
      show(capText, seg(p, 0.78, 0.88), (1 - out(seg(p, 0.78, 0.9))) * 18);
      if (gone >= 1) return;
    } else capLines.forEach((l) => wave(l, 1));

    // You draw one shape, then the agent repeats it, and the rings start to flow.
    const s = sheet(art);
    const { c, w, h } = s;
    const inset = Math.min(24, w * 0.0167);
    // On a phone it takes the room left under the words.
    const under = phone ? get.offsetTop + get.offsetParent.offsetTop + get.offsetHeight + 34 : 0;
    const size = phone ? Math.min(w - 2 * pad - 24, Math.max(150, h - under - 46)) : Math.min((w - 2 * pad) * 0.486, h * 0.7);
    const scale = size / (EDGE[2] - EDGE[0]);
    const centre = [(EDGE[0] + EDGE[2]) / 2 - 320, (EDGE[1] + EDGE[3]) / 2 - 320];
    const X = (phone ? w / 2 - centre[0] * scale : w - pad - inset - (EDGE[2] - 320) * scale) - pointer.px * 16;
    const Y = (phone ? h - 34 - size / 2 : h * 0.535) - centre[1] * scale - pointer.py * 12;
    const drawn = out(seg(t, 0.15, 0.95));
    const grown = sine(seg(t, 1.05, 3.15));
    const count = lerp(1, N, grown);
    const since = Math.max(0, t - 2.6);
    const flow = 0.5 + (since < 1.2 ? (since * since) / 2.4 : since - 0.6) * 3.2;
    frameOn(s, X, Y, scale);
    if (count > 1.01) rings(c, { show: count, flow, glow: (u) => 0.18 * Math.sin(u * Math.PI * 2 - t * 0.9) });
    const alone = 1 - seg(count, 1.01, 9);
    if (alone > 0) {
      trace(c, TWISTED[0].p);
      c.globalAlpha = alone;
      c.lineWidth = 3;
      c.lineCap = "round";
      c.strokeStyle = "#c9f53c";
      c.setLineDash([470 * drawn, 900]);
      c.stroke();
      c.setLineDash([]);
      c.globalAlpha = alone * 0.12 * seg(t, 0.7, 1);
      c.fillStyle = "#c9f53c";
      c.fill();
      c.globalAlpha = 1;
    }
    // The selection grows with the drawing.
    let box = [1e9, 1e9, -1e9, -1e9];
    if (grown >= 1) box = EDGE;
    else
      for (let i = 0; i < count; i += 2) {
        const q = twisted(i / N).p;
        for (const j of [0, 6, 10, 14]) box = [Math.min(box[0], q[j]), Math.min(box[1], q[j + 1]), Math.max(box[2], q[j]), Math.max(box[3], q[j + 1])];
      }
    const gap = phone ? lerp(10, 12, grown) : lerp(0.66, 1, grown) * inset;
    const at = (x, y) => [X + (x - 320) * scale, Y + (y - 320) * scale];
    const [sx, sy] = at(box[0], box[1]);
    Object.assign(sel.style, { left: `${sx - gap}px`, top: `${sy - gap}px`, width: `${(box[2] - box[0]) * scale + 2 * gap}px`, height: `${(box[3] - box[1]) * scale + 2 * gap}px`, opacity: seg(t, 0.95, 1.15) });
    // Your cursor draws the shape and leaves; the agent's rides the newest ring, then rests.
    const rest = inOut(seg(t, 3.1, 3.9));
    const [fx, fy] = at(...middle(twisted((count - 1) / N)));
    put(codex, lerp(fx + 30, X + size * 0.36, rest), lerp(fy + 24, Y + size * 0.39, rest) + Math.sin(t * 1.1) * 3, seg(t, 0.95, 1.2));
    const angle = drawn * Math.PI * 2 - 1.1;
    const [ux, uy] = at(340 + 75 * Math.cos(angle), 165 + 70 * Math.sin(angle));
    const away = out(seg(t, 1, 1.7));
    put(you, ux + 90 * away, uy - 60 * away, seg(t, 0.1, 0.25) * (1 - seg(t, 1.2, 1.6)));

    if (t > 4 && openUI.settled) return;
    openUI.settled = t > 4;
    wave(h1[0], seg(t, 0.1, 1.15));
    wave(h1[1], seg(t, 0.75, 2));
    [[text, 1.1], [get, 1.35]].forEach(([el, from]) => show(el, out(seg(t, from, from + 0.8)), (1 - out(seg(t, from, from + 0.8))) * 16));
    nav.style.opacity = seg(t, 0.2, 0.8);
  }

  // ------------------------------------------------------------------ 2. draw it, ask for it, or leave a comment
  const how = $("#how");
  const howUI = { art: $(".art", how), lines: $$(".steps [data-wave]", how), copy: $$(".copy p", how), tool: $(".tool", how), ask: $(".ask", how), typed: $(".typed", how), caret: $(".caret", how), count: $(".count", how), thread: $(".thread", how), reply: $(".re", how), answer: $(".ans", how), you: $(".cur.me", how), codex: $(".cur.ai", how), pin: $(".pin", how) };
  const ASK = howUI.typed.textContent;
  const FIRST = ringAt(PLAIN, 0.5 / PLAIN.length);
  /** The point at x (0 to 1) along a ring's outline. */
  function along({ p }, x) {
    const i = Math.min(3, (x * 4) | 0);
    const t = Math.min(0.9999, x) * 4 - i;
    const pts = [[p[0], p[1]], [p[6], p[7]], [p[10], p[11]], [p[14], p[15]], [p[18], p[19]]];
    const ins = [[p[4], p[5]], [p[8], p[9]], [p[12], p[13]], [p[16], p[17]]];
    const c1 = i ? [2 * pts[i][0] - ins[i - 1][0], 2 * pts[i][1] - ins[i - 1][1]] : [p[2], p[3]];
    const u = 1 - t;
    return [0, 1].map((j) => u * u * u * pts[i][j] + 3 * u * u * t * c1[j] + 3 * u * t * t * ins[i][j] + t * t * t * pts[i + 1][j]);
  }
  const say = (el, text) => el.textContent !== text && (el.textContent = text);

  function howItWorks(t) {
    if (!onScreen(how)) return;
    const raw = still ? 0.97 : through(how);
    const p = clamp(raw);
    const ui = howUI;
    const s = sheet(ui.art);
    const { c, w, h } = s;
    const draw = sine(seg(raw, -0.07, 0.19));
    const typing = seg(p, 0.235, 0.33);
    const repeat = sine(seg(p, 0.335, 0.48));
    const twist = inOut(seg(p, 0.47, 0.59));
    const green = seg(p, 0.72, 0.9);

    // Close on the shape while you draw it, then back to see the whole ring.
    const [CX, CY] = phone ? [w / 2, (h + 84) / 2 + (h < 720 ? 8 : 24)] : [w / 2 + Math.min(312, w * 0.217), h * 0.515];
    const room = phone ? Math.min(w * 1.16, (h - 420) * 1.02) : Math.min(h, w * 0.625, 960);
    const back = inOut(seg(p, 0.27, 0.47));
    const start = middle(FIRST);
    const scale = zoom(room * 0.003, room * 0.00121, back) * lerp(1, 1.02, twist);
    const [ax, ay] = [lerp(start[0], 320, back), lerp(start[1], 318, back)];
    const at = ([x, y]) => [CX + (x - ax) * scale, CY + (y - ay) * scale];
    frameOn(s, CX, CY, scale, ax, ay);
    const n = Math.round(lerp(PLAIN.length, N, twist));
    const count = lerp(1, n, repeat);
    const shape = (u) => (twist <= 0 ? ringAt(PLAIN, u) : twist >= 1 ? twisted(u) : between(ringAt(PLAIN, u), twisted(u), twist));
    if (repeat > 0) rings(c, { n, show: count, flow: t * 2.2, ring: shape, green: (u) => (green <= 0 ? 0 : green >= 1 ? 1 : inOut(clamp((green * 1.12 - u) / 0.1))) });
    const alone = repeat <= 0 ? 1 : 1 - seg(count, 1, 8);
    if (alone > 0) {
      const q = FIRST.p;
      trace(c, q);
      c.globalAlpha = alone;
      c.lineWidth = 3 / scale;
      c.lineCap = "round";
      c.strokeStyle = "#ffa156";
      c.setLineDash([620 * draw, 2000]);
      c.stroke();
      c.setLineDash([]);
      c.globalAlpha = alone * 0.12 * seg(p, 0.17, 0.22);
      c.fillStyle = "#ff7832";
      c.fill();
      // Its points and handles, as the pen leaves them.
      const points = [[q[16], q[17], q[0], q[1], q[2], q[3]], [0, 0, q[6], q[7], 0, 0], [q[8], q[9], q[10], q[11], 2 * q[10] - q[8], 2 * q[11] - q[9]], [0, 0, q[14], q[15], 0, 0]];
      points.forEach(([x0, y0, x, y, x1, y1], i) => {
        const on = clamp((draw - i * 0.25) * 9) * (1 - seg(p, 0.27, 0.33));
        if (on <= 0) return;
        c.globalAlpha = on;
        if (i % 2 === 0) {
          c.strokeStyle = c.fillStyle = "#7fb0ff";
          c.lineWidth = 1.5 / scale;
          c.beginPath();
          c.moveTo(x0, y0);
          c.lineTo(x1, y1);
          c.stroke();
          for (const [hx, hy] of [[x0, y0], [x1, y1]]) {
            c.beginPath();
            c.arc(hx, hy, 5 / scale, 0, 7);
            c.fill();
          }
        }
        const k = 6.5 / scale;
        c.fillStyle = "#fff";
        c.strokeStyle = "#478cff";
        c.lineWidth = 2 / scale;
        c.beginPath();
        c.rect(x - k, y - k, 2 * k, 2 * k);
        c.fill();
        c.stroke();
      });
      c.globalAlpha = 1;
    }

    // The words: the step you're on is lit, the ones behind it dim, the ones to come are hairlines.
    const here = entered(how, 0.75, 0.1);
    const turns = [seg(p, 0.215, 0.265), seg(p, 0.585, 0.635)];
    [[here, turns[0], 0], [turns[0], turns[1], 0.3 * here], [turns[1], 0, 0.3 * here]].forEach(([on, after, before], i) => wave(ui.lines[i], on, lerp(before, 0.3, after), still ? 1 : lerp(1, 0.3, after)));
    [[-0.1, 0.22], [0.25, 0.59], [0.62, 2]].forEach(([a, b], i) => show(ui.copy[i], seg(p, a, a + 0.03) * (1 - seg(p, b - 0.02, b)) * (i ? 1 : here), (1 - out(seg(p, a, a + 0.04))) * 14 - seg(p, b - 0.02, b) * 10));
    show(ui.tool, here * (1 - seg(p, 0.2, 0.225)), (1 - out(here)) * 20);
    show(ui.ask, seg(p, 0.235, 0.26) * (1 - seg(p, 0.585, 0.605)), (1 - out(seg(p, 0.235, 0.27))) * 20);
    say(ui.typed, ASK.slice(0, Math.round(typing * ASK.length)));
    ui.caret.style.opacity = typing < 1 ? 1 : 0;
    say(ui.count, typing < 1 ? "Codex is connected" : repeat < 1 ? `Codex is drawing: ${Math.round(count)} rings` : twist < 1 ? `Codex is twisting: ${Math.round(count)} rings` : `Codex drew ${N} rings`);
    show(ui.thread, seg(p, 0.625, 0.66), (1 - out(seg(p, 0.625, 0.66))) * 20);
    const reply = seg(p, 0.685, 0.715);
    Object.assign(ui.reply.style, { opacity: reply, height: `${out(reply) * 48}px`, marginTop: `${out(reply) * 18}px` });
    say(ui.answer, green >= 1 ? `Done. All ${N} rings are green.` : `Making them green: ${Math.round(clamp(green * 1.06) * N)} of ${N}`);

    // Who's doing it: you draw, Codex repeats, you leave a comment, Codex answers it.
    const pin = at([232, 200]);
    if (p < 0.5) {
      const tip = at(along(FIRST, draw));
      const off = out(seg(p, 0.2, 0.25));
      put(ui.you, tip[0] + 70 * off * (phone ? 0.4 : 1), tip[1] + 40 * off, here * (1 - seg(p, 0.28, 0.33)));
    } else {
      const y = out(seg(p, 0.6, 0.64));
      put(ui.you, lerp(pin[0] + (phone ? 120 : 260), pin[0] + 6, y), lerp(pin[1] + 200, pin[1] + 4, y), seg(p, 0.6, 0.615) * (1 - seg(p, 0.66, 0.69)));
    }
    put(ui.pin, pin[0], pin[1] - ui.pin.offsetHeight, seg(p, 0.628, 0.64), lerp(0.4, 1, out(seg(p, 0.628, 0.65))));
    if (green > 0) {
      const [x, y] = at(middle(twisted(Math.min(0.995, green))));
      put(ui.codex, x + 20, y + 16, seg(p, 0.71, 0.73) * (1 - seg(p, 0.93, 0.96)));
    } else {
      const [x, y] = at(middle(shape((repeat * (n - 1)) / n)));
      const i = out(seg(p, 0.31, 0.345));
      put(ui.codex, lerp(phone ? w * 0.2 : w * 0.5, x + 22, i), lerp(h * 0.86, y + 18, i), seg(p, 0.31, 0.325) * (1 - seg(p, 0.59, 0.61)));
    }
  }

  // ------------------------------------------------------------------ 3. sideways: your work in, the code out
  const strip = $("#strip");
  const track = $(".track", strip);
  const [wordsIn, wordsOut] = $$(".big", strip).map((el) => ({ el, lines: $$("[data-wave]", el) }));
  let travel = 0;

  // The drawing as it was at each step of the scene before this one. Each is painted once, at its size.
  const STAGES = {
    shape({ c }) {
      trace(c, ringAt(PLAIN, 0.5 / PLAIN.length).p);
      c.fillStyle = "rgb(255 120 50 / 0.16)";
      c.fill();
      c.strokeStyle = "#ffa156";
      c.lineWidth = 5;
      c.stroke();
    },
    plain: ({ c }) => rings(c, { n: PLAIN.length, flow: 0.5, ring: (u) => ringAt(PLAIN, u), green: () => 0 }),
    twist: ({ c }) => rings(c, { flow: 0.5, green: () => 0 }),
    green: ({ c }) => rings(c, { flow: 0.5 }),
  };
  function paintDrawings() {
    for (const canvas of $$("[data-draw]", strip)) {
      const s = sheet(canvas);
      frameOn(s, s.w / 2, s.h / 2, s.w / 640);
      STAGES[canvas.dataset.draw](s);
    }
  }

  // The photo, sharpening from 5 blocks across to 80 and then itself as `q` goes from 0 to 1.
  const photo = { img: $(".picture .view > img", strip), canvas: $(".picture .view > canvas", strip), blocks: [] };
  function sharpen(q) {
    const { img, canvas, blocks } = photo;
    canvas.style.visibility = q < 1 && img.naturalWidth ? "" : "hidden";
    if (q >= 1 || !img.naturalWidth) return;
    const { c, w, h } = sheet(canvas, 1);
    // The part of the photo that shows, as object-fit: cover crops it.
    const k = Math.max(w / img.naturalWidth, h / img.naturalHeight);
    const [sw, sh] = [w / k, h / k];
    const sx = (img.naturalWidth - sw) * (phone ? 0.47 : 0.5);
    const at = q * 5;
    c.imageSmoothingEnabled = false;
    for (const i of [Math.floor(at), Math.floor(at) + 1]) {
      const alpha = i > at ? at % 1 : 1;
      if (alpha <= 0) continue;
      c.globalAlpha = alpha;
      if (i >= 5) {
        c.imageSmoothingEnabled = true;
        c.drawImage(img, sx, img.naturalHeight - sh, sw, sh, 0, 0, w, h);
        continue;
      }
      const across = 5 * 2 ** i;
      const down = Math.round((across * h) / w);
      const small = (blocks[i] ??= document.createElement("canvas"));
      if (small.width !== across || small.height !== down) {
        Object.assign(small, { width: across, height: down });
        const sc = small.getContext("2d");
        sc.imageSmoothingQuality = "high";
        sc.drawImage(img, sx, img.naturalHeight - sh, sw, sh, 0, 0, across, down);
      }
      c.drawImage(small, 0, 0, w, h);
    }
    c.globalAlpha = 1;
  }
  photo.img.addEventListener("load", () => ((pictures[1].at = -1), run()));

  // How far in each picture is: 0 as it arrives on the right, 1 once it's in the middle.
  const pictures = $$("figure", strip).map((el) => ({ el, at: -1, left: 0, width: 0 }));
  const said = $(".said", strip);
  const SAID = said.textContent;

  // Point at a version (or tap it, or tab to it) and it opens; leave, and it's the current one again.
  const versions = $$(".ver", strip);
  const openVersion = (k) =>
    versions.forEach((v, i) => {
      v.setAttribute("aria-pressed", String(i === k));
      v.classList.toggle("after", i > k);
    });
  versions.forEach((v, i) => {
    // Only when the pointer itself moves: cards sliding under a resting one don't count.
    v.addEventListener("pointermove", (e) => e.pointerType === "mouse" && (e.movementX || e.movementY) && openVersion(i));
    v.addEventListener("click", () => openVersion(i));
    v.addEventListener("focus", () => v.matches(":focus-visible") && openVersion(i));
  });
  const row = versions[0].parentElement;
  row.addEventListener("pointerleave", (e) => e.pointerType === "mouse" && openVersion(versions.length - 1));
  row.addEventListener("focusout", (e) => row.contains(e.relatedTarget) || openVersion(versions.length - 1));

  // Drag the cut, anywhere on the picture with a mouse and by its handle with a finger, or use the arrow keys.
  const cutView = $(".source .view", strip);
  const cut = $(".cut", cutView);
  const cutTo = (at) => {
    const v = clamp(at, 0.04, 0.96);
    cutView.parentElement.style.setProperty("--at", `${(v * 100).toFixed(2)}%`);
    cut.setAttribute("aria-valuenow", String(Math.round(v * 100)));
  };
  let grip = null;
  const dragged = (e) => {
    const r = cutView.getBoundingClientRect();
    return phone ? (e.clientY - r.top) / r.height : (e.clientX - r.left) / r.width;
  };
  cutView.addEventListener("pointerdown", (e) => {
    const held = cut.contains(e.target);
    if (e.button || (e.pointerType !== "mouse" && !held)) return;
    e.preventDefault();
    // Taking hold of the handle doesn't move it; pressing anywhere else brings it there.
    grip = held ? cut.getAttribute("aria-valuenow") / 100 - dragged(e) : 0;
    cutView.setPointerCapture(e.pointerId);
    cutTo(dragged(e) + grip);
  });
  cutView.addEventListener("pointermove", (e) => grip !== null && cutTo(dragged(e) + grip));
  for (const end of ["pointerup", "pointercancel"]) cutView.addEventListener(end, () => (grip = null));
  cut.addEventListener("keydown", (e) => {
    const by = { ArrowLeft: -0.05, ArrowUp: -0.05, ArrowRight: 0.05, ArrowDown: 0.05, Home: -1, End: 1 }[e.key];
    if (!by) return;
    e.preventDefault();
    cutTo(cut.getAttribute("aria-valuenow") / 100 + by);
  });

  function sideways() {
    if (!onScreen(strip)) return;
    const x = still ? 0 : seg(clamp(through(strip)), 0.03, 0.97) * travel;
    if (!still) track.style.transform = `translateX(${(-x).toFixed(2)}px)`;
    for (const f of pictures) {
      const p = still ? 1 : sine(seg(vw + x - f.left, vw * 0.12, vw * 0.5 + f.width * 0.46));
      if (Math.abs(p - f.at) < 0.0005) continue;
      f.at = p;
      f.el.style.setProperty("--p", p.toFixed(4));
      if (f.el.contains(said)) {
        say(said, SAID.slice(0, Math.round(seg(p, 0.02, 0.6) * SAID.length)));
        sharpen(seg(p, 0.08, 0.92));
      }
    }
    const e = entered(strip, 0.8, 0.1);
    wordsIn.lines.forEach((l, i) => wave(l, seg(e, i * 0.2, 0.8 + i * 0.2)));
    const left = wordsOut.el.getBoundingClientRect().left;
    wordsOut.lines.forEach((l, i) => wave(l, still ? 1 : seg(vw * (1.02 - i * 0.06) - left, 0, vw * 0.5)));
  }

  // ------------------------------------------------------------------ 4. the agents, pricing
  // The names go past on their own (landing.css); they need enough copies to fill the widest screen.
  const list = $("#names ul");
  for (let i = 0; i < 3; i++) {
    const copy = list.cloneNode(true);
    copy.setAttribute("aria-hidden", "true");
    list.after(copy);
  }
  // They only move while they're on screen, so whoever scrolls here sees them from the first one.
  new IntersectionObserver(([e]) => e.target.classList.toggle("on", e.isIntersecting), { threshold: 1 }).observe(list.closest("section"));
  const apps = $(".apps");
  const answers = $$(".win", apps).map((w) => $$("[data-step]", w));
  const agentsHead = $("#agents h2");
  const agentsLines = $$("[data-wave]", agentsHead);
  const agentsWhole = { letters: agentsLines.flatMap((l) => l.letters) };
  const priceLine = $("#pricing [data-wave]");

  function agents() {
    if (onScreen($("#agents"))) {
      const e = entered(agentsHead, 0.98, 0.66);
      // Side by side on a wide screen, the two halves fill in as the one line they are.
      if (agentsLines[0].offsetTop === agentsLines[1].offsetTop) wave(agentsWhole, e);
      else agentsLines.forEach((l, i) => wave(l, seg(e, i * 0.25, 0.75 + i * 0.25)));
      // What you asked is already there in all three; the answers play, one app just after the other.
      const q = still ? 1 : clamp((vh * 0.66 - apps.getBoundingClientRect().top) / (vh * 0.46));
      answers.forEach((steps, a) =>
        steps.forEach((el, i) => {
          const s = seg(q, a * 0.14 + i * 0.12, a * 0.14 + i * 0.12 + 0.2);
          show(el, s, (1 - out(s)) * 10);
        }),
      );
    }
  }

  // Pricing's ground is the drawing, opened out: its lines rise behind the plans, from black through its
  // greens to lime, and as the plans leave they close up into the ring the ending starts from.
  const pricing = $("#pricing");
  const plans = $(".plans", pricing);
  const lines = $("#lines");
  const BLACK = [16, 17, 19];
  const OPEN = [...FILLS, [186, 232, 50]];
  let closed = 0;

  function price(t) {
    const r = pricing.getBoundingClientRect();
    closed = still ? 0 : sine(seg(through(end), 0.02, 0.36));
    if (r.top < vh && r.bottom > 0) wave(priceLine, entered(priceLine, 0.95, 0.55));
    // They start just above the plans, never behind the words, and stay when the plans scroll on.
    const first = Math.max(plans.getBoundingClientRect().top - 16, still ? -1e9 : vh * 0.13);
    const here = first < vh && r.bottom > 0 && closed < 1;
    lines.style.visibility = here ? "visible" : "hidden";
    if (!here) return;
    const { c, w, h } = sheet(lines);
    // Further apart as they come up, then closer.
    const deep = first + (still ? (r.bottom - first) * 1.3 : vh * lerp(1.25, 0.66, out(seg(vh - first, 0, vh * 0.7))));
    const late = closed ** 2; // the colour goes after the shape, so it stays bright while it's big
    const place = ringPlace(w, held(end).offsetHeight);
    const [cos, sin] = [Math.cos(ENDING_TURN) * place.scale, Math.sin(ENDING_TURN) * place.scale];
    const line = (u) => {
      const p = ellipse(w / 2 + Math.sin(u * 3.6 + 0.2 + t * 0.14) * w * 0.15, lerp(first, deep, Math.pow(u, 1.12)) + vh * 1.5, w * lerp(1.12, 0.8, u), vh * 1.5, 0.07 * Math.sin(u * 4.4 - 0.6 + t * 0.11));
      const ring = twisted(u);
      const tone = ring.t + endingGlow(u, t);
      const colours = {
        fill: mix(BLACK, ramp(OPEN, lerp(u, clamp(tone) * 0.75, late)), lerp(clamp(u * 4 + 0.15), 1, late)),
        line: mix(BLACK, ramp(LINES, lerp(u * 0.92, tone, late)), lerp(clamp(0.35 + u * 1.4), 1, late)),
      };
      if (closed <= 0) return { p, w: 1.4, t: u, ...colours };
      const there = ring.p.map((v, i, q) => (i % 2 ? place.y + (q[i - 1] - 320) * sin + (v - 320) * cos : place.x + (v - 320) * cos - (q[i + 1] - 320) * sin));
      return { p: mix(p, there, closed), w: lerp(1.4, ring.w * place.scale, closed), t: u, ...colours };
    };
    if (still) {
      c.beginPath();
      c.rect(0, 0, w, Math.round(r.bottom));
      c.clip();
    }
    // The ring has three times the lines: the others come in as it closes.
    const seen = (u, id) => lerp(clamp(u * 5 + 0.25), 1, closed) * (id % 3 ? closed : 1);
    rings(c, { flow: t * 2.4, ring: line, seen, green: () => 0, fill: lerp(0.9, 0.29, late) });
    if (still) {
      // Nothing to close up into here, so it fades to the page.
      const fade = c.createLinearGradient(0, r.bottom - 170, 0, r.bottom - 6);
      fade.addColorStop(0, "rgb(16 17 19 / 0)");
      fade.addColorStop(1, "rgb(16 17 19)");
      c.fillStyle = fade;
      c.fillRect(0, r.bottom - 170, w, 180);
    }
  }

  // ------------------------------------------------------------------ 5. the ending: one shape again, and it's yours
  const end = $("#end");
  const endUI = { art: $(".art", end), lines: $$("[data-wave]", end), get: $(".get", end), you: $(".cur.me", end) };
  const TRAIL = 96;
  const EVERY = 0.034;
  const trail = [];
  let last = 0;
  const ENDING_TURN = -0.17;
  const endingGlow = (u, t) => 0.15 * Math.sin(u * Math.PI * 2 - t * 0.9);
  /** Where the ending's drawing is, and its size, in a window this big. */
  function ringPlace(w, H) {
    const h = phone ? Math.min(w * 1.06, H * 0.5) : Math.min(H, w * 0.625, 960);
    return { x: phone ? w / 2 : w - pad - h * 0.36, y: phone ? H * 0.68 : H * 0.5, h, scale: h * 0.00142 };
  }

  function ending(t) {
    if (!onScreen(end)) return;
    const r = end.getBoundingClientRect();
    // It's held in place under the plans, unseen, until the lines behind them have closed up into its ring.
    const covered = !still && closed < 1;
    held(end).style.visibility = covered ? "hidden" : "";
    if (covered) return;
    const p = still ? 1 : seg(through(end), 0.36, 1);
    const s = sheet(endUI.art);
    const { c, w, h: H, d } = s;
    const { x: CX, y: CY, h, scale } = ringPlace(w, H);
    const undo = sine(seg(p, 0.06, 0.5));
    const yours = inOut(seg(p, 0.46, 0.62));
    const length = sine(seg(p, 0.6, 0.86)) * TRAIL;

    // The shape wanders on its own until a pointer comes; then it follows that.
    const wander = (q) => [CX + Math.sin(q * 0.82) * h * 0.225, CY + Math.sin(q * 1.64 + 0.5) * h * 0.2];
    if (!trail.length || t - last > 0.5) {
      trail.length = 0;
      for (let i = 0; i <= TRAIL + 2; i++) trail.push(wander(t - i * EVERY));
      last = t;
    }
    const led = !still && yours >= 1 && performance.now() - pointer.at < 2500 && pointer.y > r.top && pointer.y < r.bottom;
    const goal = led ? [pointer.x, pointer.y - held(end).getBoundingClientRect().top] : wander(t);
    const dt = Math.min(0.1, Math.max(0, t - last));
    last = t;
    const from = [...trail[0]];
    const pull = led ? 1 - Math.exp(-dt * 9) : 1 - Math.exp(-dt * 6);
    const head = [lerp(from[0], goal[0], pull), lerp(from[1], goal[1], pull)];
    trail[0] = head;
    // A ring is left behind every so often, evenly, however slowly the frames come.
    ending.due = (ending.due ?? 0) + dt;
    while (ending.due >= EVERY) {
      ending.due -= EVERY;
      trail.splice(1, 0, mix(head, from, dt ? clamp(ending.due / dt) : 0));
      trail.length = Math.min(trail.length, TRAIL + 3);
    }

    if (undo < 1) {
      frameOn(s, CX, CY, scale);
      turn(c, (p * 0.35 + ENDING_TURN) * (1 - yours));
      rings(c, { show: Math.max(1, lerp(N, 1, undo)), flow: t * 2.4, glow: (u) => endingGlow(u, t) });
    }
    const seen = seg(p, 0.44, 0.5);
    if (seen > 0) {
      const first = middle(TWISTED[0]);
      const home = [CX + (first[0] - 320) * scale, CY + (first[1] - 320) * scale];
      c.setTransform(d, 0, 0, d, 0, 0);
      const spot = (i) => trail[Math.min(trail.length - 1, i)];
      let angle = ending.angle ?? 0;
      const angles = [];
      for (let i = 0; i <= length; i++) {
        const [a, b] = [spot(i + 2), spot(i)];
        const far = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (far > 1.2) angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
        if (i === 0) {
          // Turn the near end gently, whatever the pointer does.
          const was = ending.angle ?? angle;
          const by = Math.atan2(Math.sin(angle - was), Math.cos(angle - was));
          angle = ending.angle = was + by * (1 - Math.exp(-dt * 10));
        }
        angles.push(angle);
      }
      for (let i = Math.floor(length); i >= 0; i--) {
        const f = i / TRAIL;
        const at = i ? spot(i) : mix(home, head, yours);
        const size = h * lerp(0.135, 0.085, f);
        trace(c, ellipse(at[0], at[1], size * 0.62, size, angles[i] * yours - 1.1 * (1 - yours)));
        const a = seen * (i ? Math.min(1, (1 - f) * 1.6) : 1);
        const tone = 1 - f * 1.05;
        c.globalAlpha = a * 0.29;
        c.fillStyle = rgb(ramp(FILLS, tone));
        c.fill();
        c.globalAlpha = a;
        c.strokeStyle = i ? rgb(ramp(LINES, tone)) : "#d7ff3f";
        c.lineWidth = i ? lerp(2.4, 1.2, f) : 2.6;
        c.stroke();
      }
      c.globalAlpha = 1;
      const at = mix(home, head, yours);
      put(endUI.you, at[0] + (led ? 0 : h * 0.05), at[1] + (led ? 0 : h * 0.05), still ? 0 : seen);
      endUI.you.classList.toggle("led", led);
    } else endUI.you.style.opacity = 0;

    const q = seg(p, 0.3, 0.62);
    endUI.lines.forEach((l, i) => wave(l, seg(q, i * 0.25, 0.75 + i * 0.25)));
    show(endUI.get, seg(p, 0.52, 0.62), (1 - out(seg(p, 0.52, 0.62))) * 16);
  }

  // ------------------------------------------------------------------ running it
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  // Everything the scenes move; cleared when the page goes back to its plain layout.
  const moved = [page, desk, track, openUI.nav, openUI.text, openUI.get, openUI.capText];

  function measure() {
    const w = root.clientWidth;
    const turned = w !== vw;
    vw = w;
    vh = innerHeight;
    phone = vw < 760;
    pad = parseFloat(getComputedStyle($(".bar > div")).paddingLeft);
    const plain = calm.matches || (vh < 560 && vw > vh);
    root.classList.toggle("motion", !plain);
    if (plain && !still) moved.forEach((el) => el.removeAttribute("style"));
    if (plain !== still) openUI.settled = false;
    still = plain;
    // The sideways scene is as tall as its cards are wide. A phone's bars coming and going change only
    // the height, and that mustn't move the page.
    if (turned) paintDrawings();
    if (still) strip.style.height = "";
    else if (turned || !strip.style.height) {
      travel = track.scrollWidth - vw;
      for (const f of pictures) Object.assign(f, { left: f.el.offsetLeft, width: f.el.offsetWidth, at: -1 });
      strip.style.height = `${Math.round(travel * 1.05 + held(strip).offsetHeight * 1.15)}px`;
    }
  }

  const frame = (t) => {
    opening(t);
    howItWorks(t);
    sideways();
    agents();
    price(t);
    ending(t);
  };

  let began = 0;
  let asked = 0;
  function loop(now) {
    asked = 0;
    if (!still) {
      pointer.px += (clamp(pointer.x / vw - 0.5, -0.5, 0.5) * (pointer.at > 0 ? 1 : 0) - pointer.px) * 0.06;
      pointer.py += (clamp(pointer.y / vh - 0.5, -0.5, 0.5) * (pointer.at > 0 ? 1 : 0) - pointer.py) * 0.06;
    }
    frame(still ? 30 : (now - began) / 1000);
    if (!still) run();
  }
  const run = () => {
    if (!asked) asked = requestAnimationFrame(loop);
  };

  function start() {
    if (began) return;
    measure();
    // Come back part-way down the page and the opening has already happened.
    began = performance.now() - (scrollY > 40 ? 6000 : 0);
    root.classList.add("ready");
    addEventListener("resize", () => (measure(), run()), { passive: true });
    addEventListener("scroll", run, { passive: true });
    calm.addEventListener("change", () => (measure(), run()));
    run();

    // Smooth scrolling on a computer, with the page's own links going through it.
    const lenis = !still && window.Lenis ? new window.Lenis({ lerp: 0.12, autoRaf: true }) : null;
    for (const a of $$('a[href^="#"]')) {
      a.addEventListener("click", (e) => {
        const target = a.hash === "#top" ? null : $(a.hash);
        if (a.hash !== "#top" && !target) return;
        e.preventDefault();
        const top = target ? target.getBoundingClientRect().top + scrollY - (parseFloat(getComputedStyle(target).scrollMarginTop) || 0) : 0;
        if (lenis && !still) lenis.scrollTo(top, { duration: 1.6 });
        else scrollTo({ top, behavior: "auto" });
        history.replaceState(null, "", target ? a.hash : location.pathname);
      });
    }
  }
  // The letters are drawn by weight, so they wait for the font, but not for long.
  Promise.race([document.fonts?.ready ?? Promise.resolve(), new Promise((r) => setTimeout(r, 1500))]).then(start);
})();
