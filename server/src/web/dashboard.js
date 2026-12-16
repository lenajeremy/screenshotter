/**
 * Glassine Web Dashboard (`/boards`): the Mac app's Home in a browser, the same layout, classes and
 * words (src/studio/ui/app.js and board-library.js). Recently edited is your boards and the ones
 * shared with you; Shared with you is your teams' boards; a team in the sidebar shows its boards.
 * Connect an AI app (`/connect`) is how to use the boards from Claude and ChatGPT, and what's connected.
 * Thumbnails are the boards' uploaded snapshots, or the first artboard drawn live.
 */
import { applyBoardHead, emblemOf, faceOf, playLayers, pxNum, renderNodeTree, when } from "./render.js";

const root = document.getElementById("app");
const boot = window.__GLASSINE__ || { appName: "Glassine" };
const remembered = (k, ok, d) => {
  try {
    const v = localStorage.getItem(k);
    return ok.includes(v) ? v : d;
  } catch {
    return d;
  }
};
const remember = (k, v) => {
  try {
    localStorage.setItem(k, v);
  } catch {}
};

const state = {
  me: null,
  boards: { personal: [], sharedWithMe: [], teamBoards: [] },
  nav: boot.nav === "connect" ? "connect" : "recents", // "recents" | "connect" | "team:<id>"
  app: remembered("gl:web:connect", ["claude", "chatgpt", "other"], "claude"),
  connections: null, // the apps connected, once they're known
  allowance: null, // whether the plan has it, and the month's tool calls: { plan, included, used, limit, resetsAt }
  tab: remembered("gl:web:tab", ["recent", "shared"], "recent"),
  sort: remembered("gl:web:sort", ["edited", "name"], "edited"),
  view: remembered("gl:web:view", ["grid", "list"], "grid"),
  q: "",
  menuOpen: false,
  loading: true,
  error: "",
};

const h = (tag, props = {}, ...children) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k === "style" && typeof v === "object") Object.assign(el.style, v);
    else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2).toLowerCase(), v);
    else el.setAttribute(k, v === true ? "" : String(v));
  }
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.appendChild(typeof c === "string" || typeof c === "number" ? document.createTextNode(String(c)) : c);
  }
  return el;
};

// The Mac app's icons (src/studio/ui/icons.js), drawn the same way.
const P = {
  history: '<path d="M3.5 12a8.5 8.5 0 1 0 2.5-6"/><path d="M3.5 4v4.5H8"/><path d="M12 7.5V12l3 2"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
  grid: '<rect x="4" y="4" width="7" height="7" rx="1.8"/><rect x="13" y="4" width="7" height="7" rx="1.8"/><rect x="4" y="13" width="7" height="7" rx="1.8"/><rect x="13" y="13" width="7" height="7" rx="1.8"/>',
  list: '<path d="M9.5 6.5H20M9.5 12H20M9.5 17.5H20"/><path d="M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01" stroke-width="2.4"/>',
  down: '<path d="M6 9l6 6 6-6"/>',
  logout: '<path d="M9.5 4.5H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h3.5"/><path d="M15.5 8l4 4-4 4"/><path d="M19.5 12H9.5"/>',
  frame: '<path d="M8 3.5v17M16 3.5v17M3.5 8h17M3.5 16h17"/>',
  out: '<path d="M7 17 17 7M8 7h9v9"/>',
  plug: '<path d="M9 3.5V8M15 3.5V8"/><path d="M6.5 8h11v3.5a5.5 5.5 0 0 1-11 0z"/><path d="M12 17v3.5"/>',
  copy: '<rect x="8.5" y="8.5" width="11.5" height="11.5" rx="2.6"/><path d="M15.5 8.5V6.6A2.6 2.6 0 0 0 12.9 4H6.6A2.6 2.6 0 0 0 4 6.6v6.3a2.6 2.6 0 0 0 2.6 2.6h1.9"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
};
const ico = (n, s = 16, w = 1.7) => {
  const span = document.createElement("span");
  span.style.display = "inline-flex";
  span.innerHTML = `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${P[n] ?? ""}</svg>`;
  return span.firstChild;
};

