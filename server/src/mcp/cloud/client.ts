/**
 * What the app asks Glassine's server for, when the one asking is the server: its own routes, as
 * the person (../context.ts).
 */
import { api, keepPicture } from "../context.js";
import { PAGE_ORIGIN } from "../render/origin.js";
import type { Board } from "../board/core.js";

export type CloudImageProvider = "openai" | "gemini";
export type CloudImageAspect = "1:1" | "4:3" | "3:2" | "16:9" | "3:4" | "2:3" | "9:16";

/** There's always someone signed in here: a request without a person never gets this far. */
export const authToken = (): string | null => "signed-in";

const comments = (board: string) => `/api/boards/${encodeURIComponent(board)}/comments`;
export const fetchCloudComments = (board: string) => api<{ rev: number; threads: any[] }>(comments(board));
export const createCloudComment = (board: string, body: unknown) => api(comments(board), { body });
export const replyCloudComment = (board: string, thread: string, body: unknown) => api(`${comments(board)}/${encodeURIComponent(thread)}/reply`, { body });

/** An AI image, kept with the board the call is about before it's handed over. */
export async function generateCloudImage(input: {
  prompt: string;
  provider: CloudImageProvider;
  model?: string;
  aspect?: CloudImageAspect;
  quality?: "fast" | "balanced" | "best";
  background?: "auto" | "transparent" | "opaque";
  reference?: { data: string; mimeType: string };
}): Promise<{ bytes: Buffer; mimeType: string; provider: CloudImageProvider; model: string }> {
  const r = await api<{ data: string; mimeType?: string; provider: CloudImageProvider; model: string }>("/api/images/generate", {
    body: { ...input, aspect: input.aspect ?? "1:1", quality: input.quality ?? "balanced", background: input.background ?? "auto" },
  });
  const bytes = Buffer.from(r.data ?? "", "base64");
  if (!bytes.length) throw new Error("The server returned no picture.");
  const mimeType = (r.mimeType || "image/png").split(";")[0].trim().toLowerCase();
  await keepPicture(bytes, mimeType);
  return { bytes, mimeType, provider: r.provider, model: r.model };
}

/** A board's own pictures, where the page it's drawn in finds them (../render/browser.ts answers for them). */
class OnThePage extends Map<string, string> {
  override get(src: string): string | undefined {
    return /^\/api\/(assets|boards)\//.test(src) ? PAGE_ORIGIN + src : undefined;
  }
}
export async function ensureBoardTeamAssets(_board: Board): Promise<Map<string, string>> {
  return new OnThePage();
}
