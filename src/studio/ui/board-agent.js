// The Agent tab of a board's right panel: chat with Claude Code, Codex, opencode or Antigravity,
// on the person's own subscription, about this board. The agent works on the canvas through
// Screenshotter's tools while the chat shows what it did, in a few words, and its answer.
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { html, Popover } from "./controls.js";
import { Icon } from "./icons.js";
import { AgentLogo } from "./agent-logos.js";
import { B, bset, currentPage, node, openBoard, useBoard } from "./board-state.js";
import { api, fail, notifyDesktop, toast, when } from "./store.js";
import { layerIcon } from "./board.js";
import { THIS_COMPUTER } from "./platform.js";

// ---------------------------------------------------------------------------------------------
// State: the agents on this Mac, the board's chats, the chat open, kept outside the panel so a
// chat keeps running (and showing) when the panel closes.

const A = { agents: null, pick: null, chats: [], thread: null, open: null, view: "chat", listeners: new Set() };
const emit = () => A.listeners.forEach((l) => l());
function useAgent() {
  const [, force] = useState(0);
  useEffect(() => {
    const l = () => force((n) => n + 1);
    A.listeners.add(l);
    return () => A.listeners.delete(l);
  }, []);
  return A;
}
const remembered = (k) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const remember = (k, v) => {
  try {
    v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v);
  } catch {}
};

/** Which agent a new chat starts with. */
export function pickAgent(id) {
  A.pick = id;
  remember("agent:pick", id);
  emit();
}
export const pickedAgent = () => A.pick;

export async function loadAgents() {
  if (A.agents) return A.agents;
  const r = await api("/api/agents").catch(() => ({ agents: [] }));
  A.agents = r.agents;
  const saved = remembered("agent:pick");
  A.pick = r.agents.find((a) => a.id === saved)?.id ?? r.agents[0]?.id ?? null;
  emit();
  return A.agents;
}
export const agentLabel = (id) => A.agents?.find((a) => a.id === id)?.label ?? { claude: "Claude Code", codex: "Codex", opencode: "opencode", agy: "Antigravity" }[id] ?? id;

let poll = 0;
let watchPoll = 0;
const watchingChats = new Set();

/** Open the Agent panel directly to a specific chat (used by toast & desktop notification clicks). */
export async function showChat(id, boardId) {
  if (boardId && B.id !== boardId) await openBoard(boardId);
  bset({ rightTab: "agent" });
  if (id) openChat(id);
}

function summarizeReply(t) {
  const last = t?.messages?.[t.messages.length - 1];
  if (!last || last.role !== "agent") return "";
  if (last.status === "error") return last.error || "The agent stopped.";
  const lastTool = last.parts.map((p) => p.kind).lastIndexOf("tool");
  const tail = last.parts.slice(lastTool + 1).filter((p) => p.kind === "text" && p.text.trim());
  return tail.map((p) => p.text.trim()).join(" ").replace(/\s+/g, " ").slice(0, 110);
}

function notifyAgentDone(t) {
  const last = t?.messages?.[t.messages.length - 1];
  if (!last || last.role !== "agent" || last.status === "working" || last.status === "stopped") return;
  const focused = document.hasFocus() && document.visibilityState === "visible";
  const lookingAtIt = focused && B.rightTab === "agent" && A.view === "chat" && A.open === t.id;
  if (lookingAtIt) return;
  const who = agentLabel(t.agent);
  const failed = last.status === "error";
  const title = failed ? `${who} stopped` : `${who} finished`;
  const body = summarizeReply(t) || t.title || "";
  toast({
    kind: failed ? "err" : "ok",
    icon: failed ? "alert" : "spark",
    title,
    text: body,
    timeout: failed ? 8000 : 6500,
    actions: [{ label: "View", run: () => showChat(t.id, t.board) }],
  });
  notifyDesktop({ title, body, action: { kind: "chat", id: t.id, board: t.board } });
}