/** An app's own mark (Claude, ChatGPT), or a plug for one we don't know. */
const appMark = (mark, s = 16) => {
  if (!boot.marks?.[mark]) return ico("plug", s);
  const span = document.createElement("span");
  span.innerHTML = `<svg width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true">${boot.marks[mark]}</svg>`;
  return span.firstChild;
};

/** A person: their photo, or their animal. */
function avatar(user, size = 22) {
  const style = { width: `${size}px`, height: `${size}px`, borderRadius: "50%", flex: "none" };
  if (user?.image) return h("img", { src: user.image, alt: "", style: { ...style, objectFit: "cover" } });
  const f = faceOf(user);
  return h("span", { "aria-hidden": "true", style: { ...style, display: "grid", placeItems: "center", background: f.tint, fontSize: `${Math.round(size * 0.55)}px`, lineHeight: 1 } }, f.emoji);
}
const teamMark = (team) => {
  const f = emblemOf(team);
  return h("i", { class: "team-mark", "aria-hidden": "true", style: { background: f.tint } }, f.emoji);
};

const artboards = (n) => `${n} artboard${n === 1 ? "" : "s"}`;

/** What the current view lists, each board with the line under its name. */
function boardsInView() {
  const teams = state.me?.teams ?? [];
  const teamName = (id) => teams.find((t) => t.id === id)?.name;
  const mine = state.boards.personal.map((b) => ({ ...b, meta: [artboards(b.artboardCount ?? 0), `Edited ${when(b.updatedAt)}`] }));
  const shared = state.boards.sharedWithMe.map((b) => ({ ...b, meta: [`Shared by ${b.ownerName || b.ownerEmail || "a teammate"}`, `Edited ${when(b.updatedAt)}`] }));
  const team = state.boards.teamBoards.map((b) => ({ ...b, meta: [b.teamName || teamName(b.teamId) || "Team", `Edited ${when(b.updatedAt)}`] }));
  let list;
  if (state.nav.startsWith("team:")) {
    const id = state.nav.slice(5);
    list = team.filter((b) => b.teamId === id).map((b) => ({ ...b, meta: [artboards(b.artboardCount ?? 0), `Edited ${when(b.updatedAt)}`] }));
  } else list = state.tab === "shared" ? team : [...mine, ...shared];
  const q = state.q.trim().toLowerCase();
  if (q) list = list.filter((b) => (b.name || "").toLowerCase().includes(q));
  if (state.sort === "name") list.sort((a, b) => (a.name || "").localeCompare(b.name || "", undefined, { sensitivity: "base", numeric: true }));
  else list.sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")));
  return list;
}

async function signOut() {
  await fetch("/signout", { method: "POST", credentials: "same-origin" });
  location.replace("/");
}

const go = (nav) => {
  state.nav = nav;
  state.menuOpen = false;
  const path = nav === "connect" ? "/connect" : "/boards";
  if (location.pathname !== path) history.pushState(null, "", path);
  render();
};
addEventListener("popstate", () => {
  state.nav = location.pathname === "/connect" ? "connect" : "recents";
  render();
});

