/**
 * The board tools agents use: make a board, write HTML onto it, change layers, look at the result.
 * Every write lands in the person's Studio as they watch (the open board picks it up within a
 * second), marked as an agent's change so they can undo it.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { CallToolResult, McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { fileNameOf, libraryFolder, resolveUserPath, slug } from "../util/files.js";
import { fromFileRef } from "../util/platform.js";
import {
  applyOps,
  expandOps,
  renameTokenOps,
  tokenName,
  addHtmlOps,
  canHold,
  flattenSvgOps,
  inlineHtml,
  inlineSvgStyles,
  parseHtml,
  serializeSvg,
  splitSvgOps,
  svgNodes,
  componentOps,
  copyTree,
  detachOps,
  instanceTree,
  resetOps,
  uncomponentOps,
  addVariantOps,
  addVariantPropertyOps,
  combineAsVariantsOps,
  componentSetOf,
  deleteVariantPropertyOps,
  findVariant,
  renameVariantPropertyOps,
  setVariantPropsOps,
  swapVariantOps,
  variantPropsOf,
  maskOps,
  maskGroupOps,
  inFlow,
  isFlex,
  isGrid,
  cssValue,
  freeSpot,
  PLACEMENT,
  newId,
  nodeHtml,
  pageOf,
  pxValue,
  rootOf,
  scaleOps,
  siblingsOf,
  sizeWord,
  subtree,
  cleanInteractions,
  defNode,
  isLibraryNodeId,
  parseLibraryNodeId,
  treeText,
  type Board,
  type LibraryPackage,
  type Op,
  type AgentTouch,
} from "./core.js";
import {
  applyDefaultLibrariesToNewBoard,
  checkBoardLibraryUpdates,
  disableLibraryOnBoard,
  enableLibraryOnBoard,
  listAllLibraries,
  publishBoardAsLibrary,
  resolveLibraryPackage,
  setBoardLibraryDefault,
  unpublishBoardAsLibrary,
  updateLibraryOnBoard,
} from "./libraries.js";
import {
  componentDetails,
  componentHints,
  componentList,
  componentPlacer,
  componentWords,
  componentsOf,
  findComponent,
  partChanges,
  pickVariant,
  repointCopies,
  type PartChange,
} from "./components.js";
import { drawLayers } from "./render.js";
import { builtinSvg, stickerNames, artNames } from "../render/images.js";
import { NOTE_ATTACH, SHAPE_TYPES, shapeInBox } from "../render/shapes.js";
import { cacheDir } from "../util/files.js";
import { htmlToNodes, normalizeGridStyle, settleStyle, type BoardNode, type Style } from "./core.js";
import { cssWithPhotos, dynamicPicture, isDynamicPicture, placePhotos } from "./photos.js";
import { adoptCssPictures, adoptImage, adoptImages, changeBoard, createBoard, findBoard, getBoard, isSyncedBoard, listBoards, scratchPage, setBoardChangeHook, summarizeBoard, workingNow } from "./store.js";
import { addVideoStills } from "./video.js";
import { bridgeIdentity, checkAgyListen, clientSupportsTasks, drainQueuedBridgeComments, ensureBridgeConnected, isBridgeConnected, isListening, listensInBackground, notifyBridgeBoardOps, setBridgeAgentName, startListenTask, untilListenTaskDone, waitForBridgeComments, wakeMode } from "../agent/bridge-client.js";
import { authToken, createCloudComment, fetchCloudComments, replyCloudComment } from "../cloud/client.js";
import { importFigma } from "./figma-import.js";
import { importFig } from "./fig-import.js";
import { importWebsite } from "./web-import.js";
import { anchorFor, describeAnchor, getComments, keysOf, reply, sentOnly, startThread, threadForAgent, writeSyncedComments } from "./comments.js";
import { SHADER_PRESETS, cleanShaderCode, cleanShaderParams, cleanShaderSpec, parseShaderParams, presetOf, shaderCatalog, shaderCode, shaderKey, shaderPresetName, shaderUsers, shaderValues, type ShaderSpec } from "./core.js";
import { EFFECT_TYPES, cleanEffects, defaultEffect, effectsCatalog } from "./core.js";
import { compileShaders, errorWords } from "./shader-check.js";
import { runBooleanOp, type BooleanOp } from "./boolean.js";
import { listVersions, restoreVersion, saveVersion } from "./versions.js";
import { studioApi } from "../util/studio.js";
import { guideOpened, readGuide } from "./design-guide.js";
import { applyTransformCss, extractNodePathInBox, normalizePath, pointsToSvgPath, type RectBox } from "./vector-path.js";
import { generateCloudImage, type CloudImageAspect } from "../cloud/client.js";
import { ensureDir, timestamp } from "../util/files.js";

interface AgentIdentity {
  key: string;
  session?: string;
  kind: string;
  name: string;
  cwd?: string;
}

/** This MCP server process's identity (in-app chat env or the process-bound WS bridge). */
async function whoAmI(): Promise<AgentIdentity> {
  const given = process.env.SCREENSHOTTER_AGENT_IDENTITY;
  if (given) {
    try {
      const id = JSON.parse(given) as AgentIdentity;
      if (id.key && id.name && id.kind) return { key: id.key, name: id.name, kind: id.kind, ...(id.cwd ? { cwd: id.cwd } : {}) };
    } catch {}
  }
  const b = bridgeIdentity();
  return { key: b.key, session: b.key, kind: b.kind, name: b.name, cwd: b.cwd };
}

type Content = CallToolResult["content"];
const text = (value: unknown): Content[number] => ({ type: "text", text: typeof value === "string" ? value : JSON.stringify(value, null, 2) });

/**
 * Runs a tool and adds what the agent must see whatever it asked for. Those notes go first: a long
 * result is cut or saved to a file by the agent (Claude Code keeps only the start of a big one in
 * view), and a note at its end was never read (a 157 KB board_list hid the board_listen reminder).
 * `finishing`: the agent is wrapping up (board_done), the moment it goes idle, so an agent that
 * could listen and isn't is reminded again, not only once.
 */
async function guard(fn: () => Promise<Content>, finishing = false, designing = false): Promise<CallToolResult> {
  let out: CallToolResult;
  try {
    out = { content: await fn() };
  } catch (e) {
    out = { isError: true, content: [text(e instanceof Error ? e.message : String(e))] };
  }
  // An agent starting a design without the design guide: point it there once.
  if (designing && !out.isError && !guideOpened() && !guideNudged) {
    guideNudged = true;
    out.content.unshift(
      text(
        'Glassine: before you design further, read the design guide: board_design_guide (no path lists it; { path: "website-design" } for a site or landing page, "designer" for any screen or component). It is how to make this look finished and specific to the product rather than generic, and you make its creative decisions yourself.',
      ),
    );
  }
  // Comments the person sent while the agent was busy (or that couldn't wake it): with whatever it
  // asked for, so it sees them on its next step without having to go and look.
  const queued = drainQueuedBridgeComments();
  if (queued.length) out.content.unshift(text(`New from the person in Glassine, sent to you while you worked:\n\n${queued.map((q) => q.prompt).join("\n\n---\n\n")}`));
  // An agent that can listen in the background but isn't: say so, so comments can reach it idle.
  else if ((clientSupportsTasks() || listensInBackground()) && !isListening() && (!nudged || finishing)) {
    nudged = true;
    out.content.unshift(
      text(
        finishing
          ? "Glassine: you aren't listening for the person's comments. Call board_listen now, before you finish (it runs in the background): it's how their comments on this board reach you once you're idle."
          : "Glassine: call board_listen once now (it runs in the background) so the person's comments reach you even when you're idle.",
      ),
    );
  }
  return out;
}
let nudged = false;
let guideNudged = false;
/** Boards whose components this agent has already inspected or placed. */
const componentsChecked = new Set<string>();

/** Boards this agent changed since it last saved a version of them (board_done saves one). */
const editedSinceVersion = new Set<string>();

/**
 * A version of a board in its history, where the person's history panel shows it: for a board
 * that's online that's the cloud, which only the Studio can reach (it's signed in), so the Studio
 * saves it; for one on this Mac, the library's history. `where` says when it couldn't go where the
 * panel looks.
 */
async function saveAgentVersion(boardId: string, v: { kind: "manual" | "agent"; label: string; note?: string; by: string; agent: string }): Promise<{ entry: any; where?: string }> {
  editedSinceVersion.delete(boardId);
  if (isSyncedBoard(boardId)) {
    const r = await studioApi("/api/board/versions/save", { id: boardId, ...v });
    if (r?.entry) return { entry: r.entry };
    return {
      entry: saveVersion(boardId, { ...v, force: v.kind === "manual" }),
      where: "Glassine isn't open, so this version is kept on this Mac only: the history of this board (it's online) won't show it.",
    };
  }
  return { entry: saveVersion(boardId, { ...v, force: v.kind === "manual" }) };
}

export const BOARD_INSTRUCTIONS = `Boards (live HTML/CSS UI design canvas watched in Glassine Studio):
- Check what exists FIRST: on an existing board, call board_read, board_components, and board_tokens BEFORE writing UI. Always reuse existing components and tokens instead of rebuilding UI from scratch — it saves tokens and keeps designs consistent.
- Components: board_components { board } lists all components (sizes, variants, editable text/image slots, copy counts); board_components { board, component } shows one in full with layer ids and placement syntax. Place copies inside board_write_html with <component name="Button" variant="Kind=Primary">Save</component> or <component name="Card"><set name="Title">Revenue</set><set name="Body">Up 14%</set><set name="Badge" hidden="true"></set></component>, or via board_edit { do: "copy", of: "Button", variant, into, set }. For repeated UI (buttons, rows, cards, badges, nav items), build one as a component (data-component / data-component-set in HTML, or board_edit component / componentSet / variant) and place copies. Edit a component directly via board_edit (using layer ids from board_components) or board_write_html { target, position: "replace" } — all copies update while keeping their own overrides; board_edit swap switches a copy's variant/component, detach detaches it, reset clears overrides.
- Tokens (board_tokens or board_edit token; rename updates all var() refs): shared CSS custom properties (var(--name)) for colours, type, radii, spacing.
- Build incrementally: board_create (scratchpad: true adds a page to the person's scratchpad), then board_write_html for an artboard (explicit width/height like 390×844 or 1440×900, or height:fit-content) and target frames one visual group per call.
- Design quality: before designing a site, page, screen, component or illustration, read board_design_guide; make creative decisions yourself and explain them in comments.
- HTML & CSS: inline styles only (style="…") — no classes, no <style>, no scripts. Flexbox for 1D, CSS Grid for 2D (grid-template-columns, gap, grid-column/row, grid-template-areas). Block elements become flex columns; text in p/h1–h6/span; <img> for images; inline <svg> for icons.
- Edit, verify & finish: board_edit edits layers in place (style, text, rename, move, duplicate, delete, scale, tokens, components/variants/swap/copy/library, vector/path/boolean/transform, mask, shader, effects, interact, shape, checkpoint/restore). board_read returns overview, tree (measure: true for real boxes), html, tokens, components, shaders, effects or versions. Always board_screenshot after meaningful changes to fix overflow/alignment, then call board_done (saves a version in history named by \`summary\`; checkpoint before big edits).
- Comments: call board_listen once when starting so comments reach you while idle (background task in Claude Code / Antigravity; handle, reply via board_comment / \`replies\`, then call board_listen again). Never resolve threads — only the user does.
- Imports, vectors, masks, effects, media & shaders: board_import_website (live page → layers), board_import_figma (.fig or URL). Inline <svg> imports as editable vector parts (board_edit vector/split/flatten); path/boolean/transform for Bezier shapes & PathKit booleans. data-mask ("alpha"|"vector"|"luminance") or board_edit mask for Figma masks. 16 optical/layer effects via data-glass / data-effects / board_edit effects (board_read what: "effects"). <video src="…" autoplay loop muted>. <img src="unsplash:query"> (or "#2") for free photos; AI images (gpt-image:/nano-banana:/board_generate_image) last choice unless asked. Built-in assets: sticker:<name>, art:<name>, board_edit shape (type "note" = signed sticky note; remove when obsolete). GPU WebGL shaders: data-shader="preset" or board_edit shader (board_read what: "shaders" lists all ${SHADER_PRESETS.length} presets + params; custom GLSL with uTime/uRes/uPx and // @param/@color/@choice comments). Prototypes: data-link / data-interactions or board_edit interact (click/hover/press/enter → navigate/back/overlay/variant/toggle/scroll/url).`;

const BoardRef = z.string().describe("The board's id (from board_list or board_create) or its name; \"scratchpad\" is the person's scratchpad.");

