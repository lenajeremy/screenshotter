#!/usr/bin/env node
/**
 * Release the installers: put the Apple Silicon and Intel disk images, the Windows installer
 * (scripts/release-windows.mjs puts it in site/downloads) and their list, site/downloads/manifest.json,
 * in the Glassine project's bucket on Pier, under downloads/. The website (glassine.thesunset.live,
 * served by the Glassine server, server/src/site.ts) sends its download links into the bucket and
 * reads the list from there, within a minute of this.
 *
 * (Until 1 December 2026 the installers were on a Pier project of their own, glassine-landing, and
 * this deployed them there. That project is gone.)
 *
 * Needs the bucket's keys: STORAGE_BUCKET, STORAGE_ENDPOINT, STORAGE_ACCESS_KEY_ID,
 * STORAGE_SECRET_ACCESS_KEY and STORAGE_REGION, from the environment or the repo's .env.
 *
 * Only the files the list names go up, each checked against the list's SHA-256 first, and each
 * before the list itself, so the list never names a file the bucket hasn't got. A file already there
 * with the same bytes isn't sent again. `--check` only says what's there and what would go up.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dir = path.join(root, "site", "downloads");
const checkOnly = process.argv.includes("--check");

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
  retries: 2,
});
const bucketUrl = `${process.env.STORAGE_ENDPOINT.trim().replace(/\/$/, "")}/${encodeURIComponent(process.env.STORAGE_BUCKET.trim())}`;
const keyUrl = (name) => `${bucketUrl}/downloads/${encodeURIComponent(name)}`;

const TYPES = { ".dmg": "application/x-apple-diskimage", ".exe": "application/vnd.microsoft.portable-executable", ".json": "application/json" };
const mb = (n) => `${(n / 1048576).toFixed(1)} MB`;

/** What the bucket has under that name: its MD5 (R2's ETag for a file sent in one piece), or null. */
async function there(name) {
  const res = await aws.fetch(keyUrl(name), { method: "HEAD" });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`The bucket couldn't look for downloads/${name} (${res.status}).`);
  // A small file can come back with a weak tag (W/"…"): the same MD5.
  return (res.headers.get("etag") ?? "").replace(/^W\//i, "").replace(/"/g, "").toLowerCase();
}

async function send(name, bytes, headers) {
  const res = await aws.fetch(keyUrl(name), {
    method: "PUT",
    body: bytes,
    headers: { ...headers, "Content-Type": TYPES[path.extname(name)] ?? "application/octet-stream", "X-Amz-Content-Sha256": createHash("sha256").update(bytes).digest("hex") },
  });
  const text = await res.text().catch(() => "");
  if (!res.ok) throw new Error(`The bucket refused downloads/${name} (${res.status}${text ? `: ${text.slice(0, 200)}` : ""}).`);
  const etag = (res.headers.get("etag") ?? "").replace(/"/g, "").toLowerCase();
  const md5 = createHash("md5").update(bytes).digest("hex");
  if (etag && /^[a-f0-9]{32}$/.test(etag) && etag !== md5) throw new Error(`The bucket kept something other than downloads/${name}.`);
}

const listBytes = readFileSync(path.join(dir, "manifest.json"));
const list = JSON.parse(listBytes.toString("utf8"));
const builds = Object.entries(list.builds ?? {});
if (!builds.length) throw new Error("site/downloads/manifest.json lists no builds.");

for (const [id, build] of builds) {
  const file = path.join(dir, build.file);
  if (!existsSync(file)) throw new Error(`${build.file} (${id}) is in the list but not in site/downloads.`);
  const bytes = readFileSync(file);
  const sha = createHash("sha256").update(bytes).digest("hex");
  if (build.sha256 && sha !== build.sha256) throw new Error(`${build.file} isn't the build the list describes (its SHA-256 is ${sha}, the list's ${build.sha256}).`);
  const have = await there(build.file);
  if (have === createHash("md5").update(bytes).digest("hex")) {
    console.log(`${build.file}: already there (${mb(bytes.length)})`);
    continue;
  }
  if (checkOnly) {
    console.log(`${build.file}: would go up (${mb(bytes.length)})${have === null ? "" : ", replacing what's there"}`);
    continue;
  }
  const t = Date.now();
  process.stdout.write(`${build.file}: sending ${mb(bytes.length)}… `);
  await send(build.file, bytes, { "Content-Disposition": `attachment; filename="${build.file}"` });
  console.log(`done in ${((Date.now() - t) / 1000).toFixed(0)} s`);
}

if (checkOnly) {
  console.log(`manifest.json: ${(await there("manifest.json")) === createHash("md5").update(listBytes).digest("hex") ? "already there" : "would go up"} (version ${list.version})`);
} else {
  await send("manifest.json", listBytes, { "Cache-Control": "no-cache" });
  console.log(`manifest.json: sent (version ${list.version}). The website shows it within a minute.`);
}
