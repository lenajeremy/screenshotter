// The board's right panel: a layer's CSS in plain words (layout, size, flex, fill, border, shadow,
// type), the board's tokens when nothing is selected, and artboard sizes while drawing a frame.
import { useEffect, useRef, useState } from "preact/hooks";
import { attrText, camel, cleanAttrs, componentIndexOf, componentSetOf, defNode, parseLibraryNodeId, parseVariantName, findVariant, freeSpot, inFlow, instanceRootOf, instancesOf, instancesOfSet, isFlex, newId, pageOf, parseHtml, parseStyle, pxValue, renameTokenOps, round, serializeSvg, sizeWord, styleText, subtree, variantDuplicatesOf, variantPropertiesOf, variantPropsOf, variantsOf, vectorName, videoSettings } from "./board-core.js";
import { B, CANVAS_ONLY, bset, commit as commitOps, currentPage, node, select, useBoard } from "./board-state.js";
import { elOf, fit, localSize, markExplicitAbsolute, placeOf, scalePlan, shiftSteps, srcUrl, toggleVideo, useVideo, vectorSpace, vectorStep, worldBox } from "./board-canvas.js";
import { addVariant, addVariantProperty, alignSelection, canAlign, canCombineAsVariants, combineAsVariants, deleteVariantProperty, detachCopy, dissolveComponentSet, distributeSelection, flattenVector, flipSelection, formatTransform, goToComponent, layerIcon, placeCopy, renameVariantProperty, resetCopy, rotateBy90, selectCopies, setFlex, setVariantProps, splitVector, stopComponent, swapVariant, swapVariantsBatch, transformOf } from "./board.js";
import { maskSelection, removeMask, setMaskType, useAsMask } from "./board.js";
import { maskOf, maskedBy } from "./board-core.js";
import { styleWords, wordState, words } from "./board-canvas.js";
import { ColorButton, ColorPicker, Dropdown, Num, Popover, Section, Seg, Slider, Switch, followDrag, html, normalizeColor, perFrame, percent, resolveVars, splitAlpha, tokenColor, tokenRef } from "./controls.js";
import { FontField, shownFamily } from "./board-fonts.js";
import { Icon } from "./icons.js";
import { api, clamp, fail, fileUrl, toast } from "./store.js";
import { areaRects, areasValid, gridOf, gridPatch, isGrid, parsePlacement, parseTracks, placementCss, placementSpan, trackArgs, trackKind, trackLabel } from "./board-core.js";
import { AXES as GRID_AXES, changeGrids, gridGeometry, inGrid, insertTrackOps, layoutOf, moveTrackOps, removeTrackOps, setLayout, trackCountOps, trackSizeOps } from "./board-grid.js";
import { ShaderChooser, ShaderFill } from "./board-shaders.js";
import { openGenerateImage } from "./image-gen.js";
import { EffectsSection } from "./board-effects.js";
import { InteractionsSection } from "./board-interactions.js";
import { libraryUpdatesFor, openLibrariesModal, useBoardLibraries } from "./board-libraries.js";
import { noteTilt } from "./shapes.js";
import {
  canBooleanSelection,
  enterVectorEdit,
  exitVectorEdit,
  isVectorEditable,
  runBooleanSelection,
  vecDeleteSelection,
  vecJoinSelection,
  vecReverse,
  vecSetCornerRadius,
  vecSetMirror,
  vecSetVertexCoord,
  vecToggleClose,
  vecToggleSmoothSelected,
} from "./board-vector.js";
import {
  BORDER_SIDES,
  BORDER_SIDE_LABELS,
  BORDER_STYLES,
  CLIP_POLYGON_PRESETS,
  CSS_PROP_SUGGESTIONS,
  MARGIN_KEYS,
  PAD_KEYS,
  RADIUS_KEYS,
  bordersSummary,
  bordersToStyle,
  cornerSmoothingToStyle,
  cssMaskToStyle,
  firstColorIn,
  formatClipPath,
  formatDropShadow,
  formatFocalPos,
  formatLetterSpacing,
  formatLineHeight,
  formatTransformFull,
  gapsToStyle,
  hasTextGradient,
  kebabProp,
  marginsToStyle,
  overflowToStyle,
  parseBorders,
  parseClipPath,
  parseCornerSmoothing,
  parseCssMask,
  parseDropShadowArgs,
  parseFocalPos,
  parseGaps,
  parseLetterSpacing,
  parseLineHeight,
  parseMargins,
  parseOutline,
  parseOverflow,
  parsePositionEdges,
  parseRadii,
  parseSizeConstraint,
  parseTextDecorationLine,
  parseTextStroke,
  parseTextTruncation,
  parseTransformFull,
  radiiToStyle,
  setPositionEdgeStyle,
  textDecorationLineToStyle,
  textStrokeToStyle,
  textTruncationToStyle,
  unclaimedStyleEntries,
} from "./board-css.js";
import { inheritedStyle, inlineSizes, lengthPx, partsPatch, readStyle, scopeOf, sizeToken, variableOwner } from "./board-cascade.js";
import { colorAt, covers, detachFill, fillSwatch, fillsOf, fillsStyle, imageCss, isColorValue, placeStops, splitTop } from "./board-fills.js";
import { getVertex, hasClosedLoop, incidentSegments, isStraightSegment } from "./board-vector-math.js";

/** What the panel doesn't draw from: the view and the pointer (it keeps words + live drag previews). */
const PANEL_SKIPS = CANVAS_ONLY.filter((k) => k !== "words" && k !== "preview");

// "Make a token" in a colour picker adds the token and puts it in the field as one step of undo:
// the token waits here for the field's own change, which comes straight after it.
const pendingTokens = [];
function commit(ops, opts) {
  return commitOps(pendingTokens.length ? [...pendingTokens.splice(0), ...ops] : ops, opts);
}
function makeToken(name, value) {
  pendingTokens.push({ op: "token", name, value });
  // A field that doesn't change the board at once (words being typed) still gets its token.
  queueMicrotask(() => pendingTokens.length && commitOps(pendingTokens.splice(0), { label: "Token" }));
}

/** The tokens the selected layer's CSS can use: the board's, and variables set on the layer or a frame round it. */
const scope = () => scopeOf(B.board, B.sel.find((id) => node(id)));
/** A colour field on a board: its colour tokens to pick from, and "Make a token". */
const BoardColor = (props) => html`<${ColorButton} tokens=${scope()} onMakeToken=${makeToken} ...${props} />`;
const BoardPicker = (props) => html`<${ColorPicker} tokens=${scope()} onMakeToken=${makeToken} ...${props} />`;
/** A colour as the canvas draws it, through its tokens (one that's missing draws nothing). */
const paint = (c) => resolveVars(c, scope()).trim() || "transparent";
/** A token's name in a row or a field, marked so it doesn't read as a CSS colour name. */
const tokenTag = (c) => {
  const t = tokenRef(c);
  return t && html`<span class="cb-token">${t.slice(2)}</span>`;
};

const ids = () => B.sel.filter((id) => node(id));
/** A layer with its style as the browser reads it (board-cascade.js): what every field shows. */
const seen = (n) => n && { ...n, style: readStyle(B.board, n) };
/** The token one of these properties takes its size, font or word from, for the field's mark. */
const tokenFor = (n, ...keys) => {
  for (const k of keys) {
    const t = sizeToken(node(n.id)?.style[k], scopeOf(B.board, n.id));
    if (t) return t;
  }
  return undefined;
};
/**
 * Set CSS on every selected layer (or what `style` gives for each); `key` makes a run of changes one
 * step of undo.
 */
function setStyle(style, key, list = ids()) {
  if (!list.length) return;
  commit(
    list.map((id) => ({ op: "set", id, style: partsPatch(B.board, node(id), typeof style === "function" ? style(node(id)) : style) })),
    { key: key ? `${key}:${list.join()}` : null, label: "Style" },
  );
}
/** The first layer's value, or "mixed" when the selection disagrees. */
function shared(get) {
  const list = ids();
  const first = get(seen(node(list[0])), list[0]);
  return list.every((id) => get(seen(node(id)), id) === first) ? first : "mixed";
}
const px = (v) => pxValue(v);
const isAbsolute = (n) => n.style.position === "absolute" || n.style.position === "fixed";

const setInspectHover = (hover) => bset({ inspectHover: hover });
const clearInspectHover = () => B.inspectHover && bset({ inspectHover: null });

export function Inspector() {
  const b = useBoard(PANEL_SKIPS);
  const selKey = b.sel.join();
  useEffect(() => () => clearInspectHover(), [selKey]);
  if (b.vecEdit) return html`<${VectorEditInspector} />`;
  const list = ids();
  if (!list.length) return b.tool === "frame" ? html`<${FramePresets} />` : html`<${BoardPanel} />`;
  const n = node(list[0]);
  const many = list.length > 1;
  const parts = list.filter((id) => node(id).type === "vector").length;
  if (parts) {
    return html`<div class="panel-head bd-ihead">
        <span class="ico"><${Icon} n=${layerIcon(n)} s=${15} /></span>
        <h2>${many ? `${list.length} layers` : n.name}</h2>
        ${!many && html`<span class="sub">${vectorName(n.tag)}</span>`}
      </div>
      <div class="panel-body bd-insp">
        ${parts === list.length
          ? html`${many && canBooleanSelection(list) && html`<${BooleanSection} />`}<${PartSection} />${!many && n.tag === "text" && html`<${PartTextSection} key=${n.id} />`}<${SelectionColors} />${!many && html`<${AttrsSection} key=${n.id} /><${OtherStylesSection} key=${"other" + n.id} /><${CssSection} key=${"css" + n.id} />`}`
          : html`<p class="bd-note bd-pad">Parts of a vector are edited on their own: pick only them, or only the other layers.</p>`}
      </div>`;
  }
  const allText = list.every((id) => node(id).type === "text");
  const allFrames = list.every((id) => node(id).type === "frame");
  return html`<div class="panel-head bd-ihead">
      <span class="ico"><${Icon} n=${layerIcon(n)} s=${15} /></span>
      <h2 title=${many ? undefined : n.name}>${many ? `${list.length} layers` : variantLabel(n)}</h2>
      ${!many && html`<span class="sub">${n.isComponentSet ? "Component set" : n.isComponent ? (componentSetOf(B.board, n.id) && componentSetOf(B.board, n.id) !== n.id ? "Variant" : "Component") : n.instanceOf ? "Copy" : !n.parent && n.type === "frame" ? "Artboard" : n.shape ? "Shape" : { frame: "Frame", text: "Text", image: "Image", video: "Video", svg: "Vector", vector: "Vector" }[n.type]}</span>`}
    </div>
    <div class="panel-body bd-insp">
      ${b.tool === "scale" && html`<${ScaleSection} />`}
      <${ComponentSection} />
      ${many && canBooleanSelection(list) && html`<${BooleanSection} />`}
      <${LayoutSection} />
      ${allFrames && (list.every((id) => isGrid(node(id))) ? html`<${GridSection} />` : html`<${FlexSection} />`)}
      ${!many && n.type !== "vector" && html`<${ChildSection} />`}
      ${n.parent && isGrid(node(n.parent)) && list.every((id) => node(id).parent === n.parent) && html`<${GridChildSection} />`}
      ${allText && html`<${TypeSection} />`}
      ${!many && n.type === "image" && html`<${ImageSection} />`}
      ${!many && n.type === "video" && html`<${VideoSection} />`}
      ${!many && n.shape && html`<${ShapeSection} />`}
      ${!many && n.type === "svg" && !n.shape && html`<${VectorSection} />`}
      <${LookSection} />
      ${list.every((id) => !["text", "image", "video", "svg"].includes(node(id).type)) && html`<${FillSection} key=${many ? "many" : n.id} />`}
      ${!list.some((id) => node(id).type === "svg") && html`<${LineSection} kind="border" />`}
      ${!list.some((id) => node(id).type === "svg") && (list.every((id) => node(id).type === "text") || list.every((id) => node(id).type !== "text")) && html`<${ShadowSection} />`}
      <${EffectsSection} list=${list} Color=${BoardColor} commit=${commit} />
      ${!many && html`<${InteractionsSection} id=${n.id} commit=${commit} />`}
      <${FiltersSection} />
      <${MaskSection} />
      ${!many && html`<${AdvancedSection} key=${"adv" + n.id} />`}
      ${!many && html`<${OtherStylesSection} key=${"other" + n.id} />`}
      <${SelectionColors} />
      ${!many && n.type === "svg" && !n.svg && html`<${AttrsSection} key=${"a" + n.id} />`}
      ${!many && html`<${CssSection} key=${n.id} />`}
    </div>`;
}

// ---------------------------------------------------------------------------------------------
// A vector's parts: where they are, their paint, their words, their SVG attributes

const partIds = () => ids().filter((id) => node(id).type === "vector");
/** Set SVG attributes on the selected parts (a CSS property of the same name, which would win, goes). */
function setAttrs(patch, key, list = partIds()) {
  if (!list.length) return;
  commit(
    list.map((id) => {
      const n = node(id);
      const style = {};
      for (const k of Object.keys(patch)) if (n.style[camel(k)] !== undefined) style[camel(k)] = null;
      return { op: "set", id, attrs: patch, ...(Object.keys(style).length ? { style } : {}) };
    }),
    { key: key ? `attrs:${key}:${list.join()}` : null, label: "Style" },
  );
}
const attrOf = (n, k) => n.style[camel(k)] ?? n.attrs?.[k];
/** The svg layer a part is drawn in. */
const svgOf = (id) => {
  let p = node(id)?.parent;
  while (p && node(p)?.type === "vector") p = node(p).parent;
  return p;
};

/** How a part is painted: a colour, none, a gradient or pattern of the svg's, or what it inherits. */
function Paint({ label, prop }) {
  const list = partIds();
  const v = shared((m) => attrOf(m, prop) ?? "");
  const kind = v === "mixed" ? "mixed" : !v ? "inherit" : v === "none" ? "none" : /^url\(/i.test(v) ? "ref" : "color";
  return html`<div class="row bd-paint"><label>${label}</label>
    <${BoardColor} value=${kind === "color" ? v : undefined} auto=${{ none: "None", ref: "Gradient", inherit: "Inherited", mixed: "Mixed" }[kind] ?? "Inherited"}
      onChange=${(c) => setAttrs({ [prop]: c ?? null }, prop, list)} />
    <button class="icon-btn sm ${kind === "none" ? "on" : ""}" title=${kind === "none" ? `Give it a ${label.toLowerCase()}` : `No ${label.toLowerCase()}`}
      onClick=${() => setAttrs({ [prop]: kind === "none" ? (prop === "fill" ? "#000000" : "#000000") : "none" }, null, list)}><${Icon} n=${kind === "none" ? "plus" : "x"} s=${12} /></button>
  </div>`;
}

const DASHES = [
  { value: "", label: "Solid" },
  { value: "6 4", label: "Dashed" },
  { value: "1 4", label: "Dotted" },
];

function PartSection() {
  const list = partIds();
  const id = list[0];
  const n = node(id);
  const box = worldBox(id);
  const root = svgOf(id);
  const rb = root ? worldBox(root) : { x: 0, y: 0 };
  const at = box && { x: round(box.x - rb.x, 1), y: round(box.y - rb.y, 1), w: round(box.width, 1), h: round(box.height, 1) };
  const one = list.length === 1;
  // Moving or sizing goes through the part's own coordinates, as dragging does.
  const setBox = (k, v) => {
    if (v === undefined || !at) return;
    if (k === "x" || k === "y") return commit(shiftSteps(list, k === "x" ? v - at.x : 0, k === "y" ? v - at.y : 0), { key: `vpos:${k}:${list.join()}`, label: "Move" });
    const sp = vectorSpace(id);
    if (!sp) return;
    // The zoom as it is now (the panel doesn't redraw as the view moves).
    const to = { ...sp.from, [k === "w" ? "width" : "height"]: Math.max(0.1, v) * B.view.z };
    commit([vectorStep(n, sp, to)], { key: `vsize:${k}:${id}`, label: "Resize" });
  };
  const finiteNum = (v, fb = undefined) => {
    const x = parseFloat(v);
    return Number.isFinite(x) ? x : fb;
  };
  const stroke = shared((m) => attrOf(m, "stroke") ?? "");
  const hasStroke = stroke && stroke !== "none";
  const width = shared((m) => attrOf(m, "stroke-width") ?? "1");
  const dash = shared((m) => attrOf(m, "stroke-dasharray") ?? "");
  const cap = shared((m) => attrOf(m, "stroke-linecap") ?? "butt");
  const join = shared((m) => attrOf(m, "stroke-linejoin") ?? "miter");
  const opacity = shared((m) => finiteNum(attrOf(m, "opacity"), 1));
  return html`<${Section} title="Layout">
      ${canAlign() && html`<${AlignRow} many=${list.length > 2} />`}
      ${one && at && html`<div class="grid2">
        <${Num} label="X" value=${at.x} digits=${1} onChange=${(v) => setBox("x", v)} />
        <${Num} label="Y" value=${at.y} digits=${1} onChange=${(v) => setBox("y", v)} />
        <${Num} label="W" value=${at.w} digits=${1} min=${0} onChange=${(v) => setBox("w", v)} />
        <${Num} label="H" value=${at.h} digits=${1} min=${0} onChange=${(v) => setBox("h", v)} />
      </div>`}
      ${n.tag === "rect" && one && html`<${Num} label=${html`<${Icon} n="radius" s=${12} />`} title="Corner radius" value=${finiteNum(n.attrs?.rx, 0)} min=${0} onChange=${(v) => setAttrs({ rx: v ? String(v) : null, ry: null }, "rx")} />`}
      ${one && isVectorEditable(id) && html`<button class="btn sm bd-vec-enter" title="Edit path vertices and curves (Enter)" onClick=${() => enterVectorEdit(id)}><${Icon} n="penNib" s=${13} />Edit path</button>`}
    <//>
    <${Section} title="Paint">
      ${n.tag !== "line" && n.tag !== "polyline" && html`<${Paint} label="Fill" prop="fill" />`}
      <${Paint} label="Stroke" prop="stroke" />
      ${hasStroke && html`<div class="grid2">
        <${Num} label="W" title="Stroke width" value=${width === "mixed" ? undefined : finiteNum(width, 1)} placeholder="—" min=${0} digits=${2} step=${0.5} onChange=${(v) => setAttrs({ "stroke-width": v === undefined ? null : String(v) }, "sw")} />
        <${Dropdown} value=${dash === "mixed" ? null : DASHES.some((d) => d.value === dash) ? dash : ""} placeholder="Mixed" options=${DASHES} onChange=${(v) => setAttrs({ "stroke-dasharray": v || null })} />
      </div>
      <div class="row"><label>Cap</label><${Seg} value=${cap === "mixed" ? null : cap} options=${[{ value: "butt", label: "Flat" }, { value: "round", label: "Round" }, { value: "square", label: "Square" }]} onChange=${(v) => setAttrs({ "stroke-linecap": v === "butt" ? null : v })} /></div>
      <div class="row"><label>Join</label><${Seg} value=${join === "mixed" ? null : join} options=${[{ value: "miter", icon: "miterJoin", label: "", title: "Miter join" }, { value: "round", icon: "roundJoin", label: "", title: "Round join" }, { value: "bevel", icon: "bevelJoin", label: "", title: "Bevel join" }]} onChange=${(v) => setAttrs({ "stroke-linejoin": v === "miter" ? null : v })} /></div>`}
      <${Num} label=${html`<${Icon} n="eye" s=${12} />`} title="Opacity" unit="%" value=${opacity === "mixed" ? undefined : Math.round(opacity * 100)} placeholder="—" min=${0} max=${100}
        onChange=${(v) => v !== undefined && setAttrs({ opacity: v >= 100 ? null : String(round(v / 100, 3)) }, "op")} />
    <//>`;
}

/** Figma-style Vector Edit Mode inspector: selected point coordinates, handle mirroring, corner radius, and path paint/stroke. */
function VectorEditInspector() {
  const ve = B.vecEdit;
  if (!ve) return null;
  const n = node(ve.id);
  if (!n) return null;
  const net = ve.net;
  const selV = [...ve.selVerts].map((vid) => getVertex(net, vid)).filter(Boolean);
  const oneV = selV.length === 1 ? selV[0] : null;
  const mirrorVal = selV.length ? (selV.every((v) => v.mirror === selV[0].mirror) ? selV[0].mirror : null) : null;
  const radVal = selV.length ? (selV.every((v) => Math.abs((v.radius ?? 0) - (selV[0].radius ?? 0)) < 0.05) ? round(selV[0].radius ?? 0, 1) : undefined) : undefined;
  const canRound = selV.some((v) => {
    const inc = incidentSegments(net, v.id);
    return inc.length === 2 && isStraightSegment(inc[0].seg) && isStraightSegment(inc[1].seg);
  });

  const stroke = attrOf(n, "stroke") ?? "";
  const hasStroke = Boolean(stroke && stroke !== "none");
  const width = attrOf(n, "stroke-width") ?? "2";
  const dash = attrOf(n, "stroke-dasharray") ?? "";
  const cap = attrOf(n, "stroke-linecap") ?? "butt";
  const join = attrOf(n, "stroke-linejoin") ?? "miter";
  const fillRule = attrOf(n, "fill-rule") ?? "nonzero";
  const rawOp = parseFloat(attrOf(n, "opacity") ?? "1");
  const opacity = Number.isFinite(rawOp) ? rawOp : 1;
  const closed = hasClosedLoop(net);
  const list = [ve.id];

  return html`<div class="panel-head bd-ihead">
      <span class="ico"><${Icon} n="penNib" s=${15} /></span>
      <h2>Vector</h2>
      <span class="sub">${net.vertices.length} pt${net.vertices.length === 1 ? "" : "s"}</span>
    </div>
    <div class="panel-body bd-insp">
      <${Section} title=${selV.length ? `Point${selV.length > 1 ? ` (${selV.length})` : ""}` : "Point"}>
        ${selV.length
          ? html`${oneV && html`<div class="grid2">
              <${Num} label="X" value=${round(oneV.x, 1)} digits=${1} onChange=${(v) => v !== undefined && vecSetVertexCoord("x", v)} />
              <${Num} label="Y" value=${round(oneV.y, 1)} digits=${1} onChange=${(v) => v !== undefined && vecSetVertexCoord("y", v)} />
            </div>`}
            <div class="row"><label>Mirror</label><${Seg} value=${mirrorVal} options=${[
              { value: "none", icon: "mirrorNone", label: "", title: "No mirroring" },
              { value: "angle", icon: "mirrorAngle", label: "", title: "Mirror angle" },
              { value: "angle-and-length", icon: "mirrorBoth", label: "", title: "Mirror angle & length" },
            ]} onChange=${(v) => vecSetMirror(v)} /></div>
            ${canRound && html`<${Num} label=${html`<${Icon} n="radius" s=${12} />`} title="Corner radius" value=${radVal} placeholder="Mixed" min=${0} digits=${1} onChange=${(v) => v !== undefined && vecSetCornerRadius(v)} />`}
            <div class="bd-vec-actions">
              <button class="btn sm" title="Toggle smooth / sharp corner (⌘-click)" onClick=${() => vecToggleSmoothSelected()}>Smooth</button>
              ${selV.length >= 2 && html`<button class="btn sm" title="Join selected points (⌘J)" onClick=${() => vecJoinSelection()}>Join</button>`}
              <button class="btn sm" title="Delete point and bridge neighbors (⇧⌫)" onClick=${() => vecDeleteSelection({ heal: true })}>Delete & heal</button>
            </div>`
          : html`<p class="bd-note">Click a point to edit handles, drag to marquee, press <b>P</b> to add points, or hold <b>⌘</b> to bend any curve.</p>`}
      <//>
      <${Section} title="Path">
        <div class="bd-vec-actions">
          <button class="btn sm" title=${closed ? "Open path" : "Close path"} onClick=${() => vecToggleClose()}><${Icon} n="closePath" s=${13} />${closed ? "Open" : "Close"}</button>
          <button class="btn sm" title="Reverse path direction" onClick=${() => vecReverse()}><${Icon} n="reversePath" s=${13} />Reverse</button>
        </div>
        <div class="row"><label>Fill rule</label><${Seg} value=${fillRule} options=${[{ value: "nonzero", label: "Nonzero" }, { value: "evenodd", label: "Even-Odd" }]} onChange=${(v) => setAttrs({ "fill-rule": v === "nonzero" ? null : v }, null, list)} /></div>
      <//>
      <${Section} title="Paint">
        <${Paint} label="Fill" prop="fill" />
        <${Paint} label="Stroke" prop="stroke" />
        ${hasStroke && html`<div class="grid2">
          <${Num} label="W" title="Stroke width" value=${parseFloat(width)} placeholder="2" min=${0} digits=${2} step=${0.5} onChange=${(v) => setAttrs({ "stroke-width": v === undefined ? null : String(v) }, "sw", list)} />
          <${Dropdown} value=${DASHES.some((d) => d.value === dash) ? dash : ""} options=${DASHES} onChange=${(v) => setAttrs({ "stroke-dasharray": v || null }, null, list)} />
        </div>
        <div class="row"><label>Cap</label><${Seg} value=${cap} options=${[{ value: "butt", label: "Flat" }, { value: "round", label: "Round" }, { value: "square", label: "Square" }]} onChange=${(v) => setAttrs({ "stroke-linecap": v === "butt" ? null : v }, null, list)} /></div>
        <div class="row"><label>Join</label><${Seg} value=${join} options=${[{ value: "miter", icon: "miterJoin", label: "", title: "Miter join" }, { value: "round", icon: "roundJoin", label: "", title: "Round join" }, { value: "bevel", icon: "bevelJoin", label: "", title: "Bevel join" }]} onChange=${(v) => setAttrs({ "stroke-linejoin": v === "miter" ? null : v }, null, list)} /></div>`}
        <${Num} label=${html`<${Icon} n="eye" s=${12} />`} title="Opacity" unit="%" value=${Math.round(opacity * 100)} min=${0} max=${100}
          onChange=${(v) => v !== undefined && setAttrs({ opacity: v >= 100 ? null : String(round(v / 100, 3)) }, "op", list)} />
      <//>
      <div class="bd-vec-foot">
        <button class="btn primary sm" onClick=${() => exitVectorEdit()}>Done editing</button>
      </div>
    </div>`;
}

/** Boolean operations bar (Union, Subtract, Intersect, Exclude) when 2+ shapes/vectors are selected. */
function BooleanSection() {
  const ops = [
    { id: "union", icon: "boolUnion", label: "Union", kbd: "⌥⇧U" },
    { id: "subtract", icon: "boolSubtract", label: "Subtract", kbd: "⌥⇧S" },
    { id: "intersect", icon: "boolIntersect", label: "Intersect", kbd: "⌥⇧I" },
    { id: "exclude", icon: "boolExclude", label: "Exclude", kbd: "⌥⇧E" },
  ];
  return html`<${Section} title="Boolean">
    <div class="bd-bool-row">
      ${ops.map((o) => html`<button class="icon-btn sm" data-bool=${o.id} title=${`${o.label} (${o.kbd})`} onClick=${() => runBooleanSelection(o.id)}><${Icon} n=${o.icon} s=${15} /></button>`)}
    </div>
  <//>`;
}

/** Words drawn in SVG: what they say and how. */
function PartTextSection() {
  const id = partIds()[0];
  const n = node(id);
  const words = parseHtml(n.text ?? "").children.map((c) => (typeof c === "string" ? c : "")).join("");
  const styled = /</.test(n.text ?? "");
  const [draft, setDraft] = useState(null);
  const size = parseFloat(attrOf(n, "font-size") ?? "") || undefined;
  return html`<${Section} title="Words">
    <input class="input" value=${draft ?? (styled ? n.text.replace(/<[^>]+>/g, "") : words)} spellcheck=${false}
      onInput=${(e) => setDraft(e.target.value)} onKeyDown=${(e) => (e.stopPropagation(), e.key === "Enter" && e.target.blur())}
      onBlur=${() => {
        if (draft === null) return;
        const text = draft.replace(/&/g, "&amp;").replace(/</g, "&lt;");
        setDraft(null);
        commit([{ op: "set", id, text, ...(n.name === vectorName("text") || n.name === words.slice(0, 40) ? { name: draft.slice(0, 40) || n.name } : {}) }], { label: "Words" });
      }} />
    <div class="grid2">
      <${Num} label="Size" value=${size} placeholder="16" min=${1} onChange=${(v) => v && setAttrs({ "font-size": String(v) }, "fs")} />
      <${Dropdown} value=${attrOf(n, "font-weight") ?? "400"} options=${WEIGHTS} onChange=${(v) => setAttrs({ "font-weight": v === "400" ? null : v })} />
    </div>
    <${Seg} value=${attrOf(n, "text-anchor") ?? "start"} options=${[{ value: "start", icon: "alignL", label: "", title: "From its x" }, { value: "middle", icon: "alignC", label: "", title: "Centred on its x" }, { value: "end", icon: "alignR", label: "", title: "Ending at its x" }]} onChange=${(v) => setAttrs({ "text-anchor": v === "start" ? null : v })} />
    ${styled && html`<p class="bd-note">Typing here keeps the words but drops their own styling (tspans).</p>`}
  <//>`;
}

/** Every SVG attribute of a part (or of a vector's <svg>), to edit what the panel has no control for. */
function AttrsSection() {
  const id = ids()[0];
  const n = node(id);
  const text = cleanAttrs(n.attrs).map(([k, v]) => `${k}="${v.replace(/"/g, "&quot;")}"`).join("\n");
  const [draft, setDraft] = useState(null);
  useEffect(() => setDraft(null), [id]);
  return html`<${Section} title="SVG attributes" collapsible open=${false} id="board-attrs">
    <textarea class="textarea bd-mono bd-css" rows=${Math.min(14, Math.max(4, text.split("\n").length + 1))} spellcheck=${false} value=${draft ?? text}
      onInput=${(e) => setDraft(e.target.value)} onKeyDown=${(e) => e.stopPropagation()}
      onBlur=${() => {
        if (draft === null || draft === text) return setDraft(null);
        const el = parseHtml(`<x ${draft.replace(/\n/g, " ")}></x>`).children.find((c) => typeof c !== "string");
        const next = Object.fromEntries(cleanAttrs(el?.attrs ?? {}));
        const patch = Object.fromEntries([...Object.keys(n.attrs ?? {}).map((k) => [k, null]), ...Object.entries(next)]);
        setDraft(null);
        commit([{ op: "set", id, attrs: patch }], { label: "Attributes" });
      }} />
    <p class="bd-note">As written in SVG: <code>name="value"</code>, one a line.</p>
  <//>`;
}
void attrText;
void serializeSvg;

// ---------------------------------------------------------------------------------------------
// Components: a component, a set of variants, one variant, or a copy, and what to do with each

/** A variant is known by its values ("Secondary · Medium"); any other layer by its name. */
const variantLabel = (n) => {
  const values = n.isComponent && n.parent && node(n.parent)?.isComponentSet ? Object.values(parseVariantName(n.name)) : [];
  return values.length ? values.join(" · ") : n.name;
};
const plural = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;
const compTitle = (icon, text) => html`<span class="bd-comp-title"><${Icon} n=${icon} s=${12} /><span>${text}</span></span>`;

/** A name changed in place: it reads as a label until it's clicked. Enter keeps it, Escape doesn't. */
function InlineName({ value, onCommit, placeholder = "Property" }) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  const save = () => {
    const trimmed = draft.trim();
    if (trimmed && trimmed !== value) onCommit(trimmed);
    else setDraft(value);
  };
  return html`<input class="bd-comp-name" type="text" value=${draft} placeholder=${placeholder} spellcheck=${false} title="Rename"
    onInput=${(e) => setDraft(e.target.value)}
    onBlur=${save}
    onKeyDown=${(e) => {
      e.stopPropagation();
      if (e.key === "Enter") e.target.blur();
      if (e.key === "Escape") (setDraft(value), e.target.blur());
    }} />`;
}

const NEW_VALUE = "\u0000new";

/**
 * A variant's own value for one property, with the same controls a copy gets: a switch for an
 * on/off property, else a menu of the values the set has, ending in "New value…" to type one.
 */
function VariantValueControl({ prop, value, onCommit }) {
  const [typing, setTyping] = useState(false);
  const [draft, setDraft] = useState("");
  if (typing) {
    const done = (keep) => {
      const v = draft.trim();
      setTyping(false);
      if (keep && v && v !== value) onCommit(v);
    };
    return html`<input class="input bd-comp-val" type="text" value=${draft} placeholder="New value" spellcheck=${false} autofocus
      ref=${(el) => el && document.activeElement !== el && requestAnimationFrame(() => el.focus())}
      onInput=${(e) => setDraft(e.target.value)}
      onBlur=${() => done(true)}
      onKeyDown=${(e) => {
        e.stopPropagation();
        if (e.key === "Enter") e.target.blur();
        if (e.key === "Escape") (setDraft(""), setTyping(false));
      }} />`;
  }
  if (prop.booleanPair && prop.values.length <= 2) {
    return html`<div class="bd-comp-switch"><${Switch} checked=${value === prop.booleanPair.truthy} onChange=${(on) => onCommit(on ? prop.booleanPair.truthy : prop.booleanPair.falsy)} /></div>`;
  }
  const options = [...prop.values.map((v) => ({ value: v, label: v })), { value: NEW_VALUE, label: "New value…" }];
  return html`<${Dropdown} value=${value} options=${options} placeholder="Choose…" onChange=${(v) => (v === NEW_VALUE ? (setDraft(""), setTyping(true)) : v !== value && onCommit(v))} />`;
}

