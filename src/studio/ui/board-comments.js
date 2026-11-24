// Comments on a board: pins on the canvas, a thread by its pin, and the Comments tab. What the
// person writes waits on the board (pending) until they send it all from the bar at the bottom:
// then each agent gets one message with every comment for it, through Agentman (the Studio server
// sends it), rather than one at a time while it works on the last. Their answers come back with
// the board's polling, as their changes to the design do.
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { defaultRecipients, plainText, rootOf, subtree } from "./board-core.js";
import { B, bset, commentListeners, currentPage, loadComments, node } from "./board-state.js";
import { canvasEl, centerOn, screenBox, worldBox } from "./board-canvas.js";
import { Switch, html } from "./controls.js";
import { Icon } from "./icons.js";
import { openMenu } from "./menu.js";
import { S, api, fail, notifyDesktop, toast } from "./store.js";
import { Avatar } from "./avatars.js";
import { AgentLogo, logoFor } from "./agent-logos.js";

// ---------------------------------------------------------------------------------------------
// Who's who

const agents = () => {
  const sorted = Object.values(B.comments.agents ?? {}).sort((a, b) => b.lastAt.localeCompare(a.lastAt));
  // Built-in chats each register under chat:<id> with the same agent label (e.g. "Claude Code"):
  // keep the most recent one per (kind, name) so pickers don't show indistinguishable duplicates.
  const seenChat = new Set();
  return sorted.filter((a) => {
    if (!a.key?.startsWith("chat:")) return true;
    const sig = `${a.kind ?? ""}:${(a.name ?? "").toLowerCase()}`;
    if (seenChat.has(sig)) return false;
    seenChat.add(sig);
    return true;
  });
};
const agentName = (key, fallback) => B.comments.agents?.[key]?.name ?? live.others.find((o) => o.key === key)?.name ?? fallback ?? "An agent";
const KINDS = { claude: "Claude", codex: "Codex", "cursor-cli": "Cursor", opencode: "OpenCode", kiro: "Kiro", antigravity: "Antigravity", muse: "Muse", agent: "Agent" };
const kindName = (k) => KINDS[k] ?? k;
const authorOf = (m) => (m.by === "person" ? "You" : agentName(m.by, m.name));
const AgentMark = ({ a, s = 13 }) => html`<span class="bd-agent-ico"><${AgentLogo} id=${logoFor(a?.kind, a?.name, a?.key)} s=${s} /></span>`;
/** Who wrote it: your face, or the agent's mark. */
const Face = ({ m }) => (m.by === "person" ? html`<${Avatar} user=${S.cloud?.user ?? { id: "you" }} cls="av" />` : html`<span class="av agent"><${AgentLogo} id=${logoFor(m.by, agentName(m.by, m.name))} s=${11} /></span>`);

