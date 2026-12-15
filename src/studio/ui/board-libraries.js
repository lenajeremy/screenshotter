// Shared Design Systems (Libraries): publish any board as a Personal or Team Design System,
// turn libraries on/off per project, place linked components, and review & apply safe updates.
import { useEffect, useState } from "preact/hooks";
import {
  applyLibraryUpdateOps,
  componentIndexOf,
  disableLibraryOps,
  enableLibraryOps,
  freeSpot,
  instanceRootOf,
  isFlex,
  isGrid,
  libraryContentHash,
  parseLibraryNodeId,
  placeLibraryComponentOps,
  variantsOf,
} from "./board-core.js";
import { B, CANVAS_ONLY, bset, commit, currentPage, node, openBoard, reloadBoard, select, useBoard } from "./board-state.js";
import { canvasEl, fit, toWorld, worldBox } from "./board-canvas.js";
import { refreshBoards } from "./board-library.js";
import { Switch, html } from "./controls.js";
import { Icon } from "./icons.js";
import { S, api, fail, set, toast } from "./store.js";

// ---------------------------------------------------------------------------------------------
// Client state & package cache (shared across AssetsPanel, Inspector, and LibrariesModal)

const L = {
  boardId: null,
  enabledKey: null,
  fetchedAt: 0,
  libraries: [],
  updates: [],
  thisBoard: null,
  packages: new Map(), // libraryId -> LibraryPackage
  loading: false,
  tick: 0,
};
const LIB_CACHE_TTL_MS = 30_000;
const listeners = new Set();
const bump = () => {
  L.tick++;
  for (const fn of listeners) fn();
};

export async function loadLibraryPackage(libraryId, { force = false } = {}) {
  if (!libraryId) return null;
  if (!force && L.packages.has(libraryId)) return L.packages.get(libraryId);
  try {
    const r = await api(`/api/library?id=${encodeURIComponent(libraryId)}`);
    if (r?.library) {
      L.packages.set(libraryId, r.library);
      bump();
      return r.library;
    }
  } catch {}
  return L.packages.get(libraryId) ?? null;
}

export async function refreshLibraries(boardId = B.id, { force = true } = {}) {
  if (!boardId) return;
  const enabledKey = B.board?.id === boardId ? (B.board.libraries ?? []).map((l) => `${l.id}@${l.version}`).join(",") : "";
  if (!force && L.boardId === boardId && L.enabledKey === enabledKey && (L.loading || Date.now() - L.fetchedAt < LIB_CACHE_TTL_MS)) {
    return;
  }
  L.loading = true;
  L.boardId = boardId;
  L.enabledKey = enabledKey;
  bump();
  try {
    const r = await api(`/api/libraries?board=${encodeURIComponent(boardId)}`);
    L.libraries = r?.libraries ?? [];
    L.updates = r?.updates ?? [];
    L.thisBoard = r?.thisBoard ?? null;
    L.fetchedAt = Date.now();
    // Invalidate cached packages whose version bumped, and eagerly load active enabled libraries for Assets.
    const byId = new Map(L.libraries.map((x) => [x.id, x]));
    for (const [id, pkg] of L.packages) {
      const latest = byId.get(id);
      if (latest && latest.version > pkg.version) L.packages.delete(id);
    }
    const enabled = (B.board?.id === boardId ? B.board.libraries : r?.enabled) ?? [];
    await Promise.all(enabled.filter((link) => byId.has(link.id)).map((link) => loadLibraryPackage(link.id)));
  } catch {
    // Keep last known state on transient failure.
  } finally {
    L.loading = false;
    bump();
  }
}

export function useBoardLibraries(boardId = B.id, { force = false } = {}) {
  const [, setTick] = useState(L.tick);
  useEffect(() => {
    const fn = () => setTick(L.tick);
    listeners.add(fn);
    return () => listeners.delete(fn);
  }, []);
  const enabledKey = (B.board?.libraries ?? []).map((l) => `${l.id}@${l.version}`).join(",");
  useEffect(() => {
    if (boardId) refreshLibraries(boardId, { force });
  }, [boardId, enabledKey]);
  return {
    libraries: L.libraries,
    updates: L.updates,
    thisBoard: L.thisBoard,
    packages: L.packages,
    loading: L.loading,
  };
}

export function libraryUpdatesFor(libraryId) {
  return L.updates.find((u) => u.libraryId === libraryId) ?? null;
}

export function openLibrariesModal(opts = {}) {
  set({ modal: { kind: "libraries", boardId: opts.boardId ?? B.id, focus: opts.focus ?? null } });
}

