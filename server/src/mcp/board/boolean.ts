// Copied from src/board/boolean.ts by server/scripts/shared.mjs: change it there.
/**
 * Boolean path operations (Union, Subtract, Intersect, Exclude) powered by Skia's PathKit WASM.
 * Matches Figma's exact boolean geometry semantics.
 */
import { loadPathKit } from "./pathkit.js";

export type BooleanOp = "union" | "subtract" | "intersect" | "exclude";

export interface BooleanPathInput {
  d: string;
  fillRule?: string;
}

export interface BooleanPathResult {
  d: string;
  fillRule: "nonzero" | "evenodd";
}

export async function runBooleanOp(op: BooleanOp, paths: BooleanPathInput[]): Promise<BooleanPathResult> {
  if (!paths.length) return { d: "", fillRule: "nonzero" };
  const pk = await loadPathKit();
  if (!pk) throw new Error("PathKit WebAssembly is unavailable on this machine.");

  const opMap: Record<BooleanOp, unknown> = {
    union: pk.PathOp.UNION,
    subtract: pk.PathOp.DIFFERENCE,
    intersect: pk.PathOp.INTERSECT,
    exclude: pk.PathOp.XOR,
  };
  const skOp = opMap[op];
  if (skOp === undefined) throw new Error(`Unknown boolean operation: ${String(op)}`);

  const skPaths = [];
  try {
    for (const item of paths) {
      const d = String(item?.d ?? "").trim();
      if (!d) continue;
      const p = pk.FromSVGString(d);
      if (!p) continue;
      p.setFillType(item.fillRule === "evenodd" ? pk.FillType.EVENODD : pk.FillType.WINDING);
      skPaths.push(p);
    }
    if (!skPaths.length) return { d: "", fillRule: "nonzero" };
    if (skPaths.length === 1) {
      return {
        d: skPaths[0].toSVGString(),
        fillRule: skPaths[0].getFillTypeString() === "evenodd" ? "evenodd" : "nonzero",
      };
    }

    let acc = skPaths[0].copy();
    try {
      for (let i = 1; i < skPaths.length; i++) {
        const next = pk.MakeFromOp(acc, skPaths[i], skOp);
        if (!next) continue;
        acc.delete();
        acc = next;
      }
      const fillRule = acc.getFillTypeString() === "evenodd" ? "evenodd" : "nonzero";
      return { d: acc.toSVGString(), fillRule };
    } finally {
      acc.delete();
    }
  } finally {
    for (const p of skPaths) p.delete();
  }
}
