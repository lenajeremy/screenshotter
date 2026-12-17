// The website (the landing page and Downloads), copied from the repo's site/ into the server so the
// server folder deploys on its own and serves it at the root of glassine.thesunset.live. Run before
// dev, test and deploy; `--check` fails when the copy differs from site/.
//
// Only Glassine's own pages and what they use. Left out: the installers and everything else in
// downloads/ except its pages (they're in the project's bucket, under downloads/, where the server
// sends downloads; scripts/deploy-site.mjs puts them there), and Screenshotter's old pages (features, changelog, appcast) and their pictures.
import { copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const from = path.resolve(here, "../../site");
const to = path.resolve(here, "../site");
const check = process.argv.includes("--check");

const FILES = new Set(["index.html", "landing.css", "landing.js", "landing-rings.js", "home.css", "home.js", "downloads.html", "downloads.css", "downloads/index.html", "downloads/windows/index.html", "favicon.ico", "favicon.svg", "apple-touch-icon.png", "icon-192.png", "icon-512.png", "site.webmanifest", "assets/icon.svg"]);
const keep = (rel, isDir) => (isDir ? rel === "downloads" || rel === "downloads/windows" || rel === "assets" || rel === "assets/glassine" : FILES.has(rel) || (rel.startsWith("assets/glassine/") && !rel.endsWith(".DS_Store")));

const list = (dir, base = dir, out = new Map()) => {
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    const rel = path.relative(base, full).split(path.sep).join("/");
    const isDir = statSync(full).isDirectory();
    if (!keep(rel, isDir)) continue;
    if (isDir) list(full, base, out);
    else out.set(rel, full);
  }
  return out;
};

if (!existsSync(from)) {
  // Deployed on its own (no repo beside it): the copy that came with it is what there is.
  if (existsSync(to)) process.exit(0);
  throw new Error(`${from} is missing, and there's no copy in site/.`);
}

const want = list(from);
const have = existsSync(to) ? list(to) : new Map();
const differs =
  want.size !== have.size || [...want].some(([rel, full]) => !have.has(rel) || !readFileSync(full).equals(readFileSync(have.get(rel))));
if (!differs) process.exit(0);
if (check) {
  console.error("server/site is behind the repo's site/: run node scripts/site.mjs");
  process.exit(1);
}
// Built beside it, then swapped in, so a copy is never half made.
const stage = mkdtempSync(path.join(tmpdir(), "glassine-site-"));
for (const [rel, full] of want) {
  const dest = path.join(stage, rel);
  mkdirSync(path.dirname(dest), { recursive: true });
  copyFileSync(full, dest);
}
rmSync(to, { recursive: true, force: true });
cpSync(stage, to, { recursive: true });
rmSync(stage, { recursive: true, force: true });
console.log(`server/site: ${want.size} files from site/`);