// ---------------------------------------------------------------------------------------------
// Undoable board actions (enable, disable, update, place, publish, jump to main)

export async function enableLibrary(libraryId) {
  if (!B.board) return;
  const pkg = await loadLibraryPackage(libraryId, { force: true });
  if (!pkg) return toast({ kind: "err", title: "Couldn't load Design System" });
  const ops = enableLibraryOps(B.board, pkg);
  if (!ops.length) return;
  if (commit(ops, { label: `Enable ${pkg.name}` }) !== false) {
    toast({ kind: "ok", title: `${pkg.name} enabled`, text: `${pkg.tokens.length} styles and ${pkg.components.length} components ready.` });
    await refreshLibraries(B.id);
  }
}

export async function disableLibrary(libraryId) {
  if (!B.board) return;
  const link = B.board.libraries?.find((l) => l.id === libraryId);
  const ops = disableLibraryOps(B.board, libraryId);
  if (!ops.length) return;
  if (commit(ops, { label: `Disable ${link?.name ?? "Design System"}` }) !== false) {
    toast({ kind: "info", title: `${link?.name ?? "Design System"} turned off`, text: "Existing layers stay on the board." });
    await refreshLibraries(B.id);
  }
}

export async function applyLibraryUpdate(libraryId, opts = {}) {
  if (!B.board) return;
  const pkg = await loadLibraryPackage(libraryId, { force: true });
  if (!pkg) return toast({ kind: "err", title: "Couldn't load latest update" });
  const ops = applyLibraryUpdateOps(B.board, pkg, opts);
  if (!ops.length) {
    await refreshLibraries(B.id);
    return;
  }
  if (commit(ops, { label: `Update from ${pkg.name}` }) !== false) {
    toast({ kind: "ok", title: `Updated from ${pkg.name}`, text: "Custom text and edits were kept. Press ⌘Z to undo." });
    await refreshLibraries(B.id);
  }
}

export async function applyAllLibraryUpdates() {
  const list = L.updates.slice();
  for (const u of list) await applyLibraryUpdate(u.libraryId);
}

/** Place a copy of a component from an enabled Design System onto the current board (click or drag). */
export async function placeLibraryComponent(libraryId, compRefOrId, { at, into, variantId } = {}) {
  if (!B.board) return;
  const pkg = await loadLibraryPackage(libraryId);
  if (!pkg) return toast({ kind: "err", title: "Couldn't load Design System" });

  let parent = into;
  if (parent === undefined) {
    const s = B.sel.filter((id) => node(id));
    const one = s.length === 1 ? node(s[0]) : null;
    if (one?.type === "frame" && !one.hidden && !one.locked && !one.isComponentSet && !instanceRootOf(B.board, one.id)) parent = one.id;
    else {
      const p = one?.parent ? node(one.parent) : null;
      parent = p && !p.hidden && !p.locked && !p.isComponentSet && !instanceRootOf(B.board, p.id) ? p.id : null;
    }
  }
  const comp = pkg.components.find((c) => c.refId === compRefOrId || c.id === compRefOrId);
  const w = comp?.width ?? 160;
  const h = comp?.height ?? 60;
  let spot;
  if (!parent) {
    if (at) spot = { left: at.x - w / 2, top: at.y - h / 2 };
    else if (canvasEl.current) {
      const c = canvasEl.current.getBoundingClientRect();
      const mid = toWorld(c.left + c.width / 2, c.top + c.height / 2);
      spot = { left: mid.x - w / 2, top: mid.y - h / 2 };
    } else {
      spot = freeSpot(B.board, currentPage().id, 0);
    }
  } else if (!isFlex(node(parent)) && !isGrid(node(parent))) {
    if (at) {
      const box = worldBox(parent);
      spot = box ? { left: at.x - box.x - w / 2, top: at.y - box.y - h / 2 } : { left: 16, top: 16 };
    } else {
      spot = { left: 16, top: 16 };
    }
  }

  try {
    const placed = placeLibraryComponentOps(B.board, pkg, compRefOrId, parent ?? null, {
      page: parent ? undefined : currentPage()?.id,
      variantId,
      spot,
    });
    if (parent && !isFlex(node(parent)) && !isGrid(node(parent))) {
      const addOp = placed.ops.find((o) => o.op === "add");
      if (addOp?.nodes?.[placed.id]) addOp.nodes[placed.id].style.position = "absolute";
    }
    if (commit(placed.ops, { label: comp?.name ?? "Library component" }) !== false) {
      select(placed.id);
    }
  } catch (e) {
    fail(e, "Couldn't place component");
  }
}

