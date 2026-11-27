// Right-click menus with directional open origins, nested submenus, 2D safe-triangle hover
// corridors, keyboard navigation, and type-ahead jump.
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { html } from "./controls.js";
import { Icon } from "./icons.js";
import { S, set, useStore } from "./store.js";
import { hideTooltip } from "./tooltip.js";

function cleanItems(items) {
  return (items ?? [])
    .filter(Boolean)
    .map((it) => (it !== "-" && Array.isArray(it.children) ? { ...it, children: cleanItems(it.children) } : it))
    .filter((it, i, all) => it !== "-" || (i > 0 && i < all.length - 1 && all[i - 1] !== "-"));
}

/**
 * Open a menu at the pointer. `items`: {label, icon, kbd, run, children, danger, ai, disabled, hover}
 * or "-" for a divider; `hover(true/false)` is told when the item is pointed at (or keyboard-focused).
 */
export function openMenu(x, y, items) {
  hideTooltip();
  const clean = cleanItems(items);
  if (clean.length) set({ menu: { x, y, items: clean } });
}
export const closeMenu = () => S.menu && set({ menu: null });

/** Standard 2D point-in-triangle test (including boundary). */
function pointInTriangle(px, py, ax, ay, bx, by, cx, cy) {
  const cross = (x1, y1, x2, y2, x3, y3) => (x1 - x3) * (y2 - y3) - (x2 - x3) * (y1 - y3);
  const d1 = cross(px, py, ax, ay, bx, by);
  const d2 = cross(px, py, bx, by, cx, cy);
  const d3 = cross(px, py, cx, cy, ax, ay);
  const hasNeg = d1 < 0 || d2 < 0 || d3 < 0;
  const hasPos = d1 > 0 || d2 > 0 || d3 > 0;
  return !(hasNeg && hasPos);
}