/** Whether a property's values fit side by side in the panel's control column. */
const fitsSideBySide = (values) => values.length >= 2 && values.length <= 4 && values.reduce((w, v) => w + v.length * 6.2 + 14, 0) <= 148;

/** One property of a copy: a switch for on/off, side-by-side choices when they fit, else a menu. */
function VariantControl({ prop, value, mixed = false, onPick }) {
  const options = prop.values.map((v) => ({ value: v, label: v }));
  const control =
    !mixed && prop.booleanPair
      ? html`<div class="bd-comp-switch"><${Switch} checked=${value === prop.booleanPair.truthy} onChange=${(on) => onPick(on ? prop.booleanPair.truthy : prop.booleanPair.falsy)} /></div>`
      : !mixed && fitsSideBySide(prop.values)
        ? html`<${Seg} value=${value} options=${options} onChange=${onPick} />`
        : html`<${Dropdown} value=${mixed ? "" : value} placeholder=${mixed ? "Mixed" : "Choose…"} options=${options} onChange=${onPick} />`;
  return html`<div class="bd-comp-row"><span class="lbl" title=${prop.name}>${prop.name}</span>${control}</div>`;
}

const swapTargetsCache = new WeakMap();
function swapTargetsFor(board) {
  const hit = swapTargetsCache.get(board.nodes);
  if (hit) return hit;
  const { sets, mains } = componentIndexOf(board);
  const out = [];
  for (let i = 0; i < sets.length; i++) out.push({ value: sets[i].id, label: sets[i].name, isSet: true });
  for (let i = 0; i < mains.length; i++) out.push({ value: mains[i].id, label: mains[i].name, isSet: false });
  swapTargetsCache.set(board.nodes, out);
  return out;
}

/** Add a variant and place a copy: what a component, a set or a variant is mostly for. */
const compActions = (id, copies, copiesOf = id) => html`<div class="bd-comp-acts">
    <button class="btn sm" onClick=${() => addVariant(id)}><${Icon} n="plus" s=${12} />Add variant</button>
    <button class="btn sm" onClick=${() => placeCopy(id)}><${Icon} n="instance" s=${12} />Place a copy</button>
  </div>
  ${copies > 0 && html`<button class="bd-comp-link" onClick=${() => selectCopies(copiesOf)}>Select ${plural(copies, "copy", "copies")}</button>`}`;

const compWarn = (text) => html`<div class="bd-comp-warn"><${Icon} n="alert" s=${12} /><span>${text}</span></div>`;

function ComponentSection() {
  const list = ids();
  if (!list.length) return null;

  // Several layers: copies of one set change their variants together; frames can become a set.
  if (list.length > 1) {
    const instRoots = list.map((id) => node(id)).filter((n) => n?.instanceOf);
    if (instRoots.length === list.length) {
      const sets = instRoots.map((n) => componentSetOf(B.board, n.instanceOf));
      const sharedSetId = sets[0] && sets.every((s) => s === sets[0]) ? sets[0] : null;
      if (sharedSetId && defNode(B.board, sharedSetId)?.isComponentSet) {
        const props = variantPropertiesOf(B.board, sharedSetId);
        return html`<${Section} title=${compTitle("instance", `${plural(instRoots.length, "copy", "copies")} of ${defNode(B.board, sharedSetId).name}`)}>
          <div class="bd-comp" data-comp-section="multi-instance">
            ${props.map((p) => {
              const vals = instRoots.map((r) => variantPropsOf(B.board, r.instanceOf)[p.name] ?? "");
              const same = vals.every((v) => v === vals[0]);
              return html`<${VariantControl} key=${p.name} prop=${p} value=${same ? vals[0] : ""} mixed=${!same} onPick=${(val) => {
                const pairs = [];
                for (const r of instRoots) {
                  const desired = { ...variantPropsOf(B.board, r.instanceOf), [p.name]: val };
                  const hit = findVariant(B.board, sharedSetId, desired, p.name);
                  if (hit && hit.id !== r.instanceOf) pairs.push([r.id, hit.id]);
                }
                if (pairs.length) swapVariantsBatch(pairs);
              }} />`;
            })}
          </div>
        <//>`;
      }
    }
    if (canCombineAsVariants(list)) {
      return html`<${Section} title=${compTitle("componentSet", "Variants")}>
        <div class="bd-comp" data-comp-section="combine">
          <button class="btn sm wide" onClick=${() => combineAsVariants(list)}><${Icon} n="componentSet" s=${12} />Combine ${list.length} frames as variants</button>
        </div>
      <//>`;
    }
    return null;
  }

  const id = list[0];
  const n = node(id);
  const root = instanceRootOf(B.board, id);

  // A component set: its properties (each with the values its variants take), then what to do with it.
  if (n.isComponentSet) {
    const vars = variantsOf(B.board, id);
    const props = variantPropertiesOf(B.board, id);
    const copies = instancesOfSet(B.board, id).length;
    const dupes = variantDuplicatesOf(B.board, id);
    const addNextProp = () => {
      const existing = new Set(props.map((p) => p.name.toLowerCase()));
      let k = props.length + 1;
      while (existing.has(`property ${k}`)) k++;
      addVariantProperty(id, `Property ${k}`, "Default");
    };
    return html`<${Section} title=${compTitle("componentSet", "Component set")} right=${html`<span class="bd-comp-meta">${plural(vars.length, "variant")}</span>
        <button class="icon-btn sm" title="Dissolve the set: each variant stays a component of its own" onClick=${() => dissolveComponentSet(id)}><${Icon} n="minus" s=${14} /></button>`}>
        <div class="bd-comp" data-comp-section="set">
          ${dupes.size > 0 && compWarn("Some variants have the same values, so a copy can't switch to each of them. Give each one its own.")}
          ${compActions(id, copies)}
        </div>
      <//>
      <${Section} title="Properties" right=${html`<button class="icon-btn sm" title="Add a property" onClick=${addNextProp}><${Icon} n="plus" s=${14} /></button>`}>
        <div class="bd-comp-props">
          ${props.map((p) => html`<div key=${p.name} class="bd-comp-prop" title=${`${p.name}: ${p.values.join(", ")}`}>
            <${InlineName} value=${p.name} onCommit=${(next) => renameVariantProperty(id, p.name, next)} />
            <span class="vals">${p.values.join(", ") || "No values"}</span>
            <button class="icon-btn sm rm" disabled=${props.length <= 1 && vars.length > 1} title=${props.length <= 1 && vars.length > 1 ? "A set needs at least one property" : `Remove ${p.name}`} onClick=${() => deleteVariantProperty(id, p.name)}><${Icon} n="minus" s=${14} /></button>
          </div>`)}
        </div>
      <//>`;
  }

  // A variant in a set: its own value for each property.
  const setId = n.isComponent ? componentSetOf(B.board, id) : undefined;
  if (n.isComponent && setId && setId !== id) {
    const setNode = node(setId);
    const props = variantPropertiesOf(B.board, setId);
    const cur = variantPropsOf(B.board, id);
    const copies = instancesOf(B.board, id).length;
    const isDupe = variantDuplicatesOf(B.board, setId).has(id);
    return html`<${Section} title=${compTitle("component", "Variant")} right=${html`<button class="bd-comp-link set" title="Select the component set" onClick=${() => select(setId)}><${Icon} n="componentSet" s=${12} />${setNode?.name ?? "Set"}</button>`}>
      <div class="bd-comp" data-comp-section="variant">
        ${isDupe && compWarn("Another variant has the same values. Change one so copies can tell them apart.")}
        ${props.map((p) => html`<div key=${p.name} class="bd-comp-row">
          <span class="lbl" title=${p.name}>${p.name}</span>
          <${VariantValueControl} prop=${p} value=${cur[p.name] ?? ""} onCommit=${(val) => setVariantProps(id, { [p.name]: val })} />
        </div>`)}
        ${compActions(id, copies)}
      </div>
    <//>`;
  }

  // A component on its own.
  if (n.isComponent) {
    const copies = instancesOf(B.board, id).length;
    return html`<${Section} title=${compTitle("component", "Component")} right=${html`<span class="bd-comp-meta">${copies ? plural(copies, "copy", "copies") : "No copies yet"}</span>
        <button class="icon-btn sm" title="Stop being a component: its copies become ordinary layers" onClick=${() => stopComponent(id)}><${Icon} n="minus" s=${14} /></button>`}>
      <div class="bd-comp" data-comp-section="component">${compActions(id, copies)}</div>
    <//>`;
  }

  // A copy (or a layer in one): its variant, the component it's a copy of, and what it changes.
  if (root) {
    const instOfId = node(root).instanceOf;
    const main = defNode(B.board, instOfId);
    const libParsed = parseLibraryNodeId(instOfId);
    const libLink = libParsed ? B.board.libraries?.find((l) => l.id === libParsed.libraryId) : null;
    const libUpd = libParsed ? libraryUpdatesFor(libParsed.libraryId) : null;
    const instSetId = main ? componentSetOf(B.board, main.id) : undefined;
    const instSetNode = instSetId ? defNode(B.board, instSetId) : undefined;
    const isVariantInst = Boolean(instSetId && instSetId !== main?.id && instSetNode?.isComponentSet);
    const props = isVariantInst ? variantPropertiesOf(B.board, instSetId) : [];
    const curProps = isVariantInst && main ? variantPropsOf(B.board, main.id) : {};
    const changed = subtree(B.board, id).flatMap((x) => node(x).overrides ?? []);
    const words = [...new Set(changed.map((k) => (k === "text" ? "words" : k === "src" ? "picture" : k.replace(/^style\./, "").replace(/[A-Z]/g, (c) => " " + c.toLowerCase()))))];
    const titleName = isVariantInst ? instSetNode.name : main?.name ?? "a component";
    const swapOpts = root === id && !libParsed ? swapTargetsFor(B.board) : [];
    const currentSwapVal = isVariantInst ? instSetId : main?.id ?? "";
    return html`<${Section} title=${compTitle("instance", root === id ? titleName : `In ${titleName}`)} right=${html`<button class="bd-comp-link" title=${libLink ? `Open main component in ${libLink.name}` : "Select the main component"} onClick=${() => goToComponent(id)}>Go to main</button>`}>
      <div class="bd-comp" data-comp-section="instance">
        ${libLink && html`<div class="bd-comp-lib-src">
          <${Icon} n="book" s=${11} />
          <span title=${`From ${libLink.name}`}>${libLink.name}</span>
          ${libUpd && html`<button class="bd-comp-upd-pill" title=${`Review update to v${libUpd.toVersion}`} onClick=${() => openLibrariesModal({ boardId: B.id, focus: "updates" })}>Update</button>`}
        </div>`}
        ${isVariantInst && props.map((p) => html`<${VariantControl} key=${p.name} prop=${p} value=${curProps[p.name] ?? ""} onPick=${(val) => {
          const hit = findVariant(B.board, instSetId, { ...curProps, [p.name]: val }, p.name);
          if (hit && hit.id !== main.id) swapVariant(root, hit.id);
        }} />`)}
        ${root === id && swapOpts.length > 1 && html`<div class="bd-comp-row">
          <span class="lbl">Component</span>
          <${Dropdown} value=${currentSwapVal} options=${swapOpts} onChange=${(targetId) => targetId && targetId !== currentSwapVal && swapVariant(root, targetId)} />
        </div>`}
        ${words.length > 0 && html`<p class="bd-comp-changed">Changed here: ${words.slice(0, 4).join(", ")}${words.length > 4 ? "…" : ""}</p>`}
        <div class="bd-comp-links">
          ${words.length > 0 && html`<button class="bd-comp-link" title="Take back what's changed in this copy" onClick=${() => resetCopy(id)}>Reset changes</button>`}
          <button class="bd-comp-link" title="Make it ordinary layers (⌥⌘B)" onClick=${() => detachCopy(id)}>Detach</button>
        </div>
      </div>
    <//>`;
  }
  return null;
}

// ---------------------------------------------------------------------------------------------
// Position and size

const SIZE_MODES = [
  { value: "fixed", label: "Fixed" },
  { value: "fit", label: "Hug" },
  { value: "fill", label: "Fill" },
  { value: "relative", label: "Relative" },
];

function modeOf(id, axis) {
  const w = sizeWord(B.board, id, axis);
  if (w === "fit" || w === "auto") return "fit";
  if (w === "fill") return "fill";
  if (/%$/.test(w)) return "relative";
  return "fixed";
}

function sizeStyle(id, axis, mode, value) {
  const n = node(id);
  const p = n.parent ? node(n.parent) : null;
  const flexP = p && isFlex(p) && !isAbsolute(n);
  const row = flexP && !(p.style.flexDirection ?? "row").startsWith("column");
  const main = flexP && (axis === "width") === row;
  const box = localSize(id) ?? worldBox(id) ?? { width: 100, height: 100 };
  const style = {};
  const unfill = main ? { flexGrow: null, flexBasis: null, flex: null } : {};
  if (mode === "fixed") Object.assign(style, unfill, { [axis]: `${Math.max(0, Math.round(value ?? box[axis]))}px` });
  else if (mode === "fit") Object.assign(style, unfill, { [axis]: "fit-content" });
  else if (mode === "fill") {
    const replaced = n.type === "image" || n.type === "video";
    if (main) Object.assign(style, { flexGrow: "1", flexBasis: "0px", [axis]: null });
    else if (flexP) Object.assign(style, { alignSelf: "stretch", [axis]: replaced ? "100%" : null });
    // In a grid: no size of its own, stretched across its cells (replaced elements need 100% to stretch past intrinsic size).
    else if (p && isGrid(p) && !isAbsolute(n)) Object.assign(style, { [axis]: replaced ? "100%" : null, [axis === "width" ? "justifySelf" : "alignSelf"]: stretched(p.style[axis === "width" ? "justifyItems" : "alignItems"]) ? null : "stretch" });
    else style[axis] = "100%";
  } else {
    const pb = p ? localSize(p.id) ?? worldBox(p.id) : null;
    const pct = value ?? (pb ? (box[axis] / Math.max(1, pb[axis])) * 100 : 50);
    Object.assign(style, unfill, { [axis]: `${round(pct, 1)}%` });
  }
  return style;
}

function SizeField({ axis, label }) {
  const list = ids();
  const id = list[0];
  const n = node(id);
  const mode = shared((_, x) => modeOf(x, axis));
  const minK = axis === "width" ? "minWidth" : "minHeight";
  const maxK = axis === "width" ? "maxWidth" : "maxHeight";
  const p = n.parent ? node(n.parent) : null;
  const flexConstrained = p && isFlex(p) && inFlow(B.board, id) && (n.style.flexShrink !== "0" || (Number(n.style.flexGrow) || 0) > 0);
  const gridConstrained = p && isGrid(p) && inFlow(B.board, id);
  const directPx =
    mode === "fixed" &&
    n.type !== "vector" &&
    n.style.display !== "inline" &&
    n.style.boxSizing !== "content-box" &&
    !n.style[minK] &&
    !n.style[maxK] &&
    !flexConstrained &&
    !gridConstrained
      ? pxValue(n.style[axis])
      : undefined;
  const box = mode === "relative" || directPx !== undefined ? null : localSize(id) ?? worldBox(id);
  const shown = mode === "relative" ? parseFloat(n.style[axis]) : directPx !== undefined ? Math.round(directPx) : box ? Math.round(box[axis]) : undefined;
  const modes = n.parent ? SIZE_MODES : SIZE_MODES.filter((m) => m.value === "fixed" || m.value === "fit");
  return html`<div class="bd-size-field">
    <${Num} label=${label} token=${mode === "fixed" ? tokenFor(n, axis) : undefined} value=${mode === "mixed" || (list.length > 1 && mode !== "fixed") ? undefined : shown} placeholder=${mode === "mixed" || list.length > 1 ? "—" : "auto"} unit=${mode === "relative" ? "%" : ""}
      onChange=${(v, live) => v !== undefined && commit(list.map((x) => ({ op: "set", id: x, style: sizeStyle(x, axis, mode === "relative" ? "relative" : "fixed", v) })), { key: `size:${axis}:${list.join()}`, label: "Resize" })} />
    <${Dropdown} value=${mode} placeholder="Mixed" options=${modes} btnClass="dd-btn bd-mode" title="Fixed: a size in px. Fit: as big as what's inside. Fill: as big as the space it's in. Relative: a share of its frame." onChange=${(m) => commit(list.map((x) => ({ op: "set", id: x, style: sizeStyle(x, axis, m) })), { label: "Resize" })} />
  </div>`;
}

// ---------------------------------------------------------------------------------------------
// Scale (the Scale tool, K): the selection by a factor, or to a width or height, with everything in it

/** The point of the selection that stays put, left to right and top to bottom. */
const SCALE_FROM = [[0, 0], [0.5, 0], [1, 0], [0, 0.5], [0.5, 0.5], [1, 0.5], [0, 1], [0.5, 1], [1, 1]];
const FROM_NAMES = ["top left", "top", "top right", "left", "centre", "right", "bottom left", "bottom", "bottom right"];

/** A scrub on one of the fields: shown live from where it started, kept as one step when the pointer lifts. */
let scrubbing = null;
function scaleTo(factor, live) {
  if (!live) {
    scrubbing = null;
    const plan = scalePlan(ids());
    if (!plan.box) return;
    plan.to(factor(plan.box), B.scaleFrom);
    return plan.done();
  }
  if (!scrubbing) {
    const plan = (scrubbing = scalePlan(ids()));
    addEventListener("pointerup", () => scrubbing === plan && ((scrubbing = null), plan.done()), { once: true });
  }
  if (scrubbing.box) scrubbing.to(factor(scrubbing.box), B.scaleFrom);
}

function ScaleSection() {
  const b = useBoard(PANEL_SKIPS);
  const boxes = ids().map(worldBox).filter(Boolean);
  if (!boxes.length) return null;
  const x0 = Math.min(...boxes.map((r) => r.x));
  const y0 = Math.min(...boxes.map((r) => r.y));
  const w = Math.max(...boxes.map((r) => r.x + r.width)) - x0;
  const h = Math.max(...boxes.map((r) => r.y + r.height)) - y0;
  return html`<${Section} title="Scale">
    <div class="grid2">
      <${Num} label="W" title="Scale to this width" value=${Math.round(w)} min=${1} onChange=${(v, live) => v && scaleTo((g) => v / g.width, live)} />
      <${Num} label="H" title="Scale to this height" value=${Math.round(h)} min=${1} onChange=${(v, live) => v && scaleTo((g) => v / g.height, live)} />
    </div>
    <div class="bd-scale-row">
      <${Num} label=${html`<${Icon} n="scale" s=${12} />`} title="Scale by" value=${Math.round((b.scaling ?? 1) * 100)} unit="%" min=${1} onChange=${(v, live) => v && scaleTo(() => v / 100, live)} />
      <div class="bd-scale-from" role="radiogroup" aria-label="Scale from">
        ${SCALE_FROM.map(([x, y], i) => {
          const on = b.scaleFrom[0] === x && b.scaleFrom[1] === y;
          return html`<button key=${i} role="radio" aria-checked=${on} class=${on ? "on" : ""} title=${`Scale from the ${FROM_NAMES[i]}`} onClick=${() => bset({ scaleFrom: [x, y] })}><i></i></button>`;
        })}
      </div>
    </div>
    <p class="bd-note">Handles scale everything inside, type and spacing too. ⌥ scales from the centre.</p>
  <//>`;
}

function rotationOf(n) {
  return parseTransformFull(n.style).rot;
}
const isMatrix = (n) => /\bmatrix\(/i.test(n.style.transform ?? "");

const OVERFLOW_OPTIONS = [
  { value: "visible", label: "Visible" },
  { value: "clip", label: "Clip" },
  { value: "hidden", label: "Hidden" },
  { value: "auto", label: "Auto" },
  { value: "scroll", label: "Scroll" },
];
const POSITION_OPTIONS = [
  { value: "static", label: "Static" },
  { value: "relative", label: "Relative" },
  { value: "absolute", label: "Absolute" },
  { value: "sticky", label: "Sticky" },
  { value: "fixed", label: "Fixed" },
];
const RATIO_PRESETS = [
  { value: "", label: "Custom" },
  { value: "16 / 9", label: "16 : 9" },
  { value: "4 / 3", label: "4 : 3" },
  { value: "1 / 1", label: "1 : 1" },
  { value: "4 / 5", label: "4 : 5" },
  { value: "9 / 16", label: "9 : 16" },
];

/** Compact "+" popover menu in a section header for adding optional CSS property groups. */
function AddPropMenu({ items, title = "Add property", testId }) {
  const ref = useRef();
  const inputRef = useRef();
  const orderRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [activeIdx, setActiveIdx] = useState(0);
  const avail = items.filter((it) => !it.active);

  // Snapshot available item order once on open so Shift-clicking multiple properties never jumps rows.
  if (open && !orderRef.current) {
    orderRef.current = avail.map((it) => it.id);
  }
  if (!open && orderRef.current) orderRef.current = null;

  useEffect(() => {
    if (!open) {
      setQ("");
      setActiveIdx(0);
      return;
    }
    requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true }));
  }, [open]);

  if (!avail.length && !open) return null;
  const byId = new Map(items.map((it) => [it.id, it]));
  const ordered = orderRef.current
    ? orderRef.current.map((id) => byId.get(id)).filter(Boolean)
    : avail;
  const query = q.trim().toLowerCase();
  const shown = query
    ? ordered.filter((it) => `${it.label} ${it.hint ?? ""}`.toLowerCase().includes(query))
    : ordered;
  const showSearch = ordered.length >= 6 || Boolean(q);

  const pick = (it, keepOpen = false) => {
    if (!it || it.active) return;
    it.onAdd();
    if (!keepOpen) setOpen(false);
  };

  const onKey = (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      e.stopPropagation();
      setActiveIdx((i) => Math.min(Math.max(0, shown.length - 1), i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      e.stopPropagation();
      setActiveIdx((i) => Math.max(0, i - 1));
    } else if (e.key === "Enter" && shown[activeIdx]) {
      e.preventDefault();
      e.stopPropagation();
      pick(shown[activeIdx], e.shiftKey);
    }
  };

  return html`<button type="button" ref=${ref} class="icon-btn sm ${open ? "on" : ""}" data-add-prop=${testId} title=${title} onClick=${() => setOpen(!open)}><${Icon} n="plus" s=${14} /></button>
    ${open &&
    html`<${Popover} anchor=${ref.current} onClose=${() => setOpen(false)} width=${224} align="end">
      <div class="bd-prop-menu" role="menu" data-stable-picker="1" onKeyDown=${onKey}>
        ${showSearch &&
        html`<div class="menu-search"><div class="input-wrap"><${Icon} n="search" s=${13} /><input class="input sm" ref=${inputRef} placeholder="Filter properties…" value=${q}
          onInput=${(e) => (setQ(e.target.value), setActiveIdx(0))} /></div></div>`}
        ${shown.map(
          (it, i) => html`<button type="button" key=${it.id} role="menuitem" class="bd-prop-item ${i === activeIdx ? "active" : ""} ${it.active ? "added" : ""}" data-prop-pick=${it.id} aria-disabled=${it.active || undefined} onMouseEnter=${() => setActiveIdx(i)} onClick=${(e) => pick(it, e.shiftKey)}>
            <span>${it.label}</span>${it.active ? html`<span class="bd-prop-chk"><${Icon} n="check" s=${12} w=${2.4} /></span>` : it.hint && html`<small>${it.hint}</small>`}
          </button>`,
        )}
        ${!shown.length && html`<div class="menu-group">No matching properties</div>`}
      </div>
    <//>`}`;
}

/** A size constraint field (min/max width or height): accepts px, %, auto/none, or raw number (→ px). */
function LimitField({ label, title, value, onChange }) {
  const [draft, setDraft] = useState(null);
  const parsed = parseSizeConstraint(value);
  const shown = parsed ? (parsed.raw ?? `${parsed.num}${parsed.unit}`) : "";
  const done = (text) => {
    setDraft(null);
    const t = text.trim();
    if (!t || t === "none" || t === "auto") return onChange(null);
    if (/^-?[\d.]+$/.test(t)) return onChange(`${Math.max(0, Number(t))}px`);
    onChange(t);
  };
  return html`<label class="num bd-css-in" title=${title}>
    <span class="scrub">${label}</span>
    <input value=${draft ?? shown} placeholder="none" spellcheck=${false}
      onInput=${(e) => setDraft(e.target.value)} onBlur=${(e) => draft !== null && done(e.target.value)}
      onKeyDown=${(e) => {
        e.stopPropagation();
        if (e.key === "Enter") e.target.blur();
        if (e.key === "Escape") (setDraft(null), requestAnimationFrame(() => e.target.blur()));
      }} />
  </label>`;
}

/** A margin input that accepts numbers (including negative px) or "auto". */
function MarginField({ label, title, value, onChange }) {
  const [draft, setDraft] = useState(null);
  const shown = value === "auto" ? "auto" : value === undefined ? "" : String(value);
  const done = (text) => {
    setDraft(null);
    const t = text.trim().toLowerCase();
    if (!t) return onChange(0);
    if (t === "auto") return onChange("auto");
    const n = Number(t.replace(/[^\d.+-]/g, ""));
    if (Number.isFinite(n)) onChange(n);
  };
  return html`<label class="num bd-css-in" title=${title}>
    <span class="scrub">${label}</span>
    <input value=${draft ?? shown} placeholder="—" spellcheck=${false}
      onInput=${(e) => setDraft(e.target.value)} onBlur=${(e) => draft !== null && done(e.target.value)}
      onKeyDown=${(e) => {
        e.stopPropagation();
        if (e.key === "Enter") e.target.blur();
        if (e.key === "Escape") (setDraft(null), requestAnimationFrame(() => e.target.blur()));
      }} />
  </label>`;
}

/** Reusable 9-dot focal pad + X%/Y% fields for object-position and background-position. */
function FocalControl({ value, onChange }) {
  const pos = parseFocalPos(value);
  const spots = [0, 50, 100];
  return html`<div class="bd-focal" data-focal-ctl="1">
    <div class="bd-pad bd-focal-pad" role="group" aria-label="Focal point">
      ${spots.map((y) =>
        spots.map((x) => {
          const on = Math.abs(pos.x - x) < 1 && Math.abs(pos.y - y) < 1;
          return html`<button type="button" class=${on ? "on" : ""} title=${`${x}% ${y}%`} onClick=${() => onChange(formatFocalPos(x, y))}><i></i></button>`;
        }),
      )}
    </div>
    <div class="bd-flex-side">
      <${Num} label="X" title="Horizontal position (%)" unit="%" value=${pos.x} min=${-50} max=${150} onChange=${(v) => onChange(formatFocalPos(v ?? 50, pos.y), "fx")} />
      <${Num} label="Y" title="Vertical position (%)" unit="%" value=${pos.y} min=${-50} max=${150} onChange=${(v) => onChange(formatFocalPos(pos.x, v ?? 50), "fy")} />
    </div>
  </div>`;
}

function LayoutSection() {
  const list = ids();
  const n = seen(node(list[0]));
  const selKey = list.join();
  const free = list.every((id) => !inFlow(B.board, id));
  const edges = parsePositionEdges(n.style);
  const ov = parseOverflow(n.style);
  const ovAdvanced = ov.split || ov.x === "auto" || ov.x === "scroll" || ov.y === "auto" || ov.y === "scroll";
  const [ovSplit, toggleOvSplit] = useEach(ovAdvanced, selKey);
  const clipState = shared((m) => {
    const o = parseOverflow(m.style);
    if (o.clipped) return "all";
    if (o.x === "hidden" || o.x === "clip" || o.y === "hidden" || o.y === "clip") return "some";
    return "none";
  });
  const clipChecked = clipState === "all";
  const clipIndeterminate = clipState === "some" || clipState === "mixed";
  const ovCoercedHidden = (ov.x === "visible" && ov.y === "hidden") || (ov.y === "visible" && ov.x === "hidden");
  const ovCoercedScroll = (ov.x === "visible" && (ov.y === "auto" || ov.y === "scroll")) || (ov.y === "visible" && (ov.x === "auto" || ov.x === "scroll"));
  const pos = (axis) => {
    const k = axis === "x" ? "left" : "top";
    return shared((m, id) => {
      const v = px(m.style[k]);
      if (v !== undefined) return v;
      const at = placeOf(id);
      return at ? Math.round(at[k]) : undefined;
    });
  };
  const setPos = (k, v) =>
    commit(
      list.map((id) => ({ op: "set", id, style: { [k]: `${Math.round(v)}px`, ...(node(id).parent && !isAbsolute(node(id)) ? { position: "absolute" } : {}) } })),
      { key: `pos:${k}:${selKey}`, label: "Move" },
    );
  const setEdge = (edge, v) =>
    commit(
      list.map((id) => ({ op: "set", id, style: setPositionEdgeStyle(node(id).style, edge, v) })),
      { key: `edge:${edge}:${selKey}`, label: "Move" },
    );
  const x = pos("x");
  const y = pos("y");
  const rot = shared(rotationOf);
  const flipX = shared((m) => (isMatrix(m) ? parseTransformFull(m.style).sx < 0 : transformOf(m).flipX));
  const flipY = shared((m) => (isMatrix(m) ? parseTransformFull(m.style).sy < 0 : transformOf(m).flipY));
  const showPins = list.length === 1 && edges.hasOppositePins;
  const hoverPin = (side) => ({ onPointerEnter: () => setInspectHover({ id: n.id, kind: "pins", side }), onPointerLeave: clearInspectHover });
  return html`<${Section} title="Layout">
    ${canAlign() && html`<${AlignRow} many=${list.length > 2} />`}
    ${showPins
      ? html`<div class="grid2" data-pos-pins="1" onPointerLeave=${clearInspectHover}>
          <div data-insp-pos="x" ...${hoverPin("left")}><${Num} label="L" title="Left edge offset" value=${edges.px.left} placeholder="auto" onChange=${(v) => setEdge("left", v)} /></div>
          <div data-insp-pos="y" ...${hoverPin("top")}><${Num} label="T" title="Top edge offset" value=${edges.px.top} placeholder="auto" onChange=${(v) => setEdge("top", v)} /></div>
          <div ...${hoverPin("right")}><${Num} label="R" title="Right edge offset" value=${edges.px.right} placeholder="auto" onChange=${(v) => setEdge("right", v)} /></div>
          <div ...${hoverPin("bottom")}><${Num} label="B" title="Bottom edge offset" value=${edges.px.bottom} placeholder="auto" onChange=${(v) => setEdge("bottom", v)} /></div>
        </div>`
      : free &&
        html`<div class="grid2">
          <div data-insp-pos="x" style="display:contents"><${Num} label="X" value=${x === "mixed" ? undefined : x} placeholder=${x === "mixed" ? "—" : "0"} onChange=${(v) => v !== undefined && setPos("left", v)} /></div>
          <div data-insp-pos="y" style="display:contents"><${Num} label="Y" value=${y === "mixed" ? undefined : y} placeholder=${y === "mixed" ? "—" : "0"} onChange=${(v) => v !== undefined && setPos("top", v)} /></div>
        </div>`}
    <div class="grid2">
      <${SizeField} axis="width" label="W" />
      <${SizeField} axis="height" label="H" />
    </div>
    <div class="grid2">
      <${Num} label=${html`<${Icon} n="rotate" s=${12} />`} title="Rotation" value=${rot === "mixed" ? undefined : rot} unit="°" placeholder="—"
        onChange=${(v) =>
          commit(
            list.map((id) => {
              const tf = parseTransformFull(node(id).style);
              return { op: "set", id, style: tf.hasAdvanced || isMatrix(node(id)) ? formatTransformFull({ ...tf, rot: v || 0 }) : { transform: formatTransform({ ...transformOf(node(id)), deg: v || 0 }) } };
            }),
            { key: `rot:${selKey}`, label: "Rotate" },
          )} />
      <div class="bd-xform" role="group" aria-label="Transform">
        <button type="button" data-xform="rotate90" title="Rotate 90° clockwise" onClick=${() => rotateBy90(list)}><${Icon} n="rotate90" s=${16} w=${1.55} /></button>
        <button type="button" class=${flipX === true ? "on" : ""} data-xform="flipH" aria-pressed=${flipX === true} title="Flip horizontal (⇧H)" onClick=${() => flipSelection("x", list)}><${Icon} n="flipH" s=${16} w=${1.55} /></button>
        <button type="button" class=${flipY === true ? "on" : ""} data-xform="flipV" aria-pressed=${flipY === true} title="Flip vertical (⇧V)" onClick=${() => flipSelection("y", list)}><${Icon} n="flipV" s=${16} w=${1.55} /></button>
      </div>
    </div>
    ${n.type === "frame" &&
    html`<div class="bd-ov-row ${ovSplit ? "split" : "clip-check"}" data-overflow-ctl="1">
      ${ovSplit
        ? html`<div class="bd-ov-axis"><span class="lbl">X</span><${Dropdown} value=${ov.x} options=${OVERFLOW_OPTIONS} title="Horizontal overflow (overflow-x)" onChange=${(v) => setStyle(overflowToStyle(v, ov.y))} /></div>
          <div class="bd-ov-axis"><span class="lbl">Y</span><${Dropdown} value=${ov.y} options=${OVERFLOW_OPTIONS} title="Vertical overflow (overflow-y)" onChange=${(v) => setStyle(overflowToStyle(ov.x, v))} /></div>`
        : html`<label class="bd-check"><input type="checkbox" checked=${clipChecked} ref=${(el) => { if (el) el.indeterminate = clipIndeterminate; }}
            onChange=${(e) => setStyle(overflowToStyle(e.target.checked ? "clip" : "visible", e.target.checked ? "clip" : "visible"))} />Clip content</label>`}
      <button class="icon-btn sm ${ovSplit ? "on" : ""}" title=${ovSplit ? "Back to Clip content checkbox" : "More overflow options (scroll, auto, separate X & Y)"} onClick=${toggleOvSplit}><${Icon} n="sides" s=${13} /></button>
    </div>
    ${ovSplit && ovCoercedHidden &&
    html`<div class="bd-ov-note" data-overflow-note="hidden">
      <span>CSS clips both axes for Visible + Hidden.</span>
      <button type="button" onClick=${() => setStyle(overflowToStyle(ov.x, ov.y))}>Use Clip</button>
    </div>`}
    ${ovSplit && ovCoercedScroll &&
    html`<p class="bd-note bd-ov-note" data-overflow-note="scroll">CSS clips both axes when one scrolls. Use Clip to clip a single axis.</p>`}`}
  <//>`;
}

