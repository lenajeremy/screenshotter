#!/usr/bin/env node
/**
 * Package build/Screenshotter.app as a drag-to-Applications disk image, for the website's
 * Download button.
 *
 *   npm run app:dmg                      → build/Screenshotter-<version>.dmg and site/downloads/Screenshotter.dmg
 *   npm run desktop:dmg                  the same with the Electron app (scripts/build-desktop.mjs)
 *
 * With a Developer ID certificate in the keychain, the app and the disk image are signed with it.
 * With notarization credentials saved too, the image is notarized and stapled, so it opens on any
 * Mac without a warning. Save them once with:
 *
 *   xcrun notarytool store-credentials screenshotter --apple-id <you@example.com> --team-id <TEAMID>
 *
 * (it asks for an app-specific password from account.apple.com). See scripts/signing.mjs.
 *
 * Before anything is built, the checks run (npm run test:board, test:figma, then test:ui in
 * Chromium and WebKit) against a throwaway library; a failure stops the release.
 * SCREENSHOTTER_SKIP_TESTS=1 skips them.
 */
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, cpSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { notaryAuth, signingIdentity } from "./signing.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const run = (cmd, args) => {
  const r = spawnSync(cmd, args, { cwd: root, stdio: "inherit" });
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(" ")} failed (${r.status})`);
};
const version = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8")).version;
// The app's name (SCREENSHOTTER_APP_NAME, as the desktop build takes it): Glassine's disk image is Glassine's.
const NAME = process.env.SCREENSHOTTER_APP_NAME || "Screenshotter";

// The Studio's checks first, against a library of their own (never yours): a failure stops here.
if (process.env.SCREENSHOTTER_SKIP_TESTS !== "1") {
  const scratch = mkdtempSync(path.join(tmpdir(), "screenshotter-release-checks-"));
  mkdirSync(path.join(scratch, "library"), { recursive: true });
  const env = {
    ...process.env,
    SCREENSHOTTER_STUDIO_FILE: path.join(scratch, "studio.json"),
    SCREENSHOTTER_SEEN_FILE: path.join(scratch, "seen.json"),
    SCREENSHOTTER_STYLE_FILE: path.join(scratch, "style.json"),
    SCREENSHOTTER_OUTPUT_DIR: path.join(scratch, "library"),
  };
  try {
    for (const script of ["build", "test:board", "test:figma", "test:ui"]) {
      const r = spawnSync("npm", ["run", script], { cwd: root, stdio: "inherit", env });
      if (r.status !== 0) throw new Error(`npm run ${script} failed: the release stops here. Fix it, or set SCREENSHOTTER_SKIP_TESTS=1 to release anyway.`);
    }
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

// --electron: the desktop app made with Electron (scripts/build-desktop.mjs) instead of the Swift one.
const ELECTRON = process.argv.includes("--electron");
const archArg = process.argv.find((a) => a.startsWith("--arch="))?.split("=")[1];
const ARCH = archArg || process.env.SCREENSHOTTER_ARCH || process.arch;
const CROSS = ELECTRON && ARCH !== process.arch;
const passArgs = process.argv.slice(2).filter((a) => a !== "--electron");
run("node", [ELECTRON ? "scripts/build-desktop.mjs" : "scripts/build-app.mjs", ...passArgs]);
const app = path.join(root, "build", `${CROSS ? `${NAME}-${ARCH}` : NAME}.app`);
if (!existsSync(app)) throw new Error(`${path.relative(root, app)} is missing`);
// The Electron app, as built, on a throwaway library: it starts, its calls answer, it quits.
if (ELECTRON && !CROSS && process.env.SCREENSHOTTER_SKIP_TESTS !== "1") run("npx", ["tsx", "scripts/desktop-check.ts", "--app"]);
// Stage the app next to an Applications shortcut, so the window says what to do.
// Inside the DMG volume, always name the bundle `${NAME}.app` regardless of target arch.
const stage = path.join(mkdtempSync(path.join(tmpdir(), "screenshotter-dmg-")), NAME);
mkdirSync(stage, { recursive: true });
cpSync(app, path.join(stage, `${NAME}.app`), { recursive: true, verbatimSymlinks: true });
symlinkSync("/Applications", path.join(stage, "Applications"));

const dmgName = ELECTRON ? `${NAME}-${version}-${ARCH}.dmg` : `${NAME}-${version}.dmg`;
const dmg = path.join(root, "build", dmgName);
rmSync(dmg, { force: true });
run("hdiutil", ["create", "-volname", NAME, "-srcfolder", stage, "-ov", "-format", "ULMO", dmg]);
rmSync(path.dirname(stage), { recursive: true, force: true });

const identity = signingIdentity();
let state = "ad-hoc signed";
if (identity) {
  run("codesign", ["--force", "--timestamp", "--sign", identity, dmg]);
  state = "signed";
  const auth = notaryAuth();
  if (auth) {
    console.log("\n▸ Notarizing with Apple (a few minutes)");
    run("xcrun", ["notarytool", "submit", dmg, ...auth, "--wait"]);
    run("xcrun", ["stapler", "staple", dmg]);
    state = "signed and notarized";
    // Notarized, it can be offered as an update: sign it with the update key and write the feed.
    // Only Screenshotter has a feed: another name's image is a download, not an update for Screenshotter's users.
    if (NAME === "Screenshotter") run("node", [path.join(root, "scripts", "release-feed.mjs")]);
  }
}

const site = path.join(root, "site", "downloads");
mkdirSync(site, { recursive: true });
// Canonical filenames: `<Name>.dmg` (Apple Silicon) and `<Name>-Intel.dmg` (Intel x86_64) to avoid duplicate DMG uploads.
const siteArchFile = ELECTRON && ARCH === "x64" ? `${NAME}-Intel.dmg` : `${NAME}.dmg`;
copyFileSync(dmg, path.join(site, siteArchFile));
// Update site/downloads/manifest.json with exact version, sizes, and SHA-256 checksums.
const bytes = statSync(dmg).size;
const sha256 = createHash("sha256").update(readFileSync(dmg)).digest("hex");
const manifestPath = path.join(site, "manifest.json");
let manifest = { app: NAME, version, updatedAt: new Date().toISOString(), builds: {} };
try {
  const prev = JSON.parse(readFileSync(manifestPath, "utf8"));
  if (prev && typeof prev === "object" && prev.builds) manifest = { ...prev, app: NAME, version, updatedAt: new Date().toISOString() };
} catch {}
manifest.builds[ARCH] = {
  file: siteArchFile,
  arch: ARCH === "x64" ? "x86_64" : "arm64",
  label: ARCH === "x64" ? "Intel Mac" : "Apple Silicon",
  bytes,
  sizeMB: Number((bytes / 1024 / 1024).toFixed(1)),
  sha256,
  minMacOS: "13.0",
  signed: state,
};
writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");

const mb = (bytes / 1024 / 1024).toFixed(1);
console.log(`\n✓ ${path.relative(root, dmg)} (${mb} MB, ${state}), copied to site/downloads/${siteArchFile}`);
if (identity && state === "signed") {
  console.log("  Not notarized: macOS will still warn people who download it. To notarize, either:");
  console.log("    name a notarytool profile you've already saved: SCREENSHOTTER_NOTARY_PROFILE=<name> npm run app:dmg");
  console.log("    use an App Store Connect API key: SCREENSHOTTER_NOTARY_KEY=<AuthKey_….p8> SCREENSHOTTER_NOTARY_KEY_ID=<id> SCREENSHOTTER_NOTARY_ISSUER=<issuer> npm run app:dmg");
  console.log("    or save a profile: xcrun notarytool store-credentials screenshotter --apple-id <your Apple ID> --team-id " + (/\(([A-Z0-9]{10})\)$/.exec(identity)?.[1] ?? "<TEAMID>"));
}