export function ContextMenu() {
  const s = useStore();
  const m = s.menu;
  const ref = useRef(null);
  const subRef = useRef(null);
  const itemRefs = useRef([]);
  const [pos, setPos] = useState(null); // { x, y, ox, oy, dx, dy }
  const [active, setActive] = useState(-1);
  const [subIdx, setSubIdx] = useState(-1);
  const [subActive, setSubActive] = useState(-1);
  const [subPos, setSubPos] = useState(null); // { x, y, side, ox, oy, dx }

  // Pointer trail + grace timer for the 2D safe-triangle submenu corridor.
  const trailRef = useRef([]);
  const graceRef = useRef(0);
  const typeBufRef = useRef({ str: "", timer: 0 });

  const clearGrace = () => {
    if (graceRef.current) {
      clearTimeout(graceRef.current);
      graceRef.current = 0;
    }
  };

  useLayoutEffect(() => {
    clearGrace();
    trailRef.current = [];
    setSubIdx(-1);
    setSubActive(-1);
    setSubPos(null);
    if (!m || !ref.current) return;
    const w = ref.current.offsetWidth;
    const h = ref.current.offsetHeight;
    const flipX = m.x + w > innerWidth - 8;
    const flipY = m.y + h > innerHeight - 8;
    const x = flipX ? Math.max(8, m.x - w) : m.x;
    const y = flipY ? Math.max(8, innerHeight - h - 8) : m.y;
    setPos({
      x,
      y,
      ox: flipX ? "100%" : "0%",
      oy: flipY ? "100%" : "0%",
      dx: flipX ? "4px" : "-4px",
      dy: flipY ? "4px" : "-4px",
    });
    setActive(-1);
  }, [m]);

  // Position open submenu beside its parent row, flipping left if near the right viewport edge.
  useLayoutEffect(() => {
    if (!m || subIdx < 0 || !subRef.current) {
      setSubPos(null);
      return;
    }
    const rowEl = itemRefs.current[subIdx];
    const menuEl = ref.current;
    if (!rowEl || !menuEl) return;
    const rr = rowEl.getBoundingClientRect();
    const mr = menuEl.getBoundingClientRect();
    const sw = subRef.current.offsetWidth || 210;
    const sh = subRef.current.offsetHeight || 120;
    const openRight = mr.right + sw - 4 <= innerWidth - 8 || mr.left - sw + 4 < 8;
    const x = openRight ? Math.min(innerWidth - sw - 8, mr.right - 4) : Math.max(8, mr.left - sw + 4);
    const y = Math.max(8, Math.min(innerHeight - sh - 8, rr.top - 5));
    const oy = `${Math.round(Math.max(12, Math.min(sh - 12, rr.top + rr.height / 2 - y)))}px`;
    setSubPos({
      x: Math.round(x),
      y: Math.round(y),
      side: openRight ? "right" : "left",
      ox: openRight ? "0%" : "100%",
      oy,
      dx: openRight ? "-4px" : "4px",
    });
  }, [m, subIdx]);

  const subItems = m && subIdx >= 0 && m.items[subIdx]?.children?.length ? m.items[subIdx].children : null;

  const runItem = (it) => {
    if (!it || it === "-" || it.disabled) return;
    if (it.children?.length && !it.run) {
      const idx = m?.items.indexOf(it) ?? -1;
      if (idx >= 0) {
        setActive(idx);
        setSubIdx(idx);
        const firstLive = it.children.findIndex((c) => c !== "-" && !c.disabled);
        setSubActive(firstLive);
      }
      return;
    }
    closeMenu();
    it.run?.();
  };

  // Safe-triangle test: is the pointer traveling diagonally toward the currently open submenu?
  const movingTowardSubmenu = (cx, cy) => {
    if (subIdx < 0 || !subRef.current || !subPos) return false;
    const sr = subRef.current.getBoundingClientRect();
    if (!sr.width || !sr.height) return false;
    const trail = trailRef.current;
    if (!trail.length) return false;
    const now = performance.now();
    // Pick a recent point ~35-180ms back (or the oldest kept point) as the triangle apex.
    const apex = trail.find((p) => now - p.t >= 30 && now - p.t <= 220) ?? trail[0];
    if (!apex) return false;
    const edgeX = subPos.side === "right" ? sr.left : sr.right;
    // Must be generally advancing horizontally toward (or holding steady along) the submenu edge.
    const advancing = subPos.side === "right" ? cx >= apex.x - 3 : cx <= apex.x + 3;
    if (!advancing) return false;
    const padY = 16;
    return pointInTriangle(cx, cy, apex.x, apex.y, edgeX, sr.top - padY, edgeX, sr.bottom + padY);
  };

  const activateParentRow = (i) => {
    clearGrace();
    setActive(i);
    const it = m?.items[i];
    if (it && it !== "-" && !it.disabled && it.children?.length) {
      setSubIdx(i);
      setSubActive(-1);
    } else {
      setSubIdx(-1);
      setSubActive(-1);
    }
  };

  const onParentHover = (i, e) => {
    const it = m?.items[i];
    if (!it || it === "-" || it.disabled) return;
    if (subIdx >= 0 && subIdx !== i && movingTowardSubmenu(e.clientX, e.clientY)) {
      // Inside the 2D safe triangle: keep the submenu open while the user crosses diagonally,
      // and only switch to the sibling if they settle there for 260ms.
      clearGrace();
      graceRef.current = setTimeout(() => {
        graceRef.current = 0;
        activateParentRow(i);
      }, 260);
      return;
    }
    activateParentRow(i);
  };

  useEffect(() => {
    if (!m) return;
    const away = (e) => !ref.current?.contains(e.target) && !subRef.current?.contains(e.target) && closeMenu();
    const track = (e) => {
      const now = performance.now();
      const arr = trailRef.current;
      arr.push({ x: e.clientX, y: e.clientY, t: now });
      while (arr.length > 6 || (arr.length > 2 && now - arr[0].t > 260)) arr.shift();
    };
    const findTypeAhead = (list, cur, ch) => {
      const tb = typeBufRef.current;
      clearTimeout(tb.timer);
      tb.str = (tb.str + ch.toLowerCase()).slice(0, 24);
      tb.timer = setTimeout(() => {
        tb.str = "";
        tb.timer = 0;
      }, 550);
      const q = tb.str;
      const live = list.map((it, i) => (it !== "-" && !it.disabled ? i : -1)).filter((i) => i >= 0);
      if (!live.length) return -1;
      const ordered = cur >= 0 ? [...live.filter((i) => i > cur), ...live.filter((i) => i <= cur)] : live;
      const prefix = ordered.find((i) => String(list[i].label ?? "").toLowerCase().startsWith(q));
      if (prefix !== undefined) return prefix;
      // If repeating same single char, cycle matches starting with that char.
      if (q.length > 1 && new Set(q).size === 1) {
        const single = ordered.find((i) => String(list[i].label ?? "").toLowerCase().startsWith(q[0]));
        if (single !== undefined) return single;
      }
      const sub = ordered.find((i) => String(list[i].label ?? "").toLowerCase().includes(q));
      return sub !== undefined ? sub : -1;
    };

    const key = (e) => {
      const inSub = Boolean(subItems && subActive >= 0);
      const list = inSub ? subItems : m.items;
      const live = list.map((it, i) => (it !== "-" && !it.disabled ? i : -1)).filter((i) => i >= 0);

      if (e.key === "Escape") {
        if (subIdx >= 0) {
          setSubIdx(-1);
          setSubActive(-1);
        } else {
          closeMenu();
        }
      } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        if (!live.length) return;
        const cur = inSub ? subActive : active;
        const at = live.indexOf(cur);
        const next = e.key === "ArrowDown" ? live[(at + 1) % live.length] : live[(at - 1 + live.length) % live.length];
        if (inSub) setSubActive(next ?? live[0]);
        else {
          clearGrace();
          setActive(next ?? live[0]);
          if (subIdx >= 0 && subIdx !== next) {
            setSubIdx(-1);
            setSubActive(-1);
          }
        }
      } else if (e.key === "ArrowRight") {
        const curIt = active >= 0 ? m.items[active] : null;
        if (curIt && curIt !== "-" && !curIt.disabled && curIt.children?.length) {
          setSubIdx(active);
          const first = curIt.children.findIndex((c) => c !== "-" && !c.disabled);
          setSubActive(first);
        } else return;
      } else if (e.key === "ArrowLeft") {
        if (subIdx >= 0) {
          setSubIdx(-1);
          setSubActive(-1);
        } else return;
      } else if (e.key === "Enter" || e.key === " ") {
        if (inSub && subItems[subActive]) {
          runItem(subItems[subActive]);
        } else if (active >= 0) {
          const it = m.items[active];
          if (it?.children?.length && subIdx !== active) {
            setSubIdx(active);
            const first = it.children.findIndex((c) => c !== "-" && !c.disabled);
            setSubActive(first);
          } else {
            runItem(it);
          }
        } else return;
      } else if (e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const idx = findTypeAhead(list, inSub ? subActive : active, e.key);
        if (idx < 0) return;
        if (inSub) setSubActive(idx);
        else {
          clearGrace();
          setActive(idx);
          if (subIdx >= 0 && subIdx !== idx) {
            setSubIdx(-1);
            setSubActive(-1);
          }
        }
      } else return;

      e.preventDefault();
      e.stopPropagation();
    };

    addEventListener("pointerdown", away, true);
    addEventListener("pointermove", track, { passive: true, capture: true });
    addEventListener("keydown", key, true);
    addEventListener("blur", closeMenu);
    addEventListener("resize", closeMenu);
    addEventListener("wheel", closeMenu, { passive: true });
    return () => {
      clearGrace();
      clearTimeout(typeBufRef.current.timer);
      removeEventListener("pointerdown", away, true);
      removeEventListener("pointermove", track, true);
      removeEventListener("keydown", key, true);
      removeEventListener("blur", closeMenu);
      removeEventListener("resize", closeMenu);
      removeEventListener("wheel", closeMenu);
    };
  }, [m, active, subIdx, subActive, subItems]);

  // Live hover preview (e.g. canvas layer outline while hovering root or submenu items).
  useEffect(() => {
    const subIt = subItems && subActive >= 0 ? subItems[subActive] : null;
    const it = subIt && subIt !== "-" && subIt.hover ? subIt : m && active >= 0 ? m.items[active] : null;
    if (!it || it === "-" || !it.hover) return;
    it.hover(true);
    return () => it.hover(false);
  }, [m, active, subIdx, subActive, subItems]);

  if (!m) return null;

  return html`<div
      class="ctx-menu"
      ref=${ref}
      role="menu"
      style=${{
        left: (pos?.x ?? -9999) + "px",
        top: (pos?.y ?? -9999) + "px",
        "--pop-ox": pos?.ox ?? "0%",
        "--pop-oy": pos?.oy ?? "0%",
        "--pop-dx": pos?.dx ?? "-4px",
        "--pop-dy": pos?.dy ?? "-4px",
      }}
      onContextMenu=${(e) => e.preventDefault()}
    >
      ${m.items.map((it, i) =>
        it === "-"
          ? html`<div key=${"s" + i} class="ctx-sep" role="separator"></div>`
          : html`<button
              key=${i}
              ref=${(el) => (itemRefs.current[i] = el)}
              role="menuitem"
              aria-haspopup=${it.children?.length ? "menu" : undefined}
              aria-expanded=${it.children?.length ? subIdx === i : undefined}
              class="ctx-item ${it.danger ? "danger" : ""} ${it.ai ? "ai" : ""} ${it.children?.length ? "has-sub" : ""} ${i === active || i === subIdx ? "active" : ""}"
              disabled=${it.disabled}
              onMouseEnter=${(e) => onParentHover(i, e)}
              onMouseMove=${(e) => subIdx >= 0 && subIdx !== i && onParentHover(i, e)}
              onMouseLeave=${() => subIdx !== i && active === i && setActive(-1)}
              onClick=${() => runItem(it)}
            >
              <span class="ctx-ico">${it.icon && html`<${Icon} n=${it.icon} s=${14} />`}</span>
              <span class="ctx-label">${it.label}</span>
              ${it.kbd && html`<span class="ctx-kbd">${it.kbd}</span>`}
              ${it.children?.length > 0 && html`<span class="ctx-chev"><${Icon} n="right" s=${11} w=${2.1} /></span>`}
            </button>`,
      )}
    </div>
    ${subItems &&
    html`<div
      class="ctx-menu ctx-sub"
      ref=${subRef}
      role="menu"
      data-side=${subPos?.side ?? "right"}
      style=${{
        left: (subPos?.x ?? -9999) + "px",
        top: (subPos?.y ?? -9999) + "px",
        "--pop-ox": subPos?.ox ?? "0%",
        "--pop-oy": subPos?.oy ?? "0%",
        "--pop-dx": subPos?.dx ?? "-4px",
        "--pop-dy": "0px",
      }}
      onMouseEnter=${clearGrace}
      onContextMenu=${(e) => e.preventDefault()}
    >
      ${subItems.map((it, j) =>
        it === "-"
          ? html`<div key=${"ss" + j} class="ctx-sep" role="separator"></div>`
          : html`<button
              key=${j}
              role="menuitem"
              class="ctx-item ${it.danger ? "danger" : ""} ${it.ai ? "ai" : ""} ${j === subActive ? "active" : ""}"
              disabled=${it.disabled}
              onMouseEnter=${() => (clearGrace(), setSubActive(j))}
              onMouseLeave=${() => subActive === j && setSubActive(-1)}
              onClick=${() => runItem(it)}
            >
              <span class="ctx-ico">${it.icon && html`<${Icon} n=${it.icon} s=${14} />`}</span>
              <span class="ctx-label">${it.label}</span>
              ${it.kbd && html`<span class="ctx-kbd">${it.kbd}</span>`}
            </button>`,
      )}
    </div>`}`;
}