const ALIGNS = [
  ["left", "alignLeftE", "Align left (⌥A)"],
  ["hcenter", "alignHCenter", "Align centres (⌥H)"],
  ["right", "alignRightE", "Align right (⌥D)"],
  ["top", "alignTopE", "Align tops (⌥W)"],
  ["vcenter", "alignVCenter", "Align middles (⌥V)"],
  ["bottom", "alignBottomE", "Align bottoms (⌥S)"],
];
function AlignRow({ many }) {
  return html`<div class="bd-align" role="group" aria-label="Align">
    ${ALIGNS.map(([edge, icon, title]) => html`<button class="icon-btn sm" title=${title} onClick=${() => alignSelection(edge)}><${Icon} n=${icon} s=${15} /></button>`)}
    <span class="sep"></span>
    <button class="icon-btn sm" title="Even gaps across (⌥⇧H)" disabled=${!many} onClick=${() => distributeSelection("x")}><${Icon} n="distH" s=${15} /></button>
    <button class="icon-btn sm" title="Even gaps down (⌥⇧V)" disabled=${!many} onClick=${() => distributeSelection("y")}><${Icon} n="distV" s=${15} /></button>
  </div>`;
}

const ALIGN_SELF_OPTS = [
  { value: "auto", label: "Auto" },
  { value: "flex-start", label: "Start" },
  { value: "center", label: "Center" },
  { value: "flex-end", label: "End" },
  { value: "stretch", label: "Stretch" },
  { value: "baseline", label: "Baseline" },
];

/** Absolute positioning toggle for any non-vector layer (flex, grid, free, or root). */
function ChildSection() {
  const id = ids()[0];
  const n = node(id);
  const abs = isAbsolute(n);
  const p = n.parent ? node(n.parent) : null;
  const inLayout = Boolean(p && (isFlex(p) || isGrid(p)));
  const toggle = (on) => {
    markExplicitAbsolute(id, on);
    if (on) {
      if (!p) return commit([{ op: "set", id, style: { position: "absolute" } }], { label: "Absolute position" });
      const pb = worldBox(n.parent) ?? { x: 0, y: 0 };
      const pel = elOf(n.parent);
      const pcs = pel ? getComputedStyle(pel) : null;
      const bl = pcs ? parseFloat(pcs.borderLeftWidth) || 0 : 0;
      const bt = pcs ? parseFloat(pcs.borderTopWidth) || 0 : 0;
      const me = worldBox(id) ?? { ...pb, width: 100 };
      const sz = localSize(id);
      const at = placeOf(id);
      return commit(
        [
          {
            op: "set",
            id,
            style: {
              position: "absolute",
              left: `${Math.round(inLayout ? me.x - pb.x - bl : at.left)}px`,
              top: `${Math.round(inLayout ? me.y - pb.y - bt : at.top)}px`,
              width: n.style.width ?? `${Math.round(sz?.width ?? me.width)}px`,
            },
          },
          ...(p.style.position ? [] : [{ op: "set", id: n.parent, style: { position: "relative" } }]),
        ],
        { label: "Absolute position" },
      );
    }
    if (!p) return commit([{ op: "set", id, style: { position: null } }], { label: "In the flow" });
    if (inLayout) return commit([{ op: "set", id, style: { position: null, left: null, top: null, right: null, bottom: null, inset: null } }], { label: "In the flow" });
    return commit([{ op: "set", id, style: { position: null } }], { label: "In the flow" });
  };
  const tip = !p
    ? abs
      ? "Keeps position: absolute even when moved into a flex or grid frame"
      : "Pin as position: absolute so moving it into a flex or grid frame keeps its exact placement"
    : inLayout
      ? abs
        ? "Placed by X and Y, over its frame's layout"
        : "Placed by its frame's layout; tick to place it by hand"
      : abs
        ? "Placed by X and Y (keeps position: absolute when moved into a flex frame)"
        : "Unticked: joins flow if moved into a flex frame";
  return html`<label class="bd-check" title=${tip}><input type="checkbox" checked=${abs} onChange=${(e) => toggle(e.target.checked)} />Absolute position</label>`;
}

// ---------------------------------------------------------------------------------------------
// Flex

const ALIGN = ["flex-start", "center", "flex-end"];
/** The token each side's padding comes from, if one does. */
const padTokens = (n) => ["Top", "Right", "Bottom", "Left"].map((s, i) => tokenFor(n, `padding${s}`, i % 2 ? "paddingInline" : "paddingBlock", "padding"));
const alignIndex = (v) => (/center$/.test(v) ? 1 : /end$|^right$/.test(v) ? 2 : 0);

/** Four sides of a padding (or radius) from its shorthand and longhands. */
function sides(style, base, keys) {
  const parts = (style[base] ?? "").trim().split(/\s+/).filter(Boolean).map((v) => round(px(v) ?? 0, 2));
  const [t = 0, r = t, b = t, l = r] = parts;
  const out = [t, r, b, l];
  keys.forEach((k, i) => {
    if (style[k] !== undefined) out[i] = round(px(style[k]) ?? 0, 2);
  });
  return out;
}
function padStyle([t, r, b, l]) {
  const v = t === b && r === l ? (t === r ? `${t}px` : `${t}px ${r}px`) : `${t}px ${r}px ${b}px ${l}px`;
  return { padding: t || r || b || l ? v : null, paddingTop: null, paddingRight: null, paddingBottom: null, paddingLeft: null };
}

/**
 * Whether a box's sides (or corners) show one field each: as the person last picked, or, until they
 * pick, whenever the sides differ (so the real values show, not a "—"). A new selection starts over.
 */
function useEach(uneven, key) {
  const [pick, setPick] = useState(null);
  useEffect(() => setPick(null), [key]);
  const each = pick ?? uneven;
  return [each, () => setPick(!each)];
}
const unevenSides = (v) => v[0] !== v[2] || v[1] !== v[3];

function FlexSection() {
  const list = ids();
  const n = seen(node(list[0]));
  const padToken = padTokens(n);
  const gapToken = tokenFor(n, "gap", "rowGap", "columnGap");
  const padNow = sides(n.style, "padding", PAD_KEYS);
  const [four, toggleFour] = useEach(unevenSides(padNow), list.join());
  const flex = isFlex(n);
  const grid = n.style.display === "grid";
  const set = (style, key) => setStyle(style, key, list);
  const hoverPad = (side) => ({ onPointerEnter: () => list.length === 1 && setInspectHover({ id: n.id, kind: "padding", side }), onPointerLeave: clearInspectHover });
  const padSides = ["top", "right", "bottom", "left"];
  const padRow = html`<div class="bd-pads ${four ? "four" : ""}" onPointerLeave=${clearInspectHover}>
    ${four
      ? ["Top", "Right", "Bottom", "Left"].map((s, i) => html`<div class="bd-hwrap" ...${hoverPad(padSides[i])}><${Num} label=${s[0]} title=${`${s} padding`} token=${padToken[i]} digits=${2} value=${padNow[i]} min=${0} onChange=${(v) => set(padStyle(padNow.map((x, j) => (j === i ? v ?? 0 : x))), `pad${i}`)} /></div>`)
      : html`<div class="bd-hwrap" ...${hoverPad("x")}><${Num} label=${html`<${Icon} n="padX" s=${13} />`} title="Padding left and right" token=${padToken[1]} digits=${2} value=${padNow[1] === padNow[3] ? padNow[1] : undefined} placeholder="—" min=${0} onChange=${(v) => set(padStyle([padNow[0], v ?? 0, padNow[2], v ?? 0]), "padx")} /></div>
        <div class="bd-hwrap" ...${hoverPad("y")}><${Num} label=${html`<${Icon} n="padY" s=${13} />`} title="Padding top and bottom" token=${padToken[0]} digits=${2} value=${padNow[0] === padNow[2] ? padNow[0] : undefined} placeholder="—" min=${0} onChange=${(v) => set(padStyle([v ?? 0, padNow[1], v ?? 0, padNow[3]]), "pady")} /></div>`}
    <button class="icon-btn sm ${four ? "on" : ""}" title="Each side" onClick=${toggleFour}><${Icon} n="sides" s=${14} /></button>
  </div>`;
  if (!flex) {
    const hasPad = padNow.some((v) => v > 0);
    return html`<${Section} title="Auto layout" right=${!grid && html`<button class="icon-btn sm" title="Add flex (⇧A): lay its layers out in a row or column" onClick=${() => list.forEach((id) => setFlex(id, true))}><${Icon} n="plus" s=${14} /></button>`}>
      <${LayoutKind} list=${list} />
      ${!grid && hasPad && html`<div class="bd-sub">Padding</div>${padRow}`}
      <p class="bd-note">${grid ? "Laid out as a CSS grid: edit it under CSS." : "Its layers sit where you put them. Flex lays them out in a row or a column; a grid in rows and columns."}</p>
    <//>`;
  }
  const dir = n.style.flexDirection ?? "row";
  const column = dir.startsWith("column");
  const reversed = dir.endsWith("-reverse");
  const justify = n.style.justifyContent ?? "flex-start";
  const items = n.style.alignItems ?? "stretch";
  const spread = /space-/.test(justify);
  const g = parseGaps(n.style);
  const splitGap = n.style.flexWrap === "wrap" || g.split;
  const cell = (r, c) => {
    const main = column ? r : c;
    const cross = column ? c : r;
    return { justifyContent: spread ? justify : ALIGN[main], alignItems: ALIGN[cross] };
  };
  const onCell = (r, c) => {
    const m = column ? alignIndex(justify) : alignIndex(items);
    const k = column ? alignIndex(items) : alignIndex(justify);
    return !spread ? m === r && k === c : column ? alignIndex(items) === c : alignIndex(items) === r;
  };
  const setDir = (base, rev) => set({ flexDirection: rev ? `${base}-reverse` : base === "row" ? null : "column" });
  return html`<${Section} title="Auto layout" right=${html`<button class="icon-btn sm" title="Remove flex (⌥⇧A): keep each layer where it is" onClick=${() => list.forEach((id) => setFlex(id, false))}><${Icon} n="minus" s=${14} /></button>`}>
    <${LayoutKind} list=${list} />
    <div class="bd-flex">
      <div class="bd-pad" role="group" aria-label="Alignment">
        ${[0, 1, 2].map((r) => [0, 1, 2].map((c) => html`<button class=${onCell(r, c) ? "on" : ""} title="Align" onClick=${() => set(cell(r, c))}><i></i></button>`))}
      </div>
      <div class="bd-flex-side">
        <${Seg} value=${column ? "column" : "row"} options=${[{ value: "column", icon: "flexCol", label: "", title: "Column" }, { value: "row", icon: "flexRow", label: "", title: "Row" }]} onChange=${(v) => setDir(v, reversed)} />
        ${splitGap
          ? html`<div class="bd-gap-pair" data-split-gap="1">
              <${Num} label=${html`<${Icon} n="gapCols" s=${12} />`} title="Column gap (column-gap)" token=${gapToken} digits=${2} value=${g.col} min=${0} onChange=${(v) => set(gapsToStyle(g.row, v ?? 0), "cgap")} />
              <${Num} label=${html`<${Icon} n="gapRows" s=${12} />`} title="Row gap (row-gap)" token=${gapToken} digits=${2} value=${g.row} min=${0} onChange=${(v) => set(gapsToStyle(v ?? 0, g.col), "rgap")} />
            </div>`
          : html`<${Num} label=${html`<${Icon} n=${column ? "gapRows" : "gapCols"} s=${13} />`} title="Gap" token=${gapToken} digits=${2} value=${column ? g.row : g.col} min=${0} onChange=${(v) => set(gapsToStyle(v ?? 0, v ?? 0), "gap")} />`}
      </div>
    </div>
    <div class="bd-flex-opts">
      <label class="bd-check"><input type="checkbox" checked=${spread} onChange=${(e) => set({ justifyContent: e.target.checked ? "space-between" : null })} />Spread out</label>
      <label class="bd-check"><input type="checkbox" checked=${n.style.flexWrap === "wrap"} onChange=${(e) => set({ flexWrap: e.target.checked ? "wrap" : null })} />Wrap</label>
    </div>
    ${padRow}
  <//>`;
}

// ---------------------------------------------------------------------------------------------
// Look: opacity, blend, corners

const BLENDS = ["normal", "multiply", "screen", "overlay", "darken", "lighten", "color-dodge", "color-burn", "hard-light", "soft-light", "difference", "exclusion", "hue", "saturation", "color", "luminosity", "plus-lighter"].map((v) => ({ value: v, label: v === "normal" ? "Normal" : v.replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase()) }));

const opacityOf = (v) => (v === undefined ? 1 : /%\s*$/.test(v) ? parseFloat(v) / 100 : Number(v));
function LookSection() {
  const list = ids();
  const n = seen(node(list[0]));
  const radToken = tokenFor(n, "borderRadius", ...RADIUS_KEYS);
  const rad = parseRadii(n.style);
  const [four, toggleFour] = useEach(!rad.uniform, list.join());
  const opacity = shared((m) => opacityOf(m.style.opacity));
  const blend = shared((m) => m.style.mixBlendMode ?? "normal");
  const smooth = shared((m) => parseCornerSmoothing(m.style).smoothing);
  const r = rad.values;
  const u = rad.unit;
  const hasRadius = r.some((v) => v > 0);
  const setRad = (vals, unit = u, key = "radius") => setStyle(radiiToStyle(vals, unit), key);
  const setSmooth = (pct, key = "corner-smooth") => {
    const p = Math.max(0, Math.min(100, Math.round(pct ?? 0)));
    const needRadius = p > 0 && !hasRadius && list.every((id) => parseRadii(seen(node(id)).style).values.every((v) => v <= 0));
    setStyle({ ...cornerSmoothingToStyle(p), ...(needRadius ? { borderRadius: "16px" } : {}) }, key);
  };
  const smoothMode = smooth === "mixed" || smooth === null ? null : smooth > 0 ? "squircle" : "round";
  return html`<${Section} title="Appearance">
    <div class="grid2">
      <${Num} label=${html`<${Icon} n="eye" s=${12} />`} title="Opacity" unit="%" token=${tokenFor(n, "opacity")} value=${opacity === "mixed" ? undefined : Math.round(opacity * 100)} placeholder="—" min=${0} max=${100}
        onChange=${(v) => v !== undefined && setStyle({ opacity: v >= 100 ? null : String(round(v / 100, 3)) }, "opacity")} />
      <${Dropdown} value=${blend === "mixed" ? null : blend} placeholder="Mixed" options=${BLENDS} onChange=${(v) => setStyle({ mixBlendMode: v === "normal" ? null : v })} />
    </div>
    ${n.type !== "text" &&
    html`<div class="bd-radius ${four ? "four" : ""}">
      ${four
        ? r.map((x, i) => html`<${Num} label=${["↖", "↗", "↘", "↙"][i]} title="Corner radius" token=${radToken} digits=${2} unit=${u === "%" ? "%" : ""} value=${x} min=${0} max=${u === "%" ? 100 : Infinity} onChange=${(v) => setRad(r.map((y, j) => (j === i ? v ?? 0 : y)), u, `r${i}`)} />`)
        : html`<${Num} label=${html`<${Icon} n="radius" s=${12} />`} title="Corner radius" token=${radToken} digits=${2} unit=${u === "%" ? "%" : ""} value=${rad.uniform ? r[0] : undefined} placeholder="—" min=${0} max=${u === "%" ? 100 : Infinity} onChange=${(v) => setRad([v ?? 0, v ?? 0, v ?? 0, v ?? 0], u, "radius")} />
          <${Seg} class="bd-rad-unit" value=${u} options=${[{ value: "px", label: "px", title: "Radius in pixels" }, { value: "%", label: "%", title: "Radius as percent (e.g. 50% circle)" }]} onChange=${(nextU) => nextU !== u && setRad(r.some((v) => v > 0) ? r.map((v) => (nextU === "%" ? Math.min(50, v) : v)) : [nextU === "%" ? 50 : 8, nextU === "%" ? 50 : 8, nextU === "%" ? 50 : 8, nextU === "%" ? 50 : 8], nextU, "rad-u")} />`}
      <button class="icon-btn sm ${four ? "on" : ""}" title="Each corner" onClick=${toggleFour}><${Icon} n="corners" s=${14} /></button>
    </div>
    <div class="bd-smooth" data-corner-smooth="1">
      <${Seg} value=${smoothMode} options=${[
        { value: "round", label: "Round", title: "Standard circular corners" },
        { value: "squircle", label: "Squircle", title: "Smooth continuous corners (60% iOS squircle)" },
      ]} onChange=${(v) => setSmooth(v === "squircle" ? (typeof smooth === "number" && smooth > 0 ? smooth : 60) : 0, "corner-shape")} />
    </div>
    ${smoothMode === "squircle" &&
    html`<div class="row bd-smooth-slider" data-corner-smooth-slider="1">
      <label title="Corner smoothing (60% is iOS squircle, 100% is maximum)">Smoothing</label>
      <${Slider} value=${typeof smooth === "number" ? smooth : 60} min=${0} max=${100} step=${1} reset=${60} format=${(v) => `${Math.round(v)}%`} onChange=${(v) => v !== undefined && setSmooth(v, "corner-smooth")} />
    </div>`}`}
  <//>`;
}

// ---------------------------------------------------------------------------------------------
// Mask, as Figma has it: a layer used as a mask shows the layers above it in its frame only where it
// is, by its alpha, its outline (vector) or its brightness (luminance).

const MASK_KINDS = [
  { value: "alpha", label: "Alpha", title: "By its opacity: see-through parts of it (a gradient to transparent, a picture's clear parts) hide what's under them" },
  { value: "vector", label: "Vector", title: "By its outline: everything inside its shape shows, however see-through it's painted" },
  { value: "luminance", label: "Luminance", title: "By its brightness: white shows, black hides, greys show in part" },
];

function MaskSection() {
  const list = ids();
  const n = node(list[0]);
  if (list.length > 1) {
    if (!list.every((id) => node(id).parent === n.parent)) return null;
    return html`<${Section} title="Mask" right=${html`<button class="icon-btn sm" data-mask-add title="Mask with selection (⌃⌘M): the layer at the back masks the rest" onClick=${() => maskSelection()}><${Icon} n="plus" s=${14} /></button>`} />`;
  }
  if (!n.parent) return null;
  if (n.mask) {
    const shows = maskedBy(B.board, n.id);
    const count = `${shows.length} layer${shows.length === 1 ? "" : "s"}`;
    const flowing = inFlow(B.board, n.id);
    return html`<${Section} title="Mask" right=${html`
        <button class="icon-btn sm" data-mask-eye title=${n.hidden ? "Turn the mask on" : "Turn the mask off: what it masks shows whole"} onClick=${() => commit([{ op: "set", id: n.id, hidden: n.hidden ? null : true }], { label: n.hidden ? "Mask on" : "Mask off" })}><${Icon} n=${n.hidden ? "eyeOff" : "eye"} s=${14} /></button>
        <button class="icon-btn sm" data-mask-remove title="Remove mask (⌃⌘M): what it hid shows again" onClick=${() => removeMask(n.id)}><${Icon} n="minus" s=${14} /></button>`}>
      <div class="bd-mask-kind"><${Seg} value=${n.mask} options=${MASK_KINDS} onChange=${(v) => setMaskType(n.id, v)} /></div>
      <div class="bd-mask-what">
        <span>${n.hidden ? `Off: the ${count} above it show whole.` : shows.length ? `Shows the ${count} above it only where it is.` : "Nothing above it to mask yet: put layers above it in its frame."}</span>
        ${shows.length > 0 && html`<button class="btn sm ghost" onClick=${() => select(shows)}>Select</button>`}
      </div>
      ${flowing && html`<p class="bd-note">It's placed by its frame's layout, so the mask can't tell where it is. Tick Absolute position, or put it in a mask group (⌃⌘M on it and its layers).</p>`}
    <//>`;
  }
  const by = maskOf(B.board, n.id);
  return html`<${Section} title="Mask" right=${html`<button class="icon-btn sm" data-mask-add title="Use as mask (⌃⌘M): it shows the layers above it in its frame only where it is" onClick=${() => useAsMask(n.id)}><${Icon} n="plus" s=${14} /></button>`}>
    ${by && html`<div class="bd-mask-what by"><${Icon} n="mask" s=${14} /><span>Masked by <b>${node(by)?.name}</b>${node(by)?.hidden ? " (off)" : ""}</span><button class="btn sm ghost" onClick=${() => select(by)}>Select mask</button></div>`}
  <//>`;
}

// ---------------------------------------------------------------------------------------------
// Fill, border, shadow

// Fills are the CSS background's layers, top first (board-fills.js takes them apart): a solid colour
// (the bottom one is the background-color; any above it are a one-colour gradient), a linear, radial or
// conic gradient, a picture, or a token that holds some of those. Anything else stays as CSS.

const FILL_KINDS = [
  { value: "solid", label: "Solid" },
  { value: "linear", label: "Linear" },
  { value: "radial", label: "Radial" },
  { value: "conic", label: "Conic" },
  { value: "image", label: "Image" },
];

