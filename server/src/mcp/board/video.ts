/**
 * Video layers' stills are made from the video's file by the app. Here a video is only ever an
 * address on the web, which plays but has no still of its own, so there's nothing to add.
 */
import type { BoardNode } from "./core.js";
export async function addVideoStills(_nodes: Record<string, BoardNode>, _warnings: string[] = []): Promise<void> {}
