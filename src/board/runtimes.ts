/**
 * The scripts that draw shaders and layer effects in a page (the Studio's own,
 * src/studio/ui/board-*-runtime.js), as text to put in the pages boards are pictured in. Apart from
 * render.ts because Glassine's server keeps them elsewhere (server/src/mcp/board/runtimes.ts).
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const texts = new Map<string, string>();

/** Read once, from the build, or from the source when running from it. Empty when it isn't there. */
function runtime(file: string): string {
  let text = texts.get(file);
  if (text === undefined) {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const at = [path.join(here, "..", "studio", "ui", file), path.join(here, "..", "..", "src", "studio", "ui", file)].find((f) => existsSync(f));
    text = at ? readFileSync(at, "utf8") : "";
    texts.set(file, text);
  }
  return text;
}

/** The shader runtime's source. */
export const shaderRuntime = () => runtime("board-shader-runtime.js");
/** The optical/layer effects runtime's source. */
export const effectsRuntime = () => runtime("board-effects-runtime.js");