export function ago(iso) {
  const s = (Date.now() - Date.parse(iso)) / 1000;
  if (!Number.isFinite(s) || s < 45) return "now";
  if (s < 3600) return `${Math.round(s / 60)} min`;
  if (s < 86400) return `${Math.round(s / 3600)} h`;
  if (s < 86400 * 7) return `${Math.round(s / 86400)} d`;
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

/** What a comment is on, in a few words. */
function anchorLabel(a) {
  const name = (id) => node(id)?.name ?? a.names?.[id] ?? "A layer";
  if (a.layer) {
    const n = node(a.layer);
    if (n?.type === "text" && /^Text( \d+)?$/.test(n.name)) return plainText(n.text).slice(0, 40) || n.name;
    return name(a.layer);
  }
  return `Area of ${name(a.artboard)}`;
}

// ---------------------------------------------------------------------------------------------
// Where a pin goes: on the layer where it was clicked (or the top right of a region), on screen

function pinPoint(a) {
  if (a.layer) {
    const r = screenBox(a.layer) ?? screenBox(a.artboard);
    if (!r) return null;
    const at = node(a.layer) && a.at ? a.at : { x: 1, y: 0 };
    return { x: r.x + r.width * at.x, y: r.y + r.height * at.y };
  }
  const box = regionBox(a);
  return box && { x: box.x + box.width, y: box.y };
}

function regionBox(a) {
  if (!a.rect) return a.layer ? screenBox(a.layer) : null;
  const ab = screenBox(a.artboard);
  if (!ab) return null;
  const z = B.view.z;
  return { x: ab.x + a.rect.x * z, y: ab.y + a.rect.y * z, width: a.rect.width * z, height: a.rect.height * z };
}

/** A pin's place on the board (board units), to bring it into view. */
function pinWorld(a) {
  if (a.layer) {
    const r = worldBox(a.layer) ?? worldBox(a.artboard);
    const at = a.at ?? { x: 1, y: 0 };
    return r && { x: r.x + r.width * at.x, y: r.y + r.height * at.y };
  }
  const ab = worldBox(a.artboard);
  return ab && a.rect && { x: ab.x + a.rect.x + a.rect.width, y: ab.y + a.rect.y };
}

// ---------------------------------------------------------------------------------------------
// Seen: an agent's answer marks its pin until the thread is opened

let seen = {};
function loadSeen() {
  try {
    seen = JSON.parse(localStorage.getItem(`board:seen:${B.id}`) ?? "{}") ?? {};
  } catch {
    seen = {};
  }
}
function markSeen(t) {
  if (!t || seen[t.id] === t.messages.length) return;
  seen[t.id] = t.messages.length;
  try {
    localStorage.setItem(`board:seen:${B.id}`, JSON.stringify(seen));
  } catch {}
}
const unseen = (t) => {
  const last = t.messages[t.messages.length - 1];
  return Boolean(last && last.by !== "person" && (seen[t.id] ?? 0) < t.messages.length);
};
/** A message of the person's that didn't reach someone it was meant for. */
const notSent = (t) => t.messages.some((m) => Object.values(m.delivery ?? {}).some((d) => d.status === "failed" || (d.status === "sending" && stale(d))));
const stale = (d) => Date.now() - Date.parse(d.at) > 45_000;

let lastBoard = null;
const notifiedMessages = new Set();
commentListeners.add((before, after, meta = {}) => {
  if (B.id !== lastBoard) {
    lastBoard = B.id;
    loadSeen();
  }
  // Never fire notifications on the initial load for a board (even when reopening the same board).
  if (meta.initial) {
    for (const t of after.threads) for (const m of t.messages) notifiedMessages.add(m.id);
    return;
  }
  // An agent's new answer: notify once, unless its thread is already open and the window is focused.
  const had = new Set(before.threads.flatMap((t) => t.messages.map((m) => m.id)));
  const focused = document.hasFocus() && document.visibilityState === "visible";
  for (const t of after.threads) {
    if (B.thread === t.id && focused) {
      markSeen(t);
      for (const m of t.messages) notifiedMessages.add(m.id);
      continue;
    }
    const m = t.messages.find((x) => !had.has(x.id) && !notifiedMessages.has(x.id) && x.by !== "person");
    if (m) {
      notifiedMessages.add(m.id);
      const title = `${authorOf(m)} ${t.messages[0] === m ? "commented" : "replied"}`;
      const body = plainWords(m.text).slice(0, 120);
      toast({ kind: "ok", icon: "comment", title, text: body, timeout: 7000, actions: [{ label: "Show", run: () => openThread(t.id) }] });
      notifyDesktop({ title, body, action: { kind: "thread", id: t.id } });
    }
  }
});

// ---------------------------------------------------------------------------------------------
// What the agents are doing now (from Agentman), so a thread can show one at work on it

/** The board's agents' states (busy, idle, waiting_input), and Agentman's other agents, to tag. */
const live = { states: {}, others: [], agentman: false, at: 0, board: null };
async function loadLive() {
  if (!B.id) return;
  try {
    const r = await api(`/api/board/agents?id=${encodeURIComponent(B.id)}`);
    const changed = JSON.stringify([r.states, r.others]) !== JSON.stringify([live.states, live.others]);
    Object.assign(live, r, { at: Date.now(), board: B.id });
    if (changed) bset({});
  } catch {
    // The Studio server is gone or busy: try again next time.
  }
}

/**
 * The agents a thread waits on: the person wrote last, and it reached them. Each with what it's
 * doing: at work on it, about to start, waiting for the person in Agentman, or nothing to show.
 */
function waitingOn(t) {
  if (t.resolved) return [];
  // What's been said (not what the person hasn't sent yet).
  const said = t.messages.filter((m) => !m.pending);
  // Each agent the person wrote to, if it hasn't answered since (another agent's answer doesn't count).
  const keys = [...new Set(said.filter((m) => m.by === "person").flatMap((m) => m.to ?? []))];
  return keys
    .map((key) => {
      let ask = -1;
      said.forEach((m, i) => m.by === "person" && m.to?.includes(key) && (ask = i));
      if (ask < 0 || said.slice(ask + 1).some((m) => m.by === key)) return null;
      const d = said[ask].delivery?.[key];
      if (!d || (d.status !== "delivered" && d.status !== "queued")) return null;
      const age = Date.now() - Date.parse(d.at);
      const state = live.board === B.id ? live.states[key] : undefined;
      const doing =
        state === "waiting_input" ? "asking"
        : state === "busy" ? (d.status === "queued" ? "finishing" : "working")
        : state === "idle" ? (age < 20_000 ? "working" : null)
        : state === "ended" ? null
        : age < 180_000 ? "working" : null;
      return doing ? { key, doing } : null;
    })
    .filter(Boolean);
}
const busyOn = (t) => waitingOn(t).some((w) => w.doing === "working" || w.doing === "finishing");

/** Words with each @name of an agent marked, as the person typed it. */
function withMentions(text) {
  const names = [...new Set([...agents().map((a) => a.name), ...live.others.map((o) => o.name)])].filter(Boolean).sort((a, b) => b.length - a.length);
  if (!names.length || !text.includes("@")) return text;
  const re = new RegExp(`@(${names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})(?![\\w-])`, "gi");
  const out = [];
  let at = 0;
  for (const m of text.matchAll(re)) {
    out.push(text.slice(at, m.index), html`<span class="bd-mention">@${m[1]}</span>`);
    at = m.index + m[0].length;
  }
  out.push(text.slice(at));
  return out;
}

// ---------------------------------------------------------------------------------------------
// Messages as Markdown, as agents write them: paragraphs, lists, **bold**, *italic*, `code`, code
// blocks, links and @names. Built as elements (never HTML from the words), so nothing in one runs.

const INLINE_MD = /(`[^`\n]+`)|(\*\*[^*\n]+\*\*)|(\*[^*\s][^*\n]*\*)|(\[([^\]\n]+)\]\((https?:\/\/[^)\s]+)\))/g;

function inline(text) {
  const out = [];
  let at = 0;
  for (const m of text.matchAll(INLINE_MD)) {
    if (m.index > at) out.push(withMentions(text.slice(at, m.index)));
    if (m[1]) out.push(html`<code>${m[1].slice(1, -1)}</code>`);
    else if (m[2]) out.push(html`<b>${inline(m[2].slice(2, -2))}</b>`);
    else if (m[3]) out.push(html`<i>${inline(m[3].slice(1, -1))}</i>`);
    // Links open in the browser (the app sends a new window's link there).
    else if (m[4]) out.push(html`<a href=${m[6]} target="_blank" rel="noopener noreferrer" title=${m[6]}>${inline(m[5])}</a>`);
    at = m.index + m[0].length;
  }
  if (at < text.length) out.push(withMentions(text.slice(at)));
  return out;
}

/** Lines of a paragraph or list item, with their breaks. */
const withBreaks = (text) => text.split("\n").flatMap((l, k) => (k ? [html`<br />`, ...inline(l)] : inline(l)));

const OL = /^\s*(\d+)[.)]\s+/;
const UL = /^\s*[-*•]\s+/;
const FENCE = /^\s*```/;
const HEAD = /^\s*#{1,6}\s+/;

export function markdown(text) {
  const lines = String(text ?? "").replace(/\r\n?/g, "\n").split("\n");
  const blocks = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }
    if (FENCE.test(line)) {
      const code = [];
      i++;
      while (i < lines.length && !FENCE.test(lines[i])) code.push(lines[i++]);
      i++;
      blocks.push(html`<pre><code>${code.join("\n")}</code></pre>`);
      continue;
    }
    if (OL.test(line) || UL.test(line)) {
      const ordered = OL.test(line);
      const re = ordered ? OL : UL;
      const start = ordered ? Number(OL.exec(line)[1]) : undefined;
      const items = [];
      while (i < lines.length && re.test(lines[i])) {
        let item = lines[i++].replace(re, "");
        // A line indented under an item carries it on.
        while (i < lines.length && /^\s{2,}\S/.test(lines[i]) && !OL.test(lines[i]) && !UL.test(lines[i])) item += "\n" + lines[i++].trim();
        items.push(item);
      }
      const lis = items.map((it) => html`<li>${withBreaks(it)}</li>`);
      blocks.push(ordered ? html`<ol start=${start}>${lis}</ol>` : html`<ul>${lis}</ul>`);
      continue;
    }
    if (HEAD.test(line)) {
      blocks.push(html`<p class="h">${inline(line.replace(HEAD, ""))}</p>`);
      i++;
      continue;
    }
    const para = [];
    while (i < lines.length && lines[i].trim() && !OL.test(lines[i]) && !UL.test(lines[i]) && !FENCE.test(lines[i]) && !HEAD.test(lines[i])) para.push(lines[i++]);
    blocks.push(html`<p>${withBreaks(para.join("\n"))}</p>`);
  }
  return blocks;
}

