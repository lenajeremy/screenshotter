/**
 * Text turned into shapes: drawn as text and as its outlines, every case has to look the same, in
 * any font and however it's styled.
 *
 *   npm run test:outline                 (OUTLINE_SHOTS=<folder> keeps the pictures)
 */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
process.env.SCREENSHOTTER_NO_KEYCHAIN = "1";
import { applyOps, emptyBoard, expandOps, htmlToNodes, instanceTree, outlineProblem, outlineTextOps, subtree, type Board, type BoardFont, type Op } from "../src/board/core.js";
import { drawArtboard } from "../src/board/render.js";
import { outlineText, svgGradient } from "../src/board/text-outline.js";
import { closeBrowser } from "../src/render/browser.js";
import { decodePng, encodePng } from "../src/util/png.js";

let failures = 0;
const check = (ok: unknown, what: string) => {
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"} ${what}`);
};
const SHOTS = process.env.OUTLINE_SHOTS;
const only = process.env.OUTLINE_ONLY ? new RegExp(process.env.OUTLINE_ONLY, "i") : null;
const SCALE = 3;

const boardOf = (html: string): { board: Board; root: string } => {
  const made = htmlToNodes(html);
  const blank = emptyBoard("o", "Outlines", "");
  blank.tokens = [{ name: "--brand", value: "#7c5cff" }];
  return { board: applyOps(blank, [{ op: "add", nodes: made.nodes, ids: made.roots, parent: null, page: blank.pages[0].id }]).board, root: made.roots[0] };
};
const convert = async (board: Board, ids: string[]) => {
  const outlines = await outlineText(board, ids);
  let b = board;
  const all: Op[] = [];
  for (const id of ids) {
    const ops = expandOps(b, outlineTextOps(b, id, outlines[id]));
    b = applyOps(b, ops).board;
    all.push(...ops);
  }
  return { board: b, ops: all, outlines };
};
const textsOf = (b: Board, root: string) => subtree(b, root).filter((x) => b.nodes[x].type === "text");

/** Each pixel with those around it: text is drawn a hair heavier than a shape, which isn't a difference in shape. */
function soft(f: { width: number; height: number; rgba: Buffer }) {
  const { width: w, height: h } = f;
  const out = Buffer.from(f.rgba);
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++)
      for (let k = 0; k < 3; k++) {
        let s = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) s += f.rgba[((y + dy) * w + x + dx) * 4 + k];
        out[(y * w + x) * 4 + k] = s / 9;
      }
  return { width: w, height: h, rgba: out };
}

/** How two pictures differ: the share of the words' pixels that are clearly not the same. */
function compare(a: Buffer, b: Buffer) {
  const p = soft(decodePng(a));
  const q = soft(decodePng(b));
  if (p.width !== q.width || p.height !== q.height) return { share: 1, worst: 255, size: `${p.width}×${p.height} became ${q.width}×${q.height}`, diff: null };
  let inked = 0;
  let off = 0;
  let worst = 0;
  const diff = Buffer.alloc(p.width * p.height * 4, 255);
  const ground = [p.rgba[0], p.rgba[1], p.rgba[2]];
  for (let i = 0; i < p.rgba.length; i += 4) {
    const d = Math.max(...[0, 1, 2].map((k) => Math.abs(p.rgba[i + k] - q.rgba[i + k])));
    if ([0, 1, 2].some((k) => Math.abs(p.rgba[i + k] - ground[k]) > 24)) inked++;
    if (d > 96) off++;
    worst = Math.max(worst, d);
    diff[i] = diff[i + 1] = diff[i + 2] = 255 - d;
  }
  return { share: off / Math.max(1, inked), worst, size: "", diff: encodePng({ width: p.width, height: p.height, rgba: diff }) };
}

