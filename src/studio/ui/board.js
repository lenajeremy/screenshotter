// The board editor: a design tool where agents and people work on the same HTML and CSS. Pages and
// layers on the left, the canvas in the middle, the layer's CSS (in words) on the right.
import { Component } from "preact";
import { looksLikeUrl, openImportWebsite } from "./web-import.js";
import { openGenerateImage } from "./image-gen.js";
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { addVariantOps, addVariantPropertyOps, ancestors, applyOps, canHold, cloneTree, collectTokensForNodes, collectTokensForStyle, combineAsVariantsOps, componentOps, componentSetOf, copyTree, defNode, deleteVariantPropertyOps, detachOps, flattenSvgOps, freeSpot, htmlToNodes, inFlow, instanceRootOf, instanceTree, instancesOf, instancesOfSet, isFlex, isGrid, isLibraryNodeId, mainOf, newId, nodeHtml, outlineProblem, outlineTextOps, ownWordsOf, parseHtml, plainText, preparePasteTokens, pxValue, renameVariantPropertyOps, renameVariantValueOps, resetOps, rootOf, setVariantPropsOps, siblingsOf, splitSvgOps, subtree, swapVariantOps, tokensStyleTag, uncomponentOps, uncomponentSetOps } from "./board-core.js";
import { maskGroupOps, maskOps, maskRuns, parseVariantName } from "./board-core.js";
import { B, CANVAS_ONLY, LEFT_MAX, LEFT_MIN, bset, closeBoard, commit, currentPage, flashDrop, node, onBoard, pulseNudge, redo, saved, select, selectedArtboards, sendLivePresence, setUndoCue, toggleShowLabels, undo, useBoard, useBoardPick } from "./board-state.js";
import { BoardCanvas, canvasEl, elOf, finishText, fit, placeNew, placeOf, shiftSteps, toWorld, worldBox, zoomBy, zoomTo } from "./board-canvas.js";
import { Inspector } from "./board-inspector.js";
import { AgentDot, AgentPanel, boardOpened } from "./board-agent.js";
import { TabBar } from "./tabs.js";
import { SharePopover } from "./share.js";
import { AssetsPanel } from "./board-assets.js";
import { CommentsPanel, closeThread, openCount } from "./board-comments.js";
import { Popover, Seg, html } from "./controls.js";
import { pageHtml } from "./board-shaders.js";
import { codeMarkup, codeText, tidyHtml } from "./code-view.js";
import { Icon } from "./icons.js";
import { Avatar, TeamMark } from "./avatars.js";
import { openMenu } from "./menu.js";
import { gridShortcut, intoGridStyle, setLayout, wrapInGrid } from "./board-grid.js";
import { VectorDock, canBooleanSelection, convertFrameToPath, enterVectorEdit, isVectorEditable, runBooleanSelection, vecDeleteSelection, vecOnKey } from "./board-vector.js";
import { VersionHistoryPanel, VersionPreviewBanner, exitVersionPreview, openVersionHistory, toggleVersionHistory } from "./board-versions.js";
import { PlayOverlay } from "./board-play.js";
import { S, api, dismiss, fail, native, set, toast, useStore } from "./store.js";
import { FILE_MANAGER, IS_WIN } from "./platform.js";

const mod = navigator.platform.includes("Mac") ? "⌘" : "Ctrl+";

// =============================================================================================
// The shell

function OpenCommentsBadge() {
  const n = useBoardPick(() => openCount());
  return n > 0 ? html`<span class="n">${n}</span>` : null;
}

export function BoardApp() {
  // The shell redraws only when layout/tab chrome changes; every child panel subscribes on its own.
  useBoardPick(
    (b) =>
      `${b.id ?? ""}|${b.board ? 1 : 0}|${b.leftOpen ? 1 : 0}|${b.rightOpen ? 1 : 0}|${b.leftW ?? ""}|${b.leftTab ?? ""}|${b.rightTab ?? ""}|${b.historyOpen ? 1 : 0}|${b.designView ?? ""}`,
  );
  const b = B;
  useEffect(() => {
    addEventListener("keydown", onKey);
    addEventListener("keyup", onKeyUp);
    addEventListener("pointerdown", onSpringPointerDown, true);
    addEventListener("pointerup", onSpringPointerUp, true);
    addEventListener("blur", clearSpringTool);
    addEventListener("copy", onCopy);
    addEventListener("cut", onCut);
    addEventListener("paste", onPaste);
    return () => {
      clearSpringTool();
      removeEventListener("keydown", onKey);
      removeEventListener("keyup", onKeyUp);
      removeEventListener("pointerdown", onSpringPointerDown, true);
      removeEventListener("pointerup", onSpringPointerUp, true);
      removeEventListener("blur", clearSpringTool);
      removeEventListener("copy", onCopy);
      removeEventListener("cut", onCut);
      removeEventListener("paste", onPaste);
    };
  }, []);
  // The board's chats with agents, when it opens.
  useEffect(() => {
    if (b.id) boardOpened(b.id);
  }, [b.id]);
  if (!b.board) return html`<div class="bd-app"><div class="boot"><div class="boot-mark"></div></div></div>`;
  const chat = b.rightTab === "agent" || b.rightTab === "comments" ? b.rightTab : null;
  return html`<div class="bd-app ${b.leftOpen ? "" : "left-closed"} ${b.rightOpen ? "" : "right-closed"}" style=${{ "--bd-left-w": b.leftW ? b.leftW + "px" : null, "--bd-right-w": savedWidth("right"), "--bd-chat-w": savedWidth("chat") }}>
    <${BoardTopbar} />
    ${b.leftOpen && html`<aside class="panel bd-left">
      <${BoardHead} />
      <div class="bd-left-tabs" role="tablist">
        ${[["layers", "File"], ["assets", "Assets"]].map(([id, label]) => html`<button role="tab" data-tab=${id} aria-selected=${(b.leftTab ?? "layers") === id} class=${(b.leftTab ?? "layers") === id ? "on" : ""} onClick=${() => bset({ leftTab: id })}>${label}</button>`)}
      </div>
      ${b.leftTab === "assets" ? html`<${AssetsPanel} />` : html`<${PagesList} /><${LayersList} />`}
    </aside>`}
    ${b.leftOpen && html`<${LeftResizer} />`}
    <main class="bd-stage"><${BoardCanvas} /><${VersionPreviewBanner} /><${ToolDock} /></main>
    ${chat && html`<aside class="panel bd-chat-col">
      <${EdgeResizer} name="chat" min=${264} max=${560} />
      <div class="bd-chat-bar">
        <div class="bd-left-tabs bd-chat-tabs" role="tablist">
          ${[["agent", "Agent"], ["comments", "Comments"]].map(([id, label]) => html`<button role="tab" data-tab=${id} aria-selected=${chat === id} class=${chat === id ? "on" : ""} onClick=${() => bset({ rightTab: id })}>${label}${id === "agent" ? html`<${AgentDot} />` : html`<${OpenCommentsBadge} />`}</button>`)}
        </div>
        <button class="icon-btn sm" title="Close" onClick=${() => bset({ rightTab: "design" })}><${Icon} n="x" s=${14} /></button>
      </div>
      ${chat === "comments" ? html`<${CommentsPanel} />` : html`<${AgentPanel} />`}
    </aside>`}
    ${b.rightOpen && html`<aside class="panel bd-right">
      <${EdgeResizer} name="right" min=${232} max=${480} />
      ${b.historyOpen
        ? html`<${VersionHistoryPanel} />`
        : html`<${RightHead} />${b.designView === "code" ? html`<${CodePanel} />` : html`<${Inspector} />`}`}
    </aside>`}
    <${PlayOverlay} onOpenBrowser=${(id) => previewFrame(id)} />
  </div>`;
}

const savedWidth = (name) => {
  try {
    const w = Number(localStorage.getItem(`board:${name}W`));
    return w >= 224 && w <= 640 ? `${w}px` : null;
  } catch {
    return null;
  }
};

/** The left edge of a panel on the right (the Design panel, the chat): drag it wider or narrower; double-click for the usual width. */
function EdgeResizer({ name, min, max }) {
  const [custom, setCustom] = useState(() => Boolean(savedWidth(name)));
  const reset = (ev) => {
    ev.currentTarget.closest(".bd-app").style.removeProperty(`--bd-${name}-w`);
    setCustom(false);
    try {
      localStorage.removeItem(`board:${name}W`);
    } catch {}
  };
  const down = (ev) => {
    if (ev.button !== 0) return;
    ev.preventDefault();
    const app = ev.currentTarget.closest(".bd-app");
    const w0 = ev.currentTarget.parentElement.offsetWidth;
    // The canvas keeps at least 340px.
    const most = Math.max(min, Math.min(max, w0 + app.querySelector(".bd-stage").offsetWidth - 340));
    const x0 = ev.clientX;
    let w = w0;
    app.classList.add("resizing");
    const move = (e) => {
      w = Math.round(Math.min(most, Math.max(min, w0 - (e.clientX - x0))));
      app.style.setProperty(`--bd-${name}-w`, `${w}px`);
    };
    const up = () => {
      removeEventListener("pointermove", move);
      removeEventListener("pointerup", up);
      app.classList.remove("resizing");
      if (w !== w0) {
        setCustom(true);
        try {
          localStorage.setItem(`board:${name}W`, String(w));
        } catch {}
      }
    };
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
  };
  return html`<div class="bd-edge" data-resized=${custom ? "1" : "0"} title=${custom ? "Drag to resize · Double-click to reset" : "Drag to resize"} onPointerDown=${down} onDblClick=${reset}></div>`;
}

/** The left panel's edge: drag it wider for deep layers or long names; double-click for the usual width. */
function LeftResizer() {
  const custom = useBoardPick((b) => b.leftW != null);
  const down = (ev) => {
    if (ev.button !== 0) return;
    ev.preventDefault();
    const app = ev.currentTarget.closest(".bd-app");
    const w0 = app.querySelector(".bd-left").offsetWidth;
    // The canvas keeps at least 340px.
    const max = Math.max(LEFT_MIN, Math.min(LEFT_MAX, w0 + app.querySelector(".bd-stage").offsetWidth - 340));
    const x0 = ev.clientX;
    let w = w0;
    app.classList.add("resizing");
    const move = (e) => {
      w = Math.round(Math.min(max, Math.max(LEFT_MIN, w0 + e.clientX - x0)));
      app.style.setProperty("--bd-left-w", w + "px");
    };
    const up = () => {
      removeEventListener("pointermove", move);
      removeEventListener("pointerup", up);
      app.classList.remove("resizing");
      if (w !== w0) keepLeftWidth(w);
    };
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
  };
  return html`<div class="bd-resizer" data-resized=${custom ? "1" : "0"} title=${custom ? "Drag to resize · Double-click to reset" : "Drag to resize"} onPointerDown=${down} onDblClick=${() => keepLeftWidth(null)}></div>`;
}

function keepLeftWidth(w) {
  bset({ leftW: w === LEFT_MIN ? null : w });
  try {
    w && w !== LEFT_MIN ? localStorage.setItem("board:left-w", String(w)) : localStorage.removeItem("board:left-w");
  } catch {}
}

const TOOL_GROUPS = [
  {
    id: "pointer",
    items: [
      { id: "move", icon: "pointer", label: "Move", key: "V" },
      { id: "scale", icon: "scale", label: "Scale", key: "K" },
    ],
  },
  { id: "frame", items: [{ id: "frame", icon: "frame", label: "Frame", key: "F" }] },
  {
    id: "shape",
    items: [
      { id: "rect", icon: "square", label: "Rectangle", key: "R" },
      { id: "ellipse", icon: "ellipse", label: "Ellipse", key: "O" },
      { id: "line", icon: "line", label: "Line", key: "L" },
      { id: "arrow", icon: "arrow", label: "Arrow", key: "⇧L" },
      { id: "star", icon: "star", label: "Star", key: "" },
    ],
  },
  {
    id: "draw",
    items: [
      { id: "pen", icon: "penNib", label: "Pen", key: "P" },
      { id: "pencil", icon: "pencil", label: "Pencil", key: "⇧P" },
    ],
  },
  { id: "text", items: [{ id: "text", icon: "text", label: "Text", key: "T" }] },
  {
    id: "media",
    items: [
      { id: "generate", icon: "wand", label: "Generate image", key: "⇧⌘P", run: () => openGenerateImage({ board: B.id }) },
      { id: "image", icon: "image", label: "Image or video", key: "⇧⌘K", run: () => pickImages() },
    ],
  },
  { id: "comment", items: [{ id: "comment", icon: "comment", label: "Comment", key: "C" }] },
  { id: "hand", items: [{ id: "hand", icon: "hand", label: "Hand", key: "H" }] },
];

const BOOL_ITEMS = [
  { id: "union", icon: "boolUnion", label: "Union", key: "⌥⇧U" },
  { id: "subtract", icon: "boolSubtract", label: "Subtract", key: "⌥⇧S" },
  { id: "intersect", icon: "boolIntersect", label: "Intersect", key: "⌥⇧I" },
  { id: "exclude", icon: "boolExclude", label: "Exclude", key: "⌥⇧E" },
];

const DOCK_HINTS = {
  pen: { tag: "Pen", text: "Click for sharp points · Drag for smooth curves · Esc to exit" },
  pencil: { tag: "Pencil", text: "Drag to sketch smoothly · Hold ⇧ for straight line · Double-click path to edit" },
  ellipse: { tag: "Ellipse", text: "Drag to draw · Hold ⇧ for circle · ⌥ from centre" },
  line: { tag: "Line", text: "Drag to draw · Hold ⇧ to snap 45° · Double-click to edit points" },
  arrow: { tag: "Arrow", text: "Drag to draw · Hold ⇧ to snap 45° · Double-click to edit points" },
  star: { tag: "Star", text: "Drag to draw · Hold ⇧ to lock proportion · Double-click to edit points" },
};

/** The zoom, as a percentage: updated directly in DOM during active pinch zoom, avoiding Preact renders. */
function ZoomLabel() {
  const text = useBoardPick((b) => {
    const pct = b.view.z * 100;
    return pct < 1 ? `${Math.round(pct * 10) / 10}%` : `${Math.round(pct)}%`;
  });
  return html`<span data-zoom-text="1">${text}</span>`;
}

/** Stateful sidebar toggle icon whose inner pane animates open/collapsed via GPU-friendly transform. */
function SidebarIcon({ side = "left", open = true }) {
  const isRight = side === "right";
  const shift = open ? 0 : isRight ? 2.2 : -2.2;
  return html`<svg class="sb-ico ${open ? "sb-open" : "sb-closed"} ${isRight ? "sb-right" : "sb-left"}" width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <rect x="1.75" y="2.5" width="12.5" height="11" rx="2.2" stroke="currentColor" stroke-width="1.4" />
    <rect
      class="sb-ico-pane"
      x=${isRight ? 10 : 2.5}
      y="3.2"
      width="3.5"
      height="9.6"
      rx="0.9"
      fill="currentColor"
      style=${{
        transformOrigin: isRight ? "13.5px 8px" : "2.5px 8px",
        transform: `scaleX(${open ? 1 : 0.25})`,
        opacity: open ? 0.3 : 0.06,
      }}
    />
    <line
      class="sb-ico-rule"
      x1=${isRight ? 10 : 6}
      y1="2.9"
      x2=${isRight ? 10 : 6}
      y2="13.1"
      stroke="currentColor"
      stroke-width="1.3"
      stroke-linecap="round"
      style=${{ transform: `translateX(${shift}px)` }}
    />
  </svg>`;
}

function BoardTopbar() {
  const b = useBoard(CANVAS_ONLY);
  return html`<${TabBar} name=${b.board.name} right=${html`<div class="hstack" data-nodrag>
      ${b.working.length > 0 && html`<span class="bd-agent-pill" title="An agent is changing this board: you'll see each change as it lands"><i></i>Agent at work</span>`}
      <button class="icon-btn" title="Undo (⌘Z)" disabled=${!b.past.length || Boolean(b.versionPreview)} onClick=${undo}><${Icon} n="undo" s=${16} /></button>
      <button class="icon-btn" title="Redo (⇧⌘Z)" disabled=${!b.future.length || Boolean(b.versionPreview)} onClick=${redo}><${Icon} n="redo" s=${16} /></button>
      <button class="icon-btn ${b.historyOpen ? "on" : ""}" data-history-btn="1" title="Version history (⌥⌘H)" aria-pressed=${b.historyOpen} onClick=${toggleVersionHistory}><${Icon} n="history" s=${16} /></button>
      <span class="topbar-sep"></span>
      <button class="icon-btn ${b.leftOpen ? "on" : ""}" data-sidebar-toggle="left" title=${b.leftOpen ? "Hide pages & layers (⌥⌘S)" : "Show pages & layers (⌥⌘S)"} aria-pressed=${b.leftOpen} onClick=${() => bset({ leftOpen: !B.leftOpen })}><${SidebarIcon} side="left" open=${b.leftOpen} /></button>
      <button class="icon-btn ${b.rightOpen ? "on" : ""}" data-sidebar-toggle="right" title=${b.rightOpen ? "Hide design panel (⌥⌘I)" : "Show design panel (⌥⌘I)"} aria-pressed=${b.rightOpen} onClick=${() => bset({ rightOpen: !B.rightOpen })}><${SidebarIcon} side="right" open=${b.rightOpen} /></button>
    </div>`} />`;
}

/** The left panel's head: the board's name (click to rename) and the team it's in. */
function BoardHead() {
  const b = useBoard(CANVAS_ONLY);
  const isTeam = Boolean(b.live?.teamId);
  const pendingCount = b.live?.pendingCount ?? 0;
  const liveLabel =
    b.live?.status === "connected"
      ? pendingCount > 0
        ? `Syncing ${pendingCount}…`
        : isTeam
          ? b.live.teamName || "Team"
          : "Online"
      : b.live?.status === "reconnecting"
        ? pendingCount > 0
          ? `Reconnecting · ${pendingCount}`
          : "Reconnecting…"
        : b.live?.status === "offline"
          ? pendingCount > 0
            ? `Offline · ${pendingCount} saved`
            : "Offline"
          : "Connecting…";
  const liveTitle =
    pendingCount > 0
      ? `${pendingCount} ${pendingCount === 1 ? "change" : "changes"} saved locally · will sync automatically`
      : isTeam
        ? "Team board · click for members and invites"
        : "Online personal board · synced live";
  return html`<div class="bd-file-head">
    <input class="scene-name" value=${b.board.name} spellcheck=${false} title="Rename this board"
      onKeyDown=${(e) => {
        e.stopPropagation();
        // Escape puts the name back before leaving the field, so nothing is renamed.
        if (e.key === "Escape") e.target.value = B.board.name;
        if (e.key === "Enter" || e.key === "Escape") e.target.blur();
      }}
      onChange=${(e) => {
        const name = e.target.value.trim();
        if (name && name !== B.board.name) commit([{ op: "rename", name }], { label: "Rename" });
        else e.target.value = B.board.name;
      }} />
    ${b.live
      ? isTeam
        ? html`<button class="bd-team-pill ${b.live.status}" title=${liveTitle} onClick=${() => set({ modal: { kind: "teamMembers", teamId: b.live.teamId } })}><i></i>${liveLabel}</button>`
        : html`<span class="bd-team-pill ${b.live.status}" title=${liveTitle}><i></i>${liveLabel}</span>`
      : html`<span class="bd-head-sub">${b.id === "scratchpad" ? "A page for each try" : "My boards"}</span>`}
  </div>`;
}

