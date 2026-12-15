// Comments on a board: pins on the canvas, a thread by its pin, and the Comments tab. A comment
// posts at once; an agent it tags (one connected to Glassine now) gets it over the bridge, which
// wakes it the way its harness allows (bridge-client.ts). Comments left pending are sent together
// from the bar at the bottom, one message per agent. Answers come back with the board's polling,
// as the agents' changes to the design do.
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { defaultRecipients, plainText, rootOf, subtree } from "./board-core.js";
import { B, bset, commentListeners, currentPage, loadComments, node, notify } from "./board-state.js";
import { canvasEl, centerOn, getCanvasRect, screenBox, worldBox } from "./board-canvas.js";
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
const agentName = (key, fallback) =>
  live.bridge?.find((o) => o.key === key)?.name ??
  B.comments.agents?.[key]?.name ??
  live.others.find((o) => o.key === key)?.name ??
  fallback ??
  "An agent";
const KINDS = { claude: "Claude Code", codex: "Codex", opencode: "opencode", agy: "Antigravity", antigravity: "Antigravity", agent: "Agent" };
const kindName = (k) => KINDS[k] ?? k;
const agentSubtitle = (a) => [a?.kindLabel || kindName(a?.kind), a?.folder].filter(Boolean).join(" · ");
const isHuman = (m) => (m?.authorKind ? m.authorKind === "user" : m?.by === "person");
const isMe = (m) => Boolean(m && (m.by === "person" || (S.cloud?.user?.id && m.authorUserId === S.cloud.user.id)));
const authorOf = (m) => (isHuman(m) ? (isMe(m) ? "You" : m.authorName || m.name || "Reviewer") : agentName(m.by, m.authorName || m.name));
const AgentMark = ({ a, s = 13 }) => html`<span class="bd-agent-ico"><${AgentLogo} id=${logoFor(a?.kind, a?.name, a?.key)} s=${s} /></span>`;
/** Who wrote it: person's avatar, or the agent's mark. */
const Face = ({ m }) =>
  isHuman(m)
    ? html`<${Avatar} user=${isMe(m) ? S.cloud?.user ?? { id: "you" } : { id: m.authorUserId || m.by, name: m.authorName || m.name, email: m.authorEmail, image: m.authorImage }} cls="av" />`
    : html`<span class="av agent"><${AgentLogo} id=${logoFor(m.agentKind || live.bridge?.find((o) => o.key === m.by)?.kind || B.comments.agents?.[m.by]?.kind || m.by, agentName(m.by, m.authorName || m.name))} s=${11} /></span>`;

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
  return Boolean(last && !isMe(last) && (seen[t.id] ?? 0) < t.messages.length);
};
/** A message that didn't reach a local agent it was dispatched to. */
const notSent = (t) => t.messages.some((m) => Object.values(m.delivery ?? {}).some((d) => d.status === "failed" || (d.status === "sending" && stale(d))));
const stale = (d) => Date.now() - Date.parse(d.at) > 45_000;

