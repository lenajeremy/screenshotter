// The board's own change code (src/board/core.ts and what it imports), copied into the server so the
// server folder deploys on its own and applies changes exactly as the app does. Run before dev,
// test and deploy; `--check` fails when the copy is behind the app's.
//
// Shared pages (src/web) draw boards with that code too, in the browser: board-html.js is the part of
// core.ts that turns layers into HTML, made into one module, the two board-*-runtime.js are the
// app's own, which play shaders and layer effects, and code-view.js lays a layer's code out to read.
//
// And the board tools themselves, for ChatGPT and Claude to call over /mcp (src/mcp): the app's
// files that don't touch the computer are copied as they are, in the app's own folders, so their
// imports find the server's versions of the ones that do (src/mcp/context.ts says how). Their
// design guide (skills/) and built-in pictures come too.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const from = path.resolve(here, "../../src/board");
const to = path.resolve(here, "../src/shared");
const files = ["core.ts", "shaders.ts", "effects.ts", "interactions.ts", "crdt.ts"];
const check = process.argv.includes("--check");
let stale = [];
/** Keep `body` as `file`, or note that it's behind. */
const keep = (file, body) => {
  const bytes = Buffer.from(body);
  if (existsSync(file) && readFileSync(file).equals(bytes)) return;
  if (check) return void stale.push(path.basename(file));
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, bytes);
};
for (const f of files) {
  const src = path.join(from, f);
  if (!existsSync(src)) {
    // Deployed on its own (no app beside it): the copy that came with it is what there is.
    if (existsSync(path.join(to, f))) continue;
    throw new Error(`${src} is missing, and there's no copy in src/shared.`);
  }
  keep(path.join(to, f), `// Copied from src/board/${f} by scripts/shared.mjs: change it there.\n${readFileSync(src, "utf8")}`);
}

const web = path.resolve(here, "../src/web");
const ui = path.resolve(here, "../../src/studio/ui");
if (existsSync(path.join(from, "core.ts"))) {
  for (const f of ["board-shader-runtime.js", "board-effects-runtime.js", "board-proto-player.js", "code-view.js"]) keep(path.join(web, f), `// Copied from src/studio/ui/${f} by server/scripts/shared.mjs: change it there.\n${readFileSync(path.join(ui, f), "utf8")}`);
  // The app's own esbuild (it comes with tsx): the server has none of its own in production.
  const { buildSync } = createRequire(path.resolve(here, "../../package.json"))("esbuild");
  const r = buildSync({
    stdin: { contents: `export { BOARD_CSS, BOARD_TEXT, applyOps, cleanInteractions, collectTokensForNodes, componentSetOf, findVariant, fontFaceCss, fontFamilies, fontLinks, isSafeInteractionUrl, loadMaskFonts, nodeHtml, reverseTransition, swapVariantOps, tokenCss, tokensStyleTag, variantPropsOf } from "./core.ts";`, resolveDir: from, loader: "ts" },
    // (The bundle names its files from here: the same wherever this is run.)
    absWorkingDir: path.resolve(here, "../.."),
    bundle: true,
    format: "esm",
    target: "es2022",
    charset: "utf8",
    write: false,
  });
  keep(path.join(web, "board-html.js"), `// Made from src/board/core.ts by server/scripts/shared.mjs: change it there.\n${r.outputFiles[0].text}`);
}
const app = path.resolve(here, "../..");
const mcp = path.resolve(here, "../src/mcp");
if (existsSync(path.join(app, "src/board/mcp.ts"))) {
  const asTheyAre = [
    "board/mcp.ts",
    "board/boolean.ts",
    "board/change.ts",
    "board/comment-threads.ts",
    "board/components.ts",
    "board/design-guide.ts",
    "board/pathkit.ts",
    "board/pdf-paths.ts",
    "board/photos.ts",
    "board/render.ts",
    "board/shader-check.ts",
    "board/summary.ts",
    "board/text-outline.ts",
    "board/vector-path.ts",
    "render/images.ts",
    "render/shapes.ts",
    "util/image.ts",
    "util/imageops.ts",
    "util/png.ts",
  ];
  // These two write and read files an agent names: on the server those are in memory, never on its disk.
  const inMemory = ["board/mcp.ts", "board/photos.ts"];
  for (const f of asTheyAre) {
    let body = readFileSync(path.join(app, "src", f), "utf8");
    if (inMemory.includes(f)) {
      body = body.replace(/ from "node:fs";/, ' from "../memory-fs.js";');
      if (!body.includes('from "../memory-fs.js"') || /["'](node:)?fs(\/promises)?["']/.test(body)) throw new Error(`src/${f} uses the disk in a way the server's copy can't: see scripts/shared.mjs.`);
    }
    keep(path.join(mcp, f), `// Copied from src/${f} by server/scripts/shared.mjs: change it there.\n${body}`);
  }
  /** A folder, kept the same as the app's: its files, and no others. */
  const keepFolder = (from, to) => {
    const list = (dir) => (existsSync(dir) ? readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile() && !e.name.startsWith(".")).map((e) => path.relative(dir, path.join(e.parentPath, e.name))) : []);
    const files = list(from);
    for (const f of files) keep(path.join(to, f), readFileSync(path.join(from, f)));
    for (const f of list(to)) if (!files.includes(f)) check ? stale.push(f) : rmSync(path.join(to, f));
  };
  for (const f of ["stickers", "art"]) keepFolder(path.join(app, "src/studio/ui", f), path.join(mcp, "studio/ui", f));
  keepFolder(path.join(app, "skills"), path.resolve(here, "../skills"));
}

if (stale.length) {
  console.error(`The server's copies are behind the app's board code (${stale.join(", ")}): run node scripts/shared.mjs`);
  process.exit(1);
}