/** Contextual pill when undo/redo affects layers outside the visible viewport or on another page. */
function UndoCue() {
  const cue = useBoardPick((b) => b.undoCue);
  if (!cue) return null;
  const verb = cue.kind === "redo" ? "Redid" : "Undid";
  const jump = () => {
    const targetIds = cue.ids.filter((id) => B.board?.nodes[id]);
    const fitIds = (cue.jumpIds?.length ? cue.jumpIds : cue.ids).filter((id) => B.board?.nodes[id]);
    const extraBoxes = cue.extraBoxes ?? [];
    const targetPage = cue.pageId && B.board?.pages.some((p) => p.id === cue.pageId) ? cue.pageId : null;
    setUndoCue(null);
    if (targetPage && targetPage !== B.page) {
      bset({ page: targetPage, sel: targetIds });
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          fit(fitIds, { extraBoxes, maxZoom: 2 });
          if (targetIds[0]) setTimeout(() => flashDrop(targetIds[0]), 220);
        }),
      );
      return;
    }
    if (fitIds.length || extraBoxes.length) {
      fit(fitIds, { extraBoxes, maxZoom: 2 });
      if (targetIds.length) select(targetIds, { record: false });
      if (targetIds[0]) setTimeout(() => flashDrop(targetIds[0]), 220);
    }
  };
  return html`<div class="bd-undo-cue" role="status" aria-live="polite" data-undo-cue=${cue.kind}>
    <span class="bd-undo-cue-ico"><${Icon} n=${cue.kind === "redo" ? "redo" : "undo"} s=${13} /></span>
    <span class="bd-undo-cue-txt"><b>${verb}</b>${cue.label ? ` ${cue.label}` : ""}</span>
    <span class="bd-undo-cue-where">${cue.pageName ? `on ${cue.pageName}` : "off-screen"}</span>
    <button type="button" class="bd-undo-cue-jump" onClick=${jump}>Jump</button>
    <button type="button" class="bd-undo-cue-x" title="Dismiss" aria-label="Dismiss" onClick=${() => setUndoCue(null)}><${Icon} n="x" s=${11} /></button>
  </div>`;
}

/** The tools, floating at the bottom of the canvas (Figma-style grouped submenus + contextual actions). */
function ToolDock() {
  const b = useBoard(CANVAS_ONLY);
  const [openGroup, setOpenGroup] = useState(null);
  const [remembered, setRemembered] = useState({ pointer: "move", shape: "rect", draw: "pen", media: "generate", bool: "union" });
  const dockRef = useRef(null);

  // Sync group memory whenever tool switches via keyboard shortcut (K, O, L, ⇧L, P, ⇧P)
  useEffect(() => {
    for (const g of TOOL_GROUPS) {
      if (g.items.length > 1 && g.items.some((it) => it.id === b.tool)) {
        setRemembered((r) => (r[g.id] === b.tool ? r : { ...r, [g.id]: b.tool }));
      }
    }
  }, [b.tool]);

  // Close open submenu on outside click or Escape
  useEffect(() => {
    if (!openGroup) return;
    const onDown = (e) => {
      if (!dockRef.current?.contains(e.target)) setOpenGroup(null);
    };
    const onEsc = (e) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpenGroup(null);
      }
    };
    addEventListener("pointerdown", onDown, true);
    addEventListener("keydown", onEsc, true);
    return () => {
      removeEventListener("pointerdown", onDown, true);
      removeEventListener("keydown", onEsc, true);
    };
  }, [openGroup]);

  if (b.versionPreview) return null;
  if (b.vecEdit) return html`<${VectorDock} />`;

  const agentOpen = b.rightTab === "agent" || b.rightTab === "comments";
  const singleVec = b.tool === "move" && b.sel.length === 1 && isVectorEditable(b.sel[0]) ? b.sel[0] : null;
  const canBool = b.tool === "move" && canBooleanSelection(b.sel);
  const hint = DOCK_HINTS[b.tool] ?? null;

  const activate = (groupId, item) => {
    setOpenGroup(null);
    if (groupId) setRemembered((r) => ({ ...r, [groupId]: item.id }));
    if (item.run) item.run();
    else bset({ tool: item.id });
  };

  const activeBool = BOOL_ITEMS.find((x) => x.id === remembered.bool) ?? BOOL_ITEMS[0];

  return html`<div class="bd-dock" ref=${dockRef}>
    <${UndoCue} />
    ${hint && html`<div class="bd-dock-hint" role="status" aria-live="polite">
      <span class="bd-hint-tag">${hint.tag}</span>
      <span class="bd-hint-txt">${hint.text}</span>
    </div>`}
    <div class="bd-tools" role="toolbar" aria-label="Tools">
      ${TOOL_GROUPS.map((g) => {
        if (g.items.length === 1) {
          const t = g.items[0];
          return html`<button key=${g.id} class="icon-btn bd-tbtn ${b.tool === t.id ? "on" : ""}" data-tool=${t.id} title=${`${t.label} (${t.key})`} aria-pressed=${b.tool === t.id}
            onClick=${() => activate(null, t)}><${Icon} n=${t.icon} s=${19} w=${1.45} /></button>`;
        }
        const cur = g.items.find((it) => it.id === b.tool) ?? g.items.find((it) => it.id === remembered[g.id]) ?? g.items[0];
        const isActive = g.items.some((it) => it.id === b.tool);
        const isOpen = openGroup === g.id;
        return html`<div key=${g.id} class="bd-tgroup ${isActive ? "on" : ""} ${isOpen ? "open" : ""}" data-group=${g.id}
            onContextMenu=${(e) => (e.preventDefault(), setOpenGroup(isOpen ? null : g.id))}>
          <button class="icon-btn bd-tbtn ${isActive ? "on" : ""}" data-tool=${cur.id} title=${cur.key ? `${cur.label} (${cur.key})` : cur.label} aria-pressed=${isActive}
            onClick=${() => activate(g.id, cur)}><${Icon} n=${cur.icon} s=${19} w=${1.45} /></button>
          <button class="bd-tchev ${isOpen ? "open" : ""}" data-group-toggle=${g.id} title=${`More ${g.id} tools`} aria-label=${`More ${g.id} tools`} aria-expanded=${isOpen}
            onClick=${(e) => (e.stopPropagation(), setOpenGroup(isOpen ? null : g.id))}><${Icon} n="down" s=${10} w=${2.1} /></button>
          ${isOpen && html`<div class="bd-tmenu" role="menu">
            ${g.items.map((it) => {
              const checked = it.id === cur.id;
              return html`<button key=${it.id} role="menuitem" class="bd-tmenu-item ${checked ? "on" : ""}" data-menu-tool=${it.id}
                onClick=${() => activate(g.id, it)}>
                <span class="bd-tm-chk">${checked ? html`<${Icon} n="check" s=${12} w=${2.2} />` : null}</span>
                <${Icon} n=${it.icon} s=${15} w=${1.6} />
                <span class="bd-tm-lbl">${it.label}</span>
                ${it.key && html`<kbd>${it.key}</kbd>`}
              </button>`;
            })}
          </div>`}
        </div>`;
      })}
      ${singleVec && html`<span class="bd-dock-sep"></span>
        <button class="bd-dock-ctx" data-dock-edit-vec="1" title="Edit vector points & Bezier handles (Enter)" onClick=${() => enterVectorEdit(singleVec)}>
          <${Icon} n="penNib" s=${14} w=${1.6} /><span>Edit path</span>
        </button>`}
      ${canBool && html`<span class="bd-dock-sep"></span>
        <div class="bd-tgroup ${openGroup === "bool" ? "open" : ""}" data-group="bool">
          <button class="icon-btn bd-tbtn" data-dock-bool=${activeBool.id} title=${`${activeBool.label} (${activeBool.key})`}
            onClick=${() => runBooleanSelection(activeBool.id)}><${Icon} n=${activeBool.icon} s=${18} w=${1.5} /></button>
          <button class="bd-tchev ${openGroup === "bool" ? "open" : ""}" data-group-toggle="bool" title="Boolean operations" aria-label="Boolean operations" aria-expanded=${openGroup === "bool"}
            onClick=${(e) => (e.stopPropagation(), setOpenGroup(openGroup === "bool" ? null : "bool"))}><${Icon} n="down" s=${10} w=${2.1} /></button>
          ${openGroup === "bool" && html`<div class="bd-tmenu" role="menu">
            ${BOOL_ITEMS.map((it) => html`<button key=${it.id} role="menuitem" class="bd-tmenu-item ${it.id === activeBool.id ? "on" : ""}" data-menu-bool=${it.id}
              onClick=${() => (setOpenGroup(null), setRemembered((r) => ({ ...r, bool: it.id })), runBooleanSelection(it.id))}>
              <span class="bd-tm-chk">${it.id === activeBool.id ? html`<${Icon} n="check" s=${12} w=${2.2} />` : null}</span>
              <${Icon} n=${it.icon} s=${15} w=${1.6} />
              <span class="bd-tm-lbl">${it.label}</span>
              <kbd>${it.key}</kbd>
            </button>`)}
          </div>`}
        </div>`}
      <span class="bd-dock-sep"></span>
      <button class="icon-btn bd-tbtn bd-agent-toggle ${agentOpen ? "on" : ""}" title="Chat with an agent" aria-pressed=${agentOpen} onClick=${() => bset({ rightTab: agentOpen ? "design" : "agent" })}><${Icon} n="spark" s=${19} w=${1.45} /><${AgentDot} /></button>
    </div>
  </div>`;
}

/** The right panel's head: who it's shared with, Preview and Export, then the zoom. */
function RightHead() {
  const b = useBoard(CANVAS_ONLY);
  const s = useStore();
  const exportBtn = useRef();
  const zoomBtn = useRef();
  const [exporting, setExporting] = useState(false);
  const [zoomOpen, setZoomOpen] = useState(false);
  const shareBtn = useRef();
  const [sharing, setSharing] = useState(false);
  return html`<div class="bd-right-head">
    <div class="bd-right-row">
      <${PeopleHere} />
      <span class="spacer"></span>
      <button class="icon-btn bd-play-btn" disabled=${!currentPage()?.children.length} title=${`Play ${node(previewTarget())?.name ?? "the prototype"} interactively (⇧Space)`} aria-label="Play prototype" onClick=${() => openPlayMode()}><${Icon} n="play" s=${15} /></button>
      <button class="btn sm bd-export" ref=${exportBtn} disabled=${!currentPage()?.children.length} onClick=${() => setExporting(!exporting)}>Export</button>
      ${b.id !== "scratchpad" && s.cloud?.signedIn && html`<button class="btn primary sm bd-share" ref=${shareBtn} onClick=${() => setSharing(!sharing)}>Share</button>`}
    </div>
    <div class="bd-right-row">
      <div class="bd-left-tabs bd-design-tabs" role="tablist">
        ${[["design", "Design"], ["code", "Code"]].map(([id, label]) => html`<button role="tab" data-tab=${id} aria-selected=${(b.designView ?? "design") === id} class=${(b.designView ?? "design") === id ? "on" : ""} onClick=${() => bset({ designView: id })}>${label}</button>`)}
      </div>
      <span class="spacer"></span>
      <button class="btn ghost sm bd-zoom" ref=${zoomBtn} title="Zoom" onClick=${() => setZoomOpen(!zoomOpen)}><${ZoomLabel} /><${Icon} n="down" s=${12} /></button>
    </div>
    ${zoomOpen && html`<${Popover} anchor=${zoomBtn.current} onClose=${() => setZoomOpen(false)} width=${210} align="end">
      <div class="bd-menu">
        ${[
          ["Zoom in", "⌘+", () => zoomBy(1.25, undefined, { animate: true })],
          ["Zoom out", "⌘−", () => zoomBy(0.8, undefined, { animate: true })],
          ["Zoom to 100%", "⇧0", () => zoomTo(1, undefined, { animate: true })],
          ["Fit the page", "⇧1", () => fit()],
          ["Zoom to selection", "⇧2", () => fit(B.sel)],
        ].map(([label, kbd, run]) => html`<button class="ctx-item" onClick=${() => (run(), setZoomOpen(false))}><span class="ctx-label">${label}</span><span class="ctx-kbd">${kbd}</span></button>`)}
        <div class="ctx-sep"></div>
        <button class="ctx-item" role="menuitemcheckbox" aria-checked=${b.showLabels} data-toggle-labels="1" onClick=${() => toggleShowLabels()}>
          <span class="ctx-label">Frame labels</span>
          <span class="ctx-kbd">${b.showLabels ? html`<${Icon} n="check" s=${12} />` : ""}</span>
        </button>
      </div>
    <//>`}
    ${exporting && html`<${ExportPopover} anchor=${exportBtn.current} onClose=${() => setExporting(false)} />`}
    ${sharing && html`<${SharePopover} anchor=${shareBtn.current} onClose=${() => setSharing(false)} />`}
  </div>`;
}

let codeShown = { key: "", nodes: null, tokens: null, shaders: null, markup: "" };
const codeIsOld = () => codeShown.nodes !== B.board.nodes || codeShown.tokens !== B.board.tokens || codeShown.shaders !== B.board.shaders;

/** The layers as HTML with their styles inline, laid out to read. */
function codeOf(ids) {
  try {
    return tidyHtml(pageHtml(B.board, ids));
  } catch {
    return [];
  }
}

function drawCode(key, ids) {
  codeShown = { key, nodes: B.board.nodes, tokens: B.board.tokens, shaders: B.board.shaders, markup: codeMarkup(codeOf(ids)) };
}

/** The selection as HTML with its styles inline: what a developer, or an agent, would be handed. */
function CodePanel() {
  const b = useBoard(CANVAS_ONLY);
  const [copied, setCopied] = useState(false);
  const [, redraw] = useState(0);
  const ids = b.sel.filter((id) => node(id));
  const key = `${b.id} ${ids.join(" ")}`;
  // Another layer shows at once. The same layer changing (it's being dragged, say) waits for a pause.
  if (ids.length && codeShown.key !== key) drawCode(key, ids);
  const old = ids.length > 0 && codeIsOld();
  useEffect(() => {
    if (!old) return;
    const t = setTimeout(() => {
      drawCode(key, ids);
      redraw((n) => n + 1);
    }, 120);
    return () => clearTimeout(t);
  }, [old, key, B.board.nodes, B.board.tokens, B.board.shaders]);
  if (!ids.length)
    return html`<div class="bd-code-empty"><${Icon} n="code" s=${20} /><b>Select a layer</b><span>Its HTML and CSS show here, ready to copy.</span></div>`;
  const copy = () => navigator.clipboard.writeText(codeText(codeOf(ids))).then(() => (setCopied(true), setTimeout(() => setCopied(false), 1400))).catch((e) => fail(e, "Couldn't copy"));
  return html`<div class="bd-codeview">
    <div class="bd-codeview-head"><span>${ids.length === 1 ? node(ids[0]).name : `${ids.length} layers`}</span><button class="btn sm" onClick=${copy}><${Icon} n=${copied ? "check" : "copy"} s=${13} />${copied ? "Copied" : "Copy"}</button></div>
    <pre class="bd-codeview-text cv" key=${key} tabindex="0" dangerouslySetInnerHTML=${{ __html: codeShown.markup }}></pre>
  </div>`;
}

/** You, and whoever else is in the board right now. */
function PeopleHere() {
  const b = useBoard(["view", "hover", "guides", "drop", "words"]);
  const s = useStore();
  const me = s.cloud?.user;
  const face = (u, key, title, ring) =>
    html`<${Avatar} key=${key} user=${u} cls="bd-face" title=${title} style=${ring ? { "--ring": ring } : null} />`;
  if (!me && !b.peers?.length) return null;
  return html`<div class="bd-faces">
    ${me && face(me, "me", `${me.name || me.email} (you)`)}
    ${(b.peers ?? []).slice(0, (b.peers?.length ?? 0) > 2 ? 1 : 2).map((p) => face(p.user, p.id, p.agent ? `${p.user?.name ?? "A teammate"}'s ${p.agent}` : (p.user?.name ?? "A teammate"), p.color))}
    ${(b.peers?.length ?? 0) > 2 && html`<span class="bd-face more" title=${b.peers.slice(1).map((p) => p.user?.name ?? "A teammate").join(", ")}>+${b.peers.length - 1}</span>`}
  </div>`;
}

function ExportPopover({ anchor, onClose }) {
  const [scale, setScale] = useState(() => Number(localStorage.getItem("board:scale")) || 2);
  const [format, setFormat] = useState(() => localStorage.getItem("board:format") || "png");
  const [busy, setBusy] = useState(false);
  const ids = B.sel.length ? B.sel.slice() : currentPage().children.filter((id) => !node(id)?.hidden);
  const what = B.sel.length ? `${ids.length} selected layer${ids.length === 1 ? "" : "s"}` : `${ids.length} artboard${ids.length === 1 ? "" : "s"} on this page`;
  const run = async () => {
    setBusy(true);
    try {
      localStorage.setItem("board:scale", String(scale));
      localStorage.setItem("board:format", format);
    } catch {}
    try {
      const r = await api("/api/board/export", { id: B.id, nodes: ids, scale, format });
      onClose();
      toast({ kind: "ok", icon: "export", title: `Exported ${r.files.length} image${r.files.length === 1 ? "" : "s"}`, text: r.files[0]?.split(/[\\/]/).slice(-2).join("/"), timeout: 9000, actions: [{ label: `Show in ${FILE_MANAGER}`, run: () => api("/api/reveal", { path: r.files[0] }).catch(fail) }] });
    } catch (e) {
      fail(e, "Couldn't export");
    } finally {
      setBusy(false);
    }
  };
  return html`<${Popover} anchor=${anchor} onClose=${onClose} width=${280} align="end">
    <div class="bd-pop">
      <h4>Export ${what}</h4>
      <div class="row"><label>Size</label><${Seg} value=${scale} options=${[{ value: 1, label: "1×" }, { value: 2, label: "2×" }, { value: 3, label: "3×" }]} onChange=${setScale} /></div>
      <div class="row"><label>Format</label><${Seg} value=${format} options=${[{ value: "png", label: "PNG" }, { value: "jpeg", label: "JPEG" }]} onChange=${setFormat} /></div>
      <button class="btn primary block" disabled=${busy || !ids.length} onClick=${run}>${busy ? html`<span class="spinner"></span>Exporting…` : "Export"}</button>
      <button class="btn ghost block sm" onClick=${() => (copyHtml(ids), onClose())}><${Icon} n="code" s=${13} />Copy as HTML</button>
    </div>
  <//>`;
}