let lastBoard = null;
const notifiedMessages = new Set();
commentListeners.add((before, after, meta = {}) => {
  if (B.id !== lastBoard) {
    lastBoard = B.id;
    loadSeen();
  }
  if (meta.initial) {
    for (const t of after.threads) for (const m of t.messages) notifiedMessages.add(m.id);
    return;
  }
  const had = new Set(before.threads.flatMap((t) => t.messages.map((m) => m.id)));
  const focused = document.hasFocus() && document.visibilityState === "visible";
  for (const t of after.threads) {
    if (B.thread === t.id && focused) {
      markSeen(t);
      for (const m of t.messages) notifiedMessages.add(m.id);
      continue;
    }
    const m = t.messages.find((x) => !had.has(x.id) && !notifiedMessages.has(x.id) && !isMe(x));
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
// Board people (@human mentions) and YOUR OWN actively connected local agents (WS bridge ONLY)

const live = { states: {}, others: [], bridge: [], people: [], at: 0, board: null };
let activePickers = 0;
async function loadLive() {
  if (!B.id) return;
  try {
    const [r, p] = await Promise.all([
      api(`/api/board/agents?id=${encodeURIComponent(B.id)}`),
      api(`/api/board/people?id=${encodeURIComponent(B.id)}`).catch(() => ({ people: [] })),
    ]);
    const people = Array.isArray(p?.people) ? p.people : [];
    const changed = JSON.stringify([r.states, r.bridge, people]) !== JSON.stringify([live.states, live.bridge, live.people]);
    Object.assign(live, r, { people, at: Date.now(), board: B.id });
    if (changed) notify(["comments"]);
  } catch {}
}

/** Strictly YOUR OWN local agents that currently have an ACTIVE singleton WebSocket connection. */
function ownActiveAgents() {
  return Array.isArray(live.bridge) ? live.bridge : [];
}

/** Humans on this board who can be @mentioned (excluding yourself). */
function taggablePeople() {
  const meId = S.cloud?.user?.id;
  return (live.people ?? []).filter((p) => p?.id && p.id !== meId);
}

/**
 * Local agents this user dispatched a thread to that haven't answered yet.
 */
function waitingOn(t) {
  if (t.resolved) return [];
  const said = t.messages.filter((m) => !m.pending);
  const keys = [...new Set(said.filter(isHuman).flatMap((m) => m.to ?? []))];
  return keys
    .map((key) => {
      let ask = -1;
      said.forEach((m, i) => isHuman(m) && m.to?.includes(key) && (ask = i));
      if (ask < 0 || said.slice(ask + 1).some((m) => !isHuman(m) && (m.by === key || m.agentKey === key))) return null;
      const d = said[ask].delivery?.[key];
      if (!d || (d.status !== "delivered" && d.status !== "queued")) return null;
      const age = Date.now() - Date.parse(d.at);
      const state = live.board === B.id ? live.states[key] : undefined;
      const doing =
        state === "busy" ? (d.status === "queued" ? "finishing" : "working")
        : state === "connected" || state === "listening" || state === "ready" ? (age < 45_000 ? "working" : null)
        : age < 90_000 ? "working" : null;
      return doing ? { key, doing } : null;
    })
    .filter(Boolean);
}
const busyOn = (t) => waitingOn(t).some((w) => w.doing === "working" || w.doing === "finishing");

/** Words with each @name of a person or agent marked, as typed. */
function withMentions(text) {
  const personNames = new Set((live.people ?? []).map((p) => (p.name || "").toLowerCase()).filter(Boolean));
  const agentNames = [...agents().map((a) => a.name), ...ownActiveAgents().map((o) => o.name)];
  const names = [...new Set([...(live.people ?? []).map((p) => p.name), ...agentNames])].filter(Boolean).sort((a, b) => b.length - a.length);
  if (!names.length || !text.includes("@")) return text;
  const re = new RegExp(`@(${names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})(?![\\w-])`, "gi");
  const out = [];
  let at = 0;
  for (const m of text.matchAll(re)) {
    const isPerson = personNames.has(m[1].toLowerCase());
    out.push(text.slice(at, m.index), html`<span class=${`bd-mention${isPerson ? " person" : ""}`}>@${m[1]}</span>`);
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

/** Strictly ACTIVELY CONNECTED local agents named with @ in some words. */
function mentioned(text) {
  const active = ownActiveAgents();
  const lower = text.toLowerCase();
  return active
    .filter((a) => a.name && new RegExp(`(^|\\s)@${a.name.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\w-])`).test(lower))
    .map((a) => a.key);
}

/** Humans on this board named with @ in some words (returns their userIds). */
function mentionedPeople(text) {
  const people = taggablePeople();
  const lower = text.toLowerCase();
  return people
    .filter((p) => p.name && new RegExp(`(^|\\s)@${p.name.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\w-])`).test(lower))
    .map((p) => p.id);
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
  const outer = [];
  let deepestContaining = null;
  const rx2 = r.x + r.width;
  const ry2 = r.y + r.height;
  const walk = (id) => {
    const n = node(id);
    if (!n || n.hidden) return;
    if (id !== artboard) {
      const b = worldBox(id);
      if (b && b.width > 0 && b.height > 0) {
        const bx2 = b.x + b.width;
        const by2 = b.y + b.height;
        const ovX = Math.max(0, Math.min(bx2, rx2) - Math.max(b.x, r.x));
        const ovY = Math.max(0, Math.min(by2, ry2) - Math.max(b.y, r.y));
        const clipped = n.style?.overflow === "hidden" || n.style?.overflow === "clip";
        if (ovX <= 0 || ovY <= 0) {
          if (clipped) return;
        } else {
          if ((ovX * ovY) / (b.width * b.height) >= 0.8) {
            outer.push(id);
            return;
          }
          if (b.x <= r.x && b.y <= r.y && bx2 >= rx2 && by2 >= ry2) deepestContaining = id;
        }
      }
    }
    const kids = n.children;
    if (!kids?.length) return;
    for (let i = 0; i < kids.length; i++) walk(kids[i]);
  };
  walk(artboard);
  if (outer.length) return outer;
  return deepestContaining ? [deepestContaining] : [];
}

// ---------------------------------------------------------------------------------------------
// Talking to the server

async function post(body) {
  const r = await api("/api/board/comment", { id: B.id, ...body });
  await loadComments();
  return r;
}

/**
 * Human-first comment posting: posts immediately to the board (and syncs online when synced).
 * Supports @human mentions (`mentions`) and strictly active-connection-only local agent dispatch (`to`).
 */
async function add(thread, text, to, mentions) {
  try {
    const extra = { ...(to?.length ? { to } : {}), ...(mentions?.length ? { mentions } : {}) };
    if (thread) {
      await post({ do: "reply", comment: thread.id, text, ...extra });
    } else {
      const d = B.draft;
      const anchor = d.rect ? { artboard: d.artboard, rect: d.rect, layers: d.layers } : { layer: d.layer, at: d.at };
      const res = await post({ do: "new", anchor, text, ...extra });
      bset({ draft: null, thread: res?.thread?.id ?? null });
    }
    return true;
  } catch (e) {
    fail(e, "Couldn't save the comment");
    return false;
  }
}

async function dispatchThread(thread, agentKey) {
  try {
    await post({ do: "dispatch", threads: [thread.id], to: [agentKey] });
    toast({ kind: "ok", icon: "comment", title: `Sent to ${agentName(agentKey)}`, text: "Its reply will appear in this thread." });
  } catch (e) {
    fail(e, "Couldn't send to agent");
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
  notify(["comments"]);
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
    notify(["comments"]);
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
  const [, setSendTick] = useState(0);
  // While a thread waits on an agent (or the person is picking one), ask which agents are connected and what they're doing.
  useEffect(() => {
    loadLive();
    const t = setInterval(() => {
      const ts = B.comments.threads;
      if (ts.some((x) => waitingOn(x).length) || activePickers > 0 || B.thread || B.draft) loadLive();
      if (ts.some((x) => x.messages.some((m) => Object.values(m.delivery ?? {}).some((d) => d.status === "sending" && Date.now() - Date.parse(d.at) < 55_000)))) {
        setSendTick((n) => n + 1);
      }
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
  const cr = getCanvasRect();
  const margin = 120;
  return html`
    ${area && html`<div class="bd-carea" style=${{ left: area.x + "px", top: area.y + "px", width: area.width + "px", height: area.height + "px" }}></div>`}
    ${!busy &&
    threads.map((t) => {
      if (t.id !== b.thread && t.anchor.artboard && cr.width > 0) {
        const ab = screenBox(t.anchor.artboard);
        if (ab && (ab.x + ab.width < -margin || ab.x > cr.width + margin || ab.y + ab.height < -margin || ab.y > cr.height + margin)) return null;
      }
      const p = pinPoint(t.anchor);
      if (!p) return null;
      if (t.id !== b.thread && cr.width > 0 && (p.x < -margin || p.x > cr.width + margin || p.y < -margin || p.y > cr.height + margin)) return null;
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

/** Who gets the comments that don't tag anyone: the board's agents, and the other connected ones. */
function ToPop({ list, plan }) {
  useEffect(() => {
    activePickers++;
    return () => {
      activePickers = Math.max(0, activePickers - 1);
    };
  }, []);
  const active = ownActiveAgents();
  // Snapshot initial selection & agent order ONCE on open so toggling recipients never jumps rows
  // out from under the pointer until the menu closes and reopens.
  const orderRef = useRef(null);
  if (!orderRef.current) {
    const initialSel = new Set(plan.to);
    orderRef.current = active
      .slice()
      .sort((a, b) => Number(initialSel.has(b.key)) - Number(initialSel.has(a.key)))
      .map((a) => a.key);
  }
  const byKey = new Map(active.map((a) => [a.key, a]));
  const ordered = [
    ...orderRef.current.map((k) => byKey.get(k)).filter(Boolean),
    ...active.filter((a) => !orderRef.current.includes(a.key)),
  ];
  const [focusIdx, setFocusIdx] = useState(0);
  const toggle = (key) => {
    const now = new Set(chosenTo(list));
    now.has(key) ? now.delete(key) : now.add(key);
    Object.assign(sendTo, { board: B.id, keys: [...now] });
    bset({});
  };
  const onKey = (e) => {
    if (!ordered.length) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      e.stopPropagation();
      setFocusIdx((i) => (i + 1) % ordered.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      e.stopPropagation();
      setFocusIdx((i) => (i - 1 + ordered.length) % ordered.length);
    } else if ((e.key === "Enter" || e.key === " ") && ordered[focusIdx]) {
      e.preventDefault();
      e.stopPropagation();
      toggle(ordered[focusIdx].key);
    }
  };
  const row = (a, hint, i) => html`<button key=${a.key} role="menuitemcheckbox" aria-checked=${plan.to.includes(a.key)} class="${plan.to.includes(a.key) ? "on" : ""} ${i === focusIdx ? "kb-active" : ""}" onMouseEnter=${() => setFocusIdx(i)} onClick=${() => toggle(a.key)}>
    <span class="box">${plan.to.includes(a.key) && html`<${Icon} n="check" s=${11} w=${2.6} />`}</span>
    <${AgentMark} a=${a} s=${13} />
    <span class="bd-picker-info"><span class="nm">${a.name}</span><span class="k">${hint}</span></span>
  </button>`;
  const tagged = [...new Set(list.flatMap(({ m }) => m.to ?? []))];
  return html`<div class="bd-sendbar-pop bd-picker" role="menu" data-stable-picker="1" tabIndex=${-1} onKeyDown=${onKey}>
    ${plan.untagged
      ? html`${ordered.map((a, i) => row(a, agentSubtitle(a), i))}
        ${!ordered.length && html`<p class="bd-sent">No agents with an active connection right now. Connect Claude Code, Codex, Antigravity, or opencode via MCP.</p>`}`
      : null}
    ${tagged.length > 0 && html`<p class="bd-sendbar-note">${plan.untagged ? "Comments that @ an agent go to it." : `Each comment goes to the agent it tags: ${tagged.map((k) => agentName(k)).join(", ")}.`}</p>`}
  </div>`;
}

/** A thread beside its pin: the messages, how each was sent, and a box to answer in. */
function ThreadCard({ t, at }) {
  const ref = useRef();
  const msgsRef = useRef();
  const stickToBottom = useRef(true);
  const workingCount = t ? waitingOn(t).length : 0;
  // Beside the pin, kept inside the canvas and clear of the bottom floating toolbar dock.
  useLayoutEffect(() => {
    const el = ref.current;
    const c = canvasEl.current;
    if (!el || !c) return;
    const W = c.clientWidth;
    const H = c.clientHeight;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const bottomClear = 68;
    let left = at.x + 30;
    if (left + w > W - 10) left = Math.max(10, at.x - w - 12);
    const top = Math.max(12, Math.min(at.y - 24, Math.max(12, H - h - bottomClear)));
    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
  }, [at?.x, at?.y, t?.id, t?.messages.length, workingCount]);
  useLayoutEffect(() => {
    if (t) markSeen(t);
  }, [t?.messages.length]);
  useLayoutEffect(() => {
    stickToBottom.current = true;
    const el = msgsRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [t?.id]);
  useLayoutEffect(() => {
    const el = msgsRef.current;
    if (el && stickToBottom.current) el.scrollTop = el.scrollHeight;
  }, [t?.messages.length, workingCount]);
  const onMsgsScroll = (e) => {
    const el = e.currentTarget;
    stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24;
  };
  const askDispatch = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    void loadLive();
    const list = ownActiveAgents();
    if (!list.length) {
      toast({ kind: "info", title: "No connected agents", text: "Only agents with an active connection can be tagged or dispatched to. Connect Claude Code, Codex, Antigravity, or opencode via MCP." });
      return;
    }
    openMenu(
      r.left,
      r.bottom + 4,
      list.map((a) => ({
        label: `${a.name} (${agentSubtitle(a) || "live"})`,
        icon: "spark",
        run: () => dispatchThread(t, a.key),
      })),
    );
  };
  const anchor = t?.anchor ?? B.draft;
  return html`<div class="bd-thread" ref=${ref} onPointerDown=${stop} onWheel=${stop} onDblClick=${stop} onContextMenu=${stop} role="dialog" aria-label="Comment">
    <header>
      <span class="t" title=${anchorLabel(anchor)}>${anchorLabel(anchor)}</span>
      ${t &&
      html`${!t.resolved && !allPending(t) && html`<button class="icon-btn sm" title="Send this comment to one of your local agents" onClick=${askDispatch}><${Icon} n="spark" s=${14} /></button>`}
        ${t.resolved
          ? html`<button class="btn sm ghost bd-reopen" onClick=${() => resolve(t)}>Reopen</button>`
          : !allPending(t) && html`<button class="icon-btn sm" title="Resolve" onClick=${() => resolve(t)}><${Icon} n="check" s=${14} /></button>`}
        <button class="icon-btn sm" title="Delete" onClick=${(e) => askDelete(t, e)}><${Icon} n="trash" s=${14} /></button>`}
      <button class="icon-btn sm" title="Close (Esc)" onClick=${closeThread}><${Icon} n="x" s=${14} /></button>
    </header>
    ${t && html`<div class="bd-msgs" ref=${msgsRef} onScroll=${onMsgsScroll}>${inOrder(t).map((m) => html`<${Message} key=${m.id} t=${t} m=${m} />`)}${waitingOn(t).map((w) => html`<${Working} key=${w.key} w=${w} />`)}</div>`}
    ${t?.resolved && html`<p class="bd-resolved">Resolved by ${t.resolved.by === "person" ? "you" : t.resolved.byName || agentName(t.resolved.by)}, ${ago(t.resolved.at)}${ago(t.resolved.at) === "now" ? "" : " ago"}</p>`}
    <${Composer} t=${t} anchor=${anchor} />
  </div>`;
}

/** An agent at work on the thread: its name, and three dots that keep time. */
function Working({ w }) {
  const a = B.comments.agents?.[w.key] ?? ownActiveAgents().find((o) => o.key === w.key);
  const name = agentName(w.key);
  const say = { working: `${name} is working on it`, finishing: `${name} is finishing something else, then it's yours` }[w.doing] || `${name} is working on it`;
  return html`<div class="bd-working-on ${w.doing}" aria-live="polite">
    <${AgentMark} a=${a ?? { key: w.key, name }} s=${12} />
    <span class="t">${say}</span>
    <span class="bd-dots" aria-hidden="true"><i></i><i></i><i></i></span>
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

/** How sending a message to one of your local agents went, in a few quiet words. */
function DeliveryLine({ t, m, k }) {
  const d = m.delivery?.[k] ?? { status: "sending", at: m.createdAt };
  const who = agentName(k);
  const again = html` · <button class="bd-link" onClick=${() => retry(t, m, k)}>Try again</button>`;
  const app = S.opts?.appName ?? "Glassine";
  if (d.status === "delivered") {
    const via = { channel: `its ${app} channel`, wait: "board_wait_comments", task: "board_listen", codex: "Codex's queue", opencode: "opencode", cli: "local CLI" }[d.via] ?? "the bridge";
    return html`<p class="bd-sent" title=${`Delivered to your local ${who} through ${via}`}>Sent to ${who}</p>`;
  }
  if (d.status === "queued") return html`<p class="bd-sent" title=${`${who} gets this the next time it uses ${app}. Claude Code gets comments right away once it has called board_listen; Codex and opencode get them by themselves.`}>Queued for ${who}: it gets this on its next ${app} step</p>`;
  if (d.status === "sending" && !stale(d)) return html`<p class="bd-sent">Sending to ${who}…</p>`;
  const why = d.status === "sending" ? "it didn't finish sending" : d.error || "something went wrong";
  return html`<p class="bd-sent failed"><i></i>Couldn't reach ${who}: ${why}${again}</p>`;
}

/**
 * The box to write in. A comment is just a comment; an agent tagged with @ gets it (over the
 * bridge) and answers. Nothing goes to anyone who isn't tagged.
 */
function Composer({ t, anchor }) {
  const [text, setText] = useState("");
  const pickedAgents = useRef({});
  const pickedPeople = useRef({});
  const [picking, setPicking] = useState(null);
  const [active, setActive] = useState(0);
  const [busy, setBusy] = useState(false);
  const area = useRef();
  const caretAt = useRef(null);
  const mirror = useRef();
  useLayoutEffect(() => {
    const t = area.current;
    const m = mirror.current;
    if (!t || !m) return;
    const cs = getComputedStyle(t);
    for (const k of ["fontFamily", "fontSize", "fontWeight", "fontStyle", "lineHeight", "letterSpacing", "wordSpacing", "paddingTop", "paddingRight", "paddingBottom", "paddingLeft", "textIndent", "tabSize"]) m.style[k] = cs[k];
  }, []);
  useLayoutEffect(() => {
    const el = area.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 150)}px`;
    if (mirror.current) mirror.current.scrollTop = el.scrollTop;
  }, [text]);
  useLayoutEffect(() => {
    area.current?.focus();
  }, [t?.id]);
  useLayoutEffect(() => {
    if (caretAt.current === null || !area.current) return;
    area.current.setSelectionRange(caretAt.current, caretAt.current);
    caretAt.current = null;
  }, [text]);
  // Unified @ options: humans on this board + ONLY agents with an active WS connection.
  const peopleOpts = taggablePeople().map((p) => ({ kindType: "person", key: p.id, name: p.name, email: p.email, image: p.image, role: p.role }));
  const agentOpts = ownActiveAgents().map((a) => ({ kindType: "agent", ...a }));
  const all = [...peopleOpts, ...agentOpts];
  const q = (picking?.q ?? "").toLowerCase();
  const options = all.filter((o) =>
    !q
      ? true
      : o.kindType === "person"
        ? (o.name ?? "").toLowerCase().includes(q) || (o.email ?? "").toLowerCase().includes(q)
        : (o.name ?? "").toLowerCase().includes(q) || kindName(o.kind).toLowerCase().includes(q) || (o.folder ?? "").toLowerCase().includes(q),
  );
  useEffect(() => {
    if (picking) loadLive();
  }, [Boolean(picking)]);
  const pick = (item) => {
    const before = text.slice(0, picking.at);
    const after = text.slice(picking.at + 1 + picking.q.length).replace(/^\s*/, "");
    setText(`${before}@${item.name} ${after}`);
    if (item.kindType === "person") pickedPeople.current[item.name.toLowerCase()] = item.key;
    else pickedAgents.current[item.name.toLowerCase()] = item.key;
    caretAt.current = before.length + item.name.length + 2;
    setPicking(null);
    area.current?.focus();
  };
  const taggedAgents = (words) => {
    const activeKeys = new Set(ownActiveAgents().map((a) => a.key));
    const lower = words.toLowerCase();
    const fromList = Object.entries(pickedAgents.current)
      .filter(([name, key]) => activeKeys.has(key) && lower.includes(`@${name}`))
      .map(([, key]) => key);
    return [...new Set([...mentioned(words), ...fromList])].filter((k) => activeKeys.has(k));
  };
  const taggedPeople = (words) => {
    const lower = words.toLowerCase();
    const fromList = Object.entries(pickedPeople.current)
      .filter(([name]) => lower.includes(`@${name}`))
      .map(([, id]) => id);
    return [...new Set([...mentionedPeople(words), ...fromList])];
  };
  const go = async () => {
    const words = text.trim();
    if (!words || busy) return;
    setBusy(true);
    const ok = await add(t, words, taggedAgents(words), taggedPeople(words));
    setBusy(false);
    if (ok) {
      setText("");
      pickedAgents.current = {};
      pickedPeople.current = {};
    }
  };
  const onInput = (e) => {
    const v = e.target.value;
    setText(v);
    const caret = e.target.selectionStart ?? v.length;
    const m = /(^|\s)@([^\s@]*)$/.exec(v.slice(0, caret));
    if (m) {
      setPicking({ at: caret - m[2].length - 1, q: m[2] });
      setActive(0);
    } else if (picking) setPicking(null);
  };
  const onKey = (e) => {
    e.stopPropagation();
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
      go();
    }
  };
  const askingAgents = taggedAgents(text);
  const askingPeople = taggedPeople(text);
  const personName = (id) => (live.people ?? []).find((p) => p.id === id)?.name || "someone";
  return html`<div class="bd-compose">
    ${picking &&
    html`<div class="bd-picker" role="listbox">
      ${options.length
        ? options.map((item, i) => {
            const prev = i > 0 ? options[i - 1] : null;
            const head =
              item.kindType === "person" && (!prev || prev.kindType !== "person")
                ? html`<p class=${`bd-picker-head ${i > 0 ? "sep" : ""}`}>People</p>`
                : item.kindType === "agent" && (!prev || prev.kindType !== "agent")
                  ? html`<p class=${`bd-picker-head ${i > 0 ? "sep" : ""}`}>Connected agents</p>`
                  : null;
            return html`${head}
              <button key=${`${item.kindType}:${item.key}`} role="option" aria-selected=${i === active} class=${i === active ? "act" : ""} onPointerDown=${(e) => e.preventDefault()} onClick=${() => pick(item)}>
                ${item.kindType === "person"
                  ? html`<${Avatar} user=${{ id: item.key, name: item.name, email: item.email, image: item.image }} cls="av" />`
                  : html`<${AgentMark} a=${item} s=${13} />`}
                <span class="bd-picker-info">
                  <span class="nm">${item.name}</span>
                  <span class="k">${item.kindType === "person" ? item.email || item.role : agentSubtitle(item) || "Live"}</span>
                </span>
              </button>`;
          })
        : html`<p class="bd-sent">No matching people or actively connected agents.</p>`}
    </div>`}
    <div class="bd-compose-box" onPointerDown=${(e) => e.target === e.currentTarget && (e.preventDefault(), area.current?.focus())}>
      <div class="bd-compose-field">
        <textarea ref=${area} class="bd-compose-input" rows="1" placeholder=${t ? "Reply, or @ a person or live agent" : "Add a comment, or @ a person or live agent"} value=${text} onInput=${onInput} onKeyDown=${onKey}
          onScroll=${(e) => mirror.current && (mirror.current.scrollTop = e.target.scrollTop)}></textarea>
        <div class="bd-compose-mirror" ref=${mirror} aria-hidden="true">${withMentions(text)}${"\u200b"}</div>
      </div>
      ${(askingAgents.length > 0 || askingPeople.length > 0) &&
      html`<div class="bd-compose-row">
        ${askingPeople.length > 0 && html`<span class="to">Mentioning ${askingPeople.map(personName).join(", ")}</span>`}
        ${askingAgents.length > 0 && html`<span class="to" title=${`Dispatches over the live bridge to ${askingAgents.map((k) => agentName(k)).join(", ")}`}>To ${askingAgents.map((k) => agentName(k)).join(", ")}</span>`}
      </div>`}
      <button class="bd-send ${text.trim() ? "ready" : ""}" disabled=${!text.trim() || busy} onClick=${go}
        title=${`Post comment (⏎) · ⇧⏎ for a new line`} aria-label=${t ? "Post reply" : "Post comment"}>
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
  const list = ownActiveAgents();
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
              <span>Pin feedback on any layer for teammates, clients, or your connected agents.</span>
              <button class="btn sm" onClick=${() => bset({ tool: "comment" })}>Add a comment<kbd>C</kbd></button>
            </div>`}
    </div>
    ${list.length > 0 &&
    html`<div class="bd-cagents">
      <div class="bd-head"><h3>Connected agents</h3></div>
      ${list.map((a) => html`<${ConnectedAgentRow} key=${a.key} a=${a} />`)}
    </div>`}
  </div>`;
}

/** One actively connected local agent in the footer, with inline rename for clean @mentions. */
function ConnectedAgentRow({ a }) {
  const [editing, setEditing] = useState(false);
  const [val, setVal] = useState(a.name);
  const inputRef = useRef();
  useEffect(() => {
    if (!editing) setVal(a.name);
  }, [a.name, editing]);
  useLayoutEffect(() => {
    if (editing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [editing]);
  const save = async () => {
    const next = val.trim().replace(/^@+/, "");
    setEditing(false);
    if (!next || next === a.name) {
      setVal(a.name);
      return;
    }
    try {
      await api("/api/bridge/rename", { connectionId: a.key, name: next, boardId: B.id });
      await loadLive();
    } catch (e) {
      setVal(a.name);
      fail(e, "Couldn't rename the agent");
    }
  };
  const onKey = (e) => {
    e.stopPropagation();
    if (e.key === "Enter") {
      e.preventDefault();
      void save();
    } else if (e.key === "Escape") {
      e.preventDefault();
      setEditing(false);
      setVal(a.name);
    }
  };
  return html`<div class="bd-cagent" title=${`${a.name} · ${agentSubtitle(a)} (${a.wakeMode})`}>
    <${AgentMark} a=${a} s=${12} />
    ${editing
      ? html`<input ref=${inputRef} class="bd-cagent-edit" value=${val} maxLength=${48} onInput=${(e) => setVal(e.target.value)} onKeyDown=${onKey} onBlur=${save} aria-label="Rename connected agent" />`
      : html`<span class="nm" onDblClick=${() => setEditing(true)} title="Double-click to rename">${a.name}</span>
          <span class="k">${agentSubtitle(a)}</span>
          <button class="icon-btn xs bd-cagent-ren" title="Rename agent" aria-label=${`Rename ${a.name}`} onClick=${() => setEditing(true)}><${Icon} n="pen" s=${11} /></button>`}
  </div>`;
}

/** Comments open on the board (for the tab's count). */
export const openCount = () => B.comments.threads.filter((t) => !t.resolved).length;
