// Boards in My designs: each with its first artboard as a thumbnail, and one being made by an
// agent marked as it happens.
import { useEffect, useState } from "preact/hooks";
import { html } from "./controls.js";
import { Icon } from "./icons.js";
import { openMenu } from "./menu.js";
import { S, api, fail, fileUrl, sameList, set, toast, useStore, confirmDialog, when } from "./store.js";
import { newBoard, openBoard } from "./board-state.js";
import { FILE_MANAGER, THIS_COMPUTER } from "./platform.js";

export async function refreshBoards() {
  const boards = await api("/api/boards").catch(() => null);
  if (boards && !sameList(boards, S.boards)) set({ boards });
  return boards;
}

export function useBoards() {
  const s = useStore();
  useEffect(() => {
    refreshBoards();
    // Agents make boards while the library is open; thumbnails are drawn a moment after a change.
    const t = setInterval(() => document.visibilityState === "visible" && refreshBoards(), 3000);
    return () => clearInterval(t);
  }, []);
  return s.boards ?? null;
}

const matches = (b, q) => !q.trim() || b.name.toLowerCase().includes(q.trim().toLowerCase());

export function BoardsGrid({ q, sort = "edited", filter = "all" }) {
  const boards = useBoards();
  const [renaming, setRenaming] = useState(null);
  if (!boards) return html`<div class="sp-empty"><span class="spinner"></span></div>`;
  // The scratchpad lives in the sidebar, not among your boards.
  const local = boards.filter((b) => !b.teamId && b.id !== "scratchpad");
  if (!local.length)
    return html`<div class="sp-empty big">
      <div class="art"><${Icon} n="frame" s=${24} /></div>
      <b>No boards yet</b>
      <span>A board is a canvas of artboards made of real HTML and CSS. Draw on it yourself, or have an agent design screens there while you watch.</span>
      <button class="btn primary sm" onClick=${() => newBoard("Untitled board")}><${Icon} n="plus" s=${13} w=${2.2} />New board</button>
    </div>`;
  const byKind = filter === "libraries" ? local.filter((b) => b.isLibrary) : local;
  if (filter === "libraries" && !byKind.length)
    return html`<div class="sp-empty big" data-empty-libraries="1">
      <div class="art"><${Icon} n="book" s=${22} /></div>
      <b>No Design Systems yet</b>
      <span>Open any board and publish it from Assets → Libraries to reuse its colors, fonts, and components across all your projects.</span>
    </div>`;
  const list = byKind.filter((b) => matches(b, q));
  if (sort === "name") list.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base", numeric: true }));
  else list.sort((a, b) => String(b.updatedAt ?? "").localeCompare(String(a.updatedAt ?? "")));
  if (!list.length) return html`<div class="sp-empty"><${Icon} n="search" s=${22} /><b>No ${filter === "libraries" ? "Design Systems" : "boards"} match “${q.trim()}”</b></div>`;
  return html`<div class="sp-grid">${list.map((b) => html`<${BoardCard} key=${b.id} b=${b} renaming=${renaming === b.id} onRename=${setRenaming} />`)}</div>`;
}

