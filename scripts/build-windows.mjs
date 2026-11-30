#!/usr/bin/env node
/**
 * Build the Windows app and its installer.
 *
 *   npm run desktop:build:win                    the app, then build/<name>-Setup-<version>-<arch>.exe
 *   node scripts/build-windows.mjs --stage       only the app (so its .exe can be signed first)
 *   node scripts/build-windows.mjs --installer   only the installer, from the app staged before
 *   --arch=x64 | --arch=arm64                    (default x64)
 *   SCREENSHOTTER_APP_NAME=<name>                another copy, with its own name (default Glassine)
 *
 * The app, build/win-<arch>/<name>/, is Electron's own Windows build made this one: electron.exe
 * renamed <name>.exe and given the app's icon and version (resedit: no Wine needed), the desktop
 * code in resources/app, the engine (dist/ and its production dependencies, none of them native) in
 * resources/engine. The installer is NSIS's (makensis: Homebrew's or apt's on a Mac or Linux,
 * NSIS's own on Windows), from scripts/windows/installer.nsi: per person, in
 * %LOCALAPPDATA%\Programs\<name>, with no administrator rights asked for.
 *
 * It runs on Windows (with Electron's Windows build from node_modules) or on a Mac or Linux (it's
 * downloaded once, checked against the checksums the electron package carries).
 */
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import * as ResEdit from "resedit";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
const NAME = (process.env.SCREENSHOTTER_APP_NAME || "Glassine").replace(/[^A-Za-z0-9 ._-]/g, "");
const PRODUCT = (process.env.SCREENSHOTTER_PRODUCT_NAME || NAME).replace(/[^A-Za-z0-9 ._-]/g, "");
// The same id desktop/main.js gives Windows (app.setAppUserModelId) for notifications and the taskbar.
const APP_ID = `com.screenshotter.${NAME.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
const EXE = `${NAME}.exe`;
const ARCH = process.argv.find((a) => a.startsWith("--arch="))?.split("=")[1] || process.env.SCREENSHOTTER_ARCH || "x64";
if (ARCH !== "x64" && ARCH !== "arm64") throw new Error(`Unsupported arch "${ARCH}". Use --arch=x64 or --arch=arm64.`);
const ONLY_STAGE = process.argv.includes("--stage");
const ONLY_INSTALLER = process.argv.includes("--installer");
const ELECTRON_VER = JSON.parse(readFileSync(path.join(root, "node_modules", "electron", "package.json"), "utf8")).version;
const STAGE = path.join(root, "build", `win-${ARCH}`, NAME);
const ICON = path.join(root, "build", `win-${ARCH}`, "app.ico");
const SETUP = path.join(root, "build", `${NAME}-Setup-${pkg.version}-${ARCH}.exe`);

const step = (s) => console.log(`\n▸ ${s}`);
const run = (cmd, args, opts = {}) => {
  const r = spawnSync(cmd, args, { cwd: root, stdio: "inherit", shell: false, ...opts });
  if (r.error) throw r.error;
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(" ")} failed (${r.status})`);
};
const sha256 = (file) => createHash("sha256").update(readFileSync(file)).digest("hex");
const size = (p) => (statSync(p).isDirectory() ? readdirSync(p).reduce((n, f) => n + size(path.join(p, f)), 0) : statSync(p).size);
const mb = (n) => `${(n / 1024 / 1024).toFixed(1)} MB`;

/** Electron's Windows build: node_modules' own on a Windows PC of the same kind, else downloaded once and checked. */
function electronDist() {
  if (process.platform === "win32" && process.arch === ARCH) {
    const local = path.join(root, "node_modules", "electron", "dist");
    if (!existsSync(path.join(local, "electron.exe"))) throw new Error(`Electron isn't installed (${local}): npm install first.`);
    return local;
  }
  const zipName = `electron-v${ELECTRON_VER}-win32-${ARCH}.zip`;
  const dir = path.join(root, "build", "electron-cache", `v${ELECTRON_VER}-win32-${ARCH}`);
  if (existsSync(path.join(dir, "electron.exe"))) return dir;
  const want = JSON.parse(readFileSync(path.join(root, "node_modules", "electron", "checksums.json"), "utf8"))[zipName];
  if (!want) throw new Error(`The electron package has no checksum for ${zipName}.`);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const zip = path.join(dir, zipName);
  step(`Downloading Electron v${ELECTRON_VER} (win32-${ARCH})`);
  run("curl", ["-fSL", "--retry", "3", "-o", zip, `https://github.com/electron/electron/releases/download/v${ELECTRON_VER}/${zipName}`]);
  if (sha256(zip) !== want) throw new Error(`${zipName} doesn't match its checksum: not used.`);
  if (process.platform === "win32") run("tar", ["-xf", zip, "-C", dir]);
  else run("unzip", ["-q", zip, "-d", dir]);
  rmSync(zip, { force: true });
  if (!existsSync(path.join(dir, "electron.exe"))) throw new Error(`No electron.exe in ${zipName}.`);
  return dir;
}