function pollWatching() {
  clearTimeout(watchPoll);
  if (!watchingChats.size) return;
  const ids = [...watchingChats];
  Promise.all(
    ids.map((id) =>
      api(`/api/chat?id=${id}`)
        .then((t) => {
          if (A.open === id && (!A.thread || A.thread.rev !== t.rev || A.thread.id !== t.id)) {
            A.thread = t;
            emit();
          }
          if (!working(t)) {
            watchingChats.delete(id);
            notifyAgentDone(t);
            refreshChats();
          }
        })
        .catch(() => watchingChats.delete(id)),
    ),
  ).finally(() => {
    if (watchingChats.size) watchPoll = setTimeout(pollWatching, 1200);
  });
}

function watchChat(id) {
  if (!id) return;
  watchingChats.add(id);
  clearTimeout(watchPoll);
  watchPoll = setTimeout(pollWatching, 1200);
}

/** Follow the open chat: quickly while the agent works, and stop when it's done. */
function follow() {
  clearTimeout(poll);
  const id = A.open;
  if (!id) return;
  api(`/api/chat?id=${id}`)
    .then((t) => {
      if (A.open !== id) return;
      const wasWorking = watchingChats.has(id) || (A.thread?.id === id && working(A.thread));
      const firstLoad = !A.thread || A.thread.id !== t.id;
      if (firstLoad || A.thread.rev !== t.rev) {
        A.thread = t;
        // Keep the composer pointed at the agent that owns this thread when opening it,
        // so follow-up messages resume cleanly unless the person explicitly switches agents.
        if (firstLoad && t.agent && (!A.agents || A.agents.some((x) => x.id === t.agent))) {
          A.pick = t.agent;
          remember("agent:pick", t.agent);
        }
        emit();
      }
      if (working(t)) {
        watchChat(id);
        poll = setTimeout(follow, 350);
      } else {
        if (wasWorking) {
          watchingChats.delete(id);
          notifyAgentDone(t);
        }
        refreshChats();
      }
    })
    .catch(() => {
      if (A.open === id) poll = setTimeout(follow, 1800);
    });
}
const working = (t) => {
  const last = t?.messages?.[t.messages.length - 1];
  return last?.role === "agent" && last.status === "working";
};
export const agentWorking = () => working(A.thread) || A.chats.some((c) => c.working);
/** On the Agent tab: a dot while the agent works. */
export function AgentDot() {
  const a = useAgent();
  return working(a.thread) || a.chats.some((c) => c.working) ? html`<i class="ag-dot"></i>` : null;
}

async function refreshChats() {
  if (!B.id) return;
  const board = B.id;
  const r = await api(`/api/chats?board=${encodeURIComponent(board)}`).catch(() => ({ chats: [] }));
  if (B.id !== board) return;
  A.chats = r.chats;
  emit();
}

/** Open a chat (or none, for a new one) on this board. */
function openChat(id) {
  clearTimeout(poll);
  A.view = "chat";
  A.open = id;
  A.thread = id && A.thread?.id === id ? A.thread : null;
  remember(`chat:${B.id}`, id);
  if (id) {
    const listed = A.chats.find((c) => c.id === id);
    if (listed?.agent && (!A.agents || A.agents.some((x) => x.id === listed.agent))) {
      A.pick = listed.agent;
      remember("agent:pick", listed.agent);
    }
  }
  emit();
  if (id) follow();
  else setTimeout(() => composerEl?.focus(), 0);
}

/** Delete a chat from this board (stopping it first if it's still running). */
async function deleteChat(id) {
  if (!id) return;
  watchingChats.delete(id);
  const wasOpen = A.open === id;
  A.chats = A.chats.filter((c) => c.id !== id);
  if (wasOpen) {
    clearTimeout(poll);
    A.open = null;
    A.thread = null;
    remember(`chat:${B.id}`, null);
  }
  emit();
  try {
    await api("/api/chat/delete", { id });
  } catch (e) {
    fail(e, "Couldn't delete chat");
  }
  refreshChats();
}

/** When a board opens: its chats, and the one that was open last time. */
export function boardOpened(boardId) {
  clearTimeout(poll);
  A.chats = [];
  A.thread = null;
  A.open = null;
  A.view = "chat";
  loadAgents();
  refreshChats().then(() => {
    if (B.id !== boardId) return;
    const last = remembered(`chat:${boardId}`);
    if (last && A.chats.some((c) => c.id === last)) openChat(last);
    else emit();
  });
}