function BoardCard({ b, renaming, onRename }) {
  // A board that's online but not on this Mac yet (b.away) has its count from the server; opening it brings it here.
  const artboards = b.artboardCount ?? b.pages.reduce((n, p) => n + p.artboards.length, 0);
  // The scratchpad is always there (a page per try): it can be emptied page by page, not deleted.
  const scratch = b.id === "scratchpad";
  const [loaded, setLoaded] = useState(false);
  const [tall, setTall] = useState(false);
  // A board whose file can't be read: it can be shown in Finder (to recover it) or deleted, not opened.
  const open = () => (b.damaged ? toast({ kind: "err", title: "This board can't be read", text: `Its file is damaged. Show it in ${FILE_MANAGER} to recover it from a backup, or delete it.`, timeout: 9000 }) : openBoard(b.id));
  const more = (e) => {
    e.stopPropagation();
    const r = e.currentTarget.getBoundingClientRect();
    if (b.damaged)
      return openMenu(r.left, r.bottom + 4, [
        { label: `Show in ${FILE_MANAGER}`, icon: "folder", run: () => api("/api/reveal", { path: b.file }).catch((err) => fail(err, "Couldn't show it")) },
        "-",
        { label: "Delete", icon: "trash", danger: true, run: () => removeBoard(b) },
      ]);
    if (b.away)
      return openMenu(r.left, r.bottom + 4, [
        { label: "Open", icon: "right", run: () => openBoard(b.id) },
        ...(b.shared ? [] : ["-", { label: "Delete", icon: "trash", danger: true, run: () => removeBoard(b) }]),
      ]);
    openMenu(r.left, r.bottom + 4, [
      { label: "Open", icon: "right", run: () => openBoard(b.id) },
      { label: "Rename", icon: "text", run: () => onRename(b.id) },
      { label: "Duplicate", icon: "duplicate", run: () => api("/api/board/duplicate", { id: b.id }).then(refreshBoards).catch((err) => fail(err, "Couldn't duplicate")) },
      ...(!scratch ? [{ label: b.isLibrary ? "Design System settings…" : "Publish as Design System…", icon: "book", run: () => set({ modal: { kind: "libraries", boardId: b.id } }) }] : []),
      ...(S.cloud?.signedIn ? [{ label: scratch ? "Copy to team…" : "Move to team…", icon: "users", run: () => set({ modal: { kind: "moveToTeam", boardId: b.id, boardName: b.name } }) }] : []),
      ...(scratch ? [] : ["-", { label: "Delete", icon: "trash", danger: true, run: () => removeBoard(b) }]),
    ]);
  };
  return html`<div class="sp-card bd-card ${scratch ? "scratch" : ""}" data-board=${b.id} tabindex="0" role="button" aria-label=${b.name}
      onClick=${() => !renaming && open()} onKeyDown=${(e) => e.key === "Enter" && open()}
      onContextMenu=${(e) => (e.preventDefault(), more(e))}>
    <div class="sp-thumb">
      ${b.thumb ? html`<img class=${`${loaded ? "in" : ""} ${tall ? "tall" : ""}`} src=${fileUrl(b.thumb, Math.round(b.thumbAt ?? 0))} alt=""
        onLoad=${(e) => {
          setLoaded(true);
          // A whole web page is shown by its top, as a page; anything else whole.
          setTall(e.target.naturalHeight / e.target.naturalWidth > 2.4);
        }} />` : html`<span class="bd-thumb-empty"><${Icon} n=${b.damaged ? "alert" : scratch ? "pen" : "frame"} s=${22} />${scratch && html`<small>Try things out here, a page each</small>`}</span>`}
      ${scratch && html`<span class="sp-badge scratch">Scratchpad</span>`}
      ${b.damaged && html`<span class="sp-badge damaged">Can't be read</span>`}
      ${b.isLibrary && !b.damaged && html`<span class="sp-badge library" data-library-badge="1" title=${`Published Design System${b.libraryVersion ? ` (v${b.libraryVersion})` : ""}${b.libraryDefault ? " · Default for new boards" : ""}`}><${Icon} n="book" s=${11} />Library</span>`}
      ${b.away && html`<span class="sp-badge online" title=${`Online, not on ${THIS_COMPUTER} yet: opening it brings it here`}>Online</span>`}
      ${b.working.length > 0 && html`<span class="sp-badge"><i></i>Agent at work</span>`}
    </div>
    <div class="sp-info">
      <i class="brand-mark sp-mark"></i>
      <div class="sp-text">
        ${renaming
          ? html`<input class="input sm" value=${b.name} autoFocus onClick=${(e) => e.stopPropagation()}
              onKeyDown=${(e) => {
                e.stopPropagation();
                if (e.key === "Escape") onRename(null);
                if (e.key === "Enter") e.target.blur();
              }}
              onBlur=${(e) => renameBoard(b, e.target.value.trim()).then(() => onRename(null))} />`
          : html`<b title=${b.name}>${b.name}</b>`}
        ${b.isLibrary && html`<span class="sp-badge library inline" data-library-badge-inline="1"><${Icon} n="book" s=${10} />Library</span>`}
        <span class="sp-meta">${scratch ? html`<span>${b.pages.length} page${b.pages.length === 1 ? "" : "s"}</span>` : html`<span>${b.shared && b.ownerName ? `Shared by ${b.ownerName}` : `${artboards} artboard${artboards === 1 ? "" : "s"}`}</span>`}<span>Edited ${when(b.updatedAt)}</span></span>
      </div>
      <button class="sp-more" title="More" onClick=${more}><${Icon} n="dots" s=${16} /></button>
    </div>
  </div>`;
}

async function renameBoard(b, name) {
  if (!name || name === b.name) return;
  try {
    await api("/api/board/ops", { id: b.id, ops: [{ op: "rename", name }] });
    await refreshBoards();
  } catch (e) {
    fail(e, "Couldn't rename");
  }
}

async function removeBoard(b) {
  const online = b.synced || b.away;
  const ok = await confirmDialog({
    title: `Delete “${b.name}”?`,
    text: online
      ? "The board and every artboard on it are removed, online too: anyone it's shared with loses it. Images exported from it stay in the output folder."
      : "The board and every artboard on it are removed. Images exported from it stay in the output folder.",
    confirm: "Delete",
    danger: true,
  });
  if (!ok) return;
  try {
    await api("/api/board/delete", { id: b.id });
    await refreshBoards();
  } catch (e) {
    fail(e, "Couldn't delete");
  }
}
