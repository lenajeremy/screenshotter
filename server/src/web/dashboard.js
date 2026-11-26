/**
 * Glassine Web Dashboard (`/`) — matches `11 · Web Dashboard (/)` & `6 · Home`.
 * Calm 240px sidebar, Recents + Shared with you tabs, team views, clean 4-column board grid
 * with real WebP LOD thumbnails or live mini artboard previews.
 */
import { applyBoardHead, pxNum, renderNodeTree } from "./render.js";

const root = document.getElementById("app");
const boot = window.__GLASSINE__ || { appName: "Glassine" };

const state = {
  me: null,
  boards: { personal: [], sharedWithMe: [], teamBoards: [] },
  nav: "recents", // "recents" | "personal" | "team:<id>"
  tab: "recent", // "recent" | "shared"
  filter: "all", // "all" | "linked"
  sort: "edited", // "edited" | "name"
  view: localStorage.getItem("gl:web:view") === "list" ? "list" : "grid",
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
    else if (k === "html") el.innerHTML = v;
    else el.setAttribute(k, v === true ? "" : String(v));
  }
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.appendChild(typeof c === "string" || typeof c === "number" ? document.createTextNode(String(c)) : c);
  }
  return el;
};

const ico = (path, s = 14) => {
  const span = document.createElement("span");
  span.style.display = "inline-flex";
  span.innerHTML = `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">${path}</svg>`;
  return span;
};

const ICONS = {
  search: `<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>`,
  clock: `<circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/>`,
  file: `<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/>`,
  grid: `<rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/>`,
  list: `<line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/>`,
  users: `<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>`,
  down: `<path d="m6 9 6 6 6-6"/>`,
  out: `<path d="M7 17 17 7M7 7h10v10"/>`,
  signout: `<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>`,
};

