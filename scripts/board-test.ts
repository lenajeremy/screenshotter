/**
 * Boards, end to end: the core (HTML in and out, every step undone exactly) and the agent tools
 * through a real MCP client over stdio, against the built server, in a scratch folder.
 *
 *   npm run build && npm run test:board
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import http from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
// Tests never ask the Keychain (macOS would ask the person to allow it).
process.env.SCREENSHOTTER_NO_KEYCHAIN = "1";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { OpError, addHtmlOps, applyOps, cloneTree, collectTokensForNodes, componentOps, defaultRecipients, detachOps, emptyBoard, expandOps, extractRootTokens, flattenSvgOps, fontFamilies, htmlToNodes, instanceTree, mapPath, nodeHtml, parseHtml, parsePath, parseStyle, preparePasteTokens, resetOps, resolveTokens, settleStyle, splitSvgOps, styleText, tokensStyleTag, treeText, vectorFit, vectorTransform, type Board, type Op } from "../src/board/core.js";

let failures = 0;
const check = (ok: unknown, what: string) => {
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"} ${what}`);
};

// ---------------------------------------------------------------------------------------------
// Core

const CARD = `<div style="display:flex;flex-direction:column;gap:12px;padding:24px;width:320px;border-radius:16px;background:#fff;box-shadow:0 8px 24px rgba(0,0,0,.12);font-family:Inter,sans-serif"><h2 style="margin:0;font-size:20px;font-weight:600;color:#111">Weekly report</h2><p style="margin:0;font-size:14px;line-height:20px;color:#555">Three projects shipped, <b>two</b> in review.</p><div style="display:flex;gap:8px"><span style="padding:8px 14px;border-radius:999px;background:#111;color:#fff;font-size:13px">Open</span><span style="padding:8px 14px;border-radius:999px;border:1px solid #ddd;font-size:13px">Later</span></div></div>`;
{
  const got = htmlToNodes(CARD);
  const root = got.nodes[got.roots[0]];
  check(got.roots.length === 1 && root.type === "frame" && root.children?.length === 3, "a card becomes one frame with three layers");
  const [h, p, row] = root.children!.map((id) => got.nodes[id]);
  check(h.type === "text" && h.text === "Weekly report" && h.style.fontWeight === "600", "a heading is a text layer, its own weight kept over the tag's");
  check(p.type === "text" && p.text === 'Three projects shipped, <b style="font-weight:700">two</b> in review.', "inline tags stay inside the words");
  check(row.type === "frame" && row.children?.length === 2 && row.children.every((c) => got.nodes[c].type === "text"), "the buttons are text layers in a row");
  check(row.style.display === "flex" && !row.style.flexDirection, "a flex row stays a row");
  // Spaces and line breaks stay where the HTML's white-space keeps them, and run together elsewhere.
  const wordsOf = (h: string) => Object.values(htmlToNodes(h).nodes).filter((n) => n.type === "text").map((n) => n.text).join("|");
  check(
    wordsOf("<pre>\n  a {\n    b\n  }</pre>") === "  a {\n    b\n  }" &&
      wordsOf(`<p style="white-space:pre-wrap">a  b\n c</p>`) === "a  b\n c" &&
      wordsOf(`<div style="white-space:pre;display:flex"><p>a</p><p>  b</p><p style="white-space:normal">  c  d </p></div>`) === "a|  b|c d" &&
      wordsOf(`<p style="white-space:pre-line">  a   b \n  c</p>`) === "a b\nc" &&
      wordsOf("<p>\n  a   b\n</p>") === "a b",
    "a code block keeps its spaces and line breaks; other words run together as the browser shows them",
  );
  const block = htmlToNodes(`<div><div style="height:10px"></div><p>Hi</p></div>`);
  check(block.nodes[block.roots[0]].style.display === "flex" && block.nodes[block.roots[0]].style.flexDirection === "column", "a block becomes a flex column");
  {
    // The fonts words need: set on the layer, around it, in a `font`, or on some of the words.
    {
      const made = htmlToNodes(`<div style="width:400px;height:300px;font-family:'DM Sans';font-weight:600"><p>a <span style="font-family:&quot;Red Hat Mono&quot;, monospace;font-weight:500">b</span></p><p style="font:700 20px/1.2 Archivo, sans-serif">c</p><p style="font-family:Manrope;font-weight:400">d <b>e</b></p></div><div style="width:10px;height:10px"><p>f</p></div>`);
      const blank = emptyBoard("f", "F", "");
      const b = applyOps(blank, [{ op: "add", nodes: made.nodes, ids: made.roots, parent: null, page: blank.pages[0].id }]).board;
      const fonts = Object.fromEntries([...fontFamilies(b, made.roots)].map(([k, v]) => [k, [...v].sort().join()]));
      check(JSON.stringify(fonts) === JSON.stringify({ "DM Sans": "600", "Red Hat Mono": "500", Archivo: "700", Manrope: "700", Inter: "" }), `the web fonts asked for are the ones the words use, at their weights (${JSON.stringify(fonts)})`);
    }
    // A synced board's styles come back with their keys sorted by length: what drew before has to draw after.
    const sorted = (o: Record<string, string>) => Object.fromEntries(Object.entries(o).sort(([x], [y]) => x.length - y.length || (x < y ? -1 : 1)));
    const same = (s: Record<string, string>) => JSON.stringify(settleStyle(sorted(settleStyle(s)))) === JSON.stringify(sorted(settleStyle(s)));
    check(JSON.stringify(settleStyle({ backgroundColor: "#ffffff", background: "var(--ground)" })) === '{"background":"var(--ground)"}', "a colour that a later background resets isn't kept");
    check(Object.keys(settleStyle({ background: "var(--ground)", backgroundColor: "#ffffff" })).length === 2, "one after it is");
    check(settleStyle({ inset: "0", top: "auto" }).top === "auto" && settleStyle({ inset: "0", top: "auto" }).left === "0" && settleStyle({ inset: "0 4px", width: "1px" }).inset === "0 4px", "inset with a side of its own is written out as its sides");
    check(settleStyle({ fontSize: "14px", font: "600 20px" }).fontSize === "14px" && settleStyle({ fontSize: "14px", font: "600 20px Inter" }).fontSize === undefined, "a font the browser wouldn't take resets nothing");
    check([{ backgroundColor: "#fff", background: "red" }, { top: "auto", inset: "0" }, { inset: "0", left: "4px" }, { fontSize: "1px", font: "400 2px/3px a" }, { paddingTop: "1px", padding: "2px" }].every((x) => same(x as Record<string, string>)), "a settled style is the same however its keys are sorted");
    const one = emptyBoard("ord", "Order", new Date().toISOString());
    one.nodes = { a: { id: "a", type: "frame", name: "A", parent: null, style: { fontSize: "14px", padding: "8px", paddingTop: "2px", backgroundColor: "#f00" }, children: [] } };
    one.pages[0].children = ["a"];
    const steps: Op[][] = [
      [{ op: "set", id: "a", style: { font: "600 20px Inter" } }],
      [{ op: "set", id: "a", style: { background: "blue" } }],
      [{ op: "set", id: "a", style: { paddingTop: null, padding: "4px" } }],
      [{ op: "set", id: "a", style: { paddingTop: null, padding: null } }],
    ];
    for (const ops of steps) {
      const did = applyOps(one, ops);
      const back = applyOps(did.board, did.inverse).board.nodes.a.style;
      const draws = (x: Record<string, string>) => JSON.stringify(sorted(settleStyle(x)));
      check(draws(back) === draws(one.nodes.a.style), `undo of ${JSON.stringify((ops[0] as { style: unknown }).style)} draws what it did (${JSON.stringify(back)})`);
    }
    const late = applyOps({ ...one, nodes: { a: { ...one.nodes.a, style: { fontSize: "14px", font: "600 20px Inter" } } } }, [{ op: "set", id: "a", style: { fontSize: "18px" } }]).board.nodes.a.style;
    check(Object.keys(late).indexOf("fontSize") > Object.keys(late).indexOf("font") && late.fontSize === "18px", "a size set on a layer with a font shorthand counts");
  }
  const icon = htmlToNodes(`<svg viewBox="0 0 24 24" onclick="x()"><path d="M0 0h24v24" /><script>bad()</script></svg>`);
  const svg = icon.nodes[icon.roots[0]];
  const part = icon.nodes[svg.children![0]];
  check(svg.type === "svg" && svg.style.width === "24px" && !svg.svg && svg.attrs?.viewBox === "0 0 24 24" && !svg.attrs.onclick && svg.children?.length === 1, "an svg is a vector in parts, made safe, sized from its viewBox");
  {
    // Video: as HTML has it coming in; as Figma's playback (autoplay, loop, sound) when unset.
    const { videoSettings } = await import("../src/board/core.js");
    const a = htmlToNodes('<video src="/x/clip.mp4" autoplay loop muted style="width:320px;height:180px"></video>');
    const va = a.nodes[a.roots[0]];
    check(va.type === "video" && va.src === "/x/clip.mp4" && va.style.objectFit === "cover" && va.video?.autoplay === true && va.video.loop === true && va.video.muted === true, "a <video> is a video layer, playing as its attributes say");
    const b2 = htmlToNodes('<video style="width:320px;height:180px"><source src="/x/clip.webm" type="video/webm"></video>');
    const vb = b2.nodes[b2.roots[0]];
    check(vb.src === "/x/clip.webm" && vb.video?.autoplay === false && vb.video.loop === false && vb.video.muted === false, "its file can come from a <source>; no attributes, no autoplay");
    const d = videoSettings({});
    check(d.autoplay && d.loop && !d.muted, "unset, a video autoplays and loops with sound, as Figma's do");
    const vb2 = { ...emptyBoard("vid", "Video", new Date().toISOString()) };
    vb2.nodes = { v1: { id: "v1", type: "video", name: "Clip", parent: null, style: { width: "320px", height: "180px" }, src: "/x/clip.mp4", poster: "/x/clip.jpg", video: { autoplay: true, loop: false, muted: true } } };
    vb2.pages[0].children = ["v1"];
    const live = nodeHtml(vb2, "v1");
    const still = nodeHtml(vb2, "v1", { still: true });
    check(/^<video\b/.test(live) && / poster="\/x\/clip\.jpg" autoplay muted playsinline/.test(live) && !/ loop/.test(live), `as HTML it's a <video> with its settings (${live.slice(0, 160)})`);
    check(/^<img\b[^>]* src="\/x\/clip\.jpg"/.test(still), "in pictures of the board it's its still");
    const set = applyOps(vb2, [{ op: "set", id: "v1", video: { autoplay: false, loop: true, muted: false }, poster: "/x/other.jpg" }]);
    const back = applyOps(set.board, set.inverse).board.nodes.v1;
    check(set.board.nodes.v1.video?.loop === true && set.board.nodes.v1.poster === "/x/other.jpg" && back.video?.loop === false && back.poster === "/x/clip.jpg", "its playback and still change, and undo");
  }
  check(part.type === "vector" && part.tag === "path" && part.attrs?.d === "M0 0h24v24" && part.name === "Path", "its path is a part of its own, with its attributes");

  // Unsplash sources on boards: words are a search ("#2" the second photo); an id names one photo.
  const { unsplashRef, isUnsplash } = await import("../src/board/photos.js");
  check(unsplashRef("unsplash:ramen bowl").ref === "unsplash:search:ramen bowl" && unsplashRef("unsplash:ramen bowl #2").pick === 1 && unsplashRef("unsplash:skateboards").ref === "unsplash:search:skateboards", "unsplash:<words> is a search, and #2 takes the second photo");
  check(unsplashRef("unsplash:TWTxHN2QIGc").ref === "unsplash:TWTxHN2QIGc" && isUnsplash("https://unsplash.com/photos/ramen-dish-TWTxHN2QIGc") && !isUnsplash("/Users/me/a.png"), "an id or a photo's page names one photo");
  const { cssWithPhotos } = await import("../src/board/photos.js");
  const warned: string[] = [];
  const credited: string[] = [];
  const box = { width: 400, height: 225 };
  const placed = await cssWithPhotos("url(unsplash:ramen) center / cover", box, warned, credited, async () => ({ src: "/lib/ramen.jpg", credit: "Photo by A" }));
  const used = await cssWithPhotos("url(unsplash:mars rover) center / cover", box, warned, credited, async () => {
    throw new Error("This Unsplash key's searches are used up for the hour.");
  });
  check(placed === 'url("/lib/ramen.jpg") center / cover' && credited.join() === "Photo by A", "url(unsplash:…) becomes the photo's file, with its credit");
  check(used === null && /used up/.test(warned.join()) && /keeps what it had/.test(warned.join()), "a photo that can't be had leaves the layer as it was, and says why");
  const { unsplashKey } = await import("../src/util/keys.js");
  const savedKey = process.env.UNSPLASH_ACCESS_KEY;
  process.env.UNSPLASH_ACCESS_KEY = " k-from-the-app ";
  const fromApp = await unsplashKey();
  delete process.env.UNSPLASH_ACCESS_KEY;
  const none = await unsplashKey();
  if (savedKey !== undefined) process.env.UNSPLASH_ACCESS_KEY = savedKey;
  check(fromApp === "k-from-the-app" && none === undefined, "the Unsplash key comes from the app when it hands one over; tests never ask the Keychain");

  // Vectors: parts, defs, words, groups; HTML out and back.
  const art = htmlToNodes(`<svg width="100" height="50" fill="none"><defs><linearGradient id="g"><stop offset="0" stop-color="#f00"/></linearGradient></defs><g transform="translate(5 5)" onclick="x()"><rect x="0" y="0" width="20" height="10" rx="2" fill="url(#g)"/><circle cx="40" cy="20" r="8" stroke="#000"/></g><text x="60" y="30" font-size="12">Hi <tspan fill="red">there</tspan></text><a href="javascript:bad()"><path d="m10 40l20 0"/></a></svg>`);
  const av = art.nodes[art.roots[0]];
  const kids = av.children!.map((c) => art.nodes[c]);
  check(av.attrs?.viewBox === "0 0 100 50" && av.attrs.fill === "none" && /linearGradient/.test(av.defs ?? ""), "an svg without a viewBox gets one from its size; its gradients go in its defs");
  check(kids.map((k) => k.tag).join() === "g,text,g" && art.nodes[kids[0].children![1]].tag === "circle" && !kids[0].attrs?.onclick && !kids[2].attrs?.href, "groups hold their parts; links become groups; handlers and script links go");
  check(kids[1].name === "Hi there" && /<tspan fill="red">there<\/tspan>/.test(kids[1].text ?? ""), "SVG words are a part named by what they say, tspans kept");
  const vb = { ...emptyBoard("v", "V", "now"), nodes: art.nodes };
  vb.pages[0].children = art.roots;
  const out = nodeHtml(vb, art.roots[0], { ids: true });
  check(/<svg xmlns="http:\/\/www.w3.org\/2000\/svg"[^>]* viewBox="0 0 100 50"/.test(out) && /<rect data-id="[a-z0-9]+"[^>]* rx="2" fill="url\(#g\)"/.test(out) && /<defs><linearGradient/.test(out), "a vector in parts comes out as one <svg>, each part with its id");
  const back = htmlToNodes(nodeHtml(vb, art.roots[0]));
  check(Object.values(back.nodes).filter((n) => n.type === "vector").length === Object.values(art.nodes).filter((n) => n.type === "vector").length, "and reads back in the same parts");
  const whole = htmlToNodes(`<svg viewBox="0 0 10 10"><path d="M0 0"/></svg>`, { wholeSvg: true });
  check(Boolean(whole.nodes[whole.roots[0]].svg) && !whole.nodes[whole.roots[0]].children, "a sticker can come in as one piece");

  // Geometry: parts move and resize in their own coordinates.
  const rect = { ...art.nodes[kids[0].children![0]] };
  const fitR = vectorFit(rect, { x: 0, y: 0, width: 20, height: 10 }, { x: 10, y: 5, width: 40, height: 10 });
  check(fitR?.attrs.x === "10" && fitR.attrs.y === "5" && fitR.attrs.width === "40" && fitR.attrs.height === "10", "a rect resized: x, y, width, height");
  const circ = art.nodes[kids[0].children![1]];
  const c1 = vectorFit(circ, { x: 32, y: 12, width: 16, height: 16 }, { x: 34, y: 12, width: 16, height: 16 });
  const c2 = vectorFit(circ, { x: 32, y: 12, width: 16, height: 16 }, { x: 32, y: 12, width: 32, height: 16 });
  check(c1?.attrs.cx === "42" && c1.attrs.r === "8" && c2?.tag === "ellipse" && c2.attrs.rx === "16" && c2.attrs.ry === "8" && c2.attrs.r === null, "a circle moves by its centre; stretched, it becomes an ellipse");
  check(parsePath("M0 0a5 5 0 011 1z").map((x) => x.c + x.a.join(",")).join(" ") === "M0,0 a5,5,0,0,1,1,1 z", "path data reads run-together arc flags");
  check(mapPath("M10 10l5 0H30v5", (x, y) => [x * 2, y + 1], 2, 1) === "M20 11l10 0H60v5", "a path's absolute points map, its relative ones scale");
  check(vectorFit({ ...circ, tag: "path", attrs: { d: "m10 40l20 0" } }, { x: 10, y: 40, width: 20, height: 0 }, { x: 15, y: 50, width: 20, height: 0 })?.attrs.d === "m15 50l20 0", "a path moves: its first move is absolute even in lower case");
  check(vectorFit(kids[0], { x: 0, y: 0, width: 10, height: 10 }, { x: 5, y: 0, width: 10, height: 10 }) === null, "a group can't move by its own coordinates…");
  check(vectorTransform("translate(5 5)", { x: 0, y: 0, width: 10, height: 10 }, { x: 3, y: 4, width: 10, height: 10 }) === "translate(8 9)", "…so it gets a transform, a move folded into the one before");
  check(vectorTransform("rotate(10)", { x: 0, y: 0, width: 10, height: 10 }, { x: 0, y: 0, width: 20, height: 10 }) === "translate(0 0) scale(2 1) rotate(10)", "a resize goes before the transform it had");

  // Split into parts and back to one piece.
  let sb = applyOps(emptyBoard("s", "S", "now"), [{ op: "add", nodes: { a: { id: "a", type: "frame", name: "A", parent: null, style: {}, children: [] }, v: { id: "v", type: "svg", name: "Star", parent: "a", style: { width: "20px", height: "20px" }, svg: `<svg viewBox="0 0 20 20"><circle cx="10" cy="10" r="5" fill="#ff0"/><path d="M0 0h4"/></svg>` } }, ids: ["a"], parent: null }]).board;
  sb.nodes.a.children = ["v"];
  sb = applyOps(sb, splitSvgOps(sb, "v")).board;
  check(!sb.nodes.v.svg && sb.nodes.v.attrs?.viewBox === "0 0 20 20" && sb.nodes.v.children?.length === 2 && sb.nodes[sb.nodes.v.children[0]].tag === "circle", "a vector in one piece splits into its parts");
  const moved = applyOps(sb, [{ op: "set", id: sb.nodes.v.children![0], attrs: { fill: "#f00" } }]).board;
  sb = applyOps(moved, flattenSvgOps(moved, "v")).board;
  check(Boolean(sb.nodes.v.svg) && /<circle cx="10" cy="10" r="5" fill="#f00"/.test(sb.nodes.v.svg!) && !sb.nodes.v.children?.length && !sb.nodes.v.attrs?.viewBox, "and back into one piece, with the change made to a part");
  let refused = "";
  try {
    applyOps(moved, [{ op: "move", id: moved.nodes.v.children![0], parent: "a" }]);
  } catch (e) {
    refused = e instanceof OpError ? e.message : "";
  }
  let refused2 = "";
  try {
    applyOps(moved, [{ op: "add", nodes: { f: { id: "f", type: "frame", name: "F", parent: null, style: {}, children: [] } }, ids: ["f"], parent: "v" }]);
  } catch (e) {
    refused2 = e instanceof OpError ? e.message : "";
  }
  check(/part of a vector/.test(refused) && /Only a vector's parts/.test(refused2), "a part can't leave its vector, and a frame can't go into one");
  check(htmlToNodes(`<div class="p-4">x</div>`).warnings.length === 1, "class names are warned about");
  check(styleText(parseStyle("background: url(data:image/png;base64,AA==); color: red")) === "background:url(data:image/png;base64,AA==);color:red", "styles with semicolons in url() survive");

  // Every step undoes exactly.
  let b: Board = emptyBoard("testboard", "Test", new Date().toISOString());
  const pid = b.pages[0].id;
  b = applyOps(b, [{ op: "add", nodes: got.nodes, ids: got.roots, parent: null, page: pid }]).board;
  const before = JSON.stringify(b);
  const id = got.roots[0];
  const steps = [
    { op: "set" as const, id, style: { padding: "40px", gap: null }, name: "Card" },
    { op: "move" as const, id: row.id, parent: id, index: 0 },
    { op: "delete" as const, ids: [h.id, p.id] },
    { op: "token" as const, name: "brand", value: "#4c8dff" },
    { op: "addPage" as const, page: { id: "p2page", name: "Two", children: [] } },
    { op: "rename" as const, name: "Renamed" },
  ];
  const { board: after, inverse } = applyOps(b, steps);
  check(after.nodes[id].children?.length === 1 && after.nodes[id].children![0] === row.id && after.tokens.length === 1 && after.pages.length === 2, "steps change the board");
  check(JSON.stringify(b) === before, "the board before is left as it was");
  const undone = applyOps(after, inverse).board;
  const canon = (v: unknown): unknown => (Array.isArray(v) ? v.map(canon) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b)).map(([k, x]) => [k, canon(x)])) : v);
  check(JSON.stringify(canon(undone)) === JSON.stringify(canon(JSON.parse(before))), "the inverse steps put it back exactly");
  const html = nodeHtml(b, id, { ids: true });
  check(html.includes(`data-id="${id}"`) && html.includes("Weekly report") && !html.includes("left:"), "a layer comes back out as HTML");
  check(treeText(b, id).split("\n").length === 6, "the outline lists every layer");
}

// ---------------------------------------------------------------------------------------------
// Components

{
  let b: Board = emptyBoard("compboard", "Components", new Date().toISOString());
  const page = b.pages[0].id;
  const run = (ops: Op[]) => {
    const r = applyOps(b, expandOps(b, ops));
    b = r.board;
    return r.inverse;
  };
  const got = htmlToNodes(`<div data-name="Screen" style="display:flex;flex-direction:column;gap:8px;width:390px;height:600px">${CARD}</div>`);
  run([{ op: "add", nodes: got.nodes, ids: got.roots, parent: null, page }]);
  const screen = got.roots[0];
  const card = b.nodes[screen].children![0];
  const [title, , row] = b.nodes[card].children!;
  run(componentOps(b, card));
  const copy = (n = 1) =>
    Array.from({ length: n }, () => {
      const t = instanceTree(b, card, screen);
      run([{ op: "add", nodes: t.nodes, ids: [t.id], parent: screen }]);
      return t.id;
    });
  const [c1, c2] = copy(2);
  const titleIn = (root: string) => b.nodes[root].children!.find((x) => b.nodes[x].master === title)!;
  check(b.nodes[c1].instanceOf === card && b.nodes[titleIn(c1)].text === "Weekly report", "a copy of a component has its layers, each following the component's");
  const before = JSON.stringify(b);
  const undo = run([{ op: "set", id: title, style: { color: "#ff3b30" } }]);
  check(b.nodes[titleIn(c1)].style.color === "#ff3b30" && b.nodes[titleIn(c2)].style.color === "#ff3b30", "a change to the component is made in every copy");
  b = applyOps(b, undo).board;
  check(JSON.stringify(b) === before, "undoing it takes it back in the copies too");
  run([{ op: "set", id: titleIn(c1), text: "Monthly report" }]);
  check(b.nodes[titleIn(c1)].overrides?.includes("text") === true, "a change made in a copy is remembered as the copy's own");
  run([{ op: "set", id: title, text: "Weekly digest", style: { fontSize: "22px" } }]);
  check(b.nodes[titleIn(c1)].text === "Monthly report" && b.nodes[titleIn(c1)].style.fontSize === "22px" && b.nodes[titleIn(c2)].text === "Weekly digest", "the component's change leaves a copy's own words alone, and changes the rest");
  const extra = htmlToNodes(`<p style="margin:0">Due Friday</p>`);
  extra.nodes[extra.roots[0]].parent = card;
  run([{ op: "add", nodes: extra.nodes, ids: extra.roots, parent: card, index: 1 }]);
  check([c1, c2].every((c) => b.nodes[b.nodes[c].children![1]].text === "Due Friday"), "a layer added to the component appears in every copy, in the same place");
  run([{ op: "move", id: row, parent: card, index: 0 }]);
  check([c1, c2].every((c) => b.nodes[b.nodes[c].children![0]].master === row), "a layer moved in the component moves in every copy");
  run([{ op: "delete", ids: [extra.roots[0]] }]);
  check([c1, c2].every((c) => b.nodes[c].children!.length === 3), "a layer deleted from the component goes from every copy");
  let refused = 0;
  for (const ops of [[{ op: "delete", ids: [titleIn(c1)] }], [{ op: "add", nodes: htmlToNodes("<p>x</p>").nodes, ids: [], parent: c1 }]] as Op[][]) {
    try {
      run(ops);
    } catch (e) {
      if (e instanceof OpError) refused++;
    }
  }
  check(refused === 2, "layers can't be deleted from, or added to, a copy");
  run(resetOps(b, c1));
  check(b.nodes[titleIn(c1)].text === "Weekly digest" && !b.nodes[titleIn(c1)].overrides, "reset makes a copy match its component again");
  run(detachOps(b, c2));
  run([{ op: "set", id: title, text: "Changed again" }]);
  check(b.nodes[titleIn(c1)].text === "Changed again" && !Object.values(b.nodes).some((n) => n.master && n.id.length && n.parent === c2) && b.nodes[c2].children!.every((x) => b.nodes[x].text !== "Changed again"), "a detached copy stops following");
  run([{ op: "delete", ids: [card] }]);
  check(!b.nodes[c1].instanceOf && b.nodes[c1].children!.every((x) => !b.nodes[x].master), "deleting the component leaves its copies as ordinary layers");
}

// Renaming a token renames every var() that uses it, as one change, and copies keep following.
{
  const { renameTokenOps } = await import("../src/board/core.js");
  let b = emptyBoard("t", "T", "now");
  const run = (ops: Op[]) => {
    const r = applyOps(b, expandOps(b, ops));
    b = r.board;
    return r.inverse;
  };
  run([
    { op: "token", name: "--brand", value: "#ff3b30" },
    { op: "token", name: "--brand-2", value: "#0a84ff" },
    { op: "token", name: "--accent", value: "var(--brand)" },
  ]);
  const got = htmlToNodes(`<div data-name="Card" style="display:flex;background:var(--brand);border:2px solid var(--brand-2);color:var(--brand, red)"><p style="margin:0">Hi <span style="color:var(--brand)">there</span></p><svg viewBox="0 0 10 10"><defs><linearGradient id="g"><stop offset="0" style="stop-color:var(--brand)"/></linearGradient></defs><circle cx="5" cy="5" r="4" fill="var(--brand)"/></svg></div>`);
  run([{ op: "add", nodes: got.nodes, ids: got.roots, parent: null, page: b.pages[0].id }]);
  const card = got.roots[0];
  run(componentOps(b, card));
  const t = instanceTree(b, card, null);
  run([{ op: "add", nodes: t.nodes, ids: [t.id], parent: null, page: b.pages[0].id }]);
  const before = JSON.stringify(b);
  const undo = run(renameTokenOps(b, "brand", "primary"));
  const all = JSON.stringify(b.nodes);
  check(b.tokens.map((x) => x.name).join() === "--primary,--brand-2,--accent" && b.tokens[2].value === "var(--primary)", "renaming a token keeps its place, and tokens that point at it follow");
  check(!all.includes("var(--brand)") && !all.includes("var(--brand,") && all.includes("var(--brand-2)") && all.includes("var(--primary, red)"), "every var() using it is renamed (styles, words, vector attributes, gradients), and not a token whose name starts the same");
  check(!Object.values(b.nodes).some((n) => n.overrides?.length), "renaming isn't a change made in the component's copies");
  b = applyOps(b, undo).board;
  check(JSON.stringify(b) === before, "undoing it puts every name back");
  let refused = "";
  try {
    renameTokenOps(b, "brand", "brand-2");
  } catch (e) {
    refused = (e as Error).message;
  }
  check(/already/.test(refused), "a token can't be renamed to one that's there already");
}

// Copying layers with variables carries their used variables (direct, transitive, ancestor-scoped,
// shader/effect/SVG/text) and merges them cleanly onto another board without clobbering conflicts.
{
  let src = emptyBoard("src", "Source", "now");
  src = applyOps(src, [
    { op: "token", name: "--base-rose", value: "#e11d48" },
    { op: "token", name: "--brand", value: "var(--base-rose)" },
    { op: "token", name: "--surface", value: "#18181b" },
    { op: "token", name: "--unused", value: "#00ff00" },
    { op: "token", name: "--cyc-a", value: "var(--cyc-b)" },
    { op: "token", name: "--cyc-b", value: "var(--cyc-a)" },
  ]).board;
  const parsed = htmlToNodes(
    `<div data-name="Outer" style="--outer-accent:#f59e0b;width:400px;height:300px">` +
      `<div data-name="Card" style="background:var(--surface);border:2px solid var(--brand);--local-pad:12px;padding:var(--local-pad);outline:1px solid var(--outer-accent)">` +
      `<p style="color:var(--brand)">Hi <span style="color:var(--cyc-a)">loop</span></p>` +
      `<div data-name="LocalBox" style="--brand:#000000"><p style="color:var(--brand)">Dark</p></div>` +
      `<svg viewBox="0 0 10 10"><circle cx="5" cy="5" r="4" fill="var(--brand)"/></svg>` +
      `</div>` +
      `</div>`,
  );
  src = applyOps(src, [{ op: "add", nodes: parsed.nodes, ids: parsed.roots, parent: null, page: src.pages[0].id }]).board;
  const outerId = parsed.roots[0];
  const cardId = src.nodes[outerId].children![0];

  const collected = collectTokensForNodes(src, [cardId]);
  const names = collected.map((t) => t.name);
  check(
    names.includes("--base-rose") &&
      names.includes("--brand") &&
      names.includes("--surface") &&
      names.includes("--outer-accent") &&
      names.includes("--cyc-a") &&
      names.includes("--cyc-b") &&
      !names.includes("--unused") &&
      !names.includes("--local-pad"),
    "collectTokensForNodes gathers direct, transitive, cyclic, and ancestor-scoped vars while skipping unused and local-only vars",
  );
  check(collected.find((t) => t.name === "--outer-accent")?.scoped === true && !collected.find((t) => t.name === "--brand")?.scoped, "ancestor-scoped vars are marked scoped while board tokens are not");

  // HTML round-trip via <style data-board-tokens> preserves values with quotes/parens/semicolons and emits zero warnings.
  const tag = tokensStyleTag([...collected, { name: "--bg-svg", value: 'url("data:image/svg+xml;utf8,<svg/>")' }]);
  const back = htmlToNodes(`${tag}\n${nodeHtml(src, cardId)}`);
  check(
    back.warnings.length === 0 &&
      (back.tokens?.length ?? 0) === collected.length + 1 &&
      back.tokens?.find((t) => t.name === "--bg-svg")?.value === 'url("data:image/svg+xml;utf8,<svg/>")',
    "htmlToNodes extracts :root variables from <style data-board-tokens> without warnings",
  );
  const mixedStyle = extractRootTokens(`:root { --a: #111; } .btn { color: red; }`);
  check(mixedStyle.tokens.length === 1 && mixedStyle.tokens[0].name === "--a" && mixedStyle.hasOtherRules, "extractRootTokens extracts :root tokens from mixed stylesheets while still flagging non-root rules");

  // Paste into a brand-new empty board: adds all needed tokens, undo removes both layers and tokens.
  let dst = emptyBoard("dst", "Dest", "now");
  const cloned = cloneTree(src, cardId, null);
  const prepEmpty = preparePasteTokens(dst, null, collected, cloned.nodes, [cloned.id], { sameBoard: false });
  const appliedEmpty = applyOps(dst, [...prepEmpty.ops, { op: "add", nodes: cloned.nodes, ids: [cloned.id], parent: null, page: dst.pages[0].id }]);
  dst = appliedEmpty.board;
  check(
    dst.tokens.some((t) => t.name === "--base-rose" && t.value === "#e11d48") &&
      dst.tokens.some((t) => t.name === "--brand" && t.value === "var(--base-rose)") &&
      dst.tokens.some((t) => t.name === "--outer-accent" && t.value === "#f59e0b"),
    "pasting into a new board copies all used tokens and ancestor-scoped variables intact",
  );
  const undoneEmpty = applyOps(dst, appliedEmpty.inverse).board;
  check(undoneEmpty.tokens.length === 0 && Object.keys(undoneEmpty.nodes).length === 0, "undoing a paste with variables removes both the layers and the added tokens");

  // Paste into a board with conflicting --base-rose & --brand: preserves target tokens, disambiguates pasted copy, respects local shadow, and reuses on second paste.
  let conflict = emptyBoard("cf", "Conflict", "now");
  conflict = applyOps(conflict, [
    { op: "token", name: "--base-rose", value: "#2563eb" },
    { op: "token", name: "--brand", value: "var(--base-rose)" },
    { op: "token", name: "--surface", value: "#18181B" }, // same color, uppercase hex -> should reuse!
  ]).board;
  const c1 = cloneTree(src, cardId, null);
  const prep1 = preparePasteTokens(conflict, null, collected, c1.nodes, [c1.id], { sameBoard: false });
  conflict = applyOps(conflict, [...prep1.ops, { op: "add", nodes: c1.nodes, ids: [c1.id], parent: null, page: conflict.pages[0].id }]).board;
  const pastedRoot = conflict.nodes[c1.id];
  const localBox = Object.values(conflict.nodes).find((n) => n.name === "LocalBox")!;
  const localText = conflict.nodes[localBox.children![0]];
  check(
    conflict.tokens.find((t) => t.name === "--base-rose")?.value === "#2563eb" &&
      conflict.tokens.find((t) => t.name === "--brand")?.value === "var(--base-rose)" &&
      conflict.tokens.find((t) => t.name === "--base-rose-2")?.value === "#e11d48" &&
      conflict.tokens.find((t) => t.name === "--brand-2")?.value === "var(--base-rose-2)" &&
      !conflict.tokens.some((t) => t.name === "--surface-2") &&
      resolveTokens(pastedRoot.style.border ?? "", conflict.tokens) === "2px solid #e11d48" &&
      localText.style.color === "var(--brand)",
    "conflicting tokens disambiguate cleanly without clobbering target tokens, reuse matching hexes, and respect local shadows",
  );
  // Second paste reuses --base-rose-2 and --brand-2 instead of creating -3.
  const c2 = cloneTree(src, cardId, null);
  const prep2 = preparePasteTokens(conflict, null, collected, c2.nodes, [c2.id], { sameBoard: false });
  check(prep2.ops.length === 0 && prep2.renamed["--brand"] === "--brand-2", "pasting the same conflicting frame a second time reuses disambiguated tokens");

  // Same-board paste outside an ancestor keeps ancestor-scoped variable scoped on pasted root without polluting board.tokens.
  const cSame = cloneTree(src, cardId, null);
  const prepSame = preparePasteTokens(src, null, collected, cSame.nodes, [cSame.id], { sameBoard: true });
  check(prepSame.ops.length === 0 && cSame.nodes[cSame.id].style["--outer-accent"] === "#f59e0b", "same-board paste outside an ancestor keeps scoped variables local on the pasted root");
}

// Who worked on a board is kept on it, but it isn't the design: undo leaves it be.
{
  const at = "2026-11-11T10:00:00.000Z";
  let b = applyOps(emptyBoard("w", "W", "now"), [{ op: "add", nodes: { a: { id: "a", type: "frame", name: "A", parent: null, style: {}, children: [] } }, ids: ["a"], parent: null }]).board;
  const step = applyOps(b, [{ op: "agent", agent: { key: "claude:1", session: "claude:1", how: "process", kind: "claude", name: "Design" }, artboards: ["a"], at }]);
  b = step.board;
  check(step.inverse.length === 0 && b.agents?.["claude:1"]?.artboards.join() === "a" && b.agents["claude:1"].firstAt === at, "an agent is remembered with the artboards it worked on, and there's nothing to undo");
  b = applyOps(b, [{ op: "agent", agent: { key: "claude:1", session: "claude:1", how: "process", kind: "claude", name: "Design" }, artboards: ["b"], at: "2026-11-11T11:00:00.000Z" }]).board;
  check(b.agents!["claude:1"].artboards.join() === "a,b" && b.agents!["claude:1"].firstAt === at, "working again adds artboards and keeps when it first came");
  const undone = applyOps(b, [{ op: "replace", pages: b.pages, nodes: {}, tokens: [] }]).board;
  check(undone.agents === b.agents, "undoing the design (as the Studio undoes an agent's change) keeps the agents");
  const two = applyOps(b, [{ op: "agent", agent: { key: "codex:2", kind: "codex", name: "Other" }, artboards: ["c"], at: "2026-11-11T12:00:00.000Z" }]).board;
  check(defaultRecipients(two, "a").join() === "claude:1" && defaultRecipients(two, "z").length === 0 && defaultRecipients(b, "z").join() === "claude:1", "a comment goes to who worked on its artboard, else the board's only agent");
  check(defaultRecipients(two, "a", [{ by: "codex:2" }]).join() === "codex:2", "a reply goes to who's already in the thread");
}

// ---------------------------------------------------------------------------------------------
// Grids: tracks read and written as a person writes them, shorthands as longhands, a layout
// turned into a grid where its layers are, and grids through scale, components and undo.
{
  const g = await import("../src/board/core.js");
  const t3 = g.parseTracks("repeat(3, 1fr)");
  check(t3.tracks.length === 3 && t3.tracks.every((t) => t.size === "1fr") && g.tracksCss(t3) === "repeat(3, 1fr)", "repeat(3, 1fr) is three tracks, and written back as it was");
  const named = g.parseTracks("[full-start] 240px [main-start] repeat(2, minmax(100px, 1fr)) [main-end]");
  check(named.tracks.length === 3 && named.tracks[0].names?.join() === "full-start" && named.tracks[1].names?.join() === "main-start" && named.tracks[2].size === "minmax(100px, 1fr)" && named.end?.join() === "main-end", "line names stay with their lines, and minmax() is one track");
  check(g.tracksCss(named) === "[full-start] 240px [main-start] minmax(100px, 1fr) minmax(100px, 1fr) [main-end]", `named lines are written back (${g.tracksCss(named)})`);
  const fill = g.parseTracks("repeat(auto-fill, minmax(200px, 1fr))");
  check(fill.tracks.length === 1 && fill.tracks[0].auto === "auto-fill" && fill.tracks[0].size === "minmax(200px, 1fr)" && g.tracksCss(fill) === "repeat(auto-fill, minmax(200px, 1fr))" && g.trackLabel(fill.tracks[0]) === "Fill ≥ 200", "repeat(auto-fill, …) is one track that repeats as many times as fit");
  check(g.tracksCss({ tracks: ["240px", "1fr", "1fr", "1fr"].map((size) => ({ size })) }) === "240px repeat(3, 1fr)" && g.tracksCss({ tracks: ["1fr", "2fr"].map((size) => ({ size })) }) === "1fr 2fr", "a run of three alike is repeat(), two different tracks are spelt out");
  check(g.parseTracks("subgrid").raw === "subgrid" && g.tracksCss(g.parseTracks("subgrid")) === "subgrid", "what can't be edited track by track is kept as written");
  check(["1fr", "240px", "auto", "min-content", "max-content", "minmax(1px, 2fr)", "fit-content(300px)", "25%", "calc(10px + 1em)"].map(g.trackKind).join() === "fr,px,auto,min-content,max-content,minmax,fit-content,percent,other", "every kind of track size is told apart");
  check(["minmax(120px, 1fr)", "fit-content(320px)", "auto", "240px"].map((x) => g.trackLabel(x)).join("|") === "120–1fr|≤ 320|Auto|240", "track sizes read short");

  // Shorthands come in as longhands.
  const sh = g.normalizeGridStyle({ display: "grid", grid: "auto-flow dense 120px / repeat(3, 1fr)" });
  check(sh.gridAutoFlow === "row dense" && sh.gridAutoRows === "120px" && sh.gridTemplateColumns === "repeat(3, 1fr)" && sh.grid === null, "grid: auto-flow dense 120px / … is its flow, new rows and columns");
  const sh2 = g.normalizeGridStyle({ grid: "100px 1fr / auto-flow 200px" });
  check(sh2.gridAutoFlow === "column" && sh2.gridAutoColumns === "200px" && sh2.gridTemplateRows === "100px 1fr", "grid: rows / auto-flow … flows by column");
  const tpl = g.gridLonghands({ display: "grid", gridTemplate: `"head head" 80px "side main" 1fr / 240px 1fr` });
  check(tpl.gridTemplateRows === "80px 1fr" && tpl.gridTemplateColumns === "240px 1fr" && tpl.gridTemplateAreas === `"head head" "side main"` && !("gridTemplate" in tpl), `grid-template with areas is its rows, columns and areas (${JSON.stringify(tpl)})`);
  const area = g.normalizeGridStyle({ gridArea: "1 / 2 / 3 / 4", placeSelf: "center end", placeItems: "center" });
  check(area.gridRow === "1 / 3" && area.gridColumn === "2 / 4" && area.alignSelf === "center" && area.justifySelf === "end" && area.alignItems === "center" && area.justifyItems === "center", "grid-area with slashes is its row and column, place-* its two halves");
  check(g.normalizeGridStyle({ gridArea: "header" }).gridArea === "header", "a named grid-area stays");
  const se = g.normalizeGridStyle({ gridColumnStart: "2" }, { gridColumn: "1 / span 3" });
  check(se.gridColumn === "2 / span 3" && se.gridColumnStart === null, `a change to one side of a line keeps the other (${se.gridColumn})`);
  check(g.normalizeGridStyle({ gridColumnStart: "2" }, { gridColumn: "span 3" }).gridColumn === "2", "a start line replaces a span written on the start side, as CSS has it");
  check(g.normalizeGridStyle({ gridGap: "12px 20px" }).gap === "12px 20px", "grid-gap is gap");

  // Lines, spans and gaps.
  check(JSON.stringify(g.parsePlacement("2 / span 3")) === '{"start":2,"span":3}' && JSON.stringify(g.parsePlacement("span 2")) === '{"span":2}' && JSON.stringify(g.parsePlacement("1 / -1")) === '{"start":1,"end":-1}', "grid-column reads as a start, a span and an end");
  check(g.placementCss({ start: 2, span: 3 }) === "2 / span 3" && g.placementCss({ span: 2 }) === "span 2" && g.placementCss({ start: 3 }) === "3" && g.placementCss({}) === null && g.placementSpan(g.parsePlacement("2 / 5")) === 3, "and is written back the same way");
  check(JSON.stringify(g.gapsOf({ gap: "12px 20px" })) === '{"row":"12px","column":"20px"}' && JSON.stringify(g.gapsOf({ gap: "8px", columnGap: "4px" })) === '{"row":"8px","column":"4px"}', "gaps read from gap and its longhands");
  check(g.gapCss("16px", "16px").gap === "16px" && g.gapCss("12px", "24px").gap === "12px 24px" && g.gapCss("0px", "").gap === null, "gaps write as one value when they're alike");

  // Areas.
  const rows = g.parseAreas(`"head head" "side main" ". foot"`)!;
  const rects = g.areaRects(rows);
  check(rows.length === 3 && rects.head.columnSpan === 2 && rects.main.column === 2 && rects.foot.row === 3 && g.areasValid(rows), "named areas are where they're written, each a rectangle");
  check(!g.areasValid(g.parseAreas(`"a b" "b a"`)) && g.areasCss([["a", "."], [".", "."]]) === `"a ." ". ."` && g.areasCss([[".", "."]]) === null, "areas that aren't rectangles are told, and empty areas write nothing");

  // A frame's grid changed through gridPatch: shorthands go, what they said stays.
  const patched = g.gridPatch({ display: "grid", gridTemplate: "auto auto / 1fr 1fr" }, { columns: { tracks: [{ size: "1fr" }, { size: "2fr" }, { size: "1fr" }] } });
  check(patched.gridTemplate === null && patched.gridTemplateRows === "auto auto" && patched.gridTemplateColumns === "1fr 2fr 1fr", `changing columns takes off grid-template and keeps its rows (${JSON.stringify(patched)})`);
  const flowP = g.gridPatch({ display: "grid" }, { flow: "column", dense: true, rowGap: "8px", columnGap: "12px" });
  check(flowP.gridAutoFlow === "column dense" && flowP.gap === "8px 12px", "flow and gaps are written as CSS has them");

  // Laid out by position, then as a grid.
  const box = (x: number, y: number, w: number, h: number) => ({ x, y, width: w, height: h });
  const six = [0, 1, 2, 3, 4, 5].map((i) => ({ id: `c${i}`, box: box((i % 3) * 116, Math.floor(i / 3) * 124, 100, 100) })).reverse();
  const plan = g.planGrid(six);
  check(plan.columns.join() === "1fr,1fr,1fr" && plan.rows.length === 2 && plan.columnGap === 16 && plan.rowGap === 24 && plan.order.join() === "c0,c1,c2,c3,c4,c5" && !plan.explicit, `six cards in two rows become a 3×2 grid in reading order (${JSON.stringify(plan)})`);
  const bento = g.planGrid([{ id: "big", box: box(0, 0, 200, 410) }, { id: "s1", box: box(210, 0, 120, 200) }, { id: "s2", box: box(210, 210, 120, 200) }]);
  check(bento.cells.big.rowSpan === 2 && bento.cells.s2.column === 2 && bento.cells.s2.row === 2 && !bento.explicit && bento.columns.join() === "200px,120px", `a tall card beside two short ones spans two rows (${JSON.stringify(bento)})`);
  const hole = g.planGrid([{ id: "a", box: box(0, 0, 100, 100) }, { id: "b", box: box(220, 0, 100, 100) }, { id: "c", box: box(110, 110, 100, 100) }]);
  check(hole.explicit && hole.cells.b.column === 3 && hole.cells.c.column === 2, "layers that leave holes are placed by hand");
  const ap = g.autoPlace([{ columnSpan: 2, rowSpan: 1 }, { columnSpan: 1, rowSpan: 1 }, { columnSpan: 2, rowSpan: 1 }], 3);
  check(ap.map((c) => `${c.column},${c.row}`).join(" ") === "1,1 3,1 1,2", "auto-placement is CSS's: an item too wide for what's left goes to the next row");

  // From flex.
  const fb = emptyBoard("fg", "Flex to grid", new Date().toISOString());
  const fmade = addHtmlOps(`<div data-name="Bar" style="display:flex;gap:12px;align-items:center;width:600px"><span>Logo</span><div data-name="Spacer" style="flex-grow:1;height:4px"></div><span style="align-self:flex-end">Menu</span></div>`, null, { page: fb.pages[0].id });
  const fboard = applyOps(fb, fmade.ops).board;
  const bar = fmade.roots[0];
  const conv = g.flexToGrid(fboard, bar)!;
  const spacer = Object.values(fboard.nodes).find((n) => n.name === "Spacer")!.id;
  const menu = fboard.nodes[bar].children![2];
  check(conv.frame.display === "grid" && conv.frame.gridTemplateColumns === "auto 1fr auto" && conv.frame.alignItems === "center" && conv.children[spacer].flexGrow === null && conv.children[menu].alignSelf === "end", `a flex row is a grid of a column per layer, the one that grew 1fr (${JSON.stringify(conv.frame)})`);
  check(g.flexToGrid({ ...fboard, nodes: { ...fboard.nodes, [bar]: { ...fboard.nodes[bar], style: { ...fboard.nodes[bar].style, flexWrap: "wrap" } } } }, bar) === null, "a flex frame that wraps is planned from where its layers are");

  // HTML in: grid as written, shorthands as longhands; read back in words.
  const gh = htmlToNodes(`<div data-name="Cards" style="display:inline-grid;grid-template:auto / repeat(3, 1fr);gap:16px;place-items:start"><div data-name="Wide" style="grid-area:1 / 1 / 2 / 3;height:40px"></div><div data-name="One" style="height:40px"></div><p>Words</p></div>`);
  const cards = gh.nodes[gh.roots[0]];
  const wide = Object.values(gh.nodes).find((n) => n.name === "Wide")!;
  check(cards.style.display === "grid" && cards.style.gridTemplateColumns === "repeat(3, 1fr)" && cards.style.gridTemplateRows === "auto" && !cards.style.gridTemplate && cards.style.justifyItems === "start" && cards.children!.length === 3, `a grid comes in as a grid frame, its shorthands as longhands (${JSON.stringify(cards.style)})`);
  check(wide.style.gridColumn === "1 / 3" && wide.style.gridRow === "1" && !wide.style.gridArea, "a layer's grid-area becomes its row and column");
  const hb = emptyBoard("gh", "Grid HTML", new Date().toISOString());
  const hboard = applyOps(hb, addHtmlOps(`<div data-name="Cards" style="display:grid;grid-template-columns:repeat(3, 1fr);gap:16px;width:600px"><div data-name="Wide" style="grid-column:span 2;height:40px"></div><div data-name="One" style="height:40px;justify-self:center;width:80px"></div></div>`, null, { page: hb.pages[0].id }).ops).board;
  const cardsId = Object.values(hboard.nodes).find((n) => n.name === "Cards")!.id;
  const tree = treeText(hboard, cardsId);
  check(/grid 3 columns · columns repeat\(3, 1fr\) · gap 16px/.test(tree) && /"Wide" #\w+ fill×40 .*cell column span 2/.test(tree) && /"One" #\w+ 80×40 .*justify-self center/.test(tree), `board_read's tree says the grid and where each layer sits:\n${tree}`);
  const sw = await import("../src/board/core.js");
  check(sw.sizeWord(hboard, Object.values(hboard.nodes).find((n) => n.name === "Wide")!.id, "width") === "fill", "a layer without a width fills its cell");
  check(/grid-template-columns:repeat\(3, 1fr\)/.test(nodeHtml(hboard, cardsId)) && /grid-column:span 2/.test(nodeHtml(hboard, cardsId)), "HTML out keeps the grid as it is");

  // Scale: gaps, padding and px tracks grow; fr, auto and spans don't change.
  const sb = { ...hboard, nodes: { ...hboard.nodes, [cardsId]: { ...hboard.nodes[cardsId], style: { ...hboard.nodes[cardsId].style, gap: "16px 24px", padding: "20px", gridTemplateColumns: "240px repeat(2, minmax(100px, 1fr))", gridAutoRows: "minmax(80px, auto)" } } } };
  const scaled = applyOps(sb, sw.scaleOps(sb, cardsId, 1.5)).board.nodes[cardsId].style;
  const wideScaled = applyOps(sb, sw.scaleOps(sb, cardsId, 1.5)).board.nodes[Object.values(hboard.nodes).find((n) => n.name === "Wide")!.id].style;
  check(scaled.gap === "24px 36px" && scaled.padding === "30px" && scaled.gridTemplateColumns === "360px repeat(2, minmax(150px, 1fr))" && scaled.gridAutoRows === "minmax(120px, auto)" && wideScaled.gridColumn === "span 2" && wideScaled.height === "60px", `the Scale tool scales a grid's gaps, padding and px tracks (${JSON.stringify(scaled)})`);

  // Undo puts a grid back exactly.
  const ch = applyOps(hboard, [{ op: "set", id: cardsId, style: g.gridPatch(hboard.nodes[cardsId].style, { columns: g.parseTracks("1fr 2fr"), rowGap: "4px", columnGap: "8px" }) }]);
  const back = applyOps(ch.board, ch.inverse).board.nodes[cardsId].style;
  check(ch.board.nodes[cardsId].style.gridTemplateColumns === "1fr 2fr" && JSON.stringify(back) === JSON.stringify(hboard.nodes[cardsId].style), "a change to a grid undoes exactly");

  // Components: a grid component's copies follow its tracks; where a copy sits in a grid is its own.
  let cb = applyOps(hboard, componentOps(hboard, cardsId)).board;
  const holder = htmlToNodes(`<div data-name="Page" style="display:grid;grid-template-columns:1fr 1fr;width:900px"></div>`);
  cb = applyOps(cb, [{ op: "add", nodes: holder.nodes, ids: holder.roots, parent: null, page: cb.pages[0].id }]).board;
  const inst = instanceTree(cb, cardsId, holder.roots[0]);
  inst.nodes[inst.id].style.gridColumn = "2";
  cb = applyOps(cb, expandOps(cb, [{ op: "add", nodes: inst.nodes, ids: [inst.id], parent: holder.roots[0] }])).board;
  const steps = expandOps(cb, [{ op: "set", id: cardsId, style: { gridTemplateColumns: "repeat(4, 1fr)", gridColumn: "1 / -1" } }]);
  cb = applyOps(cb, steps).board;
  check(cb.nodes[inst.id].style.gridTemplateColumns === "repeat(4, 1fr)" && cb.nodes[inst.id].style.gridColumn === "2", "a copy of a grid component follows its tracks, and keeps its own cell");
}

// Masks, as Figma has them, in HTML and CSS
{
  const m = await import("../src/board/core.js");
  const fresh = (htmlText: string) => {
    const b = emptyBoard("masks", "Masks", new Date().toISOString());
    const made = addHtmlOps(htmlText, null, { page: b.pages[0].id });
    return { board: applyOps(b, made.ops).board, root: made.roots[0] };
  };
  const named = (b: Board, name: string) => Object.values(b.nodes).find((n) => n.name === name)!.id;
  const CARD_M = `<div data-name="Card" style="position:relative;width:400px;height:400px;background:#fff"><div data-name="Below" style="position:absolute;left:0;top:0;width:40px;height:40px;background:#00f"></div><div data-name="Shape" data-mask style="position:absolute;left:100px;top:100px;width:200px;height:200px;border-radius:50%;background:#000"></div><div data-name="Photo" style="position:absolute;left:0;top:0;width:400px;height:400px;background:#f00"></div><div data-name="Hole" data-mask="luminance" style="position:absolute;left:0;top:300px;width:100px;height:100px;background:linear-gradient(#fff, #000)"></div><div data-name="Over" style="position:absolute;left:0;top:300px;width:100px;height:100px;background:#0f0"></div></div>`;
  const { board: mb, root } = fresh(CARD_M);
  const [shape, photo, below, hole, over] = ["Shape", "Photo", "Below", "Hole", "Over"].map((x) => named(mb, x));
  check(mb.nodes[shape].mask === "alpha" && mb.nodes[hole].mask === "luminance" && !mb.nodes[photo].mask, "data-mask makes a layer a mask (alpha unless it says luminance or vector)");
  check(m.maskOf(mb, photo) === shape && m.maskOf(mb, over) === hole && !m.maskOf(mb, below) && !m.maskOf(mb, shape) && m.maskedBy(mb, shape).join() === photo, "a mask masks the layers above it in its frame, up to the next mask");
  const out = nodeHtml(mb, root, { ids: true });
  const scope = out.indexOf("data-mask-scope");
  check(/data-mask="alpha" style="[^"]*visibility:hidden/.test(out) && scope > out.indexOf(`data-id="${shape}"`) && out.indexOf(`data-id="${photo}"`) > scope && out.indexOf(`data-id="${below}"`) < scope, "as HTML the mask is there but hidden, and what it masks is drawn inside the element that masks it; what's below isn't");
  check((out.match(/data-mask-scope/g) ?? []).length === 2 && /mask-mode:luminance/.test(out) && /-webkit-mask-image:linear-gradient\(#fff, #000\)/.test(out), "each mask has its own; a luminance mask's fill is its mask image, by brightness");
  const css = m.maskCss(mb, shape)!;
  check(css.scope.position === "absolute" && css.scope.inset === "0" && css.box.marginLeft === "100px" && css.box.marginTop === "100px" && css.box.width === "200px" && css.box.height === "200px", "the element that masks sits on the mask's box, inside one over the whole frame");
  check(css.box.clipPath === "inset(0 round 50%)" && css.box.webkitClipPath === css.box.clipPath && css.box.maskImage === "linear-gradient(#000, #000)" && css.box.webkitMaskImage === css.box.maskImage, "a frame's corners are a clip-path and its fill a mask image, with the -webkit- spellings too");
  const back = htmlToNodes(out);
  const rb = back.nodes[back.roots[0]];
  const kids = rb.children!.map((c) => back.nodes[c]);
  check(kids.map((k) => `${k.name}${k.mask ? `:${k.mask}` : ""}`).join() === "Below,Shape:alpha,Photo,Hole:luminance,Over" && !kids[1].style.visibility, "the HTML read back is the same layers: the mask a mask again, the elements that masked gone");
  const off = applyOps(mb, [{ op: "set", id: shape, hidden: true }]).board;
  check((nodeHtml(off, root).match(/data-mask-scope/g) ?? []).length === 1 && nodeHtml(off, root).indexOf(`data-id="${photo}"`) < nodeHtml(off, root).indexOf("data-mask-scope"), "a hidden mask masks nothing: its layers are drawn whole");
  // Kinds of mask.
  const kinds = fresh(
    `<div data-name="K" style="position:relative;width:600px;height:200px"><img data-name="Pic" data-mask src="/x/star.png" style="position:absolute;left:0;top:0;width:200px;height:200px;object-fit:cover;opacity:0.5"><div data-name="A" style="position:absolute;left:0;top:0;width:200px;height:200px;background:red"></div><svg data-name="Vec" data-mask="vector" style="position:absolute;left:200px;top:0;width:200px;height:200px;color:var(--ink)" viewBox="0 0 10 10"><circle cx="5" cy="5" r="5" fill="currentColor" fill-opacity="0.2"/></svg><div data-name="B" style="position:absolute;left:200px;top:0;width:200px;height:200px;background:red"></div><p data-name="Words" data-mask style="position:absolute;left:400px;top:0;width:200px;margin:0;font:700 60px/64px var(--face)">Big &amp; bold<br>words</p><div data-name="C" style="position:absolute;left:400px;top:0;width:200px;height:200px;background:red"></div><div data-name="Box" data-mask="vector" style="position:absolute;right:10px;bottom:10px;width:50px;height:50px;border-radius:8px 4px"></div><div data-name="D" style="position:absolute;left:0;top:0;width:600px;height:200px;background:red"></div></div>`,
  );
  const kb = { ...kinds.board, tokens: [{ name: "--ink", value: "#123456" }, { name: "--face", value: "Futura, sans-serif" }] };
  const pic = m.maskCss(kb, named(kb, "Pic"), { src: (s) => `file://${s}` })!;
  check(pic.box.maskImage === 'linear-gradient(rgb(255 255 255 / 0.5), rgb(255 255 255 / 0.5)), url("file:///x/star.png")' && pic.box.maskSize === "100% 100%, cover" && pic.box.maskComposite === "intersect, add" && pic.box.webkitMaskComposite === "source-in, source-over", "a picture masks by its alpha as object-fit places it, its opacity intersected over it");
  const vec = decodeURIComponent(m.maskCss(kb, named(kb, "Vec"))!.box.maskImage);
  check(vec.includes('<svg style="color:#123456"') && vec.includes('feFuncA type="linear" slope="255"') && vec.includes('width="100%" height="100%"'), "a vector mask is its SVG as a picture, its colour token filled in, every painted pixel made solid");
  const words = decodeURIComponent(m.maskCss(kb, named(kb, "Words"))!.box.maskImage);
  check(words.includes('<foreignObject x="0" y="0" width="100%" height="100%"><div xmlns="http://www.w3.org/1999/xhtml"') && words.includes("font:700 60px/64px Futura, sans-serif") && words.includes("Big &amp; bold<br/>words</div>"), "words mask as their own HTML and CSS in an SVG picture, tokens filled in, as XHTML");
  const box = m.maskCss(kb, named(kb, "Box"))!;
  check(!box.box.maskImage && box.box.clipPath === "inset(0 round 8px 4px 8px 4px)" && box.box.marginLeft === "calc(100% - 10px - 50px)" && box.box.marginBottom === "10px" && box.scope.justifyContent === "flex-end", "a vector mask of a frame is its outline, placed from the right and bottom");
  check(m.resolveTokens("var(--a, 3px) var(--b)", [{ name: "--b", value: "var(--a, 9px)" }]) === "3px 9px", "tokens resolve through fallbacks and other tokens");
  // CSS masks it can say as a mask layer become one; others stay CSS.
  const cssMask = htmlToNodes(`<div style="position:relative;width:200px;height:200px;mask-image:linear-gradient(#000, transparent)"><img src="/x/a.png" style="position:absolute;left:0;top:0;width:200px;height:200px"></div>`);
  const cm = cssMask.nodes[cssMask.roots[0]];
  const first = cssMask.nodes[cm.children![0]];
  check(first.mask === "alpha" && first.style.backgroundImage === "linear-gradient(#000, transparent)" && !cm.style.maskImage && cm.children!.length === 2, "a CSS gradient mask over layers placed by hand becomes a mask layer under them");
  const lum = htmlToNodes(`<div style="position:relative;width:200px;height:200px;-webkit-mask-image:url(/x/m.png);-webkit-mask-size:cover;mask-mode:luminance"><div style="position:absolute;left:0;top:0;width:200px;height:200px;background:red"></div></div>`);
  const lm = lum.nodes[lum.nodes[lum.roots[0]].children![0]];
  check(lm.type === "image" && lm.src === "/x/m.png" && lm.style.objectFit === "cover" && lm.mask === "luminance", "a CSS picture mask becomes a picture mask layer, sized as it was");
  const flowing = htmlToNodes(`<div style="width:200px;mask-image:linear-gradient(#000, transparent)"><p>Words that flow</p></div>`);
  check(flowing.nodes[flowing.roots[0]].style.maskImage === "linear-gradient(#000, transparent)" && !Object.values(flowing.nodes).some((n) => n.mask), "a CSS mask over flowing layers stays CSS (it draws as written)");
  // Making and removing masks: one layer, several (a mask group), in a flex frame, and undo.
  const plain = fresh(`<div data-name="P" style="position:relative;width:300px;height:300px"><div data-name="S" style="position:absolute;left:20px;top:30px;width:100px;height:80px;background:#000"></div><div data-name="T" style="position:absolute;left:50px;top:60px;width:200px;height:200px;background:red"></div><div data-name="R" style="display:flex;position:absolute;left:0;top:200px;width:300px;height:100px"><div data-name="F1" style="width:60px;height:60px;background:#000"></div><div data-name="F2" style="width:60px;height:60px"></div></div></div>`);
  const pb = plain.board;
  const [S1, T1, F1] = ["S", "T", "F1"].map((x) => named(pb, x));
  const one = m.maskOps(pb, S1, "vector");
  const put = applyOps(pb, one.ops);
  check(put.board.nodes[S1].mask === "vector" && JSON.stringify(applyOps(put.board, put.inverse).board.nodes) === JSON.stringify(pb.nodes), "Use as mask makes a layer a mask, and undo puts it back exactly");
  check(m.maskOps(put.board, S1, null).ops.length === 1 && !applyOps(put.board, m.maskOps(put.board, S1, null).ops).board.nodes[S1].mask, "a mask is made an ordinary layer again");
  let refused = "";
  try {
    m.maskOps(pb, plain.root, "alpha");
  } catch (e) {
    refused = e instanceof OpError ? e.message : "";
  }
  check(/inside a frame/.test(refused), "a layer on the page can't be a mask on its own");
  const grouped = m.maskGroupOps(pb, [T1, S1], "alpha");
  const g = applyOps(pb, grouped.ops);
  const gn = g.board.nodes[grouped.group];
  check(gn.name === "Mask group" && gn.children!.join() === `${S1},${T1}` && gn.style.left === "20px" && gn.style.top === "30px" && gn.style.width === "100px" && g.board.nodes[T1].style.left === "30px" && g.board.nodes[S1].style.left === "0px" && g.board.nodes[S1].mask === "alpha", "Mask with selection makes a mask group on the mask's box, the one at the back the mask, the rest where they were");
  check(JSON.stringify(applyOps(g.board, g.inverse).board.nodes) === JSON.stringify(pb.nodes), "and undo takes it all back");
  const inFlex = m.maskOps(pb, F1, "alpha");
  const fg = applyOps(pb, inFlex.ops).board;
  check(Boolean(inFlex.group) && fg.nodes[inFlex.group!].parent === named(pb, "R") && fg.nodes[inFlex.group!].style.position === "relative" && fg.nodes[F1].style.position === "absolute" && fg.nodes[F1].mask === "alpha" && !m.inFlow(fg, F1), "a mask in a flex frame goes in a mask group of its own, which is an item of the flex layout");
  const gridded = fresh(`<div data-name="G" style="display:grid;grid-template-columns:100px 100px;width:200px;height:100px"><div data-name="A1" style="height:100px;background:#eee"></div><div data-name="Spot" style="grid-column:2;grid-row:1;justify-self:center;width:80px;height:80px;border-radius:50%;background:#000"></div></div>`);
  const spot = named(gridded.board, "Spot");
  const inGrid = m.maskOps(gridded.board, spot, "alpha", { [spot]: { x: 110, y: 0, width: 80, height: 80 } });
  const gg = applyOps(gridded.board, inGrid.ops).board;
  const cell = gg.nodes[inGrid.group!].style;
  check(cell.gridColumn === "2" && cell.gridRow === "1" && cell.justifySelf === "center" && cell.width === "80px" && !gg.nodes[spot].style.gridColumn && gg.nodes[spot].style.left === "0px", "in a grid, the mask group takes the mask's cell and alignment; the mask, inside it, is placed by hand");
  // Duplicates, scaling, components.
  const dup = m.copyTree(put.board, S1, plain.root);
  check(dup.nodes[dup.id].mask === "vector", "a duplicate of a mask is a mask");
  const scaled = applyOps(put.board, m.scaleOps(put.board, plain.root, 2)).board;
  check(scaled.nodes[S1].style.width === "200px" && scaled.nodes[S1].style.left === "40px" && m.maskCss(scaled, S1)!.box.marginLeft === "40px", "scaling a frame scales its mask's box with everything else");
  const comp = applyOps(put.board, componentOps(put.board, plain.root)).board;
  const inst = instanceTree(comp, plain.root, null);
  const withCopy = applyOps(comp, [{ op: "add", nodes: inst.nodes, ids: [inst.id], parent: null, page: comp.pages[0].id }]).board;
  const copyOfS = Object.values(withCopy.nodes).find((n) => n.master === S1)!.id;
  const changed = applyOps(withCopy, expandOps(withCopy, [{ op: "set", id: S1, mask: "luminance" }])).board;
  check(withCopy.nodes[copyOfS].mask === "vector" && changed.nodes[copyOfS].mask === "luminance", "a component's copies follow its masks");
  // A text mask's web font, fetched (here from a stand-in for Google Fonts) into the mask's picture,
  // since an SVG drawn as an image can't load fonts itself.
  {
    const fb = fresh(`<div style="position:relative;width:300px;height:100px"><p data-name="Logo" data-mask style="position:absolute;left:0;top:0;margin:0;font-family:'Brand Sans',sans-serif;font-weight:700">Hi</p><div style="position:absolute;left:0;top:0;width:300px;height:100px;background:red"></div></div>`);
    const asked: string[] = [];
    const fakeFetch = async (url: string) => {
      asked.push(url);
      const css = "/* latin */ @font-face { font-family: 'Brand Sans'; font-weight: 700; src: url(https://fonts.gstatic.com/brand.woff2) format('woff2'); unicode-range: U+0000-00FF; } /* greek */ @font-face { font-family: 'Brand Sans'; src: url(https://fonts.gstatic.com/greek.woff2) format('woff2'); unicode-range: U+0370-03FF; }";
      return { ok: true, text: async () => css, arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer };
    };
    const added = await m.loadMaskFonts(fb.board, fakeFetch);
    const svg = decodeURIComponent(m.maskCss(fb.board, named(fb.board, "Logo"))!.box.maskImage);
    check(added && asked.some((u) => /family=Brand\+Sans:ital,wght@0,400;0,700;1,400;1,700/.test(u)) && asked.includes("https://fonts.gstatic.com/brand.woff2") && !asked.includes("https://fonts.gstatic.com/greek.woff2") && svg.includes("src:url(data:font/woff2;base64,AQID)"), "a text mask's web font is fetched (only the parts its words need) and put inside its picture");
    // Type written with the font shorthand: its family and weight count, and a size of the layer's own wins over one it inherits.
    const sh = fresh(`<div style="position:relative;width:300px;height:100px;font:500 14px/1.2 -apple-system, sans-serif"><p data-name="Big" data-mask style="position:absolute;left:0;top:0;margin:0;font:900 90px/1 'Other Face', Helvetica">Go</p><p data-name="Small" data-mask style="position:absolute;left:0;top:0;margin:0;font-size:20px">Go</p><div style="position:absolute"></div></div>`);
    const asked2: string[] = [];
    await m.loadMaskFonts(sh.board, async (u: string) => (asked2.push(u), { ok: false, text: async () => "", arrayBuffer: async () => new ArrayBuffer(0) }));
    const small = decodeURIComponent(m.maskCss(sh.board, named(sh.board, "Small"))!.box.maskImage);
    check(asked2.length === 1 && /family=Other\+Face:ital,wght@0,400;0,900/.test(asked2[0]) && /font:500 14px\/1\.2 system-ui, sans-serif;font-size:20px/.test(small), "a text mask's type in the font shorthand: its family and weight are fetched, and its own size wins over the inherited shorthand");
  }
  check(/mask \(vector\) of 2 layers above it/.test(treeText(put.board, plain.root)) && new RegExp(`masked by #${S1}`).test(treeText(put.board, plain.root)), "the outline says what's a mask and what it masks");
}

