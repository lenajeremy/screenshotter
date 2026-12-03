#!/usr/bin/env node
/**
 * Put a Windows installer on the Downloads page: site/downloads/<name>-Setup.exe, and its entry in
 * site/downloads/manifest.json (builds["win-x64"]: its own version, size, SHA-256, signed or not),
 * which the Windows page shows and the Windows app's updater reads. Publish with
 * `node scripts/deploy-site.mjs`.
 *
 *   node scripts/release-windows.mjs                 the installer built here (build/<name>-Setup-<version>-x64.exe)
 *   node scripts/release-windows.mjs <setup.exe>     that one
 *   node scripts/release-windows.mjs --ci [run-id]   the one the Windows workflow built (signed, once
 *                                                    signing is set up): the latest successful run, or that run
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as ResEdit from "resedit";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
const NAME = (process.env.SCREENSHOTTER_APP_NAME || "Glassine").replace(/[^A-Za-z0-9 ._-]/g, "");
const args = process.argv.slice(2);

let setup;
let tmp;
if (args[0] === "--ci") {
  tmp = mkdtempSync(path.join(tmpdir(), "glassine-windows-release-"));
  const run = args[1] || execFileSync("gh", ["run", "list", "--workflow", "Windows", "--status", "success", "--limit", "1", "--json", "databaseId", "--jq", ".[0].databaseId"], { cwd: root, encoding: "utf8" }).trim();
  if (!run) throw new Error("No successful run of the Windows workflow to take the installer from.");
  execFileSync("gh", ["run", "download", run, "--name", "glassine-windows-x64", "--dir", tmp], { cwd: root, stdio: "inherit" });
  const find = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? find(path.join(dir, d.name)) : /-Setup-.*\.exe$/.test(d.name) ? [path.join(dir, d.name)] : []));
  setup = find(tmp)[0];
  if (!setup) throw new Error(`Run ${run} kept no installer.`);
  console.log(`From run ${run}: ${path.basename(setup)}`);
} else setup = path.resolve(args[0] || path.join(root, "build", `${NAME}-Setup-${pkg.version}-x64.exe`));
if (!existsSync(setup)) throw new Error(`No installer at ${setup}: npm run desktop:build:win first, or --ci.`);

const version = /-Setup-(\d+\.\d+\.\d+(?:-[\w.]+)?)-x64\.exe$/.exec(setup)?.[1] ?? pkg.version;
const bytes = readFileSync(setup);
// Signed: it carries an Authenticode certificate (resedit refuses to read one that does, unless told to ignore it).
let signed = "unsigned";
try {
  ResEdit.NtExecutable.from(bytes);
} catch {
  signed = "signed";
}

const downloads = path.join(root, "site", "downloads");
const file = `${NAME}-Setup.exe`;
copyFileSync(setup, path.join(downloads, file));
const manifestPath = path.join(downloads, "manifest.json");
const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, "utf8")) : { app: NAME, version, builds: {} };
manifest.builds ??= {};
manifest.builds["win-x64"] = {
  file,
  arch: "x64",
  label: "Windows",
  version,
  bytes: bytes.length,
  sizeMB: Number((bytes.length / 1024 / 1024).toFixed(1)),
  sha256: createHash("sha256").update(bytes).digest("hex"),
  minWindows: "10",
  signed,
};
manifest.updatedAt = new Date().toISOString();
writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
if (tmp) rmSync(tmp, { recursive: true, force: true });
console.log(`✓ site/downloads/${file}: ${NAME} ${version} for Windows, ${manifest.builds["win-x64"].sizeMB} MB, ${signed}. Publish with node scripts/deploy-site.mjs.`);
