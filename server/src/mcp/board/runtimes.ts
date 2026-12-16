/** The scripts that draw shaders and layer effects, for the pages boards are pictured in: the same ones shared pages play (src/web). */
import { readFileSync } from "node:fs";

const texts = new Map<string, string>();
function runtime(file: string): string {
  let text = texts.get(file);
  if (text === undefined) texts.set(file, (text = readFileSync(new URL(`../../web/${file}`, import.meta.url), "utf8")));
  return text;
}
export const shaderRuntime = () => runtime("board-shader-runtime.js");
export const effectsRuntime = () => runtime("board-effects-runtime.js");