/** Words without their Markdown, for one-line previews. */
const plainWords = (text) =>
  String(text ?? "")
    .replace(/\[([^\]\n]+)\]\([^)\s]+\)/g, "$1")
    .replace(/[*`#]+/g, "")
    .replace(/\s+/g, " ")
    .trim();

/** The agents named with @ in some words (board agents first, then Agentman's others). */
function mentioned(text) {
  const all = [...agents().map((a) => ({ key: a.key, name: a.name })), ...live.others];
  const lower = text.toLowerCase();
  return all.filter((a) => a.name && new RegExp(`(^|\\s)@${a.name.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\w-])`).test(lower)).map((a) => a.key);
}

// ---------------------------------------------------------------------------------------------
// Opening and closing

export function openThread(id) {
  const t = B.comments.threads.find((x) => x.id === id);
  if (!t) return;
  const go = () => {
    const p = pinWorld(t.anchor);
    const c = canvasEl.current?.getBoundingClientRect();
    const r = pinPoint(t.anchor);
    // Bring the pin into view only if it's out of it (the thread opens on whichever side has room).
    if (p && c && (!r || r.x < 12 || r.y < 36 || r.x > c.width - 12 || r.y > c.height - 12)) centerOn(p, { dx: -150 });
  };
  markSeen(t);
  if (t.anchor.page !== B.page && B.board.pages.some((p) => p.id === t.anchor.page)) {
    bset({ page: t.anchor.page, sel: [], hover: null, thread: id, draft: null });
    requestAnimationFrame(() => requestAnimationFrame(go));
  } else {
    bset({ thread: id, draft: null });
    go();
  }
}

export function closeThread() {
  if (B.thread || B.draft) bset({ thread: null, draft: null });
}

/** A new comment, waiting for its words: on a layer (at a point on it), or a region of an artboard. */
export function startDraft(anchor) {
  const artboard = anchor.artboard ?? rootOf(B.board, anchor.layer);
  const page = currentPage()?.id;
  bset({ draft: { ...anchor, artboard, page, names: {} }, thread: null, sel: [], hover: null });
}

/** The layers mostly inside a region (board units), outermost first; else the one it sits in. */
export function layersIn(artboard, r) {
  const inside = [];
  for (const id of subtree(B.board, artboard)) {
    if (id === artboard || node(id)?.hidden) continue;
    const b = worldBox(id);
    if (!b || b.width * b.height <= 0) continue;
    const w = Math.max(0, Math.min(b.x + b.width, r.x + r.width) - Math.max(b.x, r.x));
    const h = Math.max(0, Math.min(b.y + b.height, r.y + r.height) - Math.max(b.y, r.y));
    if ((w * h) / (b.width * b.height) >= 0.8) inside.push(id);
  }
  const set = new Set(inside);
  const outer = inside.filter((id) => {
    let p = node(id)?.parent;
    while (p && p !== artboard) {
      if (set.has(p)) return false;
      p = node(p)?.parent;
    }
    return true;
  });
  if (outer.length) return outer;
  // Drawn inside one layer: that one (the deepest that holds it).
  let best = null;
  for (const id of subtree(B.board, artboard)) {
    const b = worldBox(id);
    if (id !== artboard && b && b.x <= r.x && b.y <= r.y && b.x + b.width >= r.x + r.width && b.y + b.height >= r.y + r.height) best = id;
  }
  return best ? [best] : [];
}

// ---------------------------------------------------------------------------------------------
// Talking to the server

async function post(body) {
  const r = await api("/api/board/comment", { id: B.id, ...body });
  await loadComments();
  return r;
}

/**
 * Keep a comment (or a reply) on the board, to go with the others when the person sends them. A
 * new one's card closes, so the next click comments somewhere else; a reply stays in its thread.
 */
async function add(thread, text, to) {
  try {
    if (thread) {
      await post({ do: "reply", comment: thread.id, text, to, pending: true });
    } else {
      const d = B.draft;
      const anchor = d.rect ? { artboard: d.artboard, rect: d.rect, layers: d.layers } : { layer: d.layer, at: d.at };
      await post({ do: "new", anchor, text, to, pending: true });
      bset({ draft: null, thread: null });
    }
    return true;
  } catch (e) {
    fail(e, "Couldn't save the comment");
    return false;
  }
}

// ---------------------------------------------------------------------------------------------
// Pending: what the person has written and not sent, and who it goes to

/** The person's comments waiting to be sent, each with its thread, in the order they were written. */
export const pendingList = () =>
  B.comments.threads
    .flatMap((t) => t.messages.filter((m) => m.pending).map((m) => ({ t, m })))
    .sort((a, b) => a.m.createdAt.localeCompare(b.m.createdAt));
const hasPending = (t) => t.messages.some((m) => m.pending);
/** Only what the person hasn't sent: a new comment, not a reply. */
const allPending = (t) => Boolean(t.messages[0]?.pending);
const said = (t) => t.messages.filter((m) => !m.pending);
/** The thread as it reads: what's been said, then what's waiting to be sent. */
const inOrder = (t) => [...said(t), ...t.messages.filter((m) => m.pending)];

/** Who the person picked to send untagged comments to (null: the usual ones), for this board. */
const sendTo = { board: null, keys: null };
/** The agents who'd get an untagged comment: who's in its thread, else who worked on its artboard. */
function usualTo(list) {
  // The board's agents as the comments know them (the design's copy hears of a new one later).
  const board = { ...B.board, agents: B.comments.agents ?? B.board.agents };
  const keys = list.filter(({ m }) => !m.to?.length).flatMap(({ t }) => defaultRecipients(board, t.anchor.artboard, said(t)));
  return [...new Set(keys)];
}
function chosenTo(list) {
  return sendTo.board === B.id && sendTo.keys ? sendTo.keys : usualTo(list);
}
/** Everyone a send reaches: who each comment tags, and the chosen agents for the rest. */
function sendPlan(list = pendingList()) {
  const untagged = list.some(({ m }) => !m.to?.length);
  const to = chosenTo(list);
  const tagged = list.flatMap(({ m }) => m.to ?? []);
  return { untagged, to, everyone: [...new Set([...tagged, ...(untagged ? to : [])])], ready: list.length > 0 && (!untagged || to.length > 0) };
}

let sending = false;
/** Send every pending comment: each agent gets one message with all of its. */
export async function sendAll() {
  const list = pendingList();
  const plan = sendPlan(list);
  if (!list.length || sending) return false;
  if (!plan.ready) {
    toast({ kind: "err", title: "Who should get them?", text: "Pick an agent in the bar at the bottom, or @ one in a comment." });
    return false;
  }
  sending = true;
  bset({});
  try {
    await post({ do: "send", to: plan.to });
    const names = plan.everyone.map((k) => agentName(k));
    toast({ kind: "ok", icon: "comment", title: `Sent ${list.length === 1 ? "your comment" : `${list.length} comments`} to ${names.join(", ")}`, text: names.length === 1 ? "As one message. Its answers show by each comment." : "Each agent gets one message with its comments." });
    sendTo.keys = null;
    return true;
  } catch (e) {
    fail(e, "Couldn't send the comments");
    return false;
  } finally {
    sending = false;
    bset({});
  }
}

const resolve = (t) => post({ do: "resolve", comment: t.id, resolved: !t.resolved }).then(() => !t.resolved && bset({ thread: null })).catch((e) => fail(e, "Couldn't change the comment"));
const retry = (t, m, key) => post({ do: "retry", comment: t.id, message: m.id, agents: [key] }).catch((e) => fail(e, "Couldn't send it again"));

function askDelete(t, e) {
  const r = e.currentTarget.getBoundingClientRect();
  openMenu(r.left, r.bottom + 4, [
    {
      label: t.messages.length > 1 ? "Delete the comment and its replies" : "Delete the comment",
      icon: "trash",
      danger: true,
      run: () =>
        post({ do: "delete", comment: t.id })
          .then(() => bset({ thread: null }))
          .catch((err) => fail(err, "Couldn't delete the comment")),
    },
  ]);
}

// ---------------------------------------------------------------------------------------------
// On the canvas

const stop = (e) => e.stopPropagation();

/** Pins for the page's comments, the open thread by its pin, and the region it's about. */
export function CommentLayer() {
  const b = B;
  const page = currentPage();
  // While a thread waits on an agent (or the person is picking one), ask Agentman what it's doing.
  useEffect(() => {
    loadLive();
    const t = setInterval(() => {
      if (B.comments.threads.some((x) => waitingOn(x).length) || document.querySelector(".bd-picker")) loadLive();
      else if (B.comments.threads.some((x) => x.messages[x.messages.length - 1]?.by === "person")) bset({});
    }, 2500);
    return () => clearInterval(t);
  }, [b.id]);
  if (!page || !canvasEl.current) return null;
  const busy = b.dragging && b.dragging !== "pan";
  const threads = b.comments.threads.filter((t) => t.anchor.page === page.id && (!t.resolved || b.showResolved || b.thread === t.id));
  const open = b.thread ? threads.find((t) => t.id === b.thread) : null;
  const focus = open?.anchor ?? b.draft;
  const area = focus && (focus.rect ? regionBox(focus) : focus.layer ? screenBox(focus.layer) : null);
  const draftAt = b.draft && pinPoint(b.draft);
  const at = open ? pinPoint(open.anchor) : draftAt;
  return html`
    ${area && html`<div class="bd-carea" style=${{ left: area.x + "px", top: area.y + "px", width: area.width + "px", height: area.height + "px" }}></div>`}
    ${!busy &&
    threads.map((t) => {
      const p = pinPoint(t.anchor);
      if (!p) return null;
      const waiting = allPending(t);
      return html`<button key=${t.id} class="bd-pin ${t.id === b.thread ? "on" : ""} ${t.resolved ? "done" : ""} ${waiting ? "pending" : ""} ${busyOn(t) ? "busy" : ""}" data-thread=${t.id} style=${{ left: p.x + "px", top: p.y + "px" }}
          title=${`${waiting ? "Not sent yet · " : ""}${anchorLabel(t.anchor)}: ${t.messages[0]?.text.slice(0, 80) ?? ""}`}
          onPointerDown=${stop} onClick=${() => (b.thread === t.id ? closeThread() : openThread(t.id))}>
        ${t.resolved ? html`<${Icon} n="check" s=${11} w=${2.4} />` : t.messages.length}
        ${!t.resolved && (unseen(t) ? html`<i class="new"></i>` : notSent(t) ? html`<i class="warn"></i>` : !waiting && hasPending(t) ? html`<i class="pending"></i>` : null)}
      </button>`;
    })}
    ${draftAt && html`<div class="bd-pin on draft" style=${{ left: draftAt.x + "px", top: draftAt.y + "px" }}><${Icon} n="plus" s=${12} w=${2.2} /></div>`}
    ${at && (open || b.draft) && html`<${ThreadCard} key=${open?.id ?? "draft"} t=${open} at=${at} />`}
    <${SendBar} />`;
}

/**
 * The comments waiting to be sent, at the bottom of the canvas: how many (the list of them, to
 * look over), who gets them, and Send.
 */
function SendBar() {
  const list = pendingList();
  const [open, setOpen] = useState(null);
  const ref = useRef();
  useEffect(() => {
    if (!open) return;
    const away = (e) => !ref.current?.contains(e.target) && setOpen(null);
    const key = (e) => e.key === "Escape" && (e.stopPropagation(), setOpen(null));
    addEventListener("pointerdown", away, true);
    addEventListener("keydown", key, true);
    return () => {
      removeEventListener("pointerdown", away, true);
      removeEventListener("keydown", key, true);
    };
  }, [open]);
  useEffect(() => {
    if (open === "to") loadLive();
  }, [open]);
  if (!list.length) return null;
  const plan = sendPlan(list);
  const names = plan.everyone.map((k) => agentName(k));
  const toLabel = names.length ? names.join(", ") : "Pick an agent";
  const n = list.length;
  return html`<div class="bd-sendbar" ref=${ref} onPointerDown=${stop} onWheel=${stop} onDblClick=${stop} onContextMenu=${stop} role="region" aria-label="Comments to send">
    ${open === "list" && html`<${PendingPop} list=${list} close=${() => setOpen(null)} />`}
    ${open === "to" && html`<${ToPop} list=${list} plan=${plan} />`}
    <button class="bd-sendbar-count ${open === "list" ? "on" : ""}" onClick=${() => setOpen(open === "list" ? null : "list")} aria-expanded=${open === "list"} title="Look over what you've written">
      <span class="n">${n}</span>${n === 1 ? "comment" : "comments"} to send<${Icon} n="down" s=${12} />
    </button>
    <span class="sep"></span>
    <button class="bd-sendbar-to ${open === "to" ? "on" : ""} ${plan.ready ? "" : "need"}" onClick=${() => setOpen(open === "to" ? null : "to")} aria-expanded=${open === "to"} title=${plan.untagged ? "Who gets them" : "Each goes to the agent it tags"}>
      <span class="lbl">To</span><span class="nm">${toLabel}</span><${Icon} n="down" s=${12} />
    </button>
    <button class="bd-sendbar-send" disabled=${!plan.ready || sending} onClick=${sendAll} title=${plan.ready ? `Send ${n === 1 ? "it" : `all ${n}`} to ${names.join(", ")}, as one message each (⌘⏎ in a comment)` : "Pick who gets them first"}>
      ${sending ? html`<span class="spinner"></span>` : "Send"}
    </button>
  </div>`;
}

/** Everything waiting to be sent: where each is and what it says; open one, or drop it. */
function PendingPop({ list, close }) {
  return html`<div class="bd-sendbar-pop" role="list">
    <p class="bd-sendbar-head">Not sent yet</p>
    <div class="bd-sendbar-rows">
      ${list.map(({ t, m }, i) => html`<div key=${m.id} class="bd-sendbar-row" role="listitem">
        <button class="go" onClick=${() => (close(), openThread(t.id))} title="Show it on the board">
          <span class="k">${i + 1}</span>
          <span class="body">
            <b>${anchorLabel(t.anchor)}${allPending(t) ? "" : html` <span class="re">· reply</span>`}</b>
            <span class="txt">${plainWords(m.text)}</span>
          </span>
        </button>
        <button class="icon-btn sm" title="Delete it" aria-label="Delete it" onClick=${() => post({ do: "delete", comment: t.id, message: m.id }).catch((e) => fail(e, "Couldn't delete the comment"))}><${Icon} n="trash" s=${13} /></button>
      </div>`)}
    </div>
  </div>`;
}

/** Who gets the comments that don't tag anyone: the board's agents, and Agentman's others. */
function ToPop({ list, plan }) {
  const here = agents();
  const others = live.others;
  const artboards = new Set(list.map(({ t }) => t.anchor.artboard));
  const toggle = (key) => {
    const now = new Set(chosenTo(list));
    now.has(key) ? now.delete(key) : now.add(key);
    Object.assign(sendTo, { board: B.id, keys: [...now] });
    bset({});
  };
  const row = (a, hint) => html`<button key=${a.key} role="menuitemcheckbox" aria-checked=${plan.to.includes(a.key)} class=${plan.to.includes(a.key) ? "on" : ""} onClick=${() => toggle(a.key)}>
    <span class="box">${plan.to.includes(a.key) && html`<${Icon} n="check" s=${11} w=${2.6} />`}</span>
    <${AgentMark} a=${a} s=${13} />
    <span class="bd-picker-info"><span class="nm">${a.name}</span><span class="k">${hint}</span></span>
  </button>`;
  const tagged = [...new Set(list.flatMap(({ m }) => m.to ?? []))];
  return html`<div class="bd-sendbar-pop bd-picker" role="menu">
    ${plan.untagged
      ? html`${here.map((a) => row(a, a.artboards.some((x) => artboards.has(x)) ? "Worked here" : "On this board"))}
        ${others.length > 0 && html`<p class=${`bd-picker-head ${here.length ? "sep" : ""}`}>Other agents</p>${others.map((o) => row(o, [kindName(o.kind), o.folder].filter(Boolean).join(" · ")))}`}
        ${!here.length && !others.length && html`<p class="bd-sent">${live.agentman ? "No agents to send to. Start one in Agentman." : "No agent has worked on this board, and Agentman isn't running."}</p>`}`
      : null}
    ${tagged.length > 0 && html`<p class="bd-sendbar-note">${plan.untagged ? "Comments that @ an agent go to it." : `Each comment goes to the agent it tags: ${tagged.map((k) => agentName(k)).join(", ")}.`}</p>`}
  </div>`;
}

/** A thread beside its pin: the messages, how each was sent, and a box to answer in. */
function ThreadCard({ t, at }) {
  const ref = useRef();
  // Beside the pin, kept inside the canvas.
  useLayoutEffect(() => {
    const el = ref.current;
    const c = canvasEl.current;
    if (!el || !c) return;
    const W = c.clientWidth;
    const H = c.clientHeight;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    let left = at.x + 30;
    if (left + w > W - 10) left = Math.max(10, at.x - w - 12);
    const top = Math.max(10, Math.min(at.y - 24, H - h - 10));
    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
  });
  useLayoutEffect(() => {
    if (t) markSeen(t);
  }, [t?.messages.length]);
  const anchor = t?.anchor ?? B.draft;
  return html`<div class="bd-thread" ref=${ref} onPointerDown=${stop} onWheel=${stop} onDblClick=${stop} onContextMenu=${stop} role="dialog" aria-label="Comment">
    <header>
      <span class="t" title=${anchorLabel(anchor)}>${anchorLabel(anchor)}</span>
      ${t &&
      html`${t.resolved
          ? html`<button class="btn sm ghost bd-reopen" onClick=${() => resolve(t)}>Reopen</button>`
          : !allPending(t) && html`<button class="icon-btn sm" title="Resolve" onClick=${() => resolve(t)}><${Icon} n="check" s=${14} /></button>`}
        <button class="icon-btn sm" title="Delete" onClick=${(e) => askDelete(t, e)}><${Icon} n="trash" s=${14} /></button>`}
      <button class="icon-btn sm" title="Close (Esc)" onClick=${closeThread}><${Icon} n="x" s=${14} /></button>
    </header>
    ${t && html`<div class="bd-msgs">${inOrder(t).map((m) => html`<${Message} key=${m.id} t=${t} m=${m} />`)}${waitingOn(t).map((w) => html`<${Working} key=${w.key} w=${w} />`)}</div>`}
    ${t?.resolved && html`<p class="bd-resolved">Resolved by ${t.resolved.by === "person" ? "you" : agentName(t.resolved.by)}, ${ago(t.resolved.at)}${ago(t.resolved.at) === "now" ? "" : " ago"}</p>`}
    <${Composer} t=${t} anchor=${anchor} />
  </div>`;
}

/** An agent at work on the thread: its name, and three dots that keep time. */
function Working({ w }) {
  const a = B.comments.agents?.[w.key] ?? live.others.find((o) => o.key === w.key);
  const name = agentName(w.key);
  const say = { working: `${name} is working on it`, finishing: `${name} is finishing something else, then it's yours`, asking: `${name} is waiting for an answer in Agentman` }[w.doing];
  return html`<div class="bd-working-on ${w.doing}" aria-live="polite">
    <${AgentMark} a=${a ?? { key: w.key, name }} s=${12} />
    <span class="t">${say}</span>
    ${w.doing !== "asking" && html`<span class="bd-dots" aria-hidden="true"><i></i><i></i><i></i></span>`}
  </div>`;
}