/** How to add the server's address to each app, in the words on that app's own buttons. */
const link = (href, words) => h("a", { href, target: "_blank", rel: "noopener" }, words);
const APPS = [
  {
    id: "claude",
    label: "Claude",
    steps: [
      () => ["Open ", link("https://claude.ai/customize/connectors", "Connectors in Claude"), "."],
      () => ["Choose ", h("b", {}, "Add"), ", then ", h("b", {}, "Add custom connector"), "."],
      () => ["Paste the server address, choose ", h("b", {}, "Continue"), ", then ", h("b", {}, "Add"), "."],
      () => ["Choose ", h("b", {}, "Connect"), ", sign in to Glassine and allow it."],
    ],
    after: "It then works in Claude on the web, on your computer and on your phone. On a Team or Enterprise plan, an owner has to add it for everyone first.",
  },
  {
    id: "chatgpt",
    label: "ChatGPT",
    steps: [
      () => ["Open ", link("https://chatgpt.com/plugins", "Plugins in ChatGPT"), " on the web."],
      () => ["Choose ", h("b", {}, "+"), ", then ", h("b", {}, "Add custom MCP server"), "."],
      () => ["Name it Glassine, paste the server address as the ", h("b", {}, "Server URL"), " and pick ", h("b", {}, "OAuth"), "."],
      () => ["Choose ", h("b", {}, "I understand and want to continue"), ", then ", h("b", {}, "Create as a plugin"), "."],
      () => ["Install it, sign in to Glassine and allow it. In a chat, type ", h("b", {}, "@"), " and pick Glassine."],
    ],
    after: "ChatGPT supports servers you add yourself on the web. They may not show up in its phone app.",
  },
  {
    id: "other",
    label: "Other",
    steps: [() => ["Add a remote MCP server in your app and paste the server address."], () => ["Sign in to Glassine when it asks, and allow it."]],
    after: "On a computer with the Glassine app, connect agents like Claude Code from the app instead. They can then use files on that computer too.",
  },
];

async function loadConnections() {
  const r = await fetch("/api/connections", { credentials: "same-origin" }).catch(() => null);
  if (!r?.ok) return;
  const was = state.allowance?.included;
  ({ connections: state.connections, allowance: state.allowance } = await r.json());
  if (state.nav === "connect" && was !== state.allowance.included) render();
  else renderConnections();
}
let asked = false;
// Someone who went off to connect an app comes back to see it listed.
addEventListener("focus", () => state.nav === "connect" && loadConnections());

function connectView() {
  if (!state.allowance) return h("div", { class: "home-scroll" });
  // Part of Pro: someone on Free sees what it is and where the plans are, not steps that end in a no.
  if (!state.allowance.included) {
    return h("div", { class: "home-scroll" },
      h("div", { class: "cn" },
        h("p", { class: "cn-lead" }, "Make and edit your boards from Claude or ChatGPT, wherever you are. Your computer can be off."),
        h("div", { class: "cn-pro" },
          h("span", { class: "cn-marks" }, h("span", { class: "cn-mark" }, appMark("claude", 18)), h("span", { class: "cn-mark" }, appMark("chatgpt", 18))),
          h("div", {}, h("b", {}, "This is part of Pro"), h("span", {}, `Up to ${state.allowance.limit.toLocaleString("en-US")} tool calls a month`)),
          h("a", { class: "btn primary", href: "/#pricing" }, "See Pro"),
        ),
        h("p", { class: "cn-after" }, "You're on the Free plan. Agents on your computer, like Claude Code, still work with the Glassine app for free."),
        h("section", { id: "connections" }),
      ),
    );
  }
  const app = APPS.find((a) => a.id === state.app) ?? APPS[0];
  const copied = h("button", { class: "btn", onClick: async () => {
    const ok = await navigator.clipboard.writeText(boot.mcpUrl).then(() => true, () => false);
    if (!ok) return getSelection().selectAllChildren(document.getElementById("mcp-url"));
    copied.replaceChildren(ico("check", 13, 2), "Copied");
    setTimeout(() => copied.replaceChildren(ico("copy", 13), "Copy"), 1600);
  } }, ico("copy", 13), "Copy");
  return h("div", { class: "home-scroll" },
    h("div", { class: "cn" },
      h("p", { class: "cn-lead" }, "Make and edit your boards from Claude or ChatGPT, wherever you are. Your computer can be off."),
      h("h2", {}, "Server address"),
      h("div", { class: "cn-url" }, h("code", { id: "mcp-url" }, boot.mcpUrl), copied),
      h("div", { class: "cn-tabs", role: "tablist", "aria-label": "App" },
        ...APPS.map((a) => h("button", { role: "tab", "aria-selected": String(a === app), class: a === app ? "on" : "", onClick: () => { state.app = a.id; remember("gl:web:connect", a.id); render(); } }, appMark(a.id, 14), a.label)),
      ),
      h("ol", { class: "cn-steps" }, ...app.steps.map((s) => h("li", {}, h("span", {}, ...s())))),
      h("p", { class: "cn-after" }, app.after),
      h("section", { id: "connections" }),
    ),
  );
}