/** <img src="sticker:heart"> and "art:squiggle" become the built-in pictures as vectors (one-ink art takes `color`). */
function inlineBuiltins(nodes: Record<string, BoardNode>, warnings: string[]) {
  for (const [id, n] of Object.entries(nodes)) {
    if (n.type !== "image" || !n.src || !/^(sticker|art):/i.test(n.src)) continue;
    const got = builtinSvg(n.src);
    if (!got) {
      warnings.push(`There's no ${n.src.startsWith("art") ? "illustration" : "sticker"} "${n.src}". Stickers: ${stickerNames().join(", ")}. Illustrations: ${artNames().join(", ")}.`);
      continue;
    }
    const svg = htmlToNodes(got.mono ? got.svg.replace(/#1d1d1f/gi, "currentColor") : got.svg, { wholeSvg: true });
    const v = svg.nodes[svg.roots[0]];
    const { src: _src, ...rest } = n;
    nodes[id] = { ...rest, type: "svg", svg: v.svg, style: { width: v.style.width, height: v.style.height, ...(got.mono ? { color: "#1d1d1f" } : {}), ...n.style } };
  }
}

/** The svg layer a vector's part is drawn in. */
function rootSvg(b: Board, id: string): string {
  let x = id;
  while (b.nodes[x]?.type === "vector" && b.nodes[x].parent) x = b.nodes[x].parent!;
  return x;
}

/** Where a new layer goes for board_edit: into a frame, before/after a layer, or on the page at x/y. */
function placeFor(b: Board, c: { into?: string; before?: string; after?: string; index?: number; x?: number; y?: number }, need: (id: string) => BoardNode) {
  const ref = c.before ?? c.after;
  if (ref) {
    const r = need(ref);
    return { parent: r.parent, index: siblingsOf(b, ref).indexOf(ref) + (c.after ? 1 : 0), page: r.parent ? undefined : pageOf(b, ref)?.id };
  }
  if (c.into && c.into !== "page") {
    if (need(c.into).type !== "frame") throw new Error(`${b.nodes[c.into].name} isn't a frame.`);
    return { parent: c.into, index: c.index, page: undefined };
  }
  return { parent: null, index: undefined, page: b.pages[0].id };
}

function placeInfo(b: Board, id: string) {
  const n = b.nodes[id];
  return `${n.name} (#${id}, ${sizeWord(b, id, "width")}×${sizeWord(b, id, "height")})`;
}

/**
 * The artboards a set of layers is on, marked as being worked on, and the agent remembered as
 * having worked on them (so a comment on them can reach it).
 */
/**
 * The agent at work: the artboards it's on (they glow in the Studio), and what it just did, for its
 * cursor there (`doing`, with the layers it touched; a look leaves the artboards it wrote to alone).
 */
function workingOps(b: Board, ids: string[], me: AgentIdentity, doing: AgentTouch["doing"] = "edit"): Op[] {
  // Auto-connect the singleton process-bound WS bridge whenever an agent touches a board.
  void ensureBridgeConnected(b.id);
  const there = ids.filter((id) => b.nodes[id]);
  const roots = [...new Set(there.map((id) => rootOf(b, id)))];
  const at = new Date().toISOString();
  const looking = doing === "look" || doing === "read";
  const touch = there.length ? { touch: { ids: there.slice(0, 40), doing } } : {};
  return [...(roots.length && !looking ? [{ op: "working" as const, ids: roots, at }] : []), { op: "agent", agent: me, artboards: looking ? [] : roots, at, ...touch }];
}

/**
 * The layers a write made, in the order they're drawn (each frame before what's in it), spread
 * evenly over at most `max`: the agent's cursor walks them in the Studio, building the new layers
 * in one after another, so someone watching sees the design come together, not appear at once.
 */
function writtenLayers(b: Board, roots: string[], max = 40): string[] {
  const all: string[] = [];
  const walk = (id: string) => {
    const n = b.nodes[id];
    if (!n) return;
    all.push(id);
    for (const c of n.children ?? []) walk(c);
  };
  roots.forEach(walk);
  if (all.length <= max) return all;
  const picked = new Set<string>();
  for (let i = 0; i < max; i++) picked.add(all[Math.floor((i * all.length) / max)]);
  return all.filter((id) => picked.has(id));
}

const StyleValue = z.union([z.string(), z.number(), z.null()]);
const StyleMap = z.record(z.string(), StyleValue).describe('CSS properties in camelCase or kebab-case (backgroundColor or "background-color"), values as CSS ("12px", "#0a0a0b", "var(--brand)"). A bare number is px (except opacity, fontWeight, lineHeight, flexGrow, zIndex). null removes the property.');

const InteractionInputSchema = z.object({
  id: z.string().optional().describe("Optional interaction id (auto-generated if omitted)."),
  trigger: z.enum(["click", "hover", "press", "enter"]).optional().describe('When it fires: "click" (default), "hover", "press", or "enter" (after delay).'),
  action: z.enum(["navigate", "back", "overlay", "closeOverlay", "variant", "toggle", "scroll", "url"]).describe("Prototype action to run."),
  target: z.string().optional().describe("Target artboard/layer/instance id (or unique name). Omit on variant to target the nearest enclosing component copy."),
  variant: z.record(z.string(), z.string()).optional().describe('For action "variant": variant property updates e.g. { State: "Hover" }.'),
  variantId: z.string().optional().describe('For action "variant": direct variant component id.'),
  mode: z.enum(["toggle", "show", "hide"]).optional().describe('For action "toggle": "toggle" (default), "show", or "hide".'),
  url: z.string().optional().describe('For action "url": external http://, https://, or mailto: link.'),
  transition: z.enum(["instant", "dissolve", "slide-left", "slide-right", "slide-up", "slide-down", "push-left", "push-right", "scale"]).optional().describe("Screen/overlay transition animation."),
  duration: z.number().min(0).max(2000).optional().describe("Transition duration in ms (0–2000)."),
  position: z.enum(["center", "top", "bottom", "left", "right"]).optional().describe('For action "overlay": placement inside the viewport.'),
  backdrop: z.number().min(0).max(1).optional().describe('For action "overlay": backdrop dim opacity (0–1, default 0.45).'),
  closeOutside: z.boolean().optional().describe('For action "overlay": close when clicking outside (default true).'),
  delay: z.number().min(0).max(30000).optional().describe('For trigger "enter": delay in ms before firing (0–30000).'),
  revert: z.boolean().optional().describe('For trigger "hover"/"press" with variant/toggle: auto-revert on leave/release (default true).'),
  disabled: z.boolean().optional().describe("Disable without removing."),
});

const ChangeSchema = z.discriminatedUnion("do", [
  z.object({ do: z.literal("style"), ids: z.array(z.string()).min(1).describe("Layers to restyle."), style: StyleMap }),
  z.object({ do: z.literal("text"), id: z.string(), text: z.string().describe("The words, as inline HTML: <b>, <i>, <span style=\"…\">, <br>. For an SVG <text> part: its words (and <tspan>s).") }),
  z.object({
    do: z.literal("vector"),
    ids: z.array(z.string()).min(1).describe("Parts of a vector (or a vector layer, for its <svg>'s own attributes)."),
    attrs: z.record(z.string(), z.union([z.string(), z.number(), z.null()])).describe('SVG attributes as written in SVG: { "fill": "#ff3b30", "stroke-width": 2, "d": "M0 0L10 10", "cx": 40 }. null removes one.'),
  }),
  z.object({ do: z.literal("split"), id: z.string().describe("A vector drawn as one piece (a sticker, a shape, an older vector): a layer for each of its parts.") }),
  z.object({ do: z.literal("flatten"), id: z.string().describe("A vector in parts: one layer again, its parts as SVG markup.") }),
  z.object({
    do: z.literal("scale"),
    ids: z.array(z.string()).min(1).describe("Layers to scale, each with everything in it."),
    by: z.number().positive().max(20).describe("How much: 1.5 is half as big again, 0.5 half the size."),
  }),
  z.object({ do: z.literal("rename"), id: z.string(), name: z.string() }),
  z.object({ do: z.literal("delete"), ids: z.array(z.string()).min(1) }),
  z.object({
    do: z.literal("duplicate"),
    id: z.string(),
    count: z.number().int().min(1).max(50).optional().describe("How many copies. Default 1."),
  }),
  z.object({
    do: z.literal("move"),
    id: z.string(),
    into: z.string().optional().describe('A frame to move it into (at the end, or at `index`), or "page" for the page itself.'),
    before: z.string().optional().describe("Put it just before this layer (in that layer's frame)."),
    after: z.string().optional().describe("Put it just after this layer."),
    index: z.number().int().min(0).optional(),
  }),
  z.object({ do: z.literal("visibility"), ids: z.array(z.string()).min(1), hidden: z.boolean() }),
  z.object({ do: z.literal("lock"), ids: z.array(z.string()).min(1), locked: z.boolean() }),
  z.object({ do: z.literal("image"), id: z.string(), src: z.string().describe('A file path or URL for the image layer, "unsplash:<words>" for a free Unsplash photo ("#2" for the second), or "gpt-image:<prompt>" / "nano-banana:<prompt>" to generate an AI image through the Glassine API. On a video layer: a video file (MP4, MOV or WebM).') }),
  z.object({
    do: z.literal("artboard"),
    name: z.string(),
    width: z.coerce.number().positive(),
    height: z.union([z.literal("fit-content"), z.coerce.number().positive()]),
    x: z.number().optional(),
    y: z.number().optional(),
    style: StyleMap.optional(),
    page: z.string().optional().describe("The page's id. Default: the first page."),
  }),
  z.object({ do: z.literal("page"), name: z.string().optional().describe("A new page's name, or the new name for `id`."), id: z.string().optional(), delete: z.boolean().optional() }),
  z.object({
    do: z.literal("token"),
    name: z.string().describe('A CSS custom property name ("--brand" or "brand").'),
    value: z.string().nullable().optional().describe("Its value, or null to remove it."),
    remove: z.boolean().optional().describe("Remove this token (alternative to value: null)."),
    rename: z.string().optional().describe("A new name for it: every var() that uses it, on every layer and token, is changed to the new name."),
  }),
  z.object({ do: z.literal("component"), id: z.string().describe("A frame to make a component (or, with remove, to make ordinary again)."), remove: z.boolean().optional() }),
  z.object({
    do: z.literal("componentSet"),
    ids: z.array(z.string()).min(2).describe("Two or more frames or components to combine into a single component set with variants."),
    name: z.string().optional().describe("Name for the component set."),
  }),
  z.object({
    do: z.literal("variant"),
    of: z.string().describe("A component, variant, or component set (name or id) to add a new variant to."),
    props: z.record(z.string(), z.string()).optional().describe('Variant properties for the new variant, e.g. { State: "Hover", Size: "lg" }.'),
  }),
  z.object({
    do: z.literal("variantProps"),
    id: z.string().describe("A variant inside a component set whose property values to update."),
    props: z.record(z.string(), z.string()).describe('Property values to set, e.g. { State: "Disabled" }.'),
  }),
  z.object({
    do: z.literal("variantProperty"),
    id: z.string().describe("Component set id."),
    name: z.string().describe("Variant property name (e.g. 'Size' or 'State')."),
    value: z.string().optional().describe("Default value when adding a new property."),
    rename: z.string().optional().describe("New name when renaming an existing property."),
    remove: z.boolean().optional().describe("Remove this property from the component set."),
  }),
  z.object({
    do: z.literal("swap"),
    id: z.string().describe("An instance (copy of a component) to switch to another variant or component while preserving overrides."),
    to: z.string().optional().describe("Target variant, component, or component set (name or id)."),
    variant: z.record(z.string(), z.string()).optional().describe('Variant property values to switch to within the same component set (or target set), e.g. { State: "Hover" }.'),
  }),
  z.object({
    do: z.literal("copy"),
    of: z.string().describe("The component or component set to make a copy of (name or id)."),
    variant: z.record(z.string(), z.string()).optional().describe("When copying a component set, pick the variant matching these properties."),
    set: z.record(z.string(), z.unknown()).optional().describe('Per-copy overrides by layer name or master id: string sets words (or image src), boolean shows/hides, or { text, src, hidden, style }.'),
    style: StyleMap.optional().describe("Optional style overrides on the copy's root frame."),
    name: z.string().optional().describe("Optional custom name for this copy."),
    into: z.string().optional().describe('A frame to put the copy in (at the end, or at `index`), or "page". Default: beside the component.'),
    before: z.string().optional(),
    after: z.string().optional(),
    index: z.number().int().min(0).optional(),
    x: z.number().optional().describe("On the page: where its left edge goes."),
    y: z.number().optional(),
  }),
  z.object({
    do: z.literal("shape"),
    type: z
      .enum(SHAPE_TYPES)
      .describe(
        "One of Screenshotter's shapes: an arrow or line, an ellipse or box (outlines), a triangle, star, number badge, laurel, rating, burst, ribbon, bubble or tag; or a sticky note (note): a sentence or two in handwriting on coloured paper, signed with your name, that says what you're doing or why, beside the work (about 220×220). A note is a layer on the page, not a comment.",
      ),
    width: z.number().positive(),
    height: z.number().positive(),
    into: z.string().optional().describe('A frame to put it in, or "page".'),
    before: z.string().optional(),
    after: z.string().optional(),
    index: z.number().int().min(0).optional(),
    x: z.number().optional().describe("Left edge: on the page, or inside a frame laid out by hand."),
    y: z.number().optional(),
    fill: z.string().optional(),
    stroke: z.string().optional(),
    strokeWidth: z.number().optional().describe("In px."),
    text: z.string().optional().describe("The words of a laurel, rating, burst, ribbon, bubble, tag or sticky note (\\n starts a new line on a note)."),
    caption: z.string().optional().describe("A laurel's smaller line under its words. A sticky note's signature: yours unless you give another (\"\" for none)."),
    attach: z.enum(NOTE_ATTACH).optional().describe("A sticky note: held on with tape (the default), a pin, or nothing."),
    curl: z.boolean().optional().describe("A sticky note: its bottom corner curls up (the default)."),
    tilt: z.number().min(-12).max(12).optional().describe("A sticky note: how far the paper is turned, in degrees (a degree or two either way unless set)."),
    label: z.string().optional().describe("A badge's number or letter."),
    labelColor: z.string().optional(),
    value: z.number().optional().describe("A rating's stars, 0–5."),
    head: z.enum(["end", "start", "both", "none"]).optional(),
    bend: z.number().min(-1).max(1).optional(),
    sketch: z.boolean().optional().describe("Hand-drawn."),
    name: z.string().optional(),
  }),
  z.object({
    do: z.literal("mask"),
    ids: z.array(z.string()).min(1).describe("One layer: it becomes a mask of the layers above it (after it) in its frame. Several side by side in one frame: they go into a new mask group, the one at the back masking the rest."),
    type: z.enum(["alpha", "vector", "luminance"]).optional().describe("alpha (default): by its opacity, so a gradient to transparent fades what it masks; vector: by its outline; luminance: by its brightness (white shows, black hides)."),
    remove: z.boolean().optional().describe("Make the masks ordinary layers again (what they hid shows)."),
  }),
  z.object({
    do: z.literal("shader"),
    id: z.string().optional().describe("A frame to give a shader fill, or whose shader to change. Without it, a new frame with a shader is added (where into/before/after or x/y say, width × height)."),
    remove: z.boolean().optional().describe("Take the frame's shader away (its fills and layers stay)."),
    blend: z.enum(["normal", "multiply", "screen", "overlay", "darken", "lighten", "color-dodge", "color-burn", "hard-light", "soft-light", "difference", "exclusion", "hue", "saturation", "color", "luminosity"]).optional().describe("How the shader mixes with the frame's fills under it: overlay lays grain over a photo fill. Normal by default."),
    preset: z.string().optional().describe(`A built-in preset (${SHADER_PRESETS.map((p) => p.id).join(", ")}) or one of the board's own; board_read what "shaders" lists their params.`),
    code: z.string().max(20_000).optional().describe("GLSL fragment shader code of its own (see the instructions: uTime, uRes, uPx, and // @param, @color, @choice comments for parameters)."),
    params: z.record(z.string(), z.union([z.string(), z.number(), z.null()])).optional().describe('Parameter values by key: numbers, colours (#hex, rgb(), a name, var(--token)), choices by their word. null puts one back to its default.'),
    speed: z.number().min(-10).max(10).optional().describe("1 as made, 0.5 half as fast, 0 still."),
    time: z.number().min(-100_000).max(100_000).optional().describe("The moment (seconds) pictures of the board show, and the canvas while paused."),
    paused: z.boolean().optional().describe("Show its still instead of playing."),
    savePreset: z.string().optional().describe("Also save its code as one of the board's own presets by this name (place it again with preset)."),
    deletePreset: z.string().optional().describe("Remove one of the board's own presets (alone in a change; layers using it keep its code)."),
    width: z.number().positive().optional().describe("A new layer's width in px. Default 400."),
    height: z.number().positive().optional().describe("A new layer's height in px. Default 300."),
    into: z.string().optional().describe('A frame to put a new one in, or "page".'),
    before: z.string().optional(),
    after: z.string().optional(),
    index: z.number().int().min(0).optional(),
    x: z.number().optional().describe("Left edge: on the page, or inside a frame laid out by hand."),
    y: z.number().optional(),
    name: z.string().optional(),
  }),
  z.object({
    do: z.literal("effects"),
    id: z.string().describe("Layer to add, replace or clear optical/layer effects on (glass, pattern-refraction, lens-distortion, warp, moving-blobs, slice-shift, pixel-stretch, gooey-merge, bloom, bokeh-blur, gradient-map, color-adjust, pixelate, crt-screen, outlines, chromatic-metal)."),
    effects: z.array(z.record(z.string(), z.unknown())).optional().describe("Full stack of effects to set on the layer (empty array clears them)."),
    add: z.record(z.string(), z.unknown()).optional().describe('Append one effect (e.g. { type: "glass", refraction: 100, depth: 100, dispersion: 100, frost: 0 }).'),
    remove: z.boolean().optional().describe("Remove all effects from this layer."),
  }),
  z.object({
    do: z.literal("interact"),
    id: z.string().describe("Layer to add, replace, or clear prototype interactions on."),
    interactions: z.array(InteractionInputSchema).optional().describe("Full list of interactions to set on the layer (empty array clears them)."),
    interaction: InteractionInputSchema.optional().describe("Append one interaction (alternative to `interactions`)."),
    add: z.record(z.string(), z.unknown()).optional().describe("Alias for `interaction`: append one interaction object."),
    removeId: z.string().optional().describe("Remove the interaction with this id."),
    remove: z.boolean().optional().describe("Remove all interactions from this layer."),
  }),
  z.object({
    do: z.literal("path"),
    id: z.string().optional().describe("Existing vector <path> (or solo-path svg) to update in place. Omit to create a new editable vector path layer."),
    convert: z.string().optional().describe("Convert an existing frame or parametric shape layer into an editable vector path layer (replaces it in place)."),
    d: z.string().optional().describe("SVG path `d` string (M, L, C, S, Q, T, A, Z)."),
    points: z
      .array(
        z.object({
          x: z.number(),
          y: z.number(),
          handleIn: z.tuple([z.number(), z.number()]).optional().describe("Relative incoming Bezier tangent [dx, dy] from this point."),
          handleOut: z.tuple([z.number(), z.number()]).optional().describe("Relative outgoing Bezier tangent [dx, dy] from this point."),
          radius: z.number().min(0).optional().describe("Corner radius when adjacent segments are straight lines."),
        }),
      )
      .min(2)
      .optional()
      .describe("Structured Figma-style Bezier points (alternative to raw `d`)."),
    closed: z.boolean().optional().describe("With `points`: whether to close the loop back to the first point."),
    fill: z.string().optional().describe('Fill colour (e.g. "#3b82f6", "none", "var(--brand)").'),
    fillRule: z.enum(["nonzero", "evenodd"]).optional(),
    stroke: z.string().optional().describe('Stroke colour (e.g. "#111111", "none").'),
    strokeWidth: z.number().min(0).optional(),
    strokeLinecap: z.enum(["butt", "round", "square"]).optional(),
    strokeLinejoin: z.enum(["miter", "round", "bevel"]).optional(),
    strokeDasharray: z.string().optional().describe('Dash pattern, e.g. "6 4" or "1 4".'),
    width: z.number().positive().optional().describe("Optional display width in px (defaults to exact path bounds width)."),
    height: z.number().positive().optional().describe("Optional display height in px (defaults to exact path bounds height)."),
    into: z.string().optional().describe('A frame to put a new path in, or "page".'),
    before: z.string().optional(),
    after: z.string().optional(),
    index: z.number().int().min(0).optional(),
    x: z.number().optional().describe("Left edge: on the page, or inside a positioned frame."),
    y: z.number().optional(),
    name: z.string().optional(),
  }),
  z.object({
    do: z.literal("boolean"),
    op: z.enum(["union", "subtract", "intersect", "exclude"]).describe("Figma/PathKit boolean operation: union combines shapes, subtract cuts later shapes from the first (bottom-most), intersect keeps overlap, exclude XORs overlap."),
    ids: z.array(z.string()).min(2).max(64).describe("2 or more frames, shapes, SVGs, or vector parts to combine."),
    keep: z.boolean().optional().describe("Keep the original input layers instead of replacing them. Default false."),
    name: z.string().optional(),
  }),
  z.object({
    do: z.literal("transform"),
    ids: z.array(z.string()).min(1).describe("Layers to rotate or flip."),
    rotate: z.number().optional().describe("Set absolute rotation angle in degrees."),
    rotateBy: z.number().optional().describe("Add relative rotation in degrees (e.g. 90, -90)."),
    flip: z.enum(["x", "y"]).optional().describe("Flip horizontally (x) or vertically (y)."),
  }),
  z.object({
    do: z.literal("checkpoint"),
    label: z.string().max(160).optional().describe('Short title for this version checkpoint (e.g. "Before hero redesign").'),
    note: z.string().max(1000).optional().describe("Optional longer description of what changed."),
  }),
  z.object({
    do: z.literal("restore"),
    version: z.string().describe("Version id (from board_read what: \"versions\") to non-destructively restore. Current state is backed up automatically first."),
  }),
  z.object({ do: z.literal("detach"), id: z.string().describe("A copy of a component, to make ordinary layers.") }),
  z.object({ do: z.literal("reset"), id: z.string().describe("A copy (or a layer in one) to make match its component again.") }),
  z.object({
    do: z.literal("library"),
    action: z.enum(["list", "enable", "disable", "update", "publish", "unpublish", "default"]).describe('Manage shared Design Systems: "list", "enable", "disable", "update", "publish", "unpublish", or "default".'),
    library: z.string().optional().describe("Design System board id or name (for enable, disable, update)."),
    scope: z.enum(["personal", "team"]).optional().describe('With publish: "personal" or "team".'),
    isDefault: z.boolean().optional().describe("With publish or default: auto-enable this Design System on new boards."),
  }),
]);

/**
 * Flat, universal JSON-Schema-safe shape for MCP `board_edit` (no oneOf/anyOf/prefixItems, which
 * strict MCP clients like Gemini/Antigravity/OpenAI drop to parameters: null). Every change is
 * validated strictly against `ChangeSchema` at runtime inside the handler.
 */
const CHANGE_DO_VALUES = [
  "style",
  "text",
  "vector",
  "split",
  "flatten",
  "scale",
  "rename",
  "delete",
  "duplicate",
  "move",
  "visibility",
  "lock",
  "image",
  "artboard",
  "page",
  "token",
  "component",
  "componentSet",
  "variant",
  "variantProps",
  "variantProperty",
  "swap",
  "copy",
  "shape",
  "mask",
  "shader",
  "effects",
  "interact",
  "path",
  "boolean",
  "transform",
  "checkpoint",
  "restore",
  "detach",
  "reset",
  "library",
] as const;

const ChangeInputSchema = z.object({
  do: z.enum(CHANGE_DO_VALUES).describe('Operation kind: "page", "token", "style", "text", "artboard", "rename", "delete", "duplicate", "move", "visibility", "lock", "image", "scale", "vector", "split", "flatten", "component", "componentSet", "variant", "variantProps", "variantProperty", "swap", "copy", "detach", "reset", "library", "shape", "mask", "shader", "effects", "interact", "path", "boolean", "transform", "checkpoint", or "restore".'),
  id: z.string().optional().describe("Target layer, page, or component id."),
  ids: z.array(z.string()).optional().describe("Target layer ids (for style, vector, scale, delete, visibility, lock, mask, boolean, transform)."),
  name: z.string().optional().describe('Name for page, token ("--brand" or "brand"), artboard, rename, shape, shader, path, or boolean result.'),
  value: z.union([z.string(), z.number(), z.null()]).optional().describe("For token: CSS value string (or null to remove). For rating shape: star value 0–5."),
  rename: z.string().optional().describe("For token: new token name (updates all var() references)."),
  style: z.record(z.string(), z.union([z.string(), z.number(), z.null()])).optional().describe("CSS properties map in camelCase or kebab-case (null removes a property)."),
  text: z.string().optional().describe("Text layer inline HTML or shape/sticky-note words."),
  attrs: z.record(z.string(), z.union([z.string(), z.number(), z.null()])).optional().describe("For vector: SVG attribute map (null removes an attribute)."),
  src: z.string().optional().describe('For image: file path, URL, "unsplash:<query>", "gpt-image:<prompt>", or "nano-banana:<prompt>".'),
  page: z.string().optional().describe("Page id (for artboard placement)."),
  into: z.string().optional().describe('Parent frame id (or "page") to place/move into.'),
  before: z.string().optional().describe("Sibling layer id to insert/move before."),
  after: z.string().optional().describe("Sibling layer id to insert/move after."),
  index: z.number().int().min(0).optional().describe("Zero-based child index inside parent."),
  x: z.number().optional().describe("Left edge x coordinate in px."),
  y: z.number().optional().describe("Top edge y coordinate in px."),
  width: z.number().positive().optional().describe("Width in px (artboard, shape, shader, path)."),
  height: z.union([z.number(), z.string()]).optional().describe('Height in px (or "fit-content" for artboard).'),
  by: z.number().positive().optional().describe("For scale: scale multiplier (e.g. 1.5 or 0.5)."),
  count: z.number().int().min(1).max(50).optional().describe("For duplicate: number of copies."),
  hidden: z.boolean().optional().describe("For visibility: true hides, false shows."),
  locked: z.boolean().optional().describe("For lock: true locks, false unlocks."),
  delete: z.boolean().optional().describe("For page: true deletes page `id`."),
  remove: z.boolean().optional().describe("Remove token, component status, mask, shader, or effects."),
  of: z.string().optional().describe("For copy or variant: source component or component set (name or id)."),
  to: z.string().optional().describe("For swap: target variant, component, or component set (name or id)."),
  props: z.record(z.string(), z.string()).optional().describe("For variant / variantProps: variant property key-value map."),
  variant: z.record(z.string(), z.string()).optional().describe("For swap / copy: variant property key-value map to pick a variant in a component set."),
  set: z.record(z.string(), z.union([z.string(), z.boolean(), z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()]))])).optional().describe("For copy: per-copy overrides by slot name or layer id (string sets text/src, boolean shows/hides, or { text, src, hidden, style })."),
  type: z.string().optional().describe('For shape: shape type (arrow, line, ellipse, box, star, badge, note, etc.). For mask: "alpha", "vector", or "luminance".'),
  op: z.string().optional().describe('For boolean: "union", "subtract", "intersect", or "exclude".'),
  keep: z.boolean().optional().describe("For boolean: keep original input layers."),
  convert: z.string().optional().describe("For path: frame or shape id to convert to an editable vector path."),
  d: z.string().optional().describe("For path: SVG path `d` string."),
  points: z
    .array(
      z.object({
        x: z.number(),
        y: z.number(),
        handleIn: z.array(z.number()).optional(),
        handleOut: z.array(z.number()).optional(),
        radius: z.number().optional(),
      }),
    )
    .optional()
    .describe("For path: Bezier points [{ x, y, handleIn: [dx, dy], handleOut: [dx, dy], radius }]."),
  closed: z.boolean().optional().describe("For path with points: close loop."),
  fill: z.string().optional().describe("Fill colour (shape or path)."),
  fillRule: z.string().optional().describe('For path: "nonzero" or "evenodd".'),
  stroke: z.string().optional().describe("Stroke colour (shape or path)."),
  strokeWidth: z.number().optional().describe("Stroke width in px."),
  strokeLinecap: z.string().optional().describe('For path: "butt", "round", or "square".'),
  strokeLinejoin: z.string().optional().describe('For path: "miter", "round", or "bevel".'),
  strokeDasharray: z.string().optional().describe('For path: dash pattern e.g. "6 4".'),
  caption: z.string().optional().describe("For laurel/note shape: secondary line or signature."),
  attach: z.string().optional().describe('For sticky note: "tape", "pin", or "none".'),
  curl: z.boolean().optional().describe("For sticky note: corner curl."),
  tilt: z.number().optional().describe("For sticky note: rotation in degrees (-12..12)."),
  label: z.string().optional().describe("For badge shape or checkpoint title."),
  labelColor: z.string().optional().describe("For badge shape: label text colour."),
  head: z.string().optional().describe('For arrow shape: "end", "start", "both", or "none".'),
  bend: z.number().optional().describe("For arrow shape: curve bend (-1..1)."),
  sketch: z.boolean().optional().describe("For shape: hand-drawn style."),
  rotate: z.number().optional().describe("For transform: absolute rotation in degrees."),
  rotateBy: z.number().optional().describe("For transform: relative rotation delta in degrees."),
  flip: z.string().optional().describe('For transform: "x" or "y".'),
  blend: z.string().optional().describe("For shader: CSS mix-blend-mode."),
  preset: z.string().optional().describe("For shader: preset name."),
  code: z.string().optional().describe("For shader: GLSL fragment shader source."),
  params: z.record(z.string(), z.union([z.string(), z.number(), z.null()])).optional().describe("For shader: uniform parameter values map."),
  speed: z.number().optional().describe("For shader: playback speed multiplier."),
  time: z.number().optional().describe("For shader: paused still timestamp in seconds."),
  paused: z.boolean().optional().describe("For shader: pause animation."),
  savePreset: z.string().optional().describe("For shader: save code as a named board preset."),
  deletePreset: z.string().optional().describe("For shader: delete a saved board preset."),
  effects: z.array(z.record(z.string(), z.union([z.string(), z.number(), z.boolean()]))).optional().describe("For effects: full effect stack (empty clears)."),
  add: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional().describe('For effects: append one effect e.g. { type: "glass", refraction: 100 }.'),
  interactions: z.array(InteractionInputSchema).optional().describe("For interact: full list of prototype interactions (empty clears)."),
  interaction: InteractionInputSchema.optional().describe('For interact: append one interaction e.g. { trigger: "click", action: "navigate", target: "Pricing", transition: "slide-left" }.'),
  removeId: z.string().optional().describe("For interact: remove one interaction by its id."),
  note: z.string().optional().describe("For checkpoint: longer description."),
  version: z.string().optional().describe('For restore: version id from board_read what: "versions".'),
  action: z.string().optional().describe('For library: "list", "enable", "disable", "update", "publish", "unpublish", or "default".'),
  library: z.string().optional().describe("For library: Design System id or name."),
  scope: z.string().optional().describe('For library publish: "personal" or "team".'),
  isDefault: z.boolean().optional().describe("For library publish/default: auto-enable on new boards."),
});