function Message({ t, m }) {
  const [editing, setEditing] = useState(false);
  if (m.pending) {
    return html`<div class="bd-msg pending">
      <div class="who"><${Face} m=${m} /><b>${authorOf(m)}</b><span class="bd-pending-tag">Not sent</span></div>
      ${editing ? html`<${EditPending} t=${t} m=${m} done=${() => setEditing(false)} />` : html`<div class="txt bd-md">${markdown(m.text)}</div>`}
      ${!editing &&
      html`<p class="bd-sent">
        ${m.to?.length ? `For ${m.to.map((k) => agentName(k)).join(", ")} · ` : ""}<button class="bd-link" onClick=${() => setEditing(true)}>Edit</button> · <button class="bd-link" onClick=${() => post({ do: "delete", comment: t.id, message: m.id }).then(() => t.messages[0] === m && bset({ thread: null })).catch((e) => fail(e, "Couldn't delete the comment"))}>Delete</button>
      </p>`}
    </div>`;
  }
  return html`<div class="bd-msg">
    <div class="who"><${Face} m=${m} /><b>${authorOf(m)}</b><span class="when">${ago(m.createdAt)}</span></div>
    <div class="txt bd-md">${markdown(m.text)}</div>
    ${(m.to ?? []).map((key) => html`<${DeliveryLine} key=${key} t=${t} m=${m} k=${key} />`)}
  </div>`;
}