// =============================================================================================
// Pages

function openExportPopover() {
  if (!B.rightOpen) bset({ rightOpen: true });
  const click = () => document.querySelector(".bd-export")?.click();
  if (document.querySelector(".bd-export")) click();
  else requestAnimationFrame(click);
}

function switchPage(pageId) {
  if (B.editing) finishText(B.editing, elOf(B.editing));
  bset({ page: pageId, sel: [], hover: null, editing: null, vecEdit: null, view: { ...B.view, fitPending: true } });
  if (B.live) sendLivePresence({ page: pageId, selection: [] }, { immediate: true });
}

function PagesList() {
  const b = useBoard(CANVAS_ONLY);
  const [renaming, setRenaming] = useState(null);
  const add = () => {
    if (B.editing) finishText(B.editing, elOf(B.editing));
    const id = newId();
    commit([{ op: "addPage", page: { id, name: `Page ${B.board.pages.length + 1}`, children: [] } }], { label: "Add page" });
    bset({ page: id, sel: [], editing: null, vecEdit: null });
    setRenaming(id);
  };
  const menu = (e, p) => {
    e.preventDefault();
    openMenu(e.clientX, e.clientY, [
      { label: "Rename", icon: "text", run: () => setRenaming(p.id) },
      { label: "Delete page", icon: "trash", danger: true, disabled: B.board.pages.length < 2, run: () => commit([{ op: "deletePage", id: p.id }], { label: "Delete page" }) },
    ]);
  };
  return html`<section class="bd-pages">
    <div class="bd-head"><h3>Pages</h3><button class="icon-btn sm" title="Add a page" onClick=${add}><${Icon} n="plus" s=${14} /></button></div>
    ${b.board.pages.map((p) => html`<div key=${p.id} class="bd-page ${p.id === (b.page ?? b.board.pages[0].id) ? "on" : ""}" onClick=${() => p.id !== B.page && switchPage(p.id)} onDblClick=${() => setRenaming(p.id)} onContextMenu=${(e) => menu(e, p)}>
        <${Icon} n="page" s=${14} />
        ${renaming === p.id
          ? html`<${NameInput} value=${p.name} onDone=${(v) => (setRenaming(null), v && v !== p.name && commit([{ op: "setPage", id: p.id, name: v }], { label: "Rename page" }))} />`
          : html`<span class="nm">${p.name}</span>`}
        <span class="n">${p.children.length || ""}</span>
      </div>`)}
  </section>`;
}

function NameInput({ value, onDone }) {
  const ref = useRef();
  // Enter and Escape finish it; the blur their removal of the field causes mustn't finish it again.
  const settled = useRef(false);
  const done = (v) => {
    if (settled.current) return;
    settled.current = true;
    onDone(v);
  };
  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);
  return html`<input ref=${ref} class="bd-name-input" value=${value} spellcheck=${false}
    onClick=${(e) => e.stopPropagation()} onPointerDown=${(e) => e.stopPropagation()}
    onKeyDown=${(e) => {
      e.stopPropagation();
      if (e.key === "Enter") done(e.target.value.trim());
      if (e.key === "Escape") done(null);
    }}
    onBlur=${(e) => done(e.target.value.trim())} />`;
}

// =============================================================================================
// Layers

export function layerIcon(n, b = B.board) {
  if (n.mask) return "mask";
  if (n.isComponentSet) return "componentSet";
  if (n.isComponent) return "component";
  if (n.instanceOf) return "instance";
  if (n.type === "text") return "text";
  if (n.type === "image") return "image";
  if (n.type === "video") return "video";
  if (n.shader && !n.children?.length) return "shader";
  if (n.type === "svg") return "vector";
  if (n.type === "vector") return { g: "layers", rect: "square", circle: "ellipse", ellipse: "ellipse", line: "line", polyline: "line", polygon: "triangle", path: "pen", text: "text", image: "image" }[n.tag] ?? "vector";
  if (!n.parent) return "frame";
  if (isGrid(n)) return "grid";
  if (isFlex(n)) return (n.style.flexDirection ?? "row").startsWith("column") ? "flexCol" : "flexRow";
  void b;
  return (n.children ?? []).length ? "freeLayout" : "square";
}

/** Cached flattened layer tree topology keyed by (pageId, open, treeVer) so style edits never re-walk 16,000+ nodes. */
let layerTreeCache = null;
function getLayerTree(board, page, open, treeVer) {
  const nodes = board?.nodes;
  const pageId = page?.id ?? "";
  if (layerTreeCache && layerTreeCache.pageId === pageId && layerTreeCache.open === open && layerTreeCache.treeVer === treeVer) {
    return layerTreeCache;
  }
  const items = [];
  const order = [];
  const idToIdx = new Map();
  let deepest = 0;
  const walk = (id, depth, masked) => {
    const n = nodes?.[id];
    if (!n) return;
    const isOpen = open.has(id);
    idToIdx.set(id, items.length);
    order.push(id);
    items.push({ id, depth, open: isOpen, masked });
    if (depth > deepest) deepest = depth;
    if (!n.children?.length || !isOpen) return;
    const marks = maskMarks(board, n);
    for (let i = 0; i < n.children.length; i++) walk(n.children[i], depth + 1, marks?.get(n.children[i]));
  };
  const roots = page?.children ?? [];
  for (let i = 0; i < roots.length; i++) walk(roots[i], 0, undefined);
  layerTreeCache = { pageId, open, treeVer, items, order, idToIdx, deepest };
  return layerTreeCache;
}

const LAYER_LIST_SKIPS = [
  ...CANVAS_ONLY.filter((k) => k !== "drop" && k !== "dropFlash"),
  "past",
  "future",
  "comments",
  "thread",
  "draft",
  "showResolved",
  "live",
  "working",
  "leftOpen",
  "rightOpen",
  "leftW",
  "leftTab",
  "rightTab",
  "designView",
  "historyOpen",
  "historySaving",
  "showLabels",
  "scaleFrom",
  "scaling",
  "play",
];

function LayersList() {
  // Its rows show where a dragged layer would go, not the view; hover is toggled directly via DOM
  // so gliding the pointer over the canvas never rebuilds a 5,000-row layer list.
  const b = useBoard(LAYER_LIST_SKIPS);
  const page = currentPage();
  const ref = useRef();
  const hoverRowRef = useRef(null);
  const [room, setRoom] = useState(236);
  const [scroll, setScroll] = useState({ top: 0, h: 600 });
  const tree = getLayerTree(b.board, page, b.open, b.treeVer);
  const { items, order, idToIdx, deepest } = tree;
  lastLayerOrder = order;
  const picked = b.sel.length ? new Set(b.sel) : null;
  const flashId = b.dropFlash?.id ?? null;
  const { step, width } = indentFor(deepest, room);
  const ROW_H = 24;
  const virtual = items.length > 150;
  const firstIdx = virtual ? Math.max(0, Math.floor(scroll.top / ROW_H) - 16) : 0;
  const lastIdx = virtual ? Math.min(items.length, Math.ceil((scroll.top + scroll.h) / ROW_H) + 16) : items.length;
  const isUnderSel = (id) => {
    if (!picked) return false;
    let cur = b.board.nodes[id]?.parent;
    while (cur) {
      if (picked.has(cur)) return true;
      cur = b.board.nodes[cur]?.parent;
    }
    return false;
  };
  const isLitIdx = (idx) => {
    if (!picked || idx < 0 || idx >= items.length) return false;
    const id = items[idx].id;
    return picked.has(id) || isUnderSel(id);
  };
  const visibleRows = [];
  for (let i = firstIdx; i < lastIdx; i++) {
    const it = items[i];
    const n = b.board.nodes[it.id];
    if (!n) continue;
    const on = Boolean(picked?.has(it.id));
    const under = !on && isUnderSel(it.id);
    const cap = on || under ? (isLitIdx(i - 1) ? "" : "t") + (isLitIdx(i + 1) ? "" : "b") : "";
    visibleRows.push({
      id: it.id,
      depth: it.depth,
      n,
      on,
      under,
      open: it.open,
      hovered: false,
      renaming: b.renaming === it.id,
      masked: it.masked,
      dropSettled: flashId === it.id,
      cap,
    });
  }
  // The room the rows have, as the panel is dragged wider or narrower.
  useEffect(() => {
    const list = ref.current?.querySelector(".bd-rows");
    if (!list) return;
    let scrollRaf = 0;
    const sync = () => setScroll((s) => (s.top === list.scrollTop && s.left === list.scrollLeft && s.h === list.clientHeight ? s : { top: list.scrollTop, left: list.scrollLeft, h: list.clientHeight || 600 }));
    const onScroll = () => {
      if (!scrollRaf) {
        scrollRaf = requestAnimationFrame(() => {
          scrollRaf = 0;
          sync();
        });
      }
    };
    list.addEventListener("scroll", onScroll, { passive: true });
    let ro;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(() => {
        setRoom(list.clientWidth - 12);
        sync();
      });
      ro.observe(list);
    }
    return () => {
      if (scrollRaf) cancelAnimationFrame(scrollRaf);
      list.removeEventListener("scroll", onScroll);
      ro?.disconnect();
    };
  }, []);
  // Lightweight O(1) DOM class toggle for row hover highlight (zero Preact re-renders on pointermove).
  useEffect(() => {
    const syncHover = () => {
      const list = ref.current?.querySelector(".bd-rows");
      const prev = hoverRowRef.current;
      const nextId = B.hover;
      const next = nextId && list ? list.querySelector(`.bd-row[data-lid="${nextId}"]`) : null;
      if (prev === next) return;
      if (prev?.isConnected) prev.classList.remove("hover");
      if (next) next.classList.add("hover");
      hoverRowRef.current = next;
    };
    syncHover();
    return onBoard(syncHover, ["view", "guides", "words", "presence", "peers", "following"]);
  }, []);
  useLayoutEffect(() => {
    const list = ref.current?.querySelector(".bd-rows");
    const prev = hoverRowRef.current;
    const next = B.hover && list ? list.querySelector(`.bd-row[data-lid="${B.hover}"]`) : null;
    if (prev && prev !== next && prev.isConnected) prev.classList.remove("hover");
    if (next) next.classList.add("hover");
    hoverRowRef.current = next;
  }, [firstIdx, lastIdx, items]);
  // Keep the selected layer in sight using O(1) index lookup and zero getComputedStyle reads.
  useLayoutEffect(() => {
    if (!b.sel.length) return;
    const list = ref.current?.querySelector(".bd-rows");
    if (!list) return;
    let firstSelIdx = -1;
    for (let i = 0; i < b.sel.length; i++) {
      const idx = idToIdx.get(b.sel[i]);
      if (idx !== undefined && (firstSelIdx < 0 || idx < firstSelIdx)) firstSelIdx = idx;
    }
    if (firstSelIdx < 0) return;
    const depth = items[firstSelIdx].depth;
    if (virtual && (firstSelIdx < firstIdx || firstSelIdx >= lastIdx)) {
      const ch = scroll.h || list.clientHeight || 600;
      const target = Math.max(0, firstSelIdx * ROW_H - ch / 2 + ROW_H / 2);
      list.scrollTop = target;
      setScroll({ top: target, left: scroll.left ?? 0, h: ch });
      return;
    }
    reveal(list, null, { vertical: true, topPx: firstSelIdx * ROW_H, rowH: ROW_H, step, depth, listW: room + 12, contentW: width, scrollTop: scroll.top, scrollLeft: scroll.left ?? 0, listH: scroll.h });
  }, [b.sel.join()]);
  // A group just opened brings its first layer into sight.
  useLayoutEffect(() => {
    if (!revealNext) return;
    const list = ref.current?.querySelector(".bd-rows");
    const nid = revealNext;
    revealNext = null;
    const idx = idToIdx.get(nid);
    if (list && idx !== undefined) {
      reveal(list, null, { vertical: false, topPx: idx * ROW_H, rowH: ROW_H, step, depth: items[idx].depth, listW: room + 12, contentW: width, scrollTop: scroll.top, scrollLeft: scroll.left ?? 0, listH: scroll.h });
    }
  });
  return html`<section class="bd-layers" ref=${ref}>
    <div class="bd-head"><h3>Layers</h3></div>
    <div class="bd-rows" style=${{ "--step": step + "px", "--row-w": width + "px" }} onPointerDown=${layerDown}>
      ${items.length
        ? virtual
          ? html`<div style=${{ paddingTop: `${firstIdx * ROW_H}px`, paddingBottom: `${Math.max(0, (items.length - lastIdx) * ROW_H)}px` }}>
              ${visibleRows.map((r) => html`<${Row} key=${r.id} ...${r} />`)}
            </div>`
          : visibleRows.map((r) => html`<${Row} key=${r.id} ...${r} />`)
        : html`<p class="bd-hint">Layers you draw, paste or an agent writes appear here.</p>`}
      ${b.drop?.layer && html`<div class="bd-row-drop ${b.drop.layer.inside ? "inside" : ""}" style=${{ top: b.drop.layer.y + "px", left: b.drop.layer.x + "px", width: b.drop.layer.w + "px" }}></div>`}
    </div>
  </section>`;
}

/** How far each level of the layer list steps in at most: the chevron (16) and the gap after it (4), so a layer's chevron sits under its parent's icon. */
const INDENT = 20;
/** How little a level may step in when the layers go deep, and still read as a level. */
const INDENT_MIN = 12;
/** A row's own parts: its left edge (6), the chevron and its gap (20), the icon and its gap (22), and its right edge (4). */
const ROW_PARTS = 52;
/** The least room a layer's name keeps, however deep the layer is. */
const NAME_ROOM = 96;

/**
 * How far each level steps in, and how wide every row is. Levels step in by a full 20px while the
 * deepest open layer still has room for its name; deeper than that they step in by less, down to
 * 12px, and past that the rows grow wider than the panel and the list scrolls sideways (following
 * the selection), so no name is ever squeezed out.
 */
function indentFor(deepest, room) {
  const step = deepest ? Math.max(INDENT_MIN, Math.min(INDENT, Math.floor((room - ROW_PARTS - NAME_ROOM) / deepest))) : INDENT;
  return { step, width: ROW_PARTS + deepest * step + NAME_ROOM };
}

/** A layer whose group was just opened, to bring into sight once it's listed. */
let revealNext = null;

/** Scroll the layer list just enough to show a row's chevron, icon and name without forcing getComputedStyle/reflows. */
function reveal(list, row, { vertical = true, topPx, rowH = 24, step, depth, listW, contentW, scrollTop, scrollLeft, listH } = {}) {
  if (vertical) {
    const top = topPx !== undefined ? topPx : row.offsetTop;
    const h = topPx !== undefined ? rowH : row.offsetHeight;
    const ch = listH > 0 ? listH : list.clientHeight;
    const st = scrollTop !== undefined && listH > 0 ? scrollTop : list.scrollTop;
    if (top < st) list.scrollTop = top;
    else if (top + h > st + ch) list.scrollTop = top + h - ch;
  }
  // Skip horizontal scroll geometry entirely when rows fit comfortably inside the panel.
  const cw = listW || list.clientWidth;
  const x0 = scrollLeft !== undefined && listH > 0 ? scrollLeft : list.scrollLeft;
  if (contentW !== undefined && contentW <= cw && x0 === 0) return;
  const s = step || INDENT;
  const start = depth !== undefined ? 6 + depth * s : row ? row.offsetLeft + (parseFloat(getComputedStyle(row).paddingLeft) || 6) : 6;
  const from = Math.max(0, start - s - 6);
  const sw = contentW !== undefined ? Math.max(cw, contentW) : list.scrollWidth;
  // The chevron, the icon and their gaps (42), then the name.
  const to = Math.min(sw, start + 42 + NAME_ROOM);
  if (to - from > cw || from < x0) list.scrollLeft = from;
  else if (to > x0 + cw) list.scrollLeft = to - cw;
}

/**
 * A row redraws only when what it shows changed: its layer (every change gives a layer a new
 * object), its depth, or whether it's selected, open, under the pointer or being renamed. A list of
 * hundreds of layers then costs next to nothing when the pointer moves or one layer is dragged.
 */
class Row extends Component {
  shouldComponentUpdate(next) {
    const p = this.props;
    return next.n !== p.n || next.depth !== p.depth || next.on !== p.on || next.open !== p.open || next.hovered !== p.hovered || next.renaming !== p.renaming || next.masked !== p.masked || next.under !== p.under || next.cap !== p.cap || next.dropSettled !== p.dropSettled;
  }
  render(props) {
    return LayerRow(props);
  }
}

