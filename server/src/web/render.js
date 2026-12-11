/**
 * Boards in the browser, for shared pages and the dashboard's previews: layers drawn with the app's
 * own code (board-html.js), so a shared page looks as the board does in Glassine; their files from
 * the board's address; live changes; and the HTML and CSS Inspect shows. Exports are in export.js.
 */
import { BOARD_CSS, BOARD_TEXT, collectTokensForNodes, fontFaceCss, fontFamilies, fontLinks, loadMaskFonts, nodeHtml, tokenCss, tokensStyleTag } from "./board-html.js";

export function kebab(k) {
  if (k.startsWith("--")) return k;
  return k.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
}

export function pxNum(v) {
  if (typeof v === "number") return Number.isFinite(v) ? v : undefined;
  if (typeof v !== "string") return undefined;
  const m = /^(-?[\d.]+)px$/i.exec(v.trim());
  return m ? Number(m[1]) : undefined;
}

/** Rewrite any Glassine board/team asset path to the board-scoped endpoint (`/api/boards/:id/assets/:hash`). */
export function rewriteAssetUrl(url, boardId) {
  if (!url || typeof url !== "string") return url;
  const team = /^\/api\/assets\/[^/]+\/([a-f0-9]{16,64})$/i.exec(url);
  if (team) return `/api/boards/${encodeURIComponent(boardId)}/assets/${team[1]}`;
  const board = /^\/api\/boards\/([^/]+)\/assets\/([a-f0-9]{16,64})$/i.exec(url);
  if (board) return `/api/boards/${encodeURIComponent(boardId)}/assets/${board[2]}`;
  return url;
}

/** A board's document as the app's code takes it: its lists there, its tokens' names with their dashes. */
export const boardOf = (doc) => ({
  ...doc,
  nodes: doc?.nodes ?? {},
  pages: doc?.pages ?? [],
  fonts: doc?.fonts ?? [],
  shaders: doc?.shaders ?? [],
  tokens: (doc?.tokens ?? []).filter((t) => t?.name && t?.value != null).map((t) => ({ ...t, name: t.name.startsWith("--") ? t.name : `--${t.name}`, value: String(t.value) })),
});

/** Every artboard of a document (or the one a preview has). */
const rootsOf = (doc) => (doc?.pages?.length ? doc.pages.flatMap((p) => p.children ?? []) : doc?.rootId ? [doc.rootId] : []);

/**
 * The CSS a board's layers are drawn with, for layers under `scope`: its own fonts, its tokens, and
 * the text style everything starts from. The same as the app's, kept to the board.
 */