async function sendMessage(text, opts = {}) {
  const agent = opts.agent || A.pick;
  if (!agent) return null;
  try {
    const t = await api("/api/chat/send", {
      thread: opts.newThread ? undefined : (A.open ?? undefined),
      board: B.id,
      agent,
      text,
      page: B.page,
      selection: opts.selection ?? B.sel,
    });
    A.view = "chat";
    A.open = t.id;
    A.thread = t;
    remember(`chat:${B.id}`, t.id);
    watchChat(t.id);
    emit();
    follow();
    refreshChats();
    return t;
  } catch (e) {
    fail(e, "Couldn't send it");
    return null;
  }
}

/** Send an on-canvas selection prompt directly to a built-in CLI agent (returns the started thread). */
export async function sendQuickPrompt(text, { agent, selection } = {}) {
  await loadAgents();
  const chosen = agent || A.pick || A.agents?.[0]?.id;
  if (!chosen) return null;
  return sendMessage(text, { agent: chosen, selection });
}

/** Current live thread status (used by on-canvas AI status badges). */
export function useAgentThreads() {
  const a = useAgent();
  return { agents: a.agents, pick: a.pick, thread: a.thread, chats: a.chats, isWorking: working };
}

// ---------------------------------------------------------------------------------------------
// The panel

export function AgentPanel() {
  const a = useAgent();
  useBoard(["hover", "guides", "drop", "words", "view"]);
  useEffect(() => {
    loadAgents();
    if (A.open && !A.thread) follow();
  }, []);
  if (a.agents && !a.agents.length) return html`<${NoAgents} />`;
  const t = a.thread;
  return html`<div class="ag">
    <${ChatHead} />
    ${a.view === "list" ? html`<${ChatsView} />` : t && t.messages.length ? html`<${Thread} t=${t} />` : html`<${Starts} />`}
    <${Composer} />
  </div>`;
}

function ChatHead() {
  const a = useAgent();
  const inList = a.view === "list";
  const title = inList ? "Chats" : (a.thread?.title ?? (a.open ? "…" : "New chat"));
  const toggleList = () => {
    A.view = inList ? "chat" : "list";
    emit();
    if (!inList) refreshChats();
  };
  return html`<div class="ag-head">
    <button class=${`ag-chats ${inList ? "on" : ""}`} title=${inList ? "Back to chat" : "Chats"} onClick=${toggleList}>
      ${inList
        ? html`<${Icon} n="left" s=${12} w=${2.2} />`
        : a.open && a.thread?.agent
          ? html`<${AgentLogo} id=${a.thread.agent} s=${12} />`
          : html`<${Icon} n="history" s=${12} />`}
      <span class="ag-title">${title}</span>
      ${!inList && a.chats.length > 0 && html`<span class="ag-count">${a.chats.length}</span>`}
      ${!inList && html`<${Icon} n="down" s=${10} w=${2} />`}
    </button>
    ${!inList && a.open && html`<button class="icon-btn sm ag-del" title="Delete chat" onClick=${() => deleteChat(a.open)}><${Icon} n="trash" s=${13} /></button>`}
    <button class="icon-btn sm ag-new" title="New chat" disabled=${!a.open && !inList} onClick=${() => openChat(null)}><${Icon} n="plus" s=${14} /></button>
  </div>`;
}