function styleOf(map: Record<string, string | number | null>): Record<string, string | null> {
  const out: Record<string, string | null> = {};
  for (const [k0, v] of Object.entries(map)) {
    const k = k0.includes("-") && !k0.startsWith("--") ? k0.replace(/^-(webkit|moz|ms)-/, "$1-").replace(/-([a-z])/g, (_, c: string) => c.toUpperCase()) : k0;
    out[k] = v === null ? null : cssValue(k, v);
  }
  return out;
}

/** Turn component copy slot overrides (PartChange[]) into `set` ops, resolving photos/images/videos. */
async function partChangeOps(b: Board, changes: PartChange[], ops: Op[], photos: string[], warnings: string[]) {
  for (const ch of changes) {
    const n = b.nodes[ch.id];
    if (!n) continue;
    const patch: Extract<Op, { op: "set" }> = { op: "set", id: ch.id };
    if (ch.name !== undefined) patch.name = ch.name;
    if (ch.hidden !== undefined) patch.hidden = ch.hidden ? true : null;
    if (ch.text !== undefined) patch.text = ch.text;
    if (ch.attrs && Object.keys(ch.attrs).length) patch.attrs = ch.attrs;
    if (ch.style && Object.keys(ch.style).length) {
      const st = normalizeGridStyle(styleOf(ch.style));
      for (const [k, v] of Object.entries(st)) {
        if (typeof v === "string" && v.includes("url(")) {
          st[k] = await cssWithPhotos(v, { width: pxValue(n.style.width) ?? 1200, height: pxValue(n.style.height) ?? 800 }, warnings, photos);
        }
      }
      adoptCssPictures(st, warnings);
      patch.style = st;
    }
    if (ch.src !== undefined) {
      if (n.type === "video") {
        const got = adoptImage(ch.src);
        if (got.warning) warnings.push(got.warning);
        else {
          const one: Record<string, BoardNode> = { [n.id]: { ...n, src: got.src, poster: undefined, style: { ...n.style } } };
          await addVideoStills(one, warnings);
          patch.src = got.src;
          patch.poster = one[n.id].poster ?? null;
        }
      } else if (n.type === "image") {
        if (isDynamicPicture(ch.src)) {
          try {
            const p = await dynamicPicture(ch.src, { width: pxValue(n.style.width) ?? 1200, height: pxValue(n.style.height) ?? 800 });
            if (p.credit) photos.push(p.credit);
            patch.src = p.src;
          } catch (e) {
            warnings.push(e instanceof Error ? e.message : String(e));
          }
        } else {
          const got = adoptImage(ch.src);
          if (got.warning) warnings.push(got.warning);
          else patch.src = got.src;
        }
      }
    }
    if (Object.keys(patch).length > 2) ops.push(patch);
  }
}

type ShaderChange = Extract<z.infer<typeof ChangeSchema>, { do: "shader" }>;

/**
 * board_edit's shader change: a frame given a shader fill (a new frame, or one there), a change to
 * one (its preset, code, params, speed, time, paused, blend), the shader taken away, or one of the
 * board's own presets saved or removed. Its own code is compiled where
 * it will run, and errors come back by line.
 */