/** Open the source Design System board and focus the main component for a placed library instance. */
export async function goToLibraryComponent(instanceRefId) {
  const parsed = parseLibraryNodeId(instanceRefId);
  if (!parsed) return false;
  try {
    await openBoard(parsed.libraryId);
    requestAnimationFrame(() => {
      if (!B.board?.nodes?.[parsed.nodeId]) return;
      const target = B.board.nodes[parsed.nodeId];
      const page = B.board.pages.find((p) => {
        let cur = target;
        while (cur?.parent && B.board.nodes[cur.parent]) cur = B.board.nodes[cur.parent];
        return cur && p.children.includes(cur.id);
      });
      if (page && page.id !== B.page) bset({ page: page.id });
      select(parsed.nodeId);
      requestAnimationFrame(() => fit([parsed.nodeId]));
    });
    return true;
  } catch (e) {
    fail(e, "Couldn't open the Design System board");
    return false;
  }
}

export async function publishBoardLibrary(boardId = B.id, opts = {}) {
  const res = await api("/api/libraries/publish", { boardId, ...opts });
  if (res?.library) L.packages.set(boardId, res.library);
  if (B.id === boardId) await reloadBoard();
  await Promise.all([refreshLibraries(B.id ?? boardId), refreshBoards()]);
  return res;
}

export async function unpublishBoardLibrary(boardId = B.id) {
  await api("/api/libraries/unpublish", { boardId });
  L.packages.delete(boardId);
  if (B.id === boardId) await reloadBoard();
  await Promise.all([refreshLibraries(B.id ?? boardId), refreshBoards()]);
}

export async function setLibraryDefaultFlag(boardId, isDefault) {
  await api("/api/libraries/default", { boardId, isDefault });
  const cached = L.packages.get(boardId);
  if (cached) L.packages.set(boardId, { ...cached, isDefault });
  if (B.id === boardId) await reloadBoard();
  await Promise.all([refreshLibraries(B.id ?? boardId), refreshBoards()]);
}

// ---------------------------------------------------------------------------------------------
// Libraries Modal (Publish / Updates / Enable & Disable)

function diffSummaryText(u) {
  const parts = [];
  const tokChanged = u.tokensAdded.length + u.tokensUpdated.length + u.tokensRemoved.length;
  if (tokChanged) parts.push(`${tokChanged} style${tokChanged === 1 ? "" : "s"}`);
  const fontChanged = u.fontsAdded.length + u.fontsRemoved.length;
  if (fontChanged) parts.push(`${fontChanged} font${fontChanged === 1 ? "" : "s"}`);
  const shaderChanged = u.shadersAdded.length + u.shadersUpdated.length + u.shadersRemoved.length;
  if (shaderChanged) parts.push(`${shaderChanged} effect${shaderChanged === 1 ? "" : "s"}`);
  if (u.componentsUpdated.length) {
    const names = u.componentsUpdated.slice(0, 3).map((c) => c.name).join(", ");
    const more = u.componentsUpdated.length > 3 ? ` +${u.componentsUpdated.length - 3}` : "";
    parts.push(`${u.componentsUpdated.length} component${u.componentsUpdated.length === 1 ? "" : "s"} (${names}${more})`);
  }
  return parts.length ? parts.join(" · ") : `Version ${u.toVersion}`;
}