/** The Chats list inside the panel: reopen or delete any chat, or start a new one. */
function ChatsView() {
  const a = useAgent();
  return html`<div class="ag-list">
    <div class="ag-sec grow">
      <div class="ag-sec-head">
        <span>Chats${a.chats.length ? ` (${a.chats.length})` : ""}</span>
        <button class="ag-sec-btn" onClick=${() => openChat(null)}><${Icon} n="plus" s=${11} w=${2.2} />New chat</button>
      </div>
      ${a.chats.length
        ? html`<div class="ag-clist">
            ${a.chats.map(
              (c) => html`<div key=${c.id} class=${`ag-crow ${c.id === a.open ? "on" : ""}`}>
                <button class="ag-crow-main" onClick=${() => openChat(c.id)}>
                  <span class="ag-crow-ico"><${AgentLogo} id=${c.agent} s=${13} />${c.working && html`<i class="ag-dot"></i>`}</span>
                  <span class="ag-crow-body">
                    <b>${c.title}</b>
                    <small>${agentLabel(c.agent)} · ${c.working ? "Working…" : c.status === "error" ? "Stopped" : when(c.updatedAt)}</small>
                  </span>
                </button>
                <button class="icon-btn xs ag-row-del" title="Delete chat" aria-label=${`Delete ${c.title}`} onClick=${(e) => (e.stopPropagation(), deleteChat(c.id))}><${Icon} n="trash" s=${12} /></button>
              </div>`,
            )}
          </div>`
        : html`<div class="ag-empty">No chats on this board yet. Ask anything below to start one.</div>`}
    </div>
  </div>`;
}

/** An empty chat: a few things to ask, from what's on the board. */
function ideasNow() {
  const page = currentPage();
  const first = page?.children.map((id) => node(id)).find((n) => n && !n.hidden);
  const sel = B.sel.length === 1 ? node(B.sel[0]) : null;
  const q = (n) => `“${n.name}”`;
  const short = (n) => (n.name.length > 26 ? `${n.name.slice(0, 24).trimEnd()}…` : n.name);
  const narrow = first && parseFloat(first.style?.width) < 600;
  // Each: what the row says, and the whole request it puts in the field (which names the layer).
  const ideas = sel
    ? [["Make it feel more premium", `Make ${q(sel)} feel more premium`], ["Three variations, side by side", `Three variations of ${q(sel)}, side by side`], ["Tighten the spacing and type", `Tighten the spacing and type in ${q(sel)}`]]
    : first
      ? [[narrow ? "Make a desktop version" : "Make a phone version", `Make a ${narrow ? "desktop" : "phone"} version of ${q(first)}`], ["Try three colour directions", `Try three colour directions for ${q(first)}`], ["Tighten the spacing and type", `Tighten the spacing and type on ${q(first)}`]]
      : [["A sign-up screen for an iPhone app", "Design a sign-up screen for an iPhone app"], ["A pricing page with three plans", "A pricing page with three plans"], ["A settings screen, light and dark", "A settings screen, light and dark"]];
  const about = sel ? `It works on “${short(sel)}”, the layer you have selected.` : first ? `Select a layer to change just that, or ask about “${short(first)}”.` : "Describe a screen and it lands here as layers you can change.";
  return { ideas: ideas.map(([label, ask]) => ({ label, ask })), about };
}

/** An empty chat: who you're talking to, recent chats, and a few things to ask. */
function Starts() {
  const a = useAgent();
  const { ideas, about } = ideasNow();
  const recent = a.chats.slice(0, 3);
  return html`<div class="ag-starts">
    <div class="ag-hello">
      <i>${a.pick ? html`<${AgentLogo} id=${a.pick} s=${20} />` : html`<${Icon} n="spark" s=${18} />`}</i>
      <b>Design with ${a.pick ? agentLabel(a.pick) : "an agent"}</b>
      <span>${about}</span>
    </div>
    ${recent.length > 0 &&
    html`<div class="ag-recent">
      <div class="ag-sec-head">
        <span>Recent chats</span>
        ${a.chats.length > 3 && html`<button class="ag-sec-btn" onClick=${() => ((A.view = "list"), emit())}>All (${a.chats.length})</button>`}
      </div>
      <div class="ag-clist">
        ${recent.map(
          (c) => html`<div key=${c.id} class="ag-crow">
            <button class="ag-crow-main" onClick=${() => openChat(c.id)}>
              <span class="ag-crow-ico"><${AgentLogo} id=${c.agent} s=${12} />${c.working && html`<i class="ag-dot"></i>`}</span>
              <span class="ag-crow-body">
                <b>${c.title}</b>
                <small>${agentLabel(c.agent)} · ${c.working ? "Working…" : when(c.updatedAt)}</small>
              </span>
            </button>
            <button class="icon-btn xs ag-row-del" title="Delete chat" aria-label=${`Delete ${c.title}`} onClick=${(e) => (e.stopPropagation(), deleteChat(c.id))}><${Icon} n="trash" s=${11} /></button>
          </div>`,
        )}
      </div>
    </div>`}
    <div class="ag-ideas">${ideas.map((t) => html`<button class="ag-idea" key=${t.label} title=${t.ask} onClick=${() => fillComposer(t.ask)}><${Icon} n="spark" s=${12} /><span>${t.label}</span></button>`)}</div>
  </div>`;
}