/** A fill turned into another kind, keeping its colours. */
function asKind(f, kind) {
  const colors = f.kind === "solid" ? [f.color, "transparent"] : f.stops ? f.stops.map((x) => x.color) : ["#ffffff", "#000000"];
  if (kind === "solid") return { kind, color: f.kind === "solid" ? f.color : colors[0] };
  if (kind === "image") return { kind, url: f.url ?? "", size: "cover" };
  const tile = f.kind !== "image" && f.kind !== "solid" ? { size: f.size, pos: f.pos, repeat: f.repeat } : {};
  // From a solid colour: that colour fading out (a token's can't take an alpha, so it fades to transparent).
  const fade = (c) => (/^#[0-9a-f]{6}$/i.test(c) ? `${c}00` : "transparent");
  const stops = f.stops ?? [{ color: colors[0], pos: 0 }, { color: colors[1] === "transparent" && f.kind === "solid" ? fade(colors[0]) : colors[1], pos: 100 }];
  return { kind, angle: kind === "conic" ? 0 : f.angle ?? 180, x: f.x ?? 50, y: f.y ?? 50, shape: f.shape ?? "circle", stops, ...tile };
}
/** A changed fill: no longer as it was written, unless only where it sits changed. */
const changeFill = (f, patch) => ({ ...f, ...(Object.keys(patch).every((k) => ["size", "pos", "repeat"].includes(k)) && f.kind !== "image" ? {} : { raw: undefined }), ...("angle" in patch ? { to: undefined } : {}), ...patch });

// Each fill, shadow and filter is one short row; its details open in a popover.

// The squares behind a see-through colour, in the theme's greys (styles.css).
const CHECK = "var(--check-sm)";

/** A row that opens its editor in a popover: a swatch, a summary, and a remove button. */
function PopRow({ swatch, label, sub, onRemove, children, width = 264, removeTitle = "Remove", title = "Edit", data }) {
  const ref = useRef();
  const [open, setOpen] = useState(false);
  return html`<div class="bd-prow ${open ? "open" : ""}" ...${data}>
    <button class="bd-prow-main" ref=${ref} onClick=${() => setOpen(!open)} title=${title}>
      ${swatch !== undefined && html`<span class="bd-swatch" style=${{ background: swatch ? `${swatch}, ${CHECK}` : CHECK }}></span>`}
      <span class="lbl">${label}</span>
      ${sub && html`<span class="sub">${sub}</span>`}
    </button>
    <button class="icon-btn sm" title=${removeTitle} onClick=${onRemove}><${Icon} n="minus" s=${14} /></button>
    ${open && html`<${Popover} anchor=${ref.current} onClose=${() => setOpen(false)} width=${width} align="end"><div class="bd-pop-edit">${children}</div><//>`}
  </div>`;
}

const solidSwatch = (c) => `linear-gradient(${c}, ${c})`;
const kindName = (f) => `${f.repeating ? "Repeating " : ""}${f.kind}`.replace(/^./, (c) => c.toUpperCase());
const count = (n, one) => `${n} ${one}${n === 1 ? "" : "s"}`;
const fillLabel = (f) =>
  f.kind === "solid" ? tokenTag(splitAlpha(f.color, scope()).color) ?? splitAlpha(f.color, scope()).color : f.kind === "token" ? html`<span class="cb-token">${f.token.slice(2)}</span>` : f.kind === "image" ? (f.url ?? "").split("/").pop() || "Picture" : f.kind === "css" ? f.name ?? "CSS" : kindName(f);
/** What a token's fills are: "4 gradients", "Picture". */
const tokenHolds = (layers) => (layers.every((l) => l.kind === "image") ? (layers.length === 1 ? "Picture" : count(layers.length, "picture")) : layers.length === 1 ? (layers[0].kind === "css" ? layers[0].name ?? "CSS" : kindName(layers[0])) : layers.some((l) => l.kind === "image") ? count(layers.length, "layer") : count(layers.length, "gradient"));
/** How strong a see-through colour is, for a row: "40%", or nothing for one in full. */
const strength = (c) => {
  const { alpha } = splitAlpha(c, scope());
  return alpha < 1 ? percent(alpha) : "";
};
const fillSub = (f) =>
  f.kind === "solid" ? strength(f.color) : f.kind === "token" ? tokenHolds(f.layers) : f.kind === "image" ? { cover: "Fill", contain: "Fit", auto: "Tile" }[f.size ?? "cover"] ?? "Tile" : f.kind !== "solid" && !covers(f) ? "Tile" : f.kind === "linear" ? `${round(f.angle, 1)}°` : f.kind === "css" ? (f.name ? "CSS" : "") : f.stops ? `${f.stops.length} colours` : "";

/**
 * A row's popover for a value that comes whole from a token (a background of gradients, a shadow): what
 * it draws, the token's own value to change everywhere, and a way to give this layer its own copy.
 */
function FromToken({ token, swatch, box, onDetach, children }) {
  const id = ids()[0];
  const owner = variableOwner(B.board, id, token);
  const value = owner ? node(owner).style[token] : B.board.tokens.find((t) => t.name === token)?.value ?? "";
  const uses = tokenUses(B.board).get(token)?.length ?? 1;
  const [draft, setDraft] = useState(null);
  const save = () => {
    const v = (draft ?? "").trim();
    setDraft(null);
    if (!v || v === value) return;
    commit([owner ? { op: "set", id: owner, style: { [token]: v } } : { op: "token", name: token, value: v }], { label: "Token" });
  };
  return html`<div class="bd-from-token" data-from-token=${token}>
    ${box ?? html`<div class="bd-token-draws" style=${{ background: `${swatch}, ${CHECK}` }}></div>`}
    <div class="bd-token-says"><span class="cb-token">${token.slice(2)}</span><span>${owner ? (owner === id ? "Set on this layer" : `Set on ${node(owner).name}`) : "Board token"}, ${uses === 1 ? "used once" : `used ${uses}×`}</span></div>
    <textarea class="textarea bd-mono" rows="4" spellcheck=${false} aria-label=${`Value of ${token}`} title="Changes every layer that uses the token" value=${draft ?? value} onInput=${(e) => setDraft(e.target.value)} onKeyDown=${(e) => (e.stopPropagation(), e.key === "Enter" && (e.metaKey || e.ctrlKey) && e.target.blur())} onBlur=${() => draft !== null && save()}></textarea>
    ${children}
    <button class="btn sm" data-detach-token title="Copy the token's value onto this layer, to change here without changing the token" onClick=${onDetach}>Detach from token</button>
  </div>`;
}

/**
 * A layer's fills, top first. A frame's shader is drawn over its CSS fills (and behind its layers),
 * so it's the top row; the shader button chooses one.
 */
function FillSection() {
  const list = ids();
  const n = node(list[0]);
  const vars = scopeOf(B.board, n.id);
  const fills = fillsOf(n.style, vars);
  const put = (next, key) => setStyle(fillsStyle(next), key);
  const add = () => put([fills.length ? { kind: "linear", angle: 180, stops: [{ color: "rgba(0,0,0,0)", pos: 0 }, { color: "rgba(0,0,0,0.4)", pos: 100 }] } : { kind: "solid", color: "#ffffff" }, ...fills]);
  // A shader is one frame's at a time.
  const shaders = list.length === 1 && n.type === "frame";
  const shaderBtn = useRef();
  const [choosing, setChoosing] = useState(null);
  const right = html`<div class="bd-fill-btns">
    ${shaders && html`<button class="icon-btn sm ${n.shader ? "on" : ""}" ref=${shaderBtn} data-shader-add aria-pressed=${Boolean(n.shader)} title=${n.shader ? "Choose another shader" : "Add a shader: live graphics drawn by the GPU, behind the frame's layers"} onClick=${() => setChoosing(choosing ? null : shaderBtn.current)}><${Icon} n="shader" s=${14} /></button>`}
    <button class="icon-btn sm" title=${fills.length ? "Add a fill on top" : "Add a fill"} onClick=${add}><${Icon} n="plus" s=${14} /></button>
  </div>`;
  return html`<${Section} title="Fill" right=${right}>
    ${shaders && n.shader && html`<${ShaderFill} id=${n.id} Color=${BoardColor} commit=${commit} onChoose=${(el) => setChoosing(choosing ? null : el)} />`}
    ${shaders && choosing && html`<${ShaderChooser} id=${n.id} anchor=${choosing} commit=${commit} onClose=${() => setChoosing(null)} />`}
    ${fills.map((f, i) => {
      const set = (patch, key) => put(fills.map((x, j) => (j === i ? changeFill(x, patch) : x)), key && `fill${i}:${key}`);
      // Swatches are drawn through the board's tokens, as the canvas draws the fill.
      const swatch = fillSwatch(f, vars, srcUrl);
      return html`<${PopRow} key=${i} swatch=${swatch} label=${fillLabel(f)} sub=${fillSub(f)} removeTitle="Remove this fill" onRemove=${() => put(fills.filter((_, j) => j !== i))}>
        ${f.kind === "token"
          ? html`<${FromToken} token=${f.token} swatch=${swatch} onDetach=${() => put(fills.flatMap((x, j) => (j === i ? detachFill(x) : [x])))} />`
          : f.kind === "css"
            ? html`<textarea class="textarea bd-mono" rows="3" onKeyDown=${(e) => e.stopPropagation()} onChange=${(e) => set({ css: e.target.value.trim() })}>${f.css}</textarea>`
            : html`<${Seg} value=${f.kind} options=${FILL_KINDS} onChange=${(kind) => put(fills.map((x, j) => (j === i ? asKind(x, kind) : x)))} />
              ${f.kind === "solid" && html`<${BoardPicker} value=${f.color} onChange=${(c) => c && set({ color: c }, "c")} />`}
              ${f.stops && html`<${Gradient} f=${f} set=${set} />`}
              ${f.kind === "image" && html`<${ImageFill} f=${f} set=${set} targetId=${n.id} />`}`}
        ${f.kind !== "token" && f.kind !== "image" && !covers(f) && html`<${TileFields} f=${f} set=${set} />`}
      <//>`;
    })}
  <//>`;
}

const BG_REPEATS = [
  { value: "no-repeat", label: "No repeat" },
  { value: "repeat", label: "Tile" },
  { value: "repeat-x", label: "Repeat X" },
  { value: "repeat-y", label: "Repeat Y" },
];
/** A gradient drawn at its own size (a dot grid, a hairline): how big it is, where, and whether it repeats. */
function TileFields({ f, set }) {
  const repeats = BG_REPEATS.some((o) => o.value === f.repeat) ? BG_REPEATS : [...BG_REPEATS, { value: f.repeat, label: f.repeat }];
  return html`<div class="bd-sub">Tile</div>
    <div class="grid2">
      <${CssInput} label="Size" title="How big one tile is (background-size): across, then down" value=${f.size} prop="backgroundSize" hint="Try 24px 24px, 50% 1px or auto." onChange=${(v) => set({ size: v || "auto" })} />
      <${CssInput} label="At" title="Where the tiles start (background-position)" value=${f.pos} prop="backgroundPosition" hint="Try 0 0, center or 12px 50%." onChange=${(v) => set({ pos: v || "0% 0%" })} />
    </div>
    <${Dropdown} value=${f.repeat} options=${repeats} title="Whether it repeats (background-repeat)" onChange=${(v) => set({ repeat: v })} />`;
}

const EXTENTS = [
  { value: "farthest-corner", label: "To the far corner" },
  { value: "farthest-side", label: "To the far side" },
  { value: "closest-side", label: "To the near side" },
  { value: "closest-corner", label: "To the near corner" },
  { value: "size", label: "Its own size" },
];
/** How far a radial gradient reaches: to an edge of its layer, or a size of its own. */
function RadialSize({ f, set }) {
  const own = f.shape === "circle" ? f.r !== undefined : f.w !== undefined;
  const reach = (v) => {
    const clear = { extent: undefined, w: undefined, h: undefined, r: undefined };
    if (v !== "size") return set({ ...clear, extent: v === "farthest-corner" ? undefined : v });
    set(f.shape === "circle" ? { ...clear, r: 200 } : { ...clear, w: 50, h: 50 });
  };
  return html`<${Dropdown} value=${own ? "size" : f.extent ?? "farthest-corner"} options=${EXTENTS} title="How far the gradient reaches" onChange=${reach} />
    ${own &&
    html`<div class="grid2">
      ${f.shape === "circle"
        ? html`<${Num} label="R" title="Radius" unit="px" value=${f.r} min=${0} onChange=${(v) => set({ r: v ?? 0 }, "r")} />`
        : html`<${Num} label="W" title="How far it reaches across, of the layer's width" unit="%" digits=${1} value=${f.w} min=${0} onChange=${(v) => set({ w: v ?? 0, h: f.h ?? f.w }, "w")} />
            <${Num} label="H" title="How far it reaches down, of the layer's height" unit="%" digits=${1} value=${f.h ?? f.w} min=${0} onChange=${(v) => set({ h: v ?? 0 }, "h")} />`}
    </div>`}`;
}

// How near a press has to be to a colour on the bar to mean that colour, not a new one (px).
const STOP_REACH = 12;

/**
 * A gradient's colours. The bar shows where they sit: press one (or just beside it) to edit it, drag
 * it along, press an empty part to add one there. The list says the same in words, and the picker
 * under it changes whichever is chosen.
 */
function Gradient({ f, set }) {
  const [active, setActive] = useState(0);
  const bar = useRef();
  if (!f.stops?.length) return null;
  const vars = scope();
  const stops = placeStops(f.stops);
  const cur = Math.max(0, Math.min(active, stops.length - 1));
  const put = (next, key) => set({ stops: next }, key);
  const setStop = (i, patch, key) => put(stops.map((x, j) => (j === i ? { ...x, ...patch } : x)), `s${i}${key}`);
  /** Put one of `list` at `pos`, in order with the others, and keep it the one being edited. */
  const moveStop = (list, i, pos, key) => {
    const rest = list.filter((_, j) => j !== i);
    // Dragged onto another one, it stays on the side it came from.
    const before = rest.filter((x, j) => x.pos < pos || (x.pos === pos && j < i)).length;
    put([...rest.slice(0, before), { ...list[i], pos }, ...rest.slice(before)], key);
    setActive(before);
    return before;
  };
  const removeStop = (i) => {
    if (stops.length <= 2) return;
    put(stops.filter((_, j) => j !== i));
    setActive(Math.max(0, i < cur || i === stops.length - 1 ? cur - 1 : cur));
  };
  const addStop = (pos) => {
    const i = stops.filter((x) => x.pos <= pos).length;
    const next = [...stops.slice(0, i), { color: colorAt(stops, pos, vars, f.space), pos }, ...stops.slice(i)];
    put(next);
    setActive(i);
    return [next, i];
  };
  // The list's own +: halfway along the widest gap, where there's room to see it.
  const addInGap = () => {
    let best = 1;
    for (let i = 2; i < stops.length; i++) if (stops[i].pos - stops[i - 1].pos > stops[best].pos - stops[best - 1].pos) best = i;
    addStop(Math.round((stops[best].pos + stops[best - 1].pos) / 2));
  };
  const press = (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const r = bar.current.getBoundingClientRect();
    const posAt = (x) => Math.round(clamp(((x - r.left) / r.width) * 100, 0, 100));
    const away = stops.map((x) => Math.abs(r.left + (clamp(x.pos, 0, 100) / 100) * r.width - e.clientX));
    const near = Math.min(...away);
    // Two in the same place: the one already chosen, or the last, which is drawn on top.
    let i = away[cur] === near ? cur : away.lastIndexOf(near);
    let list = stops;
    if (near > STOP_REACH) [list, i] = addStop(posAt(e.clientX));
    else setActive(i);
    const before = stops;
    const from = e.clientX;
    const start = list[i].pos;
    let moved = false;
    let at = i;
    let lastPos = start;
    const focus = () => requestAnimationFrame(() => bar.current?.querySelector(`[data-stop="${at}"]`)?.focus());
    const emit = perFrame((cx) => {
      const nextPos = clamp(start + Math.round(((cx - from) / (r.width || 1)) * 100), 0, 100);
      if (nextPos === lastPos) return;
      lastPos = nextPos;
      at = moveStop(list, i, nextPos, "drag");
    });
    followDrag({
      move: (ev) => {
        // A press that wobbles is still a press.
        if (!moved && Math.abs(ev.clientX - from) < 3) return;
        moved = true;
        emit(ev.clientX);
      },
      done: () => {
        emit.flush();
        focus();
      },
      cancel: () => {
        emit.cancel();
        if (moved || list !== before) put(before, "drag");
        setActive(Math.min(i, before.length - 1));
      },
    });
  };
  const keys = (e) => {
    const step = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key];
    if (step) {
      const at = moveStop(stops, cur, clamp(stops[cur].pos + step * (e.shiftKey ? 10 : 1), 0, 100), "keys");
      requestAnimationFrame(() => bar.current?.querySelector(`[data-stop="${at}"]`)?.focus());
    } else if (e.key === "Delete" || e.key === "Backspace") removeStop(cur);
    else return;
    // Not the layer's: Delete here takes out a colour, not the layer.
    e.preventDefault();
    e.stopPropagation();
  };
  return html`<div class="bd-grad">
    <div class="bd-grad-bar" ref=${bar} style=${{ background: `linear-gradient(90deg${f.space ? ` ${f.space}` : ""}, ${stops.map((x) => `${paint(x.color)} ${x.pos}%`).join(", ")}), ${CHECK}` }} onPointerDown=${press} onKeyDown=${keys} title="Click an empty part to add a colour there">
      ${stops.map((x, i) => html`<button type="button" class=${i === cur ? "on" : ""} data-stop=${i} aria-pressed=${i === cur} aria-label=${`Colour ${i + 1} of ${stops.length}, at ${round(x.pos, 1)}%`} title="Click to edit this colour, drag to move it" style=${{ left: `${clamp(x.pos, 0, 100)}%`, "--stop": paint(x.color) }} onFocus=${() => i !== cur && setActive(i)}></button>`)}
    </div>
    ${f.kind === "radial"
      ? html`<${Seg} value=${f.shape} options=${[{ value: "circle", label: "Circle" }, { value: "ellipse", label: "Ellipse" }]} onChange=${(v) => set({ shape: v, w: undefined, h: undefined, r: undefined })} />`
      : html`<div class="grid2"><${Num} label=${html`<${Icon} n="rotate" s=${12} />`} title=${f.kind === "conic" ? "Starts at" : "Angle"} unit="°" value=${f.angle} onChange=${(v) => set({ angle: v ?? 0 }, "a")} /></div>`}
    ${f.kind !== "linear" &&
    html`<div class="grid2">
      <${Num} label="X" title="Where its centre is, across the layer" unit="%" digits=${1} value=${f.x} onChange=${(v) => set({ x: v ?? 50 }, "x")} />
      <${Num} label="Y" title="Where its centre is, down the layer" unit="%" digits=${1} value=${f.y} onChange=${(v) => set({ y: v ?? 50 }, "y")} />
    </div>`}
    ${f.kind === "radial" && html`<${RadialSize} f=${f} set=${set} />`}
    <div class="bd-stops-head"><span>Colours</span><button class="icon-btn sm" title="Add a colour" data-stop-add onClick=${addInGap}><${Icon} n="plus" s=${14} /></button></div>
    <div class="bd-stops">
      ${stops.map((x, i) => {
        const { color, alpha } = splitAlpha(x.color, vars);
        return html`<div class="bd-stop ${i === cur ? "on" : ""}" data-stop-row=${i} onFocusIn=${() => i !== cur && setActive(i)}>
          <${Num} label="" unit="%" title="Where it sits along the gradient" digits=${1} value=${x.pos} min=${0} max=${100} onChange=${(v) => moveStop(stops, i, v ?? 0, `p${i}`)} />
          <button type="button" class="bd-stop-color" aria-pressed=${i === cur} title="Edit this colour below" onClick=${() => setActive(i)}>
            <span class="bd-swatch" style=${{ background: `${solidSwatch(paint(x.color))}, ${CHECK}` }}></span>
            <span class="lbl">${tokenTag(color) ?? color}</span>
            <span class="sub">${percent(alpha)}</span>
          </button>
          <button class="icon-btn sm" title=${stops.length <= 2 ? "A gradient needs two colours" : "Remove this colour"} disabled=${stops.length <= 2} onClick=${() => removeStop(i)}><${Icon} n="minus" s=${14} /></button>
        </div>`;
      })}
    </div>
    <${BoardPicker} key=${`stop${cur}`} value=${stops[cur].color} onChange=${(c) => c && setStop(cur, { color: c }, "c")} />
  </div>`;
}

function ImageFill({ f, set, targetId }) {
  const pick = () => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/png,image/jpeg,image/webp,image/gif,image/svg+xml";
    input.onchange = async () => {
      const file = input.files[0];
      if (!file) return;
      try {
        const r = await api(`/api/upload?kind=image&name=${encodeURIComponent(file.name)}`, file, true);
        set({ url: r.path });
      } catch (e) {
        fail(e, "Couldn't add the picture");
      }
    };
    input.click();
  };
  const stdSize = ["cover", "contain", "auto"].includes(f.size ?? "cover");
  return html`<div class="bd-src"><span title=${f.url}>${(f.url ?? "").split("/").pop() || "No picture"}</span><button class="btn sm" onClick=${pick}>Choose…</button><button class="btn sm" title="Generate a fill image with AI" onClick=${() => openGenerateImage({ mode: "fill", targetId, onApply: (img) => set({ url: img.path }) })}><${Icon} n="wand" s=${12} />Generate</button></div>
    <${Seg} value=${stdSize ? f.size ?? "cover" : "auto"} options=${[{ value: "cover", label: "Fill" }, { value: "contain", label: "Fit" }, { value: "auto", label: "Auto" }]} onChange=${(v) => set({ size: v, repeat: v === "auto" ? f.repeat || "repeat" : "no-repeat" })} />
    <div class="row"><label>Repeat</label><${Dropdown} value=${f.repeat ?? (f.size === "auto" ? "repeat" : "no-repeat")} options=${BG_REPEATS} onChange=${(v) => set({ repeat: v })} /></div>
    <div class="bd-sub">Position</div>
    <${FocalControl} value=${f.pos ?? "center"} onChange=${(pos, k) => set({ pos: pos ?? "center" }, k)} />`;
}

const borderStyleOpts = (cur) => {
  const base = BORDER_STYLES.includes(cur) ? BORDER_STYLES : [...BORDER_STYLES, cur];
  return base.map((v) => ({ value: v, label: v[0].toUpperCase() + v.slice(1) }));
};

/** Border (all 4 sides or individual top/right/bottom/left edges) or outline. */
function LineSection({ kind }) {
  const list = ids();
  const n = seen(node(list[0]));
  const outline = kind === "outline";
  if (outline) {
    const b = parseOutline(n.style);
    const put = (next, key) =>
      setStyle(
        {
          outline: next ? `${next.width}px ${next.style} ${next.color}` : null,
          outlineWidth: null,
          outlineStyle: null,
          outlineColor: null,
          ...(next ? {} : { outlineOffset: null }),
        },
        key,
      );
    const offset = px(n.style.outlineOffset) ?? 0;
    return html`<${Section} title="Outline" right=${b ? html`<button class="icon-btn sm" title="Remove the outline" onClick=${() => put(null)}><${Icon} n="minus" s=${14} /></button>` : html`<button class="icon-btn sm" title="Add an outline: a line round the layer that takes no room" onClick=${() => put({ width: 2, style: "solid", color: "#4c8dff" })}><${Icon} n="plus" s=${14} /></button>`}>
      ${b &&
      html`<div class="bd-line">
          <${BoardColor} value=${b.color === "currentColor" ? undefined : b.color} auto="Text colour" onChange=${(c) => put({ ...b, color: c ?? "currentColor" }, "outlinec")} />
          <${Num} label="W" title="Width" value=${b.width} min=${0} step=${0.5} digits=${1} onChange=${(v) => put({ ...b, width: v ?? 0 }, "outlinew")} />
        </div>
        <div class="grid2">
          <${Dropdown} value=${b.style} options=${borderStyleOpts(b.style)} onChange=${(v) => put({ ...b, style: v })} />
          <${Num} label="Gap" title="How far out from the layer" value=${offset} onChange=${(v) => setStyle({ outlineOffset: v ? `${v}px` : null }, "oo")} />
        </div>`}
    <//>`;
  }

  const sidesNow = parseBorders(n.style);
  const sum = bordersSummary(sidesNow);
  const [perSide, togglePerSide] = useEach(sum.active.length > 0 && !sum.uniform, list.join());
  const [splitEdit, setSplitEdit] = useState(false);
  useEffect(() => setSplitEdit(false), [list.join()]);

  const putSides = (next, key) => setStyle(bordersToStyle(next), key);
  const seed = sum.first ?? { width: 1, style: "solid", color: "#e4e4e7" };

  const setActiveSides = (patch, key) => {
    const next = { ...sidesNow };
    for (const side of sum.active) next[side] = { ...next[side], ...patch };
    putSides(next, key);
  };
  const setOneSide = (side, val, key) => putSides({ ...sidesNow, [side]: val }, key);
  const toggleSide = (side) => {
    const next = { ...sidesNow, [side]: sidesNow[side] ? null : { ...seed } };
    putSides(next);
  };
  const setAllSides = () => {
    const b = { ...seed };
    putSides({ top: { ...b }, right: { ...b }, bottom: { ...b }, left: { ...b } });
  };
  const removeAll = () => putSides({ top: null, right: null, bottom: null, left: null });

  const hasAny = sum.active.length > 0;
  const showSeparate = hasAny && (!sum.same || (splitEdit && sum.active.length > 1));
  const refB = sum.first;

  const right = hasAny
    ? html`<button class="icon-btn sm ${perSide ? "on" : ""}" data-border-sides-btn="1" title=${perSide ? "Collapse side selector" : "Choose border sides (top, right, bottom, left)"} onClick=${togglePerSide}><${Icon} n="sides" s=${14} /></button>
        <button class="icon-btn sm" title="Remove the border" onClick=${removeAll}><${Icon} n="minus" s=${14} /></button>`
    : html`<button class="icon-btn sm" data-border-add="1" title="Add a border" onClick=${setAllSides}><${Icon} n="plus" s=${14} /></button>`;

  const hoverEdge = (side) => ({ onPointerEnter: () => list.length === 1 && setInspectHover({ id: n.id, kind: "border", side }), onPointerLeave: clearInspectHover });

  return html`<${Section} title="Stroke" right=${right}>
    ${hasAny && perSide &&
    html`<div class="bd-bside-bar" role="group" aria-label="Border sides" data-border-bar="1" onPointerLeave=${clearInspectHover}>
      <button type="button" class=${sum.uniform ? "on" : ""} data-border-side="all" title="All four sides" ...${hoverEdge("all")} onClick=${setAllSides}><${Icon} n="borderAll" s=${14} /></button>
      ${BORDER_SIDES.map((s) => {
        const on = Boolean(sidesNow[s]);
        const icon = `border${s[0].toUpperCase()}${s.slice(1)}`;
        return html`<button type="button" class=${on ? "on" : ""} data-border-side=${s} aria-pressed=${on} title=${`${BORDER_SIDE_LABELS[s]} border (${on ? "on" : "off"})`} ...${hoverEdge(s)} onClick=${() => toggleSide(s)}><${Icon} n=${icon} s=${14} /></button>`;
      })}
    </div>`}
    ${hasAny && !showSeparate && refB &&
    html`<div class="bd-line">
        <${BoardColor} value=${refB.color === "currentColor" ? undefined : refB.color} auto="Text colour" onChange=${(c) => setActiveSides({ color: c ?? "currentColor" }, "borderc")} />
        <${Num} label="W" title="Width" token=${tokenFor(n, "border", "borderWidth", ...BORDER_SIDES.map((x) => `border${BORDER_SIDE_LABELS[x]}`))} value=${refB.width} min=${0} step=${0.5} digits=${1} onChange=${(v) => (v === 0 ? removeAll() : setActiveSides({ width: v ?? 1 }, "borderw"))} />
      </div>
      <div class="grid2">
        <${Dropdown} value=${refB.style} options=${borderStyleOpts(refB.style)} onChange=${(v) => setActiveSides({ style: v })} />
        ${perSide && sum.active.length > 1 && html`<button type="button" class="btn sm ghost" title="Give each side its own colour, width or style" onClick=${() => setSplitEdit(true)}>Separate</button>`}
      </div>`}
    ${showSeparate &&
    BORDER_SIDES.filter((s) => sidesNow[s]).map((s) => {
      const b = sidesNow[s];
      return html`<div key=${s} ...${hoverEdge(s)}><${PopRow} swatch=${solidSwatch(paint(b.color))} label=${BORDER_SIDE_LABELS[s]} sub=${`${b.width}px ${b.style}`} title=${`Edit ${BORDER_SIDE_LABELS[s].toLowerCase()} border`} removeTitle=${`Remove ${BORDER_SIDE_LABELS[s].toLowerCase()} border`} onRemove=${() => setOneSide(s, null)}>
        <div class="bd-line">
          <${Num} label="W" title="Width" value=${b.width} min=${0} step=${0.5} digits=${1} onChange=${(v) => (v === 0 ? setOneSide(s, null) : setOneSide(s, { ...b, width: v ?? 1 }, `bw${s}`))} />
          <${Dropdown} value=${b.style} options=${borderStyleOpts(b.style)} onChange=${(v) => setOneSide(s, { ...b, style: v })} />
        </div>
        <${BoardPicker} value=${b.color === "currentColor" ? "#000000" : b.color} onChange=${(c) => c && setOneSide(s, { ...b, color: c }, `bc${s}`)} />
      <//></div>`;
    })}
  <//>`;
}

/** Split a space-delimited CSS value while keeping balanced parentheses (e.g. color-mix(in srgb, var(--a) 50%, black)) intact. */
function splitSpaceBalanced(s) {
  const out = [];
  let depth = 0, cur = "";
  for (const ch of s ?? "") {
    if (ch === "(") depth++;
    else if (ch === ")") depth = Math.max(0, depth - 1);
    if (/\s/.test(ch) && depth === 0) {
      if (cur) (out.push(cur), (cur = ""));
    } else cur += ch;
  }
  if (cur) out.push(cur);
  return out;
}

function parseShadow(one, fontSize) {
  const tokens = splitSpaceBalanced(one.trim());
  let inset = false;
  let color = null;
  const nums = [];
  for (const tok of tokens) {
    if (/^inset$/i.test(tok)) inset = true;
    else if (lengthPx(tok, fontSize) !== undefined) nums.push(lengthPx(tok, fontSize));
    else if (!color) color = tok;
  }
  return { x: nums[0] ?? 0, y: nums[1] ?? 0, blur: nums[2] ?? 0, spread: nums[3] ?? 0, color: color ?? "currentColor", inset };
}
/** A layer's shadows, as written: one that's a token keeps it, with the shadows it comes to. */
const shadowsOf = (v, vars, fontSize) =>
  !v || v === "none"
    ? []
    : splitTop(v).map((one) => {
        const parts = tokenRef(one) && splitTop(resolveVars(one, vars)).filter((x) => x && x !== "none").map((x) => parseShadow(x, fontSize));
        return parts ? { token: tokenRef(one), raw: one, parts } : { ...parseShadow(inlineSizes(one, vars), fontSize), raw: one };
      });

/** Shadows: a list, each outside the layer or inside it. Text gets text shadows. */
function ShadowSection() {
  const list = ids();
  const n = node(list[0]);
  const text = n.type === "text";
  const prop = text ? "textShadow" : "boxShadow";
  const all = shadowsOf(n.style[prop], scope(), px(readStyle(B.board, n).fontSize) ?? px(inheritedStyle(B.board, n).fontSize?.value));
  const css = (s) => s.raw ?? (text ? `${s.x}px ${s.y}px ${s.blur}px ${s.color}` : `${s.inset ? "inset " : ""}${s.x}px ${s.y}px ${s.blur}px ${s.spread}px ${s.color}`);
  const put = (next, key) => setStyle({ [prop]: next.length ? next.map(css).join(", ") : null }, key);
  const add = () => put([...all, all.length ? { x: 0, y: 1, blur: 2, spread: 0, color: "rgba(0,0,0,0.08)", inset: false } : { x: 0, y: 8, blur: 24, spread: 0, color: "rgba(0,0,0,0.12)", inset: false }]);
  return html`<${Section} title="Shadow" right=${html`<button class="icon-btn sm" title="Add a shadow" onClick=${add}><${Icon} n="plus" s=${14} /></button>`}>
    ${all.map((s, i) => {
      const set = (patch, key) => put(all.map((x, j) => (j === i ? { ...x, ...patch, raw: undefined } : x)), key && `sh${i}${key}`);
      if (s.token) {
        const drawn = s.parts.map((p) => css({ ...p, color: paint(p.color) })).join(", ");
        return html`<${PopRow} key=${i} swatch=${s.parts[0] ? solidSwatch(paint(s.parts[0].color)) : ""} label=${html`<span class="cb-token">${s.token.slice(2)}</span>`} sub=${s.parts.length === 1 ? `${s.parts[0].x}, ${s.parts[0].y}, ${s.parts[0].blur}` : s.parts.length ? count(s.parts.length, "shadow") : "None"} title=${drawn || "No shadow"} data=${{ "data-shadows": s.parts.length }} removeTitle="Remove this shadow" onRemove=${() => put(all.filter((_, j) => j !== i))}>
          <${FromToken} token=${s.token} box=${html`<div class="bd-token-draws bd-token-shadow"><i style=${text ? { textShadow: drawn } : { boxShadow: drawn }}>${text ? "Ag" : ""}</i></div>`} onDetach=${() => put(all.flatMap((x, j) => (j === i ? x.parts : [x])))} />
        <//>`;
      }
      // A token's name says more than the numbers (which are in the popover), and both don't fit.
      return html`<${PopRow} key=${i} swatch=${solidSwatch(paint(s.color))} label=${text ? "Text shadow" : s.inset ? "Inner shadow" : "Drop shadow"} sub=${tokenTag(s.color) ?? `${s.x}, ${s.y}, ${s.blur}`} title=${`${s.x}, ${s.y}, ${s.blur} ${s.color}`} removeTitle="Remove this shadow" onRemove=${() => put(all.filter((_, j) => j !== i))}>
        ${!text && html`<${Seg} value=${s.inset ? "in" : "out"} options=${[{ value: "out", label: "Outside" }, { value: "in", label: "Inside" }]} onChange=${(v) => set({ inset: v === "in" })} />`}
        <div class="grid2">
          <${Num} label="X" value=${s.x} onChange=${(v) => set({ x: v ?? 0 }, "x")} />
          <${Num} label="Y" value=${s.y} onChange=${(v) => set({ y: v ?? 0 }, "y")} />
          <${Num} label="Blur" value=${s.blur} min=${0} onChange=${(v) => set({ blur: v ?? 0 }, "b")} />
          ${!text && html`<${Num} label="Spread" value=${s.spread} onChange=${(v) => set({ spread: v ?? 0 }, "s")} />`}
        </div>
        <${BoardPicker} value=${s.color} onChange=${(c) => c && set({ color: c }, "c")} />
      <//>`;
    })}
  <//>`;
}

// Filters: CSS filter functions on the layer, or behind it (backdrop-filter), as Paper has them.
const FILTERS = [
  { id: "blur", label: "Blur", unit: "px", min: 0, max: 100, def: 4 },
  { id: "drop-shadow", label: "Drop shadow", shadow: true },
  { id: "brightness", label: "Brightness", unit: "%", min: 0, max: 300, def: 120 },
  { id: "contrast", label: "Contrast", unit: "%", min: 0, max: 300, def: 120 },
  { id: "grayscale", label: "Grayscale", unit: "%", min: 0, max: 100, def: 100 },
  { id: "hue-rotate", label: "Hue rotate", unit: "deg", min: -180, max: 180, def: 90 },
  { id: "invert", label: "Invert", unit: "%", min: 0, max: 100, def: 100 },
  { id: "saturate", label: "Saturation", unit: "%", min: 0, max: 300, def: 150 },
  { id: "sepia", label: "Sepia", unit: "%", min: 0, max: 100, def: 100 },
  { id: "opacity", label: "Opacity", unit: "%", min: 0, max: 100, def: 60 },
];

/** "blur(4px) drop-shadow(0 1px 2px rgba(0,0,0,.2))" → [{fn, value|x/y/blur/color, raw}], keeping brackets inside brackets. */
function parseFilters(v) {
  const out = [];
  if (!v || v === "none") return out;
  let depth = 0;
  let cur = "";
  for (const ch of v.trim()) {
    cur += ch;
    if (ch === "(") depth++;
    if (ch === ")") {
      depth--;
      if (depth === 0) {
        const m = /^\s*([a-z-]+)\((.*)\)\s*$/is.exec(cur);
        if (m) {
          const fn = m[1].toLowerCase();
          if (fn === "drop-shadow") {
            out.push({ fn, ...parseDropShadowArgs(m[2]) });
          } else {
            const def = FILTERS.find((f) => f.id === fn && !f.shadow);
            const arg = m[2].trim();
            const num = parseFloat(arg);
            const angleUnit = /^(-?[\d.]+)(deg|rad|turn|grad)$/i.exec(arg);
            if (def && def.id === "hue-rotate" && angleUnit) {
              const mult = { deg: 1, turn: 360, rad: 57.2958, grad: 0.9 }[angleUnit[2].toLowerCase()];
              out.push({ fn: def.id, value: round(Number(angleUnit[1]) * mult, 1) });
            } else if (def && def.id === "blur" && /^[\d.]+(?:px|0)?$/i.test(arg) && !Number.isNaN(num)) {
              out.push({ fn: def.id, value: num });
            } else if (def && def.unit === "%" && /^[\d.]+%?$/.test(arg) && !Number.isNaN(num)) {
              out.push({ fn: def.id, value: /%$/.test(arg) ? num : num * 100 });
            } else {
              out.push({ fn: m[1], raw: cur.trim() });
            }
          }
        }
        cur = "";
      }
    }
  }
  return out;
}
const filterCss = (list) =>
  list
    .map((f) => (f.raw ? f.raw : f.fn === "drop-shadow" ? formatDropShadow(f) : `${f.fn}(${round(f.value, 2)}${FILTERS.find((d) => d.id === f.fn)?.unit ?? ""})`))
    .join(" ") || null;

function FiltersSection() {
  const list = ids();
  const n = seen(node(list[0]));
  const layer = parseFilters(n.style.filter);
  const back = parseFilters(n.style.backdropFilter ?? n.style.WebkitBackdropFilter ?? n.style.webkitBackdropFilter);
  const all = [...layer.map((f) => ({ ...f, on: "layer" })), ...back.map((f) => ({ ...f, on: "backdrop" }))];
  const put = (next, key) => {
    const l = filterCss(next.filter((f) => f.on === "layer"));
    const b = filterCss(next.filter((f) => f.on === "backdrop"));
    setStyle({ filter: l, backdropFilter: b, WebkitBackdropFilter: b, webkitBackdropFilter: null }, key);
  };
  const add = () => put([...all, { fn: "blur", value: 4, on: "layer" }]);
  return html`<${Section} title="Filters" right=${html`<button class="icon-btn sm" title="Add a filter: blur, drop shadow, brightness, contrast and more, on the layer or behind it" onClick=${add}><${Icon} n="plus" s=${14} /></button>`}>
    ${all.map((f, i) => {
      const def = FILTERS.find((d) => d.id === f.fn);
      const isShadow = f.fn === "drop-shadow";
      const set = (patch, key) => put(all.map((x, j) => (j === i ? { ...x, ...patch } : x)), key && `flt${i}${key}`);
      const switchKind = (fn) => {
        const nextDef = FILTERS.find((d) => d.id === fn);
        if (nextDef?.shadow) set({ fn, x: 0, y: 4, blur: 10, color: "rgba(0,0,0,0.25)", value: undefined, raw: undefined });
        else set({ fn, value: nextDef.def, x: undefined, y: undefined, blur: undefined, color: undefined, raw: undefined });
      };
      const label = def ? `${f.on === "backdrop" ? "Backdrop " : ""}${f.on === "backdrop" ? def.label.toLowerCase() : def.label}` : f.fn;
      const sub = isShadow ? `${f.x}, ${f.y}, ${f.blur}` : def ? `${round(f.value, 1)}${def.unit === "deg" ? "°" : def.unit}` : "CSS";
      return html`<${PopRow} key=${i} swatch=${isShadow ? solidSwatch(paint(f.color)) : undefined} label=${label} sub=${sub} removeTitle="Remove this filter" onRemove=${() => put(all.filter((_, j) => j !== i))}>
        ${def
          ? html`<${Seg} value=${f.on} options=${[{ value: "layer", label: "The layer" }, { value: "backdrop", label: "Behind it" }]} onChange=${(on) => (on === "backdrop" && isShadow ? set({ on, fn: "blur", value: 4, x: undefined, y: undefined, blur: undefined, color: undefined }) : set({ on }))} />
            <${Dropdown} value=${f.fn} options=${FILTERS.filter((d) => !(f.on === "backdrop" && d.shadow)).map((d) => ({ value: d.id, label: d.label }))} onChange=${switchKind} />
            ${isShadow
              ? html`<div class="grid2">
                  <${Num} label="X" value=${f.x} onChange=${(v) => set({ x: v ?? 0 }, "dx")} />
                  <${Num} label="Y" value=${f.y} onChange=${(v) => set({ y: v ?? 0 }, "dy")} />
                  <${Num} label="Blur" value=${f.blur} min=${0} onChange=${(v) => set({ blur: v ?? 0 }, "db")} />
                </div>
                <${BoardPicker} value=${f.color} onChange=${(c) => c && set({ color: c }, "dc")} />`
              : html`<${Slider} value=${f.value} min=${def.min} max=${def.max} step=${def.unit === "px" ? 0.5 : 1} format=${(v) => `${round(v, 1)}${def.unit === "deg" ? "°" : def.unit}`} onChange=${(v) => set({ value: v }, "v")} />`}
            ${f.on === "backdrop" && html`<p class="bd-note">Blurs or tints what shows through the layer: give it a see-through fill, like frosted glass.</p>`}`
          : html`<p class="bd-note bd-mono">${f.raw}</p>`}
      <//>`;
    })}
  <//>`;
}

