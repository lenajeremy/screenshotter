/**
 * What differs between macOS, Windows and Linux, in one place: where apps keep their files, what a
 * local file looks like when a board points at one, and how to show a file or open a link with the
 * system's own tools.
 */
import { execFile } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const IS_MAC = process.platform === "darwin";
export const IS_WIN = process.platform === "win32";

/** The computer, as the app's words name it ("this Mac", "this PC"). */
export const THIS_COMPUTER = IS_MAC ? "this Mac" : IS_WIN ? "this PC" : "this computer";
/** The system's file browser, as its menus name it. */
export const FILE_MANAGER = IS_MAC ? "Finder" : IS_WIN ? "File Explorer" : "the file manager";

/**
 * Where apps keep their own files for this person: ~/Library/Application Support on macOS,
 * %APPDATA% on Windows, $XDG_CONFIG_HOME (or ~/.config) elsewhere. Electron's appData is the same.
 */
export function appDataDir(): string {
  if (IS_MAC) return path.join(os.homedir(), "Library", "Application Support");
  if (IS_WIN) return process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming");
  return process.env.XDG_CONFIG_HOME || path.join(os.homedir(), ".config");
}

/**
 * A reference to a file on this computer, as boards and CSS hold them: an absolute path (/Users/…,
 * C:\Users\…, C:/Users/…, \\server\share\…), ~/…, or a file: URL. The Studio's own addresses
 * (/api/…) aren't files.
 */
export const LOCAL_REF = /^(\/|~|file:|[a-z]:[\\/]|\\\\)/i;
export const isLocalRef = (src: string) => LOCAL_REF.test(src) && !/^\/api\//.test(src);

/** A file: URL (file:///C:/x.png, file:///Users/x.png) or a path, as a path on this computer. */
export function fromFileRef(src: string): string {
  if (!/^file:/i.test(src)) return src;
  try {
    return fileURLToPath(src);
  } catch {
    // Not a well-formed URL (a space, a stray %): the path after the scheme, as before.
    return src.replace(/^file:\/\//i, "").replace(/^\/([a-z]:[\\/])/i, "$1");
  }
}

/**
 * A path as a board keeps it: on Windows with forward slashes (C:/Users/…), which Windows takes
 * everywhere and which CSS, HTML and JSON leave alone (in CSS a backslash starts an escape).
 */
export const portablePath = (p: string) => (IS_WIN ? p.replace(/\\/g, "/") : p);

/** The file's name, whichever way its folders are separated. */
export const baseName = (p: string) => p.split(/[\\/]/).pop() ?? p;

const quiet = (cmd: string, args: string[]) =>
  new Promise<void>((done, fail) => execFile(cmd, args, { timeout: 15_000, windowsHide: true }, (err) => (err && !(IS_WIN && cmd === "explorer.exe") ? fail(err) : done())));

/** Show a file in Finder / File Explorer, selected. */
export function revealFile(file: string): Promise<void> {
  // explorer.exe answers 1 even when it worked, so its exit code says nothing.
  if (IS_WIN) return quiet("explorer.exe", [`/select,${path.win32.normalize(file)}`]);
  if (IS_MAC) return quiet("open", ["-R", file]);
  return quiet("xdg-open", [path.dirname(file)]);
}

/** Open a web address in the person's browser. */
export function openExternal(url: string): Promise<void> {
  if (!/^https?:\/\//i.test(url)) return Promise.reject(new Error(`Not a web address: ${url}`));
  // rundll32's URL handler takes the address as one argument, with no shell to read & or ^ in it.
  if (IS_WIN) return quiet("rundll32.exe", ["url.dll,FileProtocolHandler", url]);
  return quiet(IS_MAC ? "open" : "xdg-open", [url]);
}
