// Board Version History: named checkpoints, automatic idle & agent milestones,
// read-only version preview, non-destructive restore, and duplicate as new board.
import { useEffect, useRef, useState } from "preact/hooks";
import { B, CANVAS_ONLY, bset, openBoard, reloadBoard, useBoard } from "./board-state.js";
import { AgentLogo, logoFor } from "./agent-logos.js";
import { html } from "./controls.js";
import { Icon } from "./icons.js";
import { openMenu } from "./menu.js";
import { api, fail, set, toast } from "./store.js";

// =============================================================================================
// Preview mode helpers (read-only snapshot viewing without mutating disk or live undo stack)

export function exitVersionPreview({ keepPanel = true } = {}) {
  const pv = B.versionPreview;
  if (!pv) {
    if (!keepPanel && B.historyOpen) bset({ historyOpen: false, historySaving: false });
    return;
  }
  const live = pv.liveBoard;
  const page = pv.livePage && live.pages.some((p) => p.id === pv.livePage) ? pv.livePage : live.pages[0]?.id ?? null;
  bset({
    board: live,
    page,
    sel: [],
    hover: null,
    editing: null,
    vecEdit: null,
    versionPreview: null,
    ...(keepPanel ? {} : { historyOpen: false, historySaving: false }),
  });
  void reloadBoard();
}

export function openVersionHistory({ save = false } = {}) {
  if (!B.id) return;
  if (B.vecEdit) bset({ vecEdit: null });
  bset({
    rightOpen: true,
    historyOpen: true,
    historySaving: save,
  });
}

export function toggleVersionHistory() {
  if (B.historyOpen) {
    exitVersionPreview({ keepPanel: false });
  } else {
    openVersionHistory();
  }
}

export async function previewVersion(versionId) {
  const bid = B.id;
  if (!bid) return;
  try {
    const res = await api(`/api/board/version?id=${encodeURIComponent(bid)}&version=${encodeURIComponent(versionId)}`);
    if (B.id !== bid) return;
    const liveBoard = B.versionPreview ? B.versionPreview.liveBoard : B.board;
    const livePage = B.versionPreview ? B.versionPreview.livePage : B.page;
    const snap = res.board;
    const page = snap.pages.some((p) => p.id === B.page) ? B.page : snap.pages[0]?.id ?? null;
    bset({
      board: snap,
      page,
      sel: [],
      hover: null,
      editing: null,
      vecEdit: null,
      tool: "move",
      versionPreview: { entry: res.entry, liveBoard, livePage },
    });
  } catch (e) {
    fail(e, "Couldn't load that version");
  }
}

export async function restoreSavedVersion(versionId) {
  const bid = B.id;
  if (!bid) return null;
  try {
    const res = await api("/api/board/versions/restore", { id: bid, version: versionId });
    if (B.id !== bid) return null;
    const next = res.board;
    const page = next.pages.some((p) => p.id === B.page) ? B.page : next.pages[0]?.id ?? null;
    bset({
      board: next,
      page,
      sel: [],
      hover: null,
      editing: null,
      vecEdit: null,
      past: [],
      future: [],
      versionPreview: null,
    });
    toast({
      kind: "ok",
      icon: "history",
      title: "Version restored",
      text: res.backup ? "Your previous state was backed up automatically." : undefined,
      timeout: 3600,
    });
    return res.versions;
  } catch (e) {
    fail(e, "Couldn't restore that version");
    return null;
  }
}

export async function duplicateSavedVersion(versionId) {
  const bid = B.id;
  if (!bid) return;
  try {
    const res = await api("/api/board/versions/duplicate", { id: bid, version: versionId });
    toast({ kind: "ok", icon: "duplicate", title: "Duplicated as a new board", timeout: 2800 });
    if (res.id) {
      exitVersionPreview({ keepPanel: false });
      await openBoard(res.id);
    }
  } catch (e) {
    fail(e, "Couldn't duplicate that version");
  }
}

// =============================================================================================
// Formatting helpers