let composerEl = null;
function fillComposer(text) {
  if (!composerEl) return;
  composerEl.value = text;
  composerEl.dispatchEvent(new Event("input", { bubbles: true }));
  composerEl.focus();
}

function Thread({ t }) {
  const box = useRef();
  const stick = useRef(true);
  // Follow the newest words, unless the person scrolled up to read.
  useLayoutEffect(() => {
    const el = box.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  });
  return html`<div class="ag-thread" ref=${box} onScroll=${(e) => (stick.current = e.target.scrollHeight - e.target.scrollTop - e.target.clientHeight < 40)}>
    ${t.messages.map((m, i) =>
      m.role === "user"
        ? html`<div class="ag-you" key=${m.id}>${m.text}</div>`
        : html`<${Reply} key=${m.id} m=${m} last=${i === t.messages.length - 1} onRetry=${() => sendMessage([...t.messages].reverse().find((x) => x.role === "user")?.text ?? "")} />`,
    )}
  </div>`;
}

const secs = (a, b) => {
  const s = Math.max(1, Math.round((new Date(b ?? Date.now()) - new Date(a)) / 1000));
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`;
};

/** A step's icon, from the tool it used. */
const STEP_ICON = { board_read: "eye", board_components: "component", board_screenshot: "camera", board_write_html: "plus", board_edit: "sliders", board_page: "plus", board_tokens: "sliders", board_generate_image: "wand", board_done: "check", board_export: "export", board_import_website: "globe", board_import_figma: "frame", board_list: "grid", board_create: "plus", board_comment: "comment", board_comments: "comment", shell: "code", bash: "code", run_command: "code", read: "eye", read_file: "eye", web_search: "globe", search_web: "globe" };
const stepIcon = (name = "") => STEP_ICON[name.replace(/^(?:mcp__(?:screenshotter|glassine_canvas)__|mcp_(?:screenshotter|glassine_canvas)_|(?:screenshotter|glassine_canvas)[_.:]+)/i, "")] ?? "dots";

/** An agent's words with the little formatting they use: paragraphs, lists, **bold** and `code`. */
function Prose({ text }) {
  const inline = (t, k) =>
    t.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((bit, i) =>
      bit.startsWith("**") && bit.endsWith("**") ? html`<b key=${`${k}${i}`}>${bit.slice(2, -2)}</b>` : bit.startsWith("`") && bit.endsWith("`") ? html`<code key=${`${k}${i}`}>${bit.slice(1, -1)}</code>` : bit,
    );
  const blocks = text.trim().split(/\n{2,}/);
  return html`<div class="ag-answer">${blocks.map((b, i) => {
    const lines = b.split("\n");
    if (lines.every((l) => /^\s*([-*•]|\d+[.)])\s+/.test(l))) return html`<ul key=${i}>${lines.map((l, j) => html`<li key=${j}>${inline(l.replace(/^\s*([-*•]|\d+[.)])\s+/, ""), `${i}-${j}-`)}</li>`)}</ul>`;
    return html`<p key=${i}>${lines.map((l, j) => html`${j ? html`<br />` : ""}${inline(l.replace(/^#+\s*/, ""), `${i}-${j}-`)}`)}</p>`;
  })}</div>`;
}

/** An agent's reply: who it is, what it did (folded once it's done), and what it says. */
function Reply({ m, last, onRetry }) {
  const [open, setOpen] = useState(false);
  const live = m.status === "working";
  // The answer is the last words after its last step; everything before is how it got there.
  const lastTool = m.parts.map((p) => p.kind).lastIndexOf("tool");
  const tail = m.parts.slice(lastTool + 1).filter((p) => p.kind === "text" && p.text.trim());
  const answer = live ? null : tail.map((p) => p.text.trim()).join("\n\n");
  const steps = live ? m.parts : m.parts.slice(0, lastTool + 1);
  const toolCount = steps.filter((p) => p.kind === "tool").length;
  const [, tick] = useState(0);
  useEffect(() => {
    if (!live) return;
    const i = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(i);
  }, [live]);
  const shown = live ? steps.slice(-6) : steps;
  // The steps that changed the board, not the ones that only looked at it.
  const changes = steps.filter((p) => p.kind === "tool" && /write_html|board_edit|board_page|board_tokens|board_generate_image|import|board_create/.test(p.name ?? ""));
  const [copied, setCopied] = useState(false);
  const copy = () => navigator.clipboard.writeText(answer ?? "").then(() => (setCopied(true), setTimeout(() => setCopied(false), 1400)));
  return html`<div class="ag-reply">
    <div class="ag-who"><${AgentLogo} id=${m.agent} s=${12} /><span>${agentLabel(m.agent)}</span></div>
    ${(live || steps.length > 0) &&
    html`<button class="ag-worked ${live ? "live" : ""}" onClick=${() => !live && setOpen(!open)} disabled=${live}>
      ${live ? html`<span class="ag-live"></span><span class="ag-shimmer">Working</span><span>· ${secs(m.startedAt)}</span>` : html`Worked for ${secs(m.startedAt, m.endedAt)}${toolCount ? ` · ${toolCount} step${toolCount === 1 ? "" : "s"}` : ""}<${Icon} n=${open ? "down" : "right"} s=${11} w=${2.2} />`}
    </button>`}
    ${(live || open) &&
    shown.length > 0 &&
    html`<div class="ag-steps">
      ${shown.map((p) => (p.kind === "tool" ? html`<span class="ag-step" key=${p.id}><${Icon} n=${stepIcon(p.name)} s=${12} />${p.label}</span>` : p.text.trim() && html`<span class="ag-note" key=${p.id}>${p.text.trim()}</span>`))}
    </div>`}
    ${!live && changes.length > 0 &&
    html`<div class="ag-card">
      ${changes.slice(0, 4).map((p) => html`<span class="ag-change" key=${p.id}><${Icon} n=${stepIcon(p.name)} s=${12} /><span class="ellipsis">${p.label}</span></span>`)}
      <div class="ag-card-foot"><span>${changes.length} change${changes.length === 1 ? "" : "s"}${changes.length > 4 ? `, ${changes.length - 4} more in the steps` : ""}</span><button class="ag-undo" title="Undo the last change (⌘Z)" onClick=${() => window.studio?.command("undo")}><${Icon} n="undo" s=${11} />Undo</button></div>
    </div>`}
    ${answer && html`<${Prose} text=${answer} />`}
    ${m.status === "error" && html`<div class="ag-error">${m.error ?? "The agent stopped."}</div>`}
    ${m.status === "stopped" && html`<div class="ag-stopped">Stopped.</div>`}
    ${last &&
    !live &&
    html`<div class=${`ag-actions ${m.status === "error" || m.status === "stopped" ? "show" : ""}`}>
      ${answer && html`<button class="icon-btn sm" title=${copied ? "Copied" : "Copy"} onClick=${copy}><${Icon} n=${copied ? "check" : "copy"} s=${13} /></button>`}
      <button class="icon-btn sm" title="Try again" onClick=${onRetry}><${Icon} n="refresh" s=${13} /></button>
    </div>`}
    ${last && !live && m.status !== "error" &&
    html`<div class="ag-next">${ideasNow().ideas.map((t) => html`<button class="ag-chip" key=${t.label} title=${t.ask} onClick=${() => fillComposer(t.ask)}>${t.label}</button>`)}</div>`}
  </div>`;
}

function Composer() {
  const a = useAgent();
  const [text, setText] = useState(() => remembered(`chat:draft:${B.id}`) ?? "");
  const [busy, setBusy] = useState(false);
  const [picking, setPicking] = useState(false);
  const field = useRef();
  const pickBtn = useRef();
  const run = working(a.thread);
  useEffect(() => {
    composerEl = field.current;
    return () => (composerEl = null);
  }, []);
  const grow = () => {
    const el = field.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(180, el.scrollHeight)}px`;
  };
  useLayoutEffect(grow, [text]);
  const go = async () => {
    const t = text.trim();
    if (!t || busy || run || !a.pick) return;
    setBusy(true);
    const ok = await sendMessage(t);
    setBusy(false);
    if (ok) {
      setText("");
      remember(`chat:draft:${B.id}`, null);
    }
  };
  const stopIt = () => api("/api/chat/stop", { id: A.open }).then(() => setTimeout(follow, 300)).catch((e) => fail(e, "Couldn't stop it"));
  return html`<div class="ag-composer">
    <textarea ref=${field} rows="1" placeholder=${a.thread?.messages.length ? "Ask for a change" : "What should we design?"} value=${text} spellcheck=${true}
      onInput=${(e) => {
        setText(e.target.value);
        remember(`chat:draft:${B.id}`, e.target.value || null);
      }}
      onKeyDown=${(e) => {
        e.stopPropagation();
        if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
          e.preventDefault();
          go();
        }
      }}></textarea>
    <div class="ag-row">
      <button class="ag-pick" ref=${pickBtn} disabled=${!a.agents?.length} onClick=${() => setPicking(!picking)} title="Which agent">
        ${a.pick && html`<${AgentLogo} id=${a.pick} s=${12} />`}<span>${a.pick ? agentLabel(a.pick) : "…"}</span><${Icon} n="down" s=${10} w=${2.2} />
      </button>
      ${B.sel.length > 0 && html`<span class="ag-ctx" title="The agent is told what you have selected"><${Icon} n=${B.sel.length === 1 && node(B.sel[0]) ? layerIcon(node(B.sel[0])) : "layers"} s=${11} /><span>${B.sel.length === 1 ? (node(B.sel[0])?.name ?? "Layer") : `${B.sel.length} layers`}</span></span>`}
      <span class="grow"></span>
      ${run
        ? html`<button class="ag-send stop" title="Stop" onClick=${stopIt}><i></i></button>`
        : html`<button class="ag-send" title="Send (Enter)" disabled=${!text.trim() || busy || !a.pick} onClick=${go}><${Icon} n="up" s=${14} w=${2.4} /></button>`}
    </div>
    ${picking &&
    html`<${Popover} anchor=${pickBtn.current} onClose=${() => setPicking(false)} width=${220} align="start">
      <div class="bd-menu">
        ${a.agents.map(
          (x) => html`<button class="ctx-item" onClick=${() => {
            A.pick = x.id;
            remember("agent:pick", x.id);
            setPicking(false);
            emit();
          }}><span class="ctx-ico"><${AgentLogo} id=${x.id} s=${13} /></span><span class="ctx-label">${x.label}</span>${a.pick === x.id && html`<${Icon} n="check" s=${13} />`}</button>`,
        )}
      </div>
    <//>`}
  </div>`;
}

function NoAgents() {
  return html`<div class="ag ag-none">
    <b>No agents on ${THIS_COMPUTER} yet</b>
    <p>The Agent tab works with Claude Code, Codex, opencode or Antigravity, on your own subscription. Install one, sign in once in Terminal, then come back.</p>
    <div class="ag-links">
      ${[
        ["claude", "Claude Code", "https://claude.com/claude-code"],
        ["codex", "Codex", "https://developers.openai.com/codex/cli"],
        ["opencode", "opencode", "https://opencode.ai"],
        ["agy", "Antigravity", "https://antigravity.google"],
      ].map(([id, label, url]) => html`<a href=${url} target="_blank"><${AgentLogo} id=${id} s=${13} />${label}</a>`)}
    </div>
    <button class="btn sm" onClick=${() => ((A.agents = null), loadAgents())}>Look again</button>
  </div>`;
}