function LayerRow({ id, depth, n, on, open, hovered, renaming, masked, under, cap, dropSettled }) {
  const toggle = (e) => {
    e.stopPropagation();
    const o = new Set(B.open);
    if (o.has(id)) o.delete(id);
    else {
      o.add(id);
      revealNext = n.children?.[0] ?? null;
    }
    bset({ open: o });
  };
  // A variant shows its values ("Primary · Medium"): the property names are the set's, said once in the inspector.
  const values = n.isComponent && n.parent && B.board.nodes[n.parent]?.isComponentSet ? Object.values(parseVariantName(n.name)) : [];
  const name = values.length ? values.join(" · ") : n.type === "text" && /^Text$|^Text \d+$/.test(n.name) ? plainText(n.text).slice(0, 40) || n.name : n.name;
  const isComp = Boolean(n.isComponentSet || n.isComponent || n.instanceOf);
  // Each level steps in by the chevron and its gap, so a layer's chevron sits under its parent's icon.
  return html`<div class="bd-row ${on ? "on" : ""} ${under ? "under" : ""} ${cap ? `cap-${cap}` : ""} ${hovered ? "hover" : ""} ${dropSettled ? "drop-settled" : ""} ${n.hidden ? "hidden" : ""} ${!n.parent ? "root" : ""} ${isComp ? "comp" : ""} ${n.hidden || n.locked ? "kept" : ""}" data-lid=${id} style=${{ "--d": depth }}
      onPointerEnter=${() => bset({ hover: id })} onPointerLeave=${() => B.hover === id && bset({ hover: null })}
      onDblClick=${(e) => (e.stopPropagation(), bset({ renaming: id }))}
      onContextMenu=${(e) => {
        e.preventDefault();
        if (!B.sel.includes(id)) select(id);
        openLayerMenu(e.clientX, e.clientY);
      }}>
    ${masked && html`<${MaskMark} kind=${masked} />`}
    ${n.children?.length ? html`<button class="tw ${open ? "open" : ""}" onPointerDown=${(e) => e.stopPropagation()} onClick=${toggle} aria-label=${open ? "Close" : "Open"}><${Icon} n="right" s=${11} w=${2} /></button>` : html`<span class="tw"></span>`}
    <span class="ico"><${Icon} n=${layerIcon(n)} s=${14} /></span>
    ${renaming
      ? html`<${NameInput} value=${n.name} onDone=${(v) => (bset({ renaming: null }), v && v !== n.name && commit([{ op: "set", id, name: v }], { label: "Rename" }))} />`
      : html`<span class="nm" title=${values.length ? n.name : undefined}>${name}</span>`}
    ${n.interactions?.some((ix) => !ix.disabled) && html`<span class="bd-ix-dot" title=${`${n.interactions.filter((ix) => !ix.disabled).length} interaction${n.interactions.filter((ix) => !ix.disabled).length === 1 ? "" : "s"}`}><${Icon} n="bolt" s=${10} /></span>`}
    <span class="acts">
      <button class="icon-btn sm ${n.locked ? "keep" : ""}" title=${n.locked ? "Unlock (⇧⌘L)" : "Lock (⇧⌘L)"} onPointerDown=${(e) => e.stopPropagation()} onClick=${(e) => (e.stopPropagation(), commit([{ op: "set", id, locked: n.locked ? null : true }], { label: n.locked ? "Unlock" : "Lock" }))}><${Icon} n=${n.locked ? "lock" : "unlock"} s=${12} /></button>
      <button class="icon-btn sm ${n.hidden ? "keep" : ""}" title=${n.hidden ? "Show (⇧⌘H)" : "Hide (⇧⌘H)"} onPointerDown=${(e) => e.stopPropagation()} onClick=${(e) => (e.stopPropagation(), commit([{ op: "set", id, hidden: n.hidden ? null : true }], { label: n.hidden ? "Show" : "Hide" }))}><${Icon} n=${n.hidden ? "eyeOff" : "eye"} s=${12} /></button>
    </span>
  </div>`;
}

/** Click a row to select it (⇧ for a range, ⌘ to add); drag it to move the layer. */
let lastLayerOrder = [];

function layerDown(e) {
  const row = e.target.closest?.(".bd-row");
  if (!row || e.button !== 0) return;
  // Words being typed, or a field being edited, are kept for the layer they were for, before the
  // selection moves (as a press on the canvas does).
  // (A focused text layer keeps its words through its own blur; one that isn't focused is finished here.)
  const typing = B.editing && elOf(B.editing);
  if (typing && document.activeElement !== typing) finishText(B.editing, typing);
  document.activeElement?.blur?.();
  const id = row.dataset.lid;
  if (e.metaKey || e.ctrlKey) select(id, { toggle: true });
  else if (e.shiftKey && B.sel.length) {
    const ids = lastLayerOrder.length ? lastLayerOrder : [...document.querySelectorAll(".bd-rows .bd-row")].map((r) => r.dataset.lid);
    const a = ids.indexOf(B.sel[B.sel.length - 1]);
    const z = ids.indexOf(id);
    if (a >= 0 && z >= 0) select(ids.slice(Math.min(a, z), Math.max(a, z) + 1));
    else select(id);
  } else if (!B.sel.includes(id)) select(id);
  const list = row.closest(".bd-rows");
  const x0 = e.clientX;
  const y0 = e.clientY;
  let live = false;
  let target = null;
  const move = (ev) => {
    if (!live && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 4) return;
    live = true;
    const over = document.elementFromPoint(ev.clientX, ev.clientY)?.closest?.(".bd-row");
    if (!over || over.dataset.lid === id || ancestors(B.board, over.dataset.lid).includes(id)) {
      target = null;
      return bset({ drop: null });
    }
    const r = over.getBoundingClientRect();
    const lr = list.getBoundingClientRect();
    const oid = over.dataset.lid;
    const on = node(oid);
    const f = (ev.clientY - r.top) / r.height;
    const holds = on.type === "frame" || (on.type === "svg" && !on.svg) || (on.type === "vector" && on.tag === "g");
    const inside = holds && f > 0.28 && f < 0.72;
    const before = !inside && f <= 0.5;
    target = inside ? { parent: oid, index: (on.children ?? []).length } : { ref: oid, after: !before };
    const x = over.offsetLeft + (parseFloat(getComputedStyle(over).paddingLeft) || 6) + (inside ? 18 : 0);
    bset({ drop: { layer: { y: (inside ? r.top + r.height / 2 : before ? r.top : r.bottom) - lr.top + list.scrollTop, x, w: over.offsetLeft + over.offsetWidth - 2 - x, inside } } });
  };
  const up = () => {
    removeEventListener("pointermove", move);
    removeEventListener("pointerup", up);
    bset({ drop: null });
    if (!live || !target) return;
    const selSet = new Set(B.sel);
    const ids = selSet.has(id) ? B.sel.filter((x) => !ancestors(B.board, x).some((a) => selSet.has(a))) : [id];
    const idSet = new Set(ids);
    const ops = [];
    let parent;
    let index;
    if (target.ref) {
      const r = node(target.ref);
      parent = r.parent;
      const sibs = siblingsOf(B.board, target.ref).filter((x) => !idSet.has(x));
      index = sibs.indexOf(target.ref) + (target.after ? 1 : 0);
    } else {
      parent = target.parent;
      index = (node(parent).children ?? []).filter((x) => !idSet.has(x)).length;
    }
    if (parent && (idSet.has(parent) || ancestors(B.board, parent).some((a) => idSet.has(a)))) return;
    const wrong = ids.find((x) => !canHold(parent ? node(parent) : null, node(x)));
    if (wrong) return toast({ kind: "info", title: node(wrong).type === "vector" ? "Parts of a vector stay in a vector" : "That goes in a frame", text: node(wrong).type === "vector" ? "Move them within their vector, or into a group in it." : "Only a vector's parts go inside a vector layer.", timeout: 3200 });
    const pageId = parent ? undefined : currentPage().id;
    const changedParent = Boolean(parent && ids.some((x) => (node(x)?.parent ?? null) !== parent));
    for (const [k, x] of ids.entries()) {
      ops.push({ op: "move", id: x, parent, page: pageId, index: index + k });
      // Leaving a frame for the page: it keeps its place on the board.
      if (!parent && node(x).parent) {
        const wb = worldBox(x);
        if (wb) ops.push({ op: "set", id: x, style: { position: null, left: `${Math.round(wb.x)}px`, top: `${Math.round(wb.y)}px` } });
      } else if (parent && !node(x).parent) ops.push({ op: "set", id: x, style: { left: null, top: null } });
    }
    if (commit(ops, { label: "Move" }) !== false && changedParent) flashDrop(parent);
  };
  addEventListener("pointermove", move);
  addEventListener("pointerup", up);
}

// =============================================================================================
// Things to do with the selection

const sel = () => B.sel.filter((id) => node(id));
/** The selected layers without any inside another selected one. */
const outermost = () => {
  const s = sel();
  const set = new Set(s);
  return s.filter((id) => !ancestors(B.board, id).some((a) => set.has(a)));
};

export function startTextEdit(id) {
  if (node(id)?.type !== "text" || node(id)?.locked) return;
  bset({ editing: id, sel: [id] });
}

export function deleteSelection() {
  const ids = outermost().filter((id) => !node(id).locked);
  if (!ids.length) return;
  const parent = node(ids[0]).parent;
  commit([{ op: "delete", ids }], { label: "Delete" });
  select(parent && node(parent) ? [parent] : []);
}

export function duplicateSelection() {
  const ids = outermost();
  if (!ids.length) return;
  const ops = [];
  const made = [];
  const addedByParent = new Map();
  let simBoard = B.board;
  // Process siblings in index order so each inserted copy shifts later indices predictably.
  const ordered = ids.slice().sort((a, b) => siblingsOf(B.board, a).indexOf(a) - siblingsOf(B.board, b).indexOf(b));
  for (const id of ordered) {
    const n = node(id);
    // Duplicating a variant inside a component set creates a fresh variant right beside it (as Figma does).
    if (n.isComponent && n.parent && node(n.parent)?.isComponentSet) {
      const added = addVariantOps(simBoard, id);
      ops.push(...added.ops);
      simBoard = applyOps(simBoard, added.ops).board;
      made.push(added.variantId);
      continue;
    }
    // A component's (or component set's) duplicate is a copy of it, which follows it.
    const clone = copyTree(B.board, id, n.parent);
    const c = clone.nodes[clone.id];
    // A copy of a layer pinned to a grid cell takes the next free one, not the same.
    if (n.parent && isGrid(node(n.parent)) && inFlow(B.board, id)) intoGridStyle(c.style);
    if (!n.parent) {
      // A copied artboard goes beside the original.
      const w = worldBox(id)?.width ?? pxValue(n.style.width) ?? 400;
      c.style.left = `${Math.round((pxValue(n.style.left) ?? 0) + w + 80)}px`;
    } else if (!inFlow(B.board, id) && n.type !== "vector") {
      c.style.left = `${Math.round((pxValue(n.style.left) ?? 0) + 16)}px`;
      c.style.top = `${Math.round((pxValue(n.style.top) ?? 0) + 16)}px`;
    }
    if (!n.isComponent && !n.isComponentSet) c.name = n.name;
    const sibs = siblingsOf(B.board, id);
    const parentKey = n.parent ?? "__page__";
    const prior = addedByParent.get(parentKey) ?? 0;
    ops.push({ op: "add", nodes: clone.nodes, ids: [clone.id], parent: n.parent, page: n.parent ? undefined : currentPage().id, index: sibs.indexOf(id) + 1 + prior });
    addedByParent.set(parentKey, prior + 1);
    made.push(clone.id);
  }
  commit(ops, { label: "Duplicate" });
  select(made, { record: false });
}

/** Put the selected layers (side by side in one frame) into a new frame: a flex one unless `free`. */
export function wrapSelection({ free = false } = {}) {
  const ids = outermost();
  if (!ids.length) return;
  if (ids.some((id) => node(id).type === "vector")) return groupVectors(ids);
  const parent = node(ids[0]).parent;
  if (ids.some((id) => node(id).parent !== parent)) return toast({ kind: "err", title: "Pick layers in the same frame", text: "Only layers side by side can go into one frame." });
  const sibs = siblingsOf(B.board, ids[0]);
  const ordered = sibs.filter((x) => ids.includes(x));
  // Hidden layers go in too, but only the ones drawn say where the frame goes and how big it is.
  const all = ordered.map(worldBox);
  const boxes = all.filter(Boolean);
  if (!boxes.length) return toast({ kind: "info", title: "Show the layers first", text: "Hidden layers have no place to wrap a frame round." });
  const minX = Math.min(...boxes.map((b) => b.x));
  const minY = Math.min(...boxes.map((b) => b.y));
  const maxX = Math.max(...boxes.map((b) => b.x + b.width));
  const maxY = Math.max(...boxes.map((b) => b.y + b.height));
  // A row if they sit side by side, else a column; the gap between them as it is now.
  const row = ordered.length > 1 && maxX - minX - Math.max(...boxes.map((b) => b.width)) > maxY - minY - Math.max(...boxes.map((b) => b.height));
  const gaps = boxes.slice(1).map((b, i) => (row ? b.x - (boxes[i].x + boxes[i].width) : b.y - (boxes[i].y + boxes[i].height))).filter((g) => g > 0);
  const gap = gaps.length ? Math.round(gaps.reduce((a, g) => a + g, 0) / gaps.length) : 0;
  const id = newId();
  const flowing = parent && inFlow(B.board, ordered[0]);
  const style = free ? { position: "relative", width: `${Math.round(maxX - minX)}px`, height: `${Math.round(maxY - minY)}px` } : { display: "flex", flexDirection: row ? "row" : "column", ...(gap ? { gap: `${gap}px` } : {}) };
  if (!flowing) {
    // Where it goes on its parent (or the page): where the layers were (inside any parent border).
    const pb = parent ? worldBox(parent) : { x: 0, y: 0 };
    const pel = parent ? elOf(parent) : null;
    const pcs = pel ? getComputedStyle(pel) : null;
    const bl = pcs ? parseFloat(pcs.borderLeftWidth) || 0 : 0;
    const bt = pcs ? parseFloat(pcs.borderTopWidth) || 0 : 0;
    Object.assign(style, parent ? { position: "absolute" } : {}, { left: `${Math.round(minX - pb.x - bl)}px`, top: `${Math.round(minY - pb.y - bt)}px` });
  }
  const ops = [{ op: "add", nodes: { [id]: { id, type: "frame", name: free ? "Group" : "Frame", parent, style, children: [] } }, ids: [id], parent, page: parent ? undefined : currentPage().id, index: sibs.indexOf(ordered[0]) }];
  ordered.forEach((x, k) => {
    ops.push({ op: "move", id: x, parent: id, index: k });
    const b = all[k] ?? { x: minX, y: minY };
    if (free) ops.push({ op: "set", id: x, style: { position: "absolute", left: `${Math.round(b.x - minX)}px`, top: `${Math.round(b.y - minY)}px`, right: null, bottom: null } });
    else ops.push({ op: "set", id: x, style: { position: null, left: null, top: null, right: null, bottom: null, gridColumn: null, gridRow: null, gridArea: null } });
  });
  commit(ops, { label: "Wrap in frame" });
  select(id);
}

/** Put a vector's parts (side by side in it) into a group of their own. */
function groupVectors(ids) {
  const parent = node(ids[0]).parent;
  if (ids.some((id) => node(id).type !== "vector" || node(id).parent !== parent)) return toast({ kind: "err", title: "Pick parts of one vector", text: "Only parts side by side in a vector can be grouped." });
  const sibs = siblingsOf(B.board, ids[0]);
  const ordered = sibs.filter((x) => ids.includes(x));
  const id = newId();
  const ops = [{ op: "add", nodes: { [id]: { id, type: "vector", tag: "g", name: "Group", parent, style: {}, attrs: {}, children: [] } }, ids: [id], parent, index: sibs.indexOf(ordered[0]) }];
  ordered.forEach((x, k) => ops.push({ op: "move", id: x, parent: id, index: k }));
  commit(ops, { label: "Group" });
  select(id);
}

/** What a group gives its parts that they'd lose leaving it. */
const PASSED_DOWN = ["fill", "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin", "stroke-dasharray", "stroke-opacity", "fill-opacity", "fill-rule", "font-family", "font-size", "font-weight", "text-anchor", "color"];

/** A group's parts out of it, where they are (its transform and colours go onto each), and the group gone. */
function ungroupVector(id, ops, freed) {
  const g = node(id);
  const a = g.attrs ?? {};
  if (a["clip-path"] || a.mask || a.filter) return toast({ kind: "info", title: "This group clips, masks or filters its parts", text: "Taking them out would change how they look. Make the vector one piece instead, or change them inside the group.", timeout: 5000 });
  let at = siblingsOf(B.board, id).indexOf(id);
  for (const c of g.children ?? []) {
    const cn = node(c);
    const ca = cn.attrs ?? {};
    const attrs = {};
    if (a.transform) attrs.transform = `${a.transform}${ca.transform ? ` ${ca.transform}` : ""}`;
    for (const k of PASSED_DOWN) if (a[k] !== undefined && ca[k] === undefined) attrs[k] = a[k];
    if (a.opacity !== undefined) attrs.opacity = String(round3(Number(a.opacity) * Number(ca.opacity ?? 1)));
    ops.push({ op: "move", id: c, parent: g.parent, index: at++ });
    if (Object.keys(attrs).length) ops.push({ op: "set", id: c, attrs });
    freed.push(c);
  }
  ops.push({ op: "delete", ids: [id] });
}
const round3 = (n) => Math.round(n * 1000) / 1000;

/** Take a frame's layers out of it (keeping where they are) and remove the frame; a vector group's too. */
export function ungroupSelection() {
  const ids = outermost().filter((id) => (node(id).type === "frame" || (node(id).type === "vector" && node(id).tag === "g")) && node(id).children?.length);
  if (!ids.length) return;
  const ops = [];
  const freed = [];
  for (const id of ids.filter((x) => node(x).type === "vector")) ungroupVector(id, ops, freed);
  for (const id of ids.filter((x) => node(x).type === "frame")) {
    const n = node(id);
    const sibs = siblingsOf(B.board, id);
    let at = sibs.indexOf(id);
    const flowing = n.parent && (isFlex(node(n.parent)) || isGrid(node(n.parent)));
    const pb = n.parent ? worldBox(n.parent) : { x: 0, y: 0 };
    const pel = n.parent ? elOf(n.parent) : null;
    const pcs = pel ? getComputedStyle(pel) : null;
    const bl = pcs ? parseFloat(pcs.borderLeftWidth) || 0 : 0;
    const bt = pcs ? parseFloat(pcs.borderTopWidth) || 0 : 0;
    const wasFlow = isFlex(n) || isGrid(n);
    for (const c of n.children) {
      const cb = worldBox(c);
      ops.push({ op: "move", id: c, parent: n.parent, page: n.parent ? undefined : currentPage().id, index: at++ });
      if (!flowing && cb) {
        ops.push({
          op: "set",
          id: c,
          style: {
            ...(n.parent ? { position: "absolute" } : { position: null }),
            left: `${Math.round(cb.x - pb.x - bl)}px`,
            top: `${Math.round(cb.y - pb.y - bt)}px`,
            right: null,
            bottom: null,
            ...(wasFlow ? { flexGrow: null, flexBasis: null, flex: null, alignSelf: null, gridColumn: null, gridRow: null, gridArea: null } : {}),
          },
        });
      }
      freed.push(c);
    }
    ops.push({ op: "delete", ids: [id] });
  }
  if (!ops.length) return;
  commit(ops, { label: "Ungroup" });
  select(freed);
}

/** A vector drawn as one piece, split into a layer for each part (or the other way). */
export function splitVector(id) {
  try {
    commit(splitSvgOps(B.board, id), { label: "Split into layers" });
    bset({ open: new Set([...B.open, id]) });
  } catch (e) {
    toast({ kind: "info", title: "Couldn't split it", text: e.message, timeout: 4000 });
  }
}
let converting = false;
/**
 * Text layers made vectors, a shape for each letter: they look the same, and can't be typed in any
 * more. The engine's browser works out the shapes.
 */
