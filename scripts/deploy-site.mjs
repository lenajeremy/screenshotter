#!/usr/bin/env node
/**
 * Deploy the Glassine landing site + Downloads page + signed Apple Silicon & Intel DMGs to Pier
 * (`glassine-landing.thesunset.live`).
 *
 * Stages `site/` into a temporary folder outside the git repo so root `.gitignore`'s `*.dmg` rule
 * does not strip `Glassine.dmg` / `Glassine-Intel.dmg` during `pier deploy`, while excluding legacy
 * Screenshotter DMGs, `.vercel`, and render sidecars.
 */
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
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