// Selection colours: every colour used in the selection, tokens too, to change them all at once.
// A faded token (color-mix(in srgb, var(--brand) 40%, transparent)) is one colour, not the token inside it.
const COLOR_RE = /color-mix\(\s*in\s+[a-z\d-]+\s*,\s*var\(\s*--[A-Za-z0-9_-]+\s*\)\s+[\d.]+%\s*,\s*transparent\s*\)|#[0-9a-f]{3,8}\b|rgba?\([^)]*\)|hsla?\([^)]*\)|oklch\([^)]*\)|var\(\s*--[A-Za-z0-9_-]+\s*\)/gi;
const HAS_COLOR = new RegExp(COLOR_RE.source, "i");
/** A token keeps its name as written (names are case-sensitive in CSS); a colour is the same in any case. */
const isVar = (c) => /^(var|color-mix)\(/i.test(c) && c.includes("var(");
const COLOR_STYLE_PROP = /color|background|border|outline|shadow|fill|stroke|filter|accent|caret|columnRule/i;
const nodeColorHitsCache = new WeakMap();
function rawColorHitsOf(n) {
  const cached = nodeColorHitsCache.get(n);
  if (cached !== undefined) return cached;
  let hits = null;
  const push = (raw, k, styleProp, nth, checkToken) => {
    if (!hits) hits = [];
    hits.push({ raw, key: checkToken ? raw : raw.toLowerCase(), k, styleProp, nth, checkToken });
  };
  const scanStr = (v, k, styleProp) => {
    if (typeof v !== "string" || !v) return;
    if (!v.includes("#") && !v.includes("(")) return;
    let nth = 0;
    for (const m of v.matchAll(COLOR_RE)) {
      const raw = m[0];
      push(raw, k, styleProp, nth++, isVar(raw));
    }
  };
  const st = n.style;
  if (st) for (const k in st) scanStr(st[k], k, k);
  // Only scan inline style="..." attributes inside rich text so plain words like "#abc123" aren't treated as colours.
  if (n.text && n.text.includes("style=")) {
    for (const sm of n.text.matchAll(/\bstyle\s*=\s*"([^"]*)"/gi)) scanStr(sm[1], "text", "color");
  }
  if (n.attrs) for (const k in n.attrs) scanStr(n.attrs[k], `attrs.${k}`, k);
  if (n.defs) scanStr(n.defs, "defs", "fill");
  if (n.shape) {
    for (const k of ["fill", "stroke", "labelColor"]) {
      const sv = n.shape[k];
      if (typeof sv === "string" && HAS_COLOR.test(sv)) {
        const iv = isVar(sv);
        if (!hits) hits = [];
        hits.push({ raw: sv, key: iv ? sv : sv.toLowerCase(), k: `shape.${k}`, styleProp: k, nth: undefined, checkToken: false });
      }
    }
  }
  nodeColorHitsCache.set(n, hits);
  return hits;
}

let selColorCache = { listKey: "", nodes: null, tokens: null, found: null };

function SelectionColors() {
  const list = ids();
  // What a run of changes to one colour started from, and what it last wrote (see `replace`).
  const run = useRef(null);
  const listKey = list.join("\0");
  let found;
  if (B.dragging && selColorCache.listKey === listKey && selColorCache.found) {
    found = selColorCache.found;
  } else if (selColorCache.listKey === listKey && selColorCache.nodes === B.board.nodes && selColorCache.tokens === B.board.tokens && selColorCache.found) {
    found = selColorCache.found;
  } else {
    found = new Map();
    const tokenValidCache = new Map();
    const isColorToken = (varExpr, styleProp, id) => {
      const scope = scopeOf(B.board, id);
      // Key by scope array + varExpr (fallback depends on styleProp only when unresolved).
      const ck = `${varExpr}\0${styleProp ?? ""}`;
      let byScope = tokenValidCache.get(scope);
      if (byScope && byScope.has(ck)) return byScope.get(ck);
      const resolved = resolveVars(varExpr, scope).trim();
      const ok = resolved ? isColorValue(resolved) : Boolean(styleProp && COLOR_STYLE_PROP.test(styleProp));
      if (!byScope) tokenValidCache.set(scope, (byScope = new Map()));
      byScope.set(ck, ok);
      return ok;
    };
    for (let li = 0; li < list.length; li++) {
      const sub = subtree(B.board, list[li]);
      for (let si = 0; si < sub.length; si++) {
        const x = sub[si];
        const n = node(x);
        if (!n) continue;
        const hits = rawColorHitsOf(n);
        if (!hits) continue;
        for (let hi = 0; hi < hits.length; hi++) {
          const h = hits[hi];
          if (h.checkToken && !isColorToken(h.raw, h.styleProp, x)) continue;
          let arr = found.get(h.key);
          if (!arr) found.set(h.key, (arr = []));
          arr.push(h.nth !== undefined ? { id: x, k: h.k, nth: h.nth } : { id: x, k: h.k });
        }
      }
    }
    selColorCache = { listKey, nodes: B.board.nodes, tokens: B.board.tokens, found };
  }
  if (found.size < 2) return null;
  /** A use's whole value (a style's, the text it's in…), and the edit that sets it. */
  const valueAt = ({ id, k }) => {
    const n = node(id);
    return k === "text" ? n?.text : k === "defs" ? n?.defs : k.startsWith("attrs.") ? n?.attrs?.[k.slice(6)] : k.startsWith("shape.") ? n?.shape?.[k.slice(6)] : n?.style[k];
  };
  /**
   * Change one colour everywhere it's used. A drag changes it many times, so each change starts from
   * the values the first one found: passing over a colour another layer has doesn't join the two.
   */
  const replace = (c, to) => {
    const r = run.current;
    const going = r && (c === r.from || c === r.now) && [...r.wrote].every(([use, v]) => valueAt(use) === v);
    if (!going) {
      // Once for each value, however many times the colour is in it.
      const uses = [...new Map((found.get(c) ?? []).map((u) => [`${u.id} ${u.k}`, u])).values()];
      run.current = { from: c, was: new Map(uses.map((u) => [u, valueAt(u)])), wrote: new Map() };
    }
    const { from, was, wrote } = run.current;
    const esc = from.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(from.startsWith("#") ? `${esc}(?![0-9a-f])` : esc, isVar(from) ? "g" : "gi");
    const swap = (v) => v.replace(re, () => to);
    const ops = new Map();
    for (const [use, v] of was) {
      if (v === undefined || v === null || !node(use.id)) continue;
      const { id, k } = use;
      const op = ops.get(id) ?? { op: "set", id };
      const next = k.startsWith("shape.") ? to : k === "text" ? v.replace(/\bstyle\s*=\s*"([^"]*)"/gi, (_m, inner) => `style="${swap(inner)}"`) : swap(String(v));
      if (k === "text") op.text = next;
      else if (k === "defs") op.defs = next;
      else if (k.startsWith("attrs.")) (op.attrs ??= {})[k.slice(6)] = next;
      else if (k.startsWith("shape.")) op.shape = { ...(op.shape ?? node(id).shape), [k.slice(6)]: next };
      else (op.style ??= {})[k] = next;
      wrote.set(use, next);
      ops.set(id, op);
    }
    run.current.now = isVar(to) ? to : to.toLowerCase();
    commit([...ops.values()], { key: `selcolor:${from}`, label: "Colour" });
  };
  return html`<${Section} title="Selection colours" count=${found.size} collapsible open=${false} id="board-selcolors">
    ${[...found.entries()].slice(0, 12).map(([c, uses]) => html`<div class="bd-selcolor" key=${`${uses[0].id} ${uses[0].k} ${uses[0].nth ?? 0}`}><${BoardColor} value=${c} tokens=${scopeOf(B.board, uses[0].id)} allowAuto=${false} onChange=${(to) => to && replace(c, to)} /><span class="n">${uses.length}×</span></div>`)}
  <//>`;
}

// A shape (an arrow, a star, a badge…): its own settings, drawn again as they change.
const SHAPE_NAMES = { arrow: "Arrow", line: "Line", ellipse: "Ellipse", rect: "Box", triangle: "Triangle", star: "Star", badge: "Number badge", laurel: "Laurel", rating: "Rating", burst: "Burst", ribbon: "Ribbon", bubble: "Bubble", tag: "Tag", note: "Sticky note" };
function ShapeSection() {
  const id = ids()[0];
  const n = node(id);
  const sh = n.shape;
  const t = sh.type;
  const set = (patch, key) => commit([{ op: "set", id, shape: { ...sh, ...patch } }], { key: key ? `shape:${id}:${key}` : null, label: "Shape" });
  const line = t === "arrow" || t === "line";
  const words = ["laurel", "rating", "burst", "ribbon", "bubble", "tag", "note"].includes(t);
  const note = t === "note";
  const stop = (e) => e.stopPropagation();
  return html`<${Section} title=${SHAPE_NAMES[t] ?? "Shape"}>
    ${note && html`<textarea class="input bd-note-words" rows="3" aria-label="Words" placeholder="What you're doing, or why" value=${sh.text ?? ""} onKeyDown=${stop} onInput=${(e) => set({ text: e.target.value }, "text")}></textarea>
      <div class="row"><label>Signed</label><input class="input" value=${sh.caption ?? ""} placeholder="Nobody" onKeyDown=${stop} onInput=${(e) => set({ caption: e.target.value }, "cap")} /></div>
      <div class="grid2">
        <${Dropdown} value=${sh.attach ?? "tape"} options=${[{ value: "tape", label: "Tape" }, { value: "pin", label: "Pin" }, { value: "none", label: "Nothing on top" }]} onChange=${(v) => set({ attach: v })} />
        <${Num} label="Tilt" title="How far the paper is turned, in degrees" unit="°" digits=${1} step=${0.5} value=${sh.tilt ?? noteTilt(sh.seed ?? 1)} min=${-12} max=${12} onChange=${(v) => set({ tilt: v ?? 0 }, "tilt")} />
      </div>`}
    ${!line && html`<div class="row"><label>${note ? "Paper" : "Fill"}</label><${BoardColor} value=${sh.fill && sh.fill !== "none" ? sh.fill : undefined} auto="None" onChange=${(c) => set({ fill: c ?? "none" }, "fill")} /></div>`}
    ${!words && html`<div class="row"><label>Stroke</label><${BoardColor} value=${sh.stroke && sh.stroke !== "none" ? sh.stroke : undefined} auto="None" onChange=${(c) => set({ stroke: c ?? "none" }, "stroke")} /></div>
      ${sh.stroke && sh.stroke !== "none" && html`<div class="grid2">
        <${Num} label="W" title="Stroke width" value=${sh.strokeWidth ?? 4} min=${0} onChange=${(v) => set({ strokeWidth: v ?? 0 }, "sw")} />
        <${Dropdown} value=${sh.dash ?? "solid"} options=${[{ value: "solid", label: "Solid" }, { value: "dashed", label: "Dashed" }, { value: "dotted", label: "Dotted" }]} onChange=${(v) => set({ dash: v })} />
      </div>`}`}
    ${line && html`<div class="grid2">
        <${Dropdown} value=${sh.head ?? (t === "arrow" ? "end" : "none")} options=${[{ value: "end", label: "Head at the end" }, { value: "start", label: "At the start" }, { value: "both", label: "Both ends" }, { value: "none", label: "No heads" }]} onChange=${(v) => set({ head: v })} />
        <${Num} label="Bend" title="How far it curves (-100 to 100)" value=${Math.round((sh.bend ?? 0) * 100)} min=${-100} max=${100} onChange=${(v) => set({ bend: (v ?? 0) / 100 }, "bend")} />
      </div>`}
    ${t === "star" && html`<${Num} label="Points" value=${sh.points ?? 5} min=${3} max=${12} onChange=${(v) => set({ points: v ?? 5 }, "pts")} />`}
    ${t === "rect" && html`<${Num} label="Round" title="Corner rounding, % of the shorter side" unit="%" value=${Math.round((sh.radius ?? 0) * 100)} min=${0} max=${50} onChange=${(v) => set({ radius: (v ?? 0) / 100 }, "rad")} />`}
    ${t === "badge" && html`<div class="row"><label>Label</label><input class="input" value=${sh.label ?? "1"} maxLength="4" onKeyDown=${(e) => e.stopPropagation()} onInput=${(e) => set({ label: e.target.value }, "label")} /></div>`}
    ${words && !note && html`<div class="row"><label>Words</label><input class="input" value=${sh.text ?? ""} onKeyDown=${(e) => e.stopPropagation()} onInput=${(e) => set({ text: e.target.value }, "text")} /></div>`}
    ${t === "laurel" && html`<div class="row"><label>Under it</label><input class="input" value=${sh.caption ?? ""} placeholder="App Store" onKeyDown=${(e) => e.stopPropagation()} onInput=${(e) => set({ caption: e.target.value }, "cap")} /></div>`}
    ${t === "rating" && html`<${Num} label="Stars" digits=${1} step=${0.1} value=${sh.value ?? 5} min=${0} max=${5} onChange=${(v) => set({ value: v ?? 5 }, "val")} />`}
    ${(t === "badge" || words) && html`<div class="row"><label>${note ? "Ink" : "Words colour"}</label><${BoardColor} value=${sh.labelColor} allowAuto=${false} onChange=${(c) => c && set({ labelColor: c }, "lc")} /></div>`}
    <div class="bd-flex-opts">
      ${!words && html`<label class="bd-check"><input type="checkbox" checked=${Boolean(sh.sketch)} onChange=${(e) => set({ sketch: e.target.checked })} />Hand-drawn</label>`}
      ${note && html`<label class="bd-check"><input type="checkbox" checked=${sh.curl ?? true} onChange=${(e) => set({ curl: e.target.checked })} />Curled corner</label>`}
      <label class="bd-check"><input type="checkbox" checked=${sh.shadow ?? note} onChange=${(e) => set({ shadow: e.target.checked })} />Shadow</label>
    </div>
    ${!words && html`<button class="btn sm bd-vec-enter" title="Convert shape into editable Bezier paths (Enter)" onClick=${() => enterVectorEdit(id)}><${Icon} n="penNib" s=${13} />Edit path</button>`}
  <//>`;
}

/** A vector without shape settings (an icon, an illustration): its colour, for the parts drawn in "currentColor". */
function VectorSection() {
  const list = ids();
  const n = node(list[0]);
  const inParts = !n.svg;
  const sub = subtree(B.board, n.id);
  const count = sub.length - 1;
  let tintable = /currentColor/i.test(n.svg ?? "");
  if (!tintable) {
    for (let i = 0; i < sub.length; i++) {
      const cn = node(sub[i]);
      if (!cn) continue;
      if (cn.defs && /currentColor/i.test(cn.defs)) {
        tintable = true;
        break;
      }
      if (cn.attrs) {
        for (const k in cn.attrs) {
          const av = cn.attrs[k];
          if (typeof av === "string" && /currentColor/i.test(av)) {
            tintable = true;
            break;
          }
        }
        if (tintable) break;
      }
    }
  }
  return html`<${Section} title="Vector">
    ${tintable
      ? html`<div class="row"><label>Colour</label><${BoardColor} value=${n.style.color} auto=${inheritedColor(n).label} autoColor=${inheritedColor(n).color} onChange=${(c) => setStyle({ color: c ?? null }, "vc")} /></div>`
      : html`<p class="bd-note">${inParts ? `In ${count} part${count === 1 ? "" : "s"}: double-click or press Enter to edit paths.` : "Drawn in its own colours, as one piece. Double-click or press Enter to edit paths."}</p>`}
    ${list.length === 1 && html`<div class="bd-vec-actions">
      <button class="btn sm" title="Edit vector paths and Bezier handles (Enter)" onClick=${() => enterVectorEdit(n.id)}><${Icon} n="penNib" s=${13} />Edit vector</button>
      ${inParts
        ? html`<button class="btn sm" title="Make it one layer again (its parts become SVG markup)" onClick=${() => flattenVector(n.id)}>Flatten</button>`
        : html`<button class="btn sm" title="A layer for each of its shapes, paths and groups" onClick=${() => splitVector(n.id)}>Split</button>`}
    </div>`}
  <//>`;
}

// ---------------------------------------------------------------------------------------------
// Type

const WEIGHTS = [
  [100, "Thin"], [200, "Extra light"], [300, "Light"], [400, "Regular"], [500, "Medium"], [600, "Semibold"], [700, "Bold"], [800, "Extra bold"], [900, "Black"],
].map(([v, l]) => ({ value: String(v), label: l, hint: String(v) }));
const WRAP_MODES = [
  { value: "normal", label: "Normal" },
  { value: "nowrap", label: "No wrap" },
  { value: "pre", label: "Pre" },
  { value: "pre-wrap", label: "Pre-wrap" },
  { value: "pre-line", label: "Pre-line" },
  { value: "balance", label: "Balance" },
  { value: "pretty", label: "Pretty" },
  { value: "break-all", label: "Break all" },
];
const DECO_STYLES = [
  { value: "solid", label: "Solid" },
  { value: "dashed", label: "Dashed" },
  { value: "dotted", label: "Dotted" },
  { value: "wavy", label: "Wavy" },
  { value: "double", label: "Double" },
];
const NUM_VARIANTS = [
  { value: "normal", label: "Normal" },
  { value: "tabular-nums", label: "Tabular" },
  { value: "oldstyle-nums", label: "Oldstyle" },
  { value: "lining-nums", label: "Lining" },
  { value: "diagonal-fractions", label: "Fractions" },
];
const CAPS_VARIANTS = [
  { value: "normal", label: "Normal" },
  { value: "small-caps", label: "Small caps" },
  { value: "all-small-caps", label: "All small" },
];

function wrapModeOf(style) {
  if (style.wordBreak === "break-all") return "break-all";
  if (["nowrap", "pre", "pre-wrap", "pre-line"].includes(style.whiteSpace)) return style.whiteSpace;
  if (style.textWrap === "balance") return "balance";
  if (style.textWrap === "pretty") return "pretty";
  return "normal";
}

function wrapModeStyle(v) {
  return {
    whiteSpace: ["nowrap", "pre", "pre-wrap", "pre-line"].includes(v) ? v : null,
    textWrap: v === "balance" || v === "pretty" ? v : null,
    wordBreak: v === "break-all" ? "break-all" : null,
  };
}

const WEIGHT_WORDS = { normal: "400", bold: "700" };
const weightOf = (v) => (v === undefined ? undefined : WEIGHT_WORDS[v] ?? v);
const ALIGN_WORDS = { start: "left", end: "right", "-webkit-auto": "left" };
const textAlignOf = (v) => ALIGN_WORDS[v] ?? v;

/** The colour a layer takes from round it, to show in its field while it has none of its own. */
function inheritedColor(n) {
  const inh = inheritedStyle(B.board, n);
  const fill = inh.webkitTextFillColor?.value;
  const from = fill && !/^currentcolor$/i.test(fill) ? inh.webkitTextFillColor : inh.color;
  const name = from?.token ? html`<span class="cb-token">${from.token.slice(2)}</span>` : normalizeColor(from?.value) ?? from?.value;
  return { color: from?.value, label: name, from: from?.from };
}
/** The colour a text is drawn in: the fill colour a website's computed CSS sets goes over its own colour. */
const textColorOf = (m) => {
  const fill = m.style.webkitTextFillColor ?? m.style.WebkitTextFillColor;
  if (hasTextGradient(m.style)) return m.style.color;
  if (fill) return /^currentcolor$/i.test(fill) ? m.style.color : fill;
  // One set on a frame round the text goes over the text's own colour too.
  const over = inheritedStyle(B.board, m).webkitTextFillColor?.value;
  return over && !/^currentcolor$/i.test(over) ? undefined : m.style.color;
};

function TypeSection() {
  const list = ids();
  const n = seen(node(list[0]));
  // What the text takes from the frames round it shows in grey, where its own value would be.
  const inh = inheritedStyle(B.board, n);
  const from = (k) => (inh[k]?.from ? `, from ${node(inh[k].from).name}` : "");
  const around = (id, k, start) => inheritedStyle(B.board, node(id))[k]?.value ?? start;
  /** Set a text property, or leave it to what's round the layer when that says the same. */
  const setText = (k, v, start, read = (x) => x) => setStyle((m) => ({ [k]: read(around(m.id, k, start)) === v ? null : v }));
  const familyToken = tokenFor(n, "fontFamily");
  const family = shared((m) => (tokenFor(m, "fontFamily") ? `var(${tokenFor(m, "fontFamily")})` : shownFamily(m.style.fontFamily)));
  const weight = shared((m) => weightOf(m.style.fontWeight) ?? weightOf(around(m.id, "fontWeight", "400")));
  const ownWeight = n.style.fontWeight !== undefined;
  const italic = shared((m) => /^(italic|oblique)/.test(m.style.fontStyle ?? around(m.id, "fontStyle", "")));
  const size = shared((m) => px(m.style.fontSize));
  const fs = px(n.style.fontSize) ?? px(inh.fontSize?.value) ?? 16;
  const ownLh = parseLineHeight(n.style.lineHeight);
  const inhLh = parseLineHeight(inh.lineHeight?.value);
  const lhSet = n.style.lineHeight !== undefined;
  const lh = lhSet ? ownLh : { ...inhLh, value: undefined };
  const ownLs = parseLetterSpacing(n.style.letterSpacing);
  const inhLs = parseLetterSpacing(inh.letterSpacing?.value);
  const lsSet = n.style.letterSpacing !== undefined || !inhLs.value;
  const ls = lsSet ? ownLs : { ...inhLs, value: undefined };
  const align = shared((m) => textAlignOf(m.style.textAlign ?? around(m.id, "textAlign", "left")));
  const color = shared(textColorOf);
  const inColor = inheritedColor(n);
  const textCase = shared((m) => m.style.textTransform ?? around(m.id, "textTransform", "none"));
  const decoLine = parseTextDecorationLine(n.style);
  const weights = weight === "mixed" || WEIGHTS.some((w) => w.value === weight) ? WEIGHTS : [...WEIGHTS, { value: weight, label: weight, hint: "" }].sort((a, c) => a.value - c.value);
  const setColor = (c) =>
    setStyle((m) => {
      const fills = m.style.webkitTextFillColor !== undefined || m.style.WebkitTextFillColor !== undefined;
      const over = inheritedStyle(B.board, m).webkitTextFillColor?.value;
      // A fill colour from round the text goes over any colour it has: it's told to use its own.
      return { color: c ?? null, ...(fills && !hasTextGradient(m.style) ? { webkitTextFillColor: null, WebkitTextFillColor: null } : {}), ...(c && over && !/^currentcolor$/i.test(over) ? { webkitTextFillColor: "currentcolor" } : {}) };
    }, "tc");

  const cycleLhUnit = () => {
    const order = ["unitless", "px", "%"];
    const next = order[(order.indexOf(lh.unit) + 1) % order.length];
    const at = lh.value ?? inhLh.value;
    const curPx = at === undefined ? Math.round(fs * 1.4) : lh.unit === "px" ? at : lh.unit === "%" ? (at / 100) * fs : at * fs;
    const val = next === "px" ? Math.round(curPx) : next === "%" ? Math.round((curPx / fs) * 100) : round(curPx / fs, 2);
    setStyle({ lineHeight: formatLineHeight(val, next) }, "lhu");
  };
  const toggleLsUnit = () => {
    const next = ls.unit === "em" ? "px" : "em";
    const at = ls.value ?? inhLs.value;
    const val = next === "px" ? round(at * fs, 1) : round(at / fs, 3);
    setStyle({ letterSpacing: formatLetterSpacing(val, next) }, "lsu");
  };

  // A handwriting face falls back to a hand, not to a plain sans.
  const typing = B.editing && list.includes(B.editing);

  return html`<${Section} title="Text">
    ${typing && html`<${WordBar} />`}
    <${FontField} of=${n.id} board=${B.board} scope=${scopeOf(B.board, n.id)} value=${family} token=${family !== "mixed" && familyToken} inherited=${shownFamily(inh.fontFamily?.value) || "Inter"}
      title=${family === "mixed" ? "Font" : familyToken ? `Font, from the token ${familyToken}` : family ? "Font" : `Font${from("fontFamily") || ": the board's own"}`} onChange=${(v) => setStyle({ fontFamily: v })} />
    <div class="grid2">
      <${Dropdown} value=${weight === "mixed" ? null : weight} placeholder="Mixed" options=${weights} btnClass=${`dd-btn ${ownWeight ? "" : "inherited"}`} title=${`Weight${ownWeight ? "" : from("fontWeight")}`} onChange=${(v) => setText("fontWeight", v, "400", weightOf)} />
      <${Num} label="Size" title=${`Font size${size === undefined ? from("fontSize") : ""}`} token=${tokenFor(n, "fontSize", "font")} digits=${2} from=${fs} value=${size === "mixed" ? undefined : size} placeholder=${size === "mixed" ? "—" : String(round(fs, 2))} min=${1} onChange=${(v) => v && setStyle({ fontSize: `${v}px` }, "fs")} />
      <div class="bd-unit-field">
        <${Num} label="Line" title=${`Line height (${lh.unit === "unitless" ? "multiplier" : lh.unit})${lhSet ? "" : from("lineHeight")}`} token=${tokenFor(n, "lineHeight")} from=${inhLh.value} value=${lh.value} placeholder=${lhSet || inhLh.value === undefined ? "auto" : String(inhLh.value)} min=${0} step=${lh.unit === "unitless" ? 0.05 : 1} digits=${lh.unit === "unitless" ? 2 : 1}
          onChange=${(v) => setStyle({ lineHeight: formatLineHeight(v, lh.unit) }, "lh")} />
        <button type="button" class="bd-unit-btn" data-lh-unit="1" title="Switch line-height unit (× / px / %)" onClick=${cycleLhUnit}>${lh.unit === "unitless" ? "×" : lh.unit}</button>
      </div>
      <div class="bd-unit-field">
        <${Num} label="Letter" title=${`Letter spacing (${ls.unit})${lsSet ? "" : from("letterSpacing")}`} token=${tokenFor(n, "letterSpacing")} from=${inhLs.value} placeholder=${String(inhLs.value)} digits=${ls.unit === "em" ? 3 : 2} step=${ls.unit === "em" ? 0.005 : 0.2} value=${ls.value}
          onChange=${(v) => setStyle({ letterSpacing: v === 0 && inhLs.value ? "0px" : formatLetterSpacing(v, ls.unit) }, "ls")} />
        <button type="button" class="bd-unit-btn" data-ls-unit="1" title="Switch letter-spacing unit (em / px)" onClick=${toggleLsUnit}>${ls.unit}</button>
      </div>
    </div>
    <div class="bd-type-align-row">
      <${Seg} value=${align} options=${[{ value: "left", icon: "alignL", label: "", title: "Left" }, { value: "center", icon: "alignC", label: "", title: "Centre" }, { value: "right", icon: "alignR", label: "", title: "Right" }, { value: "justify", icon: "alignJ", label: "", title: "Justify" }]} onChange=${(v) => setText("textAlign", v, "left", textAlignOf)} />
      <button type="button" class="icon-btn sm bd-italic-btn ${italic === true ? "on" : ""}" data-font-italic="1" aria-pressed=${italic === true} title="Italic (font-style)" onClick=${() => setText("fontStyle", italic === true ? "normal" : "italic", "normal")}><${Icon} n="italic" s=${13} /></button>
    </div>
    <${BoardColor} value=${color === "mixed" ? undefined : color} auto=${color === "mixed" ? "Mixed" : inColor.label} autoColor=${color === "mixed" ? undefined : inColor.color} onChange=${setColor} />
    <div class="grid2">
      <${Dropdown} value=${textCase === "mixed" ? null : textCase} placeholder="Mixed" btnClass=${`dd-btn ${n.style.textTransform === undefined && textCase !== "none" ? "inherited" : ""}`} options=${[{ value: "none", label: "As typed" }, { value: "uppercase", label: "UPPERCASE" }, { value: "lowercase", label: "lowercase" }, { value: "capitalize", label: "Title Case" }]} onChange=${(v) => setText("textTransform", v, "none")} />
      <${Dropdown} value=${decoLine} options=${[{ value: "none", label: "No line" }, { value: "underline", label: "Underline" }, { value: "line-through", label: "Strikethrough" }, { value: "overline", label: "Overline" }]} onChange=${(v) => setStyle(textDecorationLineToStyle(n.style, v))} />
    </div>
  <//>`;
}

/** While typing: bold, italic, underline, strikethrough and a colour for the selected words. */
function WordBar() {
  const picked = Boolean(words.range && !words.range.collapsed);
  const keep = (e) => e.preventDefault();
  const btn = (cmd, label, title, style) => html`<button class="bd-word ${wordState(cmd) ? "on" : ""}" title=${title} disabled=${!picked} onPointerDown=${keep} onClick=${() => styleWords(cmd)} style=${style}>${label}</button>`;
  return html`<div class="bd-words" title=${picked ? "" : "Select some words in the text to style them"}>
    <span class="lbl">${picked ? "Selected words" : "Select words to style"}</span>
    ${btn("bold", "B", "Bold (⌘B)", { fontWeight: 700 })}
    ${btn("italic", "I", "Italic (⌘I)", { fontStyle: "italic" })}
    ${btn("underline", "U", "Underline (⌘U)", { textDecoration: "underline" })}
    ${btn("strikeThrough", "S", "Strikethrough", { textDecoration: "line-through" })}
    <${WordColor} picked=${picked} />
  </div>`;
}

/** The colour the selected words have now: a token as its var(), anything else as a colour. */
function wordsColor() {
  let n = words.range?.startContainer;
  if (n?.nodeType === 3) n = n.parentElement;
  for (; n?.nodeType === 1; n = n.parentElement) {
    const c = n.style?.color;
    if (c) return tokenRef(c) ? c : normalizeColor(c) ?? undefined;
    if (n.isContentEditable && !n.parentElement?.isContentEditable) break;
  }
  return undefined;
}

/**
 * A colour for the selected words, from the board's picker (tokens included). Its popover sits
 * inside the word bar and takes no focus from the words, so picking doesn't end the typing.
 */
function WordColor({ picked }) {
  const ref = useRef();
  const [open, setOpen] = useState(false);
  const keep = (e) => e.preventDefault();
  return html`<button class="bd-word color ${picked ? "" : "off"}" ref=${ref} title="Colour" disabled=${!picked} onPointerDown=${keep} onMouseDown=${keep} onClick=${() => setOpen(!open)}><i></i></button>
    ${open &&
    picked &&
    html`<${Popover} anchor=${ref.current} onClose=${() => setOpen(false)} width=${252} align="end">
      <div class="bd-word-pop" tabIndex="-1" onMouseDown=${(e) => !e.target.closest("input") && e.preventDefault()}>
        <${BoardPicker} value=${wordsColor()} onChange=${(c) => c && styleWords("foreColor", c)} />
      </div>
    <//>`}`;
}

// ---------------------------------------------------------------------------------------------
// Image

const OBJECT_FITS = [
  { value: "cover", label: "Fill (cover)" },
  { value: "contain", label: "Fit (contain)" },
  { value: "fill", label: "Stretch" },
  { value: "none", label: "Original size" },
  { value: "scale-down", label: "Scale down" },
];

function MediaFitControls({ n: layer }) {
  const n = seen(layer);
  const fit = n.style.objectFit ?? "fill";
  const pos = n.style.objectPosition;
  const focalRef = useRef();
  const [open, setOpen] = useState(false);
  const f = parseFocalPos(pos);
  const customPos = f.x !== 50 || f.y !== 50;
  return html`<div class="bd-media-fit">
    <${Dropdown} value=${fit} options=${OBJECT_FITS} title="How the media fits its box (object-fit)" onChange=${(v) => setStyle({ objectFit: v === "fill" ? null : v })} />
    <button type="button" ref=${focalRef} class="icon-btn sm ${customPos || open ? "on" : ""}" data-focal-btn="1" title=${`Focal point (${f.x}%, ${f.y}%)`} onClick=${() => setOpen(!open)}><${Icon} n="focal" s=${14} /></button>
    ${open &&
    html`<${Popover} anchor=${focalRef.current} onClose=${() => setOpen(false)} width=${232} align="end">
      <div class="bd-pop-edit">
        <div class="bd-opt-head"><span>Focal point</span>${customPos && html`<button type="button" class="bd-mini-pill" onClick=${() => setStyle({ objectPosition: null })}>Reset</button>`}</div>
        <${FocalControl} value=${pos} onChange=${(next, k) => setStyle({ objectPosition: next }, k)} />
      </div>
    <//>`}
  </div>`;
}

function ImageSection() {
  const id = ids()[0];
  const n = node(id);
  const replace = () => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/png,image/jpeg,image/webp,image/gif,image/svg+xml";
    input.onchange = async () => {
      const f = input.files[0];
      if (!f) return;
      try {
        const r = await api(`/api/upload?kind=image&name=${encodeURIComponent(f.name)}`, f, true);
        commit([{ op: "set", id, src: r.path }], { label: "Replace image" });
      } catch (e) {
        fail(e, "Couldn't add the picture");
      }
    };
    input.click();
  };
  return html`<${Section} title="Image">
    <div class="bd-src"><span title=${n.src}>${(n.src ?? "").split("/").pop() || "No picture"}</span><button class="btn sm" onClick=${replace}>Replace…</button></div>
    <div class="grid2 bd-img-ai">
      <button class="btn sm" onClick=${() => openGenerateImage({ targetId: id, mode: "replace" })}><${Icon} n="wand" s=${12} />Generate…</button>
      <button class="btn sm" disabled=${!n.src} onClick=${() => openGenerateImage({ targetId: id, mode: "edit", referencePath: n.src, referenceName: n.name })}><${Icon} n="spark" s=${12} />Edit with AI…</button>
    </div>
    <${MediaFitControls} n=${n} />
  <//>`;
}

// ---------------------------------------------------------------------------------------------
// A video: its file, how it fills its box, a player to watch it on the canvas (play, scrub, jump to
// a time), and how it plays in Preview: Figma's autoplay, loop and sound.