export async function convertTextToVector(ids = B.sel) {
  const texts = ids.filter((id) => node(id)?.type === "text" && !node(id).locked);
  if (!texts.length || converting) return false;
  const problem = texts.map((id) => outlineProblem(B.board, id)).find(Boolean);
  if (problem) {
    toast({ kind: "info", title: "Couldn't convert it to a vector", text: problem, timeout: 6000 });
    return false;
  }
  if (B.editing) bset({ editing: null });
  converting = true;
  // Most take a moment too short to say so.
  let busy = 0;
  const slow = setTimeout(() => (busy = toast({ kind: "info", title: "Converting to vector…", timeout: 0 })), 500);
  const board = B.id;
  try {
    await saved();
    const state = (id) => JSON.stringify([node(id)?.text, node(id)?.style, node(id)?.parent]);
    const was = new Map(texts.map((id) => [id, state(id)]));
    const { outlines } = await api("/api/board/outline-text", { id: board, nodes: texts });
    if (B.id !== board || texts.some((id) => state(id) !== was.get(id))) {
      toast({ kind: "info", title: "The text changed while it was being converted", text: "Nothing was converted. Try again.", timeout: 5000 });
      return false;
    }
    const own = texts.reduce((n, id) => n + ownWordsOf(B.board, id), 0);
    const ops = texts.flatMap((id) => outlineTextOps(B.board, id, outlines[id]));
    if (commit(ops, { label: "Convert to vector" }) === false) return false;
    select(texts);
    const kept = texts.reduce((n, id) => n + (outlines[id].words ?? 0), 0);
    toast({
      title: texts.length === 1 ? "Converted to a vector" : `Converted ${texts.length} texts to vectors`,
      text: [
        "Each letter is a shape now. Undo brings the text back.",
        kept && `${kept} emoji stayed as ${kept === 1 ? "it was" : "they were"}: an emoji is a picture, with no outline.`,
        texts.some((id) => outlines[id].approximate) && "A fill that vectors can't have became a plain colour.",
        own && `${own} cop${own === 1 ? "y" : "ies"} of the component had other words, and now show${own === 1 ? "s" : ""} these.`,
      ]
        .filter(Boolean)
        .join(" "),
      timeout: 5000,
    });
    return true;
  } catch (e) {
    fail(e, "Couldn't convert it to a vector");
    return false;
  } finally {
    clearTimeout(slow);
    if (busy) dismiss(busy);
    converting = false;
  }
}
export function flattenVector(id) {
  try {
    commit(flattenSvgOps(B.board, id), { label: "Make one piece" });
    select(id);
  } catch (e) {
    toast({ kind: "info", title: "Couldn't make it one piece", text: e.message, timeout: 4000 });
  }
}

/** Ops to lay one frame out by hand (`on = false`) or with flex (`on = true`), or null when a hidden frame can't be measured. */
export function flexOps(id, on) {
  const n = node(id);
  if (!n || n.type !== "frame") return [];
  if (on) {
    const fb = worldBox(id);
    const el = elOf(id);
    const kids = (n.children ?? []).filter((c) => node(c));
    const drawn = fb && el ? kids.filter((c) => !node(c).hidden).map((c) => ({ id: c, b: worldBox(c) })).filter((o) => o.b) : [];
    const style = { display: "flex", flexDirection: n.style.flexDirection ?? "column" };
    const ops = [];
    if (drawn.length && fb && el) {
      const minX = Math.min(...drawn.map((o) => o.b.x));
      const minY = Math.min(...drawn.map((o) => o.b.y));
      const maxX = Math.max(...drawn.map((o) => o.b.x + o.b.width));
      const maxY = Math.max(...drawn.map((o) => o.b.y + o.b.height));
      const maxW = Math.max(...drawn.map((o) => o.b.width));
      const maxH = Math.max(...drawn.map((o) => o.b.height));
      const row = drawn.length > 1 ? maxX - minX - maxW > maxY - minY - maxH : !(n.style.flexDirection ?? "column").startsWith("column");
      style.flexDirection = row ? "row" : "column";
      const ordered = drawn.slice().sort((a, b) => (row ? a.b.x - b.b.x || a.b.y - b.b.y : a.b.y - b.b.y || a.b.x - b.b.x));
      const gaps = ordered
        .slice(1)
        .map((o, i) => (row ? o.b.x - (ordered[i].b.x + ordered[i].b.width) : o.b.y - (ordered[i].b.y + ordered[i].b.height)))
        .filter((g) => g >= 0);
      const gap = gaps.length ? Math.round(gaps.reduce((a, g) => a + g, 0) / gaps.length) : 0;
      if (gap > 0 && !n.style.gap) style.gap = `${gap}px`;
      // Infer padding when children sit inside the frame's inner border box and frame has no padding yet.
      const cs = getComputedStyle(el);
      const px = (v) => parseFloat(v) || 0;
      const inL = fb.x + px(cs.borderLeftWidth);
      const inT = fb.y + px(cs.borderTopWidth);
      const inR = fb.x + fb.width - px(cs.borderRightWidth);
      const inB = fb.y + fb.height - px(cs.borderBottomWidth);
      const hasPad = n.style.padding || n.style.paddingTop || n.style.paddingRight || n.style.paddingBottom || n.style.paddingLeft;
      if (!hasPad) {
        const pt = Math.round(minY - inT);
        const pr = Math.round(inR - maxX);
        const pb = Math.round(inB - maxY);
        const pl = Math.round(minX - inL);
        if (pt >= 0 && pr >= 0 && pb >= 0 && pl >= 0 && (pt > 0 || pr > 0 || pb > 0 || pl > 0)) {
          if (pt === pr && pr === pb && pb === pl) style.padding = `${pt}px`;
          else if (pt === pb && pl === pr) style.padding = `${pt}px ${pl}px`;
          else Object.assign(style, { paddingTop: `${pt}px`, paddingRight: `${pr}px`, paddingBottom: `${pb}px`, paddingLeft: `${pl}px` });
        }
      }
      // Infer cross-axis alignment if 2+ children share centres or trailing edges.
      if (ordered.length > 1 && !n.style.alignItems) {
        const starts = ordered.map((o) => (row ? o.b.y : o.b.x));
        const mids = ordered.map((o) => (row ? o.b.y + o.b.height / 2 : o.b.x + o.b.width / 2));
        const ends = ordered.map((o) => (row ? o.b.y + o.b.height : o.b.x + o.b.width));
        const spread = (arr) => Math.max(...arr) - Math.min(...arr);
        if (spread(starts) <= 4) style.alignItems = "flex-start";
        else if (spread(mids) <= 4) style.alignItems = "center";
        else if (spread(ends) <= 4) style.alignItems = "flex-end";
      }
      // Reorder children in reading order along the inferred flex axis.
      const orderIds = [...ordered.map((o) => o.id), ...kids.filter((c) => !ordered.some((o) => o.id === c))];
      const curOrder = kids.slice();
      orderIds.forEach((cid, k) => {
        if (curOrder[k] === cid) return;
        curOrder.splice(curOrder.indexOf(cid), 1);
        curOrder.splice(k, 0, cid);
        ops.push({ op: "move", id: cid, parent: id, index: k });
      });
    }
    ops.unshift({ op: "set", id, style });
    for (const c of kids) ops.push({ op: "set", id: c, style: { position: null, inset: null, left: null, top: null, right: null, bottom: null } });
    return ops;
  }
  const fb = worldBox(id);
  const el = elOf(id);
  // A hidden frame isn't drawn, so there's nowhere to measure its layers from.
  if (!fb || !el) {
    toast({ kind: "info", title: "Show the frame first", text: "Its layers are placed where they're drawn, and a hidden frame isn't drawn." });
    return null;
  }
  const cs = getComputedStyle(el);
  const ops = [{ op: "set", id, style: { display: null, flexDirection: null, flexWrap: null, gap: null, rowGap: null, columnGap: null, justifyContent: null, alignItems: null, position: n.style.position ?? (n.parent ? "relative" : null), width: `${Math.round(fb.width)}px`, height: `${Math.round(fb.height)}px` } }];
  for (const c of n.children ?? []) {
    const cb = worldBox(c);
    if (!cb) continue;
    ops.push({ op: "set", id: c, style: { position: "absolute", inset: null, left: `${Math.round(cb.x - fb.x - (parseFloat(cs.borderLeftWidth) || 0))}px`, top: `${Math.round(cb.y - fb.y - (parseFloat(cs.borderTopWidth) || 0))}px`, right: null, bottom: null, width: `${Math.round(cb.width)}px`, height: node(c).type === "text" ? node(c).style.height ?? null : `${Math.round(cb.height)}px`, flexGrow: null, flexBasis: null, alignSelf: null } });
  }
  return ops;
}

/** Lay a frame's layers out by hand (each where it is now) or with flex (inferring direction, order, gap, padding & alignment, as Figma's ⇧A does). */
export function setFlex(id, on) {
  const ops = flexOps(id, on);
  if (ops?.length) commit(ops, { label: on ? "Add flex" : "Remove flex" });
}

/**
 * Line layers up: several by the box they make together, one by its frame. Only layers placed by
 * hand move; a frame's flex layout places the rest.
 */
/**
 * Contextual alignment:
 * - One layer -> align inside its parent frame.
 * - Multiple layers across different parent frames (e.g. a title selected inside each of 3 cards) ->
 *   align each layer within its own parent frame (or each multi-child cluster within its parent)
 *   instead of dragging every layer across the canvas onto one global edge.
 * - Multiple siblings in the same parent (or top-level artboards) -> align to their shared bounding box.
 */
export function alignSelection(edge) {
  const ids = outermost().filter((id) => !inFlow(B.board, id) && !node(id).locked);
  if (!ids.length) return;
  const boxes = Object.fromEntries(ids.map((id) => [id, worldBox(id)]).filter(([, b]) => b));
  const validIds = Object.keys(boxes);
  if (!validIds.length) return;

  const innerBoxOf = (p) => {
    const pb = worldBox(p);
    if (!pb) return null;
    const el = elOf(p);
    if (!el) return pb;
    const cs = getComputedStyle(el);
    const bl = parseFloat(cs.borderLeftWidth) || 0;
    const bt = parseFloat(cs.borderTopWidth) || 0;
    return {
      x: pb.x + bl,
      y: pb.y + bt,
      width: pb.width - bl - (parseFloat(cs.borderRightWidth) || 0),
      height: pb.height - bt - (parseFloat(cs.borderBottomWidth) || 0),
    };
  };

  const alignGroup = (groupIds, ref, ops) => {
    if (!ref) return;
    for (const id of groupIds) {
      const b = boxes[id];
      const dx = edge === "left" ? ref.x - b.x : edge === "right" ? ref.x + ref.width - b.x - b.width : edge === "hcenter" ? ref.x + ref.width / 2 - b.x - b.width / 2 : 0;
      const dy = edge === "top" ? ref.y - b.y : edge === "bottom" ? ref.y + ref.height - b.y - b.height : edge === "vcenter" ? ref.y + ref.height / 2 - b.y - b.height / 2 : 0;
      if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) continue;
      ops.push(...shiftSteps([id], dx, dy));
    }
  };

  const unionBox = (groupIds) => {
    const all = groupIds.map((id) => boxes[id]);
    const x = Math.min(...all.map((b) => b.x));
    const y = Math.min(...all.map((b) => b.y));
    return { x, y, width: Math.max(...all.map((b) => b.x + b.width)) - x, height: Math.max(...all.map((b) => b.y + b.height)) - y };
  };

  const byParent = new Map();
  for (const id of validIds) {
    const p = node(id)?.parent ?? null;
    if (!byParent.has(p)) byParent.set(p, []);
    byParent.get(p).push(id);
  }

  const ops = [];
  if (validIds.length === 1) {
    const p = node(validIds[0]).parent;
    if (!p) return;
    alignGroup(validIds, innerBoxOf(p), ops);
  } else if (byParent.size > 1 && ![...byParent.keys()].includes(null)) {
    // Multi-parent selection (e.g. one title selected inside each of several cards):
    // align each parent's selection independently against its parent frame (or sibling group).
    for (const [p, groupIds] of byParent) {
      const ref = groupIds.length === 1 ? innerBoxOf(p) : unionBox(groupIds);
      alignGroup(groupIds, ref, ops);
    }
  } else {
    alignGroup(validIds, unionBox(validIds), ops);
  }
  if (ops.length) commit(ops, { label: "Align" });
}

/** Even gaps between three or more layers, across or down. */
export function distributeSelection(axis) {
  const ids = outermost().filter((id) => !inFlow(B.board, id) && !node(id).locked);
  if (ids.length < 3) return toast({ kind: "info", title: "Pick three or more layers", text: "Their gaps are made even, between the first and the last.", timeout: 3000 });
  const x = axis === "x";
  const list = ids.map((id) => ({ id, b: worldBox(id) })).filter((o) => o.b).sort((a, b) => (x ? a.b.x - b.b.x : a.b.y - b.b.y));
  const first = list[0].b;
  const last = list[list.length - 1].b;
  const span = x ? last.x + last.width - first.x : last.y + last.height - first.y;
  const sizes = list.reduce((t, o) => t + (x ? o.b.width : o.b.height), 0);
  const gap = (span - sizes) / (list.length - 1);
  let pos = x ? first.x : first.y;
  const ops = [];
  for (const o of list) {
    const d = pos - (x ? o.b.x : o.b.y);
    if (Math.abs(d) >= 0.5) ops.push(...shiftSteps([o.id], x ? d : 0, x ? 0 : d));
    pos += (x ? o.b.width : o.b.height) + gap;
  }
  commit(ops, { label: "Distribute" });
}

/** Parse rotation (deg) and horizontal/vertical flips from a layer's CSS transform. */
export function transformOf(n) {
  const t = n?.style?.transform ?? "";
  const rot = /rotate\((-?[\d.]+)deg\)/.exec(t);
  const deg = rot ? Number(rot[1]) : 0;
  const sc = /scale\((-?[\d.]+)(?:\s*,\s*(-?[\d.]+))?\)/.exec(t);
  const sx = /scaleX\((-?[\d.]+)\)/.exec(t);
  const sy = /scaleY\((-?[\d.]+)\)/.exec(t);
  const flipX = sx ? Number(sx[1]) < 0 : sc ? Number(sc[1]) < 0 : false;
  const flipY = sy ? Number(sy[1]) < 0 : sc ? Number(sc[2] ?? sc[1]) < 0 : false;
  return { deg, flipX, flipY };
}

/** Serialize rotation and flips back to CSS transform (null when identity). */
export function formatTransform({ deg = 0, flipX = false, flipY = false }) {
  const parts = [];
  const d = Math.round(deg * 10) / 10;
  if (d) parts.push(`rotate(${d}deg)`);
  if (flipX) parts.push("scaleX(-1)");
  if (flipY) parts.push("scaleY(-1)");
  return parts.length ? parts.join(" ") : null;
}

/** Update rotation or horizontal/vertical flip inside a CSS transform while preserving other transform functions. */
function patchTransformStr(raw, { addDeg = 0, toggleFlipX = false, toggleFlipY = false }) {
  let t = (raw ?? "").trim();
  if (t === "none") t = "";
  if (addDeg) {
    const rotRe = /\brotate\(\s*(-?[\d.]+)deg\s*\)/;
    const m = rotRe.exec(t);
    const prev = m ? Number(m[1]) || 0 : 0;
    const next = Math.round((((prev + addDeg) % 360) + 360) % 360 * 10) / 10;
    if (m) t = t.replace(rotRe, next ? `rotate(${next}deg)` : "");
    else if (next) t = `rotate(${next}deg)${t ? ` ${t}` : ""}`;
  }
  const toggleAxis = (axis) => {
    const fn = axis === "x" ? "scaleX" : "scaleY";
    const axisRe = new RegExp(`\\b${fn}\\(\\s*(-?[\\d.]+)\\s*\\)`);
    const am = axisRe.exec(t);
    if (am) {
      const v = -(Number(am[1]) || 1);
      t = t.replace(axisRe, Math.abs(v - 1) < 1e-4 ? "" : `${fn}(${v})`);
      return;
    }
    const scRe = /\bscale\(\s*(-?[\d.]+)(?:\s*,\s*(-?[\d.]+))?\s*\)/;
    const sm = scRe.exec(t);
    if (sm) {
      let sx = Number(sm[1]) || 1;
      let sy = sm[2] !== undefined ? Number(sm[2]) || 1 : sx;
      if (axis === "x") sx = -sx;
      else sy = -sy;
      t = t.replace(scRe, Math.abs(sx - 1) < 1e-4 && Math.abs(sy - 1) < 1e-4 ? "" : sx === sy ? `scale(${sx})` : `scale(${sx}, ${sy})`);
      return;
    }
    t = `${t ? `${t} ` : ""}${fn}(-1)`;
  };
  if (toggleFlipX) toggleAxis("x");
  if (toggleFlipY) toggleAxis("y");
  const clean = t.replace(/\s+/g, " ").trim();
  return clean || null;
}

/** Rotate the selected layer(s) 90° clockwise, preserving any flips and other CSS transforms. */
export function rotateBy90(list = sel()) {
  const ids = list.filter((id) => node(id) && !node(id).locked && node(id).type !== "vector");
  if (!ids.length) return;
  commit(
    ids.map((id) => ({ op: "set", id, style: { transform: patchTransformStr(node(id)?.style?.transform, { addDeg: 90 }) } })),
    { label: "Rotate 90°" },
  );
}

/** Mirror the selected layer(s) horizontally ("x") or vertically ("y"), preserving rotation and other CSS transforms. */
export function flipSelection(axis, list = sel()) {
  const ids = list.filter((id) => node(id) && !node(id).locked && node(id).type !== "vector");
  if (!ids.length) return;
  commit(
    ids.map((id) => ({
      op: "set",
      id,
      style: { transform: patchTransformStr(node(id)?.style?.transform, axis === "x" ? { toggleFlipX: true } : { toggleFlipY: true }) },
    })),
    { label: axis === "x" ? "Flip horizontal" : "Flip vertical" },
  );
}

/** Whether the selection can be lined up (layers placed by hand, not by a flex layout). */
export const canAlign = () => {
  const ids = outermost().filter((id) => !inFlow(B.board, id));
  return ids.length > 1 || (ids.length === 1 && Boolean(node(ids[0]).parent));
};

