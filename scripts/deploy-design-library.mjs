#!/usr/bin/env node
/**
 * Put Glassine's design library in the Glassine project's bucket on Pier, under design/: the
 * pictures and studies the design guide (skills/, read by agents through board_design_guide) cites.
 * The Glassine server (server/src/site.ts) sends each one at /design/<path> as a link into the
 * bucket, and only what design/manifest.json lists can be reached.
 *
 * What goes up, from the skills folder (DESIGN_LIBRARY_SOURCE, else ~/Desktop/skills):
 *   _research/styles/…, _research/mockups/…, _research/designer/… → library/…
 *     the 190 style sites (full page, hero, one frame per second of the scroll, the frame sheet,
 *     crops, the study), the 59 illustration pages (2x screens with their computed CSS, the page,
 *     the study), the crops, and the analyses. Never the recordings, scripts, logs, scratch files or
 *     anything holding a signed link.
 *   designer/samples/*.jpg → designer/samples/ (the 17 styles' sample sheets)
 *   product-illustration/examples/*.png → product-illustration/examples/ (pictures of our examples)
 *
 * A file the bucket already has with the same bytes isn't sent again; the list goes last, so it
 * never names a file the bucket hasn't got. Needs the bucket's keys (STORAGE_*) from the
 * environment or the repo's .env. `--check` only says what would go up.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const checkOnly = process.argv.includes("--check");
const source = path.resolve(process.env.DESIGN_LIBRARY_SOURCE || path.join(os.homedir(), "Desktop", "skills"));
const research = path.join(source, "_research");
if (!existsSync(research)) {
  console.error(`There's no research library at ${research} (set DESIGN_LIBRARY_SOURCE to the skills folder).`);
  process.exit(1);
}

if (existsSync(path.join(root, ".env"))) process.loadEnvFile(path.join(root, ".env"));
const need = ["STORAGE_BUCKET", "STORAGE_ENDPOINT", "STORAGE_ACCESS_KEY_ID", "STORAGE_SECRET_ACCESS_KEY"];
const missing = need.filter((k) => !process.env[k]?.trim());
if (missing.length) {
  console.error(`The bucket's keys aren't set (${missing.join(", ")}): put them in the repo's .env.`);
  process.exit(1);
}
const { AwsClient } = createRequire(path.join(root, "server", "package.json"))("aws4fetch");
const aws = new AwsClient({
  accessKeyId: process.env.STORAGE_ACCESS_KEY_ID.trim(),
  secretAccessKey: process.env.STORAGE_SECRET_ACCESS_KEY.trim(),
  service: "s3",
  region: process.env.STORAGE_REGION?.trim() || "auto",
  retries: 3,
});
const bucketUrl = `${process.env.STORAGE_ENDPOINT.trim().replace(/\/$/, "")}/${encodeURIComponent(process.env.STORAGE_BUCKET.trim())}`;
const keyUrl = (rel) => `${bucketUrl}/design/${rel.split("/").map(encodeURIComponent).join("/")}`;

const TYPES = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".md": "text/markdown; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".html": "text/html; charset=utf-8",
};
/** The server's own rule for a path it will send (server/src/site.ts DESIGN_PATH). */
const DESIGN_PATH = /^(?:[\w][\w+-]*(?:\.[\w+-]+)*\/)*[\w][\w+-]*(?:\.[\w+-]+)*\.(?:jpe?g|png|webp|md|json|html)$/i;
/** A signed link (a Mobbin CDN address, a presigned bucket link): such a file never goes up. */
const SIGNED = /X-Amz-(Signature|Credential)|[?&](Signature|Expires|Key-Pair-Id|Policy|token)=/;

const files = new Map(); // published path → source file
const skipped = [];
const add = (rel, file) => {
  if (!DESIGN_PATH.test(rel)) return void skipped.push(`${rel} (not a name the server sends)`);
  files.set(rel, file);
};
const list = (dir) => (existsSync(dir) ? readdirSync(dir, { withFileTypes: true }) : []);
const walk = (dir, exts, into, only) => {
  for (const e of list(dir)) {
    if (e.name.startsWith(".")) continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full, exts, `${into}${e.name}/`, only);
    else if (exts.includes(path.extname(e.name).toLowerCase()) && (!only || only(e.name))) add(`${into}${e.name}`, full);
  }
};
const pick = (dir, names, into) => {
  for (const n of names) if (existsSync(path.join(dir, n))) add(`${into}${n}`, path.join(dir, n));
};
const PICTURES = [".jpg", ".jpeg", ".png", ".webp"];