/** An .ico of PNGs (Windows Vista and later read them at every size), largest last. */
function writeIco(file, pngs) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(pngs.length, 4);
  const entries = [];
  let offset = 6 + 16 * pngs.length;
  for (const { size: s, data } of pngs) {
    const e = Buffer.alloc(16);
    e.writeUInt8(s >= 256 ? 0 : s, 0);
    e.writeUInt8(s >= 256 ? 0 : s, 1);
    e.writeUInt8(0, 2);
    e.writeUInt8(0, 3);
    e.writeUInt16LE(1, 4);
    e.writeUInt16LE(32, 6);
    e.writeUInt32LE(data.length, 8);
    e.writeUInt32LE(offset, 12);
    entries.push(e);
    offset += data.length;
  }
  writeFileSync(file, Buffer.concat([header, ...entries, ...pngs.map((p) => p.data)]));
}

/**
 * The app's icon at each size Windows asks for, drawn by the engine's headless browser from
 * app/icon.svg. The Mac's icon sits inside Apple's grid with a margin around it; Windows' icons fill
 * their square, so it's cropped to the rounded square (and its shadow).
 */
async function drawIcons() {
  const svg = readFileSync(path.join(root, "app", "icon.svg"), "utf8").replace(/viewBox="0 0 1024 1024"/, 'viewBox="92 92 840 840"').replace(/ width="1024" height="1024"/, ' width="100%" height="100%"');
  const { newPage, closeBrowser } = await import(pathToFileURL(path.join(root, "dist", "render", "browser.js")).href);
  const pngs = [];
  try {
    for (const s of [16, 20, 24, 32, 40, 48, 64, 96, 128, 256]) {
      const page = await newPage();
      await page.setViewport({ width: s, height: s, deviceScaleFactor: 1 });
      await page.setContent(`<html><body style="margin:0;background:transparent"><div style="width:${s}px;height:${s}px">${svg}</div></body></html>`);
      pngs.push({ size: s, data: Buffer.from(await page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: s, height: s } })) });
      await page.close();
    }
  } finally {
    await closeBrowser();
  }
  return pngs;
}

/** <name>.exe: the app's icon, and its name and version where Windows shows them (Task Manager, Properties). */
function brandExe(file, ico) {
  const exe = ResEdit.NtExecutable.from(readFileSync(file), { ignoreCert: true });
  const res = ResEdit.NtExecutableResource.from(exe);
  const groups = ResEdit.Resource.IconGroupEntry.fromEntries(res.entries);
  if (groups.length !== 1) throw new Error(`Expected one icon in ${path.basename(file)}, found ${groups.length}.`);
  const icons = ResEdit.Data.IconFile.from(readFileSync(ico)).icons.map((i) => i.data);
  ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries, groups[0].id, groups[0].lang, icons);
  const [vi] = ResEdit.Resource.VersionInfo.fromEntries(res.entries);
  const [major, minor, patch] = pkg.version.split(/[.-]/).map((n) => parseInt(n, 10) || 0);
  const lang = { lang: 1033, codepage: 1200 };
  // Electron's own words go (and its Squirrel marker: this app is installed by NSIS, not Squirrel).
  for (const l of vi.getAllLanguagesForStringValues()) for (const k of ["OriginalFilename", "InternalName", "CompanyName", "LegalCopyright", "FileDescription", "ProductName", "SquirrelAwareVersion"]) vi.removeStringValue(l, k);
  vi.setStringValues(lang, {
    ProductName: PRODUCT,
    FileDescription: PRODUCT,
    CompanyName: PRODUCT,
    LegalCopyright: `${PRODUCT} — design with your agent.`,
    OriginalFilename: EXE,
    InternalName: NAME,
    FileVersion: pkg.version,
    ProductVersion: pkg.version,
  });
  vi.setFileVersion(major, minor, patch, 0, 1033);
  vi.setProductVersion(major, minor, patch, 0, 1033);
  vi.outputToResourceEntries(res.entries);
  res.outputResource(exe);
  writeFileSync(file, Buffer.from(exe.generate()));
}