function renderConnections() {
  const host = document.getElementById("connections");
  if (!host) return;
  const list = state.connections;
  host.replaceChildren();
  const a = state.allowance;
  if (a?.included) {
    const n = (x) => x.toLocaleString("en-US");
    const resets = new Date(a.resetsAt).toLocaleDateString("en-US", { day: "numeric", month: "long", timeZone: "UTC" });
    host.append(
      h("h2", {}, "This month"),
      h("div", { class: "cn-use" },
        h("div", { class: "cn-use-top" }, h("b", {}, `${n(a.used)} of ${n(a.limit)} tool calls`), h("span", {}, a.used < a.limit ? `Starts again on ${resets}` : `All used. Starts again on ${resets}`)),
        h("div", { class: "cn-bar", role: "meter", "aria-label": "Tool calls used this month", "aria-valuemin": "0", "aria-valuemax": a.limit, "aria-valuenow": String(a.used) }, h("i", { style: { width: `${Math.min(100, (a.used / a.limit) * 100)}%` } })),
      ),
      h("p", { class: "cn-after" }, "Each time an app reads, changes or draws a board counts as one."),
    );
  }
  if (!list?.length) return;
  host.append(
    h("h2", {}, "Connected"),
    h("div", { class: "cn-list" },
      ...list.map((a) => h("div", { class: "cn-row" },
        h("span", { class: "cn-mark" }, appMark(a.mark, 18)),
        h("div", {}, h("b", {}, a.name), h("span", {}, [a.known ? null : a.host, a.lastUsed ? `Last used ${when(a.lastUsed)}` : `Connected ${when(a.since)}`].filter(Boolean).join(" · "))),
        h("button", { class: "btn", "aria-label": `Disconnect ${a.name}`, onClick: async (e) => {
          e.currentTarget.disabled = true;
          await fetch(`/api/connections/${encodeURIComponent(a.id)}`, { method: "DELETE", credentials: "same-origin" }).catch(() => undefined);
          loadConnections();
        } }, "Disconnect"),
      )),
    ),
  );
}