const clock = (s) => (Number.isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}` : "0:00");
/** "1:05" → 65, "12" → 12, "0:03.5" → 3.5; null for anything else. */
const parseClock = (text) => {
  const m = /^\s*(?:(\d+):)?(\d+(?:\.\d+)?)\s*$/.exec(text);
  return m ? Number(m[1] ?? 0) * 60 + Number(m[2]) : null;
};

function VideoSection() {
  const id = ids()[0];
  const n = node(id);
  const v = useVideo(id);
  const s = videoSettings(n);
  const track = useRef();
  const [drag, setDrag] = useState(false);
  const dur = v && Number.isFinite(v.duration) ? v.duration : 0;
  const t = v ? v.currentTime : 0;
  const playing = Boolean(v && !v.paused);
  const seek = (ev) => {
    if (!v || !dur) return;
    const r = track.current.getBoundingClientRect();
    v.currentTime = Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width)) * dur;
  };
  const play = (k, on, label) => commit([{ op: "set", id, video: { ...s, [k]: on } }], { label });
  const replace = () => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "video/mp4,video/quicktime,video/webm,.mp4,.m4v,.mov,.webm";
    input.onchange = async () => {
      const f = input.files[0];
      if (!f) return;
      try {
        const r = await api(`/api/upload?kind=video&name=${encodeURIComponent(f.name)}`, f, true);
        commit([{ op: "set", id, src: r.path, poster: r.poster ?? null }], { label: "Replace video" });
      } catch (e) {
        fail(e, "Couldn't add the video");
      }
    };
    input.click();
  };
  const frac = dur ? t / dur : 0;
  return html`<${Section} title="Video">
    <div class="bd-src"><span title=${n.src}>${(n.src ?? "").split("/").pop() || "No video"}</span><button class="btn sm" onClick=${replace}>Replace…</button></div>
    <${MediaFitControls} n=${n} />
    <div class="bd-player">
      <button class="icon-btn sm bd-player-play" title=${playing ? "Pause" : "Play it on the canvas"} aria-label=${playing ? "Pause" : "Play"} disabled=${!v} onClick=${() => toggleVideo(id)}><${Icon} n=${playing ? "pause" : "play"} s=${13} /></button>
      <div class="bd-scrub ${drag ? "active" : ""} ${dur ? "" : "off"}" ref=${track}
        onPointerDown=${(e) => {
          if (!dur) return;
          e.preventDefault();
          track.current.setPointerCapture(e.pointerId);
          setDrag(true);
          seek(e);
        }}
        onPointerMove=${(e) => drag && seek(e)} onPointerUp=${() => setDrag(false)} onPointerCancel=${() => setDrag(false)}>
        <div class="bd-scrub-rail"><div class="bd-scrub-fill" style=${{ width: frac * 100 + "%" }}></div></div><div class="bd-scrub-knob" style=${{ left: frac * 100 + "%" }}></div>
      </div>
      <input class="bd-time" value=${clock(t)} title="Go to a time (m:ss)" aria-label="Time" disabled=${!dur} onFocus=${(e) => e.target.select()}
        onKeyDown=${(e) => e.key === "Enter" && e.target.blur()}
        onChange=${(e) => {
          const at = parseClock(e.target.value);
          if (v && at !== null) v.currentTime = Math.min(dur, Math.max(0, at));
          e.target.value = clock(v ? v.currentTime : 0);
        }} /><span class="bd-dur">/ ${clock(dur)}</span>
    </div>
    <div class="bd-video-opts">
      <${Switch} checked=${s.autoplay} label="Autoplay" onChange=${(on) => play("autoplay", on, on ? "Autoplay" : "No autoplay")} />
      <${Switch} checked=${s.loop} label="Loop" onChange=${(on) => play("loop", on, on ? "Loop" : "Play once")} />
      <${Switch} checked=${!s.muted} label="Sound" onChange=${(on) => play("muted", !on, on ? "Sound on" : "Sound off")} />
    </div>
    <p class="bd-note">How it plays in Preview. On the canvas it shows its first frame until you press play.</p>
  <//>`;
}

// ---------------------------------------------------------------------------------------------
// Collapsible "Advanced" CSS section: secondary layout, flex, typography, transforms, clip-path,
// CSS fade masks, outline & interaction — ordered by frequency so primary design stays uncluttered,
// while compact summary pills make every active advanced style immediately visible even when collapsed.

const CLIP_KINDS = [
  { value: "inset", label: "Inset crop" },
  { value: "circle", label: "Circle" },
  { value: "ellipse", label: "Ellipse" },
  { value: "polygon", label: "Polygon" },
  { value: "custom", label: "Custom" },
];
const MASK_FADE_DIRS = [
  { value: "bottom", label: "Fade bottom" },
  { value: "top", label: "Fade top" },
  { value: "right", label: "Fade right" },
  { value: "left", label: "Fade left" },
  { value: "vignette", label: "Vignette" },
  { value: "custom", label: "Custom" },
];
const CURSOR_OPTS = [
  { value: "", label: "Auto" },
  { value: "pointer", label: "Pointer" },
  { value: "default", label: "Default" },
  { value: "text", label: "Text" },
  { value: "grab", label: "Grab" },
  { value: "move", label: "Move" },
  { value: "not-allowed", label: "Not allowed" },
];
const USER_SELECT_OPTS = [
  { value: "", label: "Auto" },
  { value: "none", label: "None" },
  { value: "text", label: "Text" },
  { value: "all", label: "Select all" },
];

function AdvancedSection() {
  const id = ids()[0];
  const n = seen(node(id));
  const s = n?.style ?? {};
  const [open, setOpen] = useState(false);
  const [added, setAdded] = useState({});
  const originRef = useRef();
  const [originOpen, setOriginOpen] = useState(false);
  useEffect(() => {
    setAdded({});
    setOriginOpen(false);
  }, [id]);

  const openBlock = (k) => {
    setAdded((p) => ({ ...p, [k]: true }));
    setOpen(true);
  };
  const closeBlock = (k) => setAdded((p) => ({ ...p, [k]: false }));
  const set = (patch, key) => setStyle(patch, key, [id]);

  const isText = n?.type === "text";
  const isFrame = n?.type === "frame";
  const flexCont = Boolean(n && isFlex(n));
  const abs = Boolean(n && isAbsolute(n));
  const inFlex = Boolean(n?.parent && isFlex(node(n.parent)));

  // Active state detection for every advanced group
  const marg = parseMargins(s);
  const [mFour, toggleMFour] = useEach(marg.uneven, id);
  if (!n) return null;
  const hasMinMax = Boolean(s.minWidth || s.maxWidth || s.minHeight || s.maxHeight);
  const hasRatio = Boolean(s.aspectRatio);
  const hasPos = Boolean(s.zIndex !== undefined || s.position === "sticky" || s.position === "fixed" || (s.position === "relative" && (s.top || s.right || s.bottom || s.left)));
  const edges = parsePositionEdges(s);
  const tf = parseTransformFull(s);
  const hasFlexItem = Boolean(
    !abs &&
      inFlex &&
      ((s.flexShrink !== undefined && s.flexShrink !== "1") ||
        s.order !== undefined ||
        (s.alignSelf && s.alignSelf !== "auto" && s.alignSelf !== "stretch") ||
        (s.flexGrow && s.flexGrow !== "1") ||
        (s.flexBasis && !["0px", "0", "0%", "auto"].includes(s.flexBasis))),
  );
  const dir = s.flexDirection ?? "row";
  const column = dir.startsWith("column");
  const reversed = dir.endsWith("-reverse");
  const justify = s.justifyContent ?? "flex-start";
  const alignIt = s.alignItems ?? "stretch";
  const hasFlexMore = Boolean(flexCont && (reversed || alignIt === "baseline" || (s.alignContent && s.alignContent !== "normal") || justify === "space-around" || justify === "space-evenly"));
  const outline = parseOutline(s);
  const clip = parseClipPath(s.clipPath);
  const fadeMask = parseCssMask(s);
  const hasBox = Boolean(s.boxSizing === "content-box" || s.visibility === "hidden");
  const hasInteract = Boolean(s.isolation === "isolate" || s.cursor || s.pointerEvents || s.userSelect);

  // Text-only advanced groups
  const textGrad = isText && hasTextGradient(s);
  const textStroke = isText ? parseTextStroke(s) : null;
  const textFills = isText ? fillsOf(node(id).style, scopeOf(B.board, id)) : [];
  const textBg = textGrad ? undefined : textFills.find((f) => f.base)?.color;
  const hasTextBg = Boolean(textBg);
  const decoLine = parseTextDecorationLine(s);
  const hasDeco = Boolean(isText && (s.textDecorationColor || s.textDecorationStyle || s.textDecorationThickness || s.textUnderlineOffset));
  const trunc = parseTextTruncation(s);
  const wrapMode = wrapModeOf(s);
  const hasWrap = Boolean(isText && (wrapMode !== "normal" || trunc.mode !== "none" || s.overflowWrap));
  const hasOpenType = Boolean(isText && ((s.fontVariantNumeric && s.fontVariantNumeric !== "normal") || (s.fontVariantCaps && s.fontVariantCaps !== "normal")));
  const hasWordSpace = Boolean(isText && (s.wordSpacing || s.textIndent));

  // Visibility flags (active OR explicitly added by user)
  const show = {
    margin: marg.hasAny || added.margin,
    minmax: hasMinMax || added.minmax,
    ratio: hasRatio || added.ratio,
    pos: hasPos || added.pos,
    pins: added.pins,
    transform: tf.hasAdvanced || added.transform,
    flexItem: (inFlex && !abs && (hasFlexItem || added.flexItem)),
    flexMore: flexCont && (hasFlexMore || added.flexMore),
    outline: Boolean(outline) || added.outline,
    clip: Boolean(clip) || added.clip,
    fadeMask: Boolean(fadeMask) || added.fadeMask,
    textGrad: textGrad || added.textGrad,
    textStroke: Boolean(textStroke) || added.textStroke,
    textBg: hasTextBg || added.textBg,
    deco: hasDeco || added.deco,
    wrap: hasWrap || added.wrap,
    opentype: hasOpenType || added.opentype,
    wordSpace: hasWordSpace || added.wordSpace,
    box: hasBox || added.box,
    interact: hasInteract || added.interact,
  };

  // Compact summary pills for active advanced properties (shown even while collapsed!)
  const pills = [];
  if (marg.hasAny) pills.push({ id: "margin", label: "Margin" });
  if (hasMinMax) pills.push({ id: "minmax", label: s.maxWidth ? `Max W ${s.maxWidth}` : "Min / Max" });
  if (hasRatio) pills.push({ id: "ratio", label: s.aspectRatio });
  if (hasPos) pills.push({ id: "pos", label: s.zIndex !== undefined ? `Z ${s.zIndex}` : s.position });
  if (tf.hasAdvanced) pills.push({ id: "transform", label: tf.rotX || tf.rotY || tf.perspective ? "3D transform" : "Transform" });
  if (hasFlexItem) pills.push({ id: "flexItem", label: "Flex item" });
  if (hasFlexMore) pills.push({ id: "flexMore", label: reversed ? "Reverse" : "Flex align" });
  if (outline) pills.push({ id: "outline", label: "Outline" });
  if (clip) pills.push({ id: "clip", label: `Clip: ${clip.kind}` });
  if (fadeMask) pills.push({ id: "fadeMask", label: "Fade mask" });
  if (textGrad) pills.push({ id: "textGrad", label: "Gradient text" });
  if (textStroke) pills.push({ id: "textStroke", label: "Text stroke" });
  if (hasTextBg) pills.push({ id: "textBg", label: "Text fill" });
  if (hasDeco) pills.push({ id: "deco", label: s.textDecorationStyle || "Decoration" });
  if (hasWrap) pills.push({ id: "wrap", label: trunc.mode === "clamp" ? `Clamp ${trunc.lines}` : trunc.mode === "ellipsis" ? "Ellipsis" : wrapMode });
  if (hasOpenType) pills.push({ id: "opentype", label: s.fontVariantNumeric === "tabular-nums" ? "Tabular" : "OpenType" });
  if (hasWordSpace) pills.push({ id: "wordSpace", label: "Spacing" });
  if (hasBox) pills.push({ id: "box", label: s.visibility === "hidden" ? "Hidden" : "Content box" });
  if (hasInteract) pills.push({ id: "interact", label: s.cursor ? `Cursor: ${s.cursor}` : "Interaction" });

  // "+" Add advanced property menu
  const addItems = [
    { id: "margin", label: "Margin", hint: "outer space", active: show.margin, onAdd: () => openBlock("margin") },
    { id: "minmax", label: "Min / Max size", hint: "constraints", active: show.minmax, onAdd: () => openBlock("minmax") },
    { id: "ratio", label: "Aspect ratio", hint: "16 / 9", active: show.ratio, onAdd: () => (openBlock("ratio"), set({ aspectRatio: "16 / 9" })) },
    { id: "pos", label: "Position & Z-index", hint: "sticky, z", active: show.pos, onAdd: () => openBlock("pos") },
    { id: "transform", label: "Transform & 3D", hint: "skew, scale, 3D", active: show.transform, onAdd: () => openBlock("transform") },
    ...(inFlex && !abs ? [{ id: "flexItem", label: "Flex item", hint: "shrink, order", active: show.flexItem, onAdd: () => openBlock("flexItem") }] : []),
    ...(flexCont ? [{ id: "flexMore", label: "Flex reverse & distribute", active: show.flexMore, onAdd: () => openBlock("flexMore") }] : []),
    ...(isFrame && !flexCont && !isGrid(n) && !sides(s, "padding", PAD_KEYS).some((v) => v > 0)
      ? [{ id: "padding", label: "Padding", hint: "inner space", active: false, onAdd: () => set({ padding: "16px" }) }]
      : []),
    { id: "outline", label: "Outline", hint: "focus ring", active: show.outline, onAdd: () => (openBlock("outline"), set({ outline: "2px solid #4c8dff" })) },
    { id: "clip", label: "Clip path", hint: "crop, shape", active: show.clip, onAdd: () => (openBlock("clip"), set({ clipPath: "inset(0% 0% 0% 0% round 12px)" })) },
    { id: "fadeMask", label: "Fade mask", hint: "gradient edge", active: show.fadeMask, onAdd: () => (openBlock("fadeMask"), set(cssMaskToStyle({ kind: "bottom", start: 60, end: 100 }))) },
    ...(isText
      ? [
          {
            id: "textGrad",
            label: "Gradient text",
            hint: "clip fill",
            active: show.textGrad,
            onAdd: () => (
              openBlock("textGrad"),
              set({ backgroundImage: "linear-gradient(90deg, #4c8dff 0%, #d7ff3f 100%)", backgroundClip: "text", WebkitBackgroundClip: "text", webkitBackgroundClip: null, WebkitTextFillColor: "transparent", webkitTextFillColor: null })
            ),
          },
          { id: "textStroke", label: "Text stroke", hint: "outline", active: show.textStroke, onAdd: () => (openBlock("textStroke"), set(textStrokeToStyle({ width: 1, color: "#000000" }))) },
          { id: "textBg", label: "Text background", hint: "highlight", active: show.textBg, onAdd: () => (openBlock("textBg"), set({ backgroundColor: "rgba(215, 255, 63, 0.25)" })) },
          { id: "wrap", label: "Wrapping & truncate", hint: "ellipsis / clamp", active: show.wrap, onAdd: () => openBlock("wrap") },
          { id: "deco", label: "Decoration style", hint: "wavy, offset", active: show.deco, onAdd: () => (openBlock("deco"), decoLine === "none" && set(textDecorationLineToStyle(s, "underline"))) },
          { id: "opentype", label: "Numeric & small caps", hint: "tabular-nums", active: show.opentype, onAdd: () => openBlock("opentype") },
          { id: "wordSpace", label: "Word spacing & indent", active: show.wordSpace, onAdd: () => openBlock("wordSpace") },
        ]
      : []),
    { id: "box", label: "Box sizing & visibility", active: show.box, onAdd: () => openBlock("box") },
    { id: "interact", label: "Cursor & interaction", hint: "isolate, select", active: show.interact, onAdd: () => openBlock("interact") },
  ];

  const mv = marg.values;
  const autoCenterX = mv[1] === "auto" && mv[3] === "auto";
  const mSides = ["top", "right", "bottom", "left"];
  const hoverMargin = (side) => ({ onPointerEnter: () => setInspectHover({ id, kind: "margin", side }), onPointerLeave: clearInspectHover });
  const setTf = (patch, key) => set(formatTransformFull({ ...tf, ...patch }), key);
  const setClip = (next, key) => set({ clipPath: formatClipPath(next) }, key);
  const setOutline = (next, key) =>
    set(
      {
        outline: next ? `${next.width}px ${next.style} ${next.color}` : null,
        outlineWidth: null,
        outlineStyle: null,
        outlineColor: null,
        ...(next ? {} : { outlineOffset: null }),
      },
      key,
    );
  const setDir = (base, rev) => set({ flexDirection: rev ? `${base}-reverse` : base === "row" ? null : "column" });

  // Gradient text parsed into FillSection's gradient editor format
  const gradFill = textGrad ? textFills.find((f) => !f.base) : null;
  const setGradFill = (patch, key) => {
    const next = { ...(gradFill?.stops ? gradFill : { kind: "linear", angle: 90, stops: [{ color: "#4c8dff", pos: 0 }, { color: "#d7ff3f", pos: 100 }] }), raw: undefined, ...("angle" in patch ? { to: undefined } : {}), ...patch };
    set({ background: null, backgroundImage: imageCss(next), backgroundClip: "text", WebkitBackgroundClip: "text", webkitBackgroundClip: null, WebkitTextFillColor: "transparent", webkitTextFillColor: null }, key);
  };

  const anyShown = Object.values(show).some(Boolean);
  return html`<section class="section collapsible ${open ? "" : "closed"}" data-advanced-sec="1">
    <div class="section-head" onClick=${() => setOpen(!open)} data-adv-toggle="1">
      <${Icon} n="down" s=${12} class="chev" />
      <h3>Advanced${pills.length > 0 && html` <span class="count">${pills.length}</span>`}</h3>
      <div class="hstack" onClick=${(e) => e.stopPropagation()}>
        <${AddPropMenu} testId="advanced" title="Add advanced CSS property (margin, min/max, 3D transform, clip-path, outline…)" items=${addItems} />
      </div>
    </div>
    ${!open && pills.length > 0 &&
    html`<div class="bd-adv-pills" data-adv-pills="1">
      ${pills.map((p) => html`<button type="button" key=${p.id} class="bd-adv-pill" data-adv-pill=${p.id} title="Click to edit in Advanced" onClick=${() => setOpen(true)}>${p.label}</button>`)}
    </div>`}
    ${open &&
    html`<div class="bd-adv-body" data-adv-body="1">
      ${!anyShown && html`<p class="bd-note">Click <b>+</b> to add Margin, Min/Max, Aspect ratio, Position & Z, Transform 3D, Clip path, Fade mask, or Outline.</p>`}

      ${show.margin &&
      html`<div class="bd-opt-block" data-opt-margin="1" onPointerLeave=${clearInspectHover}>
        <div class="bd-opt-head">
          <span>Margin</span>
          <div class="hstack">
            <button type="button" class="bd-mini-pill ${autoCenterX ? "on" : ""}" title="Center horizontally (margin-left/right: auto)" onClick=${() => set(marginsToStyle([mv[0], autoCenterX ? 0 : "auto", mv[2], autoCenterX ? 0 : "auto"]))}>Auto X</button>
            <button type="button" class="icon-btn sm" title="Clear margin" onClick=${() => (closeBlock("margin"), clearInspectHover(), set(marginsToStyle([0, 0, 0, 0])))}><${Icon} n="x" s=${11} /></button>
          </div>
        </div>
        <div class="bd-pads ${mFour ? "four" : ""}">
          ${mFour
            ? ["Top", "Right", "Bottom", "Left"].map((lbl, i) => html`<div class="bd-hwrap" ...${hoverMargin(mSides[i])}><${MarginField} label=${lbl[0]} title=${`${lbl} margin (px or auto)`} value=${mv[i]} onChange=${(v) => set(marginsToStyle(mv.map((val, j) => (j === i ? v : val))), `m${i}`)} /></div>`)
            : html`<div class="bd-hwrap" ...${hoverMargin("x")}><${MarginField} label=${html`<${Icon} n="padX" s=${13} />`} title="Margin left & right (px or auto)" value=${mv[1] === mv[3] ? mv[1] : undefined} onChange=${(v) => set(marginsToStyle([mv[0], v, mv[2], v]), "mx")} /></div>
              <div class="bd-hwrap" ...${hoverMargin("y")}><${MarginField} label=${html`<${Icon} n="padY" s=${13} />`} title="Margin top & bottom (px or auto)" value=${mv[0] === mv[2] ? mv[0] : undefined} onChange=${(v) => set(marginsToStyle([v, mv[1], v, mv[3]]), "my")} /></div>`}
          <button class="icon-btn sm ${mFour ? "on" : ""}" title="Each side" onClick=${toggleMFour}><${Icon} n="sides" s=${14} /></button>
        </div>
      </div>`}

      ${show.minmax &&
      html`<div class="bd-opt-block" data-opt-minmax="1">
        <div class="bd-opt-head"><span>Min / Max size</span><button type="button" class="icon-btn sm" title="Clear min/max constraints" onClick=${() => (closeBlock("minmax"), set({ minWidth: null, maxWidth: null, minHeight: null, maxHeight: null }))}><${Icon} n="x" s=${11} /></button></div>
        <div class="grid2">
          <${LimitField} label="Min W" title="Minimum width (min-width)" value=${s.minWidth} onChange=${(v) => set({ minWidth: v }, "minw")} />
          <${LimitField} label="Max W" title="Maximum width (max-width)" value=${s.maxWidth} onChange=${(v) => set({ maxWidth: v }, "maxw")} />
          <${LimitField} label="Min H" title="Minimum height (min-height)" value=${s.minHeight} onChange=${(v) => set({ minHeight: v }, "minh")} />
          <${LimitField} label="Max H" title="Maximum height (max-height)" value=${s.maxHeight} onChange=${(v) => set({ maxHeight: v }, "maxh")} />
        </div>
      </div>`}

      ${show.ratio &&
      html`<div class="bd-opt-block" data-opt-ratio="1">
        <div class="bd-opt-head"><span>Aspect ratio</span><button type="button" class="icon-btn sm" title="Remove aspect ratio" onClick=${() => (closeBlock("ratio"), set({ aspectRatio: null }))}><${Icon} n="x" s=${11} /></button></div>
        <div class="grid2">
          <${Dropdown} value=${RATIO_PRESETS.some((p) => p.value === s.aspectRatio) ? s.aspectRatio : ""} options=${RATIO_PRESETS} onChange=${(v) => v && set({ aspectRatio: v })} />
          <${CssInput} label="Ratio" title="CSS aspect-ratio (e.g. 16 / 9)" value=${s.aspectRatio ?? ""} placeholder="16 / 9" prop="aspectRatio" onChange=${(v) => set({ aspectRatio: v || null })} />
        </div>
      </div>`}

      ${show.pos &&
      html`<div class="bd-opt-block" data-opt-pos="1">
        <div class="bd-opt-head"><span>Position & Z-index</span><button type="button" class="icon-btn sm" title="Reset position and z-index" onClick=${() => (closeBlock("pos"), set({ position: null, zIndex: null }))}><${Icon} n="x" s=${11} /></button></div>
        <div class="grid2">
          <${Dropdown} value=${s.position ?? "static"} options=${POSITION_OPTIONS} title="CSS position" onChange=${(v) => set({ position: v === "static" ? null : v })} />
          <${Num} label="Z" title="Stacking order (z-index)" value=${s.zIndex !== undefined ? Number(s.zIndex) : undefined} placeholder="auto" onChange=${(v) => set({ zIndex: v === undefined ? null : String(Math.round(v)) }, "z")} />
        </div>
      </div>`}

      ${show.transform &&
      html`<div class="bd-opt-block" data-opt-transform="1">
        <div class="bd-opt-head">
          <span>Transform & 3D</span>
          <div class="hstack">
            <button type="button" ref=${originRef} class="bd-mini-pill ${tf.origin ? "on" : ""}" title="Transform origin (pivot point)" onClick=${() => setOriginOpen(!originOpen)}>Origin</button>
            <button type="button" class="icon-btn sm" title="Reset transform and origin" onClick=${() => (closeBlock("transform"), set({ transform: null, transformOrigin: null, translate: null, scale: null, rotate: null, perspective: null }))}><${Icon} n="x" s=${11} /></button>
          </div>
        </div>
        ${originOpen &&
        html`<${Popover} anchor=${originRef.current} onClose=${() => setOriginOpen(false)} width=${232} align="end">
          <div class="bd-pop-edit">
            <div class="bd-opt-head"><span>Transform origin</span>${tf.origin && html`<button type="button" class="bd-mini-pill" onClick=${() => setTf({ origin: "" })}>Reset</button>`}</div>
            <${FocalControl} value=${tf.origin || "center"} onChange=${(orig, k) => setTf({ origin: orig ?? "" }, k)} />
          </div>
        <//>`}
        <div class="grid2">
          <${Num} label="TX" title="Translate X (px)" value=${tf.tx} onChange=${(v) => setTf({ tx: v ?? 0 }, "tx")} />
          <${Num} label="TY" title="Translate Y (px)" value=${tf.ty} onChange=${(v) => setTf({ ty: v ?? 0 }, "ty")} />
          <${Num} label="SX" title="Scale X" value=${tf.sx} step=${0.05} digits=${2} onChange=${(v) => setTf({ sx: v ?? 1 }, "sx")} />
          <${Num} label="SY" title="Scale Y" value=${tf.sy} step=${0.05} digits=${2} onChange=${(v) => setTf({ sy: v ?? 1 }, "sy")} />
          <${Num} label="Skew X" title="Skew X (deg)" unit="°" value=${tf.skewX} onChange=${(v) => setTf({ skewX: v ?? 0 }, "skx")} />
          <${Num} label="Skew Y" title="Skew Y (deg)" unit="°" value=${tf.skewY} onChange=${(v) => setTf({ skewY: v ?? 0 }, "sky")} />
          <${Num} label="Tilt X" title="3D rotateX (deg)" unit="°" value=${tf.rotX} onChange=${(v) => setTf({ rotX: v ?? 0, perspective: tf.perspective || (v ? 800 : 0) }, "rx")} />
          <${Num} label="Tilt Y" title="3D rotateY (deg)" unit="°" value=${tf.rotY} onChange=${(v) => setTf({ rotY: v ?? 0, perspective: tf.perspective || (v ? 800 : 0) }, "ry")} />
        </div>
        <div class="grid2">
          <${Num} label="Persp" title="3D perspective distance (px)" value=${tf.perspective} min=${0} step=${50} placeholder="none" onChange=${(v) => setTf({ perspective: v ?? 0 }, "persp")} />
        </div>
        ${tf.extra && html`<${CssInput} label="Also" title="The rest of its transform, as CSS" value=${tf.extra} prop="transform" hint="Try translate(-50%, -50%)." onChange=${(v) => setTf({ extra: v })} />`}
      </div>`}

      ${show.flexItem &&
      html`<div class="bd-opt-block" data-flex-item="1">
        <div class="bd-opt-head"><span>Flex item</span><button type="button" class="icon-btn sm" title="Reset flex item overrides" onClick=${() => (closeBlock("flexItem"), set({ alignSelf: null, order: null, flexGrow: null, flexShrink: null, flexBasis: null }))}><${Icon} n="x" s=${11} /></button></div>
        <div class="grid2">
          <${Dropdown} value=${s.alignSelf ?? "auto"} options=${ALIGN_SELF_OPTS} title="Self alignment (align-self)" onChange=${(v) => set({ alignSelf: v === "auto" ? null : v })} />
          <${Num} label="Order" title="Visual order in flex container (order)" value=${s.order !== undefined ? Number(s.order) : undefined} placeholder="0" onChange=${(v) => set({ order: v === undefined || v === 0 ? null : String(Math.round(v)) }, "ord")} />
          <${Num} label="Grow" title="Flex grow factor (flex-grow)" value=${s.flexGrow !== undefined ? Number(s.flexGrow) : undefined} placeholder="0" min=${0} step=${0.5} digits=${1} onChange=${(v) => set({ flexGrow: v === undefined || v === 0 ? null : String(v) }, "fg")} />
          <${Num} label="Shrink" title="Flex shrink factor (0 prevents shrinking)" value=${s.flexShrink !== undefined ? Number(s.flexShrink) : undefined} placeholder="1" min=${0} step=${0.5} digits=${1} onChange=${(v) => set({ flexShrink: v === undefined ? null : String(v) }, "fs")} />
        </div>
        <${CssInput} label="Basis" title="Initial main size (flex-basis)" value=${s.flexBasis ?? ""} placeholder="auto" prop="flexBasis" onChange=${(v) => set({ flexBasis: v || null })} />
      </div>`}

      ${show.flexMore &&
      html`<div class="bd-opt-block" data-flex-more="1">
        <div class="bd-opt-head"><span>Flex layout</span><button type="button" class="icon-btn sm" title="Reset advanced flex alignment" onClick=${() => (closeBlock("flexMore"), set({ flexDirection: column ? "column" : null, justifyContent: null, alignItems: null, alignContent: null }))}><${Icon} n="x" s=${11} /></button></div>
        <label class="bd-check"><input type="checkbox" checked=${reversed} onChange=${(e) => setDir(column ? "column" : "row", e.target.checked)} />Reverse order (${column ? "column-reverse" : "row-reverse"})</label>
        <div class="bd-grid-content">
          <span>Distribute</span><${Dropdown} value=${justify} options=${[{ value: "flex-start", label: "Start" }, { value: "center", label: "Center" }, { value: "flex-end", label: "End" }, { value: "space-between", label: "Space between" }, { value: "space-around", label: "Space around" }, { value: "space-evenly", label: "Space evenly" }]} onChange=${(v) => set({ justifyContent: v === "flex-start" ? null : v })} />
          <span>Cross align</span><${Dropdown} value=${alignIt} options=${[{ value: "stretch", label: "Stretch" }, { value: "flex-start", label: "Start" }, { value: "center", label: "Center" }, { value: "flex-end", label: "End" }, { value: "baseline", label: "Baseline" }]} onChange=${(v) => set({ alignItems: v === "stretch" ? null : v })} />
          ${s.flexWrap === "wrap" && html`<span>Wrap lines</span><${Dropdown} value=${s.alignContent ?? "normal"} options=${CONTENT} onChange=${(v) => set({ alignContent: v === "normal" ? null : v })} />`}
        </div>
      </div>`}

      ${show.outline &&
      html`<div class="bd-opt-block" data-opt-outline="1">
        <div class="bd-opt-head"><span>Outline</span><button type="button" class="icon-btn sm" title="Remove outline" onClick=${() => (closeBlock("outline"), setOutline(null))}><${Icon} n="x" s=${11} /></button></div>
        ${outline &&
        html`<div class="bd-line">
            <${BoardColor} value=${outline.color === "currentColor" ? undefined : outline.color} auto="Text colour" onChange=${(c) => setOutline({ ...outline, color: c ?? "currentColor" }, "outlinec")} />
            <${Num} label="W" title="Outline width" value=${outline.width} min=${0} step=${0.5} digits=${1} onChange=${(v) => (v === 0 ? setOutline(null) : setOutline({ ...outline, width: v ?? 1 }, "outlinew"))} />
          </div>
          <div class="grid2">
            <${Dropdown} value=${outline.style} options=${borderStyleOpts(outline.style)} onChange=${(v) => setOutline({ ...outline, style: v })} />
            <${Num} label="Gap" title="Outline offset (px)" value=${px(s.outlineOffset) ?? 0} onChange=${(v) => set({ outlineOffset: v ? `${v}px` : null }, "oo")} />
          </div>`}
      </div>`}

      ${show.clip &&
      html`<div class="bd-opt-block" data-opt-clip="1">
        <div class="bd-opt-head"><span>Clip path</span><button type="button" class="icon-btn sm" title="Remove clip-path" onClick=${() => (closeBlock("clip"), set({ clipPath: null }))}><${Icon} n="x" s=${11} /></button></div>
        ${(() => {
          const cur = clip ?? { kind: "inset", top: 0, right: 0, bottom: 0, left: 0, round: 0 };
          const switchKind = (k) => {
            if (k === "inset") setClip({ kind: "inset", top: 0, right: 0, bottom: 0, left: 0, round: 12 });
            else if (k === "circle") setClip({ kind: "circle", r: 50, x: 50, y: 50 });
            else if (k === "ellipse") setClip({ kind: "ellipse", rx: 50, ry: 40, x: 50, y: 50 });
            else if (k === "polygon") setClip({ kind: "polygon", raw: CLIP_POLYGON_PRESETS[0].css });
            else setClip({ kind: "custom", raw: cur.raw ?? "inset(0%)" });
          };
          return html`<${Dropdown} value=${cur.kind} options=${CLIP_KINDS} onChange=${switchKind} />
            ${cur.kind === "inset" &&
            html`<div class="grid2">
              <${Num} label="T" unit="%" value=${cur.top} min=${0} max=${100} onChange=${(v) => setClip({ ...cur, top: v ?? 0 }, "ct")} />
              <${Num} label="R" unit="%" value=${cur.right} min=${0} max=${100} onChange=${(v) => setClip({ ...cur, right: v ?? 0 }, "cr")} />
              <${Num} label="B" unit="%" value=${cur.bottom} min=${0} max=${100} onChange=${(v) => setClip({ ...cur, bottom: v ?? 0 }, "cb")} />
              <${Num} label="L" unit="%" value=${cur.left} min=${0} max=${100} onChange=${(v) => setClip({ ...cur, left: v ?? 0 }, "cl")} />
              <${Num} label="Rad" unit="px" value=${cur.round} min=${0} onChange=${(v) => setClip({ ...cur, round: v ?? 0 }, "crad")} />
            </div>`}
            ${cur.kind === "circle" &&
            html`<div class="grid2">
              <${Num} label="R" unit="%" value=${cur.r} min=${0} max=${100} onChange=${(v) => setClip({ ...cur, r: v ?? 50 }, "cr")} />
              <${Num} label="X" unit="%" value=${cur.x} min=${0} max=${100} onChange=${(v) => setClip({ ...cur, x: v ?? 50 }, "cx")} />
              <${Num} label="Y" unit="%" value=${cur.y} min=${0} max=${100} onChange=${(v) => setClip({ ...cur, y: v ?? 50 }, "cy")} />
            </div>`}
            ${cur.kind === "ellipse" &&
            html`<div class="grid2">
              <${Num} label="RX" unit="%" value=${cur.rx} min=${0} max=${100} onChange=${(v) => setClip({ ...cur, rx: v ?? 50 }, "crx")} />
              <${Num} label="RY" unit="%" value=${cur.ry} min=${0} max=${100} onChange=${(v) => setClip({ ...cur, ry: v ?? 40 }, "cry")} />
              <${Num} label="X" unit="%" value=${cur.x} min=${0} max=${100} onChange=${(v) => setClip({ ...cur, x: v ?? 50 }, "cx")} />
              <${Num} label="Y" unit="%" value=${cur.y} min=${0} max=${100} onChange=${(v) => setClip({ ...cur, y: v ?? 50 }, "cy")} />
            </div>`}
            ${cur.kind === "polygon" &&
            html`<div class="bd-adv-pills">${CLIP_POLYGON_PRESETS.map((p) => html`<button type="button" key=${p.id} class="bd-adv-pill ${cur.raw === p.css ? "on" : ""}" onClick=${() => setClip({ kind: "polygon", raw: p.css })}>${p.label}</button>`)}</div>
              <${CssInput} label="CSS" value=${cur.raw ?? ""} prop="clipPath" onChange=${(v) => set({ clipPath: v || null })} />`}
            ${cur.kind === "custom" && html`<${CssInput} label="CSS" value=${cur.raw ?? ""} prop="clipPath" onChange=${(v) => set({ clipPath: v || null })} />`}`;
        })()}
      </div>`}

      ${show.fadeMask &&
      html`<div class="bd-opt-block" data-opt-fademask="1">
        <div class="bd-opt-head"><span>Fade mask</span><button type="button" class="icon-btn sm" title="Remove CSS fade mask" onClick=${() => (closeBlock("fadeMask"), set(cssMaskToStyle(null)))}><${Icon} n="x" s=${11} /></button></div>
        ${(() => {
          const m = fadeMask ?? { kind: "bottom", start: 60, end: 100 };
          return html`<${Dropdown} value=${m.kind} options=${MASK_FADE_DIRS} onChange=${(kind) => set(cssMaskToStyle({ ...m, kind }))} />
            ${m.kind === "custom"
              ? html`<${CssInput} label="CSS" value=${m.raw ?? ""} prop="maskImage" onChange=${(v) => set(cssMaskToStyle(v ? { kind: "custom", raw: v } : null))} />`
              : html`<div class="grid2">
                  <${Num} label="Start" unit="%" value=${m.start} min=${0} max=${100} onChange=${(v) => set(cssMaskToStyle({ ...m, start: v ?? 0 }), "ms")} />
                  <${Num} label="End" unit="%" value=${m.end} min=${0} max=${100} onChange=${(v) => set(cssMaskToStyle({ ...m, end: v ?? 100 }), "me")} />
                </div>`}`;
        })()}
      </div>`}

      ${isText && show.textGrad &&
      html`<div class="bd-opt-block" data-opt-textgrad="1">
        <div class="bd-opt-head"><span>Gradient text</span><button type="button" class="icon-btn sm" title="Remove gradient text" onClick=${() => (closeBlock("textGrad"), set({ background: null, backgroundImage: null, backgroundClip: null, WebkitBackgroundClip: null, webkitBackgroundClip: null, WebkitTextFillColor: null, webkitTextFillColor: null }))}><${Icon} n="x" s=${11} /></button></div>
        ${gradFill &&
        html`<${PopRow} swatch=${fillSwatch(gradFill, scopeOf(B.board, id), srcUrl)} label=${gradFill.kind === "token" ? fillLabel(gradFill) : "Gradient fill"} sub=${fillSub(gradFill)} removeTitle="Remove gradient text" onRemove=${() => (closeBlock("textGrad"), set({ background: null, backgroundImage: null, backgroundClip: null, WebkitBackgroundClip: null, webkitBackgroundClip: null, WebkitTextFillColor: null, webkitTextFillColor: null }))}>
          ${gradFill.kind === "token"
            ? html`<${FromToken} token=${gradFill.token} swatch=${fillSwatch(gradFill, scopeOf(B.board, id), srcUrl)} onDetach=${() => setGradFill({ ...gradFill.layers[0] })} />`
            : gradFill.stops
              ? html`<${Gradient} f=${gradFill} set=${setGradFill} />`
              : html`<p class="bd-note bd-mono">${imageCss(gradFill)}</p>`}
        <//>`}
      </div>`}

      ${isText && show.textStroke &&
      html`<div class="bd-opt-block" data-opt-textstroke="1">
        <div class="bd-opt-head"><span>Text stroke</span><button type="button" class="icon-btn sm" title="Remove text stroke" onClick=${() => (closeBlock("textStroke"), set(textStrokeToStyle(null)))}><${Icon} n="x" s=${11} /></button></div>
        ${(() => {
          const ts = textStroke ?? { width: 1, color: "#000000" };
          return html`<div class="bd-line">
            <${BoardColor} value=${ts.color === "currentColor" ? undefined : ts.color} auto="Text colour" onChange=${(c) => set(textStrokeToStyle({ ...ts, color: c ?? "currentColor" }), "tsc")} />
            <${Num} label="W" value=${ts.width} min=${0} step=${0.5} digits=${1} onChange=${(v) => set(textStrokeToStyle(v ? { ...ts, width: v } : null), "tsw")} />
          </div>`;
        })()}
      </div>`}

      ${isText && show.textBg &&
      html`<div class="bd-opt-block" data-opt-textbg="1">
        <div class="bd-opt-head"><span>Text background</span><button type="button" class="icon-btn sm" title="Remove text background" onClick=${() => (closeBlock("textBg"), set({ background: null, backgroundColor: null }))}><${Icon} n="x" s=${11} /></button></div>
        <${BoardColor} value=${textBg} auto="None" onChange=${(c) => set({ background: null, backgroundColor: c ?? null }, "tbg")} />
      </div>`}

      ${isText && show.deco &&
      html`<div class="bd-opt-block" data-opt-deco="1">
        <div class="bd-opt-head"><span>Decoration style</span><button type="button" class="icon-btn sm" title="Clear decoration style" onClick=${() => (closeBlock("deco"), set({ textDecorationColor: null, textDecorationStyle: null, textDecorationThickness: null, textUnderlineOffset: null }))}><${Icon} n="x" s=${11} /></button></div>
        <div class="grid2">
          <${BoardColor} value=${s.textDecorationColor} auto="Text colour" onChange=${(c) => set({ textDecorationColor: c ?? null, ...(decoLine !== "none" ? { textDecoration: null, textDecorationLine: decoLine } : {}) }, "dc")} />
          <${Dropdown} value=${s.textDecorationStyle ?? "solid"} options=${DECO_STYLES} onChange=${(v) => set({ textDecorationStyle: v === "solid" ? null : v, ...(decoLine !== "none" ? { textDecoration: null, textDecorationLine: decoLine } : {}) })} />
          <${Num} label="Thick" title="Decoration thickness (px)" value=${px(s.textDecorationThickness)} placeholder="auto" min=${0.5} step=${0.5} digits=${1} onChange=${(v) => set({ textDecorationThickness: v ? `${v}px` : null }, "dt")} />
          <${Num} label="Offset" title="Underline offset (px)" value=${px(s.textUnderlineOffset)} placeholder="auto" step=${0.5} digits=${1} onChange=${(v) => set({ textUnderlineOffset: v !== undefined ? `${v}px` : null }, "do")} />
        </div>
      </div>`}

      ${isText && show.wrap &&
      html`<div class="bd-opt-block" data-opt-wrap="1">
        <div class="bd-opt-head"><span>Wrapping & truncate</span><button type="button" class="icon-btn sm" title="Reset wrapping and truncation" onClick=${() => (closeBlock("wrap"), set({ ...wrapModeStyle("normal"), ...textTruncationToStyle("none"), overflowWrap: null }))}><${Icon} n="x" s=${11} /></button></div>
        <div class="grid2">
          <${Dropdown} value=${wrapMode} options=${WRAP_MODES} title="Text wrapping (white-space / text-wrap)" onChange=${(v) => set(wrapModeStyle(v))} />
          <${Dropdown} value=${trunc.mode} options=${[{ value: "none", label: "No truncate" }, { value: "ellipsis", label: "Single line (…)" }, { value: "clamp", label: "Clamp lines" }]} title="Text truncation" onChange=${(v) => set(textTruncationToStyle(v, trunc.lines))} />
        </div>
        ${trunc.mode === "clamp" &&
        html`<div class="grid2">
          <${Num} label="Lines" title="Max visible lines (-webkit-line-clamp)" value=${trunc.lines} min=${1} max=${20} onChange=${(v) => v && set(textTruncationToStyle("clamp", v), "lc")} />
        </div>`}
      </div>`}

      ${isText && show.opentype &&
      html`<div class="bd-opt-block" data-opt-opentype="1">
        <div class="bd-opt-head"><span>OpenType</span><button type="button" class="icon-btn sm" title="Reset numeric & caps" onClick=${() => (closeBlock("opentype"), set({ fontVariantNumeric: null, fontVariantCaps: null }))}><${Icon} n="x" s=${11} /></button></div>
        <div class="grid2">
          <${Dropdown} value=${s.fontVariantNumeric ?? "normal"} options=${NUM_VARIANTS} title="Numeric figures (font-variant-numeric)" onChange=${(v) => set({ fontVariantNumeric: v === "normal" ? null : v })} />
          <${Dropdown} value=${s.fontVariantCaps ?? "normal"} options=${CAPS_VARIANTS} title="Capitals (font-variant-caps)" onChange=${(v) => set({ fontVariantCaps: v === "normal" ? null : v })} />
        </div>
      </div>`}

      ${isText && show.wordSpace &&
      html`<div class="bd-opt-block" data-opt-spacing="1">
        <div class="bd-opt-head"><span>Word spacing & indent</span><button type="button" class="icon-btn sm" title="Clear word spacing and indent" onClick=${() => (closeBlock("wordSpace"), set({ wordSpacing: null, textIndent: null }))}><${Icon} n="x" s=${11} /></button></div>
        <div class="grid2">
          <${Num} label="Word" title="Word spacing (px)" value=${px(s.wordSpacing) ?? 0} step=${0.5} digits=${1} onChange=${(v) => set({ wordSpacing: v ? `${v}px` : null }, "ws")} />
          <${Num} label="Indent" title="First-line indent (px)" value=${px(s.textIndent) ?? 0} onChange=${(v) => set({ textIndent: v ? `${v}px` : null }, "ti")} />
        </div>
      </div>`}

      ${show.box &&
      html`<div class="bd-opt-block" data-opt-box="1">
        <div class="bd-opt-head"><span>Box & visibility</span><button type="button" class="icon-btn sm" title="Reset box sizing and visibility" onClick=${() => (closeBlock("box"), set({ boxSizing: null, visibility: null }))}><${Icon} n="x" s=${11} /></button></div>
        <div class="grid2">
          <${Dropdown} value=${s.boxSizing ?? "border-box"} options=${[{ value: "border-box", label: "Border box" }, { value: "content-box", label: "Content box" }]} onChange=${(v) => set({ boxSizing: v === "border-box" ? null : v })} />
          <${Dropdown} value=${s.visibility ?? "visible"} options=${[{ value: "visible", label: "Visible" }, { value: "hidden", label: "Hidden" }]} onChange=${(v) => set({ visibility: v === "visible" ? null : v })} />
        </div>
      </div>`}

      ${show.interact &&
      html`<div class="bd-opt-block" data-opt-interact="1">
        <div class="bd-opt-head"><span>Cursor & interaction</span><button type="button" class="icon-btn sm" title="Reset interaction styles" onClick=${() => (closeBlock("interact"), set({ isolation: null, cursor: null, pointerEvents: null, userSelect: null }))}><${Icon} n="x" s=${11} /></button></div>
        <div class="grid2">
          <${Dropdown} value=${s.cursor ?? ""} options=${CURSOR_OPTS} title="CSS cursor" onChange=${(v) => set({ cursor: v || null })} />
          <${Dropdown} value=${s.userSelect ?? ""} options=${USER_SELECT_OPTS} title="Text selection (user-select)" onChange=${(v) => set({ userSelect: v || null })} />
        </div>
        <div class="bd-flex-opts">
          <label class="bd-check"><input type="checkbox" checked=${s.isolation === "isolate"} onChange=${(e) => set({ isolation: e.target.checked ? "isolate" : null })} />Isolate blend</label>
          <label class="bd-check"><input type="checkbox" checked=${s.pointerEvents === "none"} onChange=${(e) => set({ pointerEvents: e.target.checked ? "none" : null })} />Ignore clicks</label>
        </div>
      </div>`}
    </div>`}
  </section>`;
}

// ---------------------------------------------------------------------------------------------
// Zero-mystery "Other styles" (unhandled CSS surfaced automatically) & full CSS editor

/** One editable CSS property row, with an inline color swatch picker if its value holds a color. */
function CssPropRow({ propKey, value, onChange, onRemove }) {
  const [draft, setDraft] = useState(null);
  const [pickOpen, setPickOpen] = useState(false);
  const swatchRef = useRef();
  const prop = kebabProp(propKey);
  const color = firstColorIn(value);
  const commitDraft = (text) => {
    setDraft(null);
    const next = text.trim();
    if (next === value) return;
    if (!next) onRemove();
    else onChange(next);
  };
  const swapColor = (c) => {
    if (!c || !color) return;
    const next = String(value).replace(color, c);
    onChange(next, `oc:${propKey}`);
  };
  return html`<div class="bd-other-row" data-css-prop=${prop}>
    <span class="bd-other-k" title=${prop}>${prop}</span>
    <div class="bd-other-v">
      ${color &&
      html`<button type="button" ref=${swatchRef} class="bd-other-swatch" title=${`Pick colour (${color})`} style=${{ background: `${solidSwatch(paint(color))}, ${CHECK}` }} onClick=${() => setPickOpen(!pickOpen)}></button>`}
      <input class="bd-mono" value=${draft ?? value} spellcheck=${false} aria-label=${prop}
        onInput=${(e) => setDraft(e.target.value)}
        onBlur=${(e) => draft !== null && commitDraft(e.target.value)}
        onKeyDown=${(e) => {
          e.stopPropagation();
          if (e.key === "Enter") e.target.blur();
          if (e.key === "Escape") (setDraft(null), requestAnimationFrame(() => e.target.blur()));
        }} />
      ${pickOpen && color && html`<${Popover} anchor=${swatchRef.current} onClose=${() => setPickOpen(false)} width=${252} align="end"><div class="bd-pop-edit"><${BoardPicker} value=${color} onChange=${swapColor} /></div><//>`}
    </div>
    <button type="button" class="icon-btn sm" title=${`Remove ${prop}`} onClick=${onRemove}><${Icon} n="x" s=${11} /></button>
  </div>`;
}

/** Auto-surfaced section for any active CSS properties on the layer not controlled above. */
function OtherStylesSection() {
  const id = ids()[0];
  const n = node(id);
  // A text's plain background is under Advanced, however it's written.
  const shown = n.type === "text" && fillsOf(n.style, scopeOf(B.board, id)).every((f) => f.base) ? ["background"] : [];
  const entries = unclaimedStyleEntries(n, B.board, shown);
  if (!entries.length) return null;
  return html`<${Section} title="Other styles" count=${entries.length} id="board-other-styles">
    <div class="bd-other-list" data-other-styles="1">
      ${entries.map(([k, v]) => html`<${CssPropRow} key=${k} propKey=${k} value=${String(v)}
        onChange=${(next, key) => setStyle({ [k]: next }, key, [id])}
        onRemove=${() => setStyle({ [k]: null }, null, [id])} />`)}
    </div>
  <//>`;
}