const at = (css: string, words: string) => `<div style="width:520px;padding:32px;display:flex;flex-direction:column;background:#fff;color:#16161a"><p style="font-family:Inter;font-size:40px;line-height:1.2;${css}">${words}</p></div>`;
const CASES: Record<string, string> = {
  "a variable web font, kerned": at("font-weight:700;letter-spacing:-0.03em", "AVATAR Type, Office"),
  "an italic serif with a ligature": at("font-family:'Playfair Display';font-style:italic;font-weight:600", "fi flag Quality"),
  "the system font at a small size": at("font-family:-apple-system,system-ui;font-size:13px", "The quick brown fox jumps over the lazy dog, 0123456789."),
  "the computer's own fonts": at("font-family:Georgia,serif", "Georgia é ü ñ &amp; ½"),
  "words on several lines": at("font-size:22px;line-height:1.5", "A longer paragraph that runs over more than one line, so that every line has to break where it did before."),
  "centred and balanced": at("font-size:28px;text-align:center;text-wrap:balance", "A headline balanced over two or three lines in the middle"),
  "justified": at("font-size:20px;text-align:justify", "Justified words are spread out so that both edges line up, all but the last of the lines here."),
  "capitals and wide spacing": at("text-transform:uppercase;letter-spacing:0.14em;font-size:18px;font-weight:600", "Small caps label"),
  "colours and weights inside": at("font-size:32px", `Plain <b>bold</b> <span style="color:var(--brand)">token</span> <i style="color:#e11d48">red</i>`),
  "a gradient fill": at("font-size:56px;font-weight:800;background-image:linear-gradient(90deg,#4c8dff 0%,#d946ef 60%,#f59e0b 100%);background-clip:text;-webkit-background-clip:text;color:transparent", "Gradient"),
  "a gradient on one word": at("font-size:40px;font-weight:700", `Ship <span style="background-image:linear-gradient(135deg,#22c55e,#0ea5e9);background-clip:text;-webkit-background-clip:text;color:transparent">faster</span> now`),
  "a radial gradient": at("font-size:56px;font-weight:800;background-image:radial-gradient(circle at 30% 40%,#f43f5e 0%,#1d4ed8 80%);background-clip:text;-webkit-background-clip:text;color:transparent", "Radial glow"),
  "an underline around tails": at("text-decoration:underline;text-decoration-thickness:3px;text-underline-offset:5px;text-decoration-color:#e11d48", "gypsy quay"),
  "struck through": at("", `Was <s>$49</s> $29`),
  "a wavy underline": at("text-decoration:underline wavy #e11d48 2px;text-underline-offset:4px", "mispelled"),
  "a highlight": at("font-size:30px", `Some <span style="background-color:#fde047;border-radius:4px">marked words</span> here`),
  "an outlined stroke": at("font-size:60px;font-weight:800;-webkit-text-stroke:2px #e11d48;color:#fff", "Stroke"),
  "made bold by the browser": at("font-family:'Bebas Neue';font-weight:700", "SYNTHETIC BOLD"),
  "slanted by the browser": at("font-family:'Bebas Neue';font-style:italic", "SLANTED WORDS"),
  "Arabic": at("font-size:44px;direction:rtl", "مرحبا بالعالم"),
  "Japanese": at("font-size:40px", "日本語の文字"),
  "accents that combine": at("font-family:Georgia", "é x́ ạ̈"),
  "a pill with padding": `<div style="width:360px;padding:32px;display:flex;background:#fff"><p style="font-family:Inter;font-size:16px;font-weight:600;padding:10px 18px;border-radius:999px;background:#16161a;color:#fff;border:2px solid #7c5cff">Get started</p></div>`,
  "lined up by its baseline": `<div style="width:360px;padding:32px;display:flex;align-items:baseline;gap:6px;background:#fff;color:#16161a;font-family:Inter"><p style="font-size:56px;font-weight:700;line-height:1.1">$29</p><p style="font-size:18px">per month</p></div>`,
  "a shadow": at("font-size:56px;font-weight:800;text-shadow:0 4px 6px rgba(124,92,255,.6)", "Shadow"),
  "turned and see-through": at("font-size:40px;font-weight:700;transform:rotate(-6deg);opacity:.6;align-self:flex-start", "Turned"),
  "cut short with an ellipsis": at("font-size:28px;width:260px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis", "Far too long for the box it's in"),
  "two lines at most": at("font-size:22px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden", "A description that goes on for rather longer than the two lines that it's given here, so it stops."),
  "in a flex box": at("display:flex;align-items:center;justify-content:center;height:90px;font-size:26px", "Middle of it"),
  "set from top to bottom": at("font-size:28px;writing-mode:vertical-rl;height:220px;width:60px", "縦書き text"),
  "inside something scaled": `<div style="width:520px;padding:32px;background:#fff;color:#16161a"><div style="transform:scale(1.5) rotate(3deg);transform-origin:0 0;width:300px;display:flex;flex-direction:column"><p style="font-family:Inter;font-size:24px;font-weight:600">Scaled words that wrap onto two lines</p></div></div>`,
  "placed by hand from the right": `<div style="position:relative;width:520px;height:160px;background:#fff;color:#16161a"><p style="position:absolute;right:24px;bottom:20px;font-family:Inter;font-size:30px;font-weight:600">Bottom right</p></div>`,
  "a percentage of its frame": `<div style="width:520px;padding:32px;display:flex;background:#fff;color:#16161a"><p style="width:50%;font-family:Inter;font-size:22px;line-height:1.4;text-align:right">Half as wide as its frame, on the right</p></div>`,
  "a list of lines": at("font-size:20px;line-height:1.5;white-space:pre-wrap", "One<br>Two  spaced<br><br>Four"),
  "super and subscript": at("font-size:34px", "E = mc<sup>2</sup> H<sub>2</sub>O"),
  "an emoji among words": at("font-size:36px", "Launch 🚀 day"),
};

