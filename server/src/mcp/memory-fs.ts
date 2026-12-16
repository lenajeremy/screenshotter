/**
 * What the app's tools get instead of node:fs on the server (scripts/shared.mjs swaps the import
 * when it copies them): files that exist only in the request that wrote them. A tool asked to read
 * /etc/passwd finds no such file, because nothing here ever looks at the disk.
 */
import path from "node:path";
import { ctx } from "./context.js";

const key = (file: string) => path.posix.resolve("/", file);

export const existsSync = (file: string): boolean => ctx().memory.has(key(file));

export const mkdirSync = (_dir: string, _o?: unknown): undefined => undefined;

export function readFileSync(file: string): Buffer;
export function readFileSync(file: string, encoding: BufferEncoding): string;
export function readFileSync(file: string, encoding?: BufferEncoding): Buffer | string {
  const bytes = ctx().memory.get(key(file));
  if (!bytes) throw new Error(`There's no file ${file}: files on a computer can't be read from here.`);
  return encoding ? bytes.toString(encoding) : bytes;
}

export function writeFileSync(file: string, data: string | Uint8Array): void {
  ctx().memory.set(key(file), Buffer.from(data as Uint8Array));
}
