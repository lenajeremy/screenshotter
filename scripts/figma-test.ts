// The Figma REST importer's conversion, on compact samples in Figma's REST format: no token or
// network needed. Checks the layers it makes (UI_SHOTS=<folder> keeps a picture of the card).
import { strict as assert } from "node:assert";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { htmlToNodes } from "../src/board/core.js";
import { imageDimensions, paintAdjustOf } from "../src/board/fig-images.js";
import { nodeHtml, parseFigmaUrl, svgNodes, type FigmaNode } from "../src/board/figma-import.js";
import { closeBrowser, getBrowser } from "../src/render/browser.js";

const C = (r: number, g: number, b: number, a = 1) => ({ r, g, b, a });
const box = (x: number, y: number, width: number, height: number) => ({ x, y, width, height });
const T = (x: number, y: number, deg = 0): [[number, number, number], [number, number, number]] => {
  const rad = (deg * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return [
    [c, -s, x],
    [s, c, y],
  ];
};
const text = (id: string, name: string, chars: string, b: ReturnType<typeof box>, style: Record<string, unknown>, extra: Partial<FigmaNode> = {}): FigmaNode => {
  const fills = (style.fills as FigmaNode["fills"]) ?? [{ type: "SOLID", color: C(0.1, 0.1, 0.12) }];
  return {
    id, name, type: "TEXT", characters: chars, absoluteBoundingBox: b,
    style: { fontFamily: "Inter", fontWeight: 400, fontSize: 16, lineHeightUnit: "INTRINSIC_%", textAutoResize: "HEIGHT", fills, ...style } as never,
    fills, ...extra,
  };
};

// 1. Links, legacy fetched-SVG fallback, auto layout, fills, strokes, effects, and text runs.
const frame: FigmaNode = {
  id: "1:1", name: "Pricing card", type: "FRAME", absoluteBoundingBox: box(100, 200, 420, 360),
  fills: [{ type: "SOLID", color: C(1, 1, 1) }], cornerRadius: 24, clipsContent: true,
  effects: [{ type: "DROP_SHADOW", radius: 30, color: C(0, 0, 0, 0.12), offset: { x: 0, y: 12 }, spread: -4 }],
  layoutMode: "VERTICAL", itemSpacing: 16, paddingTop: 32, paddingRight: 32, paddingBottom: 32, paddingLeft: 32, primaryAxisAlignItems: "MIN", counterAxisAlignItems: "MIN",
  children: [
    { id: "1:2", name: "Icon", type: "VECTOR", absoluteBoundingBox: box(132, 232, 32, 32), fills: [{ type: "SOLID", color: C(0.2, 0.4, 1) }] },
    text("1:3", "Title", "Pro plan for teams", box(132, 280, 356, 34), { fontFamily: "Inter Tight", fontWeight: 600, fontSize: 28, letterSpacing: -0.5 }, { characterStyleOverrides: [0, 0, 0, 0, 1, 1, 1, 1], styleOverrideTable: { "1": { fontWeight: 800, fills: [{ type: "SOLID", color: C(0.2, 0.4, 1) }] } as never }, layoutSizingHorizontal: "FILL" }),
    text("1:4", "Copy", "Everything in Free, plus\nteam workspaces.", box(132, 330, 356, 44), { fontSize: 15, lineHeightUnit: "PIXELS", lineHeightPx: 22, fills: [{ type: "SOLID", color: C(0.35, 0.36, 0.4) }] }),
    {
      id: "1:5", name: "Buttons", type: "FRAME", absoluteBoundingBox: box(132, 390, 356, 48), layoutMode: "HORIZONTAL", itemSpacing: 10, counterAxisAlignItems: "CENTER", layoutSizingHorizontal: "FILL", layoutSizingVertical: "HUG", fills: [],
      children: [
        { id: "1:6", name: "Primary", type: "FRAME", absoluteBoundingBox: box(132, 390, 200, 48), layoutMode: "HORIZONTAL", primaryAxisAlignItems: "CENTER", counterAxisAlignItems: "CENTER", layoutSizingHorizontal: "FILL", layoutSizingVertical: "FIXED", cornerRadius: 999,
          fills: [{ type: "GRADIENT_LINEAR", gradientHandlePositions: [{ x: 0, y: 0.5 }, { x: 1, y: 0.5 }, { x: 0, y: 1 }], gradientStops: [{ position: 0, color: C(0.2, 0.4, 1) }, { position: 1, color: C(0.5, 0.3, 1) }] }],
          children: [text("1:7", "Label", "Start free trial", box(180, 404, 104, 20), { fontWeight: 600, fontSize: 15, textAutoResize: "WIDTH_AND_HEIGHT", fills: [{ type: "SOLID", color: C(1, 1, 1) }] })] },
        { id: "1:8", name: "Secondary", type: "FRAME", absoluteBoundingBox: box(342, 390, 146, 48), layoutMode: "HORIZONTAL", primaryAxisAlignItems: "CENTER", counterAxisAlignItems: "CENTER", layoutSizingHorizontal: "FIXED", cornerRadius: 999, fills: [],
          strokes: [{ type: "SOLID", color: C(0.85, 0.86, 0.9) }], strokeWeight: 1.5, strokeAlign: "OUTSIDE",
          children: [text("1:9", "Label", "Talk to us", box(380, 404, 70, 20), { fontWeight: 500, fontSize: 15, textAutoResize: "WIDTH_AND_HEIGHT" })] },
      ],
    } as FigmaNode,
    { id: "1:10", name: "Badge", type: "FRAME", layoutPositioning: "ABSOLUTE", absoluteBoundingBox: box(420, 224, 72, 26), cornerRadius: 999, fills: [{ type: "SOLID", color: C(1, 0.85, 0.2) }], layoutMode: "HORIZONTAL", primaryAxisAlignItems: "CENTER", counterAxisAlignItems: "CENTER",
      children: [text("1:11", "Badge text", "POPULAR", box(430, 230, 52, 14), { fontSize: 10, fontWeight: 700, letterSpacing: 0.8, textCase: "UPPER", textAutoResize: "WIDTH_AND_HEIGHT" })] },
  ],
};
const svgs = { "1:2": '<svg width="32" height="32" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg"><rect width="32" height="32" rx="9" fill="#3366FF"/><path d="M10 16.5l4 4 8-9" stroke="white" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>' };

assert.deepEqual(parseFigmaUrl("https://www.figma.com/design/AbC123xyz/Landing?node-id=12-34&t=x"), { key: "AbC123xyz", node: "12:34" });
assert.deepEqual(parseFigmaUrl("figma.com/file/AbC123xyz/Landing"), { key: "AbC123xyz", node: undefined });
assert.deepEqual(parseFigmaUrl("https://www.figma.com/design/AbC/branch/BrAnCh/Landing?node-id=0-1"), { key: "BrAnCh", node: undefined });
assert.throws(() => parseFigmaUrl("https://example.com/x"));
assert.deepEqual(svgNodes(frame), ["1:2"]);

const html = nodeHtml(frame, null, { images: {}, svgs, warnings: new Set() });
const got = htmlToNodes(html, { wholeSvg: true });
const n = (name: string) => Object.values(got.nodes).find((x) => x.name === name)!;
const card = n("Pricing card");
assert.equal(card.style.display, "flex");
assert.equal(card.style.flexDirection, "column");
assert.equal(card.style.gap, "16px");
assert.equal(card.style.padding, "32px 32px 32px 32px");
assert.equal(card.style.borderRadius, "24px");
assert.match(card.style.boxShadow ?? "", /0px 12px 30px -4px rgba\(0, 0, 0, 0\.12\)/);
assert.equal(n("Buttons").style.alignSelf, "stretch");
assert.equal(n("Primary").style.flexGrow, "1");
assert.match(n("Primary").style.backgroundImage ?? "", /linear-gradient\(90deg/);
assert.match(n("Secondary").style.outline ?? "", /1\.5px solid/);
assert.equal(n("Badge").style.position, "absolute");
assert.equal(n("Badge").style.left, "320px");
assert.equal(n("Icon").type, "svg");
assert.equal(n("Title").type, "text");
assert.match(n("Title").text ?? "", /font-weight:\s*800/);
assert.match(n("Title").style.fontFamily ?? "", /^'Inter Tight', /);
assert.equal(n("Copy").style.lineHeight, "22px");

// 2. Inline geometry (`?geometry=paths`), rotations, GROUP offsets, masks, avatars, strokes,
//    CSS grid, progressive blur, noise/texture, typography overrides, special nodes & safety guards.
const parity: FigmaNode = {
  id: "2:0", name: "Parity", type: "FRAME", size: { x: 800, y: 600 }, relativeTransform: T(0, 0), absoluteBoundingBox: box(0, 0, 800, 600),
  fills: [{ type: "SOLID", color: C(0.1, 0.1, 0.12) }],
  children: [
    // Stroked arrow vector + large >400px filled vector (must stay inline <svg>, zero /v1/images calls)
    { id: "2:1", name: "Arrow", type: "VECTOR", size: { x: 22, y: 22 }, relativeTransform: T(10, 10), absoluteBoundingBox: box(10, 10, 22, 22), fills: [], strokes: [{ type: "SOLID", color: C(1, 1, 1) }], strokeWeight: 3, fillGeometry: [], strokeGeometry: [{ path: "M3 17L16 4L18 6L5 19Z", windingRule: "NONZERO" }] },
    { id: "2:2", name: "Sunburst", type: "VECTOR", size: { x: 220, y: 465 }, relativeTransform: T(40, 10), absoluteBoundingBox: box(40, 10, 220, 465), fills: [{ type: "SOLID", color: C(0.99, 0.58, 0.29) }], fillGeometry: [{ path: "M175 215L98 15L142 0L215 190Z", windingRule: "NONZERO" }], strokeGeometry: [] },
    // Rotated tile (keeps uninflated 84×84 size + rotate()) containing a composite SVG GROUP whose children are in tile coords
    {
      id: "2:3", name: "Rotated Tile", type: "FRAME", size: { x: 84, y: 84 }, relativeTransform: T(300, 20, -14), absoluteBoundingBox: box(290, 10, 102, 102), cornerRadius: 18, fills: [{ type: "SOLID", color: C(0.08, 0.08, 0.09) }],
      children: [
        {
          id: "2:4", name: "Logo Group", type: "GROUP", size: { x: 36, y: 54 }, relativeTransform: T(24, 15), absoluteBoundingBox: box(324, 35, 36, 54),
          children: [
            { id: "2:5", name: "Part A", type: "VECTOR", size: { x: 18, y: 18 }, relativeTransform: T(24, 15), absoluteBoundingBox: box(324, 35, 18, 18), fills: [{ type: "SOLID", color: C(0.95, 0.31, 0.12) }], fillGeometry: [{ path: "M0 0H18V18H0Z", windingRule: "NONZERO" }] },
            { id: "2:6", name: "Part B", type: "VECTOR", size: { x: 18, y: 18 }, relativeTransform: T(42, 33), absoluteBoundingBox: box(342, 53, 18, 18), fills: [{ type: "SOLID", color: C(0.1, 0.74, 1) }], fillGeometry: [{ path: "M0 0H18V18H0Z", windingRule: "NONZERO" }] },
          ],
        },
      ],
    },
    // Donut arc ELLIPSE + mask + empty-HUG cropped avatar + FILL text inside HUG wrapper
    { id: "2:7", name: "Ring Arc", type: "ELLIPSE", size: { x: 44, y: 44 }, relativeTransform: T(420, 20), absoluteBoundingBox: box(420, 20, 44, 44), arcData: { startingAngle: 0, endingAngle: Math.PI * 1.5, innerRadius: 0.55 }, fills: [{ type: "SOLID", color: C(0.99, 0.58, 0.29) }] },
    { id: "2:8", name: "Clip Mask", type: "RECTANGLE", isMask: true, maskType: "VECTOR", size: { x: 80, y: 80 }, relativeTransform: T(480, 20), absoluteBoundingBox: box(480, 20, 80, 80), cornerRadius: 16, fills: [{ type: "SOLID", color: C(1, 1, 1) }] },
    {
      id: "2:9", name: "Avatar Pill", type: "FRAME", size: { x: 120, y: 40 }, relativeTransform: T(480, 120), absoluteBoundingBox: box(480, 120, 120, 40), layoutMode: "HORIZONTAL", layoutSizingHorizontal: "HUG", layoutSizingVertical: "HUG", fills: [],
      children: [
        { id: "2:10", name: "Call Avatar", type: "FRAME", size: { x: 30, y: 30 }, relativeTransform: T(0, 5), absoluteBoundingBox: box(480, 125, 30, 30), layoutMode: "HORIZONTAL", layoutSizingHorizontal: "FIXED", layoutSizingVertical: "HUG", paddingTop: 3, paddingBottom: 3, fills: [{ type: "IMAGE", imageRef: "img1", scaleMode: "STRETCH", imageTransform: [[0.8, 0, 0.1], [0, 0.8, 0.05]] }] },
        text("2:11", "Call Label", "Book", box(38, 12, 40, 16), { fontSize: 13, fontWeight: 700, textAutoResize: "WIDTH_AND_HEIGHT" }, { layoutSizingVertical: "FILL" }),
      ],
    },
    // Non-SVG GROUP coordinate subtraction + INSIDE/OUTSIDE stroke clipping + fillOverrideTable
    {
      id: "2:12", name: "Text Group", type: "GROUP", size: { x: 120, y: 40 }, relativeTransform: T(100, 500), absoluteBoundingBox: box(100, 500, 120, 40),
      children: [
        { id: "2:13", name: "Group Child", type: "RECTANGLE", size: { x: 40, y: 20 }, relativeTransform: T(120, 525), absoluteBoundingBox: box(120, 525, 40, 20), fills: [{ type: "SOLID", color: C(0, 0, 1) }] },
        text("2:14", "Group Text", "Hi", box(170, 525, 40, 20), { fontSize: 14 }, { relativeTransform: T(170, 525), size: { x: 40, y: 20 } }),
      ],
    },
    {
      id: "2:15", name: "Inside Stroke", type: "VECTOR", size: { x: 50, y: 50 }, relativeTransform: T(240, 500), absoluteBoundingBox: box(240, 500, 50, 50),
      fills: [{ type: "SOLID", color: C(0, 1, 0) }],
      fillGeometry: [{ path: "M0 0H50V50H0Z", windingRule: "NONZERO", overrideID: 1 }, { path: "M10 10H40V40H10Z", windingRule: "NONZERO", overrideID: 2 }],
      fillOverrideTable: { "1": { fills: [{ type: "SOLID", color: C(1, 0, 0) }] }, "2": null },
      strokes: [{ type: "SOLID", color: C(0, 0, 0) }], strokeWeight: 4, strokeAlign: "INSIDE",
      strokeGeometry: [{ path: "M-4 -4H54V54H-4ZM4 4V46H46V4Z", windingRule: "EVENODD" }],
    },
    {
      id: "2:16", name: "Outside Stroke", type: "VECTOR", size: { x: 50, y: 50 }, relativeTransform: T(300, 500), absoluteBoundingBox: box(300, 500, 50, 50),
      fills: [{ type: "SOLID", color: C(0, 0.5, 1) }], fillGeometry: [{ path: "M0 0H50V50H0Z", windingRule: "NONZERO" }],
      strokes: [{ type: "SOLID", color: C(1, 0.5, 0) }], strokeWeight: 4, strokeAlign: "OUTSIDE",
      strokeGeometry: [{ path: "M-4 -4H54V54H-4ZM4 4V46H46V4Z", windingRule: "EVENODD" }],
    },
    // CSS Grid, progressive blur + noise + texture, fill-less GROUP drop-shadow, strokesIncludedInLayout
    {
      id: "2:17", name: "Bento Grid", type: "FRAME", size: { x: 300, y: 120 }, relativeTransform: T(280, 140), absoluteBoundingBox: box(280, 140, 300, 120),
      layoutMode: "GRID", gridColumnCount: 3, gridRowCount: 2, gridColumnsSizing: "1fr 2fr 1fr", gridColumnGap: 16, gridRowGap: 12, fills: [],
      children: [{ id: "2:18", name: "Grid Tile", type: "FRAME", size: { x: 150, y: 50 }, relativeTransform: T(0, 0), absoluteBoundingBox: box(280, 140, 150, 50), gridColumnAnchorIndex: 1, gridColumnSpan: 2, gridRowAnchorIndex: 0, gridChildHorizontalAlign: "CENTER", gridChildVerticalAlign: "MAX", fills: [{ type: "SOLID", color: C(0.2, 0.4, 1) }] }],
    },
    {
      id: "2:19", name: "Effects Card", type: "FRAME", size: { x: 200, y: 100 }, relativeTransform: T(280, 280), absoluteBoundingBox: box(280, 280, 200, 100), cornerRadius: 16, fills: [{ type: "SOLID", color: C(1, 1, 1, 0.1) }],
      effects: [
        { type: "BACKGROUND_BLUR", blurType: "PROGRESSIVE", startRadius: 2, radius: 24, startOffset: { x: 0.5, y: 0 }, endOffset: { x: 0.5, y: 1 } },
        { type: "NOISE", noiseType: "DUOTONE", color: C(0, 0, 0, 0.5), secondaryColor: C(1, 1, 1, 0.5), noiseSize: 2, density: 0.6, blendMode: "OVERLAY" },
        { type: "TEXTURE", noiseSize: 4, radius: 6, clipToShape: true },
      ],
    },
    {
      id: "2:20", name: "Shadow Group", type: "GROUP", size: { x: 80, y: 40 }, relativeTransform: T(500, 280), absoluteBoundingBox: box(500, 280, 80, 40),
      effects: [{ type: "DROP_SHADOW", radius: 12, offset: { x: 0, y: 4 }, color: C(0, 0, 0, 0.5) }],
      children: [{ id: "2:21", name: "Shadow Pill", type: "RECTANGLE", size: { x: 80, y: 40 }, relativeTransform: T(500, 280), absoluteBoundingBox: box(500, 280, 80, 40), fills: [{ type: "SOLID", color: C(1, 1, 1) }] }],
    },
    {
      id: "2:22", name: "Bordered Pill", type: "FRAME", size: { x: 120, y: 40 }, relativeTransform: T(500, 340), absoluteBoundingBox: box(500, 340, 120, 40), layoutMode: "HORIZONTAL",
      paddingTop: 10, paddingRight: 16, paddingBottom: 10, paddingLeft: 16, strokes: [{ type: "SOLID", color: C(1, 1, 1) }], strokeWeight: 2, strokeAlign: "INSIDE", strokesIncludedInLayout: false,
      children: [text("2:23", "Pill Label", "Go", box(516, 350, 20, 18), { fontSize: 14, textAutoResize: "WIDTH_AND_HEIGHT" })],
    },
    // Rich typography: stretch, opentypeFlags, indent, listSpacing, semantic bold/italic, SUPER, URL hyperlink
    {
      id: "2:24", name: "Rich Type", type: "TEXT", size: { x: 240, y: 60 }, relativeTransform: T(280, 400), absoluteBoundingBox: box(280, 400, 240, 60),
      characters: "Price $1002\nItem two", fills: [{ type: "SOLID", color: C(1, 1, 1) }],
      style: { fontFamily: "Inter", fontStyle: "SemiBold Condensed", fontSize: 16, paragraphIndent: 12, listSpacing: 6, opentypeFlags: { TNUM: 1, SS01: 1, LIGA: 0 }, textAutoResize: "HEIGHT" },
      characterStyleOverrides: [0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2],
      styleOverrideTable: { "1": { semanticWeight: "BOLD", semanticItalic: "ITALIC", hyperlink: { type: "URL", url: "https://example.com" } }, "2": { fontVariantPosition: "SUPER" } },
      lineTypes: ["UNORDERED", "UNORDERED"], lineIndentations: [0, 1],
    },
    // Special nodes: SLICE skipped, hidden SECTION skipped, STICKY text, TILE scalingFactor, PATTERN fallback, failed vector guard
    { id: "2:25", name: "Export Slice", type: "SLICE", size: { x: 50, y: 50 }, relativeTransform: T(0, 0), absoluteBoundingBox: box(0, 0, 50, 50) },
    { id: "2:26", name: "Hidden Sec", type: "SECTION", sectionContentsHidden: true, size: { x: 80, y: 50 }, relativeTransform: T(560, 400), absoluteBoundingBox: box(560, 400, 80, 50), children: [{ id: "2:27", name: "Secret Child", type: "RECTANGLE", size: { x: 40, y: 40 }, relativeTransform: T(0, 0), absoluteBoundingBox: box(560, 400, 40, 40), fills: [{ type: "SOLID", color: C(1, 0, 0) }] }] },
    { id: "2:28", name: "Note", type: "STICKY", size: { x: 100, y: 100 }, relativeTransform: T(660, 400), absoluteBoundingBox: box(660, 400, 100, 100), fills: [{ type: "SOLID", color: C(1, 0.92, 0.5) }], characters: "Ship it" },
    { id: "2:29", name: "Tiled Box", type: "RECTANGLE", size: { x: 100, y: 100 }, relativeTransform: T(400, 500), absoluteBoundingBox: box(400, 500, 100, 100), fills: [{ type: "IMAGE", imageRef: "img1", scaleMode: "TILE", scalingFactor: 0.5 }] },
    { id: "2:30", name: "Pattern Box", type: "RECTANGLE", size: { x: 60, y: 60 }, relativeTransform: T(520, 500), absoluteBoundingBox: box(520, 500, 60, 60), fills: [{ type: "PATTERN" }] },
    { id: "2:31", name: "Failed Vector", type: "VECTOR", size: { x: 80, y: 80 }, relativeTransform: T(600, 500), absoluteBoundingBox: box(600, 500, 80, 80), fills: [{ type: "SOLID", color: C(1, 0.4, 0) }] },
  ],
};

// Only the PATTERN box and geometry-less Failed Vector need /v1/images fallback; all inline geometry skips it.
assert.deepEqual(svgNodes(parity), ["2:30", "2:31"]);

const pw = new Set<string>();
const pFonts = new Map<string, Set<string>>();
const pHtml = nodeHtml(parity, null, {
  images: { img1: "/tmp/img.png" }, svgs: {}, warnings: pw, fonts: pFonts,
  imageDims: new Map([["img1", { w: 200, h: 100 }]]), uid: 0,
});
const pGot = htmlToNodes(pHtml, { wholeSvg: true });
const pn = (name: string) => Object.values(pGot.nodes).find((x) => x.name === name);

// Inline vectors, rotations, GROUP offsets, donut arc, mask, avatar crop, strokes, grid, effects, typography & safety guards
assert.equal(pn("Arrow")!.type, "svg");
assert.match(pn("Arrow")!.svg ?? "", /<path d="M3 17L16 4/);
assert.equal(pn("Arrow")!.style.border, undefined);
assert.equal(pn("Sunburst")!.type, "svg");
assert.equal(pn("Sunburst")!.style.backgroundColor, undefined);

assert.equal(pn("Rotated Tile")!.type, "frame");
assert.equal(pn("Rotated Tile")!.style.width, "84px");
assert.equal(pn("Rotated Tile")!.style.transform, "rotate(-14deg)");
assert.equal(pn("Logo Group")!.type, "svg");
assert.match(pn("Logo Group")!.svg ?? "", /transform="matrix\(1 0 0 1 0 0\)"/);
assert.match(pn("Logo Group")!.svg ?? "", /transform="matrix\(1 0 0 1 18 18\)"/);

assert.equal(pn("Ring Arc")!.type, "svg");
assert.equal(pn("Clip Mask")!.mask, "vector");
assert.equal(pn("Call Avatar")!.style.height, "30px");
assert.equal(pn("Call Avatar")!.style.backgroundSize, "37.5px 37.5px");
assert.equal(pn("Call Avatar")!.style.backgroundPosition, "-3.75px -1.87px");
assert.equal(pn("Call Label")!.style.flexBasis, undefined);

assert.equal(pn("Text Group")!.style.left, "100px");
assert.equal(pn("Group Child")!.style.left, "20px");
assert.equal(pn("Group Child")!.style.top, "25px");

assert.match(pn("Inside Stroke")!.svg ?? "", /<clipPath /);
assert.match(pn("Inside Stroke")!.svg ?? "", /fill="rgb\(255, 0, 0\)"/);
assert.doesNotMatch(pn("Inside Stroke")!.svg ?? "", /fill="rgb\(0, 255, 0\)"/);
assert.match(pn("Outside Stroke")!.svg ?? "", /<mask /);

assert.equal(pn("Bento Grid")!.style.display, "grid");
assert.equal(pn("Bento Grid")!.style.gridTemplateColumns, "1fr 2fr 1fr");
assert.equal(pn("Grid Tile")!.style.gridColumn, "2 / span 2");
assert.equal(pn("Grid Tile")!.style.justifySelf, "center");
assert.equal(pn("Grid Tile")!.style.alignSelf, "end");

assert.equal(Object.values(pGot.nodes).filter((x) => x.name === "Progressive blur").length, 4);
assert.ok(pn("Noise") && pn("Texture"));
assert.match(pn("Shadow Group")!.style.filter ?? "", /drop-shadow\(0px 4px 6px rgba\(0, 0, 0, 0\.5\)\)/);
assert.equal(pn("Shadow Group")!.style.boxShadow, undefined);

assert.equal(pn("Bordered Pill")!.style.border, "2px solid rgb(255, 255, 255)");
assert.equal(pn("Bordered Pill")!.style.padding, "8px 14px 8px 14px");

const rt = pn("Rich Type")!;
assert.equal(rt.style.fontStretch, "condensed");
assert.equal(rt.style.textIndent, "12px");
assert.match(rt.style.fontFeatureSettings ?? "", /'tnum' 1, 'ss01' 1, 'liga' 0/);
assert.match(rt.text ?? "", /font-weight:700/);
assert.match(rt.text ?? "", /font-style:italic/);
assert.match(rt.text ?? "", /vertical-align:super/);
assert.match(rt.text ?? "", /href="https:\/\/example\.com"/);
assert.match(rt.text ?? "", /margin-bottom:6px/);

assert.equal(pn("Export Slice"), undefined);
assert.equal(pn("Secret Child"), undefined);
assert.match(pHtml, /Ship it/);
assert.equal(pn("Tiled Box")!.style.backgroundSize, "100px 50px");
assert.equal(pn("Failed Vector")!.type, "svg");
assert.equal(pn("Failed Vector")!.style.backgroundColor, undefined);
assert.ok([...pw].some((w) => /no outline data/i.test(w)));
assert.ok(pFonts.get("Inter")?.has("700"));

// Shared image filter, rotated crop, and PNG dimension helpers
const restAdj = paintAdjustOf({ type: "IMAGE", filters: { saturation: -1, contrast: 0.2 }, opacity: 0.8, rotation: 90 });
assert.ok(restAdj && restAdj.saturation === -1 && restAdj.rotation === 90);
const rotCropAdj = paintAdjustOf({ type: "IMAGE", scaleMode: "STRETCH", imageTransform: [[0, -1, 1], [1, 0, 0]] }, 200, 100);
assert.ok(rotCropAdj && rotCropAdj.crop && rotCropAdj.aspect === 2);
const fakePng = Buffer.alloc(24);
Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(fakePng, 0);
fakePng.writeUInt32BE(320, 16);
fakePng.writeUInt32BE(180, 20);
assert.deepEqual(imageDimensions(fakePng), { w: 320, h: 180 });

// Hug-width vertical columns with STRETCH/FILL children:
// - Single STRETCH row inside a pill button must NOT emit contain:inline-size (prevents collapse to padding)
// - STRETCH child wider than narrow icon sibling must NOT emit contain:inline-size
// - STRETCH wrapping text with a matching-width fixed sibling MUST keep contain:inline-size
{
  const stretchFrame: FigmaNode = {
    id: "90:0", name: "StretchSuite", type: "FRAME", size: { x: 600, y: 400 }, absoluteBoundingBox: box(0, 0, 600, 400),
    children: [
      {
        id: "90:1", name: "RestPill", type: "FRAME", size: { x: 172, y: 49 }, relativeTransform: T(0, 0), absoluteBoundingBox: box(0, 0, 172, 49),
        layoutMode: "VERTICAL", layoutSizingHorizontal: "HUG", layoutSizingVertical: "HUG",
        paddingTop: 12, paddingRight: 20, paddingBottom: 12, paddingLeft: 20,
        children: [
          {
            id: "90:2", name: "RestPillRow", type: "FRAME", size: { x: 130, y: 23 }, relativeTransform: T(20, 12), absoluteBoundingBox: box(20, 12, 130, 23),
            layoutMode: "HORIZONTAL", layoutSizingHorizontal: "FILL", layoutSizingVertical: "HUG", layoutAlign: "STRETCH",
            children: [
              { id: "90:3", name: "RestPillText", type: "TEXT", size: { x: 130, y: 23 }, relativeTransform: T(0, 0), absoluteBoundingBox: box(20, 12, 130, 23), characters: "Featured Works", style: { fontFamily: "Inter", fontSize: 18, textAutoResize: "WIDTH_AND_HEIGHT" } },
            ],
          },
        ],
      },
      {
        id: "90:4", name: "RestLockCard", type: "FRAME", size: { x: 140, y: 60 }, relativeTransform: T(0, 80), absoluteBoundingBox: box(0, 80, 140, 60),
        layoutMode: "VERTICAL", layoutSizingHorizontal: "HUG", layoutSizingVertical: "HUG",
        children: [
          { id: "90:5", name: "RestIcon", type: "RECTANGLE", size: { x: 20, y: 20 }, relativeTransform: T(60, 0), absoluteBoundingBox: box(60, 80, 20, 20) },
          { id: "90:6", name: "RestLockBody", type: "FRAME", size: { x: 140, y: 32 }, relativeTransform: T(0, 28), absoluteBoundingBox: box(0, 108, 140, 32), layoutMode: "VERTICAL", layoutSizingHorizontal: "FILL", layoutAlign: "STRETCH", children: [{ id: "90:7", name: "RestLockTxt", type: "TEXT", size: { x: 140, y: 32 }, relativeTransform: T(0, 0), absoluteBoundingBox: box(0, 108, 140, 32), characters: "Get Premium", style: { fontFamily: "Inter", fontSize: 12, textAutoResize: "HEIGHT" } }] },
        ],
      },
      {
        id: "90:8", name: "RestMixedCard", type: "FRAME", size: { x: 200, y: 80 }, relativeTransform: T(0, 180), absoluteBoundingBox: box(0, 180, 200, 80),
        layoutMode: "VERTICAL", layoutSizingHorizontal: "HUG", layoutSizingVertical: "HUG",
        children: [
          { id: "90:9", name: "RestBanner", type: "RECTANGLE", size: { x: 200, y: 20 }, relativeTransform: T(0, 0), absoluteBoundingBox: box(0, 180, 200, 20) },
          { id: "90:10", name: "RestCopy", type: "TEXT", size: { x: 200, y: 40 }, relativeTransform: T(0, 28), absoluteBoundingBox: box(0, 208, 200, 40), layoutSizingHorizontal: "FILL", layoutAlign: "STRETCH", characters: "Wrapping body text", style: { fontFamily: "Inter", fontSize: 14, textAutoResize: "HEIGHT" } },
        ],
      },
    ],
  };
  const sHtml = nodeHtml(stretchFrame, null, { svgs: {}, images: {}, filteredImages: {}, warnings: new Set(), fonts: new Map(), uid: 0 });
  const sGot = htmlToNodes(sHtml);
  const sn = (name: string) => Object.values(sGot.nodes).find((x) => x.name === name);
  assert.equal(sn("RestPillRow")!.style.contain, undefined);
  assert.equal(sn("RestLockBody")!.style.contain, undefined);
  assert.equal(sn("RestCopy")!.style.contain, "inline-size");
}

console.log("PASS Figma REST importer parity");

const dir = process.env.UI_SHOTS;
if (dir) {
  const page = await (await getBrowser()).newPage();
  await page.setViewport({ width: 620, height: 520, deviceScaleFactor: 2 });
  await page.setContent(`<body style="margin:0;padding:60px 100px;background:#eef0f4;font-family:Inter,-apple-system,sans-serif">${html}</body>`, { waitUntil: "load" });
  await page.screenshot({ path: path.join(dir, "figma-card.png") });
  writeFileSync(path.join(dir, "figma-card.html"), html);
  await page.close();
  await closeBrowser();
}