function restack(where) {
  const ids = outermost().filter((id) => !node(id)?.locked);
  if (!ids.length) return;
  const byParent = new Map();
  for (const id of ids) {
    const p = node(id).parent ?? null;
    if (!byParent.has(p)) byParent.set(p, []);
    byParent.get(p).push(id);
  }
  const ops = [];
  for (const [parent, group] of byParent) {
    const sibs = siblingsOf(B.board, group[0]).slice();
    const page = parent ? undefined : currentPage().id;
    const sorted = group.slice().sort((a, b) => sibs.indexOf(a) - sibs.indexOf(b));
    if (where === "front") {
      // Ascending order moved to the top preserves relative z-order among selected layers.
      for (const id of sorted) {
        const i = sibs.indexOf(id);
        const to = sibs.length - 1;
        if (i !== to) {
          sibs.splice(i, 1);
          sibs.splice(to, 0, id);
          ops.push({ op: "move", id, parent, page, index: to });
        }
      }
    } else if (where === "back") {
      // Descending order moved to index 0 preserves relative z-order among selected layers.
      for (const id of sorted.slice().reverse()) {
        const i = sibs.indexOf(id);
        if (i !== 0) {
          sibs.splice(i, 1);
          sibs.splice(0, 0, id);
          ops.push({ op: "move", id, parent, page, index: 0 });
        }
      }
    } else if (where === "forward") {
      let ceiling = sibs.length - 1;
      for (const id of sorted.slice().reverse()) {
        const i = sibs.indexOf(id);
        const to = Math.min(ceiling, i + 1);
        if (to !== i) {
          sibs.splice(i, 1);
          sibs.splice(to, 0, id);
          ops.push({ op: "move", id, parent, page, index: to });
        }
        ceiling = to - 1;
      }
    } else {
      let floor = 0;
      for (const id of sorted) {
        const i = sibs.indexOf(id);
        const to = Math.max(floor, i - 1);
        if (to !== i) {
          sibs.splice(i, 1);
          sibs.splice(to, 0, id);
          ops.push({ op: "move", id, parent, page, index: to });
        }
        floor = to + 1;
      }
    }
  }
  if (ops.length) commit(ops, { label: "Reorder" });
}

const toggleAll = (key) => {
  const ids = sel();
  if (!ids.length) return;
  const on = !ids.every((id) => node(id)[key]);
  commit(ids.map((id) => ({ op: "set", id, [key]: on ? true : null })), { label: key === "hidden" ? (on ? "Hide" : "Show") : on ? "Lock" : "Unlock" });
};

function nudge(dx, dy) {
  const s = sel().filter((id) => !node(id).locked);
  if (!s.length) return;
  // In a flex layout, arrow keys along the layout's axis reorder the layer (as in Figma's Auto Layout).
  if (s.length === 1 && inFlow(B.board, s[0])) {
    const id = s[0];
    const p = node(id)?.parent;
    const pn = p ? node(p) : null;
    if (pn && isFlex(pn)) {
      const dir = pn.style.flexDirection ?? "row";
      const col = dir.startsWith("column");
      const rev = dir.endsWith("-reverse");
      const delta = col ? Math.sign(dy) : Math.sign(dx);
      if (delta !== 0) {
        const step = rev ? -delta : delta;
        const all = pn.children ?? [];
        const flow = all.filter((c) => !node(c)?.hidden && inFlow(B.board, c));
        const fi = flow.indexOf(id);
        const ni = fi + step;
        if (fi >= 0 && ni >= 0 && ni < flow.length) {
          const targetIndex = all.indexOf(flow[ni]);
          commit([{ op: "move", id, parent: p, index: targetIndex }], { label: "Reorder" });
        }
        return;
      }
    }
  }
  const ids = s.filter((id) => !inFlow(B.board, id));
  if (!ids.length) return;
  pulseNudge();
  commit(shiftSteps(ids, dx, dy), { key: `nudge:${ids.join()}`, label: "Move" });
}

function selectAll() {
  const s = sel();
  const n = s.length ? node(s[0]) : null;
  select(n ? siblingsOf(B.board, s[0]) : currentPage().children.slice());
}

function selectParent() {
  if (B.editing) {
    const el = elOf(B.editing);
    if (el) finishText(B.editing, el);
    else bset({ editing: null });
    return;
  }
  if (B.tool !== "move") return bset({ tool: "move" });
  const s = sel();
  if (!s.length) return;
  const parents = [...new Set(s.map((id) => node(id)?.parent).filter((p) => p && node(p)))];
  select(parents);
}

function selectChildren() {
  const s = sel();
  if (!s.length) return;
  if (s.length === 1 && node(s[0])?.type === "text") return startTextEdit(s[0]);
  const kids = [];
  for (const id of s) {
    const n = node(id);
    if (!n?.children?.length) continue;
    for (const c of n.children) if (node(c) && !node(c).hidden && !node(c).locked) kids.push(c);
  }
  if (kids.length) select(kids);
}

function selectNextSibling(back) {
  const s = sel();
  if (s.length !== 1) return;
  const sibs = siblingsOf(B.board, s[0]).filter((id) => id === s[0] || (node(id) && !node(id).hidden));
  if (sibs.length < 2) return;
  const i = sibs.indexOf(s[0]);
  select(sibs[(i + (back ? -1 : 1) + sibs.length) % sibs.length]);
}

// =============================================================================================
// Clipboard: layers copy as HTML (they paste as layers here, and as HTML anywhere else)

let clip = null;

function copySelection() {
  const ids = outermost();
  if (!ids.length) return null;
  const nodes = {};
  for (const id of ids) for (const x of subtree(B.board, id)) nodes[x] = structuredClone(node(x));
  const tokens = collectTokensForNodes(B.board, ids);
  const token = newId(8);
  const parents = [...new Set(ids.map((id) => node(id)?.parent ?? null))];
  const sourceParent = parents.length === 1 ? parents[0] : undefined;
  const boardId = B.versionPreview ? null : B.id;
  clip = { token, boardId, ids, nodes, tokens, sourceParent, boxes: Object.fromEntries(ids.map((id) => [id, worldBox(id)])) };
  return { token, tokens, html: ids.map((id) => nodeHtml(B.board, id)).join("\n") };
}

/** The frame Preview opens: the selected frame (or the frame round a selected text or picture), else the page's first artboard. */
function previewTarget() {
  const leaf = (n) => ["text", "image", "video", "svg", "vector"].includes(n.type);
  let id = B.sel[0];
  while (id && node(id) && leaf(node(id))) id = node(id).parent;
  if (id && node(id)) return id;
  return currentPage()?.children.find((c) => !node(c)?.hidden) ?? null;
}

/** Open interactive Play Mode inside the app, running a disposable copy of the board. */
function openPlayMode(id = previewTarget()) {
  if (!B.board) return;
  if (B.editing) {
    const el = elOf(B.editing);
    if (el) finishText(B.editing, el);
  }
  bset({ play: { startId: id || null, openedAt: Date.now() }, aiPrompt: null });
}

/** Open a frame as a web page in the browser, where it can be used, resized and inspected; it follows the board as it changes. */
function previewFrame(id = previewTarget()) {
  if (!id) return;
  const w = worldBox(id)?.width;
  const url = `${location.origin}/board/preview?board=${encodeURIComponent(B.id)}&node=${encodeURIComponent(id)}${w ? `&w=${Math.round(w)}` : ""}`;
  if (native) native.call("openURL", { url });
  else window.open(url, "_blank", "noopener");
}

function copyHtml(ids) {
  // A page of its own: with shaders, the script that plays them goes first.
  const text = codeText(codeOf(ids));
  navigator.clipboard
    .writeText(text)
    .then(() => toast({ kind: "ok", icon: "code", title: "Copied as HTML", text: `${ids.length} layer${ids.length === 1 ? "" : "s"}, styles inline`, timeout: 2600 }))
    .catch((e) => fail(e, "Couldn't copy"));
}

const typingNow = () => {
  const a = document.activeElement;
  return Boolean(a && (/INPUT|TEXTAREA|SELECT/.test(a.tagName) || a.isContentEditable));
};

function onCopy(e) {
  if (!S.boardId || typingNow() || S.modal) return;
  const got = copySelection();
  if (!got) return;
  e.preventDefault();
  const tokStyle = tokensStyleTag(got.tokens);
  e.clipboardData.setData("text/html", `<!--board:${got.token}-->${tokStyle}${got.html}`);
  e.clipboardData.setData("text/plain", tokStyle ? `${tokStyle}\n${got.html}` : got.html);
}

function onCut(e) {
  if (!S.boardId || typingNow() || S.modal) return;
  onCopy(e);
  if (clip) deleteSelection();
}

/**
 * Where pasted layers go: into the selected frame, beside the selected layer, or on the page. A
 * vector's parts go into the selected vector (or beside the selected part); other layers into the
 * nearest frame. Null when there's nowhere they can go.
 */
function pasteTarget(kind = "frame") {
  const s = sel();
  const fits = (x) => (!x || (!x.hidden && !x.locked && !x.isComponentSet && !instanceRootOf(B.board, x.id))) && canHold(x, { type: kind });
  if (s.length === 1) {
    const n = node(s[0]);
    if (fits(n) && !(clip?.ids ?? []).includes(n.id)) return { into: n.id };
    if (fits(n.parent ? node(n.parent) : null)) return { into: n.parent, after: n.id };
    const up = ancestors(B.board, n.id).find((a) => fits(node(a)));
    if (up) return { into: up };
  }
  return kind === "vector" ? null : { into: null };
}

function onPaste(e) {
  if (!S.boardId || typingNow() || S.modal) return;
  const files = [...(e.clipboardData?.files ?? [])].filter(isMedia);
  const htmlText = e.clipboardData?.getData("text/html") ?? "";
  const plain = e.clipboardData?.getData("text/plain") ?? "";
  e.preventDefault();
  // Frames copied in Figma: onto this board, as layers.
  if (/\(figma\)/.test(htmlText)) return import("./imports.js").then((m) => m.pasteFigma(htmlText, { board: B.id }));
  if (files.length && !htmlText) return addImages(files, pasteTarget());
  const mark = /<!--board:([a-z0-9]+)-->/.exec(htmlText);
  if (mark && clip?.token === mark[1]) return pasteLayers(clip);
  const source = /<[a-z][\s\S]*>/i.test(plain) ? plain : htmlText && /<[a-z]/i.test(htmlText) && !/^\s*<meta/i.test(htmlText) ? htmlText : null;
  if (source) {
    const got = htmlToNodes(source);
    if (got.roots.length) {
      pasteLayers({ ids: got.roots, nodes: got.nodes, tokens: got.tokens, boxes: {} });
      if (got.warnings.length) toast({ kind: "info", title: "Pasted the HTML", text: got.warnings[0], timeout: 9000 });
      return;
    }
  }
  // A web address: pasted as words, as always, with the offer to bring the site itself in.
  if (looksLikeUrl(plain)) toast({ kind: "info", icon: "globe", title: "Import this website?", text: `Bring ${plain.trim().replace(/^https?:\/\//, "").slice(0, 60)} in as layers to change.`, timeout: 9000, actions: [{ label: "Import", run: () => openImportWebsite({ board: B.id, url: plain.trim() }) }] });
  if (plain.trim()) {
    const id = newId();
    const text = plain.trim().replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/\n/g, "<br>");
    pasteLayers({ ids: [id], nodes: { [id]: { id, type: "text", name: plain.trim().slice(0, 40), parent: null, style: { fontSize: "16px" }, text } }, boxes: {} });
  }
}

function pasteLayers(from) {
  const vec = from.ids.every((id) => from.nodes[id]?.type === "vector");
  const t = pasteTarget(vec ? "vector" : "frame");
  if (!t) return toast({ kind: "info", title: "Pick a vector to paste into", text: "Parts of a vector paste into a vector layer, or beside a part of one.", timeout: 3600 });
  const fake = { nodes: from.nodes };
  const made = [];
  const nodes = {};
  const sameBoard = Boolean(from.boardId && from.boardId === B.id);
  for (const id of from.ids) {
    // A component (or component set) pasted on its own board is a copy of it; links to another board's components are let go.
    const live = sameBoard ? B.board.nodes[id] : null;
    const c = live?.isComponent || live?.isComponentSet ? copyTree(B.board, id, null) : cloneTree(fake, id, null);
    for (const n of Object.values(c.nodes)) {
      if ((n.master && !defNode(B.board, n.master)) || (n.instanceOf && !defNode(B.board, n.instanceOf)?.isComponent)) {
        delete n.master;
        delete n.instanceOf;
        delete n.overrides;
      }
      if (n.isComponent) delete n.isComponent;
      if (n.isComponentSet) delete n.isComponentSet;
      if (n.variantProps) delete n.variantProps;
      if (n.variantOrder) delete n.variantOrder;
    }
    // A layer copied out of a component's copy pastes as an ordinary layer: it no longer follows the
    // component (a whole copy inside it still does).
    const root = c.nodes[c.id];
    if (root?.master && !root.instanceOf) {
      const free = (x) => {
        const n = c.nodes[x];
        if (!n || n.instanceOf) return;
        delete n.master;
        delete n.overrides;
        for (const k of n.children ?? []) free(k);
      };
      free(c.id);
    }
    Object.assign(nodes, c.nodes);
    made.push(c.id);
  }
  const { ops: tokenOps } = preparePasteTokens(B.board, t.into, from.tokens, nodes, made, { sameBoard });
  if (!t.into) {
    // Smart Page Paste: paste beside the source when it's visible in the current viewport,
    // otherwise center cleanly right where the user is looking (zoomed in or panned away).
    const c = canvasEl.current.getBoundingClientRect();
    const z = Math.max(0.05, B.view.z);
    const tl = toWorld(c.left, c.top);
    const vp = { x: tl.x, y: tl.y, width: c.width / z, height: c.height / z };
    const mid = { x: vp.x + vp.width / 2, y: vp.y + vp.height / 2 };
    const srcBoxes = from.ids.map((oid) => from.boxes?.[oid]).filter(Boolean);
    let useViewportCenter = !srcBoxes.length;
    let srcUnion = null;
    if (srcBoxes.length) {
      const ux = Math.min(...srcBoxes.map((b) => b.x));
      const uy = Math.min(...srcBoxes.map((b) => b.y));
      const uw = Math.max(...srcBoxes.map((b) => b.x + b.width)) - ux;
      const uh = Math.max(...srcBoxes.map((b) => b.y + b.height)) - uy;
      srcUnion = { x: ux, y: uy, width: Math.max(1, uw), height: Math.max(1, uh) };
      const px = ux + 40;
      const py = uy + 40;
      const ox = Math.max(0, Math.min(px + uw, vp.x + vp.width) - Math.max(px, vp.x));
      const oy = Math.max(0, Math.min(py + uh, vp.y + vp.height) - Math.max(py, vp.y));
      const visRatio = (ox * oy) / (srcUnion.width * srcUnion.height);
      // If the offset copy would land mostly off-screen, place it in the center of the user's view.
      if (visRatio < 0.25) useViewportCenter = true;
    }
    made.forEach((id, k) => {
      const b = from.boxes?.[from.ids[k]];
      const s = nodes[id].style;
      delete s.position;
      if (!useViewportCenter && b) {
        s.left = `${Math.round(b.x + 40)}px`;
        s.top = `${Math.round(b.y + 40)}px`;
      } else if (srcUnion && b) {
        s.left = `${Math.round(mid.x - srcUnion.width / 2 + (b.x - srcUnion.x))}px`;
        s.top = `${Math.round(mid.y - srcUnion.height / 2 + (b.y - srcUnion.y))}px`;
      } else {
        const w = pxValue(s.width) ?? 320;
        const h = pxValue(s.height) ?? 240;
        s.left = `${Math.round(mid.x - w / 2 + k * 40)}px`;
        s.top = `${Math.round(mid.y - h / 2 + k * 40)}px`;
      }
    });
    commit([...tokenOps, { op: "add", nodes, ids: made, parent: null, page: currentPage().id }], { label: "Paste" });
  } else {
    const f = node(t.into);
    const handLaid = (f.children ?? []).length > 0 && (f.children ?? []).every((c) => { const cn = node(c); return !cn || cn.style.position === "absolute" || cn.style.position === "fixed"; });
    const fb = worldBox(t.into);
    const fw = pxValue(f.style.width) ?? fb?.width ?? 0;
    const fh = pxValue(f.style.height) ?? fb?.height ?? 0;
    const crossFrame = from.sourceParent !== undefined && from.sourceParent !== t.into;
    for (let k = 0; k < made.length; k++) {
      const id = made[k];
      const s = nodes[id].style;
      nodes[id].parent = t.into;
      if (vec) continue;
      if (isGrid(f) && !handLaid) intoGridStyle(s);
      else if (isFlex(f) && !handLaid) {
        delete s.left;
        delete s.top;
        if (s.position === "absolute") delete s.position;
      } else {
        const srcBox = from.boxes?.[from.ids[k]];
        const lw = pxValue(s.width) ?? srcBox?.width ?? 120;
        const lh = pxValue(s.height) ?? srcBox?.height ?? 40;
        if (!s.position) {
          s.position = "absolute";
          s.left ??= fw > 0 ? `${Math.max(0, Math.round((fw - lw) / 2))}px` : "16px";
          s.top ??= fh > 0 ? `${Math.max(0, Math.round((fh - lh) / 2))}px` : "16px";
        } else if (crossFrame && fw > 0 && fh > 0) {
          // Figma rule: preserve (x, y) across frames ONLY if the pasted layer remains visibly in-bounds;
          // if pasting into a smaller frame would put it off-edge/invisible, center it cleanly.
          const lx = pxValue(s.left) ?? 0;
          const ly = pxValue(s.top) ?? 0;
          const ox = Math.max(0, Math.min(lx + lw, fw) - Math.max(lx, 0));
          const oy = Math.max(0, Math.min(ly + lh, fh) - Math.max(ly, 0));
          const inBoundsRatio = lw > 0 && lh > 0 ? (ox * oy) / (lw * lh) : 0;
          if (inBoundsRatio < 0.25 || lx > fw - 8 || ly > fh - 8 || lx + lw < 8 || ly + lh < 8) {
            s.left = `${Math.round((fw - lw) / 2)}px`;
            s.top = `${Math.round((fh - lh) / 2)}px`;
          }
        } else if (t.after && pxValue(s.left) !== undefined && pxValue(s.top) !== undefined) {
          const nx = Math.round(pxValue(s.left) + 16);
          const ny = Math.round(pxValue(s.top) + 16);
          // Clamp same-frame paste nudge inside bounds if nudging would push it out of sight.
          s.left = `${fw > 0 && nx > fw - 12 ? Math.max(0, Math.round((fw - lw) / 2)) : nx}px`;
          s.top = `${fh > 0 && ny > fh - 12 ? Math.max(0, Math.round((fh - lh) / 2)) : ny}px`;
        }
      }
    }
    const index = t.after ? (f.children ?? []).indexOf(t.after) + 1 : undefined;
    const pasteOps = [...tokenOps];
    if (!vec && !(isGrid(f) && !handLaid) && !(isFlex(f) && !handLaid) && !f.style.position) {
      pasteOps.push({ op: "set", id: t.into, style: { position: "relative" } });
    }
    pasteOps.push({ op: "add", nodes, ids: made, parent: t.into, index });
    commit(pasteOps, { label: "Paste" });
  }
  select(made, { record: false });
}