/** A comment that hasn't been sent, changed where it is: ⏎ keeps it, Esc leaves it as it was. */
function EditPending({ t, m, done }) {
  const [text, setText] = useState(m.text);
  const ref = useRef();
  // Enter or Esc settles it; the blur that follows (or a click away) doesn't save it again.
  const settled = useRef(false);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 150)}px`;
  });
  useLayoutEffect(() => {
    ref.current?.focus();
    ref.current?.setSelectionRange(text.length, text.length);
  }, []);
  const save = async () => {
    if (settled.current) return;
    const words = text.trim();
    if (!words) return;
    settled.current = true;
    if (words === m.text) return done();
    try {
      await post({ do: "edit", comment: t.id, message: m.id, text: words, to: mentioned(words) });
      done();
    } catch (e) {
      settled.current = false;
      fail(e, "Couldn't change the comment");
    }
  };
  const onKey = (e) => {
    e.stopPropagation();
    if (e.isComposing || e.keyCode === 229) return;
    if (e.key === "Escape") {
      e.preventDefault();
      settled.current = true;
      done();
    } else if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      save();
    }
  };
  return html`<textarea ref=${ref} class="bd-edit-input" rows="1" value=${text} onInput=${(e) => setText(e.target.value)} onKeyDown=${onKey} onBlur=${save} aria-label="Change the comment"></textarea>`;
}

/** How sending a message to one agent went, in a few quiet words. */
function DeliveryLine({ t, m, k }) {
  const d = m.delivery?.[k] ?? { status: "sending", at: m.createdAt };
  const who = agentName(k);
  const again = html` · <button class="bd-link" onClick=${() => retry(t, m, k)}>Try again</button>`;
  if (d.status === "delivered") return html`<p class="bd-sent" title=${d.guess ? "Agentman lists one agent in its folder; it's most likely this one" : "Agentman typed it into the agent's chat"}>Sent to ${who}${d.guess ? " (by its folder)" : ""}</p>`;
  if (d.status === "queued") return html`<p class="bd-sent" title="It's a session Agentman can't type into while it works">Sent to ${who}: it gets it when its turn ends</p>`;
  if (d.status === "sending" && !stale(d)) return html`<p class="bd-sent">Sending to ${who}…</p>`;
  const why = d.status === "sending" ? "it didn't finish sending" : d.error || "something went wrong";
  return html`<p class="bd-sent failed"><i></i>Couldn't reach ${who}: ${why}${again}</p>`;
}