function CssSection() {
  const id = ids()[0];
  const n = node(id);
  const entries = Object.entries(n.style).filter(([, v]) => v !== undefined && v !== null && v !== "");
  const text = entries.map(([k, v]) => `${kebabProp(k)}: ${v};`).join("\n");
  const [draft, setDraft] = useState(null);
  const [adding, setAdding] = useState(false);
  const [newProp, setNewProp] = useState("");
  const [newVal, setNewVal] = useState("");
  const addRef = useRef();
  useEffect(() => {
    setDraft(null);
    setAdding(false);
  }, [id]);
  const addProp = () => {
    const raw = newProp.trim().replace(/:$/, "");
    const val = newVal.trim().replace(/;$/, "");
    if (!raw || !val) return;
    const key = raw.startsWith("--") ? raw : camel(raw);
    commit([{ op: "set", id, style: { [key]: val } }], { label: "CSS" });
    setNewProp("");
    setNewVal("");
    setAdding(false);
  };
  return html`<${Section} title="CSS" count=${entries.length || undefined} collapsible open=${false} id="board-css"
      right=${html`<button type="button" ref=${addRef} class="icon-btn sm ${adding ? "on" : ""}" data-css-add="1" title="Add a CSS property" onClick=${() => setAdding(!adding)}><${Icon} n="plus" s=${14} /></button>
        ${adding && html`<${Popover} anchor=${addRef.current} onClose=${() => setAdding(false)} width=${252} align="end">
          <div class="bd-pop-edit bd-css-add-pop" data-css-add-form="1">
            <div class="bd-sub">Add CSS property</div>
            <input class="input bd-mono" autoFocus list="bd-css-props" placeholder="border-top, margin, z-index…" value=${newProp} spellcheck=${false}
              onInput=${(e) => setNewProp(e.target.value)} onKeyDown=${(e) => (e.stopPropagation(), e.key === "Escape" && setAdding(false))} />
            <input class="input bd-mono" placeholder="value (e.g. 1px solid #bacbdb)" value=${newVal} spellcheck=${false}
              onInput=${(e) => setNewVal(e.target.value)} onKeyDown=${(e) => (e.stopPropagation(), e.key === "Enter" && addProp(), e.key === "Escape" && setAdding(false))} />
            <div class="bd-vh-form-acts">
              <button type="button" class="btn sm ghost" onClick=${() => setAdding(false)}>Cancel</button>
              <button type="button" class="btn sm primary" disabled=${!newProp.trim() || !newVal.trim()} onClick=${addProp}>Add</button>
            </div>
            <datalist id="bd-css-props">${CSS_PROP_SUGGESTIONS.map((p) => html`<option value=${p} />`)}</datalist>
          </div>
        <//>`}`}>
    <textarea class="textarea bd-mono bd-css" rows=${Math.min(14, Math.max(4, text.split("\n").length + 1))} spellcheck=${false} value=${draft ?? text}
      onInput=${(e) => setDraft(e.target.value)} onKeyDown=${(e) => e.stopPropagation()}
      onBlur=${() => {
        if (draft === null || draft === text) return setDraft(null);
        // Only treat newlines outside parentheses as declaration separators so multi-line gradients/url() stay valid.
        let depth = 0, norm = "";
        for (const ch of draft) {
          if (ch === "(") depth++;
          else if (ch === ")") depth = Math.max(0, depth - 1);
          norm += (ch === "\n" || ch === "\r") && depth === 0 ? ";" : ch === "\n" || ch === "\r" ? " " : ch;
        }
        const style = parseStyle(norm);
        setDraft(null);
        commit([{ op: "set", id, replaceStyle: style }], { label: "CSS" });
      }}></textarea>
    <p class="bd-note">Any CSS, one property per line. It's the layer's style attribute.</p>
  <//>`;
}

// ---------------------------------------------------------------------------------------------
// Nothing selected: the board itself

function BoardPanel() {
  const b = useBoard(PANEL_SKIPS);
  const libs = useBoardLibraries(b.id);
  const page = currentPage();
  const [adding, setAdding] = useState(false);
  const tokens = b.board.tokens;
  const localTokens = tokens.filter((t) => !t.libraryId);
  const libLinks = b.board.libraries ?? [];
  const libGroups = libLinks
    .map((l) => ({ link: l, items: tokens.filter((t) => t.libraryId === l.id) }))
    .filter((g) => g.items.length > 0);
  const uses = tokenUses(b.board);
  const setToken = (name, value, key) => commit([{ op: "token", name, value }], { key: key ? `token:${name}` : null, label: "Token" });
  return html`<div class="panel-head bd-ihead"><span class="ico"><${Icon} n="page" s=${15} /></span><h2>${b.board.pages.length > 1 ? (page?.name ?? b.board.name) : b.board.name}</h2><span class="sub">${page?.children.length ?? 0} artboard${page?.children.length === 1 ? "" : "s"}</span></div>
    <div class="panel-body bd-insp">
      <${Section} title="Tokens" count=${tokens.length || undefined} right=${html`<button class="icon-btn sm" title="Add a token" onClick=${() => setAdding(true)}><${Icon} n="plus" s=${14} /></button>`}>
        ${!localTokens.length && !libGroups.length && !adding && html`<p class="bd-note">Name a colour, size or font once and use it on any layer.</p>`}
        ${localTokens.map((t) => html`<${TokenRow} key=${t.name} t=${t} tokens=${tokens} uses=${uses.get(t.name)} onChange=${(v) => setToken(t.name, v, true)} onRemove=${() => setToken(t.name, null)} onRename=${(to) => renameToken(t.name, to)} />`)}
        ${adding && html`<${NewToken} onDone=${(name, value) => (setAdding(false), name && setToken(name, value || "#000000"))} />`}
        ${libGroups.map(({ link, items }) => html`<div key=${link.id} class="bd-lib-tok-group">
          <div class="bd-lib-tok-head">
            <${Icon} n="book" s=${11} />
            <span class="nm" title=${link.name}>${link.name}</span>
            <span class="cnt">${items.length}</span>
            <button class="bd-lib-tok-link" title="Manage this Design System" onClick=${() => openLibrariesModal({ boardId: b.id })}>Library</button>
          </div>
          ${items.map((t) => html`<${TokenRow} key=${t.name} t=${t} tokens=${tokens} uses=${uses.get(t.name)} fromLibrary=${link.name} onChange=${(v) => setToken(t.name, v, true)} onRemove=${() => setToken(t.name, null)} onRename=${(to) => renameToken(t.name, to)} />`)}
        </div>`)}
      <//>
      <${Section} title="Design Systems" count=${libLinks.length || undefined} right=${html`<button class="bd-comp-link" onClick=${() => openLibrariesModal({ boardId: b.id })}>Manage</button>`}>
        ${b.board.library && html`<p class="bd-note">Published as a Design System (v${b.board.library.publishedVersion}${b.board.library.isDefault ? " · Default" : ""}).</p>`}
        ${!libLinks.length && !b.board.library && html`<p class="bd-note">Share colors, fonts, and components across boards.</p>`}
        ${libLinks.map((l) => {
          const upd = libs.updates.find((u) => u.libraryId === l.id);
          return html`<button key=${l.id} class="bd-lib-mini" title=${upd ? `Update to v${upd.toVersion} available` : `Manage ${l.name}`} onClick=${() => openLibrariesModal({ boardId: b.id, focus: upd ? "updates" : null })}>
            <${Icon} n="book" s=${12} />
            <span class="nm">${l.name}</span>
            ${upd ? html`<span class="bd-lib-mini-upd">v${upd.toVersion}</span>` : html`<span class="sub">v${l.version}</span>`}
          </button>`;
        })}
      <//>
      <${Section} title="Shortcuts" collapsible open=${false} id="board-keys">
        <dl class="bd-keys">
          ${[["V K F R T H", "Move, scale, frame, rectangle, text, pan"], ["⌘↩", "Ask agent about selection on canvas"], ["⇧A", "Wrap in a flex frame (or add flex)"], ["⇧G", "Wrap in a grid (or make the frame one)"], ["⌥⌘G", "Wrap in a frame"], ["⇧⌘G", "Ungroup"], ["Esc / Enter", "Select the parent / the children"], ["Click again", "One layer further in, toward the pointer"], ["Double-click", "Type in words, or edit an icon's points"], ["⌘ held", "Point at the deepest layer; click to select it"], ["Right-click", "Select layer…: any layer under the pointer"], ["⌘\\", "Hide or show both panels"], ["⇧0 ⇧1 ⇧2", "100%, fit, zoom to selection"], ["⌥⌘C / ⌥⌘V", "Copy / paste styles"]].map(
            ([k, d]) => html`<dt>${k}</dt><dd>${d}</dd>`,
          )}
        </dl>
      <//>
    </div>`;
}

const TOKEN_VAR_RE = /var\(\s*(--[A-Za-z0-9_-]+)/g;
const nodeTokenNamesCache = new WeakMap();
const EMPTY_USES = new Map();

function tokenNamesOfNode(n) {
  const cached = nodeTokenNamesCache.get(n);
  if (cached !== undefined) return cached;
  let found = null;
  const scan = (s) => {
    if (typeof s !== "string" || !s.includes("var(")) return;
    TOKEN_VAR_RE.lastIndex = 0;
    let m;
    while ((m = TOKEN_VAR_RE.exec(s)) !== null) {
      if (!found) found = new Set();
      found.add(m[1]);
    }
  };
  const st = n.style;
  if (st) for (const k in st) scan(st[k]);
  if (n.text) scan(n.text);
  if (n.svg) scan(n.svg);
  if (n.defs) scan(n.defs);
  if (n.attrs) for (const k in n.attrs) scan(n.attrs[k]);
  if (n.shape) scan(JSON.stringify(n.shape));
  if (n.shader?.params) scan(JSON.stringify(n.shader.params));
  if (n.effects) scan(JSON.stringify(n.effects));
  const list = found ? [...found] : null;
  nodeTokenNamesCache.set(n, list);
  return list;
}

let usesOf = { nodes: null, uses: EMPTY_USES };
/** The layers that use each token (by name): in their CSS, words, SVG or shape settings. */
function tokenUses(board) {
  if (!board.tokens?.length) return EMPTY_USES;
  if (usesOf.nodes === board.nodes) return usesOf.uses;
  const uses = new Map();
  const nodes = board.nodes;
  for (const id in nodes) {
    const names = tokenNamesOfNode(nodes[id]);
    if (!names) continue;
    for (let i = 0; i < names.length; i++) {
      const name = names[i];
      let arr = uses.get(name);
      if (!arr) uses.set(name, (arr = []));
      arr.push(id);
    }
  }
  usesOf = { nodes, uses };
  return uses;
}

/** Select the layers that use a token: those on the page on show, or else those on the first page that has some. */
function selectUses(list) {
  const on = (id) => pageOf(B.board, id)?.id;
  const here = list.filter((id) => on(id) === currentPage()?.id);
  const pick = here.length ? here : list.filter((id) => on(id) === on(list[0]));
  if (!pick.length) return;
  const moved = on(pick[0]) !== currentPage()?.id;
  if (moved) bset({ page: on(pick[0]) });
  select(pick);
  if (moved) requestAnimationFrame(() => fit(pick));
}

/** Rename a token, and every var() that uses it, as one step (copies of components keep following). */
function renameToken(from, to) {
  const name = to.trim().replace(/^--/, "");
  if (!name || `--${name}` === from) return;
  try {
    commit(renameTokenOps(B.board, from, name), { label: "Rename token" });
  } catch (e) {
    toast({ kind: "info", title: "Couldn't rename it", text: e.message, timeout: 4000 });
  }
}

function TokenRow({ t, tokens, uses = [], fromLibrary, onChange, onRemove, onRename }) {
  // A colour, or a var() of another token that comes to one.
  const color = Boolean(tokenColor(t.value, tokens));
  const [draft, setDraft] = useState(null);
  const [naming, setNaming] = useState(null);
  const n = uses.length;
  return html`<div class="bd-token ${fromLibrary ? "from-lib" : ""}">
    ${naming !== null && !fromLibrary
      ? html`<input class="input bd-mono bd-token-name" autoFocus value=${naming} aria-label="Token name"
          onInput=${(e) => setNaming(e.target.value.replace(/[^A-Za-z0-9_-]/g, "-"))}
          onKeyDown=${(e) => (e.stopPropagation(), e.key === "Enter" && e.target.blur(), e.key === "Escape" && setNaming(null))}
          onBlur=${() => (naming !== null && onRename(naming), setNaming(null))} />`
      : html`<button class="bd-token-name" title=${fromLibrary ? `${t.name} (from ${fromLibrary}): editing its value detaches a local override on this board` : `${t.name}: click to rename it (everywhere it's used)`} onClick=${() => !fromLibrary && setNaming(t.name.slice(2))}><code>${t.name.slice(2)}</code></button>`}
    ${color ? html`<${BoardColor} value=${t.value} tokens=${tokens.filter((x) => x.name !== t.name)} onMakeToken=${null} allowAuto=${false} onChange=${(c) => c && onChange(c)} />` : html`<input class="input bd-mono" value=${draft ?? t.value} onInput=${(e) => setDraft(e.target.value)} onKeyDown=${(e) => (e.stopPropagation(), e.key === "Enter" && e.target.blur())} onBlur=${() => (draft !== null && draft.trim() && onChange(draft.trim()), setDraft(null))} />`}
    <button class="bd-uses" disabled=${!n} title=${n ? `Used by ${n} layer${n === 1 ? "" : "s"}: click to select ${n === 1 ? "it" : "them"}` : "No layer uses it yet"} onClick=${() => selectUses(uses)}>${n}×</button>
    ${!fromLibrary && html`<button class="icon-btn sm" title="Remove" onClick=${onRemove}><${Icon} n="x" s=${12} /></button>`}
  </div>`;
}

function NewToken({ onDone }) {
  const [name, setName] = useState("");
  const [value, setValue] = useState("#4c8dff");
  return html`<div class="bd-token new">
    <input class="input bd-mono" autoFocus placeholder="brand" value=${name} onInput=${(e) => setName(e.target.value.replace(/[^A-Za-z0-9_-]/g, "-"))} onKeyDown=${(e) => (e.stopPropagation(), e.key === "Enter" && onDone(name, value), e.key === "Escape" && onDone(null))} />
    <input class="input bd-mono" value=${value} onInput=${(e) => setValue(e.target.value)} onKeyDown=${(e) => (e.stopPropagation(), e.key === "Enter" && onDone(name, value))} />
    <button class="btn sm" onClick=${() => onDone(name, value)}>Add</button>
  </div>`;
}

// ---------------------------------------------------------------------------------------------
// Drawing a frame: sizes to start from

const PRESETS = [
  ["Phone", [["iPhone 17 Pro", 402, 874], ["iPhone 17 Pro Max", 440, 956], ["iPhone Air", 420, 912], ["iPhone 16e", 390, 844], ["Android phone", 412, 915]]],
  ["Tablet", [["iPad Pro 13″", 1032, 1376], ["iPad Air 11″", 820, 1180], ["iPad mini", 744, 1133]]],
  ["Desktop", [["Desktop", 1440, 900], ["Laptop", 1280, 800], ["Full HD", 1920, 1080]]],
  ["Watch", [["Apple Watch 46mm", 208, 248], ["Apple Watch Ultra", 205, 251]]],
  ["App Store", [["iPhone 6.9″ screenshot", 1320, 2868], ["iPad 13″ screenshot", 2064, 2752], ["Mac screenshot", 2880, 1800]]],
  ["Social", [["Square post", 1080, 1080], ["Portrait post", 1080, 1350], ["Story", 1080, 1920], ["Link preview", 1200, 630]]],
];

function FramePresets() {
  const add = (name, w, h) => {
    const page = currentPage();
    const spot = freeSpot(B.board, page.id, w);
    const id = newId();
    commit([{ op: "add", nodes: { [id]: { id, type: "frame", name, parent: null, style: { position: "relative", width: `${w}px`, height: `${h}px`, backgroundColor: "#ffffff", overflow: "clip", left: `${spot.left}px`, top: `${spot.top}px` }, children: [] } }, ids: [id], parent: null, page: page.id }], { label: "Add artboard" });
    select(id);
    requestAnimationFrame(() => fit([id]));
  };
  return html`<div class="panel-head"><h2>Frame</h2><span class="sub">Drag on the canvas, or start from a size</span></div>
    <div class="panel-body bd-insp">
      ${PRESETS.map(([group, items]) => html`<${Section} title=${group} collapsible id=${`preset-${group}`}>
          <div class="bd-presets">${items.map(([name, w, h]) => html`<button onClick=${() => add(name, w, h)}><span>${name}</span><span class="dim">${w} × ${h}</span></button>`)}</div>
        <//>`)}
    </div>`;
}

export { styleText };

// ---------------------------------------------------------------------------------------------
// Grid: a frame's columns and rows (each track's size), gaps, padding, how its layers sit in their
// cells, and its flow, new tracks and named areas; for a layer in a grid, the cells it takes and how
// it sits in them. The canvas edits the same things (board-grid.js).

const LAYOUTS = [
  { value: "free", icon: "freeLayout", label: "Free", title: "Free: layers sit where you put them" },
  { value: "flex", icon: "flexCol", label: "Flex", title: "Flex (⇧A): a row or a column" },
  { value: "grid", icon: "grid", label: "Grid", title: "Grid (⇧G): rows and columns" },
];

/** Free, flex or grid: how the selected frames lay out their layers. */
function LayoutKind({ list }) {
  const kinds = list.map((id) => layoutOf(node(id)));
  const v = kinds.every((k) => k === kinds[0]) ? kinds[0] : null;
  return html`<${Seg} class="bd-kind" value=${v} options=${LAYOUTS} onChange=${(k) => setLayout(list, k)} />`;
}

const SPOTS = ["start", "center", "end"];
/** Stretch, as a grid has it by default (normal) when nothing else is said. */
const stretched = (v) => !v || v === "normal" || v === "stretch" || v === "auto";

/**
 * Nine spots for where layers sit in their cells: across (justify) and down (align). A layer that
 * stretches across lights its whole row of spots as a bar, one that stretches down its column.
 */
function CellPad({ justify, align, onPick, label }) {
  const sx = stretched(justify);
  const sy = stretched(align);
  return html`<div class="bd-pad bd-cellpad" role="group" aria-label=${label}>
    ${[0, 1, 2].map((r) =>
      [0, 1, 2].map((c) => {
        const on = (sx || alignIndex(justify) === c) && (sy || alignIndex(align) === r);
        return html`<button class="${on ? "on" : ""} ${on && sx ? "sx" : ""} ${on && sy ? "sy" : ""}" title=${`${SPOTS[r] === "start" ? "Top" : SPOTS[r] === "end" ? "Bottom" : "Middle"} ${SPOTS[c] === "start" ? "left" : SPOTS[c] === "end" ? "right" : "centre"}`}
          onClick=${() => onPick(SPOTS[c], SPOTS[r])}><i></i></button>`;
      }),
    )}
  </div>`;
}

/** A CSS value typed in (a track size, say): kept on Enter or leaving the field, if CSS takes it for `prop`. */
function CssInput({ label, value, placeholder, prop, onChange, title, hint = "Try 1fr, 240px, auto, min-content or minmax(120px, 1fr)." }) {
  const [draft, setDraft] = useState(null);
  const done = (text) => {
    setDraft(null);
    const v = text.trim();
    if (v === (value ?? "")) return;
    if (v && globalThis.CSS?.supports && !CSS.supports(kebabProp(prop), v)) return toast({ kind: "info", title: `“${v}” isn't a size CSS knows here`, text: hint, timeout: 3600 });
    onChange(v);
  };
  return html`<label class="num bd-css-in" title=${title}>
    <span class="scrub">${label}</span>
    <input class="bd-mono" value=${draft ?? value ?? ""} placeholder=${placeholder} spellcheck=${false}
      onInput=${(e) => setDraft(e.target.value)} onBlur=${(e) => draft !== null && done(e.target.value)}
      onKeyDown=${(e) => {
        e.stopPropagation();
        if (e.key === "Enter") e.target.blur();
        if (e.key === "Escape") (setDraft(null), requestAnimationFrame(() => e.target.blur()));
      }} />
  </label>`;
}