function render() {
  root.textContent = "";
  if (state.loading) return root.appendChild(h("div", { class: "gl-boot" }, ""));
  if (state.error) return root.appendChild(h("div", { class: "gl-boot" }, state.error));
  const user = state.me?.user;
  const teams = state.me?.teams ?? [];
  const activeTeam = state.nav.startsWith("team:") ? teams.find((t) => t.id === state.nav.slice(5)) : null;

  const side = h("aside", { class: "home-side" },
    h("div", { class: "home-acct-wrap" },
      h("button", { class: "home-account", onClick: () => { state.menuOpen = !state.menuOpen; render(); } },
        avatar(user, 22),
        h("b", {}, user?.name || user?.email || "Account"),
        ico("down", 11, 2),
      ),
      state.menuOpen && h("div", { class: "home-acct-menu" },
        h("div", { class: "home-acct-meta" }, h("b", {}, user?.name || user?.email || ""), user?.email || ""),
        h("button", { class: "home-acct-item", onClick: signOut }, ico("logout", 14), "Sign out"),
      ),
    ),
    h("label", { class: "home-search" },
      ico("search", 13, 1.8),
      h("input", { type: "search", placeholder: "Search boards", "aria-label": "Search boards", value: state.q, onInput: (e) => { state.q = e.target.value; if (state.nav === "connect" && state.q.trim()) { go("recents"); const box = document.querySelector(".home-search input"); box.focus(); box.setSelectionRange(state.q.length, state.q.length); } else renderBoards(); } }),
    ),
    h("nav", { class: "home-nav" },
      h("button", { class: state.nav === "recents" ? "on" : "", onClick: () => go("recents") }, ico("history", 15), "Recents"),
      boot.mcpUrl && h("button", { class: state.nav === "connect" ? "on" : "", onClick: () => go("connect") }, ico("plug", 15), "Connect an AI app"),
    ),
    teams.length > 0 && h("div", { class: "home-rule" }),
    teams.length > 0 && h("div", { class: "home-sec-row" }, h("p", { class: "home-sec" }, "Teams")),
    teams.length > 0 && h("nav", { class: "home-nav home-teams" },
      ...teams.map((t) => h("button", { class: state.nav === `team:${t.id}` ? "on" : "", onClick: () => go(`team:${t.id}`) }, teamMark(t), h("span", { class: "grow" }, t.name))),
    ),
  );

  const connecting = state.nav === "connect";
  const main = h("main", { class: "home-main" },
    h("header", { class: "home-head" },
      h("h1", {}, connecting ? "Connect an AI app" : activeTeam ? activeTeam.name : state.q.trim() ? "Search" : "Recents"),
      h("span", { class: "spacer" }),
      h("a", { class: "btn", href: "/downloads/" }, "Get Mac app"),
      h("a", { class: "btn primary", href: "glassine://open" }, "Open in Glassine", ico("out", 12, 2)),
    ),
    connecting && connectView(),
    !connecting && h("div", { class: "home-filters" },
      !activeTeam && h("div", { class: "home-tabs", role: "tablist" },
        ...[["recent", "Recently edited"], ["shared", "Shared with you"]].map(([id, label]) =>
          h("button", { role: "tab", "aria-selected": String(state.tab === id), class: state.tab === id ? "on" : "", onClick: () => { state.tab = id; remember("gl:web:tab", id); render(); } }, label),
        ),
      ),
      h("span", { class: "spacer" }),
      h("label", { class: "home-sort" },
        state.sort === "name" ? "Name" : "Last edited", ico("down", 11, 2),
        h("select", { "aria-label": "Sort boards", onChange: (e) => { state.sort = e.target.value; remember("gl:web:sort", state.sort); render(); } },
          h("option", { value: "edited", selected: state.sort === "edited" }, "Last edited"),
          h("option", { value: "name", selected: state.sort === "name" }, "Name"),
        ),
      ),
      h("div", { class: "home-view", role: "group", "aria-label": "View" },
        ...["grid", "list"].map((v) => h("button", { class: state.view === v ? "on" : "", title: v === "grid" ? "Grid" : "List", "aria-pressed": String(state.view === v), onClick: () => { state.view = v; remember("gl:web:view", v); render(); } }, ico(v, 14))),
      ),
    ),
    !connecting && h("div", { class: "home-scroll", id: "boards" }),
  );

  root.appendChild(h("div", { class: "home" }, side, main));
  if (connecting) {
    renderConnections();
    if (!state.connections && !asked) {
      asked = true;
      loadConnections();
    }
  } else renderBoards();
}

