// Smart grouped tooltips with Linear-style warm-up timing and styled <kbd> shortcut chips.
// Delegated once at document level so every existing title="..." control across Glassine
// gets instant grouped handoffs without touching 400+ call sites.
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { html } from "./controls.js";

const OPEN_DELAY = 480;
const ICON_DELAY = 260;
const WARM_WINDOW = 350;
const LEAVE_GRACE = 90;
const GAP = 7;

const NAMED_KEY = /^(Esc|Escape|Enter|Return|Space|Tab|Del|Delete|Backspace|Home|End|PgUp|PgDn)$/i;

/** Parse trailing shortcut in parentheses, e.g. "Undo (⌘Z)" -> { text: "Undo", keys: ["⌘", "Z"] }. */
export function parseTipText(raw, explicitKbd) {
  const s = String(raw ?? "").trim();
  if (!s) return { text: "", keys: [] };
  if (explicitKbd) return { text: s, keys: splitKeys(explicitKbd) };
  const m = /^(.*?)\s+\(([^()]{1,24})\)$/.exec(s);
  if (!m) return { text: s, keys: [] };
  const body = m[1].trim();
  const cand = m[2].trim();
  if (!body || !looksLikeShortcut(cand)) return { text: s, keys: [] };
  return { text: body, keys: splitKeys(cand) };
}

function looksLikeShortcut(cand) {
  if (NAMED_KEY.test(cand)) return true;
  if (/^[A-Z0-9\[\]\\\/+\-=,.⏎↵⌫⇥⎋]$/.test(cand)) return true;
  if (/^[⌘⌥⇧⌃]+([A-Za-z0-9\[\]\\\/+\-=,.⏎↵⌫⇥⎋|]|Enter|Esc|Tab|Space)$/i.test(cand)) return true;
  // Windows' way, one modifier or several: Ctrl+Z, Ctrl+Shift+O, Ctrl+Alt+M, Ctrl+Plus, Ctrl+Enter.
  if (/^((Ctrl|Alt|Shift|Cmd)\+)+([A-Za-z0-9\[\]\\\/+\-=,.]|Enter|Esc|Tab|Space|Plus|Minus|Backspace|Delete)$/i.test(cand)) return true;
  return false;
}

function splitKeys(cand) {
  const s = String(cand ?? "").trim();
  if (!s) return [];
  if (NAMED_KEY.test(s)) return [s === "Escape" ? "Esc" : s];
  // macOS modifier glyph prefix like "⇧⌘Z", "⌥⌘H", "⌘\\", "⌃⌘M"
  const modMatch = /^([⌘⌥⇧⌃]+)(.+)$/.exec(s);
  if (modMatch) return [...modMatch[1], modMatch[2]];
  // Plus-separated combo like "Ctrl+Shift+Z" or "Ctrl++"
  if (/^(Ctrl|Alt|Shift|Cmd)\+/i.test(s)) {
    const parts = [];
    let rest = s;
    while (/^(Ctrl|Alt|Shift|Cmd)\+/i.test(rest)) {
      const p = /^(Ctrl|Alt|Shift|Cmd)\+/i.exec(rest);
      parts.push(p[1]);
      rest = rest.slice(p[0].length);
    }
    if (rest) parts.push(rest);
    return parts;
  }
  return [s];
}

function isFastTarget(el) {
  if (!el) return false;
  if (el.dataset?.tipFast !== undefined) return true;
  if (el.classList?.contains("icon-btn") || el.classList?.contains("bd-tbtn") || el.classList?.contains("bd-tchev") || el.classList?.contains("bd-resizer") || el.classList?.contains("bd-edge")) return true;
  return el.tagName === "BUTTON" && !el.textContent?.trim();
}

function isVerticalEdge(el, rect) {
  if (!el) return false;
  if (el.classList?.contains("bd-resizer") || el.classList?.contains("bd-edge")) return true;
  return rect.height > 120 && rect.width <= 14;
}

function findTipTarget(node) {
  let el = node instanceof Element ? node : node?.parentElement;
  while (el && el !== document.body && el !== document.documentElement) {
    // Never show Studio chrome tooltips on user artboard/layer HTML inside the canvas world.
    if (el.classList?.contains("bd-world")) return null;
    if (el instanceof HTMLElement) {
      const tip = el.dataset.tip || el.getAttribute("title") || el.dataset.tipSaved;
      if (tip && tip.trim()) return el;
    }
    el = el.parentElement;
  }
  return null;
}

let forceHideFn = null;
/** Immediately dismiss any visible or pending tooltip (e.g. when opening a context menu or dragging). */
export function hideTooltip() {
  forceHideFn?.();
}