const TRACK_KINDS = [
  { value: "fr", label: "Fill · fr" },
  { value: "px", label: "Fixed · px" },
  { value: "auto", label: "Hug · auto" },
  { value: "min-content", label: "Min content" },
  { value: "max-content", label: "Max content" },
  { value: "minmax", label: "Range" },
  { value: "fit-content", label: "Up to" },
  { value: "percent", label: "Percent" },
  { value: "other", label: "As written" },
];

/** One track's editor: its kind of size and the numbers for it, the CSS as written, and moving, adding and deleting. */
function TrackEditor({ list, axis, i, onClose }) {
  const id = list[0];
  const g = gridOf(node(id).style);
  const t = g[axis].tracks[i];
  if (!t) return null;
  const A = GRID_AXES[axis];
  const geo = gridGeometry(id);
  const drawnList = axis === "columns" ? geo?.cols : geo?.rows;
  const drawn = drawnList?.[i]?.size;
  const room = geo ? (axis === "columns" ? geo.content.width : geo.content.height) / geo.z : 0;
  const keyed = (k) => `track:${axis}:${i}:${k}:${list.join()}`;
  const apply = (size, k) => changeGrids(list, (x) => trackSizeOps(x, axis, i, size), { label: "Grid", key: k ? keyed(k) : null });
  const run = (make, label) => {
    changeGrids(list, make, { label });
    onClose();
  };
  if (t.auto) {
    const [min = "200px", max = "1fr"] = trackArgs(t.size) ?? [t.size];
    return html`<div class="bd-track-edit">
      <div class="hd"><b>${A.Word}s</b><span class="sub">${drawnList?.length ?? "?"} fit now</span></div>
      <${Seg} value=${t.auto} options=${[{ value: "auto-fill", label: "Fill", title: "Keep empty tracks at the end" }, { value: "auto-fit", label: "Fit", title: "Let what's there stretch over the empty tracks" }]}
        onChange=${(v) => changeGrids(list, (x) => [{ op: "set", id: x, style: gridPatch(node(x).style, { [axis]: { tracks: [{ ...t, auto: v }] } }) }], { label: "Grid" })} />
      <div class="grid2">
        <${Num} label="Min" title=${`Each ${A.word} at least`} value=${pxValue(min)} unit="px" min=${1} onChange=${(v) => v && apply(`minmax(${Math.round(v)}px, ${max})`, "min")} />
        <${CssInput} label="Max" value=${max} prop="gridTemplateColumns" onChange=${(v) => apply(`minmax(${min}, ${v || "1fr"})`)} />
      </div>
      <p class="bd-note">As many ${A.word}s as fit, each at least ${trackLabel(min)} wide${axis === "rows" ? " (tall)" : ""}.</p>
      <button class="btn sm ghost" onClick=${() => run((x) => trackCountOps(x, axis, drawnList?.length ?? 3), "Grid")}>A set number of ${A.word}s</button>
    </div>`;
  }
  const kind = trackKind(t.size);
  const to = (k) => {
    const d = Math.max(1, Math.round(drawn ?? 120));
    return { fr: "1fr", px: `${d}px`, auto: "auto", "min-content": "min-content", "max-content": "max-content", minmax: `minmax(${d}px, 1fr)`, "fit-content": `fit-content(${d}px)`, percent: `${round(room ? (d / room) * 100 : 25, 1)}%`, other: t.size }[k];
  };
  const args = trackArgs(t.size) ?? [];
  return html`<div class="bd-track-edit">
    <div class="hd"><b>${A.Word} ${i + 1}</b><span class="sub">${drawn !== undefined ? `${round(drawn, 1)} px drawn` : ""}</span>
      <span class="spacer"></span><button class="icon-btn sm" title="Close" onClick=${onClose}><${Icon} n="x" s=${12} /></button></div>
    <div class="grid2">
      <${Dropdown} value=${kind} options=${TRACK_KINDS} onChange=${(k) => k !== kind && apply(to(k))} title="How its size is set" />
      ${kind === "fr" && html`<${Num} label="fr" title="Its share of the room left" value=${parseFloat(t.size)} digits=${2} step=${0.25} min=${0.05} onChange=${(v) => v && apply(`${round(v, 2)}fr`, "fr")} />`}
      ${kind === "px" && html`<${Num} label="px" title="Its size" value=${pxValue(t.size)} min=${0} onChange=${(v) => v !== undefined && apply(`${Math.round(v)}px`, "px")} />`}
      ${kind === "percent" && html`<${Num} label="%" title="Its share of the frame" value=${parseFloat(t.size)} digits=${1} min=${0} max=${100} onChange=${(v) => v !== undefined && apply(`${round(v, 1)}%`, "pc")} />`}
      ${kind === "fit-content" && html`<${Num} label="≤" title="At most" value=${pxValue(args[0])} unit="px" min=${0} onChange=${(v) => v !== undefined && apply(`fit-content(${Math.round(v)}px)`, "fit")} />`}
      ${/^(auto|min-content|max-content)$/.test(kind) && html`<span class="bd-track-drawn">${drawn !== undefined ? `${round(drawn, 1)} px` : ""}</span>`}
    </div>
    ${kind === "minmax" && html`<div class="grid2">
      <${CssInput} label="Least" value=${args[0]} prop="gridTemplateColumns" onChange=${(v) => apply(`minmax(${v || "0px"}, ${args[1] ?? "1fr"})`)} />
      <${CssInput} label="Most" value=${args[1]} prop="gridTemplateColumns" onChange=${(v) => apply(`minmax(${args[0] ?? "0px"}, ${v || "1fr"})`)} />
    </div>`}
    <${CssInput} label="CSS" title="The track's size as written" value=${t.size} prop="gridTemplateColumns" onChange=${(v) => v && apply(v)} />
    <div class="bd-track-acts">
      <button class="icon-btn sm" title=${`Move ${A.before}`} disabled=${i === 0} onClick=${() => run((x) => moveTrackOps(x, axis, i, i - 1), `Move a ${A.word}`)}><${Icon} n=${axis === "columns" ? "left" : "up"} s=${13} /></button>
      <button class="icon-btn sm" title=${`Move ${A.after}`} disabled=${i >= g[axis].tracks.length - 1} onClick=${() => run((x) => moveTrackOps(x, axis, i, i + 1), `Move a ${A.word}`)}><${Icon} n=${axis === "columns" ? "right" : "down"} s=${13} /></button>
      <button class="btn sm ghost" title=${`Add a ${A.word} ${A.before} this one`} onClick=${() => run((x) => insertTrackOps(x, axis, i), `Add a ${A.word}`)}><${Icon} n="plus" s=${11} />${A.Before}</button>
      <button class="btn sm ghost" title=${`Add a ${A.word} ${A.after} this one`} onClick=${() => run((x) => insertTrackOps(x, axis, i + 1), `Add a ${A.word}`)}><${Icon} n="plus" s=${11} />${A.After}</button>
      <span class="spacer"></span>
      <button class="icon-btn sm" title=${`Delete this ${A.word}`} disabled=${axis === "columns" && g[axis].tracks.length <= 1} onClick=${() => run((x) => removeTrackOps(x, axis, i), `Delete a ${A.word}`)}><${Icon} n="trash" s=${13} /></button>
    </div>
  </div>`;
}

/** A track as a small button showing its size; it opens the track's editor. */
function TrackPill({ list, axis, i, t, drawn }) {
  const ref = useRef();
  const [open, setOpen] = useState(false);
  const kind = t.auto ? "repeat" : trackKind(t.size);
  return html`<button ref=${ref} class="bd-track k-${kind} ${open ? "open" : ""}" title=${`${GRID_AXES[axis].Word} ${i + 1}: ${t.auto ? `repeat(${t.auto}, ${t.size})` : t.size}${drawn !== undefined ? `, drawn ${round(drawn, 1)} px` : ""}`} onClick=${() => setOpen(!open)}>
      ${trackLabel(t)}
    </button>
    ${open && html`<${Popover} anchor=${ref.current} onClose=${() => setOpen(false)} width=${248} align="end"><${TrackEditor} list=${list} axis=${axis} i=${i} onClose=${() => setOpen(false)} /><//>`}`;
}

/** Rows (or columns) made as they're needed: their size, as one pill. */
function ImplicitPill({ list, axis }) {
  const ref = useRef();
  const [open, setOpen] = useState(false);
  const key = axis === "rows" ? "autoRows" : "autoColumns";
  const g = gridOf(node(list[0]).style);
  return html`<button ref=${ref} class="bd-track k-implicit ${open ? "open" : ""}" title=${`${GRID_AXES[axis].Word}s are made as they're needed, each ${g[key] || "auto"}`} onClick=${() => setOpen(!open)}>As needed · ${trackLabel(g[key] || "auto")}</button>
    ${open && html`<${Popover} anchor=${ref.current} onClose=${() => setOpen(false)} width=${232} align="end"><div class="bd-track-edit">
      <div class="hd"><b>New ${GRID_AXES[axis].word}s</b></div>
      <${CssInput} label="Size" placeholder="auto" value=${g[key]} prop="gridAutoRows" onChange=${(v) => changeGrids(list, (x) => [{ op: "set", id: x, style: gridPatch(node(x).style, { [key]: v }) }], { label: "Grid" })} />
      <p class="bd-note">${GRID_AXES[axis].Word}s come as layers need them. Give them a size here, or set a number of ${GRID_AXES[axis].word}s above.</p>
    </div><//>`}`;
}

/** A grid's columns or rows: how many, and each track's size. */
function TrackRow({ list, axis }) {
  const id = list[0];
  const g = gridOf(node(id).style);
  const tl = g[axis];
  const A = GRID_AXES[axis];
  const geo = gridGeometry(id);
  const drawn = axis === "columns" ? geo?.cols : geo?.rows;
  const auto = tl.tracks.some((t) => t.auto);
  const count = tl.raw || auto ? undefined : tl.tracks.length || undefined;
  return html`<div class="bd-tracks" data-axis=${axis}>
    <${Num} label=${html`<${Icon} n=${axis === "columns" ? "gridCols" : "gridRows"} s=${13} />`} title=${`${A.Word}s${auto ? ": as many as fit" : axis === "rows" && !tl.tracks.length ? ": made as they're needed" : ""}`}
      value=${count} placeholder=${auto ? "fit" : "auto"} min=${axis === "columns" ? 1 : 0} max=${48}
      onChange=${(v) => v !== undefined && changeGrids(list, (x) => trackCountOps(x, axis, v), { label: "Grid", key: `count:${axis}:${list.join()}` })} />
    <div class="bd-track-list">
      ${tl.raw
        ? html`<code class="bd-track-raw" title="Written as CSS: change it under CSS">${tl.raw}</code>`
        : tl.tracks.map((t, i) => html`<${TrackPill} key=${i} list=${list} axis=${axis} i=${i} t=${t} drawn=${drawn?.[i]?.size} />`)}
      ${!tl.raw && !tl.tracks.length && html`<${ImplicitPill} list=${list} axis=${axis} />`}
    </div>
    <button class="icon-btn sm" title=${`Add a ${A.word}`} disabled=${Boolean(tl.raw)}
      onClick=${() => changeGrids(list, (x) => (auto ? trackCountOps(x, axis, (drawn?.length ?? 1) + 1) : tl.tracks.length || axis === "columns" ? insertTrackOps(x, axis, gridOf(node(x).style)[axis].tracks.length) : trackCountOps(x, axis, (drawn?.length ?? 0) + 1)), { label: `Add a ${A.word}` })}><${Icon} n="plus" s=${13} /></button>
  </div>`;
}

const GRID_PRESETS = [
  { name: "2 columns", columns: "repeat(2, 1fr)", pic: "1fr 1fr", cells: 4 },
  { name: "3 columns", columns: "repeat(3, 1fr)", pic: "1fr 1fr 1fr", cells: 6 },
  { name: "4 columns", columns: "repeat(4, 1fr)", pic: "repeat(4, 1fr)", cells: 8 },
  { name: "12 columns", columns: "repeat(12, 1fr)", pic: "repeat(12, 1fr)", cells: 12 },
  { name: "Sidebar and main", columns: "240px 1fr", pic: "1fr 2.6fr", cells: 2 },
  { name: "Main and aside", columns: "1fr 280px", pic: "2.6fr 1fr", cells: 2 },
  { name: "Cards that wrap", hint: "As many as fit, each at least 200 px", columns: "repeat(auto-fill, minmax(200px, 1fr))", pic: "repeat(3, 1fr)", cells: 5 },
  { name: "Bento", hint: "The first layer takes 2 × 2", columns: "repeat(4, 1fr)", rows: "repeat(2, 160px)", pic: "repeat(4, 1fr)", cells: 5, bento: true },
];

/** Columns × rows picked from a grid of squares (as Figma's grid picker), and the usual layouts, one click each. */
function GridPresets({ list, onDone }) {
  const [hover, setHover] = useState(null);
  const pick = (cols, rows) => {
    changeGrids(list, (x) => {
      const fixed = pxValue(node(x).style.height) !== undefined;
      return [{ op: "set", id: x, style: gridPatch(node(x).style, { columns: parseTracks(`repeat(${cols}, 1fr)`), rows: parseTracks(rows > 1 || fixed ? `repeat(${rows}, ${fixed ? "1fr" : "auto"})` : "") }) }];
    }, { label: "Grid" });
    onDone();
  };
  const preset = (p) => {
    changeGrids(list, (x) => {
      const ops = [{ op: "set", id: x, style: gridPatch(node(x).style, { columns: parseTracks(p.columns), rows: parseTracks(p.rows ?? "") }) }];
      const first = (node(x).children ?? []).find((c) => node(c) && !node(c).hidden);
      if (p.bento && first) ops.push({ op: "set", id: first, style: { gridColumn: "span 2", gridRow: "span 2", gridArea: null } });
      return ops;
    }, { label: p.name });
    onDone();
  };
  return html`<div class="bd-grid-presets">
    <div class="bd-grid-picker" onPointerLeave=${() => setHover(null)}>
      ${Array.from({ length: 5 }, (_, r) =>
        Array.from({ length: 8 }, (_, c) => html`<button class=${hover && c < hover[0] && r < hover[1] ? "on" : ""} aria-label=${`${c + 1} × ${r + 1}`}
          onPointerEnter=${() => setHover([c + 1, r + 1])} onFocus=${() => setHover([c + 1, r + 1])} onClick=${() => pick(c + 1, r + 1)}></button>`),
      )}
    </div>
    <div class="bd-grid-size">${hover ? `${hover[0]} columns × ${hover[1]} row${hover[1] === 1 ? "" : "s"}` : "Pick columns × rows"}</div>
    <div class="bd-preset-list">
      ${GRID_PRESETS.map((p) => html`<button class="bd-preset" title=${p.hint ?? p.columns} onClick=${() => preset(p)}>
        <span class="pic" style=${{ gridTemplateColumns: p.pic }}>${Array.from({ length: p.cells }, (_, k) => html`<i key=${k} class=${p.bento && k === 0 ? "big" : ""}></i>`)}</span>
        <span class="nm">${p.name}</span>
      </button>`)}
    </div>
  </div>`;
}

const CONTENT = ["normal", "start", "center", "end", "space-between", "space-around", "space-evenly", "stretch"].map((v) => ({ value: v, label: v === "normal" ? "Normal" : v.replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase()) }));

/** Name the cells of a grid to make areas (grid-template-areas); a layer then takes an area by name. */
function AreasEditor({ list }) {
  const id = list[0];
  const g = gridOf(node(id).style);
  const geo = gridGeometry(id);
  const cols = Math.max(1, g.columns.tracks.some((t) => t.auto) || g.columns.raw ? geo?.cols.length ?? 1 : g.columns.tracks.length || 1);
  const rows = Math.max(1, g.rows.tracks.length || geo?.rows.length || 1);
  const now = Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => g.areas?.[r]?.[c] ?? "."));
  const [draft, setDraft] = useState(null);
  const cells = draft ?? now;
  const save = () => {
    if (!draft) return;
    const next = draft.map((r) => r.map((c) => c.trim().replace(/[^\w-]/g, "") || "."));
    setDraft(null);
    if (JSON.stringify(next) === JSON.stringify(now)) return;
    changeGrids(list, (x) => [{ op: "set", id: x, style: gridPatch(node(x).style, { areas: next, ...(gridOf(node(x).style).rows.tracks.length ? {} : { rows: { tracks: next.map(() => ({ size: "auto" })) } }) }) }], { label: "Grid areas" });
  };
  return html`<div class="bd-areas" style=${{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
      ${cells.map((row, r) => row.map((name, c) => html`<input key=${`${r}:${c}`} class="bd-area-cell ${name !== "." ? "named" : ""}" value=${name === "." ? "" : name} placeholder="·" spellcheck=${false} aria-label=${`Area of row ${r + 1}, column ${c + 1}`}
        onInput=${(e) => setDraft(cells.map((x, rr) => x.map((v, cc) => (rr === r && cc === c ? e.target.value : v))))}
        onBlur=${save} onKeyDown=${(e) => (e.stopPropagation(), e.key === "Enter" && e.target.blur())} />`))}
    </div>
    ${!areasValid(g.areas) && html`<p class="bd-note bd-warn">Each name has to make a rectangle (and every row as long as the others): CSS leaves the areas out until it does.</p>`}`;
}

function GridSection() {
  const list = ids().filter((id) => isGrid(node(id)));
  const id = list[0];
  const n = seen(node(id));
  const g = gridOf(n.style);
  const padToken = padTokens(n);
  const [four, toggleFour] = useEach(unevenSides(sides(n.style, "padding", PAD_KEYS)), list.join());
  const [more, setMore] = useState(false);
  const [presets, setPresets] = useState(false);
  const presetBtn = useRef();
  const pad = sides(n.style, "padding", PAD_KEYS);
  const set = (style, key) => setStyle(style, key, list);
  const gaps = (change, key) => changeGrids(list, (x) => {
    const m = gridOf(node(x).style);
    return [{ op: "set", id: x, style: gridPatch(node(x).style, { rowGap: m.rowGap, columnGap: m.columnGap, ...change }) }];
  }, { label: "Gap", key: `${key}:${list.join()}` });
  const stretchAll = stretched(n.style.justifyItems) && stretched(n.style.alignItems);
  return html`<${Section} title="Grid" right=${html`<button class="icon-btn sm ${presets ? "on" : ""}" ref=${presetBtn} title="Columns × rows, and layouts to start from" onClick=${() => setPresets(!presets)}><${Icon} n="grid" s=${14} /></button>
      <button class="icon-btn sm" title="Remove grid (⌥⇧G): keep each layer where it is" onClick=${() => setLayout(list, "free")}><${Icon} n="minus" s=${14} /></button>`}>
    ${presets && html`<${Popover} anchor=${presetBtn.current} onClose=${() => setPresets(false)} width=${236} align="end"><${GridPresets} list=${list} onDone=${() => setPresets(false)} /><//>`}
    <${LayoutKind} list=${list} />
    <${TrackRow} list=${list} axis="columns" />
    <${TrackRow} list=${list} axis="rows" />
    <div class="bd-flex">
      <${CellPad} label="Where layers sit in their cells" justify=${n.style.justifyItems} align=${n.style.alignItems} onPick=${(j, a) => set({ justifyItems: j, alignItems: a })} />
      <div class="bd-flex-side">
        <${Num} label=${html`<${Icon} n="gapCols" s=${13} />`} title="Gap between columns" token=${tokenFor(n, "columnGap", "gap")} digits=${2} value=${px(g.columnGap) ?? 0} min=${0} onChange=${(v) => gaps({ columnGap: v ? `${v}px` : "" }, "cgap")} />
        <${Num} label=${html`<${Icon} n="gapRows" s=${13} />`} title="Gap between rows" token=${tokenFor(n, "rowGap", "gap")} digits=${2} value=${px(g.rowGap) ?? 0} min=${0} onChange=${(v) => gaps({ rowGap: v ? `${v}px` : "" }, "rgap")} />
        <label class="bd-check" title="Layers without a size of their own fill their cells"><input type="checkbox" checked=${stretchAll} onChange=${(e) => set(e.target.checked ? { justifyItems: null, alignItems: null } : { justifyItems: "start", alignItems: "start" })} />Fill cells</label>
      </div>
    </div>
    <div class="bd-pads ${four ? "four" : ""}">
      ${four
        ? ["Top", "Right", "Bottom", "Left"].map((s, i) => html`<${Num} label=${s[0]} title=${`${s} padding`} token=${padToken[i]} digits=${2} value=${pad[i]} min=${0} onChange=${(v) => set(padStyle(pad.map((x, j) => (j === i ? v ?? 0 : x))), `pad${i}`)} />`)
        : html`<${Num} label=${html`<${Icon} n="padX" s=${13} />`} title="Padding left and right" token=${padToken[1]} digits=${2} value=${pad[1] === pad[3] ? pad[1] : undefined} placeholder="—" min=${0} onChange=${(v) => set(padStyle([pad[0], v ?? 0, pad[2], v ?? 0]), "padx")} />
          <${Num} label=${html`<${Icon} n="padY" s=${13} />`} title="Padding top and bottom" token=${padToken[0]} digits=${2} value=${pad[0] === pad[2] ? pad[0] : undefined} placeholder="—" min=${0} onChange=${(v) => set(padStyle([v ?? 0, pad[1], v ?? 0, pad[3]]), "pady")} />`}
      <button class="icon-btn sm ${four ? "on" : ""}" title="Each side" onClick=${toggleFour}><${Icon} n="sides" s=${14} /></button>
    </div>
    <button class="bd-more ${more ? "open" : ""}" onClick=${() => setMore(!more)} aria-expanded=${more}><${Icon} n="right" s=${11} w=${2} />Flow, new tracks and areas</button>
    ${more && html`<div class="bd-grid-more">
      <div class="bd-grid-flow">
        <${Seg} value=${g.flow} options=${[{ value: "row", icon: "flexRow", label: "Rows", title: "Layers fill each row, then the next" }, { value: "column", icon: "flexCol", label: "Columns", title: "Layers fill each column, then the next" }]}
          onChange=${(v) => changeGrids(list, (x) => [{ op: "set", id: x, style: gridPatch(node(x).style, { flow: v }) }], { label: "Grid flow" })} />
        <label class="bd-check" title="Fill holes left by bigger layers with later ones"><input type="checkbox" checked=${g.dense} onChange=${(e) => changeGrids(list, (x) => [{ op: "set", id: x, style: gridPatch(node(x).style, { dense: e.target.checked }) }], { label: "Grid flow" })} />Dense</label>
      </div>
      <div class="grid2">
        <${CssInput} label="New rows" title="The size of rows made as they're needed (grid-auto-rows)" placeholder="auto" value=${g.autoRows} prop="gridAutoRows" onChange=${(v) => changeGrids(list, (x) => [{ op: "set", id: x, style: gridPatch(node(x).style, { autoRows: v }) }], { label: "Grid" })} />
        <${CssInput} label="New cols" title="The size of columns made as they're needed (grid-auto-columns)" placeholder="auto" value=${g.autoColumns} prop="gridAutoColumns" onChange=${(v) => changeGrids(list, (x) => [{ op: "set", id: x, style: gridPatch(node(x).style, { autoColumns: v }) }], { label: "Grid" })} />
      </div>
      <div class="bd-grid-content">
        <span>Columns in the frame</span><${Dropdown} value=${n.style.justifyContent ?? "normal"} options=${CONTENT} onChange=${(v) => set({ justifyContent: v === "normal" ? null : v })} />
        <span>Rows in the frame</span><${Dropdown} value=${n.style.alignContent ?? "normal"} options=${CONTENT} onChange=${(v) => set({ alignContent: v === "normal" ? null : v })} />
      </div>
      <div class="bd-sub">Areas</div>
      <${AreasEditor} key=${id} list=${list} />
      <p class="bd-note">Name cells to make areas; a layer takes one under In the grid.</p>
    </div>`}
  <//>`;
}

/** For layers in a grid: the cells they take (start and span, or an area) and how they sit in them. */
function GridChildSection() {
  const list = ids().filter((id) => inGrid(id));
  const all = ids();
  const id = list[0] ?? all[0];
  const n = seen(node(id));
  const p = seen(node(n.parent));
  if (!list.length) return null;
  const pg = gridOf(p.style);
  const geo = gridGeometry(p.id);
  const columns = Math.max(1, geo?.explicitCols || pg.columns.tracks.length || 1);
  const names = Object.keys(areaRects(pg.areas));
  const one = list.length === 1;
  const line = (key, patch) =>
    commit(list.map((x) => ({ op: "set", id: x, style: { [key]: placementCss({ ...parsePlacement(node(x).style[key]), ...patch }), gridArea: null } })), { label: "Grid cell", key: `cell:${key}:${list.join()}` });
  const lineRow = (key, word, across) => {
    const pl = parsePlacement(n.style[key]);
    if (typeof pl.start === "string" || typeof pl.end === "string") return html`<div class="bd-cell-line"><span class="lbl">${word}</span><code class="bd-track-raw">${n.style[key]}</code></div>`;
    const whole = pl.end === -1;
    return html`<div class="bd-cell-line">
      <span class="lbl">${word}</span>
      <${Num} label="At" title=${`The ${word.toLowerCase()} it starts in (empty: wherever there's room)`} value=${one && typeof pl.start === "number" ? pl.start : undefined} placeholder=${one ? "auto" : "—"} min=${1} max=${99}
        onChange=${(v) => line(key, { start: v === undefined ? undefined : Math.round(v), ...(whole ? { end: -1 } : {}) })} />
      ${whole
        ? html`<span class="bd-cell-to" title="To the last line">to the end</span>`
        : html`<${Num} label="Span" title=${`How many ${word.toLowerCase()}s it takes`} value=${one ? placementSpan(pl) : undefined} placeholder="—" min=${1} max=${key === "gridColumn" ? columns : 99}
          onChange=${(v) => v && line(key, { span: Math.round(v), end: undefined })} />`}
      <button class="icon-btn sm ${whole ? "on" : ""}" title=${whole ? "Back to one cell" : `Across the whole ${across}`}
        onClick=${() => line(key, whole ? { start: pl.start === 1 ? undefined : pl.start, end: undefined, span: undefined } : { start: 1, end: -1, span: undefined })}><${Icon} n=${key === "gridColumn" ? "gapCols" : "gapRows"} s=${13} /></button>
    </div>`;
  };
  const items = (k) => (stretched(p.style[k]) ? "stretch" : p.style[k]);
  const js = n.style.justifySelf && n.style.justifySelf !== "auto" ? n.style.justifySelf : items("justifyItems");
  const as = n.style.alignSelf && n.style.alignSelf !== "auto" ? n.style.alignSelf : items("alignItems");
  const fills = list.every((x) => sizeWord(B.board, x, "width") === "fill" && sizeWord(B.board, x, "height") === "fill");
  const fill = (on) =>
    commit(
      list.map((x) => {
        const k = node(x);
        const pp = node(k.parent).style;
        if (on) return { op: "set", id: x, style: { width: null, height: null, justifySelf: stretched(pp.justifyItems) ? null : "stretch", alignSelf: stretched(pp.alignItems) ? null : "stretch" } };
        const b = worldBox(x);
        return { op: "set", id: x, style: { ...(b ? { width: `${Math.round(b.width)}px`, ...(k.type === "text" ? {} : { height: `${Math.round(b.height)}px` }) } : {}), justifySelf: "start", alignSelf: "start" } };
      }),
      { label: on ? "Fill the cell" : "Own size" },
    );
  const area = n.style.gridArea;
  return html`<${Section} title="In the grid" right=${html`<button class="icon-btn sm" title="Back to wherever there's room, one cell, sitting as the grid says" onClick=${() => commit(list.map((x) => ({ op: "set", id: x, style: { gridColumn: null, gridRow: null, gridArea: null, justifySelf: null, alignSelf: null } })), { label: "Grid cell" })}><${Icon} n="refresh" s=${13} /></button>`}>
    ${names.length > 0 && html`<div class="bd-cell-line"><span class="lbl">Area</span>
      <${Dropdown} value=${one ? area ?? "" : null} placeholder="Mixed" options=${[{ value: "", label: "None" }, ...names.map((v) => ({ value: v, label: v }))]}
        onChange=${(v) => commit(list.map((x) => ({ op: "set", id: x, style: v ? { gridArea: v, gridColumn: null, gridRow: null } : { gridArea: null } })), { label: "Grid area" })} /></div>`}
    ${area && one ? html`<p class="bd-note">Placed by its area, ${area}.</p>` : html`${lineRow("gridColumn", "Column", "row")}${lineRow("gridRow", "Row", "column")}`}
    <div class="bd-flex">
      <${CellPad} label="Where it sits in its cell" justify=${js} align=${as} onPick=${(j, a) => setStyle({ justifySelf: j, alignSelf: a }, null, list)} />
      <div class="bd-flex-side">
        <label class="bd-check" title="No size of its own: as big as its cells"><input type="checkbox" checked=${fills} onChange=${(e) => fill(e.target.checked)} />Fill the cell</label>
      </div>
    </div>
  <//>`;
}