export function LibrariesModal({ Sheet }) {
  const modal = S.modal;
  const boardId = modal?.boardId ?? B.id;
  const b = useBoard(CANVAS_ONLY);
  const state = useBoardLibraries(boardId, { force: true });
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(null);
  const [wantDefault, setWantDefault] = useState(false);

  const onBoard = Boolean(B.board && B.id === boardId);
  const meta = onBoard ? B.board.library : state.thisBoard?.library;
  const teamId = onBoard ? B.team?.teamId ?? null : state.thisBoard?.teamId ?? null;
  const teamName = onBoard ? B.team?.teamName ?? null : state.thisBoard?.teamName ?? null;
  const isPublished = Boolean(meta);
  const hasUnpublished = onBoard && meta ? meta.publishedHash !== libraryContentHash(B.board) : Boolean(state.thisBoard?.hasUnpublishedChanges);

  useEffect(() => {
    setWantDefault(Boolean(meta?.isDefault));
  }, [meta?.isDefault, boardId]);

  const ownStats = onBoard
    ? (() => {
        const { sets, mains } = componentIndexOf(B.board);
        return {
          tokens: B.board.tokens.filter((t) => !t.libraryId).length,
          fonts: (B.board.fonts ?? []).filter((f) => !f.libraryId).length,
          shaders: (B.board.shaders ?? []).filter((s) => !s.libraryId).length,
          components: sets.length + mains.length,
        };
      })()
    : null;

  const enabledIds = new Set((onBoard ? B.board.libraries : [])?.map((l) => l.id) ?? []);
  const others = state.libraries.filter((l) => l.id !== boardId);
  const query = q.trim().toLowerCase();
  const visible = query
    ? others.filter((l) => l.name.toLowerCase().includes(query) || (l.componentNames ?? []).some((n) => n.toLowerCase().includes(query)))
    : others;
  const teamLibs = visible.filter((l) => l.scope === "team");
  const personalLibs = visible.filter((l) => l.scope !== "team");

  const close = () => set({ modal: null });

  const doPublish = async () => {
    setBusy("publish");
    try {
      const res = await publishBoardLibrary(boardId, { scope: teamId ? "team" : "personal", isDefault: wantDefault });
      toast({
        kind: "ok",
        title: isPublished ? `Published update v${res.library.version}` : "Published as Design System",
        text: teamId ? `Available across ${teamName || "your team"}.` : "Available across all your personal boards.",
      });
    } catch (e) {
      fail(e, "Couldn't publish Design System");
    } finally {
      setBusy(null);
    }
  };

  const doUnpublish = async () => {
    setBusy("unpublish");
    try {
      await unpublishBoardLibrary(boardId);
      toast({ kind: "info", title: "Unpublished Design System", text: "Existing copies on other boards stay intact." });
    } catch (e) {
      fail(e, "Couldn't unpublish");
    } finally {
      setBusy(null);
    }
  };

  const doToggleDefault = async (next) => {
    setWantDefault(next);
    if (!isPublished) return;
    setBusy("default");
    try {
      await setLibraryDefaultFlag(boardId, next);
      toast({
        kind: "ok",
        title: next ? "Set as default Design System" : "Removed default setting",
        text: next ? (teamId ? `New boards in ${teamName || "this team"} will start with it enabled.` : "New personal boards will start with it enabled.") : undefined,
      });
    } catch (e) {
      setWantDefault(!next);
      fail(e, "Couldn't update default setting");
    } finally {
      setBusy(null);
    }
  };

  const doToggleEnable = async (lib, on) => {
    setBusy(`toggle:${lib.id}`);
    try {
      if (on) await enableLibrary(lib.id);
      else await disableLibrary(lib.id);
    } catch (e) {
      fail(e, on ? "Couldn't enable Design System" : "Couldn't disable Design System");
    } finally {
      setBusy(null);
    }
  };

  const doUpdateOne = async (libId) => {
    setBusy(`update:${libId}`);
    try {
      await applyLibraryUpdate(libId);
    } finally {
      setBusy(null);
    }
  };

  const doUpdateAll = async () => {
    setBusy("updateAll");
    try {
      await applyAllLibraryUpdates();
    } finally {
      setBusy(null);
    }
  };

  const renderRow = (lib) => {
    const isOn = enabledIds.has(lib.id);
    const upd = state.updates.find((u) => u.libraryId === lib.id);
    const counts = [
      `${lib.componentCount} component${lib.componentCount === 1 ? "" : "s"}`,
      `${lib.tokenCount} style${lib.tokenCount === 1 ? "" : "s"}`,
      ...(lib.fontCount ? [`${lib.fontCount} font${lib.fontCount === 1 ? "" : "s"}`] : []),
      `v${lib.version}`,
    ].join(" · ");
    return html`<div key=${lib.id} class="bd-lib-row ${isOn ? "on" : ""}" data-library-row=${lib.id}>
      <span class="bd-lib-ico"><${Icon} n="book" s=${15} /></span>
      <div class="bd-lib-info">
        <div class="bd-lib-name">
          <b>${lib.name}</b>
          ${lib.scope === "team" && html`<span class="bd-lib-tag team">${lib.teamName || "Team"}</span>`}
          ${lib.isDefault && html`<span class="bd-lib-tag def">Default</span>`}
          ${upd && html`<span class="bd-lib-tag upd">Update v${upd.toVersion}</span>`}
        </div>
        <span class="bd-lib-meta">${counts}</span>
      </div>
      <div class="bd-lib-acts">
        <button class="btn sm ghost bd-lib-open" title="Open this Design System board" onClick=${() => (close(), openBoard(lib.id))}>Open</button>
        ${onBoard && html`<span data-lib-toggle=${lib.id}><${Switch} checked=${isOn} onChange=${(on) => busy === null && doToggleEnable(lib, on)} /></span>`}
      </div>
    </div>`;
  };

  return html`<${Sheet} title="Design Systems" onClose=${close} width=${540}>
    <div class="bd-lib-modal" data-libraries-modal="1">
      ${boardId && html`<div class="bd-lib-card" data-lib-this-board="1">
        <div class="bd-lib-card-top">
          <div class="bd-lib-info">
            <div class="bd-lib-name">
              <${Icon} n="book" s=${15} />
              <b>${onBoard ? B.board.name : state.thisBoard?.name ?? "This board"}</b>
              ${isPublished && html`<span class="bd-lib-tag pub">Published · v${meta.publishedVersion}</span>`}
              ${isPublished && hasUnpublished && html`<span class="bd-lib-tag upd">Changes ready</span>`}
            </div>
            <span class="bd-lib-meta">
              ${isPublished
                ? teamId
                  ? `Team Design System (${teamName || "Team"})`
                  : "Personal Design System"
                : teamId
                  ? `Team board (${teamName || "Team"})`
                  : "Personal board"}
              ${ownStats ? ` · ${ownStats.components} component${ownStats.components === 1 ? "" : "s"} · ${ownStats.tokens} style${ownStats.tokens === 1 ? "" : "s"}${ownStats.fonts ? ` · ${ownStats.fonts} font${ownStats.fonts === 1 ? "" : "s"}` : ""}` : ""}
            </span>
          </div>
          <div class="bd-lib-acts">
            ${isPublished && html`<button class="btn sm ghost" data-lib-unpublish="1" disabled=${busy !== null} onClick=${doUnpublish}>Unpublish</button>`}
            <button class="btn sm ${!isPublished || hasUnpublished ? "primary" : ""}" data-lib-publish="1" disabled=${busy !== null || (isPublished && !hasUnpublished)} onClick=${doPublish}>
              ${busy === "publish" ? "Publishing…" : !isPublished ? "Publish as Design System" : hasUnpublished ? "Publish update" : "Up to date"}
            </button>
          </div>
        </div>
        <label class="bd-lib-default">
          <input type="checkbox" data-lib-default-toggle="1" checked=${wantDefault} disabled=${busy !== null} onChange=${(e) => doToggleDefault(e.target.checked)} />
          <span>Automatically add to new ${teamId ? `${teamName || "team"}` : "personal"} boards</span>
        </label>
      </div>`}

      ${onBoard && state.updates.length > 0 && html`<div class="bd-lib-updates" data-lib-updates-box="1">
        <div class="bd-lib-sec-head">
          <b class="bd-lib-upd-title"><i class="bd-lib-dot"></i>Updates available (${state.updates.length})</b>
          ${state.updates.length > 1 && html`<button class="btn sm primary" data-lib-update-all="1" disabled=${busy !== null} onClick=${doUpdateAll}>Update all</button>`}
        </div>
        ${state.updates.map((u) => html`<div key=${u.libraryId} class="bd-lib-upd-row" data-lib-upd-row=${u.libraryId}>
          <div class="bd-lib-info">
            <b>${u.libraryName} <span class="bd-lib-ver">v${u.fromVersion} → v${u.toVersion}</span></b>
            <span class="bd-lib-meta">${diffSummaryText(u)}</span>
          </div>
          <button class="btn sm primary" data-lib-apply=${u.libraryId} disabled=${busy !== null} onClick=${() => doUpdateOne(u.libraryId)}>
            ${busy === `update:${u.libraryId}` ? "Updating…" : "Update"}
          </button>
        </div>`)}
      </div>`}

      ${onBoard && html`<div class="bd-lib-list-wrap">
        <div class="bd-lib-sec-head">
          <b>Use on this board</b>
          ${others.length > 3 && html`<input class="input sm bd-lib-search" placeholder="Filter libraries…" value=${q} onInput=${(e) => setQ(e.target.value)} onKeyDown=${(e) => e.stopPropagation()} />`}
        </div>
        ${!others.length
          ? html`<div class="bd-lib-empty">
              <${Icon} n="book" s=${18} />
              <span>No other Design Systems published yet. Publish any board above to reuse its colors, fonts, and components across projects.</span>
            </div>`
          : html`
              ${teamLibs.length > 0 && html`<div class="bd-lib-group">
                <div class="bd-lib-group-lbl">Team Design Systems</div>
                ${teamLibs.map(renderRow)}
              </div>`}
              ${personalLibs.length > 0 && html`<div class="bd-lib-group">
                ${teamLibs.length > 0 && html`<div class="bd-lib-group-lbl">Personal Design Systems</div>`}
                ${personalLibs.map(renderRow)}
              </div>`}
              ${!visible.length && html`<p class="bd-note">No Design Systems match “${q.trim()}”.</p>`}
            `}
      </div>`}
    </div>
  <//>`;
}
