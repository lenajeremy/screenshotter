/**
 * A board's version history lives where the history panel reads it: on the server for a board
 * that's online (synced), in the library on this Mac otherwise. Everything that saves a version
 * from the Studio's process (the person's checkpoints, auto-saves, Glassine's chat, and outside
 * agents through /api/board/versions/save) goes through here, so none of it ends up on this Mac
 * where the panel of an online board never looks (1 December: an agent's checkpoint and two
 * auto-saves of an online board were saved on disk, and the panel said "No saved versions yet").
 */
import { getBoard, isSyncedBoard } from "../board/store.js";
import { saveVersion, type VersionEntry, type VersionKind } from "../board/versions.js";
import { authToken, listCloudVersions, saveCloudVersion } from "./client.js";
import { settleBoardSync } from "./sync.js";

export interface SaveBoardVersion {
  kind: Exclude<VersionKind, "restore">;
  label?: string;
  note?: string;
  /** Who: "You", or the agent's name (kept on this Mac; the server records the signed-in person). */
  by?: string;
  /** The agent's kind ("claude", "codex"…), so the panel shows its logo. */
  agent?: string;
  published?: boolean;
}

export const versionsInCloud = (boardId: string) => isSyncedBoard(boardId) && Boolean(authToken());

export async function saveBoardVersion(boardId: string, v: SaveBoardVersion): Promise<{ entry: VersionEntry | any; cloud: boolean }> {
  if (versionsInCloud(boardId)) {
    await settleBoardSync(boardId);
    const saved = await saveCloudVersion(boardId, {
      kind: v.kind,
      ...(v.label ? { label: v.label } : {}),
      ...(v.note ? { note: v.note } : {}),
      ...(v.agent ? { agent: v.agent.slice(0, 40) } : {}),
      ...(v.published ? { published: true } : {}),
    });
    return { entry: saved.entry, cloud: true };
  }
  const entry = saveVersion(boardId, { kind: v.kind, label: v.label, note: v.note, by: v.by ?? "You", ...(v.agent ? { agent: v.agent } : {}), force: v.kind === "manual" });
  return { entry, cloud: false };
}

// Auto-saves of an online board: the same pace as on this Mac (versions.ts), tracked here by the
// board's local revision, since asking the server on every edit would be a request per keystroke.
const AUTO_MIN_INTERVAL_MS = 10 * 60 * 1000;
const AUTO_MIN_REV_DELTA = 25;
const lastCloudAuto = new Map<string, { rev: number; at: number }>();

/** An auto-save of an online board, if one is due; `idle`: the person stopped editing (or left it). */
export async function maybeCloudAutoSnapshot(boardId: string, { idle = false } = {}): Promise<any | null> {
  const rev = getBoard(boardId).rev;
  const last = lastCloudAuto.get(boardId);
  if (last?.rev === rev) return null;
  if (!idle) {
    // The first edit this session starts the clock; the auto-save comes when the person pauses.
    if (!last) return void lastCloudAuto.set(boardId, { rev, at: Date.now() }), null;
    if (Date.now() - last.at < AUTO_MIN_INTERVAL_MS && Math.abs(rev - last.rev) < AUTO_MIN_REV_DELTA) return null;
  }
  lastCloudAuto.set(boardId, { rev, at: Date.now() });
  try {
    await settleBoardSync(boardId);
    const list = await listCloudVersions(boardId);
    if (list.versions?.[0] && list.versions[0].rev === list.currentRev) return null; // this state is saved already
    return (await saveBoardVersion(boardId, { kind: "auto" })).entry;
  } catch {
    return null;
  }
}
