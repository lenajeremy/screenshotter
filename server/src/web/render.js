/**
 * Shared browser board renderer, board-scoped asset rewriter, WebP LOD support,
 * HTML/CSS inspect serializer, and owner-gated PNG/SVG export.
 */

const SVG_NS = "http://www.w3.org/2000/svg";
const UNSAFE_STYLE = /^(behavior|expression)$/i;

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

function rewriteCssUrls(val, boardId) {
  if (typeof val !== "string" || !val.includes("/api/")) return val;
  return val.replace(/url\((["']?)(\/api\/(?:assets\/[^/]+|boards\/[^/]+\/assets)\/[a-f0-9]{16,64})\1\)/gi, (_, q, u) => `url(${q}${rewriteAssetUrl(u, boardId)}${q})`);
}

/** Apply board design tokens (`tokens`) and custom `@font-face` declarations (`fonts`) once per document. */
export function applyBoardHead(doc, boardId, styleId = "gl-board-head") {
  let el = document.getElementById(styleId);
  if (!el) {
    el = document.createElement("style");
    el.id = styleId;
    document.head.appendChild(el);
  }
  const rules = [];
  if (Array.isArray(doc?.tokens) && doc.tokens.length) {
    const vars = doc.tokens
      .filter((t) => t?.name && t?.value != null)
      .map((t) => `  ${t.name.startsWith("--") ? t.name : `--${t.name}`}: ${rewriteCssUrls(String(t.value), boardId)};`)
      .join("\n");
    if (vars) rules.push(`.gl-board-scope {\n${vars}\n}`);
  }
  if (Array.isArray(doc?.fonts)) {
    for (const f of doc.fonts) {
      if (!f?.family || !f?.src) continue;
      const src = rewriteAssetUrl(f.src, boardId);
      rules.push(`@font-face { font-family: ${JSON.stringify(f.family)}; src: url(${JSON.stringify(src)}); font-weight: ${f.weight || "100 900"}; font-style: ${f.style || "normal"}; font-display: swap; }`);
    }
  }
  el.textContent = rules.join("\n");
}

function applyNodeStyle(el, style, boardId, isRoot = false) {
  if (!style || typeof style !== "object") return;
  for (const [k, raw] of Object.entries(style)) {
    if (raw == null || raw === "" || UNSAFE_STYLE.test(k)) continue;
    if (isRoot && (k === "left" || k === "top" || k === "position")) continue;
    const val = rewriteCssUrls(String(raw), boardId);
    if (k.startsWith("--")) el.style.setProperty(k, val);
    else el.style.setProperty(kebab(k), val);
  }
}

/** Render a safe subset of inline formatted text (`<b>`, `<i>`, `<span>`, `<br>`) with zero script execution. */
function setSafeInlineText(el, htmlText) {
  const s = String(htmlText ?? "");
  if (!s.includes("<")) {
    el.textContent = s;
    return;
  }
  const tpl = document.createElement("template");
  tpl.innerHTML = s;
  const ALLOWED = new Set(["B", "STRONG", "I", "EM", "U", "S", "SPAN", "BR", "CODE", "SUB", "SUP"]);
  const clean = (node) => {
    if (node.nodeType === Node.TEXT_NODE) return document.createTextNode(node.textContent || "");
    if (node.nodeType !== Node.ELEMENT_NODE) return document.createTextNode("");
    const tag = node.tagName.toUpperCase();
    if (!ALLOWED.has(tag)) {
      const frag = document.createDocumentFragment();
      for (const c of [...node.childNodes]) frag.appendChild(clean(c));
      return frag;
    }
    const out = document.createElement(tag.toLowerCase());
    if (tag === "SPAN" && node.getAttribute("style")) {
      const st = node.getAttribute("style");
      if (!/url\(|expression|javascript:/i.test(st)) out.setAttribute("style", st);
    }
    for (const c of [...node.childNodes]) out.appendChild(clean(c));
    return out;
  };
  el.textContent = "";
  for (const c of [...tpl.content.childNodes]) el.appendChild(clean(c));
}

function renderSvgNode(node, nodes, boardId) {
  if (typeof node.svg === "string" && node.svg.trim()) {
    const wrap = document.createElement("div");
    wrap.dataset.nodeId = node.id;
    applyNodeStyle(wrap, node.style, boardId, false);
    const parser = new DOMParser();
    const parsed = parser.parseFromString(node.svg, "image/svg+xml");
    const svg = parsed.documentElement;
    if (svg && svg.tagName.toLowerCase() === "svg") {
      // Strip scripts / event attributes defensively.
      svg.querySelectorAll("script,foreignObject").forEach((x) => x.remove());
      for (const el of [svg, ...svg.querySelectorAll("*")]) {
        for (const attr of [...el.attributes]) {
          if (/^on/i.test(attr.name) || /javascript:/i.test(attr.value)) el.removeAttribute(attr.name);
        }
      }
      svg.style.width = "100%";
      svg.style.height = "100%";
      svg.style.display = "block";
      wrap.appendChild(document.importNode(svg, true));
    }
    return wrap;
  }
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.dataset.nodeId = node.id;
  if (node.viewBox) svg.setAttribute("viewBox", node.viewBox);
  if (node.attrs) {
    for (const [k, v] of Object.entries(node.attrs)) if (v != null && !/^on/i.test(k)) svg.setAttribute(k, String(v));
  }
  applyNodeStyle(svg, node.style, boardId, false);
  const appendVec = (parent, id) => {
    const v = nodes[id];
    if (!v || v.hidden) return;
    const tag = (v.tag || "path").toLowerCase();
    if (!/^(g|path|rect|circle|ellipse|line|polyline|polygon|text|tspan|defs|lineargradient|radialgradient|stop|clippath|mask)$/.test(tag)) return;
    const el = document.createElementNS(SVG_NS, tag);
    el.dataset.nodeId = v.id;
    if (v.attrs) {
      for (const [k, val] of Object.entries(v.attrs)) if (val != null && !/^on/i.test(k)) el.setAttribute(k, String(val));
    }
    if (v.text != null) el.textContent = String(v.text);
    for (const cid of v.children ?? []) appendVec(el, cid);
    parent.appendChild(el);
  };
  for (const cid of node.children ?? []) appendVec(svg, cid);
  return svg;
}

/** Build a live DOM tree for any BoardNode subtree. */
export function renderNodeTree(nodes, id, boardId, isRoot = false) {
  const n = nodes?.[id];
  if (!n || n.hidden) return null;

  if (n.type === "svg") return renderSvgNode(n, nodes, boardId);

  if (n.type === "image") {
    const img = document.createElement("img");
    img.dataset.nodeId = n.id;
    img.src = rewriteAssetUrl(n.src || "", boardId);
    img.alt = n.name || "";
    img.draggable = false;
    applyNodeStyle(img, n.style, boardId, isRoot);
    return img;
  }

  if (n.type === "video") {
    const vid = document.createElement("video");
    vid.dataset.nodeId = n.id;
    vid.src = rewriteAssetUrl(n.src || "", boardId);
    vid.muted = true;
    vid.playsInline = true;
    vid.preload = "metadata";
    applyNodeStyle(vid, n.style, boardId, isRoot);
    return vid;
  }

  const el = document.createElement("div");
  el.dataset.nodeId = n.id;
  if (n.isComponentSet) el.dataset.compSet = "1";
  if (isRoot) el.className = "gl-board-scope";
  applyNodeStyle(el, n.style, boardId, isRoot);
  if (n.isComponentSet) {
    el.style.outline = "1.5px dashed #9747ff";
    el.style.outlineOffset = "-1px";
    if (!n.style?.borderRadius) el.style.borderRadius = "6px";
  }
  if (n.type === "text") {
    setSafeInlineText(el, n.text ?? "");
    return el;
  }
  if (Array.isArray(n.children)) {
    for (const cid of n.children) {
      const child = renderNodeTree(nodes, cid, boardId, false);
      if (child) el.appendChild(child);
    }
  }
  return el;
}

/** Patch a single already-rendered DOM node in place (style, text, image/video src) with zero subtree rebuild. */
export function patchNodeElement(el, node, boardId, isRoot = false) {
  if (!el || !node) return false;
  if (node.type === "svg" || node.type === "vector") return false;
  const keepDisplay = isRoot ? el.style.display : null;
  el.style.cssText = "";
  applyNodeStyle(el, node.style, boardId, isRoot);
  if (node.isComponentSet) {
    el.dataset.compSet = "1";
    el.style.outline = "1.5px dashed #9747ff";
    el.style.outlineOffset = "-1px";
    if (!node.style?.borderRadius) el.style.borderRadius = "6px";
  } else {
    delete el.dataset.compSet;
  }
  if (isRoot && keepDisplay === "none") el.style.display = "none";
  if (node.type === "text") {
    setSafeInlineText(el, node.text ?? "");
  } else if (node.type === "image" || node.type === "video") {
    const nextSrc = rewriteAssetUrl(node.src || "", boardId);
    if (el.getAttribute("src") !== nextSrc) el.src = nextSrc;
  }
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
        if (op.shader !== undefined || op.effects !== undefined || op.video !== undefined) {
          if (op.shader !== undefined) op.shader === null ? delete n.shader : (n.shader = op.shader);
          if (op.effects !== undefined) op.effects === null ? delete n.effects : (n.effects = op.effects);
          if (op.video !== undefined) op.video === null ? delete n.video : (n.video = op.video);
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

/** Format clean, copy-ready HTML + inline CSS for a node subtree. */
export function formatNodeHtml(nodes, id, depth = 0) {
  const n = nodes?.[id];
  if (!n || n.hidden) return "";
  const pad = "  ".repeat(depth);
  const stylePairs = Object.entries(n.style ?? {})
    .filter(([, v]) => v != null && v !== "")
    .map(([k, v]) => `${kebab(k)}:${v}`)
    .join(";");
  const stAttr = stylePairs ? ` style="${escHtml(stylePairs)}"` : "";
  if (n.type === "text") return `${pad}<p${stAttr}>${n.text ?? ""}</p>`;
  if (n.type === "image") return `${pad}<img src="${escHtml(n.src || "")}" alt="${escHtml(n.name || "")}"${stAttr} />`;
  if (n.type === "svg" && n.svg) return `${pad}${n.svg.trim()}`;
  const kids = (n.children ?? []).map((c) => formatNodeHtml(nodes, c, depth + 1)).filter(Boolean);
  if (!kids.length) return `${pad}<div${stAttr}></div>`;
  return `${pad}<div${stAttr}>\n${kids.join("\n")}\n${pad}</div>`;
}

/** Export a rendered DOM node as SVG (or PNG @2x via canvas) strictly on the client when owner enables allowExport. */
export async function exportNodeElement(domEl, name, format = "png") {
  if (!domEl) throw new Error("Select a layer to export.");
  const rect = domEl.getBoundingClientRect();
  const w = Math.max(1, Math.round(domEl.offsetWidth || rect.width));
  const h = Math.max(1, Math.round(domEl.offsetHeight || rect.height));
  const clone = domEl.cloneNode(true);
  clone.setAttribute("xmlns", "http://www.w3.org/1999/xhtml");
  const svgStr = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><foreignObject width="100%" height="100%">${new XMLSerializer().serializeToString(clone)}</foreignObject></svg>`;
  const slug = (name || "layer").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "export";

  const downloadBlob = (blob, ext) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${slug}.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  if (format === "svg") {
    downloadBlob(new Blob([svgStr], { type: "image/svg+xml;charset=utf-8" }), "svg");
    return;
  }

  const img = new Image();
  const svgUrl = URL.createObjectURL(new Blob([svgStr], { type: "image/svg+xml;charset=utf-8" }));
  try {
    await new Promise((ok, no) => {
      img.onload = ok;
      img.onerror = () => no(new Error("Couldn't rasterize this layer as PNG."));
      img.src = svgUrl;
    });
    const scale = 2;
    const canvas = document.createElement("canvas");
    canvas.width = w * scale;
    canvas.height = h * scale;
    const ctx = canvas.getContext("2d");
    ctx.scale(scale, scale);
    ctx.drawImage(img, 0, 0, w, h);
    const blob = await new Promise((ok) => canvas.toBlob(ok, "image/png"));
    if (!blob) throw new Error("PNG export failed.");
    downloadBlob(blob, "png");
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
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