function renderBoards() {
  const host = document.getElementById("boards");
  if (!host) return;
  host.textContent = "";
  const list = boardsInView();
  if (!list.length) {
    host.appendChild(h("div", { class: "sp-empty" },
      h("b", {}, state.q.trim() ? `No boards match “${state.q.trim()}”` : state.tab === "shared" && !state.nav.startsWith("team:") ? "Nothing shared with you yet" : "No boards here yet"),
      h("span", {}, state.q.trim() ? "" : `Boards made in ${boot.appName || "Glassine"} show up here.`),
    ));
    return;
  }
  if (state.view === "list") {
    host.appendChild(h("div", { class: "sp-list" },
      ...list.map((b) => h("a", { class: "sp-row", href: `/b/${encodeURIComponent(b.id)}` },
        h("i", { class: "sp-mark" }), h("b", {}, b.name), h("span", {}, b.meta[0]), h("span", { class: "when" }, b.meta[1]),
      )),
    ));
    return;
  }
  host.appendChild(h("div", { class: "sp-grid" },
    ...list.map((b) => h("a", { class: "sp-card", href: `/b/${encodeURIComponent(b.id)}`, "data-board": b.id },
      h("div", { class: "sp-thumb" }, thumbOf(b)),
      h("div", { class: "sp-info" },
        h("i", { class: "sp-mark" }),
        h("div", { class: "sp-text" }, h("b", { title: b.name }, b.name), h("span", { class: "sp-meta" }, b.meta.join(" · "))),
      ),
    )),
  ));
  fitMinis();
}

/** A board's picture: its uploaded snapshot (a whole web page shown by its top), or its first artboard drawn live. */
function thumbOf(b) {
  if (b.thumbUrl) {
    const img = h("img", { src: b.thumbUrl, alt: "", loading: "lazy" });
    img.addEventListener("load", () => {
      img.classList.add("in");
      if (img.naturalHeight / img.naturalWidth > 2.4) img.classList.add("tall");
    });
    return img;
  }
  const doc = b.preview;
  const node = doc?.rootId && doc.nodes?.[doc.rootId];
  if (node) {
    const w = pxNum(node.style?.width) || 1440;
    const ht = pxNum(node.style?.height) || pxNum(node.style?.minHeight) || 900;
    applyBoardHead(doc, b.id, `gl-preview-${b.id}`);
    const el = renderNodeTree(doc, doc.rootId, b.id, true);
    if (el) {
      el.style.width = `${w}px`;
      if (!el.style.height || el.style.height === "fit-content") el.style.minHeight = `${ht}px`;
      return h("div", { class: "mini", "data-w": w, "data-h": ht }, h("div", {}, el));
    }
  }
  return h("span", { class: "empty" }, ico("frame", 22));
}

/** Live previews take the room an image would: whole, or a tall page by its top at 78% of the width. */
function fitMinis() {
  for (const m of document.querySelectorAll(".sp-thumb .mini")) {
    const box = m.parentElement;
    const cs = getComputedStyle(box);
    const aw = box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const ah = box.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    const w = Number(m.dataset.w);
    const ht = Number(m.dataset.h);
    const tall = ht / w > 2.4;
    const s = tall ? (aw * 0.78) / w : Math.min(aw / w, ah / ht);
    m.style.width = `${Math.round(w * s)}px`;
    m.style.height = `${Math.round(Math.min(ht * s, ah))}px`;
    m.firstChild.style.transform = `scale(${s})`;
    // Its shaders and effects, drawn once each.
    if (!m.dataset.drawn) {
      m.dataset.drawn = "1";
      playLayers(m, { mode: "still", zoom: () => s }).catch(() => undefined);
    }
  }
}
let fitTimer = 0;
addEventListener("resize", () => {
  clearTimeout(fitTimer);
  fitTimer = setTimeout(fitMinis, 80);
});

async function init() {
  render();
  try {
    const [meRes, boardsRes] = await Promise.all([fetch("/api/me", { credentials: "same-origin" }), fetch("/api/boards", { credentials: "same-origin" })]);
    if (meRes.status === 401 || boardsRes.status === 401) return location.replace(`/signin?next=${encodeURIComponent(location.pathname)}`);
    if (!meRes.ok || !boardsRes.ok) throw new Error("Couldn't load your boards.");
    state.me = await meRes.json();
    state.boards = await boardsRes.json();
  } catch (e) {
    state.error = e.message || "Couldn't load your boards.";
  } finally {
    state.loading = false;
    render();
  }
}

document.addEventListener("pointerdown", (e) => {
  if (state.menuOpen && !e.target.closest(".home-acct-wrap")) {
    state.menuOpen = false;
    render();
  }
});

init();