// The 190 style sites.
pick(path.join(research, "styles"), ["index.json", "README.md"], "library/styles/");
walk(path.join(research, "styles", "analysis"), [".md"], "library/styles/analysis/");
for (const e of list(path.join(research, "styles", "sites"))) {
  if (!e.isDirectory()) continue;
  const dir = path.join(research, "styles", "sites", e.name);
  const into = `library/styles/sites/${e.name}/`;
  pick(dir, ["page.jpg", "hero.jpg", "frames-sheet.jpg", "analysis.md", "summary.json"], into);
  walk(path.join(dir, "frames"), PICTURES, `${into}frames/`);
  walk(path.join(dir, "crops"), PICTURES, `${into}crops/`);
}
// The 59 illustration pages.
pick(path.join(research, "mockups"), ["README.md"], "library/mockups/");
walk(path.join(research, "mockups", "analysis"), [".md"], "library/mockups/analysis/");
for (const e of list(path.join(research, "mockups", "sites"))) {
  if (!e.isDirectory()) continue;
  const dir = path.join(research, "mockups", "sites", e.name);
  const into = `library/mockups/sites/${e.name}/`;
  pick(dir, ["illustrations.md", "meta.json", "page.jpg", "screens-sheet.jpg"], into);
  walk(path.join(dir, "screens"), [...PICTURES, ".json"], `${into}screens/`);
}
walk(path.join(research, "mockups", "web"), [...PICTURES, ".md"], "library/mockups/web/");
walk(path.join(research, "mockups", "mobbin"), [...PICTURES, ".md"], "library/mockups/mobbin/");
// The interface research behind the designer skill.
walk(path.join(research, "designer"), [".md", ".json"], "library/designer/", (n) => n !== "previous-SKILL.md");
// The skills' own pictures.
walk(path.join(source, "designer", "samples"), PICTURES, "designer/samples/");
walk(path.join(source, "product-illustration", "examples"), PICTURES, "product-illustration/examples/");

// Nothing holding a signed link goes out.
for (const [rel, file] of files) {
  if (!/\.(md|json|html)$/i.test(rel)) continue;
  if (SIGNED.test(readFileSync(file, "utf8"))) {
    files.delete(rel);
    skipped.push(`${rel} (holds a signed link)`);
  }
}

const mb = (n) => `${(n / 1048576).toFixed(1)} MB`;
const md5 = (file) => createHash("md5").update(readFileSync(file)).digest("hex");

/** What the bucket has under that name: its MD5 (R2's ETag for a file sent in one piece), or null. */
async function there(rel) {
  const res = await aws.fetch(keyUrl(rel), { method: "HEAD" });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`The bucket couldn't look for design/${rel} (${res.status}).`);
  return (res.headers.get("etag") ?? "").replace(/^W\//i, "").replace(/"/g, "").toLowerCase();
}

async function send(rel, bytes) {
  const type = TYPES[path.extname(rel).toLowerCase()] ?? "application/octet-stream";
  const res = await aws.fetch(keyUrl(rel), {
    method: "PUT",
    body: bytes,
    headers: { "Content-Type": type, "Cache-Control": "public, max-age=86400", "X-Amz-Content-Sha256": createHash("sha256").update(bytes).digest("hex") },
  });
  if (!res.ok) throw new Error(`The bucket refused design/${rel} (${res.status}: ${(await res.text()).slice(0, 200)}).`);
}

// What the list in the bucket already says, so files sent before aren't looked at one by one.
let before = {};
try {
  const res = await aws.fetch(keyUrl("manifest.json"));
  if (res.ok) before = (await res.json()).files ?? {};
} catch {}

const entries = [...files].sort(([a], [b]) => a.localeCompare(b));
const total = entries.reduce((n, [, f]) => n + statSync(f).size, 0);
console.log(`${entries.length} files, ${mb(total)}, from ${source}${skipped.length ? `; left out ${skipped.length}:` : ""}`);
for (const s of skipped.slice(0, 20)) console.log(`  - ${s}`);
if (skipped.length > 20) console.log(`  … and ${skipped.length - 20} more`);

const manifest = {};
let sent = 0;
let sentBytes = 0;
let same = 0;
let done = 0;
const started = Date.now();
const queue = entries.slice();
async function worker() {
  for (;;) {
    const next = queue.shift();
    if (!next) return;
    const [rel, file] = next;
    const bytes = readFileSync(file);
    const sum = createHash("md5").update(bytes).digest("hex");
    manifest[rel] = { size: bytes.length, md5: sum };
    if (before[rel]?.md5 === sum) same++;
    else if (checkOnly) sent++, (sentBytes += bytes.length);
    else if ((await there(rel)) === sum) same++;
    else {
      let tries = 0;
      for (;;) {
        try {
          await send(rel, bytes);
          break;
        } catch (e) {
          if (++tries >= 3) throw e;
          await new Promise((r) => setTimeout(r, 1000 * tries));
        }
      }
      sent++;
      sentBytes += bytes.length;
    }
    if (++done % 500 === 0) console.log(`  ${done} of ${entries.length} (${mb(sentBytes)} ${checkOnly ? "to send" : "sent"}, ${Math.round((Date.now() - started) / 1000)} s)`);
  }
}
await Promise.all(Array.from({ length: 12 }, worker));

const gone = Object.keys(before).filter((rel) => !manifest[rel]).length;
if (checkOnly) {
  console.log(`Would send ${sent} files (${mb(sentBytes)}); ${same} are there already${gone ? `; ${gone} would leave the list` : ""}. Nothing was sent.`);
  process.exit(0);
}
const body = Buffer.from(JSON.stringify({ updated: new Date().toISOString(), files: manifest }));
await send("manifest.json", body);
console.log(`Sent ${sent} files (${mb(sentBytes)}) in ${Math.round((Date.now() - started) / 1000)} s; ${same} were there already${gone ? `; ${gone} left the list` : ""}. The list names ${entries.length}.`);