let styleClip = null;
const SKIP_STYLE_KEYS = ["left", "top", "right", "bottom", "position"];
function copyStyles() {
  const s = sel();
  if (s.length !== 1) return;
  const { left, top, right, bottom, position, ...style } = node(s[0]).style;
  void left;
  void top;
  void right;
  void bottom;
  void position;
  const tokens = collectTokensForStyle(B.board, s[0], style);
  styleClip = { style, tokens, boardId: B.versionPreview ? null : B.id };
  toast({ kind: "ok", icon: "copy", title: "Copied the styles", timeout: 1600 });
}
function pasteStyles() {
  if (!styleClip) return;
  const s = sel().filter((id) => !node(id)?.locked);
  if (!s.length) return;
  const sameBoard = Boolean(styleClip.boardId && styleClip.boardId === B.id);
  const firstParent = node(s[0])?.parent ?? null;
  const probe = { _s: { id: "_s", type: "frame", name: "", parent: firstParent, style: { ...styleClip.style } } };
  const { ops: tokenOps } = preparePasteTokens(B.board, firstParent, styleClip.tokens, probe, ["_s"], { sameBoard });
  const nextStyle = probe._s.style;
  commit(
    [
      ...tokenOps,
      ...s.map((id) => ({ op: "set", id, style: Object.fromEntries([...Object.keys(node(id).style).filter((k) => !SKIP_STYLE_KEYS.includes(k)).map((k) => [k, null]), ...Object.entries(nextStyle)]) })),
    ],
    { label: "Paste styles" },
  );
}

// =============================================================================================
// Images

/** A picture or a video a board can take (Figma's "Place image/video"). */
export const isVideoFile = (f) => /^video\/(mp4|quicktime|webm|x-m4v)$/.test(f.type) || /\.(mp4|m4v|mov|webm)$/i.test(f.name ?? "");
export const isMedia = (f) => /^image\//.test(f.type) || /\.(png|jpe?g|webp|gif|svg)$/i.test(f.name ?? "") || isVideoFile(f);
export const MEDIA_ACCEPT = "image/png,image/jpeg,image/webp,image/gif,image/svg+xml,video/mp4,video/quicktime,video/webm,.mp4,.m4v,.mov,.webm";

export function pickImages() {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = MEDIA_ACCEPT;
  input.multiple = true;
  input.onchange = () => addImages([...input.files], pasteTarget());
  input.click();
}

export async function addImages(files, opts = {}) {
  if (!files.length) return;
  try {
    const uploaded = [];
    for (const f of files) {
      const video = isVideoFile(f);
      const r = await api(`/api/upload?kind=${video ? "video" : "image"}&name=${encodeURIComponent(f.name || "pasted.png")}`, f, true);
      uploaded.push({ ...r, name: f.name, video });
    }
    placeMedia(uploaded, opts);
  } catch (e) {
    fail(e, files.some(isVideoFile) ? "Couldn't add the video" : "Couldn't add the picture");
  }
}

/**
 * Files the app brought in while a board is open (pasted in the Mac app, opened from Finder, dropped
 * on the Dock icon): onto the board, where the paste would go, rather than into a design out of sight.
 */
export function importToBoard(items) {
  const media = (items ?? []).filter((r) => r?.path);
  if (media.length) placeMedia(media.map((r) => ({ ...r, video: /\.(mp4|mov|m4v|webm)$/i.test(r.path) })), pasteTarget());
}

/** Pictures and videos already in the library ({path, poster?, width?, height?}) as layers. */
function placeMedia(uploaded, { at, into, after, ev } = {}) {
  const layers = [];
  for (const r of uploaded) {
    const video = Boolean(r.video);
    const w0 = r.width ?? (video ? 640 : 400);
    const h0 = r.height ?? (video ? 360 : 300);
    const k = Math.min(1, 720 / Math.max(w0, h0));
    const id = newId();
    const style = { width: `${Math.round(w0 * k)}px`, height: `${Math.round(h0 * k)}px`, objectFit: "cover", flexShrink: "0" };
    const name = (r.name || r.path?.split("/").pop() || (video ? "Video" : "Image")).replace(/\.[a-z0-9]+$/i, "");
    // A video plays as Figma's do unless changed: on its own, over and over, with sound.
    if (video) layers.push({ id, type: "video", name, parent: null, src: r.path, ...(r.poster ? { poster: r.poster } : {}), video: { autoplay: true, loop: true, muted: false }, style });
    else layers.push({ id, type: "image", name, parent: null, src: r.path, style });
  }
  let point = at;
  if (!point) {
    const c = canvasEl.current.getBoundingClientRect();
    point = toWorld(c.left + c.width / 2, c.top + c.height / 2);
  }
  if (after && into) {
    const f = node(into);
    const nodes = Object.fromEntries(layers.map((l) => [l.id, { ...l, parent: into }]));
    commit([{ op: "add", nodes, ids: layers.map((l) => l.id), parent: into, index: (f.children ?? []).indexOf(after) + 1 }], { label: "Add image" });
    select(layers.map((l) => l.id));
  } else placeNew(layers, into ?? null, point, ev);
}

// =============================================================================================
// From a board to a design: an artboard drawn at 3× becomes the screen in a device frame, ready to
// be an App Store screenshot.

// =============================================================================================
// Components

export function makeComponent() {
  const s = outermost();
  if (s.length !== 1) return toast({ kind: "info", title: "Pick one frame", text: "A component is made from one frame: wrap the layers in a frame first (⌥⌘G).", timeout: 4000 });
  const n = node(s[0]);
  if (n.type !== "frame") return toast({ kind: "info", title: "Only a frame can be a component", text: "Wrap it in a frame first (⌥⌘G).", timeout: 4000 });
  try {
    commit(componentOps(B.board, n.id), { label: "Make a component" });
  } catch (e) {
    toast({ kind: "info", title: "That can't be a component", text: e.message, timeout: 6000 });
  }
}

/** A copy of a component (or component set): into the selected frame, else beside the component (or in the view). */
export function placeCopy(main, { into } = {}) {
  const m = node(main);
  if (!m?.isComponent && !m?.isComponentSet) return;
  const setId = componentSetOf(B.board, main);
  const target = into !== undefined ? into : (() => {
    const s = sel();
    const one = s.length === 1 ? node(s[0]) : null;
    if (one && one.type === "frame" && !one.isComponentSet && one.id !== main && one.id !== setId && !ancestors(B.board, one.id).includes(main) && (!setId || !ancestors(B.board, one.id).includes(setId)) && !instanceRootOf(B.board, one.id)) return one.id;
    return undefined;
  })();
  let parent;
  let index;
  if (target) parent = target;
  else if (!m.isComponentSet && !(m.parent && node(m.parent)?.isComponentSet) && m.parent && rootOf(B.board, main) && currentPage().children.includes(rootOf(B.board, main))) {
    parent = m.parent;
    index = siblingsOf(B.board, main).indexOf(main) + 1;
  } else parent = null;
  let t;
  try {
    t = instanceTree(B.board, main, parent);
  } catch (e) {
    return toast({ kind: "info", title: "Couldn't place a copy", text: e.message, timeout: 5000 });
  }
  if (!parent) {
    const spot = m.parent && !m.isComponentSet ? (() => {
      const c = canvasEl.current.getBoundingClientRect();
      const p = toWorld(c.left + c.width / 2, c.top + c.height / 2);
      return { left: p.x, top: p.y };
    })() : freeSpot(B.board, currentPage().id, 0);
    Object.assign(t.nodes[t.id].style, { left: `${Math.round(spot.left)}px`, top: `${Math.round(spot.top)}px` });
  } else if (!isFlex(node(parent)) && !isGrid(node(parent))) Object.assign(t.nodes[t.id].style, { position: "absolute", left: "16px", top: "16px" });
  if (commit([{ op: "add", nodes: t.nodes, ids: [t.id], parent, page: parent ? undefined : currentPage().id, index }], { label: "Copy of a component" }) !== false) select(t.id);
}

export function goToComponent(id) {
  const n = node(id);
  const r = instanceRootOf(B.board, id);
  const instOf = r ? node(r)?.instanceOf : null;
  if (instOf && isLibraryNodeId(instOf)) {
    void import("./board-libraries.js").then((m) => m.goToLibraryComponent(instOf));
    return;
  }
  const main = r ? node(instOf) : n?.isComponent && n.parent && node(n.parent)?.isComponentSet ? node(n.parent) : null;
  if (!main) return;
  const page = B.board.pages.find((p) => p.children.includes(rootOf(B.board, main.id)));
  if (page && page.id !== B.page) bset({ page: page.id });
  select(main.id);
  requestAnimationFrame(() => fit([main.id]));
}

export const resetCopy = (id) => commit(resetOps(B.board, id), { label: "Reset" });
export const detachCopy = (id) => commit(detachOps(B.board, instanceRootOf(B.board, id) ?? id), { label: "Detach" });
export const stopComponent = (id) => commit(uncomponentOps(B.board, id), { label: node(id)?.isComponentSet ? "Dissolve component set" : "No longer a component" });
export const dissolveComponentSet = (setId) => commit(uncomponentSetOps(B.board, setId), { label: "Dissolve component set" });
export const selectCopies = (main) => select(node(main)?.isComponentSet ? instancesOfSet(B.board, main) : instancesOf(B.board, main));

/** Add a variant to a component or component set (promotes standalone components into a set automatically). */
export function addVariant(id, props) {
  try {
    const made = addVariantOps(B.board, id, props);
    if (commit(made.ops, { label: "Add variant" }) !== false) {
      const open = new Set(B.open);
      open.add(made.setId);
      bset({ open });
      select(made.variantId);
    }
  } catch (e) {
    toast({ kind: "info", title: "Couldn't add variant", text: e.message, timeout: 5000 });
  }
}

/** Whether a selection of 2+ layers can be combined into a Component Set. */
export function canCombineAsVariants(ids = outermost()) {
  if (ids.length < 2) return false;
  return ids.every((id) => {
    const n = node(id);
    return Boolean(n && n.type === "frame" && !n.isComponentSet && !instanceRootOf(B.board, id));
  });
}

/** Combine 2+ selected frames or components into a Component Set. */
export function combineAsVariants(ids = outermost(), name) {
  try {
    const made = combineAsVariantsOps(B.board, ids, name);
    if (commit(made.ops, { label: "Combine as variants" }) !== false) {
      const open = new Set(B.open);
      open.add(made.setId);
      bset({ open });
      select(made.setId);
    }
  } catch (e) {
    toast({ kind: "info", title: "Couldn't combine as variants", text: e.message, timeout: 5000 });
  }
}

/** Swap one or more instances to target variant IDs while preserving overrides. */
export function swapVariant(instanceId, targetVariantId) {
  try {
    const ops = swapVariantOps(B.board, instanceId, targetVariantId);
    if (ops.length) commit(ops, { label: "Change variant" });
  } catch (e) {
    toast({ kind: "info", title: "Couldn't change variant", text: e.message, timeout: 5000 });
  }
}

/** Batch-swap multiple instances (e.g. changing Size across 5 selected Button instances in one undo step). */
export function swapVariantsBatch(pairs) {
  try {
    const ops = [];
    let sim = B.board;
    for (const [instId, targetId] of pairs) {
      const step = swapVariantOps(sim, instId, targetId);
      if (step.length) {
        ops.push(...step);
        sim = applyOps(sim, step).board;
      }
    }
    if (ops.length) commit(ops, { label: "Change variant" });
  } catch (e) {
    toast({ kind: "info", title: "Couldn't change variant", text: e.message, timeout: 5000 });
  }
}

export function addVariantProperty(setId, propName, defaultValue = "Default") {
  try {
    const ops = addVariantPropertyOps(B.board, setId, propName, defaultValue);
    if (ops.length) commit(ops, { label: "Add variant property" });
  } catch (e) {
    toast({ kind: "info", title: "Couldn't add property", text: e.message, timeout: 5000 });
  }
}

export function renameVariantProperty(setId, oldName, newName) {
  try {
    const ops = renameVariantPropertyOps(B.board, setId, oldName, newName);
    if (ops.length) commit(ops, { label: "Rename property" });
  } catch (e) {
    toast({ kind: "info", title: "Couldn't rename property", text: e.message, timeout: 5000 });
  }
}

export function deleteVariantProperty(setId, propName) {
  try {
    const ops = deleteVariantPropertyOps(B.board, setId, propName);
    if (ops.length) commit(ops, { label: "Remove property" });
  } catch (e) {
    toast({ kind: "info", title: "Couldn't remove property", text: e.message, timeout: 5000 });
  }
}

export function renameVariantValue(setId, propName, oldVal, newVal) {
  try {
    const ops = renameVariantValueOps(B.board, setId, propName, oldVal, newVal);
    if (ops.length) commit(ops, { label: "Rename variant value" });
  } catch (e) {
    toast({ kind: "info", title: "Couldn't rename value", text: e.message, timeout: 5000 });
  }
}

export function setVariantProps(variantId, patch) {
  try {
    const ops = setVariantPropsOps(B.board, variantId, patch);
    if (ops.length) commit(ops, { label: "Edit variant" });
  } catch (e) {
    toast({ kind: "info", title: "Couldn't update variant", text: e.message, timeout: 5000 });
  }
}

const hasOverrides = (id) => subtree(B.board, id).some((x) => node(x)?.overrides?.length);

// =============================================================================================
// Masks, as Figma has them: a layer used as a mask shows the layers above it in its frame only
// where it is. ⌃⌘M uses one layer as a mask (or stops it being one), or puts several in a mask group.

/** In a frame's rows: the mask's own ("head") and those of the layers it masks ("mid", the last "end"), " off" while it's hidden. */
function maskMarks(board, n) {
  if (n.type !== "frame" || !n.children.some((c) => board.nodes[c]?.mask)) return null;
  const marks = new Map();
  for (const r of maskRuns(board, n.children)) {
    if (!r.mask || !r.ids.length) continue;
    const off = board.nodes[r.mask].hidden ? " off" : "";
    marks.set(r.mask, "head" + off);
    r.ids.forEach((c, i) => marks.set(c, (i === r.ids.length - 1 ? "end" : "mid") + off));
  }
  return marks;
}

/** The line in the layer list joining a mask to the layers it masks. */
function MaskMark({ kind }) {
  const [where, off] = kind.split(" ");
  return html`<i class="bd-mask-mark ${where} ${off ?? ""}" aria-hidden="true"></i>`;
}

/** Layers' boxes in their frames as drawn (left and top from the frame's inside edge), for placing masks by. */
function boxesInFrame(ids) {
  const out = {};
  for (const id of ids) {
    const b = worldBox(id);
    if (!b) continue;
    const p = node(id)?.parent;
    let x = b.x;
    let y = b.y;
    if (p && worldBox(p)) {
      const pb = worldBox(p);
      const cs = getComputedStyle(elOf(p));
      x -= pb.x + (parseFloat(cs.borderLeftWidth) || 0);
      y -= pb.y + (parseFloat(cs.borderTopWidth) || 0);
    }
    out[id] = { x, y, width: b.width, height: b.height };
  }
  return out;
}

const maskToast = (e) => toast({ kind: "info", icon: "mask", title: "That can't be a mask", text: e.message, timeout: 6000 });

/** Use a layer as a mask of the layers above it in its frame (in a flex or grid frame, in a mask group of its own). */
export function useAsMask(id, type = "alpha") {
  const n = node(id);
  if (!n) return;
  try {
    const r = maskOps(B.board, id, type, boxesInFrame([id]));
    if (commit(r.ops, { label: "Use as mask" }) === false) return;
    if (r.group) {
      select(r.group);
      bset({ open: new Set([...B.open, r.group]) });
      toast({ kind: "info", icon: "mask", title: "In a mask group", text: "A mask in a flex or grid frame goes in a group of its own, laid out by hand. Drag the layers it should mask into the group, above the mask.", timeout: 7000 });
    }
  } catch (e) {
    maskToast(e);
  }
}

/** A mask an ordinary layer again: what it hid shows. */
export function removeMask(id) {
  const ops = maskOps(B.board, id, null).ops;
  if (ops.length) commit(ops, { label: "Remove mask" });
}

export const setMaskType = (id, type) => node(id)?.mask && node(id).mask !== type && commit([{ op: "set", id, mask: type }], { label: "Mask type" });

/** Figma's "Mask with selection": the selected layers in a new mask group, the one at the back masking the rest. */
export function maskSelection(type = "alpha") {
  const ids = outermost().filter((id) => !node(id).locked);
  if (!ids.length) return;
  try {
    const r = maskGroupOps(B.board, ids, type, boxesInFrame(ids));
    if (commit(r.ops, { label: "Mask with selection" }) === false) return;
    select(r.group);
    bset({ open: new Set([...B.open, r.group]) });
  } catch (e) {
    maskToast(e);
  }
}

/** ⌃⌘M: one layer becomes a mask (or stops being one); several go into a mask group. */
export function toggleMask() {
  const ids = outermost().filter((id) => !node(id).locked);
  if (!ids.length) return;
  if (ids.length > 1) return maskSelection();
  return node(ids[0]).mask ? removeMask(ids[0]) : useAsMask(ids[0]);
}

// =============================================================================================
// The layer menu

function layerStackItems(stack) {
  return stack.slice(0, 16).map((id) => {
    const n = node(id);
    return { label: n.name, icon: layerIcon(n), disabled: n.locked, run: () => select(id), hover: (on) => bset({ hover: on ? id : null }) };
  });
}

/** Every layer under the pointer, deepest first, to pick one however deep it is. */
function selectLayerMenu(x, y, stack) {
  openMenu(x, y, layerStackItems(stack));
}

/** ⌘\ (or ⌘|): both side panels away for room on the canvas, or both back. */
export function togglePanels() {
  const open = B.leftOpen !== false || B.rightOpen !== false;
  bset({ leftOpen: !open, rightOpen: !open });
}