/**
 * The box to write in. A comment is just a comment; an agent tagged with @ gets it (through
 * Agentman) and answers. Nothing goes to anyone who isn't tagged.
 */
function Composer({ t, anchor }) {
  const [text, setText] = useState("");
  // Agents picked from the @ list, by name (so one Agentman lists but the board doesn't know yet still counts).
  const picked = useRef({});
  const [picking, setPicking] = useState(null);
  const [active, setActive] = useState(0);
  const [busy, setBusy] = useState(false);
  const area = useRef();
  const caretAt = useRef(null);
  // The words drawn again behind the box (its own are see-through), so a tag is green as it's typed.
  const mirror = useRef();
  useLayoutEffect(() => {
    const t = area.current;
    const m = mirror.current;
    if (!t || !m) return;
    const cs = getComputedStyle(t);
    for (const k of ["fontFamily", "fontSize", "fontWeight", "fontStyle", "lineHeight", "letterSpacing", "wordSpacing", "paddingTop", "paddingRight", "paddingBottom", "paddingLeft", "textIndent", "tabSize"]) m.style[k] = cs[k];
  }, []);
  useLayoutEffect(() => {
    const t = area.current;
    if (!t) return;
    // The box grows with what's written (up to about seven lines, then it scrolls).
    t.style.height = "auto";
    t.style.height = `${Math.min(t.scrollHeight, 150)}px`;
    if (mirror.current) mirror.current.scrollTop = t.scrollTop;
  });
  useLayoutEffect(() => {
    area.current?.focus();
  }, [t?.id]);
  useLayoutEffect(() => {
    if (caretAt.current === null || !area.current) return;
    area.current.setSelectionRange(caretAt.current, caretAt.current);
    caretAt.current = null;
  });
  const all = [...agents().map((a) => ({ ...a, here: true })), ...live.others.map((o) => ({ ...o, artboards: [], here: false }))];
  const q = (picking?.q ?? "").toLowerCase();
  const options = all.filter((a) => !q || a.name.toLowerCase().includes(q) || kindName(a.kind).toLowerCase().includes(q) || (a.folder ?? "").toLowerCase().includes(q));
  // Agentman's other agents, for the picker (they can be tagged though they haven't worked here).
  useEffect(() => {
    if (picking) loadLive();
  }, [Boolean(picking)]);
  const pick = (a) => {
    // The @name stays in the words, as it does in a chat.
    const before = text.slice(0, picking.at);
    const after = text.slice(picking.at + 1 + picking.q.length).replace(/^\s*/, "");
    setText(`${before}@${a.name} ${after}`);
    picked.current[a.name.toLowerCase()] = a.key;
    // The caret goes after the name once the box has the new words (not a frame later: typing is quicker).
    caretAt.current = before.length + a.name.length + 2;
    setPicking(null);
    area.current?.focus();
  };
  /** Who's tagged in the words: the board's agents and Agentman's by name, and any picked from the list. */
  const tagged = (words) => {
    const lower = words.toLowerCase();
    const fromList = Object.entries(picked.current).filter(([name]) => lower.includes(`@${name}`)).map(([, key]) => key);
    return [...new Set([...mentioned(words), ...fromList])];
  };
  /** Keep it with the other comments to send; with ⌘, send them all now. */
  const go = async (andSend) => {
    const words = text.trim();
    if (!words || busy) {
      if (andSend && !words) sendAll();
      return;
    }
    setBusy(true);
    const ok = await add(t, words, tagged(words));
    setBusy(false);
    if (ok) {
      setText("");
      picked.current = {};
      if (andSend) sendAll();
    }
  };
  const onInput = (e) => {
    const v = e.target.value;
    setText(v);
    const caret = e.target.selectionStart ?? v.length;
    const m = /(^|\s)@([^\s@]*)$/.exec(v.slice(0, caret));
    if (m && (all.length || live.agentman)) {
      setPicking({ at: caret - m[2].length - 1, q: m[2] });
      setActive(0);
    } else if (picking) setPicking(null);
  };
  const onKey = (e) => {
    e.stopPropagation();
    // Enter that picks a Japanese, Chinese or Korean word belongs to the input method, not Send.
    if (e.isComposing || e.keyCode === 229) return;
    if (picking && options.length) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        return setActive((active + (e.key === "ArrowDown" ? 1 : options.length - 1)) % options.length);
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        return pick(options[Math.min(active, options.length - 1)]);
      }
    }
    if (e.key === "Escape") {
      e.preventDefault();
      return picking ? setPicking(null) : closeThread();
    }
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      go(e.metaKey || e.ctrlKey);
    }
  };
  const asking = tagged(text);
  return html`<div class="bd-compose">
    ${picking &&
    html`<div class="bd-picker" role="listbox">
      ${options.length
        ? options.map((a, i) => html`${!a.here && (i === 0 || options[i - 1].here) && html`<p class=${`bd-picker-head ${i > 0 ? "sep" : ""}`}>Other agents</p>`}
          <button key=${a.key} role="option" aria-selected=${i === active} class=${i === active ? "act" : ""} onPointerDown=${(e) => e.preventDefault()} onClick=${() => pick(a)}>
            <${AgentMark} a=${a} s=${13} />
            <span class="bd-picker-info">
              <span class="nm">${a.name}</span>
              <span class="k">${a.here ? (anchor.artboard && a.artboards.includes(anchor.artboard) ? "Worked here" : "On this board") : [kindName(a.kind), a.folder].filter(Boolean).join(" · ")}</span>
            </span>
          </button>`)
        : html`<p class="bd-sent">${live.agentman ? "No agent called that." : "Agentman isn't running, so only this board's agents can be tagged."}</p>`}
    </div>`}
    <div class="bd-compose-box" onPointerDown=${(e) => e.target === e.currentTarget && (e.preventDefault(), area.current?.focus())}>
      <div class="bd-compose-field">
        <textarea ref=${area} class="bd-compose-input" rows="1" placeholder=${t ? "Reply, or @ an agent" : "Add a comment, or @ an agent"} value=${text} onInput=${onInput} onKeyDown=${onKey}
          onScroll=${(e) => mirror.current && (mirror.current.scrollTop = e.target.scrollTop)}></textarea>
        <div class="bd-compose-mirror" ref=${mirror} aria-hidden="true">${withMentions(text)}${"\u200b"}</div>
      </div>
      ${asking.length > 0 && html`<div class="bd-compose-row"><span class="to" title=${`${asking.map((k) => agentName(k)).join(", ")} will get it when you send, and answer here`}>To ${asking.map((k) => agentName(k)).join(", ")}</span></div>`}
      <button class="bd-send ${text.trim() ? "ready" : ""}" disabled=${!text.trim() || busy} onClick=${(e) => go(e.metaKey || e.ctrlKey)}
        title=${`Add it to the comments to send (⏎) · Add it and send them all (⌘⏎) · ⇧⏎ for a new line`} aria-label=${t ? "Add reply" : "Add comment"}>
        ${busy ? html`<span class="spinner dark"></span>` : html`<${Icon} n="up" s=${14} w=${2.4} />`}
      </button>
    </div>
  </div>`;
}

