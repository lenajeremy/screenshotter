// The board's own change code (src/board/core.ts and what it imports), copied into the server so the
// server folder deploys on its own and applies changes exactly as the app does. Run before dev,
// test and deploy; `--check` fails when the copy is behind the app's.
//
// Shared pages (src/web) draw boards with that code too, in the browser: board-html.js is the part of
// core.ts that turns layers into HTML, made into one module, and the two board-*-runtime.js are the
// app's own, which play shaders and layer effects.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const from = path.resolve(here, "../../src/board");
const to = path.resolve(here, "../src/shared");
const files = ["core.ts", "shaders.ts", "effects.ts", "interactions.ts", "crdt.ts"];
const check = process.argv.includes("--check");
mkdirSync(to, { recursive: true });
let stale = [];
/** Keep `body` as `file`, or note that it's behind. */
const keep = (file, body) => {
  if (existsSync(file) && readFileSync(file, "utf8") === body) return;
  if (check) stale.push(path.basename(file));
  else writeFileSync(file, body);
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
  for (const f of ["board-shader-runtime.js", "board-effects-runtime.js", "board-proto-player.js"]) keep(path.join(web, f), `// Copied from src/studio/ui/${f} by server/scripts/shared.mjs: change it there.\n${readFileSync(path.join(ui, f), "utf8")}`);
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
if (stale.length) {
  console.error(`The server's copies are behind the app's board code (${stale.join(", ")}): run node scripts/shared.mjs`);
  process.exit(1);
}