async function shaderChange(b: Board, c: ShaderChange, ops: Op[], need: (id: string) => BoardNode, touched: string[]): Promise<Record<string, unknown>> {
  if (c.deletePreset !== undefined) {
    const name = shaderPresetName(c.deletePreset);
    if (!b.shaders?.some((s) => s.name === name)) throw new Error(`There's no shader preset "${name}" on this board${b.shaders?.length ? ` (it has ${b.shaders.map((s) => s.name).join(", ")})` : ""}.`);
    const users = shaderUsers(b, name);
    // The layers using it keep drawing the same: its code goes with each.
    for (const id of users) ops.push({ op: "set", id, shader: { ...b.nodes[id].shader, code: shaderCode(b.nodes[id].shader, b.shaders) } });
    ops.push({ op: "shaderPreset", name, code: null });
    return { deletedPreset: name, layersKeepItsCode: users };
  }
  const n = c.id ? need(c.id) : undefined;
  if (n && n.type !== "frame") throw new Error(`Only frames take a shader fill; ${n.name} is ${n.type === "text" ? "text" : n.type === "image" ? "a picture" : n.type === "video" ? "a video" : "a vector"}. Give its frame the shader, or leave out id to add a new one.`);
  if (c.remove) {
    if (!n) throw new Error("remove takes the shader from a frame: name it with id.");
    if (!n.shader) throw new Error(`${n.name} has no shader to remove.`);
    ops.push({ op: "set", id: n.id, shader: null });
    touched.push(n.id);
    return { removedShader: n.id };
  }
  const was: ShaderSpec = n?.shader ?? {};
  let spec: ShaderSpec = { ...was };
  if (c.preset !== undefined) {
    const p = shaderPresetName(c.preset);
    if (!presetOf(p) && !b.shaders?.some((s) => s.name === p)) throw new Error(`There's no shader preset "${c.preset}". Built in: ${SHADER_PRESETS.map((x) => x.id).join(", ")}${b.shaders?.length ? `; this board's own: ${b.shaders.map((s) => s.name).join(", ")}` : ""}.`);
    spec = { ...spec, preset: p };
    delete spec.code;
    // A preset given to a frame brings how it blends (film grain: Overlay), unless that's said too.
    if (presetOf(p)?.blend && c.blend === undefined && !was.preset) spec.blend = presetOf(p)!.blend;
  }
  if (c.code !== undefined) {
    spec = { ...spec, code: cleanShaderCode(c.code) };
    if (c.preset === undefined) delete spec.preset;
  }
  if (!spec.preset && !spec.code) spec.preset = SHADER_PRESETS[0].id;
  const code = shaderCode(spec, b.shaders) ?? "";
  const declared = parseShaderParams(code);
  const warnings: string[] = [];
  // Values the code still has a parameter for are kept; new ones are made safe; null resets one.
  const sameCode = code === (shaderCode(was, b.shaders) ?? "");
  const params: Record<string, number | string> = {};
  for (const [k, v] of Object.entries(was.params ?? {})) if (sameCode || declared.params.some((p) => p.key === k)) params[k] = v;
  for (const [k, v] of Object.entries(c.params ?? {})) if (v === null) delete params[shaderKey(k)];
  Object.assign(params, cleanShaderParams(code, Object.fromEntries(Object.entries(c.params ?? {}).filter(([, v]) => v !== null)), warnings));
  spec.params = params;
  if (c.speed !== undefined) spec.speed = c.speed;
  if (c.time !== undefined) spec.time = c.time;
  if (c.paused !== undefined) spec.paused = c.paused;
  if (c.blend !== undefined) spec.blend = c.blend;
  spec = cleanShaderSpec(spec);
  // Its own code (or one of the board's presets) is compiled where it will run; the built-in ones are known good.
  const own = !presetOf(spec.preset) || Boolean(b.shaders?.some((s) => s.name === spec.preset));
  let errors: string[] | undefined;
  if (own && code) {
    warnings.push(...declared.warnings);
    const got = await compileShaders([code]);
    if ("unavailable" in got) warnings.push(`It couldn't be compiled here to check it (${got.unavailable}); the canvas shows any error.`);
    else if (got.get(code)?.length) errors = errorWords(got.get(code)!);
  }
  if (c.savePreset) {
    const slug = shaderPresetName(c.savePreset);
    ops.push({ op: "shaderPreset", name: slug, code });
    spec = { ...spec, preset: slug, code };
  }
  let id: string;
  if (n) {
    id = n.id;
    const size = { ...(c.width ? { width: `${c.width}px` } : {}), ...(c.height ? { height: `${c.height}px` } : {}) };
    ops.push({ op: "set", id, shader: spec, ...(c.name ? { name: c.name } : {}), ...(Object.keys(size).length ? { style: size } : {}) });
  } else {
    const where = placeFor(b, c, need);
    id = newId();
    const w = c.width ?? 400;
    const h = c.height ?? 300;
    const style: Record<string, string> = { width: `${w}px`, height: `${h}px`, flexShrink: "0", ...(presetOf(spec.preset)?.style ?? {}) };
    const holder = where.parent ? b.nodes[where.parent] : undefined;
    const laidOut = isFlex(holder) || isGrid(holder);
    if (!where.parent) Object.assign(style, { left: `${Math.round(c.x ?? freeSpot(b, where.page!, w).left)}px`, top: `${Math.round(c.y ?? 0)}px` });
    else if (!laidOut || c.x !== undefined || c.y !== undefined) {
      Object.assign(style, { position: "absolute", left: `${Math.round(c.x ?? 0)}px`, top: `${Math.round(c.y ?? 0)}px` });
      if (holder && !holder.style.position) ops.push({ op: "set", id: holder.id, style: { position: "relative" } });
    }
    // A layer of its own: a preset's look (film grain blended over what's below it) is its CSS.
    if (presetOf(spec.preset)?.style && c.blend === undefined) delete spec.blend;
    ops.push({ op: "add", nodes: { [id]: { id, type: "frame", name: c.name ?? presetOf(spec.preset)?.name ?? spec.preset ?? "Shader", parent: where.parent, shader: spec, style, children: [] } }, ids: [id], parent: where.parent, page: where.page, index: where.index, place: !where.parent && c.x === undefined });
  }
  touched.push(id);
  return {
    shader: id,
    preset: spec.preset ?? "custom",
    params: shaderValues(declared.params, spec.params),
    ...(errors ? { errors, fix: "It doesn't compile, so the layer shows this error on the canvas: fix the lines named and send the code again." } : {}),
    ...(warnings.length ? { warnings } : {}),
  };
}

/**
 * Shaders an agent wrote as HTML: their params made safe against what the shader declares,
 * and their own code compiled where it will run. Returns the ones that don't compile, with why.
 */
async function checkShaders(b: Board, nodes: Record<string, BoardNode>, warnings: string[]): Promise<Array<{ id: string; name: string; errors: string[] }>> {
  const list = Object.values(nodes).filter((n) => n.shader);
  const own: string[] = [];
  for (const n of list) {
    const code = shaderCode(n.shader, b.shaders);
    if (!code) {
      warnings.push(`The shader "${n.name}" has nothing to draw: "${n.shader?.preset ?? ""}" isn't a preset (${SHADER_PRESETS.map((p) => p.id).join(", ")}) and it has no code.`);
      continue;
    }
    const said: string[] = [];
    const params = cleanShaderParams(code, n.shader?.params ?? {}, said);
    n.shader = { ...n.shader, params };
    if (!Object.keys(params).length) delete n.shader.params;
    warnings.push(...said.map((w) => `"${n.name}": ${w}`));
    if (presetOf(n.shader.preset) && !b.shaders?.some((s) => s.name === n.shader?.preset)) continue;
    own.push(code);
    warnings.push(...parseShaderParams(code).warnings.map((w) => `"${n.name}": ${w}`));
  }
  if (!own.length) return [];
  const got = await compileShaders(own);
  if ("unavailable" in got) {
    warnings.push(`Shader code couldn't be compiled here to check it (${got.unavailable}); the canvas shows any error.`);
    return [];
  }
  const failing: Array<{ id: string; name: string; errors: string[] }> = [];
  for (const n of list) {
    const code = shaderCode(n.shader, b.shaders);
    const errs = code ? got.get(code) : undefined;
    if (errs?.length) failing.push({ id: n.id, name: n.name, errors: errorWords(errs) });
  }
  return failing;
}

export function registerBoardTools(server: McpServer) {
  // Push every committed MCP board change over the singleton /agent-bridge WebSocket immediately
  // so Studio UI and cloud sync receive deltas in <2ms without polling disk.
  setBoardChangeHook(({ id, board, applied, by, onlyWorking, agentName }) => {
    if (by !== "agent") return;
    if (!onlyWorking && applied.some((o) => o.op !== "working" && o.op !== "agent")) editedSinceVersion.add(id);
    const agents = Object.values(board.agents ?? {});
    const presence = agents
      .filter((a) => a.last)
      .map((a) => ({ key: a.key, name: a.name, kind: a.kind, session: a.session, ...a.last! }))
      .sort((x, y) => y.at.localeCompare(x.at))
      .slice(0, 8);
    notifyBridgeBoardOps({
      boardId: id,
      rev: board.rev,
      ops: applied,
      onlyWorking,
      agent: agentName,
      working: workingNow(board.working),
      presence,
    });
  });
  server.registerTool(
    "board_list",
    {
      title: "List boards",
      description: "The boards in the person's Studio (designs made of HTML and CSS): their scratchpad first, then newest first, each with its pages and artboards (ids, names, sizes, positions).",
      inputSchema: z.object({}),
    },
    () => guard(async () => [text(listBoards().map(({ thumb: _t, ...b }) => b))]),
  );

  server.registerTool(
    "board_create",
    {
      title: "Make a board",
      description:
        "Make a new, empty board in the Studio (it appears under Boards, where the person can watch you work). Returns its id and its first page. Then add artboards with board_write_html. With scratchpad: true, it adds a new page to the person's scratchpad instead (one board that's always there for trying things out): use that when they ask you to use their scratchpad.",
      inputSchema: z.object({
        name: z.string().max(120).describe("What it's for, e.g. \"Onboarding flow\" (with scratchpad, the new page's name)."),
        scratchpad: z.boolean().optional().describe("A new page on the person's scratchpad, not a new board."),
      }),
    },
    (a) =>
      guard(async () => {
        if (a.scratchpad) {
          const { board, page } = scratchPage(a.name, "agent");
          changeBoard(board.id, workingOps(board, [], await whoAmI()), "agent");
          return [text({ id: board.id, name: board.name, page, note: `A new page on the scratchpad. Pass page: "${page.id}" to board_write_html (no target) for its artboards: without it they go on the first page.` })];
        }
        const b = createBoard(a.name, "agent");
        const defaults = await applyDefaultLibrariesToNewBoard(b.id, { by: "agent" });
        const fresh = findBoard(b.id);
        changeBoard(fresh.id, workingOps(fresh, [], await whoAmI()), "agent");
        return [
          text({
            id: fresh.id,
            name: fresh.name,
            page: fresh.pages[0],
            ...(defaults.length ? { libraries: defaults } : {}),
            note: defaults.length
              ? `Enabled default Design System${defaults.length === 1 ? "" : "s"} (${defaults.join(", ")}). Call board_components and board_tokens before writing UI so you reuse its styles and components.`
              : 'Empty. Add an artboard with board_write_html (no target) or board_edit { do: "artboard" }.',
          }),
        ];
      }, false, true),
  );

  server.registerTool(
    "board_page",
    {
      title: "Add, rename, or delete a page",
      description:
        'Manage pages on a board. Use action "add" (default) with `name` to create a new page (e.g. "Design system"), "rename" with `page` and `name`, or "delete" with `page`. Returns the page id and updated page list.',
      inputSchema: z.object({
        board: BoardRef,
        action: z.enum(["add", "rename", "delete"]).optional().describe('What to do: "add" (default), "rename", or "delete".'),
        name: z.string().optional().describe("Page name (required for add and rename)."),
        page: z.string().optional().describe("Existing page id (required for rename and delete)."),
      }),
    },
    (a) =>
      guard(async () => {
        const b = findBoard(a.board);
        const action = a.action ?? "add";
        const ops: Op[] = [];
        let result: Record<string, unknown>;
        if (action === "delete") {
          if (!a.page) throw new Error("Pass `page` (the page's id) to delete a page.");
          ops.push({ op: "deletePage", id: a.page });
          result = { deletedPage: a.page };
        } else if (action === "rename") {
          if (!a.page || !a.name?.trim()) throw new Error("Pass both `page` and `name` to rename a page.");
          ops.push({ op: "setPage", id: a.page, name: a.name.trim() });
          result = { renamedPage: a.page, name: a.name.trim() };
        } else {
          if (!a.name?.trim()) throw new Error("Pass `name` for the new page.");
          const id = newId();
          ops.push({ op: "addPage", page: { id, name: a.name.trim(), children: [] } });
          result = { page: id, name: a.name.trim() };
        }
        const after = changeBoard(b.id, [...ops, ...workingOps(b, [], await whoAmI())], "agent").board;
        return [text({ ...result, pages: after.pages.map((p) => ({ id: p.id, name: p.name })), rev: after.rev })];
      }),
  );

  server.registerTool(
    "board_tokens",
    {
      title: "Manage shared design tokens",
      description:
        'Read, add, update, rename, or remove shared CSS custom property tokens (`var(--name)`) on a board. Omit `tokens` to list all current tokens; pass `tokens` to set, rename, or remove tokens in one atomic step.',
      inputSchema: z.object({
        board: BoardRef,
        tokens: z
          .array(
            z.object({
              name: z.string().describe('Token name ("--brand" or "brand").'),
              value: z.string().optional().describe('CSS value (e.g. "#d7ff3f", "12px", "16px 24px").'),
              rename: z.string().optional().describe("New token name; updates every var() reference across the board."),
              remove: z.boolean().optional().describe("Set true to delete this token."),
            }),
          )
          .max(200)
          .optional()
          .describe("Tokens to add, update, rename, or remove. Omit to list existing tokens."),
      }),
    },
    (a) =>
      guard(async () => {
        let b = findBoard(a.board);
        if (!a.tokens?.length) return [text({ tokens: b.tokens, rev: b.rev })];
        const ops: Op[] = [];
        for (const t of a.tokens) {
          let step: Op[] = [];
          if (t.rename !== undefined) {
            step = [...renameTokenOps(b, t.name, t.rename), ...(t.value !== undefined ? [{ op: "token" as const, name: tokenName(t.rename), value: t.value }] : [])];
          } else if (t.remove) {
            step = [{ op: "token", name: t.name, value: null }];
          } else if (t.value !== undefined) {
            step = [{ op: "token", name: t.name, value: t.value }];
          } else {
            throw new Error(`Give token ${tokenName(t.name)} a value, rename, or remove: true.`);
          }
          ops.push(...step);
          b = applyOps(b, step).board;
        }
        const after = changeBoard(b.id, [...ops, ...workingOps(b, [], await whoAmI())], "agent").board;
        return [text({ tokens: after.tokens, rev: after.rev })];
      }),
  );

  const enabledLibrariesFor = async (board: Board): Promise<LibraryPackage[]> => {
    if (!board.libraries?.length) return [];
    const pkgs = await Promise.all(board.libraries.map((l) => resolveLibraryPackage(l.id)));
    return pkgs.filter((p): p is LibraryPackage => Boolean(p));
  };

  server.registerTool(
    "board_components",
    {
      title: "List or inspect board components",
      description:
        'List a board\'s reusable components (including components from enabled Design Systems — sizes, variants, editable text/image slots, and copy counts), or inspect one component in full with its layer ids, variants, and placement syntax. Always call this before designing on an existing board so you reuse components (<component name="…"> in board_write_html, or board_edit copy) instead of rebuilding repeated UI elements.',
      inputSchema: z.object({
        board: BoardRef,
        component: z.string().optional().describe('Component name or id to inspect in full (e.g. "Button"). Omit to list all components on the board.'),
        variant: z.record(z.string(), z.string()).optional().describe('With component: variant properties to inspect, e.g. { Kind: "Primary", Size: "lg" }.'),
      }),
    },
    (a) =>
      guard(async () => {
        const b = findBoard(a.board);
        const libs = await enabledLibrariesFor(b);
        componentsChecked.add(b.id);
        if (a.component) return [text(componentDetails(b, a.component, a.variant, libs))];
        return [text(componentList(b, libs))];
      }),
  );

  server.registerTool(
    "board_read",
    {
      title: "Read a board",
      description:
        "Look inside a board. `what`: \"overview\" (default: pages, artboards with sizes, tokens, components summary), \"tree\" (an outline of a layer or every artboard on a page, with ids, sizes as written (320, fit, fill) and layout; `measure` adds the sizes they really came out at), \"html\" (a layer and what's in it as HTML with inline styles and data-id on every element), \"tokens\", \"components\" (list of reusable components — prefer board_components for full details), \"shaders\" (the shader presets, built in and the board's own, with their params), \"effects\" (all 16 optical & layer effects with their parameters), or \"versions\" (saved version checkpoints, auto-saves, and agent milestones).",
      inputSchema: z.object({
        board: BoardRef,
        what: z.enum(["overview", "tree", "html", "tokens", "components", "shaders", "effects", "versions"]).optional(),
        node: z.string().optional().describe("A layer's id, for tree and html. Default: every artboard on the page."),
        page: z.string().optional().describe("A page's id. Default: the first page."),
        depth: z.number().int().min(1).max(20).optional().describe("How many levels the tree goes down. Default 4."),
        measure: z.boolean().optional().describe("With tree: draw the board and add each layer's real box (x,y relative to its artboard, width×height). Slower."),
      }),
    },
    (a) =>
      guard(async () => {
        const b = findBoard(a.board);
        const what = a.what ?? (a.node ? "tree" : "overview");
        const page = a.page ? b.pages.find((p) => p.id === a.page) : a.node ? pageOf(b, a.node) : b.pages[0];
        if (!page) throw new Error(`There's no page ${a.page} on this board.`);
        if (a.node && !b.nodes[a.node]) throw new Error(`There's no layer ${a.node} on this board.`);
        const ids = a.node ? [a.node] : page.children;
        if (what === "overview") {
          const s = summarizeBoard(b);
          const libs = await enabledLibrariesFor(b);
          const comps = componentsOf(b, libs);
          const updates = b.libraries?.length ? await checkBoardLibraryUpdates(b) : [];
          const avail = await listAllLibraries().catch(() => []);
          const unenabled = avail.filter((l) => l.id !== b.id && !b.libraries?.some((e) => e.id === l.id));
          return [
            text({
              id: b.id,
              name: b.name,
              rev: b.rev,
              pages: s.pages,
              tokens: b.tokens,
              ...(b.library ? { publishedAsLibrary: { version: b.library.publishedVersion, scope: b.library.scope, isDefault: Boolean(b.library.isDefault) } } : {}),
              ...(b.libraries?.length ? { libraries: b.libraries.map((l) => ({ id: l.id, name: l.name, version: l.version, scope: l.scope })) } : {}),
              ...(updates.length ? { libraryUpdates: updates.map((u) => ({ id: u.libraryId, name: u.libraryName, from: u.fromVersion, to: u.toVersion })) } : {}),
              ...(!b.libraries?.length && unenabled.length ? { availableLibraries: unenabled.slice(0, 8).map((l) => ({ id: l.id, name: l.name, scope: l.scope, components: l.componentCount, tokens: l.tokenCount })) } : {}),
              ...(comps.length ? { componentCount: comps.length, components: componentWords(b, 40, libs), componentsHint: "Call board_components to see variants, slots, and placement syntax before writing UI." } : {}),
              ...(b.shaders?.length ? { shaderPresets: b.shaders.map((x) => x.name) } : {}),
              layers: s.layers,
              editedAt: b.updatedAt,
              lastEditBy: b.by,
            }),
          ];
        }
        if (what === "components") {
          const libs = await enabledLibrariesFor(b);
          componentsChecked.add(b.id);
          return [text(componentList(b, libs))];
        }
        if (what === "tokens") return [text(b.tokens.length ? b.tokens : "No tokens yet. Add one with board_edit { do: \"token\", name, value }.")];
        if (what === "versions") {
          if (isSyncedBoard(b.id)) {
            const r = await studioApi(`/api/board/versions?id=${encodeURIComponent(b.id)}`);
            if (r) return [text({ versions: r.versions ?? [], ...(r.cloud ? { in: "the cloud (this board is online)" } : {}) })];
            return [text({ currentRev: b.rev, versions: listVersions(b.id), note: "Glassine isn't open: these are the versions kept on this Mac; this board is online, so its history is in the cloud." })];
          }
          return [text({ currentRev: b.rev, versions: listVersions(b.id) })];
        }
        if (what === "effects") return [text(`Optical & layer effects (board_edit { do: "effects", id, add: { type: "glass", ... } }, or <div data-glass> / <div data-effects='[...]'>):\n${effectsCatalog()}`)];
        if (what === "shaders") return [text(`Shader presets (board_edit { do: "shader", preset, params }, or <div data-shader="…" data-params='{…}'>). Each param: its range and default, or "colour", or its words.\n${shaderCatalog(b.shaders ?? [])}\n\nOptical & layer effects (board_edit { do: "effects", id, add: { type: "glass", ... } }, or <div data-glass> / <div data-effects='[...]'>):\n${effectsCatalog()}`)];
        if (what === "html") return [text(ids.map((id) => nodeHtml(b, id, { ids: true })).join("\n\n") || "The page is empty.")];
        let out = ids.map((id) => treeText(b, id, a.depth ?? 4)).join("\n\n") || "The page is empty.";
        if (a.measure && ids.length) {
          const { boxes } = await drawLayers(b, ids, { scale: 0.25 });
          // A grid also says the tracks it was drawn with, in px.
          const drawn = (v: string | undefined) => (v ?? "").replace(/\[[^\]]*\]\s*/g, "").replace(/(\d+(?:\.\d+)?)px/g, (_, n: string) => String(Math.round(Number(n) * 10) / 10)).trim();
          const tracks = (id: string) => (boxes[id].columns ? ` · drawn columns ${drawn(boxes[id].columns)} rows ${drawn(boxes[id].rows) || "none"}` : "");
          out = out.replace(/#([a-z0-9]+) /g, (m, id: string) => (boxes[id] ? `${m}[${boxes[id].x},${boxes[id].y} ${boxes[id].width}×${boxes[id].height}${tracks(id)}] ` : m));
        }
        return [text(out)];
      }),
  );

  server.registerTool(
    "board_write_html",
    {
      title: "Write HTML onto a board",
      description:
        'Add layers to a board from HTML with inline styles. Reuse existing components directly in HTML with <component name="Button" variant="Kind=Primary">Save</component> or <component name="Card"><set name="Title">Hello</set><set name="Avatar" src="unsplash:portrait"/></component> (call board_components first to see names, variants, and slots); mark new reusable pieces with data-component (or data-component-set). Without `target`, each top-level element becomes a new artboard on the page (give it a width and height; placed to the right of others unless x/y given). With `target` (a frame\'s id), the HTML goes inside it (or "before"/"after"/"replace"; replacing a component keeps its existing copies linked). Write one visual group per call so the person sees the design come together. Returns the new layers\' ids and outline.',
      inputSchema: z.object({
        board: BoardRef,
        html: z.string().min(1).max(400_000),
        target: z.string().optional().describe("The frame to write into (or beside, with position)."),
        position: z.enum(["inside", "before", "after", "replace"]).optional().describe("Where the HTML goes relative to target. Default inside."),
        index: z.number().int().min(0).optional().describe("With position inside: where among the frame's layers (0 = first). Default: last."),
        page: z.string().optional().describe("For new artboards: the page's id. Default: the first page."),
        x: z.number().optional().describe("For a new artboard: where its left edge goes on the page."),
        y: z.number().optional(),
        preview: z.boolean().optional().describe("Also return a picture of the artboard after the change. Default false."),
      }),
    },
    (a) =>
      guard(async () => {
        const b = findBoard(a.board);
        const mode = a.position ?? "inside";
        let parent: string | null = null;
        let index: number | undefined;
        let page = a.page;
        const extra: Op[] = [];
        if (a.target) {
          const t = b.nodes[a.target];
          if (!t) throw new Error(`There's no layer ${a.target} on this board.`);
          const vectorish = (x: BoardNode | null | undefined) => Boolean(x && ((x.type === "svg" && !x.svg) || (x.type === "vector" && x.tag === "g")));
          if (vectorish(mode === "inside" ? t : t.parent ? b.nodes[t.parent] : null)) {
            // SVG into a vector: its elements become parts of it.
            const into = mode === "inside" ? t.id : t.parent!;
            const el = parseHtml(`<svg>${a.html}</svg>`).children.find((c): c is Exclude<typeof c, string> => typeof c !== "string" && c.tag === "svg");
            const got = el ? svgNodes(inlineSvgStyles(el), into, {}, "") : null;
            const kids = got ? got.nodes[got.id].children ?? [] : [];
            if (!got || !kids.length) throw new Error("Write SVG elements (rect, circle, path, g, text…) into a vector.");
            // Pictures (<image href>) are copied into the library, as an <img>'s are.
            const warnings: string[] = [];
            adoptImages(got.nodes, warnings);
            const nodes = { ...got.nodes };
            delete nodes[got.id];
            for (const k of kids) nodes[k] = { ...nodes[k], parent: into };
            const sibs = b.nodes[into].children ?? [];
            const at = mode === "inside" ? a.index : sibs.indexOf(t.id) + (mode === "after" ? 1 : 0);
            const ops: Op[] = [{ op: "add", nodes, ids: kids, parent: into, index: at }];
            if (got.nodes[got.id].defs) ops.push({ op: "set", id: rootSvg(b, into), defs: `${b.nodes[rootSvg(b, into)].defs ?? ""}${got.nodes[got.id].defs}` });
            if (mode === "replace") ops.push({ op: "delete", ids: [t.id] });
            const after = changeBoard(b.id, ops, "agent").board;
            changeBoard(b.id, workingOps(after, writtenLayers(after, kids), await whoAmI(), "write"), "agent");
            return [text({ created: kids.map((id) => ({ id, name: after.nodes[id]?.name })), outline: kids.map((id) => treeText(after, id, 3)).join("\n"), warnings: warnings.length ? warnings : undefined })];
          }
          if (mode === "inside") {
            if (t.type !== "frame") throw new Error(`${t.name} is ${t.type === "text" ? "a text layer" : t.type === "vector" ? "part of a vector" : `an ${t.type} layer`}, which can't hold layers: target its frame, or use position "after".`);
            parent = t.id;
            index = a.index;
          } else {
            parent = t.parent;
            const sibs = siblingsOf(b, t.id);
            index = sibs.indexOf(t.id) + (mode === "after" ? 1 : 0);
            if (!parent) page = pageOf(b, t.id)?.id;
            if (mode === "replace") extra.push({ op: "delete", ids: [t.id] });
          }
        } else if (page && !b.pages.some((p) => p.id === page)) throw new Error(`There's no page ${page} on this board.`);
        const libs = await enabledLibrariesFor(b);
        const placer = componentPlacer(b, libs);
        const made = addHtmlOps(a.html, parent, { page, index, component: placer.component });
        if (!made.roots.length) throw new Error("The HTML had nothing to draw (no elements or words).");
        inlineBuiltins(made.nodes, made.warnings);
        const photos: string[] = [];
        await placePhotos(made.nodes, made.warnings, photos);
        adoptImages(made.nodes, made.warnings);
        await addVideoStills(made.nodes, made.warnings);
        const shaderErrors = await checkShaders(b, made.nodes, made.warnings);
        // New artboards go where asked, else to the right of the others.
        if (!parent) {
          const pid = page ?? b.pages[0].id;
          const was = mode === "replace" && a.target && !b.nodes[a.target]?.parent ? b.nodes[a.target] : undefined;
          // An artboard being replaced keeps its place; any other new one goes where asked, else beside the others.
          const auto = a.x === undefined && a.y === undefined && !was;
          let { left, top } =
            a.x !== undefined || a.y !== undefined ? { left: a.x ?? 0, top: a.y ?? 0 } : was ? { left: pxValue(was.style.left) ?? 0, top: pxValue(was.style.top) ?? 0 } : freeSpot(b, pid, 0);
          // Beside the others: found again when the change lands, against the board as it is then.
          if (auto) for (const o of made.ops) if (o.op === "add" && !o.parent) o.place = true;
          for (const id of made.roots) {
            const s = made.nodes[id].style;
            s.left = `${Math.round(left)}px`;
            s.top = `${Math.round(top)}px`;
            delete s.position;
            if (!s.width) made.warnings.push(`The artboard "${made.nodes[id].name}" has no width, so it's as wide as its content: give it one (e.g. width:390px).`);
            left += (pxValue(s.width) ?? 400) + 120;
          }
        }
        const libCacheOps: Op[] = Object.keys(placer.libraryNodes).length ? [{ op: "libraryNodes", nodes: placer.libraryNodes }] : [];
        let work = applyOps(b, expandOps(b, [...libCacheOps, ...made.ops])).board;
        const overrideOps: Op[] = [];
        if (placer.changes.length) {
          await partChangeOps(work, placer.changes, overrideOps, photos, made.warnings);
          if (overrideOps.length) work = applyOps(work, expandOps(work, overrideOps)).board;
        }
        const repOps: Op[] = [];
        if (mode === "replace" && a.target) {
          const rep = repointCopies(work, a.target, made);
          repOps.push(...rep.ops);
          made.warnings.push(...rep.notes);
        }
        const ops: Op[] = [...libCacheOps, ...made.ops, ...overrideOps, ...repOps, ...extra];
        // Replacing: the new layers go where the old one was, before it's removed.
        const changed = changeBoard(b.id, ops, "agent");
        const after = changed.board;
        for (const id of Object.keys(made.nodes)) {
          const m = after.nodes[id];
          if (m?.mask && !m.parent) made.warnings.push(`"${m.name}" has data-mask but sits on the page: a mask works inside a frame, at the back of the layers it masks.`);
          else if (m?.mask && inFlow(after, id)) made.warnings.push(`The mask "${m.name}" (#${id}) is placed by its frame's flex or grid layout, so where it is can't be told from its CSS: give it position:absolute with left, top, width and height (and the layers it masks too), or board_edit mask it with them to make a mask group.`);
        }
        changeBoard(b.id, workingOps(after, writtenLayers(after, made.roots), await whoAmI(), "write"), "agent");
        const hints = componentHints(b, made, placer.placed, parent, libs);
        if (placer.used.size) {
          componentsChecked.add(b.id);
        } else if (!componentsChecked.has(b.id) && componentsOf(b, libs).length > 0 && !hints.length) {
          componentsChecked.add(b.id);
          const allComps = componentsOf(b, libs);
          hints.push(`This board already has ${allComps.length} reusable component${allComps.length === 1 ? "" : "s"} (${componentWords(b, 12, libs)}). Call board_components before adding more UI so you reuse them with <component name="…">.`);
        }
        const out: Content = [
          text({
            created: made.roots.map((id) => ({ id, name: after.nodes[id]?.name })),
            outline: made.roots.map((id) => treeText(after, id, 4)).join("\n\n"),
            photos: photos.length ? [...new Set(photos)] : undefined,
            shaderErrors: shaderErrors.length ? { layers: shaderErrors, fix: "These don't compile, so each shows its error on the canvas: fix the lines named and send the code again (board_edit { do: \"shader\", id, code })." } : undefined,
            hints: hints.length ? hints : undefined,
            warnings: made.warnings.length ? made.warnings : undefined,
          }),
        ];
        if (a.preview) {
          const root = rootOf(after, made.roots[0]);
          const { images } = await drawLayers(after, [root], { scale: 1, maxEdge: 1400 });
          if (images[root]) out.push({ type: "image", data: images[root].toString("base64"), mimeType: "image/png" });
        }
        return out;
      }, false, true),
  );

  server.registerTool(
    "board_edit",
    {
      title: "Edit layers, pages, and tokens on a board",
      description:
        'Change a board in one atomic undoable batch (`changes`). Supports: page ({ do: "page", name } to add, { do: "page", id, name } to rename, { do: "page", id, delete: true } to delete), token ({ do: "token", name, value } to add/update shared CSS tokens var(--name), { do: "token", name, rename } to rename everywhere, value: null or remove: true to delete), style ({ do: "style", ids, style }), text ({ do: "text", id, text }), artboard ({ do: "artboard", name, width, height, page }), rename, delete, duplicate, move, visibility, lock, image, scale, vector, split, flatten, component, componentSet, variant, variantProps, variantProperty, swap, copy, detach, reset, shape, mask, shader, effects, path, boolean, transform, checkpoint, and restore. Returns what each change did.',
      inputSchema: z.object({ board: BoardRef, changes: z.array(ChangeInputSchema).min(1).max(200) }),
    },
    (a) =>
      guard(async () => {
        const parsedChanges = z.array(ChangeSchema).min(1).max(200).safeParse(a.changes);
        if (!parsedChanges.success) {
          const iss = parsedChanges.error.issues[0];
          const where = iss?.path?.length ? `changes[${iss.path.join(".")}]: ` : "";
          throw new Error(`Invalid board_edit change — ${where}${iss?.message || "check required fields for this operation."}`);
        }
        let b = findBoard(a.board);
        const ops: Op[] = [];
        const results: unknown[] = [];
        const photos: string[] = [];
        const photoWarnings: string[] = [];
        const touched: string[] = [];
        const need = (id: string) => {
          if (!b.nodes[id]) throw new Error(`There's no layer ${id} on this board.`);
          return b.nodes[id];
        };
        let applied = 0;
        for (const c of parsedChanges.data) {
          switch (c.do) {
            case "style":
              for (const id of c.ids) need(id);
              for (const id of c.ids) {
                // Grid shorthands as longhands (one side of a line keeps the other side the layer has).
                const style = normalizeGridStyle(styleOf(c.style), b.nodes[id].style);
                // url(unsplash:…) becomes a photo the layer's shape (each layer its own size).
                const n = b.nodes[id];
                const box = { width: pxValue(style.width ?? n.style.width) ?? 1200, height: pxValue(style.height ?? n.style.height) ?? 800 };
                for (const [k, v] of Object.entries(style)) {
                  if (!v || !/url\(\s*['"]?(unsplash:|https?:\/\/unsplash\.com\/photos\/|(?:gpt-image|openai|nano-banana|gemini|ai):)/i.test(v)) continue;
                  // A photo that can't be had leaves the property as it was (the warning says why).
                  const done = await cssWithPhotos(v, box, photoWarnings, photos);
                  if (done === null) delete style[k];
                  else style[k] = done;
                }
                adoptCssPictures(style, photoWarnings);
                ops.push({ op: "set", id, style });
              }
              touched.push(...c.ids);
              results.push({ styled: c.ids.length });
              break;
            case "text": {
              const n = need(c.id);
              const svgText = n.type === "vector" && n.tag === "text";
              if (n.type !== "text" && !svgText) throw new Error(`${n.name} isn't a text layer.`);
              // Only words and inline tags (or, in SVG, tspans) are kept: nothing that runs.
              const words = svgText ? parseHtml(c.text).children.map(serializeSvg).join("") : inlineHtml(parseHtml(c.text).children);
              ops.push({ op: "set", id: c.id, text: words });
              touched.push(c.id);
              results.push({ text: c.id });
              break;
            }
            case "vector": {
              for (const id of c.ids) {
                const n = need(id);
                if (n.type !== "vector" && !(n.type === "svg" && !n.svg)) throw new Error(`${n.name} isn't part of a vector${n.type === "svg" ? " (it's drawn as one piece: split it first)" : ""}.`);
              }
              const attrs = Object.fromEntries(Object.entries(c.attrs).map(([k, v]) => [k, v === null ? null : String(v)]));
              for (const id of c.ids) ops.push({ op: "set", id, attrs });
              touched.push(...c.ids);
              results.push({ vector: c.ids.length });
              break;
            }
            case "split":
              ops.push(...splitSvgOps(b, need(c.id).id));
              touched.push(c.id);
              results.push({ split: c.id });
              break;
            case "flatten":
              ops.push(...flattenSvgOps(b, need(c.id).id));
              touched.push(c.id);
              results.push({ flattened: c.id });
              break;
            case "scale": {
              for (const id of c.ids) need(id);
              // `b` already has this call's earlier changes (they're applied as each one is read).
              for (const id of c.ids) ops.push(...scaleOps(b, id, c.by));
              results.push({ scaled: c.ids.length, by: c.by });
              break;
            }
            case "rename":
              need(c.id);
              ops.push({ op: "set", id: c.id, name: c.name });
              results.push({ renamed: c.id });
              break;
            case "delete":
              for (const id of c.ids) need(id);
              ops.push({ op: "delete", ids: c.ids });
              results.push({ deleted: c.ids.length });
              break;
            case "duplicate": {
              const n = need(c.id);
              const copies: string[] = [];
              const sibs = siblingsOf(b, c.id);
              let at = sibs.indexOf(c.id) + 1;
              for (let k = 0; k < (c.count ?? 1); k++) {
                const clone = copyTree(b, c.id, n.parent);
                // A copied artboard goes beside the rest instead of on top of the original.
                if (!n.parent) {
                  const spot = freeSpot(b, pageOf(b, c.id)!.id, 0);
                  const shift = (pxValue(n.style.width) ?? 400) + 120;
                  clone.nodes[clone.id].style.left = `${spot.left + k * shift}px`;
                  clone.nodes[clone.id].style.top = n.style.top ?? "0px";
                }
                ops.push({ op: "add", nodes: clone.nodes, ids: [clone.id], parent: n.parent, page: n.parent ? undefined : pageOf(b, c.id)?.id, index: at++, place: !n.parent });
                copies.push(clone.id);
              }
              touched.push(...copies);
              results.push({ duplicated: c.id, copies });
              break;
            }
            case "move": {
              need(c.id);
              const ref = c.before ?? c.after;
              if (ref) {
                const r = need(ref);
                const sibs = siblingsOf(b, ref).filter((x) => x !== c.id);
                const i = sibs.indexOf(ref) + (c.after ? 1 : 0);
                ops.push({ op: "move", id: c.id, parent: r.parent, page: r.parent ? undefined : pageOf(b, ref)?.id, index: i });
              } else if (c.into === "page") ops.push({ op: "move", id: c.id, parent: null, page: pageOf(b, c.id)?.id, index: c.index });
              else if (c.into) {
                const t = need(c.into);
                if (!canHold(t, need(c.id))) throw new Error(`${t.name} can't hold ${b.nodes[c.id].name}: frames hold layers, and a vector (or a group in one) holds a vector's parts.`);
                ops.push({ op: "move", id: c.id, parent: c.into, index: c.index });
              } else throw new Error("A move needs `into`, `before` or `after`.");
              touched.push(c.id);
              results.push({ moved: c.id });
              break;
            }
            case "visibility":
              for (const id of c.ids) need(id);
              for (const id of c.ids) ops.push({ op: "set", id, hidden: c.hidden ? true : null });
              results.push({ [c.hidden ? "hidden" : "shown"]: c.ids.length });
              break;
            case "lock":
              for (const id of c.ids) need(id);
              for (const id of c.ids) ops.push({ op: "set", id, locked: c.locked ? true : null });
              results.push({ [c.locked ? "locked" : "unlocked"]: c.ids.length });
              break;
            case "image": {
              const n = need(c.id);
              if (n.type === "video") {
                // A new video: in the library, with its own first frame as its still.
                const got = adoptImage(c.src);
                if (got.warning) throw new Error(got.warning);
                const one: Record<string, BoardNode> = { [n.id]: { ...n, src: got.src, poster: undefined, style: { ...n.style } } };
                await addVideoStills(one);
                ops.push({ op: "set", id: c.id, src: got.src, poster: one[n.id].poster ?? null });
                touched.push(c.id);
                results.push({ video: c.id });
                break;
              }
              if (n.type !== "image") throw new Error(`${n.name} isn't an image or video layer.`);
              if (isDynamicPicture(c.src)) {
                const p = await dynamicPicture(c.src, { width: pxValue(n.style.width) ?? 1200, height: pxValue(n.style.height) ?? 800 });
                if (p.credit) photos.push(p.credit);
                ops.push({ op: "set", id: c.id, src: p.src });
                touched.push(c.id);
                results.push({ image: c.id });
                break;
              }
              const got = adoptImage(c.src);
              if (got.warning) throw new Error(got.warning);
              ops.push({ op: "set", id: c.id, src: got.src });
              touched.push(c.id);
              results.push({ image: c.id });
              break;
            }
            case "artboard": {
              const pid = c.page ?? b.pages[0].id;
              if (!b.pages.some((p) => p.id === pid)) throw new Error(`There's no page ${pid} on this board.`);
              const spot = c.x !== undefined || c.y !== undefined ? { left: c.x ?? 0, top: c.y ?? 0 } : freeSpot(b, pid, c.width);
              const id = newId();
              const style = settleStyle({ display: "flex", flexDirection: "column", backgroundColor: "#ffffff", overflow: "hidden", ...Object.fromEntries(Object.entries(normalizeGridStyle(styleOf(c.style ?? {}))).filter(([, v]) => v !== null)), width: `${c.width}px`, height: c.height === "fit-content" ? "fit-content" : `${c.height}px`, left: `${Math.round(spot.left)}px`, top: `${Math.round(spot.top)}px` } as Style) as Record<string, string>;
              ops.push({ op: "add", nodes: { [id]: { id, type: "frame", name: c.name, parent: null, style, children: [] } }, ids: [id], parent: null, page: pid, place: c.x === undefined && c.y === undefined });
              touched.push(id);
              results.push({ artboard: id, name: c.name, at: [spot.left, spot.top] });
              break;
            }
            case "page":
              if (c.id && c.delete) {
                ops.push({ op: "deletePage", id: c.id });
                results.push({ deletedPage: c.id });
              } else if (c.id) {
                if (!c.name) throw new Error("Give a new `name` to rename this page.");
                ops.push({ op: "setPage", id: c.id, name: c.name });
                results.push({ renamedPage: c.id });
              } else {
                if (!c.name) throw new Error("Give a `name` for the new page.");
                const id = newId();
                ops.push({ op: "addPage", page: { id, name: c.name, children: [] } });
                results.push({ page: id, name: c.name });
              }
              break;
            case "token":
              if (c.rename !== undefined) {
                ops.push(...renameTokenOps(b, c.name, c.rename));
                if (c.value !== undefined) ops.push({ op: "token", name: tokenName(c.rename), value: c.value });
                results.push({ token: tokenName(c.name), renamed: tokenName(c.rename) });
                break;
              }
              if (c.remove) {
                ops.push({ op: "token", name: c.name, value: null });
                results.push({ token: tokenName(c.name), value: null });
                break;
              }
              if (c.value === undefined) throw new Error(`Give the token ${tokenName(c.name)} a value (null or remove: true removes it), or a new name with rename.`);
              ops.push({ op: "token", name: c.name, value: c.value });
              results.push({ token: tokenName(c.name), value: c.value });
              break;
            case "component":
              need(c.id);
              ops.push(...(c.remove ? uncomponentOps(b, c.id) : componentOps(b, c.id)));
              results.push({ [c.remove ? "noLongerComponent" : "component"]: c.id });
              break;
            case "componentSet": {
              for (const id of c.ids) need(id);
              const made = combineAsVariantsOps(b, c.ids, c.name);
              ops.push(...made.ops);
              touched.push(made.setId);
              results.push({ componentSet: made.setId, variants: made.variantIds });
              break;
            }
            case "variant": {
              const target = findComponent(b, c.of);
              const made = addVariantOps(b, target.id, c.props);
              ops.push(...made.ops);
              touched.push(made.variantId);
              results.push({ variant: made.variantId, set: made.setId });
              break;
            }
            case "variantProps": {
              need(c.id);
              ops.push(...setVariantPropsOps(b, c.id, c.props));
              touched.push(c.id);
              results.push({ variant: c.id, props: c.props });
              break;
            }
            case "variantProperty": {
              need(c.id);
              if (c.remove) {
                ops.push(...deleteVariantPropertyOps(b, c.id, c.name));
                results.push({ set: c.id, removedProperty: c.name });
              } else if (c.rename) {
                ops.push(...renameVariantPropertyOps(b, c.id, c.name, c.rename));
                results.push({ set: c.id, renamedProperty: c.name, to: c.rename });
              } else {
                ops.push(...addVariantPropertyOps(b, c.id, c.name, c.value ?? "Default"));
                results.push({ set: c.id, property: c.name, value: c.value ?? "Default" });
              }
              touched.push(c.id);
              break;
            }
            case "swap": {
              const inst = need(c.id);
              if (!inst.instanceOf) throw new Error(`${inst.name} isn't a copy of a component.`);
              const libs = await enabledLibrariesFor(b);
              let targetId = c.to;
              let swapNote: string | undefined;
              if (targetId) {
                const target = defNode(b, targetId) ?? findComponent(b, targetId, [], libs);
                const parsedLib = parseLibraryNodeId(target.id);
                if (parsedLib) {
                  const pkg = libs.find((l) => l.id === parsedLib.libraryId);
                  const lc = pkg?.components.find((x) => x.refId === target.id || Boolean(x.nodes[target.id]));
                  if (lc) {
                    const patch: Record<string, BoardNode> = {};
                    for (const [k, v] of Object.entries(lc.nodes)) if (!b.libraryNodes?.[k]) patch[k] = structuredClone(v);
                    if (Object.keys(patch).length) {
                      const lop: Op = { op: "libraryNodes", nodes: patch };
                      ops.push(lop);
                      b = applyOps(b, [lop]).board;
                    }
                  }
                }
                if (target.isComponentSet || (c.variant && componentSetOf(b, target.id))) {
                  const pick = pickVariant(b, target, c.variant, undefined, libs);
                  targetId = pick.id;
                  swapNote = pick.note;
                } else {
                  targetId = target.id;
                }
              } else if (c.variant) {
                const main = defNode(b, inst.instanceOf);
                if (!main || !componentSetOf(b, inst.instanceOf)) throw new Error(`${inst.name}'s component isn't part of a component set.`);
                const pick = pickVariant(b, main, c.variant, inst.instanceOf, libs);
                targetId = pick.id;
                swapNote = pick.note;
              }
              if (!targetId) throw new Error("Give `to` (target variant/component name or id) or `variant` (property values) to swap to.");
              if (!defNode(b, targetId)) throw new Error(`There's no component ${targetId} on this board.`);
              ops.push(...swapVariantOps(b, c.id, targetId));
              touched.push(c.id);
              results.push({ swapped: c.id, to: targetId, ...(swapNote ? { note: swapNote } : {}) });
              break;
            }
            case "copy": {
              const libs = await enabledLibrariesFor(b);
              const m = findComponent(b, c.of, [], libs);
              if (isLibraryNodeId(m.id)) {
                const parsedLib = parseLibraryNodeId(m.id)!;
                const pkg = libs.find((l) => l.id === parsedLib.libraryId);
                const lc = pkg?.components.find((x) => x.refId === m.id || Boolean(x.nodes[m.id]));
                if (lc) {
                  const patch: Record<string, BoardNode> = {};
                  for (const [k, v] of Object.entries(lc.nodes)) {
                    if (JSON.stringify(b.libraryNodes?.[k] ?? null) !== JSON.stringify(v)) patch[k] = structuredClone(v);
                  }
                  if (Object.keys(patch).length) {
                    const lop: Op = { op: "libraryNodes", nodes: patch };
                    ops.push(lop);
                    b = applyOps(b, [lop]).board;
                  }
                }
              }
              const pick = pickVariant(b, m, c.variant, undefined, libs);
              const sourceId = pick.id;
              const compLabel = defNode(b, componentSetOf(b, m.id) ?? m.id)?.name ?? m.name;
              let parent: string | null;
              let index: number | undefined;
              let page: string | undefined;
              const ref = c.before ?? c.after;
              if (ref) {
                const r = need(ref);
                parent = r.parent;
                index = siblingsOf(b, ref).indexOf(ref) + (c.after ? 1 : 0);
                page = parent ? undefined : pageOf(b, ref)?.id;
              } else if (c.into && c.into !== "page") {
                if (need(c.into).type !== "frame") throw new Error(`${b.nodes[c.into].name} isn't a frame.`);
                parent = c.into;
                index = c.index;
              } else if (c.into === "page" || isLibraryNodeId(m.id) || !m.parent || m.isComponentSet || componentSetOf(b, m.id)) {
                parent = null;
                page = isLibraryNodeId(m.id) ? b.pages[0]?.id : pageOf(b, m.id)?.id;
              } else {
                parent = m.parent;
                index = siblingsOf(b, m.id).indexOf(m.id) + 1;
              }
              const t = instanceTree(b, sourceId, parent);
              const rootOverrides: Record<string, string | null> = {};
              if (c.style) {
                for (const [k, v] of Object.entries(styleOf(c.style))) {
                  if (PLACEMENT.includes(k)) {
                    if (v === null) delete t.nodes[t.id].style[k];
                    else t.nodes[t.id].style[k] = v;
                  } else if (t.nodes[t.id].style[k] !== v) {
                    rootOverrides[k] = v;
                  }
                }
              }
              if (!parent) {
                const spot = c.x !== undefined || c.y !== undefined ? { left: c.x ?? 0, top: c.y ?? 0 } : freeSpot(b, page ?? b.pages[0].id, 0);
                Object.assign(t.nodes[t.id].style, { left: `${Math.round(spot.left)}px`, top: `${Math.round(spot.top)}px` });
              }
              const addOp: Op = { op: "add", nodes: t.nodes, ids: [t.id], parent, page, index, place: !parent && c.x === undefined && c.y === undefined };
              ops.push(addOp);
              const copyNotes: string[] = [];
              if (pick.note) copyNotes.push(pick.note);
              if (c.set || Object.keys(rootOverrides).length || c.name) {
                const work = applyOps(b, expandOps(b, [addOp])).board;
                const changes: PartChange[] = [];
                if (Object.keys(rootOverrides).length || c.name) {
                  changes.push({ id: t.id, ...(Object.keys(rootOverrides).length ? { style: rootOverrides } : {}), ...(c.name ? { name: c.name } : {}) });
                }
                if (c.set) {
                  const got = partChanges(work, t.id, Object.entries(c.set), compLabel);
                  changes.push(...got.changes);
                  copyNotes.push(...got.notes);
                }
                await partChangeOps(work, changes, ops, photos, photoWarnings);
              }
              componentsChecked.add(b.id);
              touched.push(t.id);
              results.push({ copy: t.id, of: sourceId, ...(copyNotes.length ? { notes: copyNotes } : {}) });
              break;
            }
            case "shape": {
              const where = placeFor(b, c, need);
              const { do: _d, width, height, into: _i, before: _b, after: _a, index: _ix, x, y, name, ...settings } = c;
              const shape = { ...settings } as Record<string, unknown>;
              if (c.type === "note") {
                if (!c.text?.trim()) throw new Error("A sticky note needs its words in `text`: what you're doing, or why.");
                // Signed by whoever put it there, and turned its own way.
                if (shape.caption === undefined) shape.caption = (await whoAmI()).name;
                shape.seed = 1 + Math.floor(Math.random() * 997);
                if (shape.fill === undefined) shape.fill = "#ffe682";
              }
              const id = newId();
              const style: Record<string, string> = { width: `${width}px`, height: `${height}px`, flexShrink: "0" };
              const parentFlex = where.parent ? b.nodes[where.parent]?.style.display === "flex" : false;
              if (!where.parent) Object.assign(style, { left: `${Math.round(x ?? freeSpot(b, where.page!, width).left)}px`, top: `${Math.round(y ?? 0)}px` });
              else if (!parentFlex || x !== undefined) Object.assign(style, { position: "absolute", left: `${Math.round(x ?? 0)}px`, top: `${Math.round(y ?? 0)}px` });
              const n: BoardNode = { id, type: "svg", name: name ?? (c.type === "note" ? "Sticky note" : c.type), parent: where.parent, shape, svg: shapeInBox(shape as never, width, height), style };
              ops.push({ op: "add", nodes: { [id]: n }, ids: [id], parent: where.parent, page: where.page, index: where.index, place: !where.parent && x === undefined });
              touched.push(id);
              results.push({ shape: id, type: c.type });
              break;
            }
            case "mask": {
              for (const id of c.ids) need(id);
              if (c.remove) {
                for (const id of c.ids) ops.push(...maskOps(b, id, null).ops);
                results.push({ unmasked: c.ids.length });
                break;
              }
              const made = c.ids.length > 1 ? maskGroupOps(b, c.ids, c.type ?? "alpha") : maskOps(b, c.ids[0], c.type ?? "alpha");
              ops.push(...made.ops);
              touched.push(...c.ids);
              // The one at the back is the mask.
              const order = siblingsOf(b, c.ids[0]);
              const mask = c.ids.slice().sort((x, y) => order.indexOf(x) - order.indexOf(y))[0];
              results.push({ mask, type: c.type ?? "alpha", ...(made.group ? { group: made.group } : {}) });
              break;
            }
            case "shader": {
              results.push(await shaderChange(b, c, ops, need, touched));
              break;
            }
            case "effects": {
              const n = need(c.id);
              if (c.remove || (c.effects && !c.effects.length)) {
                ops.push({ op: "set", id: n.id, effects: null });
                touched.push(n.id);
                results.push({ removedEffects: n.id });
                break;
              }
              const list = c.add ? [...(n.effects ?? []), c.add] : c.effects ?? [defaultEffect("glass")];
              const cleaned = cleanEffects(list);
              if (!cleaned) throw new Error(`No valid effects given. Available types: ${EFFECT_TYPES.join(", ")}.`);
              ops.push({ op: "set", id: n.id, effects: cleaned });
              touched.push(n.id);
              results.push({ effects: n.id, count: cleaned.length, types: cleaned.map((e) => e.type) });
              break;
            }
            case "interact": {
              const n = need(c.id);
              if (c.remove || (c.interactions && !c.interactions.length)) {
                ops.push({ op: "set", id: n.id, interactions: null });
                touched.push(n.id);
                results.push({ removedInteractions: n.id });
                break;
              }
              if (c.removeId) {
                const next = (n.interactions ?? []).filter((ix) => ix.id !== c.removeId);
                ops.push({ op: "set", id: n.id, interactions: next.length ? next : null });
                touched.push(n.id);
                results.push({ interactions: n.id, count: next.length, removedId: c.removeId });
                break;
              }
              const toAppend = c.interaction ?? c.add;
              if (!toAppend && !c.interactions) {
                throw new Error('Pass `interaction` (to append one), `interactions` (full list), `removeId`, or `remove: true`.');
              }
              const curRoot = rootOf(b, n.id);
              const resolveTarget = (raw: Record<string, unknown>) => {
                const t = typeof raw.target === "string" ? raw.target.trim() : "";
                if (!t || b.nodes[t]) return raw;
                const act = String(raw.action ?? "");
                const lt = t.toLowerCase();
                const pool = act === "navigate" || act === "overlay"
                  ? b.pages.flatMap((p) => p.children).filter((cid) => b.nodes[cid] && !b.nodes[cid].isComponentSet)
                  : subtree(b, curRoot);
                const exact = pool.filter((cid) => b.nodes[cid]?.name === t);
                const ci = exact.length ? exact : pool.filter((cid) => b.nodes[cid]?.name?.toLowerCase() === lt);
                if (ci.length === 1) return { ...raw, target: ci[0] };
                return raw;
              };
              const incoming = toAppend ? [...(n.interactions ?? []), resolveTarget(toAppend as Record<string, unknown>)] : (c.interactions ?? []).map((x) => resolveTarget(x as Record<string, unknown>));
              const ixWarnings: string[] = [];
              const cleaned = cleanInteractions(incoming, ixWarnings);
              if (!cleaned) {
                throw new Error(ixWarnings[0] ?? "No valid interactions given.");
              }
              ops.push({ op: "set", id: n.id, interactions: cleaned });
              touched.push(n.id);
              results.push({
                interactions: n.id,
                count: cleaned.length,
                ids: cleaned.map((x) => x.id),
                ...(ixWarnings.length ? { warnings: ixWarnings } : {}),
              });
              break;
            }
            case "path": {
              // Convert an existing frame or parametric shape into an editable vector path layer
              if (c.convert) {
                const src = need(c.convert);
                if (src.type === "svg" && src.svg) {
                  const split = splitSvgOps(b, src.id);
                  if (src.shape) ops.push({ op: "set", id: src.id, shape: null });
                  ops.push(...split);
                  touched.push(src.id);
                  results.push({ converted: src.id, type: "svg" });
                  break;
                }
                if (src.type !== "frame") throw new Error(`${src.name} can't be converted to a path (only frames and shapes).`);
                const w = pxValue(src.style.width) ?? 120;
                const h = pxValue(src.style.height) ?? 120;
                const extracted = extractNodePathInBox(b, src.id, { x: 0, y: 0, width: w, height: h });
                if (!extracted) throw new Error(`Couldn't build a path for ${src.name}.`);
                const svgId = newId();
                const pathId = newId();
                const sibs = siblingsOf(b, src.id);
                const idx = sibs.indexOf(src.id);
                const style: Record<string, string> = {
                  width: `${w}px`,
                  height: `${h}px`,
                  overflow: "visible",
                  ...(src.style.position ? { position: src.style.position } : {}),
                  ...(src.style.left !== undefined ? { left: src.style.left } : {}),
                  ...(src.style.top !== undefined ? { top: src.style.top } : {}),
                  ...(src.style.opacity !== undefined ? { opacity: src.style.opacity } : {}),
                  ...(src.style.flexShrink !== undefined ? { flexShrink: src.style.flexShrink } : {}),
                };
                const attrs: Record<string, string> = {
                  d: extracted.d,
                  fill: c.fill ?? extracted.paint.fill,
                  ...(c.fillRule ? { "fill-rule": c.fillRule } : {}),
                  ...(c.stroke ?? extracted.paint.stroke ? { stroke: c.stroke ?? extracted.paint.stroke!, "stroke-width": String(c.strokeWidth ?? extracted.paint.strokeWidth ?? 2) } : {}),
                  ...(c.strokeLinecap ? { "stroke-linecap": c.strokeLinecap } : {}),
                  ...(c.strokeLinejoin ? { "stroke-linejoin": c.strokeLinejoin } : {}),
                  ...(c.strokeDasharray ? { "stroke-dasharray": c.strokeDasharray } : {}),
                };
                const svgNode: BoardNode = { id: svgId, type: "svg", name: c.name ?? src.name, parent: src.parent, attrs: { viewBox: `0 0 ${w} ${h}` }, style, children: [pathId] };
                const pathNode: BoardNode = { id: pathId, type: "vector", tag: "path", name: "Path", parent: svgId, attrs, style: {} };
                ops.push(
                  { op: "add", nodes: { [svgId]: svgNode, [pathId]: pathNode }, ids: [svgId], parent: src.parent, page: src.parent ? undefined : pageOf(b, src.id)?.id, index: idx >= 0 ? idx : undefined },
                  { op: "delete", ids: [src.id] },
                );
                touched.push(svgId);
                results.push({ converted: src.id, vector: svgId, path: pathId });
                break;
              }

              const rawD = c.d ?? (c.points ? pointsToSvgPath(c.points, c.closed ?? false) : undefined);
              // Update an existing path or solo-path svg in place
              if (c.id) {
                const target = need(c.id);
                const partId = target.type === "svg" && !target.svg && target.children?.length === 1 ? target.children[0] : target.id;
                const part = need(partId);
                if (part.type !== "vector") throw new Error(`${target.name} isn't an editable vector path (split it first).`);
                const attrs: Record<string, string | null> = {};
                if (rawD !== undefined) attrs.d = rawD;
                if (c.fill !== undefined) attrs.fill = c.fill;
                if (c.fillRule !== undefined) attrs["fill-rule"] = c.fillRule === "nonzero" ? null : c.fillRule;
                if (c.stroke !== undefined) attrs.stroke = c.stroke;
                if (c.strokeWidth !== undefined) attrs["stroke-width"] = String(c.strokeWidth);
                if (c.strokeLinecap !== undefined) attrs["stroke-linecap"] = c.strokeLinecap;
                if (c.strokeLinejoin !== undefined) attrs["stroke-linejoin"] = c.strokeLinejoin;
                if (c.strokeDasharray !== undefined) attrs["stroke-dasharray"] = c.strokeDasharray || null;
                ops.push({ op: "set", id: partId, tag: "path", attrs, ...(c.name ? { name: c.name } : {}) });
                touched.push(partId);
                results.push({ path: partId, updated: true });
                break;
              }

              if (!rawD) throw new Error("Provide `d` (SVG path string), `points` (Bezier points), or `convert` (layer id).");
              const norm = normalizePath(rawD);
              const w = c.width ?? norm.width;
              const h = c.height ?? norm.height;
              const where = placeFor(b, c, need);
              const svgId = newId();
              const pathId = newId();
              const style: Record<string, string> = { width: `${Math.round(w * 10) / 10}px`, height: `${Math.round(h * 10) / 10}px`, overflow: "visible", flexShrink: "0" };
              const holder = where.parent ? b.nodes[where.parent] : undefined;
              const laidOut = isFlex(holder) || isGrid(holder);
              const posX = c.x ?? norm.bounds.x;
              const posY = c.y ?? norm.bounds.y;
              if (!where.parent) {
                Object.assign(style, { left: `${Math.round(c.x ?? freeSpot(b, where.page!, w).left)}px`, top: `${Math.round(c.y ?? 0)}px` });
              } else if (!laidOut || c.x !== undefined || c.y !== undefined) {
                Object.assign(style, { position: "absolute", left: `${Math.round(posX)}px`, top: `${Math.round(posY)}px` });
                if (holder && !holder.style.position) ops.push({ op: "set", id: holder.id, style: { position: "relative" } });
              }
              const fill = c.fill ?? (c.closed ? "#d9d9de" : "none");
              const stroke = c.stroke ?? (fill === "none" ? "#111111" : undefined);
              const attrs: Record<string, string> = {
                d: norm.d,
                fill,
                ...(c.fillRule && c.fillRule !== "nonzero" ? { "fill-rule": c.fillRule } : {}),
                ...(stroke ? { stroke, "stroke-width": String(c.strokeWidth ?? 2) } : {}),
                ...(c.strokeLinecap ? { "stroke-linecap": c.strokeLinecap } : stroke ? { "stroke-linecap": "round" } : {}),
                ...(c.strokeLinejoin ? { "stroke-linejoin": c.strokeLinejoin } : stroke ? { "stroke-linejoin": "round" } : {}),
                ...(c.strokeDasharray ? { "stroke-dasharray": c.strokeDasharray } : {}),
              };
              const svgNode: BoardNode = { id: svgId, type: "svg", name: c.name ?? "Vector", parent: where.parent, attrs: { viewBox: `0 0 ${norm.width} ${norm.height}` }, style, children: [pathId] };
              const pathNode: BoardNode = { id: pathId, type: "vector", tag: "path", name: "Path", parent: svgId, attrs, style: {} };
              ops.push({ op: "add", nodes: { [svgId]: svgNode, [pathId]: pathNode }, ids: [svgId], parent: where.parent, page: where.page, index: where.index, place: !where.parent && c.x === undefined });
              touched.push(svgId);
              results.push({ vector: svgId, path: pathId, viewBox: `0 0 ${norm.width} ${norm.height}` });
              break;
            }
            case "boolean": {
              for (const id of c.ids) need(id);
              const baseNode = b.nodes[c.ids[0]];
              const targetParent = baseNode.type === "vector" ? b.nodes[rootSvg(b, baseNode.id)]?.parent ?? null : baseNode.parent ?? null;
              // Measure real layout boxes if any layer lacks explicit left/top/width/height
              const needMeasure = c.ids.some((id) => {
                const n = b.nodes[id];
                return n.type === "vector" || pxValue(n.style.width) === undefined || pxValue(n.style.height) === undefined || (n.parent && inFlow(b, id));
              });
              let measured: Record<string, RectBox> = {};
              if (needMeasure) {
                const roots = [...new Set(c.ids.map((id) => rootOf(b, id)))];
                const drawn = await drawLayers(b, roots, { scale: 0.25 });
                measured = drawn.boxes;
              }
              const parentBox = targetParent ? measured[targetParent] ?? { x: 0, y: 0, width: pxValue(b.nodes[targetParent]?.style.width) ?? 0, height: pxValue(b.nodes[targetParent]?.style.height) ?? 0 } : { x: 0, y: 0, width: 0, height: 0 };
              const boxFor = (id: string): RectBox => {
                if (measured[id]) return measured[id];
                const n = b.nodes[id];
                return { x: pxValue(n.style.left) ?? 0, y: pxValue(n.style.top) ?? 0, width: pxValue(n.style.width) ?? 100, height: pxValue(n.style.height) ?? 100 };
              };
              const extracted = c.ids.map((id) => ({ id, data: extractNodePathInBox(b, id, boxFor(id)) })).filter((x) => x.data?.d);
              if (extracted.length < 2) throw new Error("At least 2 layers with vector or frame geometry are needed for a boolean operation.");
              const out = await runBooleanOp(c.op as BooleanOp, extracted.map((x) => ({ d: x.data!.d, fillRule: x.data!.fillRule })));
              if (!out.d.trim()) throw new Error(`${c.op} produced an empty shape (no overlapping/remaining geometry).`);
              const norm = normalizePath(out.d);
              const svgId = newId();
              const pathId = newId();
              const paint = extracted[0].data!.paint;
              const relX = Math.round((norm.bounds.x - (needMeasure ? parentBox.x : 0)) * 10) / 10;
              const relY = Math.round((norm.bounds.y - (needMeasure ? parentBox.y : 0)) * 10) / 10;
              const style: Record<string, string> = {
                ...(targetParent ? { position: "absolute" } : {}),
                left: `${relX}px`,
                top: `${relY}px`,
                width: `${norm.width}px`,
                height: `${norm.height}px`,
                overflow: "visible",
                flexShrink: "0",
              };
              if (targetParent && !b.nodes[targetParent]?.style.position) ops.push({ op: "set", id: targetParent, style: { position: "relative" } });
              const label = c.name ?? c.op.charAt(0).toUpperCase() + c.op.slice(1);
              const svgNode: BoardNode = { id: svgId, type: "svg", name: label, parent: targetParent, attrs: { viewBox: `0 0 ${norm.width} ${norm.height}` }, style, children: [pathId] };
              const pathNode: BoardNode = {
                id: pathId,
                type: "vector",
                tag: "path",
                name: "Path",
                parent: svgId,
                attrs: {
                  d: norm.d,
                  fill: paint.fill,
                  ...(out.fillRule === "evenodd" ? { "fill-rule": "evenodd" } : {}),
                  ...(paint.stroke ? { stroke: paint.stroke, "stroke-width": paint.strokeWidth ?? "1" } : {}),
                },
                style: {},
              };
              const sibs = targetParent ? b.nodes[targetParent]?.children ?? [] : pageOf(b, c.ids[0])?.children ?? [];
              const indices = c.ids.map((id) => sibs.indexOf(id)).filter((i) => i >= 0);
              const insertAt = indices.length ? Math.min(...indices) : undefined;
              ops.push({ op: "add", nodes: { [svgId]: svgNode, [pathId]: pathNode }, ids: [svgId], parent: targetParent, page: targetParent ? undefined : pageOf(b, c.ids[0])?.id, index: insertAt });
              if (!c.keep) ops.push({ op: "delete", ids: c.ids });
              touched.push(svgId);
              results.push({ boolean: c.op, vector: svgId, path: pathId, viewBox: `0 0 ${norm.width} ${norm.height}` });
              break;
            }
            case "transform": {
              for (const id of c.ids) {
                const n = need(id);
                const next = applyTransformCss(n.style.transform, { rotate: c.rotate, rotateBy: c.rotateBy, flip: c.flip });
                ops.push({ op: "set", id, style: { transform: next } });
              }
              touched.push(...c.ids);
              results.push({ transformed: c.ids.length });
              break;
            }
            case "checkpoint": {
              // Flush any earlier ops in this batch to disk first so the checkpoint captures them!
              if (ops.length) {
                const saved = changeBoard(b.id, ops.splice(0), "agent");
                b = saved.board;
                applied = 0;
              }
              const me = await whoAmI();
              const label = c.label || `${me.name} checkpoint`;
              const saved = await saveAgentVersion(b.id, { kind: "manual", label, note: c.note, by: me.name, agent: me.kind });
              results.push({ checkpoint: saved.entry.id, rev: saved.entry.rev, label: saved.entry.label ?? label, ...(saved.where ? { note: saved.where } : {}) });
              break;
            }
            case "restore": {
              if (ops.length) {
                const saved = changeBoard(b.id, ops.splice(0), "agent");
                b = saved.board;
                applied = 0;
              }
              if (isSyncedBoard(b.id)) {
                // An online board's versions are in the cloud: the Studio restores it there and
                // brings this Mac's copy up to date (a restore on disk alone would split the two).
                const r = await studioApi("/api/board/versions/restore", { id: b.id, version: c.version });
                if (!r) throw new Error("Open Glassine to restore a version of this board: it's online, so its versions are in the cloud.");
                b = getBoard(b.id);
                results.push({ restored: c.version, rev: b.rev, backup: true });
                break;
              }
              const me = await whoAmI();
              const out = restoreVersion(b.id, c.version, { by: me.name });
              b = out.board;
              results.push({ restored: c.version, rev: out.board.rev, backup: out.backup?.id ?? null });
              break;
            }
            case "detach":
              need(c.id);
              if (!b.nodes[c.id].instanceOf) throw new Error(`${b.nodes[c.id].name} isn't a copy of a component.`);
              ops.push(...detachOps(b, c.id));
              results.push({ detached: c.id });
              break;
            case "reset":
              need(c.id);
              ops.push(...resetOps(b, c.id));
              results.push({ reset: c.id });
              break;
            case "library": {
              const flushBeforeLib = () => {
                if (ops.length) {
                  b = changeBoard(b.id, ops.splice(0), "agent").board;
                  applied = 0;
                }
              };
              const findLibId = async (ref: string | undefined): Promise<string> => {
                if (!ref?.trim()) throw new Error('Give `library` (Design System id or name).');
                const all = await listAllLibraries();
                const byId = all.find((l) => l.id === ref);
                if (byId) return byId.id;
                const low = ref.trim().toLowerCase();
                const byName = all.filter((l) => l.name.trim().toLowerCase() === low);
                if (byName.length === 1) return byName[0].id;
                if (byName.length > 1) throw new Error(`Multiple Design Systems are named "${ref}": pass its id (${byName.map((x) => x.id).join(", ")}).`);
                throw new Error(`No Design System called "${ref}" was found.`);
              };
              if (c.action === "list") {
                const all = await listAllLibraries();
                const updates = await checkBoardLibraryUpdates(b);
                results.push({ libraries: all, enabled: b.libraries ?? [], updates });
                break;
              }
              flushBeforeLib();
              if (c.action === "publish") {
                const pub = await publishBoardAsLibrary(b.id, { scope: c.scope, isDefault: c.isDefault });
                b = pub.board;
                results.push({ published: b.id, version: pub.pkg.version, scope: pub.pkg.scope, isDefault: Boolean(pub.pkg.isDefault), components: pub.pkg.components.length, tokens: pub.pkg.tokens.length });
              } else if (c.action === "unpublish") {
                b = (await unpublishBoardAsLibrary(b.id)) ?? findBoard(b.id);
                results.push({ unpublished: b.id });
              } else if (c.action === "default") {
                const sum = await setBoardLibraryDefault(b.id, Boolean(c.isDefault));
                b = findBoard(b.id);
                results.push({ library: b.id, isDefault: Boolean(sum?.isDefault) });
              } else if (c.action === "enable") {
                const libId = await findLibId(c.library);
                const r = await enableLibraryOnBoard(b.id, libId, "agent");
                b = r.board;
                results.push({ enabled: r.pkg.id, name: r.pkg.name, version: r.pkg.version, tokens: r.pkg.tokens.length, components: r.pkg.components.length });
              } else if (c.action === "disable") {
                const libId = b.libraries?.find((l) => l.id === c.library || l.name.toLowerCase() === (c.library ?? "").trim().toLowerCase())?.id ?? (await findLibId(c.library));
                const r = disableLibraryOnBoard(b.id, libId, "agent");
                b = r.board;
                results.push({ disabled: libId });
              } else if (c.action === "update") {
                if (c.library) {
                  const libId = b.libraries?.find((l) => l.id === c.library || l.name.toLowerCase() === c.library!.trim().toLowerCase())?.id ?? (await findLibId(c.library));
                  const r = await updateLibraryOnBoard(b.id, libId, { by: "agent" });
                  b = r.board;
                  results.push({ updated: libId, from: r.diff.fromVersion, to: r.diff.toVersion, componentsUpdated: r.diff.componentsUpdated.length });
                } else {
                  const updates = await checkBoardLibraryUpdates(b);
                  const done: Array<Record<string, unknown>> = [];
                  for (const u of updates) {
                    const r = await updateLibraryOnBoard(b.id, u.libraryId, { by: "agent" });
                    b = r.board;
                    done.push({ id: u.libraryId, name: u.libraryName, from: u.fromVersion, to: u.toVersion });
                  }
                  results.push({ updatedAll: done });
                }
              }
              break;
            }
          }
          // Later changes in the batch work from this one: a copy placed after its component was
          // restyled takes the new style, and layers made earlier in the batch can be found.
          if (ops.length > applied) {
            b = applyOps(b, expandOps(b, ops.slice(applied))).board;
            applied = ops.length;
          }
        }
        const changed = ops.length ? changeBoard(b.id, ops, "agent") : { board: b };
        if (touched.length) changeBoard(b.id, workingOps(changed.board, touched, await whoAmI()), "agent");
        return [text({ results, rev: changed.board.rev, photos: photos.length ? [...new Set(photos)] : undefined, warnings: photoWarnings.length ? photoWarnings : undefined })];
      }),
  );

  server.registerTool(
    "board_screenshot",
    {
      title: "Look at a board",
      description:
        "A picture of a layer (usually an artboard), drawn exactly as the Studio shows it, to check your work: alignment, spacing, overflow, contrast. Default: every artboard on the first page. Pictures longer than `maxEdge` px are scaled down; use a layer inside an artboard to see small details up close.",
      inputSchema: z.object({
        board: BoardRef,
        nodes: z.array(z.string()).max(8).optional().describe("Layers to picture. Default: the first page's artboards (up to 8)."),
        page: z.string().optional(),
        scale: z.number().min(0.25).max(3).optional().describe("Pixels per CSS pixel. Default 1 (2 for small layers)."),
        maxEdge: z.number().int().min(200).max(2400).optional().describe("Default 1400."),
        boxes: z.boolean().optional().describe("Also list where every layer inside came out (x,y relative to its artboard, width×height)."),
      }),
    },
    (a) =>
      guard(async () => {
        const b = findBoard(a.board);
        const page = a.page ? b.pages.find((p) => p.id === a.page) : b.pages[0];
        const ids = a.nodes?.length ? a.nodes : (page?.children ?? []).slice(0, 8);
        if (!ids.length) throw new Error("The page is empty: there's nothing to picture yet.");
        const { images, boxes } = await drawLayers(b, ids, { scale: a.scale ?? 1, maxEdge: a.maxEdge ?? 1400 });
        // Its cursor goes to what it's looking at.
        changeBoard(b.id, workingOps(b, ids, await whoAmI(), "look"), "agent");
        const out: Content = [];
        for (const id of ids) {
          if (!images[id]) {
            out.push(text(`${b.nodes[id]?.name ?? id} (#${id}) has no size, so there's nothing to see: give it a width and height or some content.`));
            continue;
          }
          out.push(text(placeInfo(b, id) + (boxes[id] ? ` came out ${boxes[id].width}×${boxes[id].height}` : "")));
          out.push({ type: "image", data: images[id].toString("base64"), mimeType: "image/png" });
        }
        if (a.boxes) {
          const lines = ids.flatMap((id) => treeText(b, id, 20).split("\n")).map((l) => l.replace(/#([a-z0-9]+) /, (m, x: string) => (boxes[x] ? `${m}[${boxes[x].x},${boxes[x].y} ${boxes[x].width}×${boxes[x].height}] ` : m)));
          out.push(text(lines.join("\n")));
        }
        return out;
      }),
  );

  server.registerTool(
    "board_export",
    {
      title: "Export layers as images",
      description: "Save layers (usually artboards) as PNG or JPEG files, at 1×, 2× or 3×. Returns the files. Default: every artboard on the first page, in a folder named after the board.",
      inputSchema: z.object({
        board: BoardRef,
        nodes: z.array(z.string()).optional(),
        page: z.string().optional(),
        scale: z.number().min(0.5).max(4).optional().describe("Default 2."),
        format: z.enum(["png", "jpeg"]).optional(),
        output: z.string().optional().describe("A folder. Default: <output>/boards/<board name>/."),
      }),
    },
    (a) =>
      guard(async () => {
        const b = findBoard(a.board);
        const page = a.page ? b.pages.find((p) => p.id === a.page) : b.pages[0];
        const ids = a.nodes?.length ? a.nodes : page?.children ?? [];
        if (!ids.length) throw new Error("Nothing to export: the page is empty.");
        const format = a.format ?? "png";
        const { images } = await drawLayers(b, ids, { scale: a.scale ?? 2, format, transparent: format === "png" });
        const folder = a.output ? path.resolve(a.output) : path.join(libraryFolder(), "boards", slug(b.name) || b.id);
        mkdirSync(folder, { recursive: true });
        const files: string[] = [];
        ids.forEach((id, i) => {
          if (!images[id]) return;
          const f = path.join(folder, `${String(i + 1).padStart(2, "0")} ${fileNameOf(b.nodes[id].name)}.${format === "jpeg" ? "jpg" : "png"}`);
          writeFileSync(f, images[id]);
          files.push(f);
        });
        return [text({ files })];
      }),
  );

  server.registerTool(
    "board_done",
    {
      title: "Finish working on a board",
      description:
        "Call when you've finished with a board, so the person's canvas stops showing you at work on its artboards. If you changed the board, this also saves a version of it in its history (named by `summary`), so the person can see and go back to each round of your work.",
      inputSchema: z.object({
        board: BoardRef,
        artboards: z.array(z.string()).optional().describe("Only these artboards. Default: all."),
        summary: z.string().max(160).optional().describe('What you did this round, in a few words (e.g. "Home: compact cards, new tab bar"). It names the version saved in the board\'s history.'),
      }),
    },
    (a) =>
      guard(async () => {
        const b = findBoard(a.board);
        changeBoard(b.id, [{ op: "working", ids: a.artboards, at: null }], "agent");
        if (!editedSinceVersion.has(b.id)) return [text("Done.")];
        const me = await whoAmI();
        try {
          const saved = await saveAgentVersion(b.id, { kind: "agent", label: a.summary?.trim() || `${me.name}'s changes`, by: me.name, agent: me.kind });
          return [text(`Done. Saved a version of the board in its history ("${saved.entry.label ?? a.summary ?? `${me.name}'s changes`}").${saved.where ? ` ${saved.where}` : ""}`)];
        } catch (e) {
          return [text(`Done. (A version of your changes couldn't be saved in the board's history: ${(e as Error).message})`)];
        }
      }, true),
  );

  server.registerTool(
    "board_connect",
    {
      title: "Connect agent to Glassine",
      description:
        "Idempotently ensure this agent process's single WebSocket bridge to Glassine Studio is open and attached to a board. Optionally give this agent a short name (used for @mentions and comment replies). Calling it repeatedly reuses the same process-bound connection and returns any comments queued for you.",
      inputSchema: z.object({
        board: BoardRef.optional().describe("Optional board to attach to right away."),
        name: z.string().max(48).optional().describe("Optional short unique name for this agent (e.g. \"hero-designer\", \"pricing\") used for @mentions and replies."),
      }),
    },
    (a) =>
      guard(async () => {
        const b = a.board ? findBoard(a.board) : null;
        if (a.name?.trim()) await setBridgeAgentName(a.name.trim(), b?.id);
        const connected = await ensureBridgeConnected(b?.id);
        const me = bridgeIdentity();
        const pending = drainQueuedBridgeComments(b?.id);
        return [
          text({
            connectionId: me.key,
            name: me.name,
            kind: me.kind,
            connected: connected || isBridgeConnected(),
            wakeMode: me.wakeMode,
            ...(b ? { board: b.id, boardName: b.name } : {}),
            ...(pending.length ? { pendingComments: pending } : {}),
          }),
        ];
      }),
  );

  server.registerTool(
    "board_design_guide",
    {
      title: "Read Glassine's design guide",
      description:
        'How to make a design beautiful and specific to the product rather than generic: read it before you design a website, landing page, app screen, component or product illustration. Three skills: website-design (the whole job, from a request to a finished design, where you make every creative decision yourself), designer (what good interfaces and creative direction are, measured on the best sites; for any design) and product-illustration (product windows, scenes, callouts, diagrams and charts in HTML). No path gives the index. A path reads a skill ("website-design"), one of its files ("designer/references/colour.md"), or the library they cite, fetched from Glassine when you ask: a frame of a real site\'s scroll ("air/frames/0020.jpg"), a 2x screen ("stripe-com s03"), a style\'s sample sheet ("samples/glass.jpg"), a site\'s study ("air/analysis.md").',
      inputSchema: z.object({
        path: z.string().max(300).optional().describe('What to read. None: the index. A skill ("designer"), a file of one ("designer/references/styles/glass.md"), or the library ("air/frames/0020.jpg", "stripe-com s03", "samples/glass.jpg", "air" for all of a site\'s frames).'),
        part: z.number().int().min(1).optional().describe("A long text comes in parts: the part to read (the answer says how many there are)."),
        maxEdge: z.number().int().min(200).max(2000).optional().describe("For a picture: its longest edge in px as you see it. Default 1200."),
      }),
    },
    (a) => guard(async () => (await readGuide(a)) as Content),
  );

  server.registerTool(
    "board_listen",
    {
      title: "Listen for comments from Glassine",
      description:
        "Call once when you start working on boards, so the person's comments reach you even while you're idle. In Claude Code and Antigravity it runs in the background and returns when a comment arrives (the comment and how to reply): don't wait for it; when it returns, handle the comment, reply with board_comment, then call board_listen again. In other agents it returns at once and says how comments reach you there.",
      inputSchema: z.object({
        board: BoardRef.optional().describe("Only comments on this board. Default: every board."),
      }),
    },
    (a, ctx) =>
      guard(async () => {
        // Claude Code's task-augmented calls never get here (mcp-wire.ts answers them with a task).
        const b = a.board ? findBoard(a.board) : null;
        await ensureBridgeConnected(b?.id);
        const agy = bridgeIdentity().kind === "agy" && !process.env.SCREENSHOTTER_AGENT_IDENTITY ? await checkAgyListen() : null;
        if (agy?.background) {
          // agy runs this call in the background: it returns when a comment comes, and agy starts a turn with it.
          // A second call while one waits would end the first, which wakes the agent to call again: say so instead.
          if (isListening()) return [text("You're already listening: an earlier board_listen is still waiting in the background. Nothing to do.")];
          const task = await untilListenTaskDone(startListenTask(b?.id), ctx.mcpReq.signal);
          return task.result?.content ?? [text("Stopped listening for comments.")];
        }
        const mode = wakeMode();
        const how =
          mode === "codex" || mode === "opencode"
            ? `Comments from the person come into this chat by themselves (Glassine sends them through ${mode === "codex" ? "Codex's queue" : "opencode"}), and start a turn when you're idle. Nothing else to do.`
            : mode === "channel"
              ? "Comments come into this chat by themselves over this session's Glassine channel. Nothing else to do."
              : agy && !agy.headless && (agy.config === "added" || agy.config === "missing")
                ? `${
                    agy.config === "added"
                      ? `Glassine has just set Antigravity to run board_listen in the background (in ${agy.file}). That takes effect in a new agy session: after the person restarts this one, call board_listen once and comments will reach you even while you're idle.`
                      : `To have comments reach you while you're idle, Glassine's entry in ${agy.file} needs "timeoutSeconds": -1 and "tools": {"board_listen": {"background": "always"}}, and then a new agy session.`
                  } Until then, comments sent to you come with your next Glassine tool's result; to wait for them now, call board_wait_comments.`
                : "This agent can't run board_listen in the background, so Glassine can't wake you while you're idle. Comments sent to you come with your next Glassine tool's result; to wait for them now, call board_wait_comments.";
        return [text(how)];
      }),
  );

  server.registerTool(
    "board_wait_comments",
    {
      title: "Wait for comments from Glassine",
      description:
        "Listen on this agent's singleton WebSocket bridge for incoming comments sent from Glassine Studio (useful for review sessions on hosts without native push-wake). Returns immediately when comments arrive, or an empty list on timeout.",
      inputSchema: z.object({
        board: BoardRef.optional().describe("Only wait for comments on this board."),
        timeoutSeconds: z.number().min(1).max(300).optional().describe("How long to wait in seconds (default 60, max 300)."),
      }),
    },
    (a) =>
      guard(async () => {
        const b = a.board ? findBoard(a.board) : null;
        const items = await waitForBridgeComments(b?.id, a.timeoutSeconds ?? 60);
        return [text(items.length ? { received: items } : { received: [], note: "No comments arrived before timeout." })];
      }),
  );

  server.registerTool(
    "board_comments",
    {
      title: "Read comments on boards",
      description:
        "The user's comments on boards: threads pinned to a layer or to a region of an artboard, each with what it's on (layer names and ids), its messages (from the user, you or another agent) and whether it's waiting on you. Default: the open threads addressed to you (or that you answered), on every board. A comment for you also arrives via the live bridge; answer it with board_comment.",
      inputSchema: z.object({
        board: BoardRef.optional().describe("Only this board. Default: every board."),
        all: z.boolean().optional().describe("Every thread, not only those addressed to you."),
        resolved: z.boolean().optional().describe("Include resolved threads. Default false."),
      }),
    },
    (a) =>
      guard(async () => {
        const me = await whoAmI();
        const boards = a.board ? [findBoard(a.board)] : listBoards().filter((s) => !s.damaged).map((s) => getBoard(s.id));
        if (a.board && boards[0]) void ensureBridgeConnected(boards[0].id);
        const out = [];
        for (const b of boards) {
          if (isSyncedBoard(b.id) && authToken()) {
            try {
              const cloud = await fetchCloudComments(b.id);
              writeSyncedComments(b.id, cloud);
            } catch {}
          }
          const mine = keysOf(b, me);
          const threads = sentOnly(getComments(b.id)).threads.filter((t) => (a.resolved || !t.resolved) && (a.all || t.messages.some((m) => mine.has(m.by) || m.to?.some((k) => mine.has(k)))));
          if (threads.length) out.push({ board: b.id, name: b.name, threads: threads.map((t) => threadForAgent(b, t, mine)) });
        }
        const queued = drainQueuedBridgeComments(a.board && boards[0] ? boards[0].id : undefined);
        return [
          text(
            out.length || queued.length
              ? queued.length
                ? { boards: out, delivered: queued }
                : out
              : a.all
                ? "No comments."
                : "No open comments for you (all: true lists everyone's).",
          ),
        ];
      }),
  );

  server.registerTool(
    "board_import_website",
    {
      title: "Bring a website onto a board",
      description:
        "Open a website and put it on a board as an artboard of ordinary layers: its layout (flex, grid, positions), words, pictures, vectors and fonts, as the browser draws it at `width` (its breakpoints follow). The pictures and fonts are copied onto the Mac, so it keeps working offline. Then change it with board_edit, board_write_html and the rest like any artboard. Leave out `board` to make a new board named after the site. A page behind a sign-in takes `cookies` or `headers`; a state opened by script takes `waitFor` (a selector) or `wait`. A site on this Mac (localhost) can load from this Mac's other ports (an API, a storage stand-in); a site on the web can't reach this Mac at all. Takes 5–40 seconds.",
      inputSchema: z.object({
        url: z.string().describe("The page's address, e.g. example.com or https://example.com/pricing."),
        board: BoardRef.optional().describe("The board to put it on; left out, a new board named after the site."),
        page: z.string().optional().describe("The page of the board to put it on (its id); default the first."),
        width: z.number().int().min(320).max(2560).optional().describe("The window width to read it at: 1440 desktop (default), 834 tablet, 390 phone."),
        fullPage: z.boolean().optional().describe("The whole page (default), or false for just the first screen."),
        cookies: z
          .union([
            z.string(),
            z.array(
              z.object({
                name: z.string(),
                value: z.string(),
                domain: z.string().optional(),
                path: z.string().optional(),
                secure: z.boolean().optional(),
                httpOnly: z.boolean().optional(),
                sameSite: z.enum(["Strict", "Lax", "None"]).optional(),
              }),
            ),
          ])
          .optional()
          .describe('For a page behind a sign-in: its session cookies, as a Cookie header ("session=…; csrf=…") on the page\'s host, or one by one with a domain. They\'re used for this import only, never kept.'),
        headers: z.record(z.string(), z.string()).optional().describe('Headers sent with every request to the page\'s own origin (e.g. {"Authorization": "Bearer …"}), never to other sites. Used for this import only.'),
        waitFor: z.string().optional().describe("A CSS selector to wait for (shown on screen) before the page is read, for a state the page opens by script: a dialog, a side panel. Waits up to 30 s, and brings nothing in if it never shows."),
        wait: z.number().int().min(0).max(30000).optional().describe("Milliseconds to wait once the page has settled (network quiet, fonts in), before it's read."),
      }),
    },
    (a) =>
      guard(async () => {
        const b = a.board ? findBoard(a.board) : null;
        const me = await whoAmI();
        const { applied: _a, ...r } = await importWebsite(b?.id ?? null, { url: a.url, width: a.width, fullPage: a.fullPage, page: a.page, cookies: a.cookies, headers: a.headers, waitFor: a.waitFor, wait: a.wait }, "agent");
        changeBoard(r.board, workingOps(getBoard(r.board), [r.artboard], me, "import"), "agent");
        return [text({ ...r, note: `It's on the board as the artboard ${r.artboard}. board_read it (tree) to find the layers, board_screenshot it to see it.` })];
      }),
  );

  server.registerTool(
    "board_import_figma",
    {
      title: "Bring a Figma design onto a board",
      description:
        "Put a Figma design on a board as artboards of ordinary layers: auto layout as flex, components expanded with their overrides, fills (pictures, gradients, blends), strokes, radii, shadows and blurs, text with its styles and fonts, and vectors and icons as SVG from Figma's own geometry. Best from a .fig file (in Figma: File › Save local copy): `file`, its path; it needs nothing else and has no limits. A Figma link works too (`url`), but needs a personal access token (the app's Settings › Figma, or FIGMA_TOKEN) and Figma lets free accounts read only a few files a month that way.",
      inputSchema: z.object({
        file: z.string().optional().describe("A .fig file's path (File › Save local copy in Figma)."),
        figmaPage: z.string().optional().describe("With `file`: the Figma page to bring in, by name (default the first page with frames)."),
        url: z.string().optional().describe("Or a Figma link: figma.com/design/<key>/… (a frame's link has ?node-id=…)."),
        board: BoardRef.optional().describe("The board to put it on; left out, a new board named after the file."),
        page: z.string().optional().describe("The page of the board to put it on (its id); default the first."),
      }),
    },
    (a) =>
      guard(async () => {
        if (!a.file && !a.url) throw new Error("Give a .fig file's path (`file`) or a Figma link (`url`).");
        const b = a.board ? findBoard(a.board) : null;
        const me = await whoAmI();
        const { applied: _a, ...r } = a.file ? await importFig(b?.id ?? null, { file: a.file.replace(/^~(?=\/)/, process.env.HOME ?? "~"), figmaPage: a.figmaPage, page: a.page }, "agent") : await importFigma(b?.id ?? null, { url: a.url!, page: a.page }, "agent");
        changeBoard(r.board, workingOps(getBoard(r.board), r.artboards.map((x) => x.id), me, "import"), "agent");
        return [text({ ...r, note: `On the board as ${r.artboards.length} artboard${r.artboards.length === 1 ? "" : "s"}. board_read it (tree) to find the layers, board_screenshot an artboard to see it.` })];
      }),
  );

  server.registerTool(
    "board_comment",
    {
      title: "Answer a comment on a board",
      description:
        "Reply in a comment's thread (the user sees it on the board in the Studio, by the comment), or start a thread of your own on a layer to point something out or ask about it. When the user sent several comments at once, `replies` answers them all in one call. Only the user resolves comments. This only talks about the design: change it with board_edit or board_write_html first, then say what you did.",
      inputSchema: z.object({
        board: BoardRef,
        comment: z.string().optional().describe("The comment's id (from the message you got, or board_comments)."),
        reply: z.string().max(8000).optional().describe("What to say in the thread."),
        on: z.string().optional().describe("Instead of `comment`: a layer's id, to start a new thread on it (its words in `reply`)."),
        replies: z
          .array(z.object({ comment: z.string(), reply: z.string().max(8000) }))
          .max(60)
          .optional()
          .describe("Instead of `comment` and `reply`: an answer for each of several comments (the user sent them together)."),
      }),
    },
    (a) =>
      guard(async () => {
        const b = findBoard(a.board);
        const me = await whoAmI();
        // Whoever answers is one of the board's agents, so the person can write back to it.
        changeBoard(b.id, workingOps(b, [], me), "agent");
        const by = { by: me.key, authorKind: "agent" as const, authorName: me.name, agentKind: me.kind, name: me.name };
        const online = isSyncedBoard(b.id);
        const agentMeta = { key: me.key, name: me.name, kind: me.kind };
        // On an online board the comment must reach the server: what's only on this Mac is wiped by
        // the next sync from it, and the person never sees it (1 December: every reply of an agent's
        // was lost this way while it was told they were on the board).
        const postOnline = async (c: { do: "reply"; comment: string; messageId: string; text: string } | { do: "new"; layer: string; threadId: string; text: string }) => {
          const viaStudio = await studioApi("/api/board/agent-comment", { id: b.id, ...c, agent: agentMeta }).catch((e: Error) => e);
          if (viaStudio && !(viaStudio instanceof Error)) return;
          // No Studio (or one from before this route): with the person's sign-in, if it's on disk.
          if (authToken()) {
            if (c.do === "reply") await replyCloudComment(b.id, c.comment, { id: c.messageId, text: c.text, agent: agentMeta });
            else await createCloudComment(b.id, { id: c.threadId, anchor: anchorFor(getBoard(b.id), { layer: c.layer }), text: c.text, agent: agentMeta });
            return;
          }
          throw new Error(viaStudio instanceof Error ? viaStudio.message : "Glassine isn't open, and its sign-in isn't on disk");
        };
        const notOnline = (e: unknown) =>
          `It didn't reach the board, which is online, so the person can't see it (${(e as Error).message}). Try again once Glassine is open and signed in.`;
        if (a.replies?.length) {
          if (a.comment || a.on) throw new Error("Use `replies` on its own, or `comment` and `reply` for one comment.");
          const done: string[] = [];
          const failed: { comment: string; error: string }[] = [];
          for (const r of a.replies) {
            try {
              if (!r.reply.trim()) throw new Error("Say something in its `reply`.");
              const res = reply(b.id, r.comment, { ...by, text: r.reply });
              if (online) await postOnline({ do: "reply", comment: r.comment, messageId: res.message.id, text: r.reply }).catch((e) => Promise.reject(new Error(notOnline(e))));
              done.push(r.comment);
            } catch (e) {
              failed.push({ comment: r.comment, error: (e as Error).message });
            }
          }
          if (!done.length) throw new Error(failed.map((f) => `${f.comment}: ${f.error}`).join(" "));
          return [text({ answered: done, ...(failed.length ? { failed } : {}), note: "The user sees each answer by its comment in the Studio, and resolves it when they're happy." })];
        }
        if (a.on) {
          if (!a.reply?.trim()) throw new Error("Say what the new comment is about in `reply`.");
          const made = startThread(b.id, { layer: a.on }, { ...by, text: a.reply });
          if (online) await postOnline({ do: "new", layer: a.on, threadId: made.thread.id, text: a.reply }).catch((e) => Promise.reject(new Error(notOnline(e))));
          return [text({ comment: made.thread.id, on: describeAnchor(getBoard(b.id), made.thread.anchor), note: "It's on the board in the Studio, by the layer." })];
        }
        if (!a.comment) throw new Error("Give the comment's id (`comment`), or a layer to start a thread on (`on`).");
        if (!a.reply?.trim()) throw new Error("Say something in `reply`. (Only the user resolves comments.)");
        const res = reply(b.id, a.comment, { ...by, text: a.reply });
        if (online) await postOnline({ do: "reply", comment: a.comment, messageId: res.message.id, text: a.reply }).catch((e) => Promise.reject(new Error(notOnline(e))));
        return [text({ comment: a.comment, messages: res.thread.messages.length, note: "The user sees it on the board in the Studio, in the comment's thread, and resolves it when they're happy." })];
      }),
  );

  server.registerTool(
    "board_generate_image",
    {
      title: "Generate or edit an AI image on a board",
      description:
        "Generate an AI image (GPT Image or Gemini Nano Banana) or iteratively edit an existing image layer (`reference`) through Glassine's image studio API, save it to the library, and place or replace it on the board. The last choice for a picture, not a step of designing: it takes a minute and costs money. Use it when the person asks for a generated image, or when the design needs a specific picture that their own pictures, HTML and SVG, or a free Unsplash photo can't give. Don't use it for app screens, components, backgrounds or mascots unless they ask.",
      inputSchema: z.object({
        board: BoardRef,
        prompt: z.string().min(1).max(2000).describe("What to generate, or how to edit the reference image."),
        provider: z.enum(["openai", "gemini"]).optional().describe("openai (GPT Image, default) or gemini (Nano Banana)."),
        model: z.string().optional().describe("Optional specific model id."),
        aspect: z.enum(["1:1", "4:3", "3:2", "16:9", "3:4", "2:3", "9:16"]).optional().describe("Aspect ratio (defaults from width/height or 1:1)."),
        quality: z.enum(["fast", "balanced", "best"]).optional(),
        background: z.enum(["auto", "transparent", "opaque"]).optional().describe('"transparent" produces an isolated PNG cutout (GPT Image).'),
        reference: z.string().optional().describe("Existing image layer id or local image file path to edit iteratively."),
        target: z.string().optional().describe("Existing image layer id whose picture to replace in place."),
        into: z.string().optional().describe('Frame to place a new image layer in, or "page".'),
        before: z.string().optional(),
        after: z.string().optional(),
        index: z.number().int().min(0).optional(),
        x: z.number().optional(),
        y: z.number().optional(),
        width: z.number().positive().optional().describe("New layer width in px (default 480)."),
        height: z.number().positive().optional().describe("New layer height in px (derived from aspect if omitted)."),
        name: z.string().optional(),
      }),
    },
    (a) =>
      guard(async () => {
        const b = findBoard(a.board);
        const need = (id: string) => {
          if (!b.nodes[id]) throw new Error(`There's no layer ${id} on this board.`);
          return b.nodes[id];
        };
        let reference: { data: string; mimeType: string } | undefined;
        if (a.reference) {
          const refPath = b.nodes[a.reference]?.src ?? resolveUserPath(a.reference);
          const cleanPath = fromFileRef(refPath);
          if (!existsSync(cleanPath)) throw new Error(`Reference image not found: ${a.reference}`);
          const ext = path.extname(cleanPath).toLowerCase();
          const mimeType = ext === ".jpg" || ext === ".jpeg" ? "image/jpeg" : ext === ".webp" ? "image/webp" : "image/png";
          reference = { data: readFileSync(cleanPath).toString("base64"), mimeType };
        }
        const provider = a.provider ?? "openai";
        const aspectRatioMap: Record<CloudImageAspect, number> = { "1:1": 1, "4:3": 4 / 3, "3:2": 3 / 2, "16:9": 16 / 9, "3:4": 3 / 4, "2:3": 2 / 3, "9:16": 9 / 16 };
        const aspect: CloudImageAspect =
          a.aspect ??
          (a.width && a.height
            ? (Object.entries(aspectRatioMap).reduce((best, cur) => (Math.abs(Math.log(cur[1] / (a.width! / a.height!))) < Math.abs(Math.log(best[1] / (a.width! / a.height!))) ? cur : best))[0] as CloudImageAspect)
            : "1:1");
        const got = await generateCloudImage({
          prompt: a.prompt,
          provider,
          model: a.model,
          aspect,
          quality: a.quality ?? "balanced",
          background: a.background ?? "auto",
          reference,
        });
        const ext = got.mimeType === "image/jpeg" ? ".jpg" : got.mimeType === "image/webp" ? ".webp" : ".png";
        const dir = ensureDir(path.join(libraryFolder(), "images"));
        const file = path.join(dir, `ai-${slug(a.prompt.slice(0, 32)) || provider}-${timestamp()}${ext}`);
        writeFileSync(file, got.bytes);
        const adopted = adoptImage(file).src;

        const ops: Op[] = [];
        let layerId: string;
        if (a.target) {
          const t = need(a.target);
          if (t.type !== "image") throw new Error(`${t.name} isn't an image layer.`);
          ops.push({ op: "set", id: t.id, src: adopted });
          layerId = t.id;
        } else {
          const where = placeFor(b, a, need);
          const w = a.width ?? 480;
          const h = a.height ?? Math.round(w / aspectRatioMap[aspect]);
          layerId = newId();
          const style: Record<string, string> = { width: `${w}px`, height: `${h}px`, objectFit: "cover", flexShrink: "0" };
          const holder = where.parent ? b.nodes[where.parent] : undefined;
          const laidOut = isFlex(holder) || isGrid(holder);
          if (!where.parent) Object.assign(style, { left: `${Math.round(a.x ?? freeSpot(b, where.page!, w).left)}px`, top: `${Math.round(a.y ?? 0)}px` });
          else if (!laidOut || a.x !== undefined || a.y !== undefined) {
            Object.assign(style, { position: "absolute", left: `${Math.round(a.x ?? 0)}px`, top: `${Math.round(a.y ?? 0)}px` });
            if (holder && !holder.style.position) ops.push({ op: "set", id: holder.id, style: { position: "relative" } });
          }
          const imgNode: BoardNode = { id: layerId, type: "image", name: a.name ?? a.prompt.slice(0, 36), parent: where.parent, src: adopted, style };
          ops.push({ op: "add", nodes: { [layerId]: imgNode }, ids: [layerId], parent: where.parent, page: where.page, index: where.index, place: !where.parent && a.x === undefined });
        }
        const changed = changeBoard(b.id, ops, "agent");
        changeBoard(b.id, workingOps(changed.board, [layerId], await whoAmI(), "write"), "agent");
        return [text({ id: layerId, src: adopted, provider: got.provider, model: got.model, aspect })];
      }),
  );
}