export function TooltipHost() {
  const [tip, setTip] = useState(null); // { el, text, keys, instant, pointerY }
  const [pos, setPos] = useState(null); // { left, top, side, ox, oy, dx, dy }
  const boxRef = useRef(null);

  useEffect(() => {
    let openTimer = 0;
    let leaveTimer = 0;
    let activeEl = null;
    let shownEl = null;
    let warmUntil = 0;
    let lastPointerY = 0;
    let stashedEl = null;
    let stashedTitle = null;

    const restoreTitle = () => {
      if (stashedEl && stashedTitle != null) {
        if (stashedEl.isConnected && !stashedEl.hasAttribute("title")) {
          stashedEl.setAttribute("title", stashedTitle);
        }
        delete stashedEl.dataset.tipSaved;
      }
      stashedEl = null;
      stashedTitle = null;
    };

    const stashTitle = (el) => {
      if (stashedEl === el) return;
      restoreTitle();
      if (!el) return;
      const raw = el.getAttribute("title");
      if (raw) {
        stashedEl = el;
        stashedTitle = raw;
        el.dataset.tipSaved = raw;
        el.removeAttribute("title");
      }
    };

    const readText = (el) => {
      if (!el) return { text: "", keys: [] };
      const raw = el.dataset.tip || el.getAttribute("title") || (stashedEl === el ? stashedTitle : el.dataset.tipSaved) || "";
      return parseTipText(raw, el.dataset.kbd);
    };

    const hideNow = (keepWarm = false) => {
      clearTimeout(openTimer);
      clearTimeout(leaveTimer);
      openTimer = 0;
      leaveTimer = 0;
      if (shownEl && keepWarm) warmUntil = performance.now() + WARM_WINDOW;
      activeEl = null;
      shownEl = null;
      restoreTitle();
      setTip(null);
      setPos(null);
    };

    forceHideFn = () => hideNow(false);

    const showFor = (el, instant) => {
      if (!el?.isConnected) return hideNow(false);
      // Skip if disabled or obscured while resizing/dragging/menu open
      if (document.querySelector(".bd-app.resizing")) return hideNow(false);
      const parsed = readText(el);
      if (!parsed.text) return hideNow(false);
      shownEl = el;
      setTip({ el, text: parsed.text, keys: parsed.keys, instant, pointerY: lastPointerY });
    };

    const enter = (el, fromKeyboard = false) => {
      clearTimeout(leaveTimer);
      leaveTimer = 0;
      if (el === activeEl) return;
      clearTimeout(openTimer);
      openTimer = 0;
      activeEl = el;
      stashTitle(el);
      const now = performance.now();
      const warm = Boolean(shownEl) || now < warmUntil;
      if (warm) {
        showFor(el, true);
      } else {
        const delay = fromKeyboard ? 180 : isFastTarget(el) ? ICON_DELAY : OPEN_DELAY;
        openTimer = setTimeout(() => {
          openTimer = 0;
          if (activeEl === el) showFor(el, false);
        }, delay);
      }
    };

    const scheduleLeave = () => {
      clearTimeout(openTimer);
      openTimer = 0;
      activeEl = null;
      restoreTitle();
      if (!shownEl) return;
      clearTimeout(leaveTimer);
      leaveTimer = setTimeout(() => {
        leaveTimer = 0;
        if (!activeEl) hideNow(true);
      }, LEAVE_GRACE);
    };

    const onMouseOver = (e) => {
      if (e.buttons !== 0) return;
      if (document.querySelector(".bd-app.resizing")) return;
      lastPointerY = e.clientY;
      const target = findTipTarget(e.target);
      if (!target) {
        if (activeEl || shownEl) scheduleLeave();
        return;
      }
      // Don't show tooltips behind an open context menu for elements outside it.
      const menu = document.querySelector(".ctx-menu");
      if (menu && !menu.contains(target)) return;
      enter(target, false);
    };

    const onMouseMove = (e) => {
      lastPointerY = e.clientY;
      if (shownEl && !shownEl.isConnected) hideNow(false);
    };

    const onMouseOut = (e) => {
      if (!e.relatedTarget) scheduleLeave();
    };

    const onFocusIn = (e) => {
      // Only show tooltip on keyboard focus (not pointer clicks, which set data-clicked).
      const el = e.target;
      if (!(el instanceof HTMLElement)) return;
      if (el.dataset.clicked !== undefined) return;
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return;
      const target = findTipTarget(el);
      if (target === el) enter(target, true);
    };

    const onFocusOut = () => {
      if (activeEl || shownEl) hideNow(false);
    };

    const onDismiss = () => {
      if (activeEl || shownEl || stashedEl) hideNow(false);
    };

    const onKeyDown = (e) => {
      if (e.key === "Escape" || e.metaKey || e.ctrlKey || e.altKey || e.key.length === 1) {
        if (activeEl || shownEl) hideNow(false);
      }
    };

    document.addEventListener("mouseover", onMouseOver, true);
    document.addEventListener("mousemove", onMouseMove, { passive: true, capture: true });
    document.addEventListener("mouseout", onMouseOut, true);
    document.addEventListener("focusin", onFocusIn, true);
    document.addEventListener("focusout", onFocusOut, true);
    document.addEventListener("pointerdown", onDismiss, true);
    document.addEventListener("wheel", onDismiss, { passive: true, capture: true });
    document.addEventListener("scroll", onDismiss, { passive: true, capture: true });
    document.addEventListener("dragstart", onDismiss, true);
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("blur", onDismiss);

    return () => {
      forceHideFn = null;
      hideNow(false);
      document.removeEventListener("mouseover", onMouseOver, true);
      document.removeEventListener("mousemove", onMouseMove, true);
      document.removeEventListener("mouseout", onMouseOut, true);
      document.removeEventListener("focusin", onFocusIn, true);
      document.removeEventListener("focusout", onFocusOut, true);
      document.removeEventListener("pointerdown", onDismiss, true);
      document.removeEventListener("wheel", onDismiss, true);
      document.removeEventListener("scroll", onDismiss, true);
      document.removeEventListener("dragstart", onDismiss, true);
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("blur", onDismiss);
    };
  }, []);

  useLayoutEffect(() => {
    if (!tip?.el?.isConnected || !boxRef.current) return;
    const a = tip.el.getBoundingClientRect();
    if (!a.width && !a.height) return;
    const w = boxRef.current.offsetWidth || 120;
    const h = boxRef.current.offsetHeight || 26;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const pad = 8;
    const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

    if (isVerticalEdge(tip.el, a)) {
      const openRight = a.left < vw / 2;
      const left = openRight ? Math.min(vw - w - pad, a.right + 10) : Math.max(pad, a.left - w - 10);
      const cy = tip.pointerY > a.top && tip.pointerY < a.bottom ? tip.pointerY : a.top + a.height / 2;
      const top = clamp(cy - h / 2, pad, vh - h - pad);
      setPos({
        left: Math.round(left),
        top: Math.round(top),
        side: openRight ? "right" : "left",
        ox: openRight ? "0%" : "100%",
        oy: "50%",
        dx: openRight ? "-4px" : "4px",
        dy: "0px",
      });
      return;
    }

    const preferTop = Boolean(tip.el.closest(".bd-dock, .bd-sendbar")) || a.bottom + GAP + h > vh - pad;
    let side = preferTop ? "top" : "bottom";
    let top = side === "top" ? a.top - GAP - h : a.bottom + GAP;
    if (side === "top" && top < pad && a.bottom + GAP + h <= vh - pad) {
      side = "bottom";
      top = a.bottom + GAP;
    } else if (side === "bottom" && top + h > vh - pad && a.top - GAP - h >= pad) {
      side = "top";
      top = a.top - GAP - h;
    }
    top = clamp(top, pad, Math.max(pad, vh - h - pad));
    const anchorCx = a.left + a.width / 2;
    const left = clamp(anchorCx - w / 2, pad, Math.max(pad, vw - w - pad));
    const ox = `${Math.round(clamp(anchorCx - left, 10, Math.max(10, w - 10)))}px`;
    setPos({
      left: Math.round(left),
      top: Math.round(top),
      side,
      ox,
      oy: side === "top" ? "100%" : "0%",
      dx: "0px",
      dy: side === "top" ? "3px" : "-3px",
    });
  }, [tip]);

  if (!tip) return null;
  const style = pos
    ? {
        left: `${pos.left}px`,
        top: `${pos.top}px`,
        "--tip-ox": pos.ox,
        "--tip-oy": pos.oy,
        "--tip-dx": pos.dx,
        "--tip-dy": pos.dy,
      }
    : { left: "-9999px", top: "-9999px", opacity: 0 };

  return html`<div
    ref=${boxRef}
    class="gl-tip ${tip.instant ? "instant" : ""}"
    role="tooltip"
    data-side=${pos?.side ?? "bottom"}
    data-instant=${tip.instant ? "1" : "0"}
    style=${style}
  >
    <span class="gl-tip-txt">${tip.text}</span>
    ${tip.keys.length > 0 && html`<span class="gl-tip-kbds">${tip.keys.map((k, i) => html`<kbd key=${i}>${k}</kbd>`)}</span>`}
  </div>`;
}