function dayGroupLabel(iso) {
  const d = new Date(iso);
  const now = new Date();
  const startOf = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diffDays = Math.round((startOf(now) - startOf(d)) / 86400000);
  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  return d.toLocaleDateString([], { month: "short", day: "numeric", ...(d.getFullYear() !== now.getFullYear() ? { year: "numeric" } : {}) });
}

function clockTime(iso) {
  return new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function relativeTime(iso) {
  const s = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
  if (s < 45) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  return `${d}d ago`;
}

function defaultTitleFor(v) {
  if (v.label) return v.label;
  if (v.kind === "agent") return `${v.by} update`;
  if (v.kind === "restore") return "Restored version";
  return "Auto-saved";
}

// =============================================================================================
// Top Floating Preview Banner (shown over the canvas when viewing an older snapshot)

export function VersionPreviewBanner() {
  const b = useBoard(CANVAS_ONLY);
  const pv = b.versionPreview;
  if (!pv) return null;
  const e = pv.entry;
  const [busy, setBusy] = useState(false);

  const copySelected = () => {
    document.execCommand("copy");
    toast({ kind: "ok", icon: "copy", title: "Copied from version", text: "Click Done, then press ⌘V to paste onto the current board.", timeout: 3600 });
  };

  return html`<div class="bd-ver-banner" role="status" data-ver-preview=${e.id}>
    <span class="bd-vb-dot"></span>
    <span class="bd-vb-title"><b>${defaultTitleFor(e)}</b> · ${clockTime(e.createdAt)}</span>
    <span class="bd-dock-sep"></span>
    ${b.sel.length > 0 && html`<button class="bd-vb-btn" title="Copy selected layers to paste into Current (⌘C)" onClick=${copySelected}><${Icon} n="copy" s=${13} />Copy</button>`}
    <button class="bd-vb-btn" disabled=${busy} title="Open this version as a new board" onClick=${async () => {
      setBusy(true);
      await duplicateSavedVersion(e.id);
      setBusy(false);
    }}><${Icon} n="duplicate" s=${13} />Duplicate</button>
    <button class="btn primary sm bd-vb-restore" data-ver-restore="1" disabled=${busy} onClick=${async () => {
      setBusy(true);
      await restoreSavedVersion(e.id);
      setBusy(false);
    }}>Restore</button>
    <button class="bd-vb-btn" data-ver-exit="1" title="Return to current version (Esc)" onClick=${() => exitVersionPreview()}>Done</button>
  </div>`;
}

// =============================================================================================
// Right Panel: Version History Timeline

export function VersionHistoryPanel() {
  const b = useBoard(CANVAS_ONLY);
  const [versions, setVersions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [editLabel, setEditLabel] = useState("");
  const [editNote, setEditNote] = useState("");
  const [showAuto, setShowAuto] = useState(true);
  const titleRef = useRef(null);

  const liveRev = b.versionPreview ? b.versionPreview.liveBoard.rev : b.board?.rev ?? 0;

  const refresh = async () => {
    if (!B.id) return;
    try {
      const res = await api(`/api/board/versions?id=${encodeURIComponent(B.id)}`);
      setVersions(res.versions ?? []);
    } catch {
      // Quietly keep existing list
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setLoading(true);
    refresh();
  }, [b.id, liveRev]);

  useEffect(() => {
    if (b.historySaving) {
      setTimeout(() => titleRef.current?.focus(), 20);
    }
  }, [b.historySaving]);

  const saveCheckpoint = async (ev) => {
    ev?.preventDefault();
    if (!B.id || saving) return;
    setSaving(true);
    try {
      if (B.versionPreview) exitVersionPreview({ keepPanel: true });
      const res = await api("/api/board/versions/save", {
        id: B.id,
        label: title.trim() || `Checkpoint ${versions.filter((v) => v.kind === "manual").length + 1}`,
        note: note.trim() || undefined,
        kind: "manual",
      });
      setVersions(res.versions ?? []);
      setTitle("");
      setNote("");
      bset({ historySaving: false });
      toast({ kind: "ok", icon: "history", title: "Saved to version history", timeout: 2400 });
    } catch (e) {
      fail(e, "Couldn't save checkpoint");
    } finally {
      setSaving(false);
    }
  };

  const commitRename = async (vid) => {
    if (!B.id) return;
    try {
      const res = await api("/api/board/versions/update", { id: B.id, version: vid, label: editLabel, note: editNote });
      setVersions(res.versions ?? []);
      if (B.versionPreview?.entry.id === vid && res.entry) {
        bset({ versionPreview: { ...B.versionPreview, entry: res.entry } });
      }
      setEditingId(null);
    } catch (e) {
      fail(e, "Couldn't rename version");
    }
  };

  const removeVersion = async (vid) => {
    if (!B.id) return;
    try {
      const res = await api("/api/board/versions/delete", { id: B.id, version: vid });
      setVersions(res.versions ?? []);
      if (B.versionPreview?.entry.id === vid) exitVersionPreview({ keepPanel: true });
    } catch (e) {
      fail(e, "Couldn't delete version");
    }
  };

  const togglePublish = async (v) => {
    if (!B.id) return;
    try {
      const next = !v.published;
      await api("/api/board/versions/publish", { id: B.id, version: v.id, published: next });
      await refresh();
      toast({
        kind: "ok",
        icon: "globe",
        title: next ? "Published for link viewers" : "Unpublished version",
        text: next ? "Signed-in viewers can now switch to this milestone." : undefined,
        timeout: 3000,
      });
    } catch (e) {
      if (/Pro|Team|upgrade/i.test(e?.message || "")) {
        set({ modal: { kind: "upgrade", plan: "pro" } });
      } else {
        fail(e, "Couldn't update published status");
      }
    }
  };

  const openRowMenu = (ev, v) => {
    ev.stopPropagation();
    const r = ev.currentTarget.getBoundingClientRect();
    openMenu(r.right, r.bottom + 4, [
      ...(B.live
        ? [{ label: v.published ? "Unpublish from link viewers" : "Publish for link viewers", icon: "globe", run: () => togglePublish(v) }]
        : []),
      { label: "Restore this version", icon: "history", run: async () => { const next = await restoreSavedVersion(v.id); if (next) setVersions(next); } },
      { label: "Duplicate as new board", icon: "duplicate", run: () => duplicateSavedVersion(v.id) },
      {
        label: v.kind === "auto" ? "Name this version…" : "Edit name & note…",
        icon: "text",
        run: () => {
          setEditingId(v.id);
          setEditLabel(v.label ?? "");
          setEditNote(v.note ?? "");
        },
      },
      "-",
      { label: "Delete version", icon: "trash", danger: true, run: () => removeVersion(v.id) },
    ]);
  };

  const visible = showAuto ? versions : versions.filter((v) => v.kind !== "auto");
  const autoCount = versions.filter((v) => v.kind === "auto").length;
  const groups = [];
  for (const v of visible) {
    const day = dayGroupLabel(v.createdAt);
    let g = groups[groups.length - 1];
    if (!g || g.day !== day) groups.push((g = { day, items: [] }));
    g.items.push(v);
  }

  return html`<div class="bd-vh">
    <div class="panel-head bd-vh-head">
      <span class="ico"><${Icon} n="history" s=${14} /></span>
      <h2>Version history</h2>
      <span class="spacer"></span>
      <button class="icon-btn sm ${b.historySaving ? "on" : ""}" data-vh-add="1" title="Save named checkpoint (⇧⌘S)" onClick=${() => bset({ historySaving: !b.historySaving })}><${Icon} n="plus" s=${14} /></button>
      <button class="icon-btn sm" data-vh-close="1" title="Close version history (⌥⌘H)" onClick=${() => exitVersionPreview({ keepPanel: false })}><${Icon} n="x" s=${14} /></button>
    </div>

    ${b.historySaving && html`<form class="bd-vh-form" onSubmit=${saveCheckpoint}>
      <input ref=${titleRef} class="input" data-vh-title="1" placeholder="Checkpoint name…" value=${title} spellcheck=${false}
        onInput=${(e) => setTitle(e.target.value)}
        onKeyDown=${(e) => (e.stopPropagation(), e.key === "Escape" && bset({ historySaving: false }))} />
      <textarea class="textarea" data-vh-note="1" rows="2" placeholder="Description (optional)" value=${note}
        onInput=${(e) => setNote(e.target.value)}
        onKeyDown=${(e) => {
          e.stopPropagation();
          if (e.key === "Escape") bset({ historySaving: false });
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) saveCheckpoint(e);
        }}></textarea>
      <div class="bd-vh-form-acts">
        <button type="button" class="btn sm" onClick=${() => bset({ historySaving: false })}>Cancel</button>
        <button type="submit" class="btn primary sm" data-vh-save="1" disabled=${saving}>${saving ? "Saving…" : "Save"}</button>
      </div>
    </form>`}

    <div class="bd-vh-body">
      <button class="bd-vh-row current ${!b.versionPreview ? "on" : ""}" data-vh-current="1" onClick=${() => exitVersionPreview({ keepPanel: true })}>
        <span class="bd-vh-mark live"><i></i></span>
        <span class="bd-vh-main">
          <b>Current version</b>
          <small>Live · rev ${liveRev}</small>
        </span>
      </button>

      ${autoCount > 0 && html`<div class="bd-vh-filter">
        <span>${versions.length} saved</span>
        <button class="bd-vh-toggle" onClick=${() => setShowAuto(!showAuto)}>${showAuto ? "Hide auto-saves" : `Show ${autoCount} auto-save${autoCount === 1 ? "" : "s"}`}</button>
      </div>`}

      ${loading && !versions.length
        ? html`<div class="bd-vh-empty">Loading history…</div>`
        : !visible.length
          ? html`<div class="bd-vh-empty">
              <b>No saved versions yet</b>
              <span>Save a checkpoint before big changes, or let agent runs and auto-saves build your timeline.</span>
              <button class="btn sm" onClick=${() => bset({ historySaving: true })}><${Icon} n="plus" s=${13} />Save checkpoint</button>
            </div>`
          : groups.map((g) => html`<div key=${g.day} class="bd-vh-group">
              <div class="bd-vh-day">${g.day}</div>
              ${g.items.map((v) => {
                const active = b.versionPreview?.entry.id === v.id;
                if (editingId === v.id) {
                  return html`<div key=${v.id} class="bd-vh-edit">
                    <input class="input" value=${editLabel} placeholder="Version name" autoFocus
                      onInput=${(e) => setEditLabel(e.target.value)}
                      onKeyDown=${(e) => (e.stopPropagation(), e.key === "Enter" && commitRename(v.id), e.key === "Escape" && setEditingId(null))} />
                    <textarea class="textarea" rows="2" value=${editNote} placeholder="Note (optional)"
                      onInput=${(e) => setEditNote(e.target.value)}
                      onKeyDown=${(e) => (e.stopPropagation(), e.key === "Escape" && setEditingId(null))}></textarea>
                    <div class="bd-vh-form-acts">
                      <button class="btn sm" onClick=${() => setEditingId(null)}>Cancel</button>
                      <button class="btn primary sm" onClick=${() => commitRename(v.id)}>Save</button>
                    </div>
                  </div>`;
                }
                return html`<div key=${v.id} class="bd-vh-row ${v.kind} ${active ? "on" : ""}" data-vh-item=${v.id} onClick=${() => previewVersion(v.id)}>
                  <span class="bd-vh-mark ${v.kind}">
                    ${v.kind === "agent" && v.agent
                      ? html`<${AgentLogo} id=${logoFor(v.agent, v.by)} s=${13} />`
                      : v.kind === "restore"
                        ? html`<${Icon} n="undo" s=${11} />`
                        : html`<i></i>`}
                  </span>
                  <span class="bd-vh-main">
                    <b>${defaultTitleFor(v)}${v.published && html`<span class="bd-vh-pub">Published</span>`}</b>
                    ${v.note && html`<p>${v.note}</p>`}
                    <small>${v.by} · ${clockTime(v.createdAt)} · ${relativeTime(v.createdAt)}</small>
                  </span>
                  <button class="icon-btn sm bd-vh-more" title="Version actions" aria-label="Version actions" onClick=${(ev) => openRowMenu(ev, v)}><${Icon} n="dots" s=${13} /></button>
                </div>`;
              })}
            </div>`)}
    </div>
  </div>`;
}