export function openLayerMenu(x, y, { stack = [] } = {}) {
  const s = sel();
  const one = s.length === 1 ? node(s[0]) : null;
  const frame = one?.type === "frame";
  const any = s.length > 0;
  const vectors = any && s.every((id) => node(id).type === "vector");
  openMenu(x, y, [
    stack.length > 1 && { label: "Select layer…", icon: "layers", children: layerStackItems(stack), run: () => setTimeout(() => selectLayerMenu(x, y, stack)) },
    stack.length > 1 && "-",
    any && { label: "Copy", icon: "copy", kbd: "⌘C", run: () => document.execCommand("copy") },
    {
      label: "Paste",
      icon: "paste",
      kbd: "⌘V",
      run: async () => {
        try {
          let htmlText = "";
          let plain = "";
          if (navigator.clipboard?.read) {
            const items = await navigator.clipboard.read();
            for (const item of items) {
              if (!htmlText && item.types.includes("text/html")) htmlText = await (await item.getType("text/html")).text();
              if (!plain && item.types.includes("text/plain")) plain = await (await item.getType("text/plain")).text();
            }
          } else if (navigator.clipboard?.readText) {
            plain = await navigator.clipboard.readText();
          }
          if (htmlText || plain) {
            onPaste({ preventDefault() {}, clipboardData: { files: [], getData: (k) => (k === "text/html" ? htmlText : k === "text/plain" ? plain : "") } });
          } else {
            toast({ kind: "info", title: "Press ⌘V to paste", timeout: 2400 });
          }
        } catch {
          toast({ kind: "info", title: "Press ⌘V to paste", timeout: 2400 });
        }
      },
    },
    !any && { label: "Import a website…", icon: "globe", run: () => openImportWebsite({ board: B.id }) },
    !any && { label: "Generate image…", icon: "wand", kbd: "⇧⌘P", run: () => openGenerateImage({ board: B.id }) },
    one?.type === "image" && one.src && { label: "Edit image with AI…", icon: "wand", run: () => openGenerateImage({ board: B.id, targetId: one.id, mode: "edit", referencePath: one.src, referenceName: one.name }) },
    any && { label: "Duplicate", icon: "duplicate", kbd: "⌘D", run: duplicateSelection },
    any && { label: "Copy as HTML", icon: "code", run: () => copyHtml(outermost()) },
    any && { label: "Play from here", icon: "play", kbd: "⇧Space", run: () => openPlayMode() },
    any && { label: "Preview in browser", icon: "globe", kbd: "⌥⌘P", run: () => previewFrame() },
    any && "-",
    one && { label: "Rename", icon: "text", kbd: "⌘R", run: () => bset({ renaming: one.id }) },
    any && !vectors && { label: "Wrap in flex frame", icon: "flexCol", kbd: "⇧A", run: () => wrapSelection() },
    any && !vectors && { label: "Wrap in grid", icon: "grid", kbd: "⇧G", run: wrapInGrid },
    any && !vectors && { label: "Wrap in frame", icon: "frame", kbd: "⌥⌘G", run: () => wrapSelection({ free: true }) },
    one && !vectors && one.parent && { label: one.mask ? "Remove mask" : "Use as mask", icon: "mask", kbd: "⌃⌘M", run: toggleMask },
    s.length > 1 && !vectors && { label: "Mask with selection", icon: "mask", kbd: "⌃⌘M", run: () => maskSelection() },
    vectors && { label: "Group", icon: "layers", kbd: "⌥⌘G", run: () => wrapSelection() },
    (frame || one?.tag === "g") && one.children?.length && { label: "Ungroup", icon: "layers", kbd: "⇧⌘G", run: ungroupSelection },
    one?.type === "svg" && one.svg && { label: "Split into layers", icon: "layers", run: () => splitVector(one.id) },
    one?.type === "svg" && !one.svg && { label: "Make one piece", icon: "vector", run: () => flattenVector(one.id) },
    one && isVectorEditable(one.id) && { label: "Edit vector", icon: "penNib", kbd: "↵", run: () => enterVectorEdit(one.id) },
    s.some((id) => node(id).type === "text" && !node(id).locked) && { label: "Convert to vector", icon: "vector", kbd: "⌥⌘O", run: () => convertTextToVector(s) },
    frame && !(one.children?.length) && { label: "Convert to path", icon: "vector", run: () => convertFrameToPath(one.id) },
    canBooleanSelection(s) && "-",
    canBooleanSelection(s) && { label: "Union selection", icon: "boolUnion", kbd: "⌥⇧U", run: () => runBooleanSelection("union") },
    canBooleanSelection(s) && { label: "Subtract selection", icon: "boolSubtract", kbd: "⌥⇧S", run: () => runBooleanSelection("subtract") },
    canBooleanSelection(s) && { label: "Intersect selection", icon: "boolIntersect", kbd: "⌥⇧I", run: () => runBooleanSelection("intersect") },
    canBooleanSelection(s) && { label: "Exclude selection", icon: "boolExclude", kbd: "⌥⇧E", run: () => runBooleanSelection("exclude") },
    frame && (isFlex(one) ? { label: "Remove flex", icon: "freeLayout", kbd: "⌥⇧A", run: () => setFlex(one.id, false) } : { label: "Add flex", icon: "flexCol", kbd: "⇧A", run: () => (isGrid(one) ? setLayout([one.id], "flex") : setFlex(one.id, true)) }),
    frame && (isGrid(one) ? { label: "Remove grid", icon: "freeLayout", kbd: "⌥⇧G", run: () => setLayout([one.id], "free") } : { label: "Make a grid", icon: "grid", kbd: "⇧G", run: () => setLayout([one.id], "grid") }),
    any && "-",
    frame && !one.isComponent && !one.isComponentSet && !instanceRootOf(B.board, one.id) && { label: "Make a component", icon: "component", kbd: "⌥⌘K", run: makeComponent },
    canCombineAsVariants(s) && { label: "Combine as variants", icon: "componentSet", run: () => combineAsVariants(s) },
    (one?.isComponent || one?.isComponentSet) && { label: "Add variant", icon: "plus", run: () => addVariant(one.id) },
    (one?.isComponent || one?.isComponentSet) && { label: "Place a copy", icon: "instance", run: () => placeCopy(one.id) },
    one?.isComponent && instancesOf(B.board, one.id).length > 0 && { label: `Select its ${instancesOf(B.board, one.id).length} cop${instancesOf(B.board, one.id).length === 1 ? "y" : "ies"}`, icon: "instance", run: () => selectCopies(one.id) },
    one?.isComponentSet && instancesOfSet(B.board, one.id).length > 0 && { label: `Select all ${instancesOfSet(B.board, one.id).length} cop${instancesOfSet(B.board, one.id).length === 1 ? "y" : "ies"}`, icon: "instance", run: () => selectCopies(one.id) },
    one && instanceRootOf(B.board, one.id) && { label: "Go to the component", icon: "component", run: () => goToComponent(one.id) },
    one?.isComponent && one.parent && node(one.parent)?.isComponentSet && { label: "Go to component set", icon: "componentSet", run: () => select(one.parent) },
    one && hasOverrides(one.id) && { label: "Reset to the component", icon: "refresh", run: () => resetCopy(one.id) },
    one && instanceRootOf(B.board, one.id) && { label: "Detach the copy", icon: "x", kbd: "⌥⌘B", run: () => detachCopy(one.id) },
    one?.isComponentSet && { label: "Dissolve component set", icon: "x", run: () => dissolveComponentSet(one.id) },
    one?.isComponent && { label: "Stop being a component", icon: "x", run: () => stopComponent(one.id) },
    any && "-",
    any && {
      label: "Arrange",
      icon: "front",
      children: [
        { label: "Bring to front", icon: "front", kbd: "]", run: () => restack("front") },
        { label: "Bring forward", icon: "front", kbd: "⌘]", run: () => restack("forward") },
        { label: "Send backward", icon: "back", kbd: "⌘[", run: () => restack("backward") },
        { label: "Send to back", icon: "back", kbd: "[", run: () => restack("back") },
      ],
    },
    any && { label: s.every((id) => node(id).hidden) ? "Show" : "Hide", icon: "eye", kbd: "⇧⌘H", run: () => toggleAll("hidden") },
    any && { label: s.every((id) => node(id).locked) ? "Unlock" : "Lock", icon: "lock", kbd: "⇧⌘L", run: () => toggleAll("locked") },
    any && "-",
    any && { label: "Export…", icon: "export", run: openExportPopover },
    any && { label: "Delete", icon: "trash", kbd: "⌫", danger: true, run: deleteSelection },
  ]);
}

// =============================================================================================
// Keys

const TOOL_KEYS = { v: "move", k: "scale", f: "frame", r: "rect", o: "ellipse", l: "line", p: "pen", t: "text", c: "comment", h: "hand" };
// Tap H / K to stay on Hand / Scale; hold (>220ms or drag) and release to snap back to the previous tool.
const SPRING_TOOLS = { h: "hand", k: "scale" };
const SPRING_HOLD_MS = 220;
let springTool = null; // { key, tool, prev, downAt, acted, deferred }

function clearSpringTool() {
  springTool = null;
}
function onSpringPointerDown() {
  if (springTool) springTool.acted = true;
}
function onSpringPointerUp() {
  if (springTool?.deferred) {
    const { tool, prev } = springTool;
    springTool = null;
    if (B.tool === tool) bset({ tool: prev });
  }
}
function onKeyUp(e) {
  if (!springTool) return;
  const k = e.key.toLowerCase();
  if (k !== springTool.key) return;
  const held = performance.now() - springTool.downAt;
  const { tool, prev, acted } = springTool;
  if (held >= SPRING_HOLD_MS || acted) {
    if (B.dragging) {
      springTool.deferred = true;
      return;
    }
    springTool = null;
    if (B.tool === tool) bset({ tool: prev });
  } else {
    springTool = null;
  }
}

function onKey(e) {
  if (!S.boardId || S.modal || S.menu || B.play) return;
  const m = e.metaKey || e.ctrlKey;
  const k = e.key.toLowerCase();
  if (typingNow()) return;
  if (B.vecEdit && vecOnKey(e)) return;
  const take = () => {
    e.preventDefault();
    e.stopPropagation();
  };
  // ⌃⌘M on a Mac; Ctrl+Alt+M on Windows, where ⌘ is the Windows key (and Win+M hides every window).
  if (((e.ctrlKey && e.metaKey) || (IS_WIN && e.ctrlKey && e.altKey && !e.shiftKey)) && (k === "m" || e.code === "KeyM")) return take(), toggleMask();
  if (m && !e.shiftKey && k === "enter" && B.sel.length && !B.versionPreview) {
    return take(), bset({ aiPrompt: { ids: B.sel.slice(), openedAt: Date.now() } });
  }
  if (m && !e.shiftKey && k === "z") return take(), undo();
  if (m && ((e.shiftKey && k === "z") || k === "y")) return take(), redo();
  if (m && k === "d") return take(), duplicateSelection();
  if (m && k === "a") return take(), selectAll();
  if (m && !e.shiftKey && k === "r") return take(), B.sel.length === 1 && bset({ renaming: B.sel[0] });
  if (m && e.altKey && (k === "k" || e.code === "KeyK")) return take(), makeComponent();
  if (m && e.altKey && (k === "b" || e.code === "KeyB")) return take(), B.sel.length === 1 && detachCopy(B.sel[0]);
  if (m && e.altKey && (k === "g" || e.code === "KeyG")) return take(), wrapSelection({ free: true });
  if (m && e.altKey && !e.shiftKey && (k === "o" || e.code === "KeyO")) return take(), convertTextToVector();
  if (m && e.shiftKey && k === "g") return take(), ungroupSelection();
  if (m && e.shiftKey && k === "h") return take(), toggleAll("hidden");
  if (m && e.shiftKey && k === "l") return take(), toggleAll("locked");
  if (m && e.shiftKey && k === "k") return take(), pickImages();
  if (m && e.shiftKey && k === "p") return take(), openGenerateImage({ board: B.id });
  if (m && e.shiftKey && !e.altKey && (k === "s" || e.code === "KeyS")) return take(), openVersionHistory({ save: true });
  if (m && e.altKey && (k === "h" || e.code === "KeyH")) return take(), toggleVersionHistory();
  if (m && !e.altKey && (k === "\\" || k === "|" || e.code === "Backslash")) return take(), togglePanels();
  if (m && e.altKey && (k === "p" || e.code === "KeyP")) return take(), previewFrame();
  if (m && e.altKey && (k === "c" || e.code === "KeyC")) return take(), copyStyles();
  if (m && e.altKey && (k === "v" || e.code === "KeyV")) return take(), pasteStyles();
  if (m && e.altKey && (k === "s" || e.code === "KeyS")) return take(), bset({ leftOpen: !B.leftOpen });
  if (m && e.altKey && (k === "i" || e.code === "KeyI")) return take(), bset({ rightOpen: !B.rightOpen });
  if (m && (k === "=" || k === "+")) return take(), zoomBy(1.25, undefined, { animate: true });
  if (m && k === "-") return take(), zoomBy(0.8, undefined, { animate: true });
  if (m && (k === "0" || e.code === "Digit0")) return take(), fit();
  if (m && k === "e") return take(), openExportPopover();
  if (m && k === "]") return take(), restack("forward");
  if (m && k === "[") return take(), restack("backward");
  if (m) return;
  // ⌥ and a letter lines layers up (as in Figma); ⌥⇧H and ⌥⇧V space them evenly.
  if (e.altKey && !e.shiftKey) {
    const edge = { KeyA: "left", KeyD: "right", KeyH: "hcenter", KeyW: "top", KeyS: "bottom", KeyV: "vcenter" }[e.code];
    if (edge) return take(), alignSelection(edge);
  }
  if (e.altKey && e.shiftKey && (e.code === "KeyH" || e.code === "KeyV")) return take(), distributeSelection(e.code === "KeyH" ? "x" : "y");
  if (e.altKey && e.shiftKey && canBooleanSelection(B.sel)) {
    const bop = { KeyU: "union", KeyS: "subtract", KeyI: "intersect", KeyE: "exclude" }[e.code];
    if (bop) return take(), runBooleanSelection(bop);
  }
  if (e.shiftKey && !e.altKey && e.code === "Space" && !typingNow() && !B.editing && currentPage()?.children.length) return take(), openPlayMode();
  if (e.shiftKey && !e.altKey && (k === "p" || e.code === "KeyP")) return take(), bset({ tool: "pencil" });
  if (e.shiftKey && !e.altKey && (k === "l" || e.code === "KeyL")) return take(), bset({ tool: "arrow" });
  if (e.shiftKey && e.code === "Digit0") return take(), zoomTo(1, undefined, { animate: true });
  if (e.shiftKey && e.code === "Digit1") return take(), fit();
  if (e.shiftKey && e.code === "Digit2") return take(), fit(B.sel);
  if (e.shiftKey && k === "a" && !e.altKey) {
    take();
    const one = B.sel.length === 1 ? node(B.sel[0]) : null;
    return one?.type === "frame" && !isFlex(one) ? (isGrid(one) ? setLayout([one.id], "flex") : setFlex(one.id, true)) : wrapSelection();
  }
  if (e.shiftKey && e.altKey && (k === "a" || e.code === "KeyA")) return take(), B.sel.length === 1 && (isGrid(node(B.sel[0])) ? setLayout(B.sel.slice(0, 1), "free") : setFlex(B.sel[0], false));
  // ⇧G makes a grid (of the frame, or round the selection); ⌥⇧G lays a grid's layers out by hand.
  if (e.shiftKey && !e.altKey && (k === "g" || e.code === "KeyG")) return take(), gridShortcut();
  if (e.shiftKey && e.altKey && e.code === "KeyG") return take(), B.sel.length === 1 && isGrid(node(B.sel[0])) && setLayout(B.sel.slice(0, 1), "free");
  if (e.shiftKey && !e.altKey && (k === "h" || e.code === "KeyH")) return take(), flipSelection("x");
  if (e.shiftKey && !e.altKey && (k === "v" || e.code === "KeyV")) return take(), flipSelection("y");
  if (k === "]") return take(), restack("front");
  if (k === "[") return take(), restack("back");
  if (SPRING_TOOLS[k] && !e.altKey && !e.shiftKey) {
    take();
    if (e.repeat) return;
    const targetTool = SPRING_TOOLS[k];
    if (B.tool !== targetTool) {
      springTool = { key: k, tool: targetTool, prev: B.tool, downAt: performance.now(), acted: false, deferred: false };
      bset({ tool: targetTool });
    }
    return;
  }
  if (TOOL_KEYS[k] && !e.altKey) return take(), clearSpringTool(), bset({ tool: TOOL_KEYS[k] });
  if (k === "backspace" || k === "delete") return take(), deleteSelection();
  if (k === "escape" && B.aiPrompt) return take(), bset({ aiPrompt: null });
  if (k === "escape" && B.versionPreview) return take(), exitVersionPreview();
  if (k === "escape" && (B.thread || B.draft)) return take(), closeThread();
  if (k === "escape" && ["comment", "pen", "pencil", "ellipse", "line", "arrow", "star"].includes(B.tool)) return take(), bset({ tool: "move", hover: null });
  if (k === "escape") return take(), !B.dragging && selectParent();
  if (k === "enter") {
    take();
    if (!e.shiftKey && B.sel.length === 1 && isVectorEditable(B.sel[0])) return enterVectorEdit(B.sel[0]);
    return e.shiftKey ? selectParent() : selectChildren();
  }
  if (k === "tab") return take(), selectNextSibling(e.shiftKey);
  const step = e.shiftKey ? 10 : 1;
  if (k === "arrowleft") return take(), nudge(-step, 0);
  if (k === "arrowright") return take(), nudge(step, 0);
  if (k === "arrowup") return take(), nudge(0, -step);
  if (k === "arrowdown") return take(), nudge(0, step);
}

/** Commands from the app's menus, while a board is open. Returns false for the ones it leaves alone. */
export function boardCommand(name) {
  const run = {
    undo: () => (typingNow() ? document.execCommand("undo") : undo()),
    redo: () => (typingNow() ? document.execCommand("redo") : redo()),
    zoomIn: () => zoomBy(1.25, undefined, { animate: true }),
    zoomOut: () => zoomBy(0.8, undefined, { animate: true }),
    fit: () => fit(),
    actual: () => zoomTo(1, undefined, { animate: true }),
    duplicate: () => !typingNow() && duplicateSelection(),
    delete: () => !typingNow() && (B.vecEdit ? vecDeleteSelection() : deleteSelection()),
    mask: () => !typingNow() && toggleMask(),
    exportImage: () => openExportPopover(),
    toggleLeft: () => bset({ leftOpen: !B.leftOpen }),
    // ⌘\ (the app's menu calls it Focus Mode): both side panels away, or back.
    focus: togglePanels,
    toggleRight: () => bset({ rightOpen: !B.rightOpen }),
    generateImage: () => openGenerateImage({ board: B.id }),
    save: () => toast({ kind: "ok", icon: "check", title: "Boards save themselves", text: "Press ⇧⌘S anytime to save a named version checkpoint.", timeout: 2800 }),
  }[name];
  if (run) {
    run();
    return true;
  }
  // The design editor's own commands mean nothing here.
  return ["preview", "showPreview", "render", "canvas", "animate", "timeline", "exportVideo", "focus", "ai", "import"].includes(name);
}

export { rootOf, selectedArtboards, parseHtml };