// ---------------------------------------------------------------------------------------------
// The Comments tab

export function CommentsPanel() {
  const b = B;
  const order = (t) => (t.resolved ? "0" : "1") + t.updatedAt;
  const threads = b.comments.threads.filter((t) => !t.resolved || b.showResolved).sort((x, y) => order(y).localeCompare(order(x)));
  const resolvedCount = b.comments.threads.filter((t) => t.resolved).length;
  const pageName = (id) => (b.board.pages.length > 1 ? b.board.pages.find((p) => p.id === id)?.name : null);
  const list = agents();
  return html`<div class="bd-comments">
    <div class="bd-head"><h3>${(() => { const n = b.comments.threads.filter((t) => !t.resolved).length; return n ? `${n} open` : b.comments.threads.length ? "All resolved" : "On this board"; })()}</h3>${resolvedCount > 0 && html`<${Switch} checked=${b.showResolved} onChange=${(v) => bset({ showResolved: v })} label=${`Resolved (${resolvedCount})`} />`}</div>
    <div class="bd-crows">
      ${threads.length
        ? threads.map((t) => {
            const first = t.messages[0];
            const last = t.messages[t.messages.length - 1];
            const replies = t.messages.length - 1;
            const busy = waitingOn(t).find((w) => w.doing === "working");
            const state = allPending(t) ? "Not sent yet" : t.resolved ? "Resolved" : hasPending(t) ? "Reply not sent yet" : notSent(t) ? "Not sent to everyone" : busy ? `${agentName(busy.key)} is working on it…` : unseen(t) ? `New from ${authorOf(last)}` : replies ? `${replies} repl${replies === 1 ? "y" : "ies"}` : "";
            return html`<button key=${t.id} class="bd-crow ${b.thread === t.id ? "on" : ""} ${t.resolved ? "done" : ""}" data-thread=${t.id} onClick=${() => openThread(t.id)}>
              <${Face} m=${first} />
              <span class="body">
                <span class="top"><b>${anchorLabel(t.anchor)}</b><span class="when">${ago(t.updatedAt)}</span></span>
                <span class="txt">${plainWords(first.text)}</span>
                ${(state || pageName(t.anchor.page)) && html`<span class="meta ${hasPending(t) ? "pending" : notSent(t) && !t.resolved ? "warn" : unseen(t) && !t.resolved ? "new" : ""}">${[pageName(t.anchor.page), state].filter(Boolean).join(" · ")}</span>`}
              </span>
            </button>`;
          })
        : b.comments.threads.length
          ? html`<p class="bd-hint">Every comment is resolved.</p>`
          : html`<div class="bd-cnone">
              <i><${Icon} n="comment" s=${18} /></i>
              <b>No comments yet</b>
              <span>Point at what should change. Your comments go to the agents together, and their answers show here.</span>
              <button class="btn sm" onClick=${() => bset({ tool: "comment" })}>Add a comment<kbd>C</kbd></button>
            </div>`}
    </div>
    ${list.length > 0 &&
    html`<div class="bd-cagents">
      <div class="bd-head"><h3>Agents on this board</h3></div>
      ${list.map((a) => html`<div key=${a.key} class="bd-cagent" title=${a.session ? `${a.session}${a.how === "folder" ? " (found by its folder)" : ""}` : "Agentman didn't know this agent when it worked here"}>
        <${AgentMark} a=${a} s=${12} />
        <span class="nm">${a.name}</span>
        <span class="k">${kindName(a.kind)} · ${ago(a.lastAt)}</span>
      </div>`)}
    </div>`}
  </div>`;
}

/** Comments open on the board (for the tab's count). */
export const openCount = () => B.comments.threads.filter((t) => !t.resolved).length;