export function boardCss(doc, boardId, scope) {
  const b = boardOf(doc);
  const src = (s) => rewriteAssetUrl(s, boardId);
  const scoped = BOARD_CSS.replace(/([^{}]+)\{/g, (_, sel) => `${sel.split(",").map((x) => `${scope} ${x}`).join(",")}{`);
  const tokens = tokenCss(b).replace(/url\((["']?)(\/api\/[^"')]+)\1\)/g, (_, q, u) => `url(${q}${src(u)}${q})`);
  return `${fontFaceCss(b, src)}\n${scope}{${BOARD_TEXT}}\n${scope}{${tokens}}\n${scoped}`;
}

/** The Google Fonts stylesheets a document's words need (the families the board doesn't carry itself). */
export const boardFontLinks = (doc, ids = rootsOf(doc)) => fontLinks(fontFamilies(boardOf(doc), ids), doc?.fonts ?? []);

const scopeOf = (boardId) => `.gl-board-scope[data-board="${CSS.escape(String(boardId))}"]`;

/** Put a board's CSS and fonts in the page (again after they change). */
export function applyBoardHead(doc, boardId, styleId = "gl-board-head") {
  let el = document.getElementById(styleId);
  if (!el) {
    el = document.createElement("style");
    el.id = styleId;
    document.head.appendChild(el);
  }
  const css = boardCss(doc, boardId, scopeOf(boardId));
  if (el.textContent !== css) el.textContent = css;
  applyBoardFonts(doc);
}

const fontsAsked = new Set();
/** Load the web fonts a document's words use, those not asked for yet. */
export function applyBoardFonts(doc) {
  for (const href of boardFontLinks(doc)) {
    if (fontsAsked.has(href)) continue;
    fontsAsked.add(href);
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    document.head.appendChild(link);
  }
}

/** Fonts for words used as masks, which go inside the mask's picture. True when some arrived: draw again. */
export const applyMaskFonts = (doc) => (Object.values(doc?.nodes ?? {}).some((n) => n.mask && n.type === "text") ? loadMaskFonts(boardOf(doc)).catch(() => false) : Promise.resolve(false));

// What a layer's HTML may hold. The app writes only these; a board that came in some other way has
// the rest taken out before it's put in the page: nothing in a board runs, goes anywhere or submits.
const HTML_TAGS = new Set("DIV SPAN A B STRONG I EM U S DEL INS SMALL SUB SUP MARK CODE KBD ABBR Q TIME LABEL BR WBR FONT CITE VAR SAMP BDI DATA IMG VIDEO CANVAS".split(" "));
const DROP_HTML = new Set("SCRIPT STYLE IFRAME OBJECT EMBED LINK META BASE FORM INPUT BUTTON TEXTAREA SELECT TEMPLATE NOSCRIPT FRAME FRAMESET PORTAL".split(" "));
const DROP_SVG = new Set("script foreignobject iframe object embed audio video animate set animatemotion animatetransform handler listener".split(" "));

export function cleanTree(root) {
  for (const el of [...root.querySelectorAll("*")]) {
    if (!root.contains(el)) continue;
    if (el.namespaceURI === "http://www.w3.org/1999/xhtml") {
      if (DROP_HTML.has(el.tagName)) {
        el.remove();
        continue;
      }
      if (!HTML_TAGS.has(el.tagName)) {
        el.replaceWith(...el.childNodes);
        continue;
      }
    } else if (DROP_SVG.has(el.localName.toLowerCase())) {
      el.remove();
      continue;
    }
    const link = el.localName.toLowerCase() === "a";
    for (const { name, value } of [...el.attributes]) {
      if (/^on/i.test(name) || /^srcdoc$/i.test(name) || /^\s*(javascript|vbscript):/i.test(value) || (/^(xlink:)?href$/i.test(name) && (link || /^\s*data:text\//i.test(value)))) el.removeAttribute(name);
    }
  }
}

/**
 * A layer and everything in it as elements, as the app draws them, each with its layer's id in
 * data-node-id. `still`: videos as their first frame, for a picture.
 */
export function renderNodeTree(doc, id, boardId, isRoot = false, { still = false } = {}) {
  const html = nodeHtml(boardOf(doc), id, { ids: true, code: true, still, src: (s) => rewriteAssetUrl(s, boardId) });
  if (!html) return null;
  const tpl = document.createElement("template");
  tpl.innerHTML = html;
  cleanTree(tpl.content);
  const el = tpl.content.firstElementChild;
  if (!el) return null;
  for (const x of tpl.content.querySelectorAll("[data-id]")) x.dataset.nodeId = x.dataset.id;
  for (const v of tpl.content.querySelectorAll("video")) {
    // As on the app's canvas: its first frame, not playing.
    v.removeAttribute("autoplay");
    v.muted = true;
    v.playsInline = true;
    v.preload = "metadata";
  }
  for (const img of tpl.content.querySelectorAll("img")) img.draggable = false;
  if (isRoot) {
    el.classList.add("gl-board-scope");
    el.dataset.board = boardId;
  }
  return document.importNode(el, true);
}

const scripts = new Map();
/** A script of ours, run once in `doc`. */
export function runScript(src, doc = document) {
  const key = doc === document ? src : null;
  if (key && scripts.has(key)) return scripts.get(key);
  const done = new Promise((ok, no) => {
    const s = doc.createElement("script");
    s.src = src;
    s.onload = ok;
    s.onerror = () => no(new Error(`${src} didn't load`));
    doc.head.appendChild(s);
  });
  if (key) scripts.set(key, done);
  return done;
}

/** Start the shaders and layer effects in elements already in the page. `o`: the shaders' settings (the zoom, the stage). */
export async function playLayers(root, o) {
  if (root.querySelector("[data-shader]") || root.matches?.("[data-shader]")) {
    await runScript("/web/board-shader-runtime.js");
    globalThis.BoardShaders.configure({ mode: "live", badges: false, ...o });
    if (root.isConnected) globalThis.BoardShaders.scan(root.parentElement ?? root);
  }
  if (root.querySelector("[data-effects], [data-glass]") || root.matches?.("[data-effects], [data-glass]")) {
    await runScript("/web/board-effects-runtime.js");
    if (root.isConnected) globalThis.BoardEffects.scan(root.parentElement ?? root);
  }
}

/** Let go of the effects in elements about to leave the page. (Shaders let go of theirs by themselves.) */
export function stopLayers(root) {
  if (!globalThis.BoardEffects) return;
  for (const el of root.querySelectorAll("[data-effects], [data-glass]")) globalThis.BoardEffects.attach(el, []).detach();
}

/**
 * Change one drawn layer in place (its styles, words, picture) without drawing what's in it again.
 * False when more than that depends on it (a vector, a mask, a shader, an effect): draw its artboard.
 */
export function patchNodeElement(el, node, doc, boardId, isRoot = false) {
  if (!el || !node) return false;
  if (node.type === "svg" || node.type === "vector" || node.mask || node.shader || node.effects?.length) return false;
  if (el.dataset.shader !== undefined || el.dataset.effects !== undefined || doc.nodes?.[node.parent]?.children?.some((c) => doc.nodes[c]?.mask)) return false;
  // The layer by itself, as it would be drawn now.
  const nodes = Object.assign(Object.create(doc.nodes), { [node.id]: { ...node, children: [] } });
  const next = renderNodeTree({ ...doc, nodes }, node.id, boardId, isRoot);
  if (!next || next.tagName !== el.tagName) return false;
  for (const { name } of [...el.attributes]) if (name !== "class" && !next.hasAttribute(name)) el.removeAttribute(name);
  for (const { name, value } of [...next.attributes]) if (name !== "class" && el.getAttribute(name) !== value) el.setAttribute(name, value);
  if (node.type === "text") el.replaceChildren(...next.childNodes);
  return true;
}

function rootArtboardOf(nodes, id) {
  let cur = id;
  let guard = 0;
  while (nodes[cur]?.parent && guard++ < 64) cur = nodes[cur].parent;
  return nodes[cur] ? cur : null;
}

/**
 * Incrementally apply Glassine `Op[]` deltas to a browser board document in memory and report the
 * exact minimal DOM surfaces that changed (node-level patch vs single-artboard rebuild vs full page).
 */
export function applyBoardOps(inputDoc, ops) {
  if (!inputDoc || !Array.isArray(ops)) return { ok: false };
  const doc = {
    ...inputDoc,
    pages: (inputDoc.pages ?? []).map((p) => ({ ...p, children: [...(p.children ?? [])] })),
    nodes: { ...(inputDoc.nodes ?? {}) },
    tokens: [...(inputDoc.tokens ?? [])],
    fonts: [...(inputDoc.fonts ?? [])],
    shaders: [...(inputDoc.shaders ?? [])],
  };

  const patchedNodes = new Set();
  const dirtyArtboards = new Set();
  let rebuildPage = false;
  let headChanged = false;
  let leftChanged = false;
  let nameChanged = false;

  const pageById = (pid) => doc.pages.find((p) => p.id === pid) ?? doc.pages[0];
  const mutNode = (id) => {
    const n = doc.nodes[id];
    if (!n) return null;
    const copy = {
      ...n,
      style: { ...(n.style ?? {}) },
      ...(n.children ? { children: [...n.children] } : {}),
      ...(n.attrs ? { attrs: { ...n.attrs } } : {}),
    };
    doc.nodes[id] = copy;
    return copy;
  };
  const detachChild = (id) => {
    const n = doc.nodes[id];
    if (!n) return;
    if (n.parent) {
      const p = mutNode(n.parent);
      if (p?.children) p.children = p.children.filter((c) => c !== id);
    } else {
      for (const pg of doc.pages) pg.children = pg.children.filter((c) => c !== id);
    }
  };
  const deleteSubtree = (id) => {
    const n = doc.nodes[id];
    if (!n) return;
    for (const cid of n.children ?? []) deleteSubtree(cid);
    delete doc.nodes[id];
  };

  for (const op of ops) {
    if (!op || typeof op !== "object") continue;
    switch (op.op) {
      case "working":
      case "agent":
        break;
      case "add": {
        if (!op.nodes || !Array.isArray(op.ids)) return { ok: false };
        for (const [nid, node] of Object.entries(op.nodes)) doc.nodes[nid] = node;
        if (op.parent) {
          const parent = mutNode(op.parent);
          if (!parent) return { ok: false };
          const list = parent.children ?? (parent.children = []);
          const at = op.index != null ? Math.min(op.index, list.length) : list.length;
          list.splice(at, 0, ...op.ids);
          for (const id of op.ids) {
            const n = mutNode(id);
            if (n) n.parent = op.parent;
          }
          const ab = rootArtboardOf(doc.nodes, op.parent);
          if (ab) dirtyArtboards.add(ab);
        } else {
          const pg = pageById(op.page);
          if (!pg) return { ok: false };
          const at = op.index != null ? Math.min(op.index, pg.children.length) : pg.children.length;
          pg.children.splice(at, 0, ...op.ids);
          for (const id of op.ids) {
            const n = mutNode(id);
            if (n) n.parent = null;
          }
          rebuildPage = true;
        }
        leftChanged = true;
        break;
      }
      case "set": {
        const prev = doc.nodes[op.id];
        if (!prev) return { ok: false };
        const n = mutNode(op.id);
        let structural = false;
        if (op.replaceStyle) {
          n.style = { ...op.replaceStyle };
        }
        if (op.style) {
          for (const [k, v] of Object.entries(op.style)) {
            if (v === null) delete n.style[k];
            else n.style[k] = String(v);
          }
        }
        if (op.name !== undefined) {
          n.name = op.name;
          leftChanged = true;
        }
        if (op.text !== undefined) {
          if (op.text === null) delete n.text;
          else n.text = op.text;
        }
        if (op.src !== undefined) {
          if (op.src === null) delete n.src;
          else n.src = op.src;
        }
        if (op.poster !== undefined) {
          if (op.poster === null) delete n.poster;
          else n.poster = op.poster;
        }
        if (op.hidden !== undefined) {
          const wasHidden = Boolean(prev.hidden);
          if (op.hidden === null) delete n.hidden;
          else n.hidden = op.hidden;
          if (Boolean(n.hidden) !== wasHidden) {
            structural = true;
            leftChanged = true;
          }
        }
        if (op.svg !== undefined || op.attrs !== undefined || op.defs !== undefined || op.tag !== undefined || op.mask !== undefined) {
          if (op.svg !== undefined) op.svg === null ? delete n.svg : (n.svg = op.svg);
          if (op.defs !== undefined) op.defs === null ? delete n.defs : (n.defs = op.defs);
          if (op.tag !== undefined) op.tag === null ? delete n.tag : (n.tag = op.tag);
          if (op.mask !== undefined) op.mask === null ? delete n.mask : (n.mask = op.mask);
          if (op.attrs !== undefined) {
            n.attrs = n.attrs ?? {};
            for (const [k, v] of Object.entries(op.attrs)) v === null ? delete n.attrs[k] : (n.attrs[k] = v);
          }
          structural = true;
        }
        if (op.shader !== undefined || op.effects !== undefined || op.video !== undefined || op.interactions !== undefined) {
          if (op.shader !== undefined) op.shader === null ? delete n.shader : (n.shader = op.shader);
          if (op.effects !== undefined) op.effects === null ? delete n.effects : (n.effects = op.effects);
          if (op.video !== undefined) op.video === null ? delete n.video : (n.video = op.video);
          if (op.interactions !== undefined) op.interactions === null ? delete n.interactions : (n.interactions = op.interactions);
          structural = true;
        }
        for (const ck of ["isComponent", "isComponentSet", "variantProps", "variantOrder", "instanceOf", "master", "overrides"]) {
          if (op[ck] === undefined) continue;
          if (op[ck] === null || op[ck] === false) delete n[ck];
          else n[ck] = Array.isArray(op[ck]) ? [...op[ck]] : typeof op[ck] === "object" ? { ...op[ck] } : op[ck];
          leftChanged = true;
        }
        const ab = rootArtboardOf(doc.nodes, n.id);
        if (structural) {
          if (!n.parent) rebuildPage = true;
          else if (ab) dirtyArtboards.add(ab);
        } else {
          patchedNodes.add(n.id);
        }
        break;
      }
      case "delete": {
        for (const id of op.ids ?? []) {
          const n = doc.nodes[id];
          if (!n) continue;
          const ab = rootArtboardOf(doc.nodes, id);
          const isRootAb = !n.parent;
          detachChild(id);
          deleteSubtree(id);
          if (isRootAb) rebuildPage = true;
          else if (ab) dirtyArtboards.add(ab);
          leftChanged = true;
        }
        break;
      }
      case "move": {
        const n = doc.nodes[op.id];
        if (!n) return { ok: false };
        const oldAb = rootArtboardOf(doc.nodes, op.id);
        const wasRoot = !n.parent;
        const prevPageId = wasRoot ? doc.pages.find((p) => p.children.includes(op.id))?.id : undefined;
        detachChild(op.id);
        const moved = mutNode(op.id);
        if (op.parent) {
          const parent = mutNode(op.parent);
          if (!parent) return { ok: false };
          const list = parent.children ?? (parent.children = []);
          const at = op.index != null ? Math.min(op.index, list.length) : list.length;
          list.splice(at, 0, op.id);
          moved.parent = op.parent;
          const newAb = rootArtboardOf(doc.nodes, op.parent);
          if (oldAb && !wasRoot) dirtyArtboards.add(oldAb);
          if (newAb) dirtyArtboards.add(newAb);
          if (wasRoot) rebuildPage = true;
        } else {
          const pg = pageById(op.page ?? prevPageId);
          if (!pg) return { ok: false };
          const at = op.index != null ? Math.min(op.index, pg.children.length) : pg.children.length;
          pg.children.splice(at, 0, op.id);
          moved.parent = null;
          if (oldAb && !wasRoot) dirtyArtboards.add(oldAb);
          rebuildPage = true;
        }
        leftChanged = true;
        break;
      }
      case "addPage":
        doc.pages.splice(op.index != null ? Math.min(op.index, doc.pages.length) : doc.pages.length, 0, { ...op.page, children: [...(op.page.children ?? [])] });
        leftChanged = true;
        break;
      case "setPage": {
        const pg = doc.pages.find((p) => p.id === op.id);
        if (pg) pg.name = op.name;
        leftChanged = true;
        break;
      }
      case "deletePage": {
        const gone = doc.pages.find((p) => p.id === op.id);
        if (gone) for (const rootId of gone.children ?? []) deleteSubtree(rootId);
        doc.pages = doc.pages.filter((p) => p.id !== op.id);
        rebuildPage = true;
        leftChanged = true;
        break;
      }
      case "movePage": {
        const idx = doc.pages.findIndex((p) => p.id === op.id);
        if (idx >= 0) {
          const [pg] = doc.pages.splice(idx, 1);
          doc.pages.splice(Math.min(op.index, doc.pages.length), 0, pg);
          leftChanged = true;
        }
        break;
      }
      case "token": {
        const nm = op.name.startsWith("--") ? op.name : `--${op.name}`;
        const i = doc.tokens.findIndex((t) => (t.name.startsWith("--") ? t.name : `--${t.name}`) === nm);
        if (op.value === null) {
          if (i >= 0) doc.tokens.splice(i, 1);
        } else if (i >= 0) {
          doc.tokens[i] = { name: nm, value: op.value };
        } else {
          doc.tokens.splice(op.index != null ? Math.min(op.index, doc.tokens.length) : doc.tokens.length, 0, { name: nm, value: op.value });
        }
        headChanged = true;
        break;
      }
      case "font":
        if (op.remove) doc.fonts = doc.fonts.filter((f) => !(f.family === op.font.family && f.src === op.font.src));
        else doc.fonts.push(op.font);
        headChanged = true;
        break;
      case "shaderPreset": {
        const list = (doc.shaders ?? []).slice();
        const i = list.findIndex((s) => s.name === op.name);
        if (op.code === null) {
          if (i >= 0) list.splice(i, 1);
        } else if (typeof op.code === "string") {
          if (i >= 0) list[i] = { name: op.name, code: op.code };
          else list.splice(Math.max(0, Math.min(list.length, op.index ?? list.length)), 0, { name: op.name, code: op.code });
        }
        doc.shaders = list;
        rebuildPage = true;
        break;
      }
      case "rename":
        doc.name = op.name;
        nameChanged = true;
        leftChanged = true;
        break;
      case "replace":
        doc.pages = (op.pages ?? []).map((p) => ({ ...p, children: [...(p.children ?? [])] }));
        doc.nodes = { ...(op.nodes ?? {}) };
        doc.tokens = [...(op.tokens ?? [])];
        if (Array.isArray(op.fonts)) doc.fonts = [...op.fonts];
        if (Array.isArray(op.shaders)) doc.shaders = [...op.shaders];
        if (op.name) {
          doc.name = op.name;
          nameChanged = true;
        }
        rebuildPage = true;
        headChanged = true;
        leftChanged = true;
        break;
      default:
        break;
    }
  }

  return { ok: true, doc, patchedNodes, dirtyArtboards, rebuildPage, headChanged, leftChanged, nameChanged };
}

/** Format clean, copy-ready CSS declarations for Inspect mode. */
export function formatNodeCss(node) {
  const style = node?.style ?? {};
  const lines = [];
  for (const [k, v] of Object.entries(style)) {
    if (v == null || v === "") continue;
    lines.push(`${kebab(k)}: ${v};`);
  }
  return lines.join("\n") || "/* No styles */";
}

const escHtml = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Format clean, copy-ready HTML + inline CSS for a node subtree (including :root variables it uses). */
export function formatNodeHtml(nodes, id, depth = 0, doc = null) {
  const n = nodes?.[id];
  if (!n || n.hidden) return "";
  const pad = "  ".repeat(depth);
  const stylePairs = Object.entries(n.style ?? {})
    .filter(([, v]) => v != null && v !== "")
    .map(([k, v]) => `${kebab(k)}:${v}`)
    .join(";");
  const stAttr = stylePairs ? ` style="${escHtml(stylePairs)}"` : "";
  let body;
  if (n.type === "text") body = `${pad}<p${stAttr}>${n.text ?? ""}</p>`;
  else if (n.type === "image") body = `${pad}<img src="${escHtml(n.src || "")}" alt="${escHtml(n.name || "")}"${stAttr} />`;
  else if (n.type === "svg" && n.svg) body = `${pad}${n.svg.trim()}`;
  else {
    const kids = (n.children ?? []).map((c) => formatNodeHtml(nodes, c, depth + 1)).filter(Boolean);
    body = !kids.length ? `${pad}<div${stAttr}></div>` : `${pad}<div${stAttr}>\n${kids.join("\n")}\n${pad}</div>`;
  }
  if (depth === 0 && doc) {
    const tokStyle = tokensStyleTag(collectTokensForNodes(doc, [id]));
    if (tokStyle) return `${tokStyle}\n${body}`;
  }
  return body;
}

// ---------------------------------------------------------------------------------------------
// Faces without photos, as the Mac app draws them (src/studio/ui/avatars.js): an animal on a soft
// colour for a person, an emblem for a team, the same one every time for the same person or team.
const ANIMALS = ["🦊", "🐼", "🐨", "🦁", "🐯", "🐸", "🐵", "🦉", "🐙", "🦄", "🐳", "🐝", "🦋", "🐢", "🦜", "🐰", "🐻", "🐶", "🐱", "🐧", "🦦", "🦔", "🐬", "🦩"];
const EMBLEMS = ["🌿", "🔥", "🌊", "⭐", "🍋", "🪐", "🌸", "⚡", "🍀", "🌙", "🎈", "🧩", "🏔️", "🌵", "🍊", "💎"];
const TINTS = ["#ffd9a8", "#c9e4ff", "#d6f5c4", "#f6d0ee", "#fff0a6", "#d9d2ff", "#bff0e4", "#ffc9c2"];
const faceHash = (text, seed = 7) => {
  let h = seed >>> 0;
  for (const c of String(text ?? "")) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0;
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d) >>> 0;
  h ^= h >>> 12;
  return h >>> 0;
};
export const faceOf = (user) => {
  const key = user?.id ?? user?.email ?? user?.name ?? "someone";
  return { emoji: ANIMALS[faceHash(key) % ANIMALS.length], tint: TINTS[faceHash(key, 99) % TINTS.length] };
};
export const emblemOf = (team) => {
  const key = typeof team === "string" ? team : (team?.id ?? team?.name ?? "team");
  return { emoji: EMBLEMS[faceHash(key) % EMBLEMS.length], tint: TINTS[faceHash(key, 99) % TINTS.length] };
};

/** When something was edited, worded as the Mac app words it. */
export function when(iso) {
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return "";
  const s = (Date.now() - t) / 1000;
  const start = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((start(new Date()) - start(new Date(t))) / 86400000);
  if (s < 45) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (days === 0) {
    const h = Math.round(s / 3600);
    return `${h} hour${h === 1 ? "" : "s"} ago`;
  }
  if (days === 1) return "yesterday";
  const d = new Date(t);
  if (days < 7) return d.toLocaleDateString(undefined, { weekday: "long" });
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: d.getFullYear() === new Date().getFullYear() ? undefined : "numeric" });
}