async function stage() {
  const dist = electronDist();
  step("Building the engine and Studio UI");
  run(process.platform === "win32" ? "npm.cmd" : "npm", ["run", "build"], { shell: process.platform === "win32" });

  step(`Assembling build/win-${ARCH}/${NAME} from Electron ${ELECTRON_VER} (win32-${ARCH})`);
  rmSync(STAGE, { recursive: true, force: true }); // only this generated folder
  mkdirSync(STAGE, { recursive: true });
  cpSync(dist, STAGE, { recursive: true });
  renameSync(path.join(STAGE, "electron.exe"), path.join(STAGE, EXE));
  const resources = path.join(STAGE, "resources");
  rmSync(path.join(resources, "default_app.asar"), { force: true });

  // The desktop code, where Electron looks for an app.
  const appDir = path.join(resources, "app");
  mkdirSync(appDir, { recursive: true });
  for (const f of ["main.js", "preload.cjs"]) cpSync(path.join(root, "desktop", f), path.join(appDir, f));
  writeFileSync(path.join(appDir, "package.json"), JSON.stringify({ name: NAME.toLowerCase().replace(/[^a-z0-9]+/g, "-"), productName: NAME, displayName: PRODUCT, version: pkg.version, main: "main.js", type: "module" }, null, 2));

  // Engine: compiled JS (no source maps), docs, and production dependencies (pure JS and WebAssembly).
  const engine = path.join(resources, "engine");
  mkdirSync(engine, { recursive: true });
  cpSync(path.join(root, "dist"), path.join(engine, "dist"), { recursive: true, filter: (src) => !src.endsWith(".map") });
  for (const f of ["package.json", "README.md", "CHANGELOG.md"]) cpSync(path.join(root, f), path.join(engine, f));
  const prod = execFileSync(process.platform === "win32" ? "npm.cmd" : "npm", ["ls", "--omit=dev", "--all", "--parseable"], { cwd: root, encoding: "utf8", shell: process.platform === "win32" })
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && l !== root && l.includes(`${path.sep}node_modules${path.sep}`));
  const skip = /\.(map|d\.ts|d\.mts|d\.cts|md|markdown)$|[/\\](test|tests|__tests__|docs|example|examples)[/\\]/i;
  for (const dir of new Set(prod)) {
    cpSync(dir, path.join(engine, path.relative(root, dir)), {
      recursive: true,
      filter: (src) => {
        const inner = path.relative(dir, src);
        if (inner.split(path.sep).includes("node_modules")) return false;
        if (/\.node$/.test(inner)) throw new Error(`${path.relative(root, src)} is native code built for ${process.platform}: it can't go in the Windows app.`);
        return !skip.test(inner) || /LICENSE/i.test(inner);
      },
    });
  }

  step("Drawing the app icon");
  const pngs = await drawIcons();
  writeIco(ICON, pngs);
  cpSync(ICON, path.join(resources, "icon.ico"));
  // Notifications show the app by this picture (the installer registers it with Windows).
  writeFileSync(path.join(resources, "icon.png"), pngs.find((p) => p.size === 256).data);

  step(`Giving ${EXE} its icon and version`);
  brandExe(path.join(STAGE, EXE), ICON);
  console.log(`\n✓ Staged build/win-${ARCH}/${NAME} (${mb(size(STAGE))}: engine ${mb(size(engine))})`);
}

function makensis() {
  const candidates = process.platform === "win32" ? [path.join(process.env["ProgramFiles(x86)"] ?? "C:\\Program Files (x86)", "NSIS", "makensis.exe"), path.join(process.env.ProgramFiles ?? "C:\\Program Files", "NSIS", "makensis.exe"), "makensis.exe"] : ["makensis"];
  for (const c of candidates) {
    const r = spawnSync(c, ["-VERSION"], { encoding: "utf8" });
    if (r.status === 0) return c;
  }
  throw new Error(process.platform === "win32" ? "NSIS isn't installed: choco install nsis (or nsis.sourceforge.io)." : "makensis isn't installed: brew install makensis (or apt install nsis).");
}

function installer() {
  if (!existsSync(path.join(STAGE, EXE))) throw new Error(`No staged app at ${path.relative(root, STAGE)}: run with --stage first.`);
  step(`Making the installer with NSIS (${path.relative(root, SETUP)})`);
  const [major, minor, patch] = pkg.version.split(/[.-]/).map((n) => parseInt(n, 10) || 0);
  const defines = { NAME, PRODUCT, VERSION: pkg.version, VERSION4: `${major}.${minor}.${patch}.0`, APP_ID, EXE, ARCH, STAGE, ICON, OUT: SETUP };
  rmSync(SETUP, { force: true });
  run(makensis(), ["-V2", "-INPUTCHARSET", "UTF8", ...Object.entries(defines).map(([k, v]) => `-D${k}=${v}`), path.join(root, "scripts", "windows", "installer.nsi")]);
  console.log(`\n✓ Built ${path.relative(root, SETUP)} (${mb(statSync(SETUP).size)}), sha256 ${sha256(SETUP)}`);
}

if (!ONLY_INSTALLER) await stage();
if (!ONLY_STAGE) installer();
