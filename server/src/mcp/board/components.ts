// Copied from src/board/components.ts by server/scripts/shared.mjs: change it there.
/**
 * Components as agents use them: what a board has, one in full, and copies placed by name with their
 * own words, from HTML (<component name="Button"><set name="Label">Save</set></component>) and from
 * board_edit. (How copies follow their component is in core.ts.)
 */
import {
  cloneTree,
  collectTokensForNodes,
  componentSetOf,
  copyTree,
  defNode,
  defaultVariantOf,
  findVariant,
  formatVariantName,
  gridLonghands,
  inlineHtml,
  spacesIn,
  instanceTree,
  instancesOf,
  instancesOfSet,
  isLibraryNodeId,
  nodeHtml,
  pageOf,
  parseHtml,
  parseLibraryNodeId,
  parseStyle,
  parseVariantName,
  PLACEMENT,
  plainText,
  rootOf,
  serializeSvg,
  sizeWord,
  subtree,
  swapVariantOps,
  treeText,
  variantOrderOf,
  variantPropertiesOf,
  variantPropsOf,
  variantsOf,
  type Board,
  type BoardNode,
  type BoardToken,
  type HEl,
  type HNode,
  type Imported,
  type LibraryPackage,
  type Op,
  type Style,
} from "./core.js";

/** A name as people mean it: "Button / Primary", "button/primary" and "Button  /  primary" are one. */
const plain = (s: string) => s.trim().replace(/\s*([/·|])\s*/g, "$1").replace(/\s+/g, " ").toLowerCase();
/** What kind of thing it is: "Button / Primary" and "Button · wide" are buttons. */
const family = (s: string) => plain(s).split(/[/·|]/)[0];

const isTop = (board: Board, n: BoardNode) => Boolean(n.isComponentSet || (n.isComponent && !componentSetOf(board, n.id)));

/** Merge enabled external Design System component definitions into a read-only view of `board`. */
function boardWithLibraries(board: Board, libraries: LibraryPackage[] = []): Board {
  if (!libraries.length) return board;
  const libraryNodes: Record<string, BoardNode> = { ...(board.libraryNodes ?? {}) };
  for (const pkg of libraries) {
    if (pkg.id === board.id) continue;
    for (const comp of pkg.components) Object.assign(libraryNodes, comp.nodes);
  }
  return { ...board, libraryNodes };
}

/** Read-only view where `libraryNodes` are also visible in `nodes` so `subtree`, `sizeWord`, and `treeText` inspect them seamlessly. */
function inspectBoard(board: Board, libraries: LibraryPackage[] = []): Board {
  const withLibs = boardWithLibraries(board, libraries);
  if (!withLibs.libraryNodes || !Object.keys(withLibs.libraryNodes).length) return withLibs;
  return { ...withLibs, nodes: { ...withLibs.libraryNodes, ...withLibs.nodes } };
}

/** Every component on a board (plus any enabled Design Systems), page by page then by library. */
export function componentsOf(board: Board, libraries: LibraryPackage[] = []): BoardNode[] {
  const out: BoardNode[] = [];
  const walk = (id: string) => {
    const n = board.nodes[id];
    if (!n || n.instanceOf) return;
    if (isTop(board, n)) out.push(n);
    for (const c of n.children ?? []) walk(c);
  };
  for (const p of board.pages) for (const id of p.children) walk(id);
  for (const pkg of libraries) {
    if (pkg.id === board.id) continue;
    for (const comp of pkg.components) {
      const top = comp.nodes[comp.refId];
      if (top) out.push(top);
    }
  }
  return out;
}

