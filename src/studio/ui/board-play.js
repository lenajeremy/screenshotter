// In-app interactive Play Mode overlay for Glassine Studio (Levels 1 & 2).
// Styled with Glassine's native tokens: slim 40px draggable top bar (respecting macOS traffic lights),
// theme-aware stage, and a floating bottom pill capsule matching the canvas tool dock.
import { useEffect, useRef, useState } from "preact/hooks";
import * as core from "./board-core.js";
import { srcUrl } from "./board-canvas.js";
import { createProtoPlayer } from "./board-proto-player.js";
import { B, bset, useBoardPick } from "./board-state.js";
import { Dropdown, html } from "./controls.js";
import { Icon } from "./icons.js";
import { native } from "./store.js";

const SCALE_MODES = [
  { id: "fit", label: "Fit" },
  { id: "width", label: "Width" },
  { id: "actual", label: "100%" },
];

export function PlayOverlay({ onOpenBrowser }) {
  const play = useBoardPick((b) => b.play);
  const boardName = useBoardPick((b) => b.board?.name || "Board");
  const hostRef = useRef(null);
  const playerRef = useRef(null);
  const [st, setSt] = useState({
    currentId: null,
    currentName: "",
    canBack: false,
    canForward: false,
    overlayCount: 0,
    scaleMode: "fit",
    scale: 1,
    showHotspots: true,
    screens: [],
  });

  const close = () => bset({ play: null });

  useEffect(() => {
    if (!play || !hostRef.current || !B.board) return;
    const player = createProtoPlayer({
      host: hostRef.current,
      board: B.board,
      startId: play.startId,
      src: srcUrl,
      scaleMode: "fit",
      showHotspots: true,
      padding: { top: 20, right: 32, bottom: 72, left: 32 },
      core,
      onState: (next) => setSt(next),
      onOpenUrl: (url) => {
        if (native) native.call("openURL", { url });
        else window.open(url, "_blank", "noopener,noreferrer");
      },
    });
    playerRef.current = player;
    return () => {
      player.destroy();
      playerRef.current = null;
      globalThis.BoardEffects?.refreshGlass?.();
    };
  }, [play?.openedAt, play?.startId]);

  useEffect(() => {
    if (!play) return;
    const onKey = (e) => {
      const p = playerRef.current;
      const active = document.activeElement;
      const inField = Boolean(active && (/INPUT|TEXTAREA|SELECT/.test(active.tagName) || active.isContentEditable));
      if (e.key === "Escape") {
        // Let open Dropdown popovers close first without exiting Play Mode.
        if (document.querySelector(".pop")) return;
        e.preventDefault();
        e.stopPropagation();
        if (p?.closeTopOverlay()) return;
        close();
        return;
      }
      if (inField) return;
      if ((e.key === "r" || e.key === "R") && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        e.stopPropagation();
        p?.reset();
        return;
      }
      if ((e.key === "h" || e.key === "H") && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        e.stopPropagation();
        p?.flashHotspots();
        return;
      }
      if (e.key === "ArrowLeft" && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        e.stopPropagation();
        p?.back();
        return;
      }
      if (e.key === "ArrowRight" && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        e.stopPropagation();
        p?.forward();
        return;
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [play]);

  if (!play) return null;

  const flatScreens = st.screens.flatMap((g) => g.items);
  const multiPage = st.screens.length > 1;
  const screenOpts = st.screens.flatMap((g) =>
    g.items.map((it) => ({
      value: it.id,
      label: it.name,
      ...(multiPage ? { group: g.pageName } : {}),
    })),
  );
  const screenIdx = flatScreens.findIndex((it) => it.id === st.currentId);
  const pct = Math.round((st.scale || 1) * 100);

  return html`<div class="bd-play-ov" role="dialog" aria-modal="true" aria-label="Interactive prototype preview" data-play-active="1">
    <header class="topbar bd-topbar bd-play-top" data-drag>
      <div class="bd-play-crumb">
        <span class="brand-mark" aria-hidden="true"></span>
        <span class="bd-play-board" title=${boardName}>${boardName}</span>
        ${flatScreens.length > 0 && html`
          <span class="crumb-sep">/</span>
          <div class="bd-play-dd" data-play-screen data-nodrag>
            <${Dropdown}
              value=${st.currentId ?? ""}
              options=${screenOpts}
              search=${flatScreens.length > 7}
              btnClass="dd-btn bd-play-screen-btn"
              title="Switch screen"
              onChange=${(id) => id && playerRef.current?.go(id, { transition: "dissolve", duration: 180 })}
            />
          </div>
          ${flatScreens.length > 1 && screenIdx >= 0 && html`<span class="bd-play-idx">${screenIdx + 1} / ${flatScreens.length}</span>`}
        `}
        ${st.overlayCount > 0 && html`<span class="bd-play-badge" title="Overlay open · Press Esc to close"><i class="bd-vb-dot"></i>Overlay</span>`}
      </div>

      <span class="spacer"></span>

      <div class="bd-play-actions" data-nodrag>
        ${st.currentId && onOpenBrowser && html`<button class="icon-btn sm" data-play-browser title="Open in browser" aria-label="Open in browser" onClick=${() => onOpenBrowser(st.currentId)}>
          <${Icon} n="globe" s=${14} />
        </button>`}
        <button class="btn sm bd-play-done" data-play-close title="Exit Play Mode (Esc)" onClick=${close}>
          <span>Done</span>
          <span class="kbd">Esc</span>
        </button>
      </div>
    </header>

    <div class="bd-play-body">
      <div class="bd-play-stage" ref=${hostRef}></div>

      <div class="bd-play-dock" role="toolbar" aria-label="Prototype controls">
        <button class="icon-btn bd-pd-btn" data-play-back disabled=${!st.canBack && !st.overlayCount} title="Back (←)" aria-label="Back" onClick=${() => playerRef.current?.back()}>
          <${Icon} n="left" s=${15} />
        </button>
        <button class="icon-btn bd-pd-btn" data-play-forward disabled=${!st.canForward} title="Forward (→)" aria-label="Forward" onClick=${() => playerRef.current?.forward()}>
          <${Icon} n="right" s=${15} />
        </button>
        <span class="bd-dock-sep"></span>
        <div class="bd-pd-seg" role="group" aria-label="Scale mode">
          ${SCALE_MODES.map((m) => html`<button
            key=${m.id}
            data-play-scale=${m.id}
            class=${st.scaleMode === m.id ? "on" : ""}
            aria-pressed=${st.scaleMode === m.id}
            onClick=${() => playerRef.current?.setScaleMode(m.id)}
          >${m.label}</button>`)}
        </div>
        <span class="bd-pd-pct" title="Current display scale">${pct}%</span>
        <span class="bd-dock-sep"></span>
        <button
          class="icon-btn bd-pd-btn bd-pd-hint ${st.showHotspots ? "on" : ""}"
          data-play-hotspots
          aria-pressed=${st.showHotspots}
          aria-label="Toggle hotspot hints"
          title=${st.showHotspots ? "Hotspot hints on · Click empty space or press H to flash" : "Hotspot hints off"}
          onClick=${() => {
            const next = !st.showHotspots;
            playerRef.current?.setShowHotspots(next);
            if (next) playerRef.current?.flashHotspots();
          }}
        >
          <${Icon} n="bolt" s=${14} />
        </button>
        <button class="icon-btn bd-pd-btn" data-play-restart title="Restart prototype (R)" aria-label="Restart" onClick=${() => playerRef.current?.reset()}>
          <${Icon} n="rotate" s=${14} />
        </button>
      </div>
    </div>
  </div>`;
}
