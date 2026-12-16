/**
 * Names and folders the tools use. Only cacheDir is a real folder (the design library's pictures,
 * re-made whenever it's missing); the library folder is made up, for files in memory (../memory-fs.ts).
 */
import { mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

export const fileNameOf = (name: string): string => name.replace(/[/\\:*?"<>|\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim().replace(/\.+$/, "").slice(0, 80) || "layer";
export const slug = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
export const timestamp = (): string => `${new Date().toISOString().replace(/[:.]/g, "-")}-${Math.random().toString(36).slice(2, 8)}`;
export const libraryFolder = (): string => "/made";
export const resolveUserPath = (p: string): string => path.posix.resolve("/", p);
export const ensureDir = (dir: string): string => dir;

export function cacheDir(sub: string): string {
  const dir = path.join(tmpdir(), "glassine-mcp", sub);
  mkdirSync(dir, { recursive: true });
  return dir;
}