try {
  if (SHOTS) mkdirSync(SHOTS, { recursive: true });
  for (const [name, html] of Object.entries(CASES)) {
    if (only && !only.test(name)) continue;
    const { board, root } = boardOf(html);
    const ids = textsOf(board, root);
    const before = (await drawArtboard(board, root, [root], { scale: SCALE })).images[root];
    try {
      const got = await convert(board, ids);
      const after = (await drawArtboard(got.board, root, [root], { scale: SCALE })).images[root];
      const d = compare(before, after);
      if (SHOTS) {
        const file = path.join(SHOTS, name.replace(/[^a-z0-9]+/gi, "-"));
        writeFileSync(`${file}-1.png`, before);
        writeFileSync(`${file}-2.png`, after);
        if (d.diff) writeFileSync(`${file}-3.png`, d.diff);
      }
      const left = textsOf(got.board, root).length;
      const parts = ids.reduce((s, id) => s + (got.board.nodes[id].children?.length ?? 0), 0);
      // (A vector's box is kept on whole pixels, which can set it up to half of one from where words would sit.)
      check(!left && d.share < (/baseline/.test(name) ? 0.04 : 0.01), `${name}: the same as shapes (${parts} of them; ${(d.share * 100).toFixed(2)}% of its pixels differ${d.size ? `; ${d.size}` : ""})`);
    } catch (e) {
      check(false, `${name}: ${e instanceof Error ? e.stack : e}`);
    }
  }
  if (!only || only.test("the rest")) {
    // What it becomes: the layer it was, in its own colour and tokens.
    const { board, root } = boardOf(
      `<div style="width:500px;padding:20px;display:flex;flex-direction:column;background:#fff"><p data-name="Head" style="font-family:Inter;font-size:30px;color:var(--brand);margin-top:8px;opacity:.9">Colour <span style="color:var(--brand)">tokens</span> <b style="color:#e11d48">stay</b></p><p data-name="Off" style="font-family:Inter;font-size:20px">Not shown</p></div>`,
    );
    const [head, off] = textsOf(board, root);
    const hidden: Board = { ...board, nodes: { ...board.nodes, [head]: { ...board.nodes[head], hidden: true }, [off]: { ...board.nodes[off], style: { ...board.nodes[off].style, display: "none" } } } };
    const got = await convert(hidden, [head, off]);
    const n = got.board.nodes[head];
    const parts = (n.children ?? []).map((c) => got.board.nodes[c]);
    const fill = (from: number, to: number) => [...new Set(parts.slice(from, to).map((x) => x.attrs?.fill))].join();
    check(n.type === "svg" && n.name === "Head" && n.hidden && n.style.color === "var(--brand)" && n.style.opacity && n.style.marginTop === "8px" && !n.style.fontFamily, "it stays the same layer: its name, place, colour token and hidden state");
    check(fill(0, 6) === "currentColor" && /var\(--brand\)|currentColor/.test(fill(6, 12)) && fill(12, 16) === "#e11d48", `its letters take its colour, and words in their own keep it (${fill(0, 6)} · ${fill(6, 12)} · ${fill(12, 16)})`);
    check(got.board.nodes[off].type === "svg" && got.board.nodes[off].style.display === "none" && got.board.nodes[off].children!.length === 8, "a layer that isn't shown is converted, and still isn't shown");
    const back = applyOps(got.board, applyOps(hidden, got.ops).inverse).board;
    check(JSON.stringify(back.nodes[head]) === JSON.stringify(hidden.nodes[head]) && JSON.stringify(back.nodes[root]) === JSON.stringify(hidden.nodes[root]), "undone, the words are exactly as they were");

    // Straight on the page, and two artboards at once.
    const a = htmlToNodes(`<p style="font-family:Inter;font-size:40px;left:100px;top:50px">On the page</p>`);
    const c = htmlToNodes(`<div style="width:200px;height:80px"><p style="font-family:Inter;font-size:20px">Another</p></div>`);
    const blank = emptyBoard("p", "Page", "");
    const two = applyOps(blank, [{ op: "add", nodes: { ...a.nodes, ...c.nodes }, ids: [...a.roots, ...c.roots], parent: null, page: blank.pages[0].id }]).board;
    const texts = Object.values(two.nodes).filter((x) => x.type === "text").map((x) => x.id);
    const both = await convert(two, texts);
    check(texts.length === 2 && texts.every((x) => both.board.nodes[x].type === "svg") && both.board.pages[0].children.join() === two.pages[0].children.join(), "text straight on the page converts in its place, with text of another artboard at once");

    // A component with a gradient: its copies follow, drawn right even when the component itself isn't shown.
    const comp = boardOf(`<div style="width:420px;padding:20px;display:flex;flex-direction:column;gap:10px;background:#fff"><div data-name="Tag" data-component style="display:flex"><p style="font-family:Inter;font-size:34px;font-weight:800;background-image:linear-gradient(90deg,#2563eb,#db2777);background-clip:text;-webkit-background-clip:text;color:transparent">Gradient</p></div></div>`);
    const tag = comp.board.nodes[comp.root].children![0];
    const t = instanceTree(comp.board, tag, comp.root);
    let cb = applyOps(comp.board, expandOps(comp.board, [{ op: "add", nodes: t.nodes, ids: [t.id], parent: comp.root }])).board;
    const before = (await drawArtboard(cb, comp.root, [t.id], { scale: 2 })).images[t.id];
    const inCopy = Object.values(t.nodes).find((x) => x.type === "text")!.id;
    check(/in a copy of “Tag”/.test(outlineProblem(cb, inCopy) ?? ""), "text in a component's copy says where to convert it");
    cb = (await convert(cb, textsOf(comp.board, comp.root))).board;
    cb = applyOps(cb, [{ op: "set", id: tag, hidden: true }]).board;
    const d = compare(before, (await drawArtboard(cb, comp.root, [t.id], { scale: 2 })).images[t.id]);
    check(d.share < 0.01, `a component's copies follow it, gradient and all (${(d.share * 100).toFixed(2)}%)`);

    // A typeface the board carries itself, from a file (an OpenType one, drawn another way than the rest).
    const otf = process.env.OUTLINE_FONT;
    if (otf && existsSync(otf)) {
      const own = boardOf(at("font-family:'Own face';font-size:52px", "Own typeface &amp; co"));
      own.board.fonts = [{ family: "Own face", src: otf, weight: "400", style: "normal" } as BoardFont];
      const was = (await drawArtboard(own.board, own.root, [own.root], { scale: SCALE })).images[own.root];
      const is = (await drawArtboard((await convert(own.board, textsOf(own.board, own.root))).board, own.root, [own.root], { scale: SCALE })).images[own.root];
      if (SHOTS) writeFileSync(path.join(SHOTS, "own-2.png"), is);
      const f = compare(was, is);
      check(f.share < 0.01, `a typeface the board carries (${(f.share * 100).toFixed(2)}%)`);
    }

    const long = boardOf(`<div style="width:900px"><p style="font-family:Inter;font-size:10px">${"lorem ipsum dolor ".repeat(500)}</p></div>`);
    check(await outlineText(long.board, textsOf(long.board, long.root)).then(() => false, (e) => /Pick fewer/.test(e.message)), "far too many letters are turned down, with what to do");
    check(svgGradient("linear-gradient(to right, red, blue)", { x: 0, y: 0, width: 100, height: 50 })?.includes("x2=\"100\""), "a gradient to one side runs from edge to edge");
  }
} finally {
  await closeBrowser();
}
console.log(failures ? `\n${failures} failed` : "\nAll passed");
process.exit(failures ? 1 : 0);