/** The layer a component draws: itself, or a set's first variant. */
const faceOf = (board: Board, n: BoardNode): BoardNode | undefined => (n.isComponentSet ? defaultVariantOf(board, n.id) : n);
const copiesOf = (board: Board, n: BoardNode) => (n.isComponentSet ? instancesOfSet(board, n.id) : instancesOf(board, n.id)).length;
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** A component by its name or id (local or from an enabled Design System). */
export function findComponent(board: Board, ref: string, written: BoardNode[] = [], libraries: LibraryPackage[] = []): BoardNode {
  const view = boardWithLibraries(board, libraries);
  const byId = defNode(view, ref);
  if (byId) {
    if (byId.isComponent || byId.isComponentSet) return byId;
    if (byId.instanceOf && defNode(view, byId.instanceOf)) return defNode(view, byId.instanceOf)!;
    throw new Error(`${byId.name} (#${ref}) isn't a component: make it one first with board_edit { do: "component", id }.`);
  }
  // What this HTML makes itself comes before what the board had.
  const fresh = written.filter((n) => isTop(view, n) && plain(n.name) === plain(ref));
  if (fresh.length) return fresh[fresh.length - 1];
  const all = componentsOf(board, libraries);
  const named = all.filter((n) => plain(n.name) === plain(ref));
  if (named.length === 1) return named[0];
  if (named.length) {
    // Prefer the board's own component if both local and library share a name; if multiple local or multiple library collide, ask for id.
    const localNamed = named.filter((n) => !isLibraryNodeId(n.id));
    if (localNamed.length === 1) return localNamed[0];
    throw new Error(`There are ${named.length} components called "${ref}": give the id of the one you mean. ${named.map((n) => `#${n.id} (${whereIs(board, n, libraries)})`).join(", ")}.`);
  }
  if (!all.length) throw new Error(`There's no component "${ref}": this board has no components yet.`);
  const words = plain(ref).split(/[^a-z0-9]+/).filter((w) => w.length > 2);
  const close = all.filter((n) => words.some((w) => plain(n.name).includes(w)));
  const names = [...new Set((close.length ? close : all).map((n) => n.name))];
  throw new Error(`There's no component "${ref}" on this board. ${close.length ? "Close to it" : "It has"}: ${names.slice(0, 12).join(", ")}${names.length > 12 ? `, and ${names.length - 12} more` : ""}. (board_components lists them all.)`);
}

const whereIs = (board: Board, n: BoardNode, libraries: LibraryPackage[] = []) => {
  const parsed = parseLibraryNodeId(n.id);
  if (parsed) {
    const pkg = libraries.find((l) => l.id === parsed.libraryId);
    const link = board.libraries?.find((l) => l.id === parsed.libraryId);
    return `Design System "${pkg?.name ?? link?.name ?? parsed.libraryId}"`;
  }
  const root = rootOf(board, n.id);
  return `page "${pageOf(board, n.id)?.name ?? "?"}"${root && root !== n.id ? `, in "${board.nodes[root]?.name}"` : ""}`;
};

/**
 * The variant of a component with these properties, written in any case. The ones not given are the
 * first variant's. `note` says when there's none like that, and what there is.
 */
export function pickVariant(board: Board, comp: BoardNode, wanted: Record<string, string> | undefined, from?: string, libraries: LibraryPackage[] = []): { id: string; note?: string } {
  const view = boardWithLibraries(board, libraries);
  const setId = componentSetOf(view, comp.id);
  const asked = Object.entries(wanted ?? {});
  if (!setId) return { id: comp.id, ...(asked.length ? { note: `${comp.name} has no variants, so ${asked.map(([k, v]) => `${k}=${v}`).join(", ")} wasn't used.` } : {}) };
  const base = from ?? (comp.isComponentSet ? defaultVariantOf(view, setId)?.id : comp.id);
  if (!base) throw new Error(`${comp.name} has no variants yet.`);
  if (!asked.length) return { id: base };
  const props = variantPropertiesOf(view, setId);
  const desired = { ...variantPropsOf(view, base) };
  const given: Record<string, string> = {};
  const wrong: string[] = [];
  for (const [k, v] of asked) {
    const p = props.find((x) => plain(x.name) === plain(k));
    const value = p?.values.find((x) => plain(x) === plain(String(v)));
    if (!p) wrong.push(`there's no property "${k}" (it has ${props.map((x) => x.name).join(", ")})`);
    else if (value === undefined) wrong.push(`${p.name} has no "${v}" (it has ${p.values.join(", ")})`);
    else given[p.name] = value;
  }
  const order = variantOrderOf(view, setId);
  const has = (id: string, want: Record<string, string>) => Object.entries(want).every(([k, v]) => variantPropsOf(view, id)[k] === v);
  // All of it; else what was asked for, whatever the rest is; else the nearest.
  const hit = variantsOf(view, setId).find((v) => has(v.id, { ...desired, ...given })) ?? findVariant(view, setId, given, Object.keys(given)[0]);
  const setName = defNode(view, setId)?.name ?? comp.name;
  if (!hit) throw new Error(`${setName} has no variants yet.`);
  if (!has(hit.id, given)) wrong.push(`there's no variant with ${formatVariantName(given, order)} together`);
  return { id: hit.id, ...(wrong.length ? { note: `${setName}: ${wrong.join("; ")}. Used ${formatVariantName(variantPropsOf(view, hit.id), order)}.` } : {}) };
}

// ---------------------------------------------------------------------------------------------
// What a copy can have of its own

export interface Part {
  /** How it's named in `set`: the layer's name, with #2, #3… for the next ones of the same name. */
  key: string;
  id: string;
  kind: "words" | "picture" | "layer";
}

const kindOf = (n: BoardNode): Part["kind"] => (n.type === "text" || (n.type === "vector" && n.tag === "text") ? "words" : n.type === "image" || n.type === "video" ? "picture" : "layer");

/** The layers in a component (or in a copy of it), as `set` names them. */
export function partsOf(board: Board, root: string): Part[] {
  const seen = new Map<string, number>();
  return subtree(board, root)
    .slice(1)
    .map((id) => {
      const n = board.nodes[id];
      const kind = kindOf(n);
      const k = `${kind}\0${plain(n.name)}`;
      const nth = (seen.get(k) ?? 0) + 1;
      seen.set(k, nth);
      return { key: nth === 1 ? n.name : `${n.name}#${nth}`, id, kind };
    });
}

/** A change to one layer of a copy, as board_edit would make it. */
export interface PartChange {
  id: string;
  text?: string;
  src?: string;
  hidden?: boolean;
  name?: string;
  style?: Record<string, string | null>;
  attrs?: Record<string, string | null>;
}

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const list = (names: string[], n: number) => `${names.slice(0, n).join(", ")}${names.length > n ? `, and ${names.length - n} more` : ""}`;

/**
 * `set` for a copy: a layer's name → its words (or a picture's file), false to hide it, true to
 * show it, or { text, src, hidden, style }. Names that aren't there come back as notes.
 */
export function partChanges(board: Board, root: string, set: Array<[string, unknown]>, what: string, origIds?: Record<string, string>): { changes: PartChange[]; notes: string[] } {
  const parts = partsOf(board, root);
  const changes: PartChange[] = [];
  const notes: string[] = [];
  const uses = new Map<string, number>();
  const find = (key: string, kinds: Array<Part["kind"]>): Part | undefined => {
    const byId = parts.find((p) => p.id === key || board.nodes[p.id].master === key || origIds?.[key] === p.id);
    if (byId) return byId;
    for (const kind of kinds) {
      const of = parts.filter((p) => p.kind === kind);
      // The same name given again is the next layer of that name.
      const nth = uses.get(plain(key)) ?? 0;
      const named = of.filter((p) => plain(board.nodes[p.id].name) === plain(key));
      const hit = named[nth] ?? (nth ? undefined : of.find((p) => plain(p.key) === plain(key) || plain(p.key) === plain(key.replace(/\s*#1$/, ""))));
      if (hit) return hit;
    }
    return undefined;
  };
  for (const [key, value] of set) {
    const v = (value !== null && typeof value === "object" ? value : typeof value === "boolean" ? { hidden: !value } : { text: String(value ?? "") }) as { text?: unknown; src?: unknown; hidden?: unknown; style?: unknown };
    const fills = v.text !== undefined || v.src !== undefined;
    const p = find(key, fills ? ["words", "picture"] : ["words", "picture", "layer"]);
    if (!p) {
      const there = find(key, ["layer"]);
      const names = parts.filter((x) => x.kind !== "layer").map((x) => x.key);
      notes.push(there ? `${what}: "${key}" is ${board.nodes[there.id].type === "frame" ? "a frame" : "a drawing"}, which has no words or picture to set; it can be hidden or restyled.` : `${what} has no "${key}" to set. ${names.length ? `It has ${list(names, 12)}.` : "It has no words or pictures."}`);
      continue;
    }
    uses.set(plain(key), (uses.get(plain(key)) ?? 0) + 1);
    const n = board.nodes[p.id];
    const ch: PartChange = { id: p.id };
    if (p.kind === "picture") {
      const src = v.src ?? v.text;
      if (src !== undefined) ch.src = String(src).trim();
    } else if (p.kind === "words" && v.text !== undefined) ch.text = wordsFor(n, parseHtml(String(v.text)).children);
    if (v.hidden !== undefined) ch.hidden = Boolean(v.hidden);
    // Words or a picture given to a layer the component hides: it's wanted, so it shows.
    else if (n.hidden && fills) ch.hidden = false;
    if (v.style && typeof v.style === "object") ch.style = v.style as Record<string, string | null>;
    changes.push(ch);
  }
  return { changes, notes };
}

/** A text layer's words from HTML: inline tags only (or, in SVG, tspans): nothing that runs. */
const wordsFor = (n: BoardNode, kids: HNode[]) => (n.type === "vector" ? kids.map(serializeSvg).join("") : inlineHtml(kids, spacesIn(n.style)));

// ---------------------------------------------------------------------------------------------
// Copies placed from HTML

/** Resolve a layer on `board` to clone by exact id or unique name (preferring top-level frames). */
export function findCloneSource(board: Board, ref: string): BoardNode {
  if (board.nodes[ref]) return board.nodes[ref];
  const want = plain(ref);
  const hits = Object.values(board.nodes).filter((n) => plain(n.name) === want);
  if (hits.length === 1) return hits[0];
  const tops = hits.filter((n) => !n.parent);
  if (tops.length === 1) return tops[0];
  if (hits.length > 1) {
    throw new Error(`Multiple layers are named "${ref}" (${hits.slice(0, 5).map((n) => `#${n.id}`).join(", ")}): pass the layer's id instead.`);
  }
  throw new Error(`There's no layer "${ref}" on board "${board.name}".`);
}

/**
 * Make a subtree copied from `srcBoard` self-contained for `dstBoard`: keep `lib:` Design System
 * copies (carrying their shadow nodes), detach foreign local component links, and collect any
 * referenced CSS custom-property tokens missing from `dstBoard`.
 */
export function prepareCrossBoardClone(
  srcBoard: Board,
  srcNodeId: string,
  dstBoard: Board,
  clonedNodes: Record<string, BoardNode>,
  libraryNodesOut: Record<string, BoardNode>,
  tokensOut: BoardToken[],
) {
  if (srcBoard.id === dstBoard.id) return;
  for (const nd of Object.values(clonedNodes)) {
    if (nd.instanceOf && isLibraryNodeId(nd.instanceOf)) {
      const ref = nd.instanceOf;
      const rootDef = srcBoard.libraryNodes?.[ref];
      if (rootDef) {
        const visit = (id: string) => {
          const d = srcBoard.libraryNodes?.[id];
          if (!d) return;
          if (!dstBoard.libraryNodes?.[id]) libraryNodesOut[id] = structuredClone(d);
          for (const cid of d.children ?? []) visit(cid);
        };
        visit(ref);
      }
    } else if (nd.instanceOf) {
      delete nd.instanceOf;
      delete nd.master;
      delete nd.overrides;
    } else if (nd.master && !isLibraryNodeId(nd.master)) {
      delete nd.master;
      delete nd.overrides;
    }
  }
  const have = new Set(dstBoard.tokens.map((t) => t.name.toLowerCase()));
  const seen = new Set(tokensOut.map((t) => t.name.toLowerCase()));
  const used = collectTokensForNodes(srcBoard, [srcNodeId]);
  for (const t of used) {
    if (t.scoped) continue;
    const k = t.name.toLowerCase();
    if (!have.has(k) && !seen.has(k)) {
      seen.add(k);
      tokensOut.push({ name: t.name, value: t.value });
    }
  }
}

/**
 * Copies for addHtmlOps to place where the HTML has <component name="…">, <clone from="…">, or an
 * element board_read gave with data-copy-of (written back, it stays a copy, with what was changed
 * in it). `changes` are each copy's own words, pictures and styles, to make once placed.
 */
export function componentPlacer(board: Board, libraries: LibraryPackage[] = [], resolveBoard?: (ref: string) => Board) {
  const changes: PartChange[] = [];
  const placed = new Set<string>();
  const used = new Set<string>();
  const libraryNodes: Record<string, BoardNode> = {};
  const tokens: BoardToken[] = [];
  // The board with what this HTML makes + enabled Design System definitions.
  const world: Board = { ...boardWithLibraries(board, libraries), nodes: { ...board.nodes } };

  const cacheLibraryComp = (compId: string) => {
    const parsed = parseLibraryNodeId(compId);
    if (!parsed) return;
    const pkg = libraries.find((l) => l.id === parsed.libraryId);
    const lc = pkg?.components.find((c) => c.refId === compId || Boolean(c.nodes[compId]));
    if (!lc) return;
    for (const [k, v] of Object.entries(lc.nodes)) {
      if (JSON.stringify(board.libraryNodes?.[k] ?? null) !== JSON.stringify(v)) {
        libraryNodes[k] = structuredClone(v);
      }
    }
  };

  const keep = (nodes: Record<string, BoardNode>, tree: { id: string; nodes: Record<string, BoardNode> }, style: Style) => {
    Object.assign(nodes, tree.nodes);
    Object.assign(world.nodes, tree.nodes);
    for (const id of Object.keys(tree.nodes)) placed.add(id);
    // Where it sits is the copy's own; the rest of its style is a change made in it.
    const own: Record<string, string | null> = {};
    for (const [k, v] of Object.entries(style)) {
      if (PLACEMENT.includes(k)) tree.nodes[tree.id].style[k] = v;
      else if (tree.nodes[tree.id].style[k] !== v) own[k] = v;
    }
    return own;
  };

  const component = (el: HEl, parent: string | null, style: Style, nodes: Record<string, BoardNode>, warnings: string[]): string | undefined => {
    Object.assign(world.nodes, nodes);
    if (el.tag === "clone") {
      const ref = el.attrs.from || el.attrs.id || el.attrs.of;
      if (!ref) throw new Error('<clone> needs `from` (the source layer id or unique name): <clone from="layerId"><set name="Title">…</set></clone>.');
      const srcBoard = el.attrs.board ? (resolveBoard ? resolveBoard(el.attrs.board) : (() => { throw new Error(`Cannot look up board "${el.attrs.board}" here.`); })()) : world;
      const srcNode = findCloneSource(srcBoard, ref);
      const tree = copyTree(srcBoard, srcNode.id, parent);
      prepareCrossBoardClone(srcBoard, srcNode.id, board, tree.nodes, libraryNodes, tokens);
      // When placing a top-level artboard inside a flex/grid container (or another spot), drop stale canvas coordinates unless given.
      if (parent) {
        delete tree.nodes[tree.id].style.left;
        delete tree.nodes[tree.id].style.top;
      }
      Object.assign(nodes, tree.nodes);
      Object.assign(world.nodes, tree.nodes);
      for (const id of Object.keys(tree.nodes)) placed.add(id);
      const rootNode = tree.nodes[tree.id];
      const customName = el.attrs.name || el.attrs["data-name"];
      if (customName) rootNode.name = customName;
      const own: Record<string, string | null> = {};
      for (const [k, v] of Object.entries(style)) {
        if (rootNode.instanceOf) {
          if (PLACEMENT.includes(k)) rootNode.style[k] = v;
          else if (rootNode.style[k] !== v) own[k] = v;
        } else {
          rootNode.style[k] = v;
        }
      }
      if (Object.keys(own).length) changes.push({ id: tree.id, style: own });
      const label = customName || srcNode.name;
      const { set, words } = insideOf(el, warnings, label);
      if (words) {
        const texts = partsOf(world, tree.id).filter((p) => p.kind === "words");
        if (texts.length === 1) set.unshift([texts[0].id, { text: words }]);
        else warnings.push(texts.length ? `${label} has ${texts.length} texts, so "${clip(plainText(words), 40)}" wasn't used: say which it is, <set name="${texts[0].key}">…</set> (it has ${list(texts.map((t) => t.key), 12)}).` : `${label} has no words, so "${clip(plainText(words), 40)}" wasn't used.`);
      }
      if (set.length) {
        const got = partChanges(world, tree.id, set, label, tree.map);
        warnings.push(...got.notes);
        changes.push(...got.changes);
      }
      return tree.id;
    }
    if (el.tag !== "component") return writtenBack(el, parent, style, nodes, warnings);
    const ref = el.attrs.name || el.attrs.of;
    if (!ref) throw new Error('<component> needs the component\'s name: <component name="Button"></component>. board_components lists the board\'s.');
    const comp = findComponent(world, ref, Object.values(nodes), libraries);
    cacheLibraryComp(comp.id);
    const pick = pickVariant(world, comp, parseVariantName(el.attrs.variant ?? ""), undefined, libraries);
    if (pick.note) warnings.push(pick.note);
    const tree = instanceTree(world, pick.id, parent);
    const label = defNode(world, componentSetOf(world, comp.id) ?? comp.id)?.name ?? comp.name;
    used.add(plain(label));
    const own = keep(nodes, tree, style);
    if (Object.keys(own).length || el.attrs["data-name"]) changes.push({ id: tree.id, ...(Object.keys(own).length ? { style: own } : {}), ...(el.attrs["data-name"] ? { name: el.attrs["data-name"] } : {}) });
    const { set, words } = insideOf(el, warnings, label);
    if (words) {
      const texts = partsOf(world, tree.id).filter((p) => p.kind === "words");
      if (texts.length === 1) set.unshift([texts[0].id, { text: words }]);
      else warnings.push(texts.length ? `${label} has ${texts.length} texts, so "${clip(plainText(words), 40)}" wasn't used: say which it is, <set name="${texts[0].key}">…</set> (it has ${list(texts.map((t) => t.key), 12)}).` : `${label} has no words, so "${clip(plainText(words), 40)}" wasn't used.`);
    }
    const got = partChanges(world, tree.id, set, label);
    warnings.push(...got.notes);
    changes.push(...got.changes);
    return tree.id;
  };

  /** A copy as board_read wrote it out, changed or not: the same copy again, not loose layers. */
  const writtenBack = (el: HEl, parent: string | null, style: Style, nodes: Record<string, BoardNode>, warnings: string[]): string | undefined => {
    const main = defNode(world, el.attrs["data-copy-of"]);
    // From another board, or its component has gone: ordinary layers.
    if (!main?.isComponent) return undefined;
    cacheLibraryComp(main.id);
    used.add(plain(defNode(world, componentSetOf(world, main.id) ?? main.id)?.name ?? main.name));
    const was = board.nodes[el.attrs["data-id"] ?? ""];
    if (was?.instanceOf !== main.id) {
      // A new one: what's in it, by the layers' names.
      const tree = instanceTree(world, main.id, parent);
      const own = keep(nodes, tree, style);
      if (Object.keys(own).length) changes.push({ id: tree.id, style: own });
      const set: Array<[string, unknown]> = [];
      const walk = (kids: HNode[]) => {
        for (const c of kids) {
          if (typeof c === "string") continue;
          const name = c.attrs["data-name"];
          if (name && (c.attrs.src !== undefined || inlineHtml(c.children))) {
            const n = partsOf(world, tree.id).find((p) => p.kind !== "layer" && plain(world.nodes[p.id].name) === plain(name));
            if (n) {
              set.push([name, c.attrs.src !== undefined ? { src: c.attrs.src } : { text: inlineHtml(c.children) }]);
              continue;
            }
          }
          walk(c.children);
        }
      };
      walk(el.children);
      const got = partChanges(world, tree.id, set, main.name);
      changes.push(...got.changes.filter((c) => c.text !== world.nodes[c.id].text || c.src !== world.nodes[c.id].src));
      return tree.id;
    }
    const tree = cloneTree(board, was.id, parent);
    const before = byId(parseHtml(nodeHtml(board, was.id, { ids: true })));
    const after = byId({ tag: "#root", raw: "#root", attrs: {}, children: [el] });
    Object.assign(nodes, tree.nodes);
    Object.assign(world.nodes, tree.nodes);
    for (const id of Object.keys(tree.nodes)) placed.add(id);
    for (const [k, v] of Object.entries(style)) if (PLACEMENT.includes(k)) tree.nodes[tree.id].style[k] = v;
    for (const [id, old] of before) {
      const now = after.get(id);
      const n = board.nodes[id];
      const ch: PartChange = { id: tree.map[id] };
      if (!now) {
        // Taken out of the HTML: a copy's layers are hidden, not removed. (What was in it goes with it.)
        if (!n.parent || !before.has(n.parent) || after.has(n.parent)) ch.hidden = true;
      } else {
        const a = styleIn(old);
        const b = id === was.id ? { ...styleIn(now) } : styleIn(now);
        for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) if (a[k] !== b[k] && !(id === was.id && PLACEMENT.includes(k))) (ch.style ??= {})[k] = b[k] ?? null;
        if (kindOf(n) === "words" && wordsFor(n, old.children) !== wordsFor(n, now.children)) ch.text = wordsFor(n, now.children);
        if (kindOf(n) === "picture" && now.attrs.src !== undefined && now.attrs.src !== old.attrs.src) ch.src = now.attrs.src;
        if (n.type === "vector") for (const k of new Set([...Object.keys(old.attrs), ...Object.keys(now.attrs)])) if (!/^(style|data-)/.test(k) && old.attrs[k] !== now.attrs[k]) (ch.attrs ??= {})[k] = now.attrs[k] ?? null;
        if (now.attrs["data-name"] && now.attrs["data-name"] !== n.name) ch.name = now.attrs["data-name"];
      }
      if (Object.keys(ch).length > 1) changes.push(ch);
    }
    if (loose(board, el)) warnings.push(`${was.name} is a copy of a component, so the layers you added inside it were left out: add them to the component, or detach the copy first (board_edit { do: "detach" }).`);
    return tree.id;
  };

  return { component, changes, placed, used, libraryNodes, tokens };
}

/**
 * HTML written in place of a layer that is, or holds, components with copies: the steps that make
 * those copies follow the new component instead, keeping what was changed in each. `work` is the board
 * with the new layers on it and the old ones still there.
 */
export function repointCopies(work: Board, target: string, made: Imported): { ops: Op[]; notes: string[]; kept: number } {
  const ops: Op[] = [];
  const notes: string[] = [];
  let kept = 0;
  const going = new Set(subtree(work, target));
  const fresh = Object.values(made.nodes).filter((n) => n.isComponent);
  for (const id of going) {
    const old = work.nodes[id];
    if (!old.isComponent) continue;
    const copies = instancesOf(work, id).filter((c) => !going.has(c));
    if (!copies.length) continue;
    const label = work.nodes[componentSetOf(work, id) ?? id].name;
    const next = fresh.find((n) => made.was?.[n.id] === id) ?? (id === target ? fresh.find((n) => made.roots.includes(n.id)) : undefined) ?? fresh.find((n) => plain(n.name) === plain(old.name));
    if (!next) {
      notes.push(`${label} went with what you replaced, so its ${count(copies.length, "copy is an ordinary layer", "copies are ordinary layers")} now. To keep a component, write it back with its data-id and data-component.`);
      continue;
    }
    for (const c of copies) ops.push(...swapVariantOps(work, c, next.id));
    kept += copies.length;
  }
  return { ops, notes, kept };
}

const styleIn = (el: HEl): Style => gridLonghands(parseStyle(el.attrs.style));

/** Elements by their data-id (a drawing's parts too). */
function byId(root: HEl): Map<string, HEl> {
  const out = new Map<string, HEl>();
  const walk = (el: HEl) => {
    if (el.attrs["data-id"]) out.set(el.attrs["data-id"], el);
    for (const c of el.children) if (typeof c !== "string") walk(c);
  };
  walk(root);
  return out;
}

/** Whether a copy's HTML has layers in it that aren't the copy's. */
function loose(board: Board, el: HEl): boolean {
  const n = board.nodes[el.attrs["data-id"] ?? ""];
  // Words and drawings have tags of their own inside.
  if (n && n.type !== "frame") return false;
  return el.children.some((c) => {
    if (typeof c === "string") return c.trim() !== "";
    if (c.attrs["data-id"] || c.attrs["data-mask-scope"] !== undefined || el.attrs["data-mask-scope"] !== undefined) return loose(board, c);
    return c.tag !== "canvas" && c.tag !== "script";
  });
}

/** What's inside a <component>: its <set>s (or anything with a name), and words of its own. */
function insideOf(el: HEl, warnings: string[], label: string): { set: Array<[string, unknown]>; words: string } {
  const set: Array<[string, unknown]> = [];
  const rest: HNode[] = [];
  const take = (kids: HNode[], into: HNode[]) => {
    for (const c of kids) {
      if (typeof c === "string") {
        into.push(c);
        continue;
      }
      const name = c.attrs.name ?? c.attrs["data-name"];
      if (c.tag === "component" || (c.tag !== "set" && !name)) {
        if (c.tag === "component" || c.tag === "div" || c.tag === "img" || c.tag === "svg") warnings.push(`${label}: layers can't go inside a copy of a component, so a <${c.tag}> in it was left out. Close <component> before the next element.`);
        else into.push(c);
        continue;
      }
      if (!name) {
        warnings.push(`${label}: a <set> needs the name of the layer it's for: <set name="Label">…</set>.`);
        continue;
      }
      // A <set> left open takes in the ones after it: they're its neighbours.
      const own: HNode[] = [];
      const entry: [string, unknown] = [name, undefined];
      set.push(entry);
      take(c.tag === "set" ? c.children : [], own);
      const words = inlineHtml(c.tag === "set" ? own : c.children);
      entry[1] = {
        ...(words ? { text: words } : {}),
        ...(c.attrs.src !== undefined ? { src: c.attrs.src } : {}),
        ...(c.attrs.hidden !== undefined ? { hidden: c.attrs.hidden !== "false" } : {}),
        ...(c.attrs.style ? { style: styleIn(c) } : {}),
        ...(!words && c.attrs.src === undefined && c.attrs.hidden === undefined && !c.attrs.style ? { text: "" } : {}),
      };
    }
  };
  take(el.children, rest);
  return { set, words: inlineHtml(rest) };
}

// ---------------------------------------------------------------------------------------------
// In words, for agents

/** "Button (Kind, Size), Badge (Status), Row": a board's components in a line. Empty if it has none. */
export function componentWords(board: Board, max = 40, libraries: LibraryPackage[] = []): string {
  const view = boardWithLibraries(board, libraries);
  const names = [...new Set(componentsOf(board, libraries).map((n) => `${n.name}${n.isComponentSet ? ` (${variantOrderOf(view, n.id).join(", ")})` : ""}`))];
  return list(names, max);
}

/** A board's components (local and from enabled Design Systems), a line each. */
export function componentList(board: Board, libraries: LibraryPackage[] = []): string {
  const all = componentsOf(board, libraries);
  if (!all.length) return 'No components on this board yet. What you\'ll use more than once, make one: write it with data-component on its element (<button data-component data-name="Button" style="…">Save</button>), or board_edit { do: "component", id } for a frame that\'s there. Then place copies with <component name="Button">Cancel</component>.';
  const view = inspectBoard(board, libraries);
  const names = new Map<string, number>();
  for (const n of all) names.set(plain(n.name), (names.get(plain(n.name)) ?? 0) + 1);
  const lines: string[] = [];
  let group = "";
  for (const n of all) {
    const at = `${whereIs(board, n, libraries)}:`;
    if (at !== group) lines.push("", (group = at));
    const face = faceOf(view, n);
    const keys = face ? partsOf(view, face.id).filter((p) => p.kind !== "layer").map((p) => p.key) : [];
    const bits = [
      `${n.name}${names.get(plain(n.name))! > 1 ? ` #${n.id}` : ""}`,
      ...(face ? [`${sizeWord(view, face.id, "width")}×${sizeWord(view, face.id, "height")}`] : ["no variants yet"]),
      ...(n.isComponentSet ? [variantPropertiesOf(view, n.id).map((p) => `${p.name}: ${p.values.join("|")}`).join("; ")] : []),
      ...(keys.length ? [`set ${list(keys.map((k) => clip(k, 30)), 5)}`] : []),
      count(copiesOf(view, n), "copy", "copies"),
    ];
    lines.push(`- ${bits.join(" · ")}`);
  }
  return `${count(all.length, "component")}. Place one in board_write_html: ${example(view, all.find((n) => n.isComponentSet) ?? all[0])}\nOne in full, with its layers' ids: board_components { board, component: "${all[0].name}" }.\n${lines.join("\n")}`;
}

/** How a component is placed, with what it says now. */
function example(board: Board, n: BoardNode, variant?: string): string {
  const face = variant ? board.nodes[variant] : faceOf(board, n);
  if (!face) return `<component name="${n.name}"></component>`;
  const label = componentSetOf(board, face.id) ? formatVariantName(variantPropsOf(board, face.id), variantOrderOf(board, componentSetOf(board, face.id)!)) : "";
  const words = partsOf(board, face.id).filter((p) => p.kind === "words");
  const says = (p: Part) => clip(plainText(board.nodes[p.id].text), 40);
  const inner = words.length === 1 ? says(words[0]) : words.slice(0, 3).map((p) => `<set name="${p.key}">${says(p)}</set>`).join("");
  return `<component name="${n.name}"${label ? ` variant="${label}"` : ""}>${inner}</component>`;
}

/** One component in full: its variants, what a copy can have of its own, and its layers with their ids. */
export function componentDetails(board: Board, ref: string, variant?: Record<string, string>, libraries: LibraryPackage[] = []): string {
  const view = inspectBoard(board, libraries);
  const found = findComponent(board, ref, [], libraries);
  const setId = componentSetOf(view, found.id);
  const comp = setId ? view.nodes[setId] : found;
  const pick = setId && !variantsOf(view, setId).length ? undefined : pickVariant(view, found, variant, undefined, libraries);
  const copies = copiesOf(view, comp);
  const fromLib = isLibraryNodeId(comp.id);
  const out = [`${comp.name} #${comp.id}: ${setId ? `a component with ${count(variantsOf(view, setId).length, "variant")}` : "a component"}, ${count(copies, "copy", "copies")}, from ${whereIs(board, comp, libraries)}.`];
  if (pick?.note) out.push(pick.note);
  if (!pick) return [...out, 'Add its first variant: board_edit { do: "variant", of }.'].join("\n");
  if (setId) out.push(`Properties: ${variantPropertiesOf(view, setId).map((p) => `${p.name}: ${p.values.join(" | ")}`).join("; ")}.`);
  const parts = partsOf(view, pick.id);
  const fill = parts.filter((p) => p.kind !== "layer");
  const hidden = parts.filter((p) => p.kind === "layer" && view.nodes[p.id].hidden);
  if (fill.length) {
    const say = (p: Part) => `${p.key} (${p.kind === "words" ? `"${clip(plainText(view.nodes[p.id].text), 40)}"` : view.nodes[p.id].type === "video" ? "a video" : "a picture"}${view.nodes[p.id].hidden ? ", hidden" : ""})`;
    out.push(`A copy can have its own: ${list(fill.map(say), 24)}.`);
  }
  if (hidden.length) out.push(`Hidden until a copy shows it: ${list(hidden.map((p) => p.key), 12)} (<set name="${hidden[0].key}" hidden="false"></set>).`);
  out.push(`Place it: ${example(view, comp, pick.id)}`);
  const label = setId ? formatVariantName(variantPropsOf(view, pick.id), variantOrderOf(view, setId)) : "";
  out.push("", `${label ? `The layers of ${label}` : "Its layers"}${fromLib ? " (edit on its Design System board to update everywhere)" : ` (change them with board_edit or board_write_html${copies ? `, and ${copies === 1 ? "its copy follows" : "its copies follow"}, except where a copy has its own` : ""})`}:`, treeText(view, pick.id, 12));
  if (setId) {
    const others = variantsOf(view, setId).filter((v) => v.id !== pick.id);
    if (others.length) out.push("", `Its other variants (\`variant\` shows one's layers): ${list(others.map((v) => `${formatVariantName(variantPropsOf(view, v.id), variantOrderOf(view, setId))} #${v.id}`), 24)}`);
  }
  return out.join("\n");
}

/**
 * What an agent could have used a component for, in HTML it just wrote: layers called what one of
 * the board's (or an enabled Design System's) components is, and the same thing built three times or more.
 */
export function componentHints(board: Board, made: { nodes: Record<string, BoardNode>; roots: string[] }, placed: Set<string>, parent: string | null, libraries: LibraryPackage[] = []): string[] {
  const notes: string[] = [];
  const inComponent = (id: string | null): boolean => {
    for (let x = id, i = 0; x && i < 1000; i++) {
      const n: BoardNode | undefined = made.nodes[x] ?? board.nodes[x];
      if (n?.isComponent || n?.isComponentSet) return true;
      x = n?.parent ?? null;
    }
    return false;
  };
  if (inComponent(parent)) return notes;
  const own = Object.values(made.nodes).filter((n) => !placed.has(n.id) && n.type === "frame" && !inComponent(n.id));
  const styledButton = Object.values(made.nodes).filter((n) => !placed.has(n.id) && n.type === "text" && !inComponent(n.id) && Boolean(n.style.background || n.style.backgroundColor || n.style.border));
  const all = componentsOf(board, libraries);
  const view = inspectBoard(board, libraries);
  const seen = new Map<string, number>();
  for (const n of [...own, ...styledButton]) if (n.parent) seen.set(family(n.name), (seen.get(family(n.name)) ?? 0) + 1);
  for (const [f, times] of seen) {
    const like = all.filter((c) => family(c.name) === f);
    if (like.length) notes.push(`You wrote "${f}" as new layers${times > 1 ? ` (${times} times)` : ""}, and this board has ${like.length === 1 ? `a component for it: ${like[0].name}` : `components for it: ${list([...new Set(like.map((c) => c.name))], 5)}`}. Unless this is meant to be different, replace ${times > 1 ? "them" : "it"}: board_write_html { target, position: "replace", html: '${example(view, like[0])}' }.`);
  }
  // Built the same: the same layers with the same styles, whatever they say and wherever they sit.
  const ids = new Map<string, number>();
  const sig = new Map<string, number>();
  const size = new Map<string, number>();
  const sign = (id: string): number => {
    const n = made.nodes[id];
    if (!n) return 0;
    const kids = (n.children ?? []).map(sign);
    const style = Object.entries(n.style).filter(([k]) => !PLACEMENT.includes(k)).sort(([a], [b]) => (a < b ? -1 : 1));
    const s = JSON.stringify([n.type, n.tag, n.instanceOf, style, kids]);
    if (!ids.has(s)) ids.set(s, ids.size + 1);
    sig.set(id, ids.get(s)!);
    size.set(id, 1 + (n.children ?? []).reduce((t, c) => t + (size.get(c) ?? 0), 0));
    return ids.get(s)!;
  };
  made.roots.forEach(sign);
  const times = new Map<number, string[]>();
  for (const n of own) if (n.parent && size.get(n.id)! >= 3 && subtreeHasWords(made.nodes, n.id)) times.set(sig.get(n.id)!, [...(times.get(sig.get(n.id)!) ?? []), n.id]);
  const told = new Set<string>();
  const walk = (id: string) => {
    const same = times.get(sig.get(id) ?? -1);
    if (same && same.length >= 3) {
      if (!told.has(same[0])) {
        told.add(same[0]);
        notes.push(`"${made.nodes[same[0]].name}" (#${same[0]}) is here ${same.length} times, built the same. Make it a component (board_edit { do: "component", id: "${same[0]}" }) and place copies of it from now on.`);
      }
      return;
    }
    if (!placed.has(id)) for (const c of made.nodes[id]?.children ?? []) walk(c);
  };
  made.roots.forEach(walk);
  return notes.slice(0, 4);
}

const subtreeHasWords = (nodes: Record<string, BoardNode>, id: string): boolean => nodes[id]?.type === "text" || (nodes[id]?.children ?? []).some((c) => subtreeHasWords(nodes, c));
