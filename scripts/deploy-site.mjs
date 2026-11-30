#!/usr/bin/env node
/**
 * Deploy the signed Apple Silicon & Intel DMGs, the Windows installer (scripts/release-windows.mjs puts
 * it in site/downloads) and their manifest to Pier's `glassine-landing`
 * project (`glassine-landing.thesunset.live`). The website itself is served by the Glassine server
 * at glassine.thesunset.live (server/scripts/site.mjs copies it there), so every page here becomes a
 * redirect to the same page on that address; the installers stay here, where its Downloads links
 * point.
 *
 * Stages `site/` into a temporary folder outside the git repo so root `.gitignore`'s `*.dmg` rule
 * does not strip `Glassine.dmg` / `Glassine-Intel.dmg` during `pier deploy`, while excluding legacy
 * Screenshotter DMGs, `.vercel`, and render sidecars.
 */
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const siteDir = path.join(root, "site");
const stage = mkdtempSync(path.join(tmpdir(), "glassine-landing-deploy-"));

const SKIP_DIRS = new Set([".vercel", ".git", "sources", "demo"]);
const SKIP_FILES = (rel) => {
  if (rel.endsWith(".mockup.json") || rel === ".gitignore" || rel === ".vercelignore") return true;
  if (/^downloads\/Screenshotter.*\.dmg$/i.test(rel)) return true;
  if (/^downloads\/Glassine-(arm64|x64)\.dmg$/i.test(rel)) return true;
  return false;
};

try {
  cpSync(siteDir, stage, {
    recursive: true,
    filter: (src) => {
      const rel = path.relative(siteDir, src).split(path.sep).join("/");
      if (!rel) return true;
      const parts = rel.split("/");
      if (parts.some((p) => SKIP_DIRS.has(p))) return false;
      if (SKIP_FILES(rel)) return false;
      return true;
    },
  });

  // Every page: a redirect to the same page on the site's own address (old pages: its home).
  const SITE = "https://glassine.thesunset.live";
  const MOVED = new Set(["index.html", "downloads/index.html", "downloads/windows/index.html"]);
  const pages = (dir) => readdirSync(dir).flatMap((n) => {
    const full = path.join(dir, n);
    return statSync(full).isDirectory() ? pages(full) : n.endsWith(".html") ? [full] : [];
  });
  for (const file of pages(stage)) {
    const rel = path.relative(stage, file).split(path.sep).join("/");
    const to = `${SITE}/${MOVED.has(rel) ? rel.replace(/index\.html$/, "") : ""}`;
    writeFileSync(
      file,
      `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Glassine</title><link rel="canonical" href="${to}"><meta http-equiv="refresh" content="0; url=${to}"><script>location.replace(${JSON.stringify(to)} + location.hash)</script></head><body><p>Glassine has moved to <a href="${to}">${to}</a>.</p></body></html>\n`,
    );
  }

  // Ensure Pier project config points to glassine-landing.
  const pierDir = path.join(stage, ".pier");
  mkdirSync(pierDir, { recursive: true });
  if (!existsSync(path.join(pierDir, "project.json"))) {
    writeFileSync(path.join(pierDir, "project.json"), JSON.stringify({ project: "glassine-landing", server: "https://pier.thesunset.live" }, null, 2) + "\n");
  }

  const r = spawnSync("pier", ["deploy", stage, "--prod"], { stdio: "inherit" });
  if (r.error) throw r.error;
  if (r.status !== 0) process.exit(r.status ?? 1);
} finally {
  rmSync(stage, { recursive: true, force: true });
}