// A vector's own pictures (<image href="/a/file.png">) go through the same `src` as image layers'
// (the Studio serves only /file?path=…), in its parts, its defs and an svg kept as one piece.
{
  const m = await import("../src/board/core.js");
  const src = (s: string) => `/file?path=${encodeURIComponent(s)}`;
  const parts = addHtmlOps(`<svg data-name="Pics" viewBox="0 0 100 100" style="width:100px;height:100px"><defs><pattern id="p" width="1" height="1"><image xlink:href="/lib/tile.png" width="10" height="10"/></pattern></defs><image href="/lib/a b.png" width="50" height="50"/><use href="#p"/><rect fill="url(#p)" width="10" height="10"/></svg>`, null, {});
  const pb: Board = { ...emptyBoard("pics", "Pics", new Date().toISOString()), nodes: parts.nodes };
  const root = parts.roots[0];
  pb.nodes[root].parent = null;
  const out = nodeHtml(pb, root, { src });
  check(out.includes(`href="/file?path=%2Flib%2Fa%20b.png"`) && out.includes(`xlink:href="/file?path=%2Flib%2Ftile.png"`) && out.includes(`<use href="#p"`), `an <image>'s href and xlink:href load through src, in a part and in defs; a link inside the SVG stays (${out.slice(0, 400)})`);
  check(nodeHtml(pb, root).includes(`href="/lib/a b.png"`) && pb.nodes[Object.keys(pb.nodes).find((k) => pb.nodes[k].tag === "image")!].attrs!.href === "/lib/a b.png", "without src (board_read) the paths are as written, and the layer keeps them");
  const whole = m.mapSvgImages(`<svg><image x="0" xlink:href='/lib/c&amp;d.png'/><image href="https://x.test/e.png"/><image href="data:image/png;base64,AA"/></svg>`, (s) => (/^(https?:|data:)/.test(s) ? s : src(s)));
  check(whole.includes(`xlink:href="/file?path=%2Flib%2Fc%26d.png"`) && whole.includes(`href="https://x.test/e.png"`) && whole.includes(`href="data:image/png;base64,AA"`), `an svg kept as one piece has its pictures mapped too, entities read and quotes either way (${whole})`);
}