function ago(iso) {
  const s = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
  if (!Number.isFinite(s) || s < 45) return "just now";
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  if (s < 86400 * 7) return `${Math.round(s / 86400)}d ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function avatarEl(user, cls = "gl-av") {
  if (user?.image) return h("img", { class: cls, src: user.image, alt: user.name || "" });
  const init = (user?.name || user?.email || "?").trim().charAt(0).toUpperCase();
  return h("span", { class: cls }, init);
}

function teamColor(name) {
  const palette = ["#f97316", "#e05a7a", "#4c8dff", "#10b981", "#8b5cf6", "#eab308"];
  let sum = 0;
  for (const ch of String(name || "")) sum = (sum * 31 + ch.charCodeAt(0)) >>> 0;
  return palette[sum % palette.length];
}

function buildMiniPreview(b) {
  if (b.thumbUrl) {
    return h("img", { src: b.thumbUrl, alt: "", loading: "lazy" });
  }
  if (b.preview?.rootId && b.preview.nodes?.[b.preview.rootId]) {
    const rootNode = b.preview.nodes[b.preview.rootId];
    const w = pxNum(rootNode.style?.width) || 960;
    const ht = pxNum(rootNode.style?.height) || 540;
    const scale = Math.min(238 / w, 144 / ht, 0.36);
    applyBoardHead(b.preview, b.id, `gl-preview-${b.id}`);
    const rendered = renderNodeTree(b.preview.nodes, b.preview.rootId, b.id, true);
    if (rendered) {
      rendered.style.width = `${w}px`;
      rendered.style.height = `${ht}px`;
      const frame = h("div", {
        class: "dash-mini-frame",
        style: { width: `${w}px`, height: `${ht}px`, transform: `translate(-50%, -50%) scale(${scale})` },
      }, rendered);
      return h("div", { class: "dash-mini-stage" }, frame);
    }
  }
  return h("span", { style: { color: "var(--text-4)", fontSize: "11.5px" } }, b.artboardCount ? `${b.artboardCount} artboard${b.artboardCount === 1 ? "" : "s"}` : "Empty board");
}

function allBoardsForView() {
  const personal = state.boards.personal.map((b) => ({ ...b, scope: "My boards" }));
  const shared = state.boards.sharedWithMe.map((b) => ({ ...b, scope: `Shared by ${b.ownerName || b.ownerEmail || "teammate"}` }));
  const team = state.boards.teamBoards.map((b) => ({ ...b, scope: b.teamName || "Team" }));

  let list = [];
  if (state.nav.startsWith("team:")) {
    const tid = state.nav.slice(5);
    list = team.filter((b) => b.teamId === tid);
  } else if (state.nav === "personal") {
    list = personal;
  } else if (state.tab === "shared") {
    list = [...shared, ...team];
  } else {
    list = [...personal, ...team, ...shared];
  }

  if (state.filter === "linked") list = list.filter((b) => b.linkEnabled);
  const q = state.q.trim().toLowerCase();
  if (q) list = list.filter((b) => (b.name || "").toLowerCase().includes(q) || (b.scope || "").toLowerCase().includes(q));

  if (state.sort === "name") list.sort((a, b) => (a.name || "").localeCompare(b.name || "", undefined, { sensitivity: "base", numeric: true }));
  else list.sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")));
  return list;
}

async function signOut() {
  await fetch("/signout", { method: "POST", credentials: "same-origin" });
  location.replace("/");
}

function render() {
  root.textContent = "";
  if (state.loading) {
    root.appendChild(h("div", { class: "gl-boot" }, "Loading your boards…"));
    return;
  }
  if (state.error) {
    root.appendChild(h("div", { class: "gl-boot" }, state.error));
    return;
  }

  const user = state.me?.user;
  const teams = state.me?.teams ?? [];
  const activeTeam = state.nav.startsWith("team:") ? teams.find((t) => t.id === state.nav.slice(5)) : null;
  const list = allBoardsForView();

  const side = h("aside", { class: "dash-side" },
    h("div", { class: "dash-acct-wrap" },
      h("button", { class: "dash-acct", onClick: () => { state.menuOpen = !state.menuOpen; render(); } },
        avatarEl(user),
        h("span", { class: "dash-acct-name" }, user?.name || user?.email || "Account"),
        ico(ICONS.down, 11),
      ),
      state.menuOpen && h("div", { class: "dash-acct-menu" },
        h("div", { class: "dash-acct-meta" },
          h("b", {}, user?.name || "Member"),
          h("span", {}, `${user?.email || ""} · ${(state.me?.effectivePlan || "free").toUpperCase()}`),
        ),
        h("button", { class: "dash-acct-item", onClick: signOut }, ico(ICONS.signout, 13), "Sign out"),
      ),
    ),

    h("label", { class: "dash-search" },
      ico(ICONS.search, 13),
      h("input", {
        type: "search",
        placeholder: "Search",
        value: state.q,
        onInput: (e) => {
          state.q = e.target.value;
          renderBoardArea();
        },
      }),
    ),

    h("nav", { class: "dash-nav" },
      h("button", {
        class: `dash-nav-btn ${state.nav === "recents" ? "on" : ""}`,
        onClick: () => { state.nav = "recents"; state.menuOpen = false; render(); },
      }, ico(ICONS.clock, 14), "Recents"),
      h("button", {
        class: `dash-nav-btn ${state.nav === "personal" ? "on" : ""}`,
        onClick: () => { state.nav = "personal"; state.menuOpen = false; render(); },
      }, ico(ICONS.file, 14), "My boards"),
    ),

    teams.length > 0 && h("div", { class: "dash-rule" }),
    ...teams.map((t) => {
      const selected = state.nav === `team:${t.id}`;
      return h("div", {},
        h("button", {
          class: "dash-team-head",
          onClick: () => { state.nav = `team:${t.id}`; state.menuOpen = false; render(); },
        },
          h("span", { class: "dash-team-mark", style: { background: teamColor(t.name) } }, (t.name || "T").charAt(0).toUpperCase()),
          h("span", { class: "dash-team-name" }, t.name),
          h("span", { class: "dash-team-pill" }, "Team"),
        ),
        h("nav", { class: "dash-nav" },
          h("button", {
            class: `dash-nav-btn ${selected ? "on" : ""}`,
            onClick: () => { state.nav = `team:${t.id}`; state.menuOpen = false; render(); },
          }, ico(ICONS.grid, 14), "All boards"),
          h("div", { class: "dash-nav-btn", style: { cursor: "default", opacity: 0.75 } },
            ico(ICONS.users, 14), "People", h("span", { class: "cnt" }, String(t.memberCount ?? 1)),
          ),
        ),
      );
    }),
  );

  const heading = activeTeam ? activeTeam.name : state.nav === "personal" ? "My boards" : "Recents";

  const main = h("main", { class: "dash-main" },
    h("header", { class: "dash-head" },
      h("h1", {}, heading),
      h("div", { class: "dash-head-acts" },
        h("a", { class: "gl-btn", href: "https://glassine-landing.thesunset.live", target: "_blank", rel: "noopener" }, "Get Mac app"),
        h("a", { class: "gl-btn primary", href: "glassine://open" }, "Open in Glassine", ico(ICONS.out, 11)),
      ),
    ),

    h("div", { class: "dash-filters" },
      !activeTeam && state.nav === "recents" && h("div", { class: "dash-tabs" },
        h("button", { class: `dash-tab ${state.tab === "recent" ? "on" : ""}`, onClick: () => { state.tab = "recent"; render(); } }, "Recently viewed"),
        h("button", { class: `dash-tab ${state.tab === "shared" ? "on" : ""}`, onClick: () => { state.tab = "shared"; render(); } }, "Shared with you"),
      ),
      h("div", { class: "dash-controls" },
        h("select", {
          class: "dash-select",
          "aria-label": "Filter boards",
          onChange: (e) => { state.filter = e.target.value; render(); },
        },
          h("option", { value: "all", selected: state.filter === "all" }, "All boards"),
          h("option", { value: "linked", selected: state.filter === "linked" }, "Link shared"),
        ),
        h("select", {
          class: "dash-select",
          "aria-label": "Sort boards",
          onChange: (e) => { state.sort = e.target.value; render(); },
        },
          h("option", { value: "edited", selected: state.sort === "edited" }, "Last edited"),
          h("option", { value: "name", selected: state.sort === "name" }, "Name"),
        ),
        h("div", { class: "dash-view-tog", role: "group", "aria-label": "View" },
          h("button", {
            class: state.view === "grid" ? "on" : "",
            title: "Grid",
            onClick: () => { state.view = "grid"; localStorage.setItem("gl:web:view", "grid"); render(); },
          }, ico(ICONS.grid, 13)),
          h("button", {
            class: state.view === "list" ? "on" : "",
            title: "List",
            onClick: () => { state.view = "list"; localStorage.setItem("gl:web:view", "list"); render(); },
          }, ico(ICONS.list, 13)),
        ),
      ),
    ),

    h("div", { id: "board-area" }, buildBoardArea(list)),
  );

  root.appendChild(h("div", { class: "dash" }, side, main));
}

function renderBoardArea() {
  const host = document.getElementById("board-area");
  if (!host) return;
  host.textContent = "";
  host.appendChild(buildBoardArea(allBoardsForView()));
}

function buildBoardArea(list) {
  if (!list.length) {
    return h("div", { class: "dash-empty" },
      h("b", {}, state.q.trim() ? `No boards matching “${state.q.trim()}”` : "No boards here yet"),
      h("span", {}, `Boards you create in ${boot.appName || "Glassine"} sync here automatically.`),
    );
  }

  if (state.view === "list") {
    return h("div", { class: "dash-list" },
      ...list.map((b) =>
        h("a", { class: "dash-list-row", href: `/b/${encodeURIComponent(b.id)}` },
          h("span", { class: "dash-board-dot" }),
          h("div", { class: "dash-list-main" },
            h("b", {}, b.name),
            h("span", { class: "dash-list-sub" }, [b.scope, b.linkEnabled ? "Link on" : null].filter(Boolean).join(" · ")),
          ),
          h("span", { class: "dash-list-col" }, b.scope),
          b.linkEnabled && h("span", { class: "dash-list-col", style: { color: "var(--lime)" } }, "Link on"),
          h("span", { class: "dash-list-time" }, `Edited ${ago(b.updatedAt)}`),
        ),
      ),
    );
  }

  return h("div", { class: "dash-grid" },
    ...list.map((b) => {
      const subParts = [b.scope, b.linkEnabled ? "Link on" : null, `Edited ${ago(b.updatedAt)}`].filter(Boolean);
      return h("a", { class: "dash-card", href: `/b/${encodeURIComponent(b.id)}`, "data-board": b.id },
        h("div", { class: "dash-thumb" }, buildMiniPreview(b)),
        h("div", { class: "dash-card-meta" },
          h("span", { class: "dash-board-dot" }),
          h("div", { class: "dash-card-text" },
            h("b", {}, b.name),
            h("span", {}, subParts.join(" · ")),
          ),
        ),
      );
    }),
  );
}

async function init() {
  render();
  try {
    const [meRes, boardsRes] = await Promise.all([
      fetch("/api/me", { credentials: "same-origin" }),
      fetch("/api/boards", { credentials: "same-origin" }),
    ]);
    if (meRes.status === 401 || boardsRes.status === 401) {
      location.replace("/signin");
      return;
    }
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
  if (state.menuOpen && !e.target.closest(".dash-acct-wrap")) {
    state.menuOpen = false;
    render();
  }
});

init();