// ---------------------------------------------------------------------------------------------
// Shaders: the model (presets, parameters, HTML in and out, steps and undo, components, scale),
// code compiled where it runs (errors by line), and pictures of them (not blank, the same at the
// same moment, tokens resolved where they're drawn).
{
  const sh = await import("../src/board/core.js");
  const { decodePng, pixelAt } = await import("../src/util/png.js");
  const { drawLayers } = await import("../src/board/render.js");
  const { compileShaders } = await import("../src/board/shader-check.js");

  // Parameters, as the comments on uniforms declare them.
  const CODE = [
    "uniform float uWarp; // @param 0..2 = 0.9 \"Warp it\"",
    "uniform float uSpacing; // @param 4..40 = 11 px",
    "uniform int uLevels; // @param 2..8 = 4",
    "uniform vec3 uTint; // @colour = #ff5a1f",
    "uniform vec4 uGlow; // @color = var(--brand)",
    "uniform int uMode; // @choice soft|hard|wild = hard",
    "uniform float uLonely;",
    "uniform vec3 uWrong; // @param 0..1 = 0",
    "void main() { gl_FragColor = vec4(uTint * uWarp, 1.0); }",
  ].join("\n");
  const parsed = sh.parseShaderParams(CODE);
  const p = Object.fromEntries(parsed.params.map((x) => [x.key, x]));
  check(parsed.params.length === 6 && p.warp.label === "Warp it" && p.warp.min === 0 && p.warp.max === 2 && p.warp.default === 0.9 && p.warp.step === 0.02, "a @param is a number with its range, default, step and label");
  check(p.spacing.px === true && p.levels.glsl === "int" && p.levels.step === 1 && p.tint.kind === "color" && p.tint.default === "#ff5a1f" && p.tint.label === "Tint" && p.glow.default === "var(--brand)", "px lengths, whole numbers and colours (tokens too) are read");
  check(p.mode.kind === "choice" && p.mode.options?.join() === "soft,hard,wild" && p.mode.default === "hard", "a @choice has its words and default");
  check(parsed.warnings.some((w) => /Line 7 \(uLonely\)/.test(w)) && parsed.warnings.some((w) => /Line 8 \(uWrong\).*not a vec3/.test(w)), `uniforms without a comment, or with the wrong one, are said by line (${parsed.warnings.join(" | ")})`);
  // Every preset declares its parameters cleanly, and its defaults are good values.
  const bad = sh.SHADER_PRESETS.filter((pr) => {
    const r = sh.parseShaderParams(pr.code);
    return r.warnings.length || r.params.length < 2 || r.params.some((x) => sh.shaderParamValue(x, x.default) === undefined);
  });
  check(sh.SHADER_PRESETS.length >= 8 && ["mesh-gradient", "grain-gradient", "liquid-chrome", "dither", "halftone", "light-rays", "waves", "aurora"].every((id) => sh.presetOf(id)) && !bad.length, `${sh.SHADER_PRESETS.length} presets, each with its parameters (${bad.map((x) => x.id).join(", ") || "all clean"})`);

  // Values made safe.
  check(sh.shaderParamValue(p.warp, 9) === 2 && sh.shaderParamValue(p.warp, "1.25") === 1.25 && sh.shaderParamValue(p.levels, 3.6) === 4 && sh.shaderParamValue(p.warp, "lots") === undefined && sh.shaderParamValue(p.warp, Infinity) === undefined, "numbers are clamped to their range, whole for an int, and nonsense refused");
  const colours = ["#abc", "rgb(10 20 30 / 50%)", "oklch(70% 0.2 30)", "var(--brand, #000)", "rebeccapurple"];
  const evil = ["red;background:url(x)", '"><script>alert(1)</script>', "url(javascript:alert(1))", "expression(alert(1))", "var(--a);x:y"];
  check(colours.every((c) => sh.shaderParamValue(p.tint, c) === c) && evil.every((c) => sh.shaderParamValue(p.tint, c) === undefined), "colours are CSS colours or tokens, and nothing else gets through");
  check(sh.shaderParamValue(p.mode, "WILD") === "wild" && sh.shaderParamValue(p.mode, 0) === "soft" && sh.shaderParamValue(p.mode, "loud") === undefined, "a choice is one of its words (or their index)");
  const u = sh.shaderUniforms(CODE, { warp: 1.5, mode: "wild", spacing: 20, tint: "var(--brand)" });
  check(u.uWarp === 1.5 && u.uMode === 2 && u.uSpacing === "20px" && u.uTint === "var(--brand)" && u.uLevels === 4 && u.uGlow === "var(--brand)", `uniforms: choices by index, lengths as px, colours as CSS (${JSON.stringify(u)})`);
  const warned: string[] = [];
  const kept = sh.cleanShaderParams(CODE, { uWarp: 3, ghost: 1, tint: "red;x:y", mode: "soft" }, warned);
  check(kept.warp === 2 && kept.mode === "soft" && !("ghost" in kept) && !("tint" in kept) && warned.some((w) => /no parameter "ghost"/.test(w)) && warned.some((w) => /isn't a value for tint/.test(w)), "unknown params and bad values are left out, and said");
  const spec = sh.cleanShaderSpec({ preset: "Mesh Gradient", code: "x\u0000yé", params: { a: 1, "b c": 2, d: "</script>", e: { x: 1 } }, speed: 99, time: "3", paused: "true" });
  check(spec.preset === "mesh-gradient" && spec.code === "x y " && JSON.stringify(spec.params) === '{"a":1}' && spec.speed === 10 && spec.time === 3 && spec.paused === true, `a shader is kept clean whatever it came from (${JSON.stringify(spec)})`);

  // HTML in and out.
  const wrote = htmlToNodes(`<div style="position:relative;width:600px;height:400px"><div data-shader="halftone" data-params='{"spacing":14,"ink":"var(--brand)"}' data-speed="0.5" data-time="2.5" data-paused style="position:absolute;inset:0;border-radius:24px"></div><canvas data-shader="custom" data-name="Mine" width="200" height="100"><script type="x-shader/x-fragment">uniform vec3 uTint; // @color = #00ff00
void main() { gl_FragColor = vec4(uTint, 1.0); }</script></canvas><canvas data-shader="aurora" data-params="{oops"></canvas></div>`);
  const kids = wrote.nodes[wrote.roots[0]].children!.map((id) => wrote.nodes[id]);
  const [ht, mine, broken] = kids;
  check(ht.type === "frame" && !ht.children?.length && ht.shader?.preset === "halftone" && ht.shader.params?.spacing === 14 && ht.shader.speed === 0.5 && ht.shader.time === 2.5 && ht.shader.paused === true && ht.style.inset === "0" && !ht.style.height, "<div data-shader> is a frame with a shader (its params, speed, time and pause), sized by its CSS");
  check(mine.type === "frame" && !mine.shader?.preset && /gl_FragColor = vec4\(uTint/.test(mine.shader?.code ?? "") && mine.style.width === "200px" && mine.style.height === "100px" && mine.name === "Mine", "<canvas data-shader=custom> takes its GLSL from a script inside it, and its size from its attributes");
  check(broken.type === "frame" && broken.shader?.preset === "aurora" && broken.style.height === "300px" && wrote.warnings.some((w) => /data-params isn't JSON/.test(w)), "bad data-params is said, and a shader sized by nothing gets a size");
  let sb: Board = emptyBoard("shaderboard", "Shaders", new Date().toISOString());
  sb.tokens = [{ name: "--brand", value: "#ff0000" }];
  sb = applyOps(sb, [{ op: "add", nodes: wrote.nodes, ids: wrote.roots, parent: null, page: sb.pages[0].id }]).board;
  const frame = wrote.roots[0];
  const plain = nodeHtml(sb, frame);
  const played = nodeHtml(sb, frame, { code: true });
  check(/<div data-shader="halftone" data-params="\{&quot;spacing&quot;:14,&quot;ink&quot;:&quot;var\(--brand\)&quot;\}" data-speed="0.5" data-time="2.5" data-paused style="[^"]*"|<div style="[^"]*" data-shader="halftone"/.test(plain) && !/data-shader="halftone"[^>]*data-code/.test(plain) && /data-shader="custom"[^>]*data-code="uniform vec3 uTint/.test(plain) && (plain.match(/<canvas style="position:absolute;left:0;top:0;z-index:-1;display:block;width:100%;height:100%;border-radius:inherit;pointer-events:none"><\/canvas><\/div>/g) ?? []).length === 3 && (plain.match(/isolation:isolate/g) ?? []).length === 3, "out as HTML: a preset by name, code of its own carried, a canvas inside each, behind what it holds");
  check(/data-shader="halftone"[^>]*data-code="[^"]*uSpacing[^"]*" data-uniforms="\{&quot;uInk&quot;:&quot;var\(--brand\)&quot;[^"]*uSpacing&quot;:&quot;14px/.test(played), "for a page that plays it, each carries its GLSL and its uniforms");
  const round = htmlToNodes(plain);
  const back = Object.values(round.nodes).filter((n) => n.shader);
  check(back.length === 3 && JSON.stringify(back.map((n) => n.shader)) === JSON.stringify([ht.shader, mine.shader, broken.shader]) && back.every((n) => !n.children?.length && !n.style.isolation), "HTML out comes back in as the same shaders, the canvas not a layer");

  // A shader as any frame's fill: behind its layers, the frame laid out as written.
  const hero = htmlToNodes(`<section data-shader="aurora" data-blend="soft-light" data-name="Hero" style="display:flex;flex-direction:column;gap:12px;padding:40px;height:320px;background:url(/p.jpg) center / cover"><h1 style="color:#fff">Night skies</h1><p>Words over a shader</p></section>`);
  const hn = hero.nodes[hero.roots[0]];
  const hkids = hn.children!.map((id) => hero.nodes[id]);
  check(hn.type === "frame" && hn.shader?.preset === "aurora" && hn.shader.blend === "soft-light" && hn.name === "Hero" && hn.style.display === "flex" && hn.style.padding === "40px" && hkids.length === 2 && hkids.every((k) => k.type === "text"), `a frame with a shader holds its layers as written (${JSON.stringify(hn)})`);
  const hbase = emptyBoard("hero", "Hero", new Date().toISOString());
  let hb: Board = applyOps(hbase, [{ op: "add", nodes: hero.nodes, ids: hero.roots, parent: null, page: hbase.pages[0].id }]).board;
  const hh = nodeHtml(hb, hn.id);
  check(/^<div style="[^"]*isolation:isolate[^"]*position:relative[^"]*" data-shader="aurora" data-blend="soft-light"><canvas style="[^"]*z-index:-1[^"]*;mix-blend-mode:soft-light"><\/canvas><div[^>]*>Night skies<\/div>/.test(hh), `out as HTML, the shader is drawn first, behind its layers (${hh.slice(0, 260)})`);
  const placed = applyOps(hb, [{ op: "set", id: hn.id, style: { position: "absolute", left: "10px", top: "10px" } }]).board;
  check(!/position:relative/.test(nodeHtml(placed, hn.id, { placed: true })) && /position:absolute/.test(nodeHtml(placed, hn.id, { placed: true })), "a frame placed by hand keeps its place: the shader goes in it as it is");
  const hround = htmlToNodes(hh);
  const hr = hround.nodes[hround.roots[0]];
  check(hr.shader?.preset === "aurora" && hr.children?.length === 2 && !hr.style.isolation, "in again, the same frame: its canvas isn't a layer, the isolation it needs isn't its own CSS");
  const words = htmlToNodes(`<div data-shader="waves" style="width:300px;height:200px">Hello</div>`);
  const wn = words.nodes[words.roots[0]];
  check(wn.type === "frame" && wn.shader?.preset === "waves" && wn.children?.length === 1 && words.nodes[wn.children[0]].type === "text", "words in a shader element are a text layer over the shader, not the shader lost");
  hb = applyOps(hb, [{ op: "set", id: hn.id, shader: null }]).board;
  check(!hb.nodes[hn.id].shader && hb.nodes[hn.id].children?.length === 2 && !/data-shader|<canvas/.test(nodeHtml(hb, hn.id)), "the shader taken away, the frame and its layers stay");
  let onText = "";
  try {
    applyOps(hb, [{ op: "set", id: hkids[0].id, shader: { preset: "aurora" } }]);
  } catch (e) {
    onText = (e as Error).message;
  }
  check(/Only frames take a shader fill/.test(onText), `only frames take a shader (${onText})`);
  const { upgradeBoard } = await import("../src/board/core.js");
  const old = { ...emptyBoard("old", "Old", new Date().toISOString()) };
  old.nodes = { s1: { id: "s1", type: "shader" as never, name: "Glow", parent: null, style: { width: "200px", height: "100px" }, shader: { preset: "aurora" } } };
  old.pages[0].children = ["s1"];
  upgradeBoard(old);
  check(old.nodes.s1.type === "frame" && Array.isArray(old.nodes.s1.children) && old.nodes.s1.shader?.preset === "aurora" && /data-shader="aurora"/.test(nodeHtml(old, "s1")), "a board from before, with shader layers, opens with each a frame with its shader");
  const sneaky = { ...sb, nodes: { ...sb.nodes, [mine.id]: { ...mine, shader: { code: 'void main(){} // </script><script>alert(1)</script>"><img src=x onerror=alert(1)>' } } } };
  const safe = nodeHtml(sneaky, mine.id, { code: true });
  check(!/<script|<img/i.test(safe) && /&lt;\/script>/.test(safe), "code can't break out of its attribute: no script or element gets through");

  // Steps, undo, a board's own presets.
  const set = applyOps(sb, [{ op: "set", id: ht.id, shader: { preset: "dither", params: { pixel: 4 } } }]);
  check(set.board.nodes[ht.id].shader?.preset === "dither" && applyOps(set.board, set.inverse).board.nodes[ht.id].shader?.preset === "halftone", "a shader changes as one step, and undoes");
  const saved = applyOps(sb, sh.saveShaderPresetOps(sb, mine.id, "Green Glow"));
  check(saved.board.shaders?.[0]?.name === "green-glow" && saved.board.nodes[mine.id].shader?.preset === "green-glow" && sh.shaderUsers(saved.board, "green-glow").join() === mine.id && !applyOps(saved.board, saved.inverse).board.shaders, "a shader saved as the board's own preset is used by its layer, and undoes");
  let refused = "";
  try {
    applyOps(sb, [{ op: "shaderPreset", name: "aurora", code: "void main(){}" }]);
  } catch (e) {
    refused = (e as Error).message;
  }
  check(/built-in/.test(refused), "a board's preset can't take a built-in one's name");
  const edited = applyOps(saved.board, [{ op: "shaderPreset", name: "green-glow", code: "void main() { gl_FragColor = vec4(0.0, 0.0, 1.0, 1.0); }" }]).board;
  check(/0\.0, 0\.0, 1\.0/.test(sh.shaderCode(edited.nodes[mine.id].shader, edited.shaders) ?? "") && /uTint/.test(sh.shaderCode(edited.nodes[mine.id].shader, []) ?? ""), "editing the board's preset changes its layers; without it, a layer falls back on its own code");
  const replaced = applyOps(saved.board, [{ op: "replace", pages: sb.pages, nodes: sb.nodes, tokens: sb.tokens, shaders: [] }]);
  check(!replaced.board.shaders && applyOps(replaced.board, replaced.inverse).board.shaders?.length === 1, "replacing the whole board takes its presets with it, and undoes");
  check(/shader "halftone" \(preset\), params spacing=14 ink=var\(--brand\), speed 0.5, still at 2.5s, paused/.test(treeText(sb, frame)) && /shader of its own code \(2 lines\)/.test(treeText(sb, frame)), "the outline says what each shader is");

  // Components and the Scale tool.
  let cb: Board = { ...sb };
  cb = applyOps(cb, [{ op: "set", id: frame, isComponent: true }]).board;
  const copy = instanceTree(cb, frame, null);
  cb = applyOps(cb, [{ op: "add", nodes: copy.nodes, ids: [copy.id], parent: null, page: cb.pages[0].id }]).board;
  const follower = Object.values(cb.nodes).find((n) => n.master === ht.id)!;
  cb = applyOps(cb, expandOps(cb, [{ op: "set", id: ht.id, shader: { preset: "halftone", params: { spacing: 20 } } }])).board;
  const follows = cb.nodes[follower.id].shader?.params?.spacing === 20;
  cb = applyOps(cb, expandOps(cb, [{ op: "set", id: follower.id, shader: { preset: "waves" } }])).board;
  cb = applyOps(cb, expandOps(cb, [{ op: "set", id: ht.id, shader: { preset: "halftone", params: { spacing: 30 } } }])).board;
  check(follows && cb.nodes[follower.id].shader?.preset === "waves" && cb.nodes[follower.id].overrides?.includes("shader"), "a component's copies follow its shader, until a copy changes its own");
  const { scaleOps } = await import("../src/board/core.js");
  const sized = applyOps(sb, [{ op: "set", id: ht.id, style: { inset: null, width: "300px", height: "200px" } }]).board;
  const scaled = applyOps(sized, scaleOps(sized, ht.id, 2)).board.nodes[ht.id];
  check(scaled.style.width === "600px" && scaled.shader?.params?.spacing === 28 && scaled.shader.params.ink === "var(--brand)", "the Scale tool scales a shader's box and its lengths in px");
  // Masked: drawn inside what masks it, as any layer.
  const masked = htmlToNodes(`<div style="position:relative;width:200px;height:200px"><div data-mask style="position:absolute;left:0;top:0;width:200px;height:200px;border-radius:50%;background:#000"></div><div data-shader="mesh-gradient" style="position:absolute;left:0;top:0;width:200px;height:200px"></div></div>`);
  let mb: Board = emptyBoard("maskshader", "Masked", new Date().toISOString());
  mb = applyOps(mb, [{ op: "add", nodes: masked.nodes, ids: masked.roots, parent: null, page: mb.pages[0].id }]).board;
  check(/data-mask-scope[^>]*><div style="[^"]*mask-image[^"]*"><div[^>]*data-shader="mesh-gradient"/.test(nodeHtml(mb, masked.roots[0])), "a shader above a mask is drawn inside what masks it");

  // Compiled where it runs: errors by the line they're on.
  const good = "uniform vec3 uTint; // @color = #ff0000\nvoid main() {\n  gl_FragColor = vec4(uTint, 1.0);\n}";
  const oops = "uniform vec3 uTint; // @color = #ff0000\nvoid main() {\n  float a = 1.0;\n  gl_FragColor = vec4(oops, 1.0);\n}";
  const v3 = "#version 300 es\nout vec4 colour;\nvoid main() {\n  colour = vec4(nope);\n}";
  const toy = "void mainImage(out vec4 c, in vec2 p) { c = vec4(p / iResolution.xy, sin(iTime), 1.0); }";
  const compiled = await compileShaders([good, oops, v3, toy, "", ...sh.SHADER_PRESETS.map((x) => x.code)]);
  if ("unavailable" in compiled) check(false, `shaders compile in headless Chrome (${compiled.unavailable})`);
  else {
    const e = (c: string) => compiled.get(c) ?? [];
    check(!e(good).length && !e(toy).length, "good code compiles, Shadertoy's mainImage too");
    check(e(oops)[0]?.line === 4 && /oops/.test(e(oops)[0].message), `an error names the line it's on (${JSON.stringify(e(oops))})`);
    check(e(v3)[0]?.line === 4 && /nope/.test(e(v3)[0].message), `GLSL 3.00 compiles in WebGL 2, its errors on their lines too (${JSON.stringify(e(v3))})`);
    check(/no shader code/.test(e("")[0]?.message ?? ""), "no code at all is said");
    check(sh.SHADER_PRESETS.every((x) => !e(x.code).length), `every preset compiles (${sh.SHADER_PRESETS.filter((x) => e(x.code).length).map((x) => `${x.id}: ${JSON.stringify(e(x.code))}`).join("; ")})`);
  }

  // Pictures: not blank, the same at the same moment, another moment another picture, tokens resolved.
  const pic = htmlToNodes(`<div data-name="Art" style="width:240px;height:160px;display:flex;background:#fff"><div data-shader="mesh-gradient" data-time="4" style="width:120px;height:160px;flex-shrink:0"></div><div data-shader="custom" data-code="uniform vec3 uTint; // @color = #00ff00
void main() { gl_FragColor = vec4(uTint, 1.0); }" data-params='{"tint":"var(--brand)"}' style="width:60px;height:160px;flex-shrink:0"></div><div data-shader="custom" data-code="void main() { gl_FragColor = vec4(oops); }" style="width:60px;height:160px;flex-shrink:0"></div></div>`);
  let pb: Board = emptyBoard("pics", "Pictures", new Date().toISOString());
  pb.tokens = [{ name: "--brand", value: "#0000ff" }];
  pb = applyOps(pb, [{ op: "add", nodes: pic.nodes, ids: pic.roots, parent: null, page: pb.pages[0].id }]).board;
  const art = pic.roots[0];
  const [mesh, tinted, failing] = pb.nodes[art].children!;
  const shot1 = decodePng((await drawLayers(pb, [art], { scale: 1 })).images[art]);
  const shot2 = decodePng((await drawLayers(pb, [art], { scale: 1 })).images[art]);
  const later = applyOps(pb, [{ op: "set", id: mesh, shader: { preset: "mesh-gradient", time: 9 } }]).board;
  const shot3 = decodePng((await drawLayers(later, [art], { scale: 1 })).images[art]);
  const meshPixels = (f: ReturnType<typeof decodePng>) => {
    const seen = new Set<string>();
    for (let y = 4; y < 156; y += 6) for (let x = 4; x < 116; x += 6) seen.add(pixelAt(f, x, y).slice(0, 3).map((v) => v >> 3).join());
    return seen;
  };
  const same = Buffer.compare(shot1.rgba, shot2.rgba) === 0;
  const differs = [...meshPixels(shot1)].join("|") !== [...meshPixels(shot3)].join("|");
  check(meshPixels(shot1).size > 20, `a shader in a picture isn't blank (${meshPixels(shot1).size} colours)`);
  check(same && differs, "drawn twice at its time it's the same picture; at another time, another");
  const tint = pixelAt(shot1, 150, 80);
  check(tint[2] > 240 && tint[0] < 20 && tint[1] < 20, `a colour param that's a token is drawn in the token's colour (${tint})`);
  const recoloured = applyOps(pb, [{ op: "token", name: "--brand", value: "#ff8800" }]).board;
  const tint2 = pixelAt(decodePng((await drawLayers(recoloured, [art], { scale: 1 })).images[art]), 150, 80);
  check(tint2[0] > 240 && tint2[1] > 120 && tint2[1] < 150 && tint2[2] < 20, `change the token and the shader follows (${tint2})`);
  const card = pixelAt(shot1, 215, 20);
  check(card[0] > 20 && card[0] > card[2] && card[3] === 255, `a shader that doesn't compile shows its error card, and the rest of the board still draws (${card})`);
  const two = decodePng((await drawLayers(pb, [art], { scale: 2 })).images[art]);
  check(two.width === 480 && meshPixels(two).size > 0 && pixelAt(two, 300, 160)[2] > 240, "at 2× the shaders are drawn at 2×");
  void tinted;
  void failing;
}

// ---------------------------------------------------------------------------------------------
// The tools, through MCP

const out = mkdtempSync(path.join(tmpdir(), "board-test-"));
// The MCP server names itself from Claude Code's record of the session it runs in: one is made
// here, under this process's id, so it does what it would under Claude Code. AGENT is its key on
// the boards it changes ("bridge:<its pid>"), read once it has changed one (the comments below).
process.env.SCREENSHOTTER_OUTPUT_DIR = out;
let AGENT = "";
const claudeDir = path.join(out, "claude");
mkdirSync(path.join(claudeDir, "sessions"), { recursive: true });
writeFileSync(path.join(claudeDir, "sessions", `${process.pid}.json`), JSON.stringify({ pid: process.pid, sessionId: "test-session-1", cwd: process.cwd(), name: "design-agent", kind: "interactive" }));
// Glassine's server, for the design guide's library: /design/<path> sends a link into the bucket
// (here, /bucket/<path>), and anything it hasn't got is a 404.
const designHits: string[] = [];
const designPng = (await import("../src/util/png.js")).encodePng({ width: 640, height: 400, rgba: Buffer.alloc(640 * 400 * 4, 200) });
const designJpg = path.join(out, "design-frame.jpg");
writeFileSync(path.join(out, "design-frame.png"), designPng);
await (await import("../src/util/imageops.js")).convertImage(path.join(out, "design-frame.png"), designJpg, { format: "jpeg" });
const designLibrary: Record<string, Buffer> = {
  "library/styles/sites/air/frames/0020.jpg": readFileSync(designJpg),
  "library/styles/sites/air/frames-sheet.jpg": readFileSync(designJpg),
  "library/mockups/sites/stripe-com/screens/s03.jpg": readFileSync(designJpg),
  "library/mockups/sites/stripe-com/illustrations.md": Buffer.from("# Stripe\n\nThe study of Stripe's illustrations."),
};
const designServer = http.createServer((req, res) => {
  const rel = decodeURIComponent((req.url ?? "").replace(/^\/(design|bucket)\//, ""));
  if (req.url?.startsWith("/design/")) {
    designHits.push(rel);
    if (!designLibrary[rel]) return void res.writeHead(404).end();
    return void res.writeHead(302, { Location: `/bucket/${rel}` }).end();
  }
  if (req.url?.startsWith("/bucket/") && designLibrary[rel]) return void res.writeHead(200).end(designLibrary[rel]);
  res.writeHead(404).end();
});
await new Promise<void>((r) => designServer.listen(0, "127.0.0.1", r));
const designOrigin = `http://127.0.0.1:${(designServer.address() as { port: number }).port}`;
const client = new Client({ name: "board-test", version: "0.0.0" });
await client.connect(
  new StdioClientTransport({
    command: "node",
    args: ["dist/index.js"],
    env: { ...(process.env as Record<string, string>), SCREENSHOTTER_OUTPUT_DIR: out, SCREENSHOTTER_STUDIO_FILE: path.join(out, "studio.json"), CLAUDE_CONFIG_DIR: claudeDir, GLASSINE_DESIGN_ORIGIN: designOrigin, GLASSINE_DESIGN_CACHE: path.join(out, "design-cache") },
  }),
);

async function call(name: string, args: Record<string, unknown>, expectError = false): Promise<{ json: any; text: string; images: Buffer[] }> {
  const r = (await client.callTool({ name, arguments: args }, undefined, { timeout: 120_000 })) as any;
  const text = r.content.filter((c: any) => c.type === "text").map((c: any) => c.text).join("\n");
  const images = r.content.filter((c: any) => c.type === "image").map((c: any) => Buffer.from(c.data, "base64"));
  check(Boolean(r.isError) === expectError, `${name}${expectError ? " (refuses)" : ""}: ${text.replace(/\s+/g, " ").slice(0, 140)}`);
  let json: any;
  try {
    // Glassine's notes (a reminder to listen, comments that came while busy) go before the answer.
    json = JSON.parse(r.content.find((c: any) => c.type === "text" && !/^(Glassine: |New from the person in Glassine)/.test(c.text))?.text ?? "");
  } catch {}
  return { json, text, images };
}

const pngSize = (b: Buffer) => ({ width: b.readUInt32BE(16), height: b.readUInt32BE(20) });

const made = await call("board_create", { name: "Onboarding" });
const board = made.json.id;
check(/^Glassine: before you design further, read the design guide: board_design_guide/.test(made.text), "the first board an agent makes points it at the design guide");
const screen = await call("board_write_html", {
  board,
  html: `<div data-name="Welcome" style="width:390px;height:844px;background:#0a0a0b;color:#f4f4f5;font-family:Inter,sans-serif;padding:64px 24px 40px;display:flex;flex-direction:column;gap:16px"><h1 style="margin:0;font-size:34px;line-height:40px">Plan your week<br>in a minute</h1><p style="margin:0;color:#a1a1aa;font-size:16px">One list for everything you said you'd do.</p></div>`,
});
const art = screen.json.created[0].id;
check(screen.json.outline.includes("frame \"Welcome\"") && screen.json.outline.includes("390×844"), "the artboard is outlined with its size");
await call("board_write_html", { board, target: art, html: CARD });
const second = await call("board_write_html", { board, html: `<div data-name="Second" style="width:390px;height:844px;background:#fff"></div>` });
const tree = await call("board_read", { board, what: "tree", measure: true });
check(/Welcome.*\[0,0 390×844\]/.test(tree.text), "a measured tree has real boxes");
check(/"Second".*at 510,0/.test(tree.text), "a new artboard goes to the right of the others");
const card = /frame "Frame" #([a-z0-9]+) (\[[^\]]*\] )?320×fit/.exec(tree.text)?.[1];
check(card, "the card is in the tree");
const edit = await call("board_edit", {
  board,
  changes: [
    { do: "token", name: "brand", value: "#4c8dff" },
    { do: "style", ids: [card], style: { backgroundColor: "var(--brand)", borderRadius: 24, opacity: 0.9 } },
    { do: "rename", id: card, name: "Report card" },
    { do: "duplicate", id: card },
    { do: "artboard", name: "Third", width: 390, height: 844 },
  ],
});
check(edit.json.results[3].copies.length === 1 && edit.json.results[4].artboard, "edits run together and report new ids");
await call("board_edit", { board, changes: [{ do: "style", ids: ["nope"], style: { color: "red" } }] }, true);
const worded = await call("board_write_html", { board, html: `<div data-name="Wordmark" style="width:400px;height:120px;background:#fff"><p data-name="Logo" style="font-family:Inter;font-size:40px;font-weight:800;color:#111">Acme</p></div>` });
const shapes = await call("board_edit", { board, changes: [{ do: "rename", where: { inside: worded.json.created[0].id, type: "text" }, name: "Acme logo" }, { do: "outline", where: { inside: worded.json.created[0].id, type: "text" } }] });
const shapesHtml = (await call("board_read", { board, what: "html", node: worded.json.created[0].id, fullSvg: true })).text;
check(shapes.json.results[1].shapes === 4 && (shapesHtml.match(/<path/g) ?? []).length === 4 && shapesHtml.includes("Acme logo") && !/<p\b/.test(shapesHtml), "board_edit outline turns text into a vector with a shape for each letter");
await call("board_edit", { board, changes: [{ do: "outline", ids: [worded.json.created[0].id] }] }, true);
await call("board_edit", { board, changes: [{ do: "delete", ids: [worded.json.created[0].id] }] });
const toScale = await call("board_write_html", { board, html: `<div data-name="Snippet" style="width:420px;padding:16px 20px;border-radius:var(--radius, 12px);border:1px solid #333;background:#1d1b16;box-shadow:0 2px 8px rgba(0,0,0,.3)"><p style="margin:0;font-size:13px">TodoList.tsx</p><p style="margin:12px 0 0">const <span style="font-size:14px">todos</span></p></div>` });
const snip = toScale.json.created[0].id;
await call("board_edit", { board, changes: [{ do: "style", ids: [snip], style: { gap: 10 } }, { do: "scale", ids: [snip], by: 2 }] });
const snipHtml = (await call("board_read", { board, what: "html", node: snip })).text;
check(
  ["width:840px", "padding:32px 40px", "border-radius:calc(var(--radius, 12px) * 2)", "border:2px solid #333", "box-shadow:0 4px 16px", "font-size:26px", "margin:24px 0 0", "font-size:28px", "gap:20px", "font-size:32px"].every((s) => snipHtml.includes(s)),
  "board_edit scale grows a layer with everything in it: type, padding, borders, shadows, tokens, and its inherited type size",
);
await call("board_write_html", { board, target: second.json.created[0].id, html: "<p style=\"color:#111\">Hi</p>", position: "after" });
const comp = await call("board_edit", { board, changes: [{ do: "component", id: card }, { do: "copy", of: card }, { do: "style", ids: [card], style: { borderRadius: 8 } }] });
const copyId = comp.json.results[1].copy;
const copyHtml = await call("board_read", { board, what: "html", node: copyId });
check(copyHtml.text.includes(`data-copy-of="${card}"`) && copyHtml.text.includes("border-radius:8px"), "an agent makes a component and a copy, and the copy follows a change");
await call("board_write_html", { board, target: copyId, html: "<p>no</p>" }, true);
await call("board_edit", { board, changes: [{ do: "style", ids: [card], style: { borderRadius: 24 } }] });
const assets = await call("board_write_html", { board, target: art, html: `<div style="display:flex;gap:8px"><img src="sticker:heart" style="width:48px;height:48px"><img src="art:squiggle" style="color:#ff3b30;width:120px;height:30px"></div>` });
const row = assets.json.created[0].id;
const rowHtml = await call("board_read", { board, what: "html", node: row });
check((rowHtml.text.match(/<svg/g) ?? []).length === 2 && rowHtml.text.includes("currentColor") && !rowHtml.text.includes("sticker:"), "stickers and illustrations in an agent's HTML come in as vectors (one-ink art takes its colour)");
const shaped = await call("board_edit", { board, changes: [{ do: "shape", type: "burst", width: 120, height: 120, into: row, fill: "#ff3b30", text: "NEW", labelColor: "#fff" }, { do: "shape", type: "arrow", width: 160, height: 90, x: 1200, y: 40, stroke: "#0a84ff", strokeWidth: 5 }] });
check(shaped.json.results.every((r: any) => r.shape), "an agent adds Screenshotter's shapes, in a frame or on the page");
// A sticky note: the agent's words in handwriting, signed with its name; one without words is refused.
const noted = await call("board_edit", { board, changes: [{ do: "shape", type: "note", width: 220, height: 220, text: "Trying a calmer hero here." }] });
const noteNode = await call("board_read", { board, what: "html", node: noted.json.results[0].shape });
// The words wrap to the paper, so they're read back line by line.
const noteWords = [...noteNode.text.matchAll(/>([^<]*)<\/text>/g)].map((m) => m[1]).join(" ");
const noteOk = /Gloria Hallelujah/.test(noteNode.text) && noteWords.startsWith("Trying a calmer hero here.") && /— \S/.test(noteWords) && /Sticky note/.test(noteNode.text);
if (!noteOk) console.log(noteWords);
check(noteOk, "an agent's sticky note is written in handwriting and signed with its name");
// The note was a check of its own: it leaves, so the board's artboards are as the rest of the test expects.
await call("board_edit", { board, changes: [{ do: "delete", ids: [noted.json.results[0].shape] }] });
const wordless = await call("board_edit", { board, changes: [{ do: "shape", type: "note", width: 220, height: 220 }] }, true);
check(/needs its words/.test(wordless.text), "a sticky note without words is refused, with what to put in it");
// In one batch, each change works from the ones before it: a copy placed after its component was restyled has the new style.
const pillMade = await call("board_write_html", { board, target: art, html: `<div data-name="Pill" style="display:flex;padding:6px 12px;background:#dddddd"><span>Pill</span></div>` });
const pill = pillMade.json.created[0].id;
const batch = await call("board_edit", { board, changes: [{ do: "component", id: pill }, { do: "style", ids: [pill], style: { background: "#ff3b30" } }, { do: "copy", of: pill, into: art }] });
const pillCopy = await call("board_read", { board, what: "html", node: batch.json.results[2].copy });
check(/background:#ff3b30/.test(pillCopy.text), "in one board_edit, a copy placed after its component was restyled has the new style");
const logo = await call("board_write_html", { board, target: art, html: `<svg width="64" height="64" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#111"/><circle cx="16" cy="16" r="6" fill="#d2ff4d"/><text x="16" y="28" text-anchor="middle" font-size="5" fill="#fff">GO</text></svg>` });
const logoId = logo.json.created[0].id;
const parts = await call("board_read", { board, what: "tree", node: logoId });
check(/vector <rect> "Rectangle"/.test(parts.text) && /vector <circle> "Circle" #[a-z0-9]+ cx=16 cy=16 r=6 fill=#d2ff4d/.test(parts.text) && /vector <text> "GO"/.test(parts.text), "an agent's SVG reads back as parts, each with its attributes");
const circleId = /vector <circle> "Circle" #([a-z0-9]+)/.exec(parts.text)![1];
const textId = /vector <text> "GO" #([a-z0-9]+)/.exec(parts.text)![1];
const vedit = await call("board_edit", { board, changes: [{ do: "vector", ids: [circleId], attrs: { fill: "#ff3b30", r: 9 } }, { do: "text", id: textId, text: "GO<script>x()</script>" }] });
const after = await call("board_read", { board, what: "html", node: logoId });
check(/<circle[^>]* r="9" fill="#ff3b30"/.test(after.text) && /GO<\/text>/.test(after.text) && !/script/.test(after.text), "an agent changes a part's attributes and retypes SVG words (nothing that runs is kept)");
const added = await call("board_write_html", { board, target: logoId, html: `<path d="M4 4L28 28" stroke="#fff" stroke-width="2"/>` });
check(added.json.created.length === 1 && /vector <path>/.test(added.json.outline), "an agent writes SVG elements into a vector");
const flat = await call("board_edit", { board, changes: [{ do: "flatten", id: logoId }] });
const flatTree = await call("board_read", { board, what: "tree", node: logoId });
const split = await call("board_edit", { board, changes: [{ do: "split", id: logoId }] });
const splitTree = await call("board_read", { board, what: "tree", node: logoId });
check(/one piece/.test(flatTree.text) && (splitTree.text.match(/vector </g) ?? []).length === 4, "an agent flattens a vector to one piece and splits it into parts again");
const html = await call("board_read", { board, what: "html", node: card });
check(html.text.includes("background-color:var(--brand)") && html.text.includes("border-radius:24px") && html.text.includes("opacity:0.9"), "styles go on as CSS (numbers as px, except opacity)");
const renamed = await call("board_edit", { board, changes: [{ do: "token", name: "brand", rename: "primary" }] });
const tokensNow = await call("board_read", { board, what: "tokens" });
const cardHtml = await call("board_read", { board, what: "html", node: card });
check(renamed.json.results[0].renamed === "--primary" && /--primary/.test(tokensNow.text) && !/"--brand"/.test(tokensNow.text) && /var\(--primary\)/.test(cardHtml.text), "an agent renames a token, and the layers using it follow");
const shot = await call("board_screenshot", { board, nodes: [art] });
check(shot.images.length === 1 && pngSize(shot.images[0]).width === 390 && pngSize(shot.images[0]).height === 844, "the screenshot is the artboard's size");
writeFileSync(path.join(out, "welcome.png"), shot.images[0]);
const close = await call("board_screenshot", { board, nodes: [card], scale: 2 });
check(close.images.length === 1 && pngSize(close.images[0]).width === 640, "a layer is cut out of its artboard (its 320 px at 2×)");
const exp = await call("board_export", { board, scale: 1 });
check(exp.json.files.length === 6 && exp.json.files.every((f: string) => readFileSync(f).length > 100), "every artboard exports");
const list = await call("board_list", {});
check(list.json.find((x: any) => x.id === board).working.length >= 1, "the artboards being worked on are listed");
await call("board_done", { board });
check((await call("board_list", {})).json.find((x: any) => x.id === board).working.length === 0, "board_done clears them");
{
  // Each round of an agent's work is a version in the board's history (board_done saves it).
  const v1 = await call("board_read", { board, what: "versions" });
  const first = v1.json.versions.find((x: any) => x.kind === "agent");
  check(Boolean(first?.by) && Boolean(first?.agent), "board_done after the agent's changes saves a version of the board in its history, with who made it");
  await call("board_edit", { board, changes: [{ do: "style", ids: [card], style: { opacity: 0.8 } }] });
  const d2 = await call("board_done", { board, summary: "Card a little lighter" });
  const v2 = await call("board_read", { board, what: "versions" });
  check(d2.text.includes("Card a little lighter") && v2.json.versions[0].label === "Card a little lighter" && v2.json.versions[0].kind === "agent", "named by board_done's summary");
  const d3 = await call("board_done", { board });
  const v3 = await call("board_read", { board, what: "versions" });
  check(!d3.text.includes("Saved a version") && v3.json.versions.length === v2.json.versions.length, "with no changes since, board_done saves nothing");
  const cp = await call("board_edit", { board, changes: [{ do: "style", ids: [card], style: { opacity: 0.9 } }, { do: "checkpoint", label: "Before cleanup" }] });
  const d4 = await call("board_done", { board });
  const v4 = await call("board_read", { board, what: "versions" });
  check(cp.json.results.some((r: any) => r.checkpoint) && v4.json.versions[0].label === "Before cleanup" && !d4.text.includes("Saved a version"), "a checkpoint counts as a version: board_done right after it doesn't add another");
}

// Videos: an agent writes <video>; it's copied into the library with its first frame as its still.
{
  const { copyFileSync } = await import("node:fs");
  const clip = path.join(out, "clip.mp4");
  copyFileSync(path.join(import.meta.dirname, "fixtures", "clip.mp4"), clip);
  const made = await call("board_write_html", { board, html: `<video data-name="Clip" src="${clip}" autoplay loop muted style="width:320px;height:180px;border-radius:10px"></video>` });
  const vid = made.json.created[0].id;
  const nb = (await import("../src/board/store.js")).getBoard(board);
  const v = nb.nodes[vid];
  const { existsSync } = await import("node:fs");
  check(v.type === "video" && existsSync(v.src!) && v.src!.endsWith(".mp4") && Boolean(v.poster?.endsWith(".still.jpg")) && existsSync(v.poster!), "a video an agent writes gets its first frame as its still");
  const tree = await call("board_read", { board, node: vid, what: "tree" });
  check(/video "Clip" .*autoplay loop no sound/.test(tree.text), "board_read says it's a video, and how it plays");
  const pic = await call("board_screenshot", { board, nodes: [vid] });
  check(pic.images.length === 1, "board_screenshot draws it (as its still)");
  const clip2 = path.join(mkdtempSync(path.join(tmpdir(), "board-clip-")), "clip2.mp4");
  copyFileSync(path.join(import.meta.dirname, "fixtures", "clip2.mp4"), clip2);
  await call("board_edit", { board, changes: [{ do: "image", id: vid, src: clip2 }] });
  const v2 = (await import("../src/board/store.js")).getBoard(board).nodes[vid];
  check(v2.src !== v.src && v2.src!.startsWith(out) && v2.poster !== v.poster && existsSync(v2.poster!), "board_edit image swaps a video layer's video (copied into the library from outside it), and its still");
  await call("board_edit", { board, changes: [{ do: "delete", ids: [vid] }] });
}

// The scratchpad: one board that's always there, a new page for each try.
{
  check((await call("board_list", {})).json[0].id === "scratchpad", "board_list has the scratchpad, first");
  const one = await call("board_create", { name: "Try buttons", scratchpad: true });
  const two = await call("board_create", { name: "Try cards", scratchpad: true });
  check(one.json.id === "scratchpad" && one.json.page.name === "Try buttons" && two.json.page.name === "Try cards" && two.json.page.id !== one.json.page.id, "board_create with scratchpad adds a page named for the try");
  const art = await call("board_write_html", { board: "my scratchpad", page: two.json.page.id, html: '<div style="width:300px;height:200px;background:#eee"></div>' });
  const sp = (await call("board_read", { board: "Scratchpad" })).json;
  check(sp.pages.length === 2 && sp.pages[0].name === "Try buttons" && sp.pages[1].artboards.length === 1 && sp.pages[0].artboards.length === 0 && art.json.created?.length === 1, "the first try takes its empty first page; an artboard lands on the try's page; \"my scratchpad\" finds it");
}

// Masks, by agents: written as HTML (data-mask), made, changed and removed with board_edit, read
// back, and drawn by the engine as the canvas draws them.
{
  const { decodePng, pixelAt } = await import("../src/util/png.js");
  const mk = await call("board_create", { name: "Masks" });
  const mbId = mk.json.id;
  const art = (await call("board_write_html", { board: mbId, html: `<div data-name="Masked" style="position:relative;width:300px;height:300px;background:#fff"></div>` })).json.created[0].id;
  const wrote = await call("board_write_html", { board: mbId, target: art, html: `<div data-name="Disc" data-mask style="position:absolute;left:50px;top:50px;width:200px;height:200px;border-radius:50%;background:#000"></div><div data-name="Fill" style="position:absolute;left:0;top:0;width:300px;height:300px;background:#ff0000"></div>` });
  const [disc, fill] = wrote.json.created.map((c: { id: string }) => c.id);
  check(/mask \(alpha\) of 1 layer above it/.test(wrote.json.outline) && new RegExp(`masked by #${disc}`).test(wrote.json.outline), "an agent writes a mask with data-mask, and the outline says what it masks");
  const red = (p: number[]) => p[0] > 200 && p[1] < 60 && p[2] < 60;
  const white = (p: number[]) => p[0] > 230 && p[1] > 230 && p[2] > 230;
  const look = async () => {
    const shot = await call("board_screenshot", { board: mbId, nodes: [art], scale: 1 });
    const f = decodePng(shot.images[0]);
    return { centre: pixelAt(f, 150, 150), corner: pixelAt(f, 12, 12), edge: pixelAt(f, 150, 46) };
  };
  let seen = await look();
  check(red(seen.centre) && white(seen.corner) && white(seen.edge), `board_screenshot draws the mask: the disc shows the fill, the rest is clipped (${seen.centre.join()} / ${seen.corner.join()})`);
  const html = await call("board_read", { board: mbId, node: art, what: "html" });
  check(/data-mask="alpha"/.test(html.text) && /data-mask-scope="/.test(html.text) && /mask-image/.test(html.text), "board_read html shows the mask and the element that masks");
  await call("board_edit", { board: mbId, changes: [{ do: "mask", ids: [disc], type: "luminance" }] });
  seen = await look();
  check(white(seen.centre), "board_edit mask changes its type: a black luminance mask shows nothing");
  await call("board_edit", { board: mbId, changes: [{ do: "mask", ids: [disc], remove: true }] });
  seen = await look();
  check(red(seen.corner), "board_edit mask with remove: what it hid shows again");
  const grouped = await call("board_edit", { board: mbId, changes: [{ do: "mask", ids: [fill, disc], type: "alpha" }] });
  const group = grouped.json.results[0].group;
  const tree = await call("board_read", { board: mbId, node: art, what: "tree" });
  check(grouped.json.results[0].mask === disc && /frame "Mask group"/.test(tree.text) && tree.text.indexOf(`#${group}`) >= 0 && /mask \(alpha\)/.test(tree.text), "board_edit mask with several layers makes a mask group, the one at the back the mask");
  seen = await look();
  check(red(seen.centre) && white(seen.corner), "and the mask group draws masked");
  await call("board_edit", { board: mbId, changes: [{ do: "mask", ids: [art] }] }, true);
  // A picture's clear parts mask too, its file loaded by the engine's browser.
  const { encodePng } = await import("../src/util/png.js");
  const halfPng = path.join(out, "half-clear.png");
  const px = Buffer.alloc(40 * 40 * 4);
  for (let i = 0; i < 40 * 40; i++) px.set([0, 0, 0, i % 40 < 20 ? 255 : 0], i * 4);
  writeFileSync(halfPng, encodePng({ width: 40, height: 40, rgba: px }));
  const picArt = (await call("board_write_html", { board: mbId, html: `<div data-name="Picture mask" style="position:relative;width:200px;height:200px;background:#fff"><img data-mask src="${halfPng}" style="position:absolute;left:0;top:0;width:200px;height:200px"><div style="position:absolute;left:0;top:0;width:200px;height:200px;background:#ff0000"></div></div>` })).json.created[0].id;
  const picShot = decodePng((await call("board_screenshot", { board: mbId, nodes: [picArt], scale: 1 })).images[0]);
  check(red(pixelAt(picShot, 50, 100)) && white(pixelAt(picShot, 150, 100)), "a picture used as a mask hides what it masks under its clear half, in board_screenshot");
  const flex = (await call("board_write_html", { board: mbId, html: `<div data-name="Flexy" style="width:300px;height:300px;display:flex;flex-direction:column"></div>` })).json.created[0].id;
  const warned = await call("board_write_html", { board: mbId, target: flex, html: `<div data-mask style="width:100px;height:100px;background:#000"></div><div style="width:100px;height:100px;background:red"></div>` });
  check((warned.json.warnings ?? []).some((w: string) => /flex or grid layout/.test(w)), "a mask an agent leaves in a flex layout's flow comes with a warning of what to do");
}

// Luminance masks (a gradient and a photo), a mask over a group that has a mask of its own, and a
// vector's own picture, written by an agent and drawn by the engine. scripts/ui-test.ts checks the
// same on the canvas and in Preview, in both engines.
{
  const { decodePng, encodePng, pixelAt } = await import("../src/util/png.js");
  const store = await import("../src/board/store.js");
  // Pictures from outside the library, as an agent's would be.
  const elsewhere = mkdtempSync(path.join(tmpdir(), "board-test-pics-"));
  const picture = (name: string, w: number, h: number, at: (x: number) => number[]) => {
    const px = Buffer.alloc(w * h * 4);
    for (let i = 0; i < w * h; i++) px.set([...at(i % w), 255], i * 4);
    writeFileSync(path.join(elsewhere, name), encodePng({ width: w, height: h, rgba: px }));
    return path.join(elsewhere, name);
  };
  const photo = picture("photo.png", 120, 96, () => [255, 0, 0]);
  const bright = picture("half-bright.png", 60, 48, (x) => (x < 30 ? [255, 255, 255] : [0, 0, 0]));
  const star = `<svg data-name="Star" data-mask="vector" style="position:absolute;left:0;top:0;width:240px;height:240px" viewBox="0 0 240 240"><polygon points="120,0 150,90 240,90 165,145 195,240 120,180 45,240 75,145 0,90 90,90" fill="#000"/></svg>`;
  const mk = await call("board_create", { name: "More masks" });
  const id = mk.json.id;
  const wrote = await call("board_write_html", {
    board: id,
    html:
      `<div data-name="Kinds" style="position:relative;width:1120px;height:240px;background:#fff">` +
      `<div data-name="Fade" style="position:absolute;left:0;top:0;width:300px;height:240px"><div data-mask="luminance" style="position:absolute;left:0;top:0;width:300px;height:240px;background:linear-gradient(90deg,#fff,#000)"></div><img src="${photo}" style="position:absolute;left:0;top:0;width:300px;height:240px;object-fit:cover"></div>` +
      `<div data-name="Bright" style="position:absolute;left:310px;top:0;width:300px;height:240px"><img data-mask="luminance" src="${bright}" style="position:absolute;left:0;top:0;width:300px;height:240px;object-fit:cover"><img src="${photo}" style="position:absolute;left:0;top:0;width:300px;height:240px;object-fit:cover"></div>` +
      `<div data-name="Nested" style="position:absolute;left:620px;top:0;width:240px;height:240px"><div data-mask style="position:absolute;left:20px;top:20px;width:200px;height:200px;border-radius:50%;background:#000"></div><div data-name="Group" style="position:absolute;left:0;top:0;width:240px;height:240px">${star}<img src="${photo}" style="position:absolute;left:0;top:0;width:240px;height:240px;object-fit:cover"></div></div>` +
      `<svg data-name="Framed" style="position:absolute;left:880px;top:0;width:240px;height:240px" viewBox="0 0 240 240"><image href="${photo}" x="0" y="0" width="240" height="240" preserveAspectRatio="none"/></svg>` +
      `</div>`,
  });
  const art = wrote.json.created[0].id;
  const b = store.getBoard(id);
  const href = Object.values(b.nodes).find((n) => n.tag === "image")?.attrs?.href ?? "";
  check(href.startsWith(path.resolve(out)) && href !== photo, `board_write_html copies a vector's picture into the library, as it does an <img>'s (${href})`);
  const into = await call("board_write_html", { board: id, target: Object.values(b.nodes).find((n) => n.name === "Framed")!.id, html: `<image href="${bright}" width="10" height="10"/><image href="${path.join(elsewhere, "missing.png")}" width="10" height="10"/>` });
  const added = into.json.created.map((c: { id: string }) => store.getBoard(id).nodes[c.id].attrs?.href ?? "");
  check(added[0].startsWith(path.resolve(out)) && /no picture at .*missing\.png/.test((into.json.warnings ?? []).join()), "SVG written into a vector has its pictures copied in too, and a missing one is said");
  await call("board_edit", { board: id, changes: [{ do: "delete", ids: into.json.created.map((c: { id: string }) => c.id) }] });
  const shot = decodePng((await call("board_screenshot", { board: id, nodes: [art], scale: 1 })).images[0]);
  const g = (x: number, y: number) => pixelAt(shot, x, y)[1];
  const red = (x: number, y: number) => pixelAt(shot, x, y)[0] > 200 && g(x, y) < 60;
  const white = (x: number, y: number) => pixelAt(shot, x, y)[0] > 230 && g(x, y) > 230;
  check(red(10, 120) && g(150, 120) > 90 && g(150, 120) < 170 && white(290, 120), `a luminance gradient fades the photo out from left to right (${[10, 150, 290].map((x) => pixelAt(shot, x, 120).slice(0, 3).join(",")).join(" / ")})`);
  check(red(310 + 60, 120) && white(310 + 240, 120), "a photo used as a luminance mask shows the photo over it where it's bright, and nothing where it's dark");
  check(red(620 + 120, 120) && white(620 + 60, 60) && white(620 + 225, 94) && white(620 + 68, 214), "a mask over a group clips the group's own masked layers: the star, its points cut off by the circle");
  check(red(880 + 120, 120), "a vector's picture draws in exports");
}

// ---------------------------------------------------------------------------------------------
// Comments: who worked on a board, the comments the person sends them, and what they're told

{
  const store = await import("../src/board/store.js");
  let kept = "";
  try {
    store.deleteBoard("scratchpad");
  } catch (e) {
    kept = (e as Error).message;
  }
  check(/always there/.test(kept), "the scratchpad can't be deleted (its pages can)");

  // A board whose file is damaged is listed as that (not dropped), can't be opened, and can be deleted.
  const { readdirSync, existsSync, utimesSync } = await import("node:fs");
  const broken = store.createBoard("Broken", "studio");
  writeFileSync(store.boardFile(broken.id), '{"pages": [');
  const row = store.listBoards().find((x) => x.id === broken.id);
  let unreadable = "";
  try {
    store.getBoard(broken.id);
  } catch (e) {
    unreadable = (e as Error).message;
  }
  check(row?.damaged === true && /damaged/.test(unreadable), "a damaged board is listed as damaged, and opening it says why");
  store.deleteBoard(broken.id);
  check(!existsSync(store.boardFile(broken.id)), "a damaged board can be deleted");
  // A damaged scratchpad is kept aside and a fresh one made, never written over.
  const spFile = store.boardFile("scratchpad");
  const spText = readFileSync(spFile, "utf8");
  writeFileSync(spFile, "not json");
  const fresh = store.scratchpad();
  const aside = readdirSync(path.dirname(spFile)).filter((f) => f.startsWith("scratchpad.json.damaged-"));
  check(fresh.pages.length === 1 && aside.length === 1 && readFileSync(path.join(path.dirname(spFile), aside[0]), "utf8") === "not json", "a damaged scratchpad is kept aside and a new one takes its place");
  writeFileSync(spFile, spText);
  // Locks: one left by a process that's gone is cleared at once; a live one isn't taken, however old.
  const lockBoard = store.createBoard("Locks", "studio");
  const lock = `${store.boardFile(lockBoard.id)}.lock`;
  mkdirSync(lock);
  writeFileSync(path.join(lock, "owner"), "999999:dead");
  const t0 = Date.now();
  store.changeBoard(lockBoard.id, [{ op: "rename", name: "Locks 2" }], "studio");
  check(Date.now() - t0 < 1000 && !existsSync(lock), "a lock left by a process that's gone is cleared");
  mkdirSync(lock);
  writeFileSync(path.join(lock, "owner"), `${process.pid}:other`);
  utimesSync(lock, new Date(Date.now() - 20_000), new Date(Date.now() - 20_000));
  let busy = "";
  try {
    store.changeBoard(lockBoard.id, [{ op: "rename", name: "Locks 3" }], "studio");
  } catch (e) {
    busy = (e as Error).message;
  }
  check(/busy/.test(busy) && readFileSync(path.join(lock, "owner"), "utf8").endsWith(":other"), "a slow change by a live process keeps its lock");
  rmSync(lock, { recursive: true, force: true });
  store.deleteBoard(lockBoard.id);

  // An SVG's <style> is written onto its parts: two exports using the same class names don't colour each other.
  const svgIn = (fill: string) => `<svg viewBox="0 0 10 10" width="40" height="40"><style>.cls-1{fill:${fill}}</style><rect class="cls-1" width="10" height="10"/></svg>`;
  const two = htmlToNodes(`<div>${svgIn("#ff0000")}${svgIn("#00ff00")}</div>`);
  const rects = Object.values(two.nodes).filter((n) => n.tag === "rect").map((n) => n.style.fill);
  const whole = htmlToNodes(svgIn("#0000ff"), { wholeSvg: true });
  const svgText = Object.values(whole.nodes)[0].svg ?? "";
  check(rects.join() === "#ff0000,#00ff00" && !Object.values(two.nodes).some((n) => /<style/.test(n.defs ?? "")) && !/<style/.test(svgText) && /style="fill:#0000ff"/.test(svgText), "an SVG's <style> rules are written onto its parts, not left to style the whole page");
  const talk = await import("../src/board/comments.js");
  const b0 = store.getBoard(board);
  // The MCP server above is a connection of its own ("bridge:<pid>"), named after the Claude Code
  // session it runs in (the record made above).
  AGENT = Object.keys(b0.agents ?? {}).find((k) => k.startsWith("bridge:")) ?? "";
  const agent = b0.agents?.[AGENT];
  const NAME = agent?.name ?? "";
  check(Boolean(AGENT) && Boolean(NAME) && agent!.artboards.includes(art), `an agent's changes record it on the board: its connection, its name and its artboards (${AGENT} "${NAME}")`);
  check(b0.rev === store.getBoard(board).rev, "recording it doesn't count as a change to the design");
  const titleId = b0.nodes[art].children![0];
  const appName = process.env.SCREENSHOTTER_PRODUCT_NAME || process.env.SCREENSHOTTER_APP_NAME || "Glassine";
  const threadOf = (id: string) => talk.getComments(board).threads.find((t) => t.id === id)!;

  // Comments go only to agents connected to Glassine right now: a Studio for this part, which the
  // MCP server above connects to as it would to the app.
  process.env.SCREENSHOTTER_NO_ACCOUNT = "1";
  process.env.SCREENSHOTTER_STUDIO_FILE = path.join(out, "studio.json");
  const { startStudio } = await import("../src/studio/server.js");
  const { closeAgentBridge, getBridgeAgent } = await import("../src/agent/bridge.js");
  const studio = await startStudio(0, false);
  await call("board_connect", { board });
  for (let i = 0; i < 50 && !getBridgeAgent(AGENT); i++) await new Promise((r) => setTimeout(r, 100));
  check(Boolean(getBridgeAgent(AGENT)), "the agent connects to Glassine");

  // The person comments on a layer, as the Studio does: it's saved, then sent.
  const first = talk.startThread(board, { layer: titleId, at: { x: 0.9, y: 0.1 } }, { text: "Make the title bigger\nand bolder.", by: "person", to: [AGENT] });
  const cid = first.thread.id;
  check(first.message.to?.join() === AGENT && first.message.delivery?.[AGENT].status === "sending", "a comment goes to the agent the person picks, marked as being sent");
  const sent = talk.messageFor(store.getBoard(board), threadOf(cid), first.message, AGENT);
  check(sent.startsWith(`(From ${appName})`) && sent.includes(`"${b0.name}" (id ${board})`) && sent.includes(`comment ${cid}`), "what the agent gets says where it's from, with the board and the comment");
  check(sent.includes(`#${titleId}`) && sent.includes(`#${art}`) && sent.includes("> Make the title bigger\n> and bolder.") && /board_comment \{ board: "[a-z0-9]+", comment: "[a-z0-9]+", reply/.test(sent), "with the layer it's on (names and ids), the words, and how to answer");
  // This agent can't be woken (no listening task, no channel, not Codex or opencode): it waits for its next step.
  await talk.deliver(board, cid, first.message.id);
  check(threadOf(cid).messages[0].delivery?.[AGENT]?.status === "queued", "a comment to an agent that can't be woken waits for its next Glassine step (queued)");

  // The agent answers through the MCP.
  const mine = await call("board_comments", {});
  const listed = (Array.isArray(mine.json) ? mine.json : mine.json?.boards)?.[0]?.threads?.[0];
  check(listed?.comment === cid && listed.waitingOnYou === true && listed.anchor.layer === titleId && listed.messages[0].from === "user", "board_comments lists it for the agent, waiting on it");
  check(mine.json?.delivered?.[0]?.prompt?.includes("Make the title bigger"), "and hands over what was waiting for it");
  await call("board_comment", { board, comment: cid, reply: "Done: 40px, weight 700.", resolve: true });
  const t1 = threadOf(cid);
  check(t1.messages[1]?.by === AGENT && t1.messages[1].name === store.getBoard(board).agents?.[AGENT]?.name && t1.messages[1].text === "Done: 40px, weight 700." && !t1.resolved, "board_comment replies in the thread under the agent's name; an agent can't resolve it");
  await call("board_comment", { board, comment: cid }, true);
  talk.setResolved(board, cid, true, "person");
  check((await call("board_comments", {})).text.includes("No open comments"), "a resolved comment no longer waits on anyone");
  await call("board_comment", { board, comment: "nope" + cid, reply: "?" }, true);
  const own = await call("board_comment", { board, on: art, reply: "Should the list scroll under the header?" });
  check(Boolean(own.json?.comment) && talk.getComments(board).threads.some((t) => t.id === own.json.comment && t.anchor.layer === art && t.messages[0].by === AGENT), "an agent can start a thread on a layer");

  // Only agents connected to Glassine right now can be tagged or brought in.
  const now0 = await talk.agentsNow(board);
  await talk.bringIn(board, ["bridge:not-running"]);
  check(now0.others.some((o) => o.key === AGENT) && !(store.getBoard(board).agents ?? {})["bridge:not-running"], "the connected agent can be tagged; one that isn't connected can't be brought in");

  // The person replies to the resolved comment.
  const second = talk.reply(board, cid, { text: "Bigger still", by: "person", to: [AGENT] });
  check(!second.thread.resolved && second.message.to?.join() === AGENT, "a reply opens a resolved comment again and goes to the agent the person picks");

  // Two agents tagged: one answering doesn't end the wait on the other.
  const both = talk.startThread(board, { layer: titleId }, { text: "Both of you, look at this", by: "person", to: [AGENT, "bridge:someone-else"] });
  talk.reply(board, both.thread.id, { text: "Looked.", by: "bridge:someone-else", name: "Another agent" });
  const tb = threadOf(both.thread.id);
  check(talk.threadForAgent(store.getBoard(board), tb, new Set([AGENT])).waitingOnYou === true && talk.threadForAgent(store.getBoard(board), tb, new Set(["bridge:someone-else"])).waitingOnYou === false, "with two agents tagged, one answering doesn't end the wait on the other");

  // The Studio works out how a component change reaches its copies before it sends it; a copy an agent
  // placed meanwhile still gets the change, and copies keep their own.
  {
    const made = addHtmlOps(`<div data-name="Chip" style="display:flex;padding:6px 10px;background:#eeeeee"><span style="color:#111111">New</span></div>`, art);
    store.changeBoard(board, made.ops, "agent");
    const chip = made.roots[0];
    store.changeBoard(board, componentOps(store.getBoard(board), chip), "agent");
    const place = () => {
      const t = instanceTree(store.getBoard(board), chip, art);
      store.changeBoard(board, [{ op: "add", nodes: t.nodes, ids: [t.id], parent: art }], "agent");
      return t.id;
    };
    const firstCopy = place();
    store.changeBoard(board, [{ op: "set", id: firstCopy, style: { background: "#000000" } }], "agent");
    const studioSaw = store.getBoard(board);
    const studioOps = expandOps(studioSaw, [{ op: "set", id: chip, style: { background: "#ffd93d", borderRadius: "999px" } }]);
    const late = place();
    const saved = store.changeBoard(board, studioOps, "studio", studioSaw.rev, { expand: false, reconcile: true });
    const now = store.getBoard(board);
    check(now.nodes[late].style.background === "#ffd93d" && now.nodes[late].style.borderRadius === "999px" && saved.repaired === true && saved.stale, "a copy an agent placed while the Studio's change to its component was on its way still gets the change");
    check(now.nodes[firstCopy].style.background === "#000000" && now.nodes[firstCopy].style.borderRadius === "999px", "and a copy's own changes are kept");
  }
  // A reply carries the thread so far.
  const sentAgain = talk.messageFor(store.getBoard(board), threadOf(cid), threadOf(cid).messages[2], AGENT);
  check(sentAgain.includes(`replied on comment ${cid}`) && sentAgain.includes("The thread before this:\n- The user: Make the title bigger and bolder.\n- You: Done: 40px, weight 700.") && sentAgain.includes("> Bigger still"), "a reply comes with the thread before it");

  // A region, and an agent that isn't connected.
  const region = talk.startThread(board, { artboard: art, rect: { x: 10, y: 20, width: 300, height: 120 }, layers: [titleId, "not-a-layer"] }, { text: "Too much space here", by: "person", to: [] });
  check(!region.message.to && region.thread.anchor.layers?.join() === titleId && talk.describeAnchor(store.getBoard(board), region.thread.anchor).includes("x 10, y 20, 300×120"), "a region keeps its rect in the artboard's terms and the layers inside it; with no one tagged, it goes to no one");
  store.changeBoard(board, [{ op: "agent", agent: { key: "bridge:gone", kind: "codex", name: "Codex in nowhere", cwd: "/nowhere" }, artboards: [art], at: new Date().toISOString() }], "agent");
  const lost = talk.reply(board, region.thread.id, { text: "Codex, take this one", by: "person", to: ["bridge:gone"] });
  check(!lost.message.to && !lost.message.delivery && threadOf(region.thread.id).messages[1].text === "Codex, take this one", "a comment for an agent that isn't connected is kept on the board, sent to no one");

  // Comments aren't the design: changing (and undoing) the board leaves them be.
  const before = talk.getComments(board).rev;
  const threadCount = talk.getComments(board).threads.length;
  const ch = store.changeBoard(board, [{ op: "set", id: titleId, name: "Headline" }], "studio");
  store.changeBoard(board, ch.inverse, "studio");
  check(talk.getComments(board).rev === before && talk.getComments(board).threads.length === threadCount, "changing and undoing the design leaves the comments as they were");
  talk.remove(board, region.thread.id);
  check(talk.getComments(board).threads.length === threadCount - 1, "deleting a comment deletes its thread");

  // Sending several at once: comments wait on the board (pending) until the person sends them, then
  // each agent gets one message with all of its, not one per comment while it works on the last.
  {
    const msgOf = (id: string) => talk.getComments(board).threads.flatMap((t) => t.messages).find((m) => m.id === id)!;
    const p1 = talk.startThread(board, { layer: titleId }, { text: "Tighten the title", by: "person", to: [], pending: true });
    const p2 = talk.startThread(board, { artboard: art, rect: { x: 0, y: 0, width: 100, height: 50 } }, { text: "Less space up here", by: "person", pending: true });
    const p3 = talk.reply(board, cid, { text: "And make it navy", by: "person", pending: true });
    check(p1.message.pending === true && !p1.message.delivery && !p2.message.to && p3.message.pending === true && !p3.message.delivery, "a pending comment is kept on the board and sent to no one yet");
    check(talk.pendingOf(talk.getComments(board)).map((x) => x.message.id).join() === [p1.message.id, p2.message.id, p3.message.id].join(), "the pending comments are listed in the order they were written");
    const seen = await call("board_comments", { all: true });
    check(!seen.text.includes("Tighten the title") && !seen.text.includes("And make it navy") && seen.text.includes("Make the title bigger"), "agents don't see what the person hasn't sent");
    // The agent answers the thread while the reply waits; the person changes a pending comment.
    talk.reply(board, cid, { text: "Bolder now.", by: AGENT, name: NAME });
    talk.editPending(board, p1.thread.id, p1.message.id, "Tighten the title's letter spacing");
    check(msgOf(p1.message.id).text === "Tighten the title's letter spacing" && msgOf(p1.message.id).pending === true, "a pending comment can be changed before it's sent");
    const r = talk.sendPending(board, [AGENT]);
    const inBatch = talk.getComments(board).threads.flatMap((thread) => thread.messages.filter((m) => m.batch === r.batch).map((message) => ({ thread, message })));
    const said = talk.batchMessageFor(store.getBoard(board), inBatch, AGENT);
    check(r.count === 3 && inBatch.length === 3, "sending them puts all three in one send");
    check(
      said.startsWith(`(From ${appName}) Comments sent to you on board "${b0.name}" (id ${board})`) && said.includes("3 threads to handle") && said.includes(`. Comment ${p1.thread.id}, on the text`) && said.includes(`. Comment ${p2.thread.id}, on a region`) && said.includes(`. Reply on comment ${cid}`) && said.includes("Tighten the title's letter spacing") && said.includes("The thread before it:\n   - The user: Make the title bigger") && said.includes("And make it navy"),
      "it's one numbered list: each comment with where it is, and a reply with the thread before it",
    );
    check(/board_comment \{ board: "[a-z0-9]+", replies: \[\{ comment: "[a-z0-9]+", reply: "…" \}/.test(said), "and it says how to answer them all in one call");
    await talk.deliverBatch(board, r.batch);
    const thread = threadOf(cid);
    const last = thread.messages[thread.messages.length - 1];
    check(last.id === p3.message.id && !last.pending && last.batch === r.batch && last.to?.join() === AGENT && last.delivery?.[AGENT].status === "queued", "a reply that waited goes out after what was said meanwhile");
    check(talk.pendingOf(talk.getComments(board)).length === 0 && msgOf(p2.message.id).delivery?.[AGENT].status === "queued", "nothing is left waiting on the board, and each comment says how its send went");
    check(talk.markBatchSending(board, r.batch, [AGENT]).length === 0, "trying the send again doesn't send what already reached the agent");
    const answered = await call("board_comment", { board, replies: [{ comment: p1.thread.id, reply: "Tightened to -0.02em." }, { comment: p2.thread.id, reply: "Halved the padding." }, { comment: "nope", reply: "?" }] });
    const tp1 = threadOf(p1.thread.id);
    check(answered.json?.answered?.length === 2 && answered.json.failed?.[0]?.comment === "nope" && tp1.messages[1]?.by === AGENT && tp1.messages[1].text === "Tightened to -0.02em.", "board_comment's replies answers several comments in one call");

    // A comment that tags an agent goes to it; the rest go to who the person picked.
    let nothing = "";
    try {
      talk.sendPending(board, [AGENT]);
    } catch (e) {
      nothing = (e as Error).message;
    }
    const lonely = talk.startThread(board, { layer: titleId }, { text: "Who gets this?", by: "person", pending: true });
    let noOne = "";
    try {
      talk.sendPending(board, []);
    } catch (e) {
      noOne = (e as Error).message;
    }
    check(/nothing waiting/.test(nothing) && /Pick/.test(noOne) && msgOf(lonely.message.id).pending === true, "with nothing waiting, or no one to send to, nothing is sent and the comments stay");
    talk.remove(board, lonely.thread.id);
  }
  closeAgentBridge();
  studio.close();
}

// ---------------------------------------------------------------------------------------------
// Fixes from the 0.14 review: copies of components in the wrong place, components that go with
// their artboard, batches that scale, replaced artboards, and pictures CSS points at.
{
  const store = await import("../src/board/store.js");
  const nb = await call("board_create", { name: "Review fixes" });
  const rb = nb.json.id;
  const cards = await call("board_write_html", { board: rb, html: `<div data-name="Parts" style="width:400px;height:300px;background:#fff;position:relative"><div data-name="Card" style="width:200px;height:120px;background:#eee;display:flex"><p style="margin:0">Card</p></div></div>` });
  const partsArt = cards.json.created[0].id;
  const cardId = Object.values(store.getBoard(rb).nodes).find((n) => n.name === "Card")!.id;
  const elsewhere = await call("board_write_html", { board: rb, html: `<div data-name="Screen" style="width:400px;height:600px;background:#fafafa"></div>` });
  const screenArt = elsewhere.json.created[0].id;
  const placed = await call("board_edit", { board: rb, changes: [{ do: "component", id: cardId }, { do: "copy", of: cardId, into: screenArt }] });
  const copy = placed.json.results[1].copy;
  const layers = Object.keys(store.getBoard(rb).nodes).length;
  await call("board_edit", { board: rb, changes: [{ do: "copy", of: cardId, into: cardId }] }, true);
  await call("board_edit", { board: rb, changes: [{ do: "move", id: copy, into: cardId }] }, true);
  check(Object.keys(store.getBoard(rb).nodes).length === layers, "a copy of a component can't go inside that component (it would hold a copy of itself)");
  // Deleting the artboard that holds the component: its copy becomes ordinary layers, not stuck.
  await call("board_edit", { board: rb, changes: [{ do: "delete", ids: [partsArt] }] });
  const after = store.getBoard(rb);
  check(after.nodes[copy] && !after.nodes[copy].instanceOf && !Object.values(after.nodes).some((n) => n.master), "deleting the artboard that holds a component leaves its copies as ordinary layers");
  await call("board_write_html", { board: rb, target: copy, html: "<p>Now it can hold this</p>" });
  // A change that adds layers, then a scale, in one batch.
  const both = await call("board_edit", { board: rb, changes: [{ do: "artboard", name: "Extra", width: 200, height: 200 }, { do: "scale", ids: [screenArt], by: 0.5 }] });
  check(both.json?.results?.[1]?.scaled === 1 && store.getBoard(rb).nodes[screenArt].style.width === "200px", "a scale after a change that adds layers, in the same batch, works");
  // Replacing an artboard keeps it where it was.
  const at = { left: store.getBoard(rb).nodes[screenArt].style.left, top: store.getBoard(rb).nodes[screenArt].style.top };
  const replaced = await call("board_write_html", { board: rb, target: screenArt, position: "replace", html: `<div data-name="Screen 2" style="width:300px;height:500px;background:#000"></div>` });
  const nn = store.getBoard(rb).nodes[replaced.json.created[0].id];
  check(nn.style.left === at.left && nn.style.top === at.top, "an artboard replaced through board_write_html keeps its place");
  // A picture CSS points at, from outside the library, is copied in like an image layer's.
  const outside = path.join(mkdtempSync(path.join(tmpdir(), "outside-")), "pic.png");
  writeFileSync(outside, readFileSync(path.join(out, "welcome.png")));
  const bg = await call("board_write_html", { board: rb, html: `<div data-name="Backdrop" style="width:300px;height:300px;background-image:url(${outside})"></div>` });
  const bgStyle = store.getBoard(rb).nodes[bg.json.created[0].id].style.backgroundImage ?? "";
  check(bgStyle.includes(path.join(".studio", "boards", "assets")) && !bgStyle.includes(outside), "a CSS picture from outside the library is copied into it");
}
// ---------------------------------------------------------------------------------------------
// Grids through the tools: written with shorthands, stored as longhands, described, measured with
// their tracks as drawn, changed one side of a line at a time, and drawn as the CSS says.
{
  const store = await import("../src/board/store.js");
  const gb = (await call("board_create", { name: "Grid tools" })).json.id;
  const w = await call("board_write_html", {
    board: gb,
    html: `<div data-name="Gallery" style="display:grid;grid-template:auto / repeat(3, 1fr);gap:16px;padding:20px;width:600px;background:#fff"><div data-name="Banner" style="grid-area:1 / 1 / 2 / -1;height:60px;background:#111"></div><div data-name="A" style="height:100px;background:#e33"></div><div data-name="B" style="height:100px;background:#3a3"></div><div data-name="C" style="height:100px;background:#33e"></div><div data-name="D" style="grid-column:2 / span 2;height:100px;background:#999"></div></div>`,
  });
  const art = w.json.created[0].id;
  const by = (name: string) => Object.values(store.getBoard(gb).nodes).find((n) => n.name === name)!;
  const gs = store.getBoard(gb).nodes[art].style;
  check(gs.display === "grid" && gs.gridTemplateColumns === "repeat(3, 1fr)" && gs.gridTemplateRows === "auto" && !gs.gridTemplate && by("Banner").style.gridColumn === "1 / -1" && by("Banner").style.gridRow === "1", "board_write_html keeps a grid, its shorthands as longhands");
  check(/grid 3 columns × 1 row · columns repeat\(3, 1fr\) · rows auto · gap 16px/.test(w.json.outline) && /"D" #\w+ fill×100 .*cell column 2 \/ span 2/.test(w.json.outline), `the outline says the grid and each layer's cell:\n${w.json.outline}`);
  const m = await call("board_read", { board: gb, node: art, what: "tree", measure: true });
  const at = (name: string) => new RegExp(`"${name}" #\\w+ \\[([\\d.]+),([\\d.]+) ([\\d.]+)×([\\d.]+)`).exec(m.text)?.slice(1).map(Number) ?? [];
  // 600 wide, 20 padding: 560 inside, two 16px gaps, three 176px columns.
  check(/drawn columns 176 176 176 rows 60 100 100/.test(m.text), `measuring a grid says its tracks as drawn:\n${m.text}`);
  check(at("A").join() === "20,96,176,100" && at("C").join() === "404,96,176,100" && at("D").join() === "212,212,368,100" && at("Banner").join() === "20,20,560,60", `layers are drawn in their cells (${["A", "C", "D", "Banner"].map((n) => `${n} ${at(n).join(",")}`).join("; ")})`);
  await call("board_edit", { board: gb, changes: [{ do: "style", ids: [art], style: { grid: "auto-flow dense 120px / 1fr 2fr" } }, { do: "style", ids: [by("D").id], style: { "grid-column-start": 1 } }, { do: "style", ids: [by("A").id], style: { "place-self": "center", gridRow: 3 } }] });
  const g2 = store.getBoard(gb).nodes[art].style;
  check(g2.gridTemplateColumns === "1fr 2fr" && g2.gridAutoFlow === "row dense" && g2.gridAutoRows === "120px" && !g2.gridTemplateRows && !g2.grid, `board_edit's grid shorthand becomes longhands and resets what it covers (${JSON.stringify(g2)})`);
  check(by("D").style.gridColumn === "1 / span 2" && by("A").style.alignSelf === "center" && by("A").style.justifySelf === "center" && by("A").style.gridRow === "3", `one side of a line changes, keeping the span; place-self and a number line come in as CSS (${by("D").style.gridColumn}, ${by("A").style.gridRow})`);
  const shot = await call("board_screenshot", { board: gb, nodes: [art] });
  check(shot.images.length === 1 && pngSize(shot.images[0]).width >= 600, "a grid artboard draws");
  await call("board_edit", { board: gb, changes: [{ do: "scale", ids: [art], by: 2 }] });
  const g3 = store.getBoard(gb).nodes[art].style;
  check(g3.gap === "32px" && g3.padding === "40px" && g3.gridAutoRows === "240px" && g3.gridTemplateColumns === "1fr 2fr" && g3.width === "1200px", `scale doubles a grid's gaps, padding and px tracks (${JSON.stringify(g3)})`);
}
// A text mask at the very top of its frame (top: 0) gets a real height: a bare 0 inside calc() made
// the whole calc() invalid, so the mask showed nothing.
{
  const got = htmlToNodes(`<div style="position:relative;width:400px;height:120px"><span data-mask style="position:absolute;left:0;top:0;width:400px;font-size:100px;line-height:120px">KILN</span><div style="position:absolute;left:0;top:0;width:400px;height:120px;background:#f60"></div></div>`);
  const board: Board = { ...emptyBoard("m0", "Mask at 0", new Date().toISOString()), nodes: got.nodes };
  board.pages[0].children = got.roots;
  for (const id of got.roots) got.nodes[id].parent = null;
  const out = nodeHtml(board, got.roots[0], {});
  check(/data-mask-scope/.test(out) && !/calc\([^)]*- 0[;)\s]/.test(out) && /calc\(100% - 0px\)/.test(out), "a mask at the top of its frame writes a valid height (calc with 0px, not a bare 0)");
}

// Agents' cursors: each agent's latest move on a board (what it touched, what it was doing), from
// the tools it uses; a look leaves the artboards it wrote to as they were.
{
  const store = await import("../src/board/store.js");
  const made = await call("board_create", { name: "Presence" });
  const pid = made.json.id;
  await call("board_write_html", { board: pid, html: `<div data-name="Screen" style="width:390px;height:400px;background:#fff"><p data-name="Title" style="margin:0">Hi</p></div>` });
  let b = store.getBoard(pid);
  const screen = Object.values(b.nodes).find((n) => n.name === "Screen")!.id;
  const title = Object.values(b.nodes).find((n) => n.type === "text")!.id;
  const me = () => Object.values(store.getBoard(pid).agents ?? {}).find((a) => a.key === AGENT)?.last;
  check(me()?.doing === "write" && me()?.ids.includes(screen), "writing an artboard is the agent's last move, on that artboard");
  await call("board_edit", { board: pid, changes: [{ do: "style", ids: [title], style: { color: "#ff3b30" } }] });
  check(me()?.doing === "edit" && me()?.ids.join() === title, "changing a layer is its last move, on that layer");
  const wrote = store.getBoard(pid).agents?.[AGENT]?.artboards.join();
  await call("board_screenshot", { board: pid, nodes: [title] });
  b = store.getBoard(pid);
  check(me()?.doing === "look" && me()?.ids.join() === title && b.agents?.[AGENT]?.artboards.join() === wrote, "a screenshot is a look at that layer, and doesn't count as writing");
}

// Pictures bigger than the browser draws at once (16,384 px a side on most graphics cards): it starts
// again from the top past that, so they're drawn in pieces and joined.
{
  const { decodePng, encodePng, joinPngs, pixelAt } = await import("../src/util/png.js");
  const { drawLayers, pieces } = await import("../src/board/render.js");

  // Where they're cut: every piece within the limit, meeting on whole pixels, nothing missed or twice.
  const sound = ([[7283, 3, 8000, 200], [7283, 2, 8000, 360], [5000, 1.37, 1500, 200], [9001, 4, 8000, 5000], [6000, 1, 700, 0]] as const).every(([length, scale, most, around]) => {
    const cut = pieces(length, scale, most, around);
    let at = 0;
    return (
      cut.length > 1 &&
      cut.every((p) => {
        const whole = Math.abs(p.from * scale - Math.round(p.from * scale)) < 1e-6;
        const right = whole && Math.round(p.from * scale) + p.skip === at && p.size * scale <= most + 1e-6;
        at += p.keep ?? Math.round(p.size * scale) - p.skip;
        return right;
      }) &&
      at === Math.round(length * scale)
    );
  });
  check(sound && pieces(2000, 3).length === 1, "a picture too big to draw at once is cut on whole pixels, each piece within the limit; a smaller one isn't cut");

  // Joined: pieces cut from one picture, some with see-through pixels and some without, give it back.
  const W = 61;
  const H = 47;
  const rgba = Buffer.alloc(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) rgba.set([(x * 7 + y * 3) % 256, (x * y) % 256, (y * 11) % 256, y < 20 && x < 9 ? 90 : 255], (y * W + x) * 4);
  const part = (x: number, y: number, w: number, h: number) => encodePng({ width: w, height: h, rgba: Buffer.concat(Array.from({ length: h }, (_, r) => rgba.subarray(((y + r) * W + x) * 4, ((y + r) * W + x + w) * 4))) });
  const rows = await joinPngs([[{ png: part(0, 0, W, 25), height: 20 }], [{ png: part(0, 15, W, 32), top: 5 }]]);
  const grid = await joinPngs([
    [{ png: part(0, 0, 40, 25), width: 33, height: 20 }, { png: part(30, 0, 31, 25), left: 3, height: 20 }],
    [{ png: part(0, 15, 40, 32), width: 33, top: 5 }, { png: part(30, 15, 31, 32), left: 3, top: 5 }],
  ]);
  let refused = "";
  await joinPngs([[{ png: part(0, 0, W, 20) }], [{ png: part(0, 20, 40, 27) }]]).catch((e) => (refused = e.message));
  check(decodePng(rows).rgba.equals(rgba) && decodePng(grid).rgba.equals(rgba) && /don't fit/.test(refused), "a picture's pieces join into the picture they were cut from, pixel for pixel, and pieces that don't fit are refused");

  // Words no layer gives a font to: the canvas's own text style (Inter, 16px), in a picture too.
  {
    const words = (style: string) => `<div style="width:220px;height:60px;background:#fff;padding:10px;${style}"><p>Plain words 123</p></div>`;
    const made = htmlToNodes(words("") + words("font-family:Inter, -apple-system, system-ui, sans-serif;font-size:16px;color:#000") + words("font-family:Times"));
    const blank = emptyBoard("plain", "Plain", new Date().toISOString());
    const b = applyOps(blank, [{ op: "add", nodes: made.nodes, ids: made.roots, parent: null, page: blank.pages[0].id }]).board;
    const shots = (await drawLayers(b, made.roots, { scale: 1 })).images;
    const [none, inter, times] = made.roots.map((id) => decodePng(shots[id]).rgba);
    check(none.equals(inter) && !none.equals(times), "words with no font of their own are exported in the canvas's, not the browser's Times");
  }

  // A page 18,000 px long: every 100 px of it its own colour, and round corners (its middle pieces have no alpha, its ends do).
  const colour = (i: number) => [(i * 37) % 256, (i * 91) % 256, (i * 153) % 256];
  const bars = Array.from({ length: 60 }, (_, i) => `<div style="position:absolute;left:0;top:${i * 100}px;width:200px;height:100px;background:rgb(${colour(i)})"></div>`).join("");
  const made = htmlToNodes(`<div data-name="Long" style="position:relative;width:200px;height:6000px;border-radius:40px;overflow:hidden">${bars}</div><div data-name="Glass" style="position:relative;width:300px;height:1500px;background:repeating-linear-gradient(0deg,#ff0000 0 40px,#0000ff 40px 80px)"><div style="position:absolute;left:40px;top:40px;width:220px;height:1420px;backdrop-filter:blur(30px)"></div></div>`);
  let lb: Board = emptyBoard("long", "Long", new Date().toISOString());
  lb = applyOps(lb, [{ op: "add", nodes: made.nodes, ids: made.roots, parent: null, page: lb.pages[0].id }]).board;
  const [long, glass] = made.roots;
  const png = decodePng((await drawLayers(lb, [long], { scale: 3 })).images[long]);
  const wrong = Array.from({ length: 60 }, (_, i) => i).filter((i) => [5, 150, 295].some((y) => pixelAt(png, 300, i * 300 + y).some((v, k) => v !== [...colour(i), 255][k])));
  check(png.width === 600 && png.height === 18000 && !wrong.length && pixelAt(png, 0, 0)[3] === 0 && pixelAt(png, 599, 17999)[3] === 0, `a page 18,000 px long is exported whole, not starting again from the top (${png.width}×${png.height}, ${wrong.length ? `wrong from ${wrong[0] * 300} px` : "every part in its place"})`);
  const jpeg = (await drawLayers(lb, [long], { scale: 3, format: "jpeg", transparent: false })).images[long];
  const jpegFile = path.join(mkdtempSync(path.join(tmpdir(), "board-long-")), "long.jpg");
  writeFileSync(jpegFile, jpeg);
  const { measureImage } = await import("../src/util/imageops.js");
  const size = await measureImage(jpegFile);
  check(jpeg[0] === 0xff && jpeg[1] === 0xd8 && size.width === 600 && size.height === 18000, `so is its JPEG (${size.width}×${size.height})`);
  // Frosted glass over a cut: no line where the pieces meet.
  const one = decodePng((await drawLayers(lb, [glass], { scale: 1, maxSide: 1e6 })).images[glass]);
  const cut = decodePng((await drawLayers(lb, [glass], { scale: 1, maxSide: 900 })).images[glass]);
  let most = 0;
  for (let i = 0; i < one.rgba.length; i++) most = Math.max(most, Math.abs(one.rgba[i] - (cut.rgba[i] ?? 0)));
  check(one.height === 1500 && cut.height === 1500 && most <= 8, `glass that crosses a cut looks as it does in one piece (at most ${most} of 255 apart)`);
}

// A website brought onto a board: a page served here with the awkward parts in it, read at 1200
// wide, and checked layer by layer and against the page itself.
{
  const http = await import("node:http");
  const { existsSync, readdirSync } = await import("node:fs");
  const { encodePng } = await import("../src/util/png.js");
  const { importWebsite, privateHost, websiteUrl } = await import("../src/board/web-import.js");
  const { drawLayers } = await import("../src/board/render.js");
  const { newPage } = await import("../src/render/browser.js");
  const store = await import("../src/board/store.js");
  const supp = "/System/Library/Fonts/Supplemental";
  const fontFile = path.join(supp, readdirSync(supp).find((f) => /^Courier New\.ttf$|^Andale Mono\.ttf$/.test(f)) ?? readdirSync(supp).find((f) => f.endsWith(".ttf"))!);
  const rgba = Buffer.alloc(64 * 64 * 4);
  for (let i = 0; i < rgba.length; i += 4) rgba.set([42, 157, 143, 255], i);
  const png = encodePng({ width: 64, height: 64, rgba });
  // Another port on this Mac, as a site in development has (a storage stand-in): a signed link to an
  // upload with no extension, sent as octet-stream.
  const other = http.createServer((q, r) => {
    if (!/^\/bucket\/upload-7f3a\?X-Amz-Algorithm=AWS4-HMAC-SHA256&.*X-Amz-Signature=/.test(q.url ?? "") || q.headers.origin) return r.writeHead(403), r.end("signature");
    r.writeHead(200, { "Content-Type": "application/octet-stream" });
    r.end(png);
  });
  await new Promise<void>((done) => other.listen(0, "127.0.0.1", done));
  const otherPort = (other.address() as import("node:net").AddressInfo).port;
  const page = `<!doctype html><html><head><title>Fixture shop</title><meta name="viewport" content="width=device-width, initial-scale=1"><style>
    @font-face { font-family: "Fixture Sans"; src: url(/font.ttf) format("truetype"); font-weight: 400; }
    body { margin: 0; font-family: "Fixture Sans", sans-serif; color: #222; background: #fafaf7; }
    .top { position: fixed; top: 0; left: 0; right: 0; height: 56px; background: #111; color: #fff; display: flex; align-items: center; padding: 0 24px; z-index: 5; }
    .skip { position: absolute; top: -100px; left: 0; }
    .hero { margin-top: 56px; min-height: 420px; display: flex; flex-direction: column; justify-content: center; padding: 0 48px; background: linear-gradient(135deg, #ffd6a5, #fdffb6); }
    .hero h1 { font-size: 48px; margin: 0; }
    .cards { display: grid; grid-template-columns: repeat(3, 1fr); gap: 20px; padding: 40px 48px; }
    .card { background: #fff; border-radius: 16px; box-shadow: 0 4px 20px rgba(0,0,0,.08); padding: 20px; }
    .card::before { content: "★"; color: #e76f51; }
    .pic { height: 140px; background: url(/pic.png) center / cover; border-radius: 10px; }
    .c { fill: #2a9d8f; }
    .hidden { display: none; }
    .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
    .reveal { opacity: 0; transform: translateY(20px); font-size: 20px; padding: 0 48px; }
  </style></head><body>
    <a class="skip" href="#main">Skip to content</a>
    <header class="top"><span>Fixture</span></header>
    <section class="hero"><h1>Hello from the fixture</h1><p>Words <b>bold</b> and <a href="/about">a link</a>.</p></section>
    <div class="cards">
      <div class="card"><div class="pic"></div><h3>One</h3><img src="/pic.png" width="40" height="40" alt="Logo"></div>
      <div class="card"><h3>Two</h3><svg viewBox="0 0 10 10" width="24" height="24"><circle class="c" cx="5" cy="5" r="4"/></svg></div>
      <div class="card"><h3>Three</h3><canvas width="60" height="30"></canvas></div>
    </div>
    <p class="hidden">Never shown</p><span class="sr">Screen reader only</span><p class="reveal">Revealed later</p>
    <img src="http://127.0.0.1:${otherPort}/bucket/upload-7f3a?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Credential=K%2F20261128%2Fauto%2Fs3%2Faws4_request&X-Amz-Expires=900&X-Amz-SignedHeaders=host&X-Amz-Signature=0f1e2d" alt="Stored upload" width="10" height="10">
    <script>const c = document.querySelector("canvas").getContext("2d"); c.fillStyle = "#e63946"; c.fillRect(0, 0, 60, 30);</script>
  </body></html>`;
  // A page that tells a story as it's scrolled: a pinned section with a tall runway, words that fade
  // in when scrolled to and out again when scrolled back, a cookie banner, line breaks.
  const story = `<!doctype html><html><head><title>Story</title><style>
    body { margin: 0; font-family: sans-serif; }
    .intro { height: 1000px; background: #eee; }
    .runway { height: 2700px; }
    .stick { position: sticky; top: 0; height: 600px; background: #264653; color: #fff; }
    .after { height: 400px; background: #e9c46a; padding-top: 100px; }
    .fade { opacity: 0; transition: opacity .3s; font-size: 30px; }
    .fade.on { opacity: 1; }
    .cookie { position: fixed; bottom: 0; left: 0; right: 0; background: #fff; padding: 16px; }
    .reveal::after { content: ""; display: block; height: 100vh; }
  </style></head><body>
    <div class="intro"><h1>Story<br>time</h1><div style="display:contents"><div style="display:contents"><span>Deep contents</span></div></div></div>
    <section class="runway"><div class="stick"><p class="fade">Shown in the pinned part</p></div></section>
    <div class="after"><p class="fade">Shown when scrolled to</p></div>
    <div style="padding: 20px 40px 60px"><a href="#" style="display:inline-flex;padding:20px;background:#0a0e27;color:#fff">Create a free account</a></div>
    <div style="margin-top:-150px;padding-top:160px;background:#fff">The next section, pulled up over the button</div>
    <section style="height:1400px"><div style="position:sticky;top:0;height:300px;background:#0a0a1f"><div style="width:min(600px, calc(100% - 100px));margin-inline:auto;position:relative;height:100%"><h2 style="position:absolute;left:0;top:20px;margin:0;color:#fff">Send your way</h2></div></div></section>
    <div class="reveal" style="position:relative;display:flow-root"><div style="position:relative;z-index:2;height:200px;background:#fff">The last section</div><footer style="position:sticky;top:0;margin-top:-900px;height:300px;background:#00000f;color:#fff">Footer links</footer></div>
    <div class="cookie">We use cookies to improve your experience. <button>Accept</button> <button>Reject</button></div>
    <script>
      const io = new IntersectionObserver((es) => es.forEach((e) => e.target.classList.toggle("on", e.isIntersecting)));
      document.querySelectorAll(".fade").forEach((f) => io.observe(f));
    </script>
  </body></html>`;
  // A dashboard in a dark theme: boxes with heights of their own (a tab bar whose tabs stretch to
  // fill it, 32px buttons round one line of words, a segmented control), and empty fields showing
  // placeholders in their own colour, type and opacity.
  const dash = `<!doctype html><html><head><title>Dash</title><style>
    *{box-sizing:border-box} body{margin:0;background:#0b0d10;color:#e6e8eb;font:14px/20px Helvetica, Arial, sans-serif}
    .header{display:flex;align-items:center;justify-content:space-between;height:56px;padding:0 20px;border-bottom:1px solid #1f2328}
    .hbtn{height:32px;padding:0 12px;border:1px solid #2a2f36;border-radius:8px;background:#15181c;color:#e6e8eb;font:inherit;transition:all .3s}
    .tabs{display:flex;height:40px;border-bottom:1px solid #1f2328;padding:0 20px;gap:4px}
    .tab{display:flex;align-items:center;padding:0 12px;color:#8b949e} .tab.active{color:#fff;box-shadow:inset 0 -2px 0 #fff}
    .row{display:flex;gap:12px;align-items:center;padding:16px 20px}
    .btn{height:32px;padding:0 14px;border-radius:6px;border:0;background:#2f81f7;color:#fff;font:500 13px Helvetica, Arial, sans-serif;transition:all .2s}
    .seg{display:inline-flex;border:1px solid #2a2f36;border-radius:8px;padding:2px;height:32px}
    .seg button{border:0;background:transparent;color:#8b949e;padding:0 10px;border-radius:6px;font:inherit} .seg button.on{background:#2a2f36;color:#fff}
    input{height:36px;width:220px;padding:0 12px;border-radius:8px;border:1px solid #2a2f36;background:#0f1216;color:#fff;font:14px Helvetica, Arial, sans-serif}
    .search::placeholder{color:#6e7681;font-style:italic} .faded::placeholder{color:currentColor;opacity:.4}
    .grid{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;padding:0 20px} .card{height:120px;border:1px solid #1f2328;border-radius:10px;padding:16px;background:#111418}
  </style></head><body>
    <div class="header"><div>Pier</div><button class="hbtn">Deploy</button></div>
    <div class="tabs"><div class="tab active">Overview</div><div class="tab">Deployments</div><div class="tab">Logs</div></div>
    <div class="row"><button class="btn">New project</button><div class="seg"><button class="on">Day</button><button>Week</button></div><input class="search" placeholder="Files starting with…"><input class="faded" placeholder="Faded hint"></div>
    <div class="grid"><div class="card">Card one</div><div class="card">Card two</div><div class="card">Card three</div></div>
  </body></html>`;
  // Behind a sign-in (a session cookie, or a token header), and a dialog a script opens late.
  const signedIn = (q: import("node:http").IncomingMessage) => /(^|;\s*)session=s3cret(;|$)/.test(q.headers.cookie ?? "") || q.headers["x-token"] === "t0ken";
  const inside = `<!doctype html><html><head><title>Inside</title></head><body style="margin:0;font:16px sans-serif"><h1>Your projects</h1><img src="/private/pic.png" alt="Private picture" width="20" height="20"></body></html>`;
  const late = `<!doctype html><html><head><title>Late</title><style>.dialog{position:fixed;inset:100px;background:#fff;box-shadow:0 10px 40px #0004;padding:24px;transition:opacity .4s;opacity:0}.dialog.in{opacity:1}</style></head><body style="margin:0;background:#ddd;font:16px sans-serif"><p>Page</p>
    <script>setTimeout(() => { const d = document.createElement("div"); d.className = "dialog"; d.textContent = "Rename the project"; document.body.appendChild(d); requestAnimationFrame(() => requestAnimationFrame(() => d.classList.add("in"))); }, 2500);</script></body></html>`;
  const site = http.createServer((q, r) => {
    if (q.url === "/dash") return r.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }), r.end(dash);
    if (q.url === "/late") return r.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }), r.end(late);
    if (q.url?.startsWith("/private")) {
      if (!signedIn(q)) return r.writeHead(401, { "Content-Type": "text/plain" }), r.end("sign in");
      if (q.url === "/private/pic.png") return r.writeHead(200, { "Content-Type": "image/png" }), r.end(png);
      return r.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }), r.end(inside);
    }
    if (q.url === "/story") return r.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }), r.end(story);
    if (q.url === "/pic.png") return r.writeHead(200, { "Content-Type": "image/png" }), r.end(png);
    if (q.url === "/font.ttf") return r.writeHead(200, { "Content-Type": "font/ttf" }), r.end(readFileSync(fontFile));
    r.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    r.end(page);
  });
  await new Promise<void>((done) => site.listen(0, "127.0.0.1", done));
  const siteUrl = `http://127.0.0.1:${(site.address() as import("node:net").AddressInfo).port}/`;

  check(websiteUrl("example.com/pricing").href === "https://example.com/pricing" && privateHost("192.168.1.4") && privateHost("localhost") && !privateHost("example.com"), "a typed address becomes https, and this Mac's network is told apart from the web");
  let refused = "";
  try {
    websiteUrl("file:///etc/passwd");
  } catch (e) {
    refused = (e as Error).message;
  }
  check(/Only web pages/.test(refused), "only web pages can be brought in, never files");
  {
    const { mayReach } = await import("../src/board/web-import.js");
    const reach = (page: string, u: string) => mayReach(new URL(page), new URL(u));
    check(!reach("https://example.com/", "http://127.0.0.1:5432/") && !reach("https://example.com/", "http://localhost:3000/x.png") && !reach("https://example.com/", "http://192.168.1.4/") && reach("https://example.com/", "https://cdn.example.net/a.png"), "a site on the web never reaches this Mac or its network");
    check(reach("http://127.0.0.1:27900/", "http://127.0.0.1:27802/b/k?X-Amz-Signature=1") && reach("http://localhost:3000/", "http://127.0.0.1:9000/") && reach("http://192.168.1.4:3000/", "http://192.168.1.4:9000/") && !reach("http://192.168.1.4:3000/", "http://127.0.0.1:9000/") && !reach("http://192.168.1.4:3000/", "http://192.168.1.5/"), "a site on this Mac reaches this Mac's other ports; one on the network reaches only its own host");
  }

  const shop = store.createBoard("Shop", "studio");
  const steps: number[] = [];
  const r = await importWebsite(shop.id, { url: siteUrl, width: 1200 }, "studio", (f) => steps.push(f));
  const b = store.getBoard(r.board);
  const nodes = Object.values(b.nodes);
  const textOf = (t: string) => nodes.find((n) => n.type === "text" && plainOf(n.text).includes(t));
  const plainOf = (t?: string) => (t ?? "").replace(/<[^>]+>/g, "");
  const root = b.nodes[r.artboard];
  check(r.board === shop.id && root && !root.parent && root.style.width === "1200px" && root.name === "Fixture shop" && steps.at(-1) === 1, "a website lands on the board as one artboard, as wide as it was read and named after the page");
  check(textOf("Hello from the fixture")?.style.fontSize === "48px", "its words come in as text layers with their type");
  const grid = nodes.find((n) => n.style.display === "grid");
  check(Boolean(grid) && grid!.style.columnGap === "20px" && nodes.filter((n) => n.parent === grid!.id).length === 3, "its layout comes too: the cards' grid, its gap and its three cards");
  check(Boolean(textOf("★")), "a ::before with words in it becomes a layer");
  const header = nodes.find((n) => n.type === "text" && plainOf(n.text) === "Fixture");
  const bar = header && b.nodes[header.parent!];
  check(bar?.style.position === "absolute" && bar.style.top === "0px", "a fixed header sits where it shows, at the top");
  check(!textOf("Skip to content") && !textOf("Never shown") && !textOf("Screen reader only"), "what isn't drawn (a skip link off the page, display:none, screen-reader-only words) stays behind");
  const reveal = textOf("Revealed later");
  check(Boolean(reveal) && reveal!.style.opacity !== "0", "words waiting for a scroll animation come in shown");
  const lib = path.resolve(out);
  const pics = nodes.filter((n) => n.type === "image");
  const logo = pics.find((n) => n.name?.includes("Logo"));
  check(Boolean(logo?.src?.startsWith(lib)) && existsSync(logo!.src!), "a picture is copied into the library");
  const bg = nodes.find((n) => /url\(/.test(n.style.backgroundImage ?? ""));
  check(Boolean(bg) && bg!.style.backgroundImage!.includes(lib), "a CSS background picture is copied too");
  const vec = nodes.find((n) => n.type === "svg" || n.type === "vector");
  check(Boolean(vec) && /42, 157, 143|2a9d8f/i.test(JSON.stringify(vec)), "an SVG keeps the colours its stylesheet gave it");
  check(pics.some((n) => n.src?.startsWith(lib) && n.style.width === "60px" && n.style.height === "30px"), "a <canvas> comes in as a picture of itself");
  check((b.fonts ?? []).some((f) => f.family === "Fixture Sans" && existsSync(f.src) && f.src.startsWith(lib)), "the page's own font is copied and carried by the board");
  const upload = pics.find((n) => n.name?.includes("Stored upload"));
  check(Boolean(upload?.src?.startsWith(lib)) && upload!.src!.endsWith(".png") && existsSync(upload!.src!) && !r.warnings.some((w) => /couldn't be copied/.test(w)), `a signed link to an upload on another port of this Mac (no extension, octet-stream) is copied, and known for a PNG (${upload?.src})`);
  // Drawn back out, it looks like the page.
  const drawn = await drawLayers(b, [r.artboard], { scale: 1 });
  const p = await newPage();
  await p.setViewport({ width: 1200, height: 900 });
  await p.goto(siteUrl, { waitUntil: "networkidle0" });
  const real = Buffer.from(await p.screenshot({ fullPage: true, type: "png" }));
  const diff = await p.evaluate(async (a: string, c: string) => {
    const load = (src: string) => new Promise<HTMLImageElement>((ok) => { const i = new Image(); i.onload = () => ok(i); i.src = src; });
    const [x, y] = await Promise.all([load(a), load(c)]);
    const w = Math.min(x.width, y.width), h = Math.min(x.height, y.height);
    const px = (img: HTMLImageElement) => { const cv = document.createElement("canvas"); cv.width = w; cv.height = h; const g = cv.getContext("2d")!; g.drawImage(img, 0, 0); return g.getImageData(0, 0, w, h).data; };
    const pa = px(x), pb = px(y);
    let sum = 0;
    for (let i = 0; i < pa.length; i += 4) sum += (Math.abs(pa[i] - pb[i]) + Math.abs(pa[i + 1] - pb[i + 1]) + Math.abs(pa[i + 2] - pb[i + 2])) / 3;
    return { mean: sum / (w * h), sizes: [x.width, x.height, y.width, y.height] };
  }, `data:image/png;base64,${real.toString("base64")}`, `data:image/png;base64,${drawn.images[r.artboard].toString("base64")}`);
  await p.close();
  check(diff.mean < 6 && Math.abs(diff.sizes[1] - diff.sizes[3]) <= 2, `drawn back out, it matches the page (mean difference ${diff.mean.toFixed(2)} of 255, heights ${diff.sizes[1]} and ${diff.sizes[3]})`);
  // Scroll animations: seen as a visitor sees them when scrolled to, without the room they scroll through.
  {
    const sr = await importWebsite(null, { url: `${siteUrl}story`, width: 1200 }, "studio");
    const sb = store.getBoard(sr.board);
    const sn = Object.values(sb.nodes);
    const words = (t: string) => sn.find((n) => n.type === "text" && plainOf(n.text).includes(t));
    const sroot = sb.nodes[sr.artboard];
    check(/Story<br>time/.test(words("Story")?.text ?? ""), `a line break in a heading stays a line break (${words("Story")?.text})`);
    check(Boolean(words("Deep contents")) && !sn.some((n) => /#contents/.test(n.text ?? "")), "an element inside nested display:contents boxes comes in, and nothing of the boxes themselves");
    check(Boolean(words("Shown in the pinned part")) && Number(words("Shown in the pinned part")!.style.opacity ?? 1) > 0.9, "words that fade in inside a pinned section come in shown");
    check(Boolean(words("Shown when scrolled to")) && Number(words("Shown when scrolled to")!.style.opacity ?? 1) > 0.9, "words that fade in when scrolled to, and out when scrolled back, come in shown");
    const tall = parseFloat(sroot.style.minHeight ?? sroot.style.height ?? "0");
    check(tall > 2700 && tall < 3400, `pinned sections keep their own height, not the room they scroll through (${tall}px; the page is 6400)`);
    check(!words("We use cookies") && sr.warnings.some((w) => /cookie/.test(w)), "a cookie banner is left out, and that's said");
    const cta = words("Create a free account");
    // Lifted: the layer itself, its frame, or the button inside its words (a link kept as styled text).
    const lifted = (n?: { style: Record<string, string>; parent?: string | null; text?: string }) => n?.style.position === "relative" || /position:\s*relative/.test(n?.text ?? "") || (n?.parent ? sb.nodes[n.parent]?.style.position === "relative" : false);
    check(lifted(cta), "a button a later section is pulled up over (negative margin, white background) stays on top, as in the page");
    const send = words("Send your way");
    const holder = send?.parent ? sb.nodes[send.parent] : undefined;
    const even = holder && ((holder.style.marginLeft === "auto" && holder.style.marginRight === "auto") || (parseFloat(holder.style.marginLeft ?? "0") > 0 && holder.style.marginLeft === holder.style.marginRight));
    check(even, `a centred box in a pinned section stays centred (margins ${holder?.style.marginLeft} ${holder?.style.marginRight})`);
    check(Boolean(words("Footer links")) && Boolean(words("The last section")), "a footer revealed from under the last section comes in whole, after it (and its scroll room doesn't)");
  }
  // Heights of their own and placeholders, as the page draws them; a sign-in; a dialog opened late.
  {
    const dr = await importWebsite(null, { url: `${siteUrl}dash`, width: 1200, fullPage: false }, "studio");
    const db = store.getBoard(dr.board);
    const dn = Object.values(db.nodes);
    const layer = (t: string) => dn.find((n) => n.type === "text" && plainOf(n.text) === t);
    const holder = (t: string) => db.nodes[layer(t)?.parent ?? ""];
    const tab = holder("Overview");
    check(tab?.style.minHeight === "39px" && /inset/.test(tab.style.boxShadow ?? ""), `a tab stretched to fill its 40px bar keeps its height, so its underline sits at the bar's foot (${tab?.style.minHeight})`);
    const btn = layer("New project");
    check(btn?.style.paddingTop === "8.5px" && btn.style.paddingBottom === "8.5px" && !btn.style.minHeight, `a 32px button round one line of words keeps its height as padding, its words centred (${btn?.style.paddingTop} ${btn?.style.paddingBottom})`);
    check(Boolean(layer("Day")?.style.paddingTop) && layer("Day")!.style.paddingTop === layer("Week")!.style.paddingTop, `a segmented control's buttons keep their height (${layer("Day")?.style.paddingTop})`);
    const search = holder("Files starting with…"), faded = holder("Faded hint");
    check(search?.style.color === "#6e7681" && search.style.fontStyle === "italic" && !search.style.webkitTextFillColor, `a placeholder comes in in its own colour and type, not the field's (${search?.style.color} ${search?.style.fontStyle} ${search?.style.webkitTextFillColor})`);
    check(faded?.style.color === "rgba(255, 255, 255, 0.4)", `a placeholder's opacity comes in with its colour (${faded?.style.color})`);
    const drawn2 = await drawLayers(db, [dr.artboard], { scale: 1 });
    const p2 = await newPage();
    await p2.setViewport({ width: 1200, height: 900 });
    await p2.goto(`${siteUrl}dash`, { waitUntil: "networkidle0" });
    const real2 = Buffer.from(await p2.screenshot({ type: "png" }));
    const diff2 = await p2.evaluate(async (a: string, c: string) => {
      const load = (src: string) => new Promise<HTMLImageElement>((ok) => { const i = new Image(); i.onload = () => ok(i); i.src = src; });
      const [x, y] = await Promise.all([load(a), load(c)]);
      const w = Math.min(x.width, y.width), h = Math.min(x.height, y.height);
      const px = (img: HTMLImageElement) => { const cv = document.createElement("canvas"); cv.width = w; cv.height = h; const g = cv.getContext("2d")!; g.drawImage(img, 0, 0); return g.getImageData(0, 0, w, h).data; };
      const pa = px(x), pb = px(y);
      let sum = 0;
      for (let i = 0; i < pa.length; i += 4) sum += (Math.abs(pa[i] - pb[i]) + Math.abs(pa[i + 1] - pb[i + 1]) + Math.abs(pa[i + 2] - pb[i + 2])) / 3;
      return sum / (w * h);
    }, `data:image/png;base64,${real2.toString("base64")}`, `data:image/png;base64,${drawn2.images[dr.artboard].toString("base64")}`);
    await p2.close();
    check(diff2 < 1.5, `drawn back out, the dashboard matches the page (mean difference ${diff2.toFixed(2)} of 255)`);

    let shut = "";
    try {
      await importWebsite(null, { url: `${siteUrl}private` }, "studio");
    } catch (e) {
      shut = (e as Error).message;
    }
    check(/401/.test(shut) && /sign-in/.test(shut), `a page behind a sign-in says so (${shut})`);
    const ir = await importWebsite(null, { url: `${siteUrl}private`, cookies: "session=s3cret; theme=dark", fullPage: false }, "studio");
    const ib = store.getBoard(ir.board);
    const ipic = Object.values(ib.nodes).find((n) => n.type === "image");
    check(Object.values(ib.nodes).some((n) => plainOf(n.text) === "Your projects") && Boolean(ipic?.src?.startsWith(lib)), "with its session cookie it comes in, its pictures copied with the cookie too");
    check(!JSON.stringify(ib).includes("s3cret"), "the cookie isn't kept on the board");
    const hr = await importWebsite(null, { url: `${siteUrl}private`, headers: { "X-Token": "t0ken" }, fullPage: false }, "studio");
    check(Object.values(store.getBoard(hr.board).nodes).some((n) => plainOf(n.text) === "Your projects"), "or with a header for its own origin");

    const lr = await importWebsite(null, { url: `${siteUrl}late`, waitFor: ".dialog.in", fullPage: false }, "studio");
    const dialog = Object.values(store.getBoard(lr.board).nodes).find((n) => plainOf(n.text) === "Rename the project");
    check(Boolean(dialog) && Number((dialog!.parent ? store.getBoard(lr.board).nodes[dialog!.parent].style.opacity : undefined) ?? dialog!.style.opacity ?? 1) > 0.95, "waitFor reads a dialog a script opens late, once it's shown and finished fading in");
    const boards = store.listBoards().length;
    let never = "";
    try {
      await importWebsite(null, { url: `${siteUrl}late`, waitFor: "#never-there" }, "studio");
    } catch (e) {
      never = (e as Error).message;
    }
    check(/never showed/.test(never) && store.listBoards().length === boards, `waiting for something that never shows brings nothing in, and says so (${never})`);
    let garbled = "";
    try {
      await importWebsite(null, { url: `${siteUrl}late`, waitFor: "div[[" }, "studio");
    } catch (e) {
      garbled = (e as Error).message;
    }
    check(/isn't a CSS selector/.test(garbled), `a waitFor that isn't a selector says so (${garbled.slice(0, 80)})`);
  }
  // Agents bring sites in too, onto a new board named after it.
  const viaAgent = await call("board_import_website", { url: siteUrl, width: 390, fullPage: false });
  const made = viaAgent.json && store.getBoard(viaAgent.json.board);
  check(made?.name === "Fixture shop" && made.nodes[viaAgent.json.artboard]?.style.width === "390px", `board_import_website makes a board named after the site, read at the width asked for (${made?.name}, ${made?.nodes[viaAgent.json.artboard]?.style.width})`);
  const undo = store.changeBoard(shop.id, [{ op: "delete", ids: [r.artboard] }], "studio");
  check(!store.getBoard(shop.id).nodes[r.artboard] && undo.inverse.length > 0, "the imported artboard is an ordinary one: it deletes and undoes like any");
  site.close();
  other.close();
}

// Shaders through the tools: added and changed, own code compiled with errors by line, saved as the
// board's preset, written as HTML, read back, and pictured at its time.
{
  const { decodePng, pixelAt } = await import("../src/util/png.js");
  const sb = (await call("board_create", { name: "Shader tools" })).json.id;
  const art = (await call("board_write_html", { board: sb, html: `<div data-name="Hero" style="width:400px;height:300px;position:relative;background:#111"></div>` })).json.created[0].id;
  const added = await call("board_edit", { board: sb, changes: [{ do: "token", name: "--brand", value: "#2f7dff" }, { do: "shader", preset: "mesh-gradient", into: art, x: 0, y: 0, width: 400, height: 300, params: { color1: "var(--brand)", warp: 5, nope: 1 }, time: 4 }] });
  const r = added.json.results[1];
  check(r?.shader && r.params.warp === 2 && r.params.color1 === "var(--brand)" && r.warnings?.some((w: string) => /nope/.test(w)), `board_edit adds a shader layer, its params made safe and what was left out said (${JSON.stringify(r)})`);
  const tree = await call("board_read", { board: sb, node: art });
  check(/shader "mesh-gradient" \(preset\), params color1=var\(--brand\) warp=2, still at 4s/.test(tree.text), "board_read describes it");
  const broken = await call("board_edit", { board: sb, changes: [{ do: "shader", id: r.shader, code: "uniform float uGlow; // @param 0..1 = 0.5\nvoid main() {\n  gl_FragColor = vec4(vec3(uGlow) * missing, 1.0);\n}" }] });
  const br = broken.json.results[0];
  check(br.errors?.some((e: string) => /^line 3: .*missing/.test(e)) && /fix/.test(br.fix), `its own code that doesn't compile comes back with errors by line (${JSON.stringify(br.errors)})`);
  const fixed = await call("board_edit", { board: sb, changes: [{ do: "shader", id: r.shader, code: "uniform float uGlow; // @param 0..1 = 0.5\nuniform vec3 uTint; // @color = #ff3b30\nvoid main() {\n  gl_FragColor = vec4(uTint * (0.5 + uGlow), 1.0);\n}", params: { glow: 0.5 }, savePreset: "Red Glow" }] });
  check(!fixed.json.results[0].errors && fixed.json.results[0].preset === "red-glow", "fixed, it compiles, and is saved as the board's own preset");
  const listed = await call("board_read", { board: sb, what: "shaders" });
  check(/- red-glow: .*glow 0\.\.1/.test(listed.text) && /- halftone: .*spacing 4\.\.40 \(11 px\)/.test(listed.text), "board_read lists the presets, the board's own too, with their params");
  const shot = await call("board_screenshot", { board: sb, nodes: [art] });
  const mid = pixelAt(decodePng(shot.images[0]), 200, 150);
  check(mid[0] > 240 && mid[1] > 40 && mid[1] < 80 && mid[2] < 70, `board_screenshot draws the shader (${mid})`);
  const viaHtml = await call("board_write_html", {
    board: sb,
    target: art,
    html: `<canvas data-shader="custom" data-name="Bad" style="position:absolute;left:0;top:0;width:100px;height:100px"><script type="x-shader/x-fragment">void main() {\n  gl_FragColor = vec4(huh);\n}</script></canvas><div data-shader="waves" data-params='{"layers":40,"far":"red;x"}' style="position:absolute;left:100px;top:0;width:100px;height:100px"></div>`,
  });
  check(viaHtml.json.shaderErrors?.layers?.[0]?.name === "Bad" && /^line 2: .*huh/.test(viaHtml.json.shaderErrors.layers[0].errors[0]), `board_write_html compiles an agent's shader code and says what's wrong, by line (${JSON.stringify(viaHtml.json.shaderErrors)})`);
  check(viaHtml.json.warnings?.some((w: string) => /"far" was left out/.test(w)), "and makes its params safe, saying what it left out");
  const html = await call("board_read", { board: sb, node: art, what: "html" });
  check(/data-shader="waves" data-params="\{&quot;layers&quot;:10\}"/.test(html.text) && /data-shader="red-glow"/.test(html.text), "board_read html writes shaders as data-shader with their params");
  const del = await call("board_edit", { board: sb, changes: [{ do: "shader", deletePreset: "red-glow" }] });
  const after = await call("board_screenshot", { board: sb, nodes: [art] });
  const still = pixelAt(decodePng(after.images[0]), 200, 150);
  check(del.json.results[0].layersKeepItsCode?.includes(r.shader) && still[0] > 240 && still[1] < 80, "a board's preset removed, the layers using it keep its code and draw the same");
  const refused = await call("board_edit", { board: sb, changes: [{ do: "shader", preset: "lava-lamp" }] }, true);
  check(/There's no shader preset "lava-lamp"\. Built in: mesh-gradient/.test(refused.text), "an unknown preset is refused, with the ones there are");

  // A frame there given a shader fill: drawn behind what it holds, and taken away again.
  const card = (await call("board_write_html", { board: sb, html: `<div data-name="Card" style="width:200px;height:120px;padding:20px;background:#000"><div data-name="Chip" style="width:40px;height:40px;background:#00ff00"></div><p data-name="Words" style="margin:0;color:#fff">Over the shader</p></div>` })).json.created[0].id;
  const given = await call("board_edit", { board: sb, changes: [{ do: "shader", id: card, code: "void main() { gl_FragColor = vec4(1.0, 0.0, 0.0, 1.0); }" }] });
  const cardShot = decodePng((await call("board_screenshot", { board: sb, nodes: [card] })).images[0]);
  const behind = pixelAt(cardShot, 150, 100);
  const chip = pixelAt(cardShot, 40, 40);
  check(given.json.results[0].shader === card && behind[0] > 240 && behind[1] < 40 && chip[1] > 240 && chip[0] < 40, `board_edit gives a frame a shader fill, drawn behind its layers (shader ${behind.slice(0, 3)}, layer over it ${chip.slice(0, 3)})`);
  const cardTree = await call("board_read", { board: sb, node: card });
  check(/frame "Card"[^\n]*shader of its own code/.test(cardTree.text) && /"Chip"/.test(cardTree.text), "board_read says the frame has a shader, and still holds its layers");
  const gone = await call("board_edit", { board: sb, changes: [{ do: "shader", id: card, remove: true }] });
  const shot2 = decodePng((await call("board_screenshot", { board: sb, nodes: [card] })).images[0]);
  check(gone.json.results[0].removedShader === card && pixelAt(shot2, 150, 100)[0] < 20, "remove takes the shader away, the frame's own fill shows again");
  const cardHtml = (await call("board_read", { board: sb, node: card, what: "html" })).text;
  const wordsId = /data-id="([^"]+)" data-name="Words"/.exec(cardHtml)?.[1] ?? `none in ${cardHtml.slice(0, 200)}`;
  const notFrame = await call("board_edit", { board: sb, changes: [{ do: "shader", id: wordsId, preset: "aurora" }] }, true);
  check(/Only frames take a shader fill/.test(notFrame.text) || /Only frames take a shader fill/.test(JSON.stringify(notFrame.json ?? {})), `a shader on something that isn't a frame is refused (${notFrame.text.slice(0, 120)})`);

  // Optical & layer effects (Liquid Glass, Pattern refraction, Warp, Bloom, etc.): HTML round-trip,
  // undo/redo, board_edit, board_read catalog, and headless Chrome rendering.
  const fxBoard = (await call("board_create", { name: "Effects tools" })).json.id;
  const fxArt = (
    await call("board_write_html", {
      board: fxBoard,
      html: `<div data-name="Glass Stage" style="width:400px;height:300px;position:relative;background:linear-gradient(90deg,#1d4ed8 50%,#ec4899 50%)">
        <div data-name="Lens" data-glass='{"refraction":95,"depth":80,"dispersion":75,"frost":0,"lightAngle":-60,"lightIntensity":85}' style="position:absolute;left:100px;top:50px;width:200px;height:200px;border-radius:100px;background:rgba(255,255,255,0.16);overflow:hidden"></div>
      </div>`,
    })
  ).json.created[0].id;
  const fxHtml = (await call("board_read", { board: fxBoard, node: fxArt, what: "html" })).text;
  check(/data-effects=/.test(fxHtml) && /refraction/.test(fxHtml), "board_read html preserves effects on frames");
  const fxTree = (await call("board_read", { board: fxBoard, node: fxArt })).text;
  check(/glass/.test(fxTree), "board_read tree mentions optical effects on the layer");
  const lensId = /data-id="([^"]+)" data-name="Lens"/.exec(fxHtml)?.[1] ?? "";
  const fxUpdated = await call("board_edit", {
    board: fxBoard,
    changes: [{ do: "effects", id: lensId, effects: [{ type: "glass", refraction: 80, dispersion: 50, frost: 8 }, { type: "bloom", intensity: 70, radius: 14 }] }],
  });
  check(fxUpdated.json.results?.[0]?.count === 2 && fxUpdated.json.results?.[0]?.types?.join(",") === "glass,bloom", `board_edit sets optical & layer effects (${JSON.stringify(fxUpdated.json.results?.[0])})`);
  check(/- glass \[behind/.test(listed.text) && /- pattern-refraction \[behind/.test(listed.text), "board_read shaders also lists the 16 optical & layer effects");
  const fxShot = await call("board_screenshot", { board: fxBoard, nodes: [fxArt] });
  const fxPng = decodePng(fxShot.images[0]);
  const fxPx = pixelAt(fxPng, 200, 150);
  check(fxPng.width === 400 && fxPng.height === 300 && fxPx[3] === 255, `board_screenshot renders a Liquid Glass frame cleanly (${fxPng.width}x${fxPng.height}, center ${fxPx.slice(0, 3)})`);
  const fxRemoved = await call("board_edit", { board: fxBoard, changes: [{ do: "effects", id: lensId, remove: true }] });
  check(fxRemoved.json.results?.[0]?.removedEffects === lensId, "board_edit removes effects cleanly");

  // Glass in the shape of words and vectors, as agents ask for it.
  const shaped = (
    await call("board_write_html", {
      board: fxBoard,
      html: `<div data-name="Shaped" style="width:600px;height:300px;position:relative;background:repeating-linear-gradient(90deg,#1d4ed8 0 20px,#f97316 20px 40px)">
        <h1 data-name="Zero" data-glass style="position:absolute;left:20px;top:20px;white-space:nowrap;font:800 240px/1 Inter;color:#fff">0</h1>
        <svg data-name="Ring" data-glass='{"shape":"letters"}' style="position:absolute;left:320px;top:40px;width:220px;height:220px" viewBox="0 0 100 100"><path fill="#fff" fill-rule="evenodd" d="M50 0A50 50 0 1 1 49.900 0ZM50 30A20 20 0 1 0 50.100 30Z"/></svg>
        <p data-name="Pane" data-glass='{"shape":"box"}' style="position:absolute;left:220px;top:250px;font:600 16px Inter">Boxed</p>
        <p data-name="Plain" style="position:absolute;left:220px;top:20px;font:600 16px Inter">Later</p>
        <p data-name="Chip" data-glass style="position:absolute;left:220px;top:60px;padding:8px;background:rgba(255,255,255,.2);font:600 16px Inter">Chip</p>
      </div>`,
    })
  ).json.created[0].id;
  const { getBoard: boardNow } = await import("../src/board/store.js");
  const layers = () => boardNow(fxBoard).nodes;
  const named = (name: string) => Object.values(layers()).find((n) => n.name === name)!;
  const shapeOf = (name: string) => named(name).effects?.find((e) => e.type === "glass")?.shape;
  check(shapeOf("Zero") === "letters" && shapeOf("Pane") === undefined && shapeOf("Chip") === undefined && named("Ring").effects?.length === 1 && shapeOf("Ring") === undefined, "glass on bare words is the words; on a chip, or when asked for a box, it's the box; a vector needs no setting");
  await call("board_edit", { board: fxBoard, changes: [{ do: "effects", id: named("Plain").id, add: { type: "glass" } }] });
  check(shapeOf("Plain") === "letters", "board_edit's glass on bare words is the words too");
  const ringShot = decodePng((await call("board_screenshot", { board: fxBoard, nodes: [shaped] })).images[0]);
  const bareId = (await call("board_write_html", { board: fxBoard, html: `<div data-name="Bare" style="width:600px;height:300px;background:repeating-linear-gradient(90deg,#1d4ed8 0 20px,#f97316 20px 40px)"></div>` })).json.created[0].id;
  const bareShot = decodePng((await call("board_screenshot", { board: fxBoard, nodes: [bareId] })).images[0]);
  const changed = (x: number, y: number) => Math.max(...[0, 1, 2].map((i) => Math.abs(pixelAt(ringShot, x, y)[i] - pixelAt(bareShot, x, y)[i])));
  check(changed(430, 150) < 40 && changed(324, 44) < 40 && changed(430, 62) > 8, `a ring's glass leaves its hole and its corners alone (${changed(430, 150)}, ${changed(324, 44)}, ${changed(430, 62)})`);
}

// The design guide: the skills come with the app, the library they cite from Glassine's server.
{
  const index = await call("board_design_guide", {});
  check(/- website-design: /.test(index.text) && /- designer: /.test(index.text) && /- product-illustration: /.test(index.text) && /"air\/frames\/0020\.jpg"/.test(index.text), "board_design_guide with no path lists the three skills and how to reach the library");
  // What Glassine can do: with the index, or alone, and everything it names is there to use.
  const can = (await call("board_design_guide", { path: "glassine" })).text;
  check(index.text.includes(can.trim()) && /Liquid Glass/.test(can) && can.length < 5000, `the index carries the list of what Glassine can do (${can.length} characters)`);
  const { EFFECT_DEFS } = await import("../src/board/effects.js");
  const { SHADER_PRESETS } = await import("../src/board/shaders.js");
  const missing = EFFECT_DEFS.map((d) => d.type).filter((t) => !can.includes(t === "glass" ? "data-glass" : t));
  const counted = can.includes(`**${EFFECT_DEFS.length - 1} more effects**`) && can.includes(`${SHADER_PRESETS.length} presets`);
  check(!missing.length && counted, `it names every effect and counts the shaders right (${missing.join(", ") || "all"})`);
  const editDoes = (await client.listTools()).tools.find((t) => t.name === "board_edit")!;
  const dos = JSON.stringify(editDoes.inputSchema);
  const said = [...can.matchAll(/do: "(\w+)"/g)].map((m) => m[1]);
  const tools = new Set((await client.listTools()).tools.map((t) => t.name));
  const toolsSaid = [...can.matchAll(/board_\w+/g)].map((m) => m[0]);
  check(said.length > 8 && said.every((d) => dos.includes(`"${d}"`)) && toolsSaid.every((t) => tools.has(t)), `every change and tool it names exists (${[...said.filter((d) => !dos.includes(`"${d}"`)), ...toolsSaid.filter((t) => !tools.has(t))].join(", ") || "all"})`);
  const skill = await call("board_design_guide", { path: "website-design" });
  check(/^---\nname: website-design/.test(skill.text) && !/AskUserQuestion|Agentman|Desktop\/skills/.test(skill.text), "a skill reads by its name, Glassine's edition (no questions for the person, nothing of this Mac's own setup)");
  const colour = await call("board_design_guide", { path: "references/colour.md" });
  const old = await call("board_design_guide", { path: "~/Desktop/skills/designer/references/tells.md" });
  check(/^# /m.test(colour.text) && /colour|color/i.test(colour.text.slice(0, 400)) && /tells|generated/i.test(old.text.slice(0, 600)), "a reference reads by the link a skill gives it, or by the path of the person's own skills folder");
  const folder = await call("board_design_guide", { path: "designer/references/styles" });
  check(/designer\/references\/styles\/glass\.md/.test(folder.text), "a folder of the guide lists its files");
  const long = await call("board_design_guide", { path: "product-illustration/references/motion.md" });
  const second = await call("board_design_guide", { path: "product-illustration/references/motion.md", part: 2 });
  check(/^\(product-illustration\/references\/motion\.md: part 1 of \d+\. Read on with board_design_guide \{ path: "product-illustration\/references\/motion\.md", part: 2 \}\.\)/.test(long.text) && /part 2 of/.test(second.text) && long.text.length <= 61_000, "a long reference comes in parts of about 15,000 tokens");
  const frame = await call("board_design_guide", { path: "air/frames/0020.jpg", maxEdge: 300 });
  const { imageSize } = await import("../src/util/image.js");
  writeFileSync(path.join(out, "design-seen.jpg"), frame.images[0] ?? Buffer.alloc(0));
  const seen = frame.images[0] ? await imageSize(path.join(out, "design-seen.jpg")) : null;
  check(seen?.width === 300 && Math.abs(seen.height - 187.5) <= 1 && designHits.includes("library/styles/sites/air/frames/0020.jpg") && /design-cache/.test(frame.text), `a frame of a site's scroll is fetched from Glassine's server and shown as small as asked (${seen?.width}×${seen?.height})`);
  const hits = designHits.length;
  await call("board_design_guide", { path: "air/frames/0020.jpg" });
  check(designHits.length === hits, "the second time, it comes from this computer");
  const screen2x = await call("board_design_guide", { path: "stripe-com s03" });
  const sheet = await call("board_design_guide", { path: "air" });
  const study = await call("board_design_guide", { path: "stripe-com/illustrations.md" });
  check(
    screen2x.images.length === 1 && designHits.includes("library/mockups/sites/stripe-com/screens/s03.jpg") && sheet.images.length === 1 && designHits.includes("library/styles/sites/air/frames-sheet.jpg") && /The study of Stripe's illustrations/.test(study.text),
    "a 2x screen by its citation (stripe-com s03), a site's frames by its name, and a page's study, looked for among the style sites and then the illustration pages",
  );
  const nothing = await call("board_design_guide", { path: "nowhere/frames/0001.jpg" }, true);
  const climb = await call("board_design_guide", { path: "designer/../../../etc/passwd" }, true);
  check(/has nothing at "nowhere\/frames\/0001\.jpg"/.test(nothing.text) && /isn't a path in the design guide/.test(climb.text), "what the library hasn't got says so, and nothing outside the guide can be read");
}

// Components via MCP: board_components (list + details), overview summary, <component> placement
// in board_write_html, board_edit copy/swap by name with overrides, replace repointing, and hints.
{
  const store = await import("../src/board/store.js");
  const { BOARD_INSTRUCTIONS } = await import("../src/board/mcp.js");
  check(
    BOARD_INSTRUCTIONS.length < 4096 && BOARD_INSTRUCTIONS.indexOf("board_components") > 0 && BOARD_INSTRUCTIONS.indexOf("board_components") < 1200,
    `BOARD_INSTRUCTIONS fits under Claude Code's 4096-char cut (${BOARD_INSTRUCTIONS.length} chars) with board_components near the top`,
  );

  const cb = (await call("board_create", { name: "Components MCP" })).json.id;
  const emptyList = await call("board_components", { board: cb });
  check(/No components on this board yet/.test(emptyList.text), "board_components on an empty board explains how to create and place components");

  // Author a Button component set (2 variants) and a multi-slot Card component (with hidden Badge).
  const kit = await call("board_write_html", {
    board: cb,
    html: `<div data-name="Kit" style="width:900px;height:fit-content;padding:24px;display:flex;flex-direction:column;gap:20px;background:#fff">
      <div data-component-set data-name="Button" style="display:flex;gap:12px;padding:12px">
        <div data-component data-name="Kind=Primary" style="display:flex;padding:10px 18px;border-radius:8px;background:#111111"><span data-name="Label" style="color:#ffffff;font-size:14px">Save</span></div>
        <div data-component data-name="Kind=Ghost" style="display:flex;padding:10px 18px;border-radius:8px;border:1px solid #cccccc;background:transparent"><span data-name="Label" style="color:#111111;font-size:14px">Cancel</span></div>
      </div>
      <div data-component data-name="Card" style="width:280px;padding:16px;border-radius:12px;background:#f4f4f5;display:flex;flex-direction:column;gap:6px">
        <span data-name="Badge" style="display:none;font-size:11px;color:#e11d48">NEW</span>
        <h3 data-name="Title" style="margin:0;font-size:16px;color:#111111">Metric</h3>
        <p data-name="Body" style="margin:0;font-size:13px;color:#555555">Summary</p>
      </div>
    </div>`,
  });
  check(kit.json.created?.length === 1, "created a kit artboard with a Button component set and Card component");
  // Hide Badge on Card component so we can test unhiding it via <set hidden="false"> on a copy.
  const kitBoard0 = store.getBoard(cb);
  const cardCompId = Object.values(kitBoard0.nodes).find((n) => n.name === "Card" && n.isComponent)!.id;
  const badgeId = Object.values(kitBoard0.nodes).find((n) => n.parent === cardCompId && n.name === "Badge");
  // Ensure Badge exists and is hidden on the Card component (htmlToNodes skips display:none, so add a hidden layer).
  if (!badgeId) {
    const addedBadge = await call("board_write_html", {
      board: cb,
      target: cardCompId,
      index: 0,
      html: `<span data-name="Badge" style="font-size:11px;color:#e11d48">NEW</span>`,
    });
    await call("board_edit", { board: cb, changes: [{ do: "visibility", ids: [addedBadge.json.created[0].id], hidden: true }] });
  }

  // board_read overview surfaces componentCount & component names.
  const ov = await call("board_read", { board: cb, what: "overview" });
  check(
    ov.json.componentCount === 2 && /Button \(Kind\)/.test(ov.json.components) && /Card/.test(ov.json.components),
    `board_read overview summarizes existing components (${ov.json.components})`,
  );

  // board_components lists all components with variants, slots, and placement syntax.
  const listed = await call("board_components", { board: cb });
  check(
    /2 components/.test(listed.text) && /Button · .*Kind: Primary\|Ghost/.test(listed.text) && /Card · .*set Badge, Title, Body/.test(listed.text),
    "board_components lists components with sizes, variants, slots, and copy counts",
  );

  // board_components with component + case-insensitive variant inspects one in full with layer ids.
  const details = await call("board_components", { board: cb, component: "button", variant: { kind: "ghost" } });
  check(
    /Button #[a-z0-9]+: a component with 2 variants/.test(details.text) &&
      /The layers of Kind=Ghost/.test(details.text) &&
      /Label/.test(details.text) &&
      /Kind=Primary/.test(details.text),
    "board_components { component, variant } shows full details, slots, layer ids, and other variants",
  );

  // Place copies directly in board_write_html with <component> and <set> overrides!
  const screen = await call("board_write_html", {
    board: cb,
    html: `<div data-name="Screen" style="width:600px;height:fit-content;padding:24px;display:flex;flex-direction:column;gap:12px;background:#ffffff">
      <component name="Button" variant="Kind=Ghost" style="margin-top:4px">Skip</component>
      <component name="Card"><set name="Title">Revenue</set><set name="Body">Up 14%</set><set name="Badge" hidden="false">PRO</set></component>
    </div>`,
  });
  const screenId = screen.json.created[0].id;
  const bAfterPlace = store.getBoard(cb);
  const screenKids = bAfterPlace.nodes[screenId].children ?? [];
  const btnCopy = bAfterPlace.nodes[screenKids[0]];
  const cardCopy = bAfterPlace.nodes[screenKids[1]];
  const btnCopyLabel = bAfterPlace.nodes[btnCopy.children![0]];
  const cardCopyTitle = cardCopy.children!.map((id) => bAfterPlace.nodes[id]).find((n) => n.name === "Title")!;
  const cardCopyBadge = cardCopy.children!.map((id) => bAfterPlace.nodes[id]).find((n) => n.name === "Badge")!;
  check(
    Boolean(btnCopy.instanceOf) &&
      btnCopyLabel.text === "Skip" &&
      btnCopyLabel.overrides?.includes("text") &&
      Boolean(cardCopy.instanceOf) &&
      cardCopyTitle.text === "Revenue" &&
      !cardCopyBadge.hidden &&
      cardCopyBadge.text === "PRO",
    "board_write_html <component> places real linked copies with variant selection, <set> text overrides, and unhiding hidden slots",
  );

  // Editing the main Card component propagates to its copy while keeping the copy's overridden Title!
  await call("board_edit", { board: cb, changes: [{ do: "style", ids: [cardCompId], style: { borderRadius: "20px" } }] });
  const bAfterEdit = store.getBoard(cb);
  const cardCopyAfter = bAfterEdit.nodes[cardCopy.id];
  const cardTitleAfter = cardCopyAfter.children!.map((id) => bAfterEdit.nodes[id]).find((n) => n.name === "Title")!;
  check(
    cardCopyAfter.style.borderRadius === "20px" && cardTitleAfter.text === "Revenue",
    "editing a component propagates to copies placed via <component> while preserving their overrides",
  );

  // board_edit { do: "copy" } works by component NAME + variant + `set` overrides, and swap works by name/variant!
  const copiedByName = await call("board_edit", {
    board: cb,
    changes: [{ do: "copy", of: "Button", variant: { Kind: "Primary" }, into: screenId, set: { Label: "Deploy" } }],
  });
  const copy2Id = copiedByName.json.results[0].copy;
  const bAfterCopy2 = store.getBoard(cb);
  const copy2Label = bAfterCopy2.nodes[bAfterCopy2.nodes[copy2Id].children![0]];
  check(
    Boolean(bAfterCopy2.nodes[copy2Id]?.instanceOf) && copy2Label.text === "Deploy",
    "board_edit copy accepts component name, variant, and per-copy `set` overrides in one step",
  );
  const swapped = await call("board_edit", {
    board: cb,
    changes: [{ do: "swap", id: copy2Id, variant: { kind: "ghost" } }],
  });
  const bAfterSwap = store.getBoard(cb);
  const copy2AfterSwap = bAfterSwap.nodes[copy2Id];
  check(
    Boolean(swapped.json.results[0].to) &&
      copy2AfterSwap.style.background === "transparent" &&
      bAfterSwap.nodes[copy2AfterSwap.children![0]].text === "Deploy",
    "board_edit swap switches variants case-insensitively while preserving overrides",
  );

  // Replacing a component via board_write_html keeps existing copies linked and preserves overrides!
  const cardHtml = (await call("board_read", { board: cb, node: cardCompId, what: "html" })).text;
  const updatedCardHtml = cardHtml.replace("padding:16px", "padding:24px");
  await call("board_write_html", { board: cb, target: cardCompId, position: "replace", html: updatedCardHtml });
  const bAfterRepoint = store.getBoard(cb);
  const newCardComp = Object.values(bAfterRepoint.nodes).find((n) => n.name === "Card" && n.isComponent)!;
  const repointedCopy = bAfterRepoint.nodes[cardCopy.id];
  const repointedTitle = repointedCopy.children!.map((id) => bAfterRepoint.nodes[id]).find((n) => n.name === "Title")!;
  check(
    repointedCopy.instanceOf === newCardComp.id && repointedCopy.style.padding === "24px" && repointedTitle.text === "Revenue",
    "replacing a component via board_write_html repoints existing copies to the new component with overrides intact",
  );

  // Writing a raw frame or button named "Button" when a Button component exists produces a component reuse hint,
  // and writing 3 structurally identical frames hints to make them a component!
  const hinted = await call("board_write_html", {
    board: cb,
    target: screenId,
    html: `<div data-name="Button" style="display:flex;padding:10px 16px;background:#222"><span style="color:#fff">Duplicate</span></div>`,
  });
  check(
    hinted.json.hints?.some((h: string) => /Button/.test(h)),
    `board_write_html hints when an agent rebuilds an existing component from scratch (${JSON.stringify(hinted.json.hints)})`,
  );
  const repeated = await call("board_write_html", {
    board: cb,
    target: screenId,
    html: `<div data-name="StatRow" style="display:flex;gap:8px">` +
      ["A", "B", "C"].map((k) => `<div data-name="StatTile" style="display:flex;flex-direction:column;padding:12px;background:#f4f4f5"><b>${k}</b><span>100</span></div>`).join("") +
      `</div>`,
  });
  check(
    repeated.json.hints?.some((h: string) => /StatTile/.test(h) && /3 times/.test(h)),
    `board_write_html hints to make a component when 3 identical frames are written (${JSON.stringify(repeated.json.hints)})`,
  );

  // --- Structured Prototype Interactions (Levels 1 & 2, no arbitrary JS) ---
  const core = await import("../src/board/core.js");
  const ixWarnings: string[] = [];
  check(
    core.isSafeInteractionUrl("https://example.com/pricing") &&
      core.isSafeInteractionUrl("http://localhost:3000") &&
      core.isSafeInteractionUrl("mailto:hi@example.com") &&
      !core.isSafeInteractionUrl("javascript:alert(1)") &&
      !core.isSafeInteractionUrl("data:text/html,<script>alert(1)</script>") &&
      !core.isSafeInteractionUrl("//evil.example"),
    "isSafeInteractionUrl allows http/https/mailto and rejects javascript:, data:, and protocol-relative URLs",
  );

  const cleanedIx = core.cleanInteractions(
    [
      { trigger: "click", action: "navigate", target: "scr2", transition: "slide-left", duration: 9999 },
      { trigger: "enter", action: "overlay", target: "mod1", delay: 50000, backdrop: 2.5 },
      { trigger: "click", action: "url", url: "javascript:alert(1)" },
      { trigger: "click", action: "url", url: "https://glassine.app" },
      { trigger: "hover", action: "variant", variant: { State: "Hover" } },
    ],
    ixWarnings,
  );
  check(
    cleanedIx?.length === 4 &&
      cleanedIx[0].duration === 2000 &&
      cleanedIx[1].delay === 30000 &&
      cleanedIx[1].backdrop === 1 &&
      cleanedIx[2].url === "https://glassine.app" &&
      cleanedIx[3].revert === true &&
      ixWarnings.some((w) => /unsafe/i.test(w)),
    "cleanInteractions clamps ranges, sets revert default, and rejects unsafe URLs",
  );
  check(
    core.reverseTransition("slide-left") === "slide-right" &&
      core.reverseTransition("push-right") === "push-left" &&
      core.reverseTransition("slide-up") === "slide-down" &&
      core.reverseTransition("dissolve") === "dissolve",
    "reverseTransition reverses directional transitions and preserves dissolve",
  );

  // HTML round-trip with data-id remapping for data-link and data-interactions.
  const importedIx = core.htmlToNodes(
    `<div data-id="home" data-name="Home" style="width:390px;height:844px">` +
      `<div data-name="CTA" data-link="pricing" style="padding:12px">Go</div>` +
      `<div data-name="Back" data-link="back" style="padding:8px">Back</div>` +
      `<div data-name="Bad" data-link="javascript:void(0)" style="padding:8px">Bad</div>` +
      `<div data-name="Ext" data-link="https://example.com" style="padding:8px">Ext</div>` +
      `<div data-name="ToggleBtn" data-interactions='[{"trigger":"click","action":"toggle","target":"panel","mode":"toggle"}]'>Toggle</div>` +
      `<div data-id="panel" data-name="Panel">Body</div>` +
      `</div>` +
      `<div data-id="pricing" data-name="Pricing" style="width:390px;height:844px">Plans</div>`,
  );
  const byNm = (nm: string) => Object.values(importedIx.nodes).find((n) => n.name === nm)!;
  check(
    byNm("CTA").interactions?.[0]?.action === "navigate" &&
      byNm("CTA").interactions?.[0]?.target === byNm("Pricing").id &&
      byNm("Back").interactions?.[0]?.action === "back" &&
      !byNm("Bad").interactions?.length &&
      byNm("Ext").interactions?.[0]?.action === "url" &&
      byNm("ToggleBtn").interactions?.[0]?.target === byNm("Panel").id,
    "htmlToNodes parses data-link / data-interactions, remaps internal targets, and strips unsafe URLs",
  );

  // Undo/redo, cloneTree remapping, component propagation remapping, and override isolation.
  let pb = store.createBoard("Proto Core Test", "studio");
  const p0 = pb.pages[0].id;
  const accHtml = core.addHtmlOps(
    `<div data-component data-name="Accordion" style="display:flex;flex-direction:column;width:300px">` +
      `<div data-name="Header" style="padding:12px">Title</div>` +
      `<div data-name="Body" style="padding:12px">Details</div>` +
      `</div>`,
    null,
    { page: p0 },
  );
  pb = core.applyOps(pb, accHtml.ops).board;
  const accId = accHtml.roots[0];
  const accHeader = pb.nodes[accId].children![0];
  const accBody = pb.nodes[accId].children![1];
  const inst = core.instanceTree(pb, accId, null);
  pb = core.applyOps(pb, [{ op: "add", nodes: inst.nodes, ids: [inst.id], parent: null, page: p0 }]).board;
  const instHeader = pb.nodes[inst.id].children![0];
  const instBody = pb.nodes[inst.id].children![1];

  // Propagate interaction added on master Header → copy Header targets copy Body!
  const propOps = core.expandOps(pb, [
    { op: "set", id: accHeader, interactions: [{ id: "ix1", trigger: "click", action: "toggle", target: accBody, mode: "toggle" }] },
  ]);
  const applied = core.applyOps(pb, propOps);
  pb = applied.board;
  check(
    pb.nodes[accHeader].interactions?.[0]?.target === accBody &&
      pb.nodes[instHeader].interactions?.[0]?.target === instBody,
    "component propagation remaps internal interaction target ids to each copy's own layers",
  );
  check(
    core.treeText(pb, accId).includes("on click → toggle Body"),
    "treeText summarizes active interactions clearly for agents",
  );

  // Undo clears propagated interactions cleanly.
  const undone = core.applyOps(pb, applied.inverse).board;
  check(!undone.nodes[accHeader].interactions && !undone.nodes[instHeader].interactions, "undo restores previous interactions cleanly");

  // Override interactions on copy isolates it from further master updates.
  const ovOps = core.expandOps(pb, [
    { op: "set", id: instHeader, interactions: [{ id: "ix_ov", trigger: "click", action: "back" }] },
  ]);
  pb = core.applyOps(pb, ovOps).board;
  pb = core.applyOps(
    pb,
    core.expandOps(pb, [{ op: "set", id: accHeader, interactions: [{ id: "ix2", trigger: "hover", action: "toggle", target: accBody, mode: "show" }] }]),
  ).board;
  check(
    pb.nodes[instHeader].interactions?.[0]?.action === "back" && pb.nodes[instHeader].overrides?.includes("interactions"),
    "overriding interactions on a copy prevents subsequent component updates from overwriting it",
  );

  // cloneTree remaps internal targets inside cloned subtree.
  const cloned = core.cloneTree(pb, accId, null);
  const cHeader = cloned.nodes[cloned.id].children![0];
  const cBody = cloned.nodes[cloned.id].children![1];
  check(cloned.nodes[cHeader].interactions?.[0]?.target === cBody, "cloneTree remaps internal interaction target ids");

  // MCP stdio board_edit { do: "interact" } including name-based target resolution & unsafe URL rejection.
  const pBoard = (await call("board_create", { name: "Proto MCP Test" })).json.id;
  const pHome = (await call("board_write_html", {
    board: pBoard,
    html: `<div data-name="Home" style="width:390px;height:844px"><div data-name="GoBtn" style="padding:12px">Pricing</div></div>`,
  })).json.created[0].id;
  const pPricing = (await call("board_write_html", {
    board: pBoard,
    html: `<div data-name="Pricing" style="width:390px;height:844px;left:460px;top:0">Plans</div>`,
  })).json.created[0].id;
  const goBtnId = store.getBoard(pBoard).nodes[pHome].children![0];
  const addedIx = await call("board_edit", {
    board: pBoard,
    changes: [{ do: "interact", id: goBtnId, interaction: { trigger: "click", action: "navigate", target: "Pricing", transition: "slide-left", duration: 280 } }],
  });
  const ixId = addedIx.json.results[0].ids[0];
  const savedBtn = store.getBoard(pBoard).nodes[goBtnId];
  check(
    savedBtn.interactions?.length === 1 &&
      savedBtn.interactions[0].target === pPricing &&
      savedBtn.interactions[0].transition === "slide-left",
    "MCP board_edit interact resolves target screen by unique name and persists transition",
  );
  // HTML export contains data-interactions round-trippable attribute.
  const btnHtml = core.nodeHtml(store.getBoard(pBoard), goBtnId, { ids: true });
  check(btnHtml.includes("data-interactions="), "nodeHtml serializes data-interactions attribute");

  // Reject unsafe javascript: URL via MCP interact.
  const badIx = await call(
    "board_edit",
    { board: pBoard, changes: [{ do: "interact", id: goBtnId, interactions: [{ trigger: "click", action: "url", url: "javascript:alert(1)" }] }] },
    true,
  );
  check(/unsafe/i.test(badIx.text), `MCP board_edit interact rejects javascript: URLs (${badIx.text.slice(0, 80)})`);

  // Remove by id.
  await call("board_edit", { board: pBoard, changes: [{ do: "interact", id: goBtnId, removeId: ixId }] });
  check(!store.getBoard(pBoard).nodes[goBtnId].interactions?.length, "MCP board_edit interact removeId removes interaction");

  // --- Shared Design Systems (Libraries): publish, default auto-enable, MCP reuse, safe updates & undo ---
  const dsId = (await call("board_create", { name: "Acme Design System" })).json.id;
  await call("board_edit", {
    board: dsId,
    changes: [
      { do: "token", name: "--brand", value: "#2563eb" },
      { do: "token", name: "--surface", value: "#0f172a" },
      { do: "token", name: "--unused-lib", value: "#94a3b8" },
    ],
  });
  await call("board_write_html", {
    board: dsId,
    html: `<div data-name="Primitives" style="width:720px;height:fit-content;padding:24px;display:flex;gap:16px;background:var(--surface)">
      <div data-component-set data-name="AcmeButton" style="display:flex;gap:12px;padding:12px">
        <div data-component data-name="Kind=Primary" style="display:flex;padding:10px 18px;border-radius:8px;background:var(--brand)"><span data-name="Label" style="color:#ffffff;font-size:14px">Action</span></div>
        <div data-component data-name="Kind=Ghost" style="display:flex;padding:10px 18px;border-radius:8px;border:1px solid var(--brand);background:transparent"><span data-name="Label" style="color:var(--brand);font-size:14px">Action</span></div>
      </div>
    </div>`,
  });
  const pubRes = await call("board_edit", {
    board: dsId,
    changes: [{ do: "library", action: "publish", scope: "personal", isDefault: true }],
  });
  check(
    pubRes.json.results[0]?.version === 1 &&
      pubRes.json.results[0]?.isDefault === true &&
      pubRes.json.results[0]?.components === 1 &&
      store.summarizeBoard(store.getBoard(dsId)).isLibrary === true,
    "publishing a board as a default Design System marks it as a library with v1 snapshot",
  );

  // Creating a new board automatically enables the default Design System!
  const projCreated = await call("board_create", { name: "Marketing Site" });
  const projId = projCreated.json.id;
  const proj0 = store.getBoard(projId);
  check(
    projCreated.json.libraries?.includes("Acme Design System") &&
      proj0.libraries?.some((l) => l.id === dsId && l.version === 1) &&
      proj0.tokens.some((t) => t.name === "--brand" && t.value === "#2563eb" && t.libraryId === dsId),
    "creating a new board automatically enables the default Design System and its theme tokens",
  );

  // board_components exposes Design System components; board_write_html places them with <component> + overrides.
  const dsComps = await call("board_components", { board: projId });
  check(
    /AcmeButton/.test(dsComps.text) && /Acme Design System/.test(dsComps.text),
    "board_components lists components from enabled Design Systems",
  );
  const heroRes = await call("board_write_html", {
    board: projId,
    html: `<div data-name="Hero" style="width:600px;height:fit-content;padding:24px;display:flex;flex-direction:column;gap:12px;background:var(--surface)">
      <component name="AcmeButton" variant="Kind=Primary">Start free</component>
    </div>`,
  });
  const proj1 = store.getBoard(projId);
  const heroId = heroRes.json.created[0].id;
  const libBtnCopyId = proj1.nodes[heroId].children![0];
  const libBtnCopy = proj1.nodes[libBtnCopyId];
  const libBtnLabel = proj1.nodes[libBtnCopy.children![0]];
  check(
    Boolean(libBtnCopy.instanceOf?.startsWith(`lib:${dsId}:`)) &&
      libBtnLabel.text === "Start free" &&
      Boolean(proj1.libraryNodes?.[libBtnCopy.instanceOf!]),
    "board_write_html places linked Design System components, caches shadow definitions, and keeps overrides",
  );

  // Swapping variants on a placed Design System copy works cleanly via MCP board_edit swap.
  await call("board_edit", { board: projId, changes: [{ do: "swap", id: libBtnCopyId, variant: { Kind: "Ghost" } }] });
  const projSwapped = store.getBoard(projId);
  check(
    projSwapped.nodes[libBtnCopyId].style.background === "transparent" &&
      projSwapped.nodes[projSwapped.nodes[libBtnCopyId].children![0]].text === "Start free",
    "swapping variants on a Design System copy updates styles while keeping custom text",
  );

  // Edit the Design System (change brand color + ghost border radius + add a child dot) and publish v2!
  const dsBoard1 = store.getBoard(dsId);
  const ghostMaster = Object.values(dsBoard1.nodes).find((n) => n.isComponent && n.name.includes("Ghost"))!;
  await call("board_edit", {
    board: dsId,
    changes: [
      { do: "token", name: "--brand", value: "#e11d48" },
      { do: "style", ids: [ghostMaster.id], style: { borderRadius: "999px" } },
    ],
  });
  await call("board_write_html", {
    board: dsId,
    target: ghostMaster.id,
    html: `<div data-name="Dot" style="width:6px;height:6px;border-radius:999px;background:var(--brand)"></div>`,
  });
  const pub2 = await call("board_edit", { board: dsId, changes: [{ do: "library", action: "publish" }] });
  check(pub2.json.results[0]?.version === 2, "publishing edits bumps Design System to v2");

  // Consumer board detects update in overview, applies it safely keeping "Start free", and supports 1-step undo!
  const ovBeforeUpd = await call("board_read", { board: projId, what: "overview" });
  check(
    ovBeforeUpd.json.libraryUpdates?.some((u: any) => u.id === dsId && u.from === 1 && u.to === 2),
    "board_read overview surfaces available Design System updates",
  );
  const preUpdBoard = store.getBoard(projId);
  const { resolveLibraryPackage } = await import("../src/board/libraries.js");
  const pkgV2 = (await resolveLibraryPackage(dsId))!;
  const updOps = core.applyLibraryUpdateOps(preUpdBoard, pkgV2);
  const updApplied = core.applyOps(preUpdBoard, updOps);
  const updBtn = updApplied.board.nodes[libBtnCopyId];
  const updKids = (updBtn.children ?? []).map((id) => updApplied.board.nodes[id]);
  const updUndone = core.applyOps(updApplied.board, updApplied.inverse).board;
  check(
    updApplied.board.tokens.find((t) => t.name === "--brand")?.value === "#e11d48" &&
      updBtn.style.borderRadius === "999px" &&
      updKids.some((k) => k.name === "Label" && k.text === "Start free") &&
      updKids.some((k) => k.name === "Dot") &&
      updUndone.tokens.find((t) => t.name === "--brand")?.value === "#2563eb" &&
      updUndone.nodes[libBtnCopyId].style.borderRadius === "8px",
    "applying a Design System update refreshes colors, styles, and new child layers while keeping custom text and undoing cleanly in one step",
  );

  // Older cloud servers without Design Systems fields must never wipe local library metadata or token provenance.
  const dsBeforeSync = store.getBoard(dsId);
  const olderDsDoc = { ...dsBeforeSync, library: undefined };
  const mergedDs = store.writeSyncedBoard(olderDsDoc, { preserveLocalLibraries: true });
  const projBeforeSync = store.getBoard(projId);
  const olderProjDoc = {
    ...projBeforeSync,
    libraries: undefined,
    libraryNodes: undefined,
    tokens: projBeforeSync.tokens.map(({ libraryId: _l, ...rest }) => rest),
  };
  const mergedProj = store.writeSyncedBoard(olderProjDoc, { preserveLocalLibraries: true });
  check(
    mergedDs.library?.publishedVersion === 2 &&
      mergedProj.libraries?.some((l) => l.id === dsId) === true &&
      Object.keys(mergedProj.libraryNodes ?? {}).length > 0 &&
      mergedProj.tokens.find((t) => t.name === "--brand")?.libraryId === dsId,
    "syncing against an older cloud server preserves local published library, enabled libraries, shadow defs, and token libraryId",
  );

  // Disable library cleanly: detaches copy, keeps used --surface/--brand as local tokens, removes unused --unused-lib.
  await call("board_edit", { board: projId, changes: [{ do: "library", action: "update", library: "Acme Design System" }] });
  await call("board_edit", { board: projId, changes: [{ do: "library", action: "disable", library: "Acme Design System" }] });
  const afterDis = store.getBoard(projId);
  check(
    !afterDis.libraries?.length &&
      !afterDis.nodes[libBtnCopyId].instanceOf &&
      afterDis.tokens.some((t) => t.name === "--surface" && !t.libraryId) &&
      !afterDis.tokens.some((t) => t.name === "--unused-lib"),
    "disabling a Design System detaches copies safely, keeps used tokens local, and removes unused ones",
  );
  // Clean up default flag so it doesn't affect any later tests.
  await call("board_edit", { board: dsId, changes: [{ do: "library", action: "unpublish" }] });

  // --- Squircle / corner-shape: Figma smoothing mapping, HTML round-trip, shorthand cascade ---
  check(
    core.cornerShapeFromSmoothing(0) === undefined &&
      core.cornerShapeFromSmoothing(0.6) === "squircle" &&
      core.cornerShapeFromSmoothing(1) === "superellipse(2.67)",
    "cornerShapeFromSmoothing maps 0% to unset, 60% iOS to squircle, and 100% to superellipse(2.67)",
  );
  const sqBoard = (await call("board_create", { name: "Squircle Test" })).json.id;
  const sqRoot = (await call("board_write_html", {
    board: sqBoard,
    html: `<div data-name="SquircleCard" style="width:240px;height:160px;background:#18181b;border-radius:36px;corner-shape:squircle"></div>`,
  })).json.created[0].id;
  const sqNode = store.getBoard(sqBoard).nodes[sqRoot];
  const sqHtml = core.nodeHtml(store.getBoard(sqBoard), sqRoot, { ids: false });
  check(
    sqNode.style.cornerShape === "squircle" && sqHtml.includes("corner-shape:squircle"),
    "corner-shape: squircle round-trips cleanly through HTML and board storage",
  );

  // --- MCP Efficiency Batch 1: <style> class inlining, smart duplicate (items + cross-frame/page/board), and <clone> ---
  const b1Src = (await call("board_create", { name: "Batch1 Source" })).json.id;
  const b1Write = await call("board_write_html", {
    board: b1Src,
    html: `<style>
      :root { --accent: #ff5500; --card-bg: #18181b; }
      .screen { width: 390px; padding: 20px; display: flex; flex-direction: column; gap: 12px; background: #09090b; }
      .card { display: flex; flex-direction: column; gap: 6px; padding: 16px; border-radius: 14px; background: var(--card-bg); }
      .card.featured { border: 1px solid var(--accent); }
      .card > p { font-size: 14px; color: #e4e4e7; }
      .card p:first-child { font-size: 18px; font-weight: 700; color: #ffffff; }
      .badge { padding: 4px 8px; border-radius: 999px; background: var(--accent); color: #ffffff; font-size: 11px; }
    </style>
    <div class="screen" data-name="Home">
      <div class="card featured" data-name="MetricCard" style="padding: 20px">
        <p data-name="Title">Revenue</p>
        <p data-name="Value">$12,400</p>
        <span class="badge" data-name="Badge">Live</span>
      </div>
    </div>`,
  });
  const b1BoardAfterStyle = store.getBoard(b1Src);
  const b1HomeId = b1Write.json.created[0].id;
  const b1CardId = b1BoardAfterStyle.nodes[b1HomeId].children![0];
  const b1Card = b1BoardAfterStyle.nodes[b1CardId];
  const b1Title = b1BoardAfterStyle.nodes[b1Card.children![0]];
  const b1Val = b1BoardAfterStyle.nodes[b1Card.children![1]];
  const b1Badge = b1BoardAfterStyle.nodes[b1Card.children![2]];
  check(
    !b1Write.json.warnings?.length &&
      b1BoardAfterStyle.tokens.some((t) => t.name === "--accent" && t.value === "#ff5500") &&
      b1Card.style.background === "var(--card-bg)" &&
      b1Card.style.border === "1px solid var(--accent)" &&
      b1Card.style.padding === "20px" &&
      b1Title.style.fontSize === "18px" &&
      b1Title.style.fontWeight === "700" &&
      b1Val.style.fontSize === "14px" &&
      b1Badge.style.borderRadius === "999px",
    "<style> rules compile into inline styles with specificity, :first-child, inline override precedence, and :root tokens",
  );

  // Smart duplicate with `items`: 2 new cards with different names, styles, text, and hidden badge in one call.
  const b1Dup = await call("board_edit", {
    board: b1Src,
    changes: [
      {
        do: "duplicate",
        id: b1CardId,
        items: [
          { name: "UsersCard", set: { Title: "Active Users", Value: "1,842", Badge: false } },
          { name: "ChurnCard", style: { background: "#27272a" }, set: { Title: "Churn", Value: "1.2%", Badge: { text: "Low", style: { background: "#16a34a" } } } },
        ],
      },
    ],
  });
  const [usersCardId, churnCardId] = b1Dup.json.results[0].copies;
  const b1AfterDup = store.getBoard(b1Src);
  const usersKids = (b1AfterDup.nodes[usersCardId].children ?? []).map((id) => b1AfterDup.nodes[id]);
  const churnKids = (b1AfterDup.nodes[churnCardId].children ?? []).map((id) => b1AfterDup.nodes[id]);
  check(
    b1AfterDup.nodes[b1HomeId].children?.length === 3 &&
      b1AfterDup.nodes[usersCardId].name === "UsersCard" &&
      usersKids.find((k) => k.name === "Title")?.text === "Active Users" &&
      usersKids.find((k) => k.name === "Value")?.text === "1,842" &&
      usersKids.find((k) => k.name === "Badge")?.hidden === true &&
      b1AfterDup.nodes[churnCardId].style.background === "#27272a" &&
      churnKids.find((k) => k.name === "Badge")?.text === "Low" &&
      churnKids.find((k) => k.name === "Badge")?.style.background === "#16a34a",
    "board_edit duplicate with items creates N customized copies in one call",
  );

  // Cross-board duplicate + <clone from="..." board="..."> in board_write_html
  const b1Dst = (await call("board_create", { name: "Batch1 Target" })).json.id;
  const crossDup = await call("board_edit", {
    board: b1Dst,
    changes: [
      { do: "duplicate", fromBoard: "Batch1 Source", id: "Home", name: "Home Copy", set: { Title: "Q4 Revenue" } },
    ],
  });
  const crossHomeId = crossDup.json.results[0].copies[0];
  const b1DstBoard = store.getBoard(b1Dst);
  const crossHomeKids = core.subtree(b1DstBoard, crossHomeId).map((id) => b1DstBoard.nodes[id]);
  check(
    b1DstBoard.nodes[crossHomeId].name === "Home Copy" &&
      crossHomeKids.some((k) => k.name === "Title" && k.text === "Q4 Revenue") &&
      b1DstBoard.tokens.some((t) => t.name === "--accent" && t.value === "#ff5500"),
    "board_edit duplicate copies frames across boards with child overrides and referenced tokens",
  );

  const cloneWrite = await call("board_write_html", {
    board: b1Dst,
    html: `<div data-name="SummaryScreen" style="width:390px;padding:16px;display:flex;flex-direction:column;gap:12px;background:#000">
      <clone from="MetricCard" board="Batch1 Source" name="ClonedMetric">
        <set name="Title">Net Margin</set>
        <set name="Value">42%</set>
        <set name="Badge" hidden="true"></set>
      </clone>
    </div>`,
  });
  const sumScreenId = cloneWrite.json.created[0].id;
  const b1DstAfterClone = store.getBoard(b1Dst);
  const clonedCardId = b1DstAfterClone.nodes[sumScreenId].children![0];
  const clonedKids = (b1DstAfterClone.nodes[clonedCardId].children ?? []).map((id) => b1DstAfterClone.nodes[id]);
  check(
    !cloneWrite.json.warnings?.length &&
      b1DstAfterClone.nodes[clonedCardId].name === "ClonedMetric" &&
      clonedKids.find((k) => k.name === "Title")?.text === "Net Margin" &&
      clonedKids.find((k) => k.name === "Value")?.text === "42%" &&
      clonedKids.find((k) => k.name === "Badge")?.hidden === true,
    "<clone from board> embeds and customizes any existing frame inside board_write_html",
  );

  // --- MCP Efficiency Batch 2: query-based lookup/edits (where + board_read find) & in-batch aliases (as / $ref) ---
  const b2Id = (await call("board_create", { name: "Batch2 Query & Aliases" })).json.id;
  await call("board_write_html", {
    board: b2Id,
    html: `<div data-name="Kit" style="width:390px;padding:16px;display:flex;flex-direction:column;gap:12px;background:#ffffff">
      <div data-component-set data-name="Pill" style="display:flex;gap:8px">
        <div data-component data-name="Tone=Blue" style="padding:4px 10px;border-radius:999px;background:#007aff"><span data-name="Label" style="color:#ffffff;font-size:12px">Active</span></div>
        <div data-component data-name="Tone=Green" style="padding:4px 10px;border-radius:999px;background:#16a34a"><span data-name="Label" style="color:#ffffff;font-size:12px">Paid</span></div>
      </div>
    </div>`,
  });
  const b2Setup = await call("board_write_html", {
    board: b2Id,
    html: `<div data-name="Seed" style="width:390px;padding:16px;display:flex;flex-direction:column;gap:12px;background:#ffffff">
      <div data-name="PlanCard" style="padding:16px;border-radius:12px;background:#f4f4f5;display:flex;flex-direction:column;gap:8px">
        <h3 data-name="Title" style="margin:0;font-size:18px;color:#111111">Starter</h3>
        <p data-name="Price" style="margin:0;font-size:14px;color:#52525b">$9/mo</p>
        <component name="Pill" variant="Tone=Blue">Popular</component>
        <div data-name="CTA" style="display:flex;padding:10px 14px;border-radius:8px;background:#007aff"><span data-name="CTA Label" style="color:#ffffff;font-size:14px">Choose</span></div>
      </div>
    </div>`,
  });
  const b2SeedId = b2Setup.json.created[0].id;
  const b2SeedBoard = store.getBoard(b2Id);
  const b2PlanCardId = Object.values(b2SeedBoard.nodes).find((n) => n.name === "PlanCard")!.id;

  // 1) One atomic board_edit using `as` + `$alias` + `$alias[i]` + `$alias/ChildName` + interaction target alias.
  const b2AliasEdit = await call("board_edit", {
    board: b2Id,
    changes: [
      { do: "page", name: "Checkout Flow", as: "flowPage" },
      { do: "artboard", name: "Plans", width: 390, height: 844, page: "$flowPage", as: "plans" },
      { do: "artboard", name: "Checkout", width: 390, height: 844, page: "$flowPage", as: "checkout" },
      {
        do: "duplicate",
        id: b2PlanCardId,
        into: "$plans",
        items: [
          { name: "StarterCard", set: { Title: "Starter", Price: "$9/mo" } },
          { name: "ProCard", set: { Title: "Pro", Price: "$29/mo" } },
        ],
        as: "cards",
      },
      { do: "style", ids: ["$cards/Title"], style: { color: "#0f172a", fontSize: 20 } },
      { do: "text", id: "$cards[1]/Price", text: "$39/mo" },
      { do: "interact", id: "$cards[0]/CTA", interaction: { trigger: "click", action: "navigate", target: "$checkout", transition: "slide-left" } },
    ],
  });
  const b2AfterAlias = store.getBoard(b2Id);
  const flowPageId = b2AliasEdit.json.results[0].page;
  const plansId = b2AliasEdit.json.results[1].artboard;
  const checkoutId = b2AliasEdit.json.results[2].artboard;
  const [starterCardId, proCardId] = b2AliasEdit.json.results[3].copies;
  const starterKids = (b2AfterAlias.nodes[starterCardId].children ?? []).map((id) => b2AfterAlias.nodes[id]);
  const proKids = (b2AfterAlias.nodes[proCardId].children ?? []).map((id) => b2AfterAlias.nodes[id]);
  const starterCta = starterKids.find((k) => k.name === "CTA");
  check(
    b2AfterAlias.pages.some((p) => p.id === flowPageId && p.children.includes(plansId) && p.children.includes(checkoutId)) &&
      b2AfterAlias.nodes[starterCardId].parent === plansId &&
      starterKids.find((k) => k.name === "Title")?.style.fontSize === "20px" &&
      proKids.find((k) => k.name === "Title")?.style.color === "#0f172a" &&
      proKids.find((k) => k.name === "Price")?.text === "$39/mo" &&
      starterCta?.interactions?.[0]?.action === "navigate" &&
      starterCta?.interactions?.[0]?.target === checkoutId,
    "board_edit aliases (as, $alias, $alias[i], $alias/ChildName) wire pages, artboards, copies, child edits, and interactions in one batch",
  );

  // 2) board_read { what: "find", where } by inside, name glob/regex, text, style (kebab-case + bare number), and component.
  const findBlueBtns = await call("board_read", { board: b2Id, what: "find", where: { inside: plansId, style: { "background-color": "#007AFF" } } });
  const findPrices = await call("board_read", { board: b2Id, what: "find", where: { inside: plansId, name: "Price", text: "/mo" } });
  const findCardsGlob = await call("board_read", { board: b2Id, what: "find", where: { inside: plansId, name: "*Card" } });
  const findPills = await call("board_read", { board: b2Id, what: "find", where: { inside: plansId, component: "Pill" } });
  const findRegex = await call("board_read", { board: b2Id, what: "find", where: { inside: plansId, text: "/\\$\\d+\\/mo/" } });
  check(
    findBlueBtns.json.count === 4 &&
      findPrices.json.count === 2 &&
      findCardsGlob.json.count === 2 &&
      findPills.json.count === 2 &&
      findRegex.json.count === 2,
    `board_read find filters layers by style, name glob, text substring/regex, component, and inside (${findBlueBtns.json.count}/${findPrices.json.count}/${findCardsGlob.json.count}/${findPills.json.count}/${findRegex.json.count})`,
  );

  // 3) board_edit with `where`: batch style, batch swap by component, batch visibility, and graceful zero-match.
  const b2WhereEdit = await call("board_edit", {
    board: b2Id,
    changes: [
      { do: "style", where: { inside: plansId, name: "CTA", style: { background: "#007aff" } }, style: { background: "#7c3aed" } },
      { do: "swap", where: { inside: plansId, component: "Pill" }, variant: { Tone: "Green" } },
      { do: "visibility", where: { inside: plansId, name: "Price" }, hidden: true },
      { do: "style", where: { inside: plansId, name: "NonExistentLayer" }, style: { opacity: 0.5 } },
    ],
  });
  const b2AfterWhere = store.getBoard(b2Id);
  const plansSub = core.subtree(b2AfterWhere, plansId).slice(1).map((id) => b2AfterWhere.nodes[id]);
  const purpleCtas = plansSub.filter((n) => n.name === "CTA" && n.style.background === "#7c3aed");
  const hiddenPrices = plansSub.filter((n) => n.name === "Price" && n.hidden === true);
  const swappedPills = plansSub.filter((n) => n.instanceOf && b2AfterWhere.nodes[n.instanceOf]?.name === "Tone=Green");
  check(
    b2WhereEdit.json.results[0].styled === 2 &&
      b2WhereEdit.json.results[1].swapped === 2 &&
      b2WhereEdit.json.results[2].hidden === 2 &&
      b2WhereEdit.json.results[3].matched === 0 &&
      purpleCtas.length === 2 &&
      hiddenPrices.length === 2 &&
      swappedPills.length === 2 &&
      b2AfterWhere.nodes[b2SeedId].children!.length > 0,
    "board_edit where restyles, swaps component instances, toggles visibility across matches, and safely handles zero matches",
  );

  // 4) duplicate with `where`, `into: pageId`, and clear error when both `id` and `where` are omitted
  const dupWhereToPage = await call("board_edit", {
    board: b2Id,
    changes: [
      { do: "page", name: "Archive", as: "archive" },
      { do: "duplicate", where: { inside: plansId, name: "StarterCard" }, into: "$archive", name: "Archived Starter" },
    ],
  });
  const archivePageId = dupWhereToPage.json.results[0].page;
  const archivedCopyId = dupWhereToPage.json.results[1].copies[0];
  const dupMissingErr = await call("board_edit", { board: b2Id, changes: [{ do: "duplicate" }] }, true);
  const b2AfterArch = store.getBoard(b2Id);
  check(
    b2AfterArch.pages.find((p) => p.id === archivePageId)?.children.includes(archivedCopyId) &&
      b2AfterArch.nodes[archivedCopyId]?.name === "Archived Starter" &&
      /duplicate.*needs.*id/i.test(dupMissingErr.text),
    "duplicate accepts `where`, accepts a page id in `into`, and gives a clear error when id/where are missing",
  );

  // --- MCP Efficiency Batch 3: compact board_list, compact SVG in html, outlineDepth, and text-only layout check ---
  const b3Id = (await call("board_create", { name: "Batch3 Compact Audit" })).json.id;

  // 1) board_list compact default, details: true, and search filter
  const listCompact = (await call("board_list", {})).json;
  const listEntry = listCompact.find((x: any) => x.id === b3Id);
  const listDetailed = (await call("board_list", { details: true, search: "Batch3 Compact" })).json;
  check(
    typeof listEntry?.pages === "number" &&
      typeof listEntry?.artboards === "number" &&
      Array.isArray(listEntry?.working) &&
      listDetailed.length === 1 &&
      Array.isArray(listDetailed[0].pages),
    "board_list returns compact summaries by default, full details with details:true, and filters with search",
  );

  // 2) board_write_html outlineDepth (default 2, 0 omits, 5 shows deep descendants) + compact SVG in board_read html
  const bigSvgPath = "M0 0 " + Array.from({ length: 40 }, (_, i) => `L${i * 4} ${(i % 2) * 20}`).join(" ");
  const b3Deep = await call("board_write_html", {
    board: b3Id,
    html: `<div data-name="CleanScreen" style="width:360px;padding:16px;display:flex;flex-direction:column;gap:12px;background:#ffffff">
      <div data-name="Section" style="display:flex;flex-direction:column;gap:8px;padding:12px;background:#f4f4f5">
        <div data-name="InnerRow" style="display:flex;gap:8px">
          <span data-name="DeepLabel" style="font-size:14px;color:#111111">Hello</span>
        </div>
      </div>
      <svg data-name="BigChart" width="200" height="60" viewBox="0 0 200 60"><path d="${bigSvgPath}" fill="none" stroke="#111111" stroke-width="2"/></svg>
    </div>`,
  });
  const b3NoOutline = await call("board_write_html", {
    board: b3Id,
    outlineDepth: 0,
    html: `<div data-name="SilentCard" style="width:200px;height:80px;background:#fafafa"><p style="margin:0;font-size:14px;color:#111">Quiet</p></div>`,
  });
  const b3CleanId = b3Deep.json.created[0].id;
  const b3HtmlCompact = (await call("board_read", { board: b3Id, what: "html", node: b3CleanId })).text;
  const b3HtmlFull = (await call("board_read", { board: b3Id, what: "html", node: b3CleanId, fullSvg: true })).text;
  check(
    !b3Deep.json.outline.includes("DeepLabel") &&
      b3Deep.json.outline.includes("Section") &&
      b3NoOutline.json.outline === undefined &&
      b3HtmlCompact.includes("svg omitted") &&
      !b3HtmlCompact.includes("L156 20") &&
      b3HtmlFull.includes("L156 20"),
    "board_write_html defaults outlineDepth to 2 (0 omits) and board_read html collapses bulky nested SVGs unless fullSvg:true",
  );

  // 3) board_read { what: "check" }: clean layout passes; broken layout reports clipped-text, overflow, overlap, and zero-size
  const cleanAudit = (await call("board_read", { board: b3Id, what: "check", node: b3CleanId })).json;
  const brokenWrite = await call("board_write_html", {
    board: b3Id,
    outlineDepth: 0,
    html: `<div data-name="BrokenScreen" style="width:300px;height:260px;position:relative;overflow:hidden;background:#ffffff">
      <p data-name="ClippedCopy" style="position:absolute;left:16px;top:16px;width:120px;height:18px;overflow:hidden;margin:0;font-size:16px;line-height:22px;color:#111">This paragraph is way too long to fit inside eighteen pixels of height</p>
      <div data-name="WideOverflow" style="position:absolute;left:220px;top:60px;width:140px;height:36px;background:#ef4444"></div>
      <p data-name="CollideA" style="position:absolute;left:16px;top:120px;width:160px;margin:0;font-size:16px;color:#111">First text line</p>
      <p data-name="CollideB" style="position:absolute;left:40px;top:124px;width:160px;margin:0;font-size:16px;color:#111">Overlapping text</p>
      <div data-name="InvisibleEmpty" style="position:absolute;left:16px;top:200px;width:0px;height:0px"></div>
    </div>`,
  });
  const b3BrokenId = brokenWrite.json.created[0].id;
  const brokenAudit = (await call("board_read", { board: b3Id, what: "check", node: b3BrokenId })).json;
  const kinds = new Set((brokenAudit.issues ?? []).map((i: any) => i.kind));
  check(
    cleanAudit.ok === true &&
      cleanAudit.issueCount === 0 &&
      brokenAudit.ok === false &&
      kinds.has("clipped-text") &&
      kinds.has("overflow") &&
      kinds.has("overlap") &&
      kinds.has("zero-size"),
    `board_read check passes clean layouts and flags clipped-text, overflow, overlap, and zero-size (${[...kinds].join(", ")})`,
  );
}
designServer.close();

console.log(`\nFiles in ${out}`);

await client.close();
console.log(failures ? `\n${failures} failed` : "\nAll passed");
process.exit(failures ? 1 : 0);
