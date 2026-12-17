import { createReadStream, createWriteStream, existsSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { pipeline } from "node:stream/promises";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { getBrowser } from "../render/browser.js";
import { COLOURED_ART, artNames, stickerNames, svgSize } from "../render/images.js";
import { setImageQuality } from "../render/photos.js";
import { convertImage } from "../util/imageops.js";
import { cacheDir, ensureDir, fileNameOf, outputRoot, slug, timestamp } from "../util/files.js";
import { noteStudioFolder } from "../util/studio.js";
import { fromFileRef, openExternal, portablePath, revealFile } from "../util/platform.js";
import { boardFile, boardWalFile, changeBoard, commentsFile, createBoard, deleteBoard, duplicateBoard, flushBoardSnapshots, getBoard, getSyncMeta, isSyncedBoard, listBoards, summarizeBoard, validBoardId, workingNow, writeSyncedBoard } from "../board/store.js";
import {
  applyDefaultLibrariesToNewBoard,
  checkBoardLibraryUpdates,
  deleteLocalLibrary,
  disableLibraryOnBoard,
  enableLibraryOnBoard,
  hasUnpublishedLibraryChanges,
  listAllLibraries,
  publishBoardAsLibrary,
  resolveLibraryPackage,
  setBoardLibraryDefault,
  unpublishBoardAsLibrary,
  updateLibraryOnBoard,
} from "../board/libraries.js";
import {
  CloudError,
  authToken,
  cancelDeviceSignIn,
  cancelTeamInvitation,
  createCloudComment,
  createPersonalBoard,
  createTeam,
  createTeamBoard,
  deleteCloudComment,
  deleteCloudVersion,
  deleteOnlineBoard,
  deleteTeam,
  deleteTeamBoard,
  deviceSignInStatus,
  disconnectApp,
  downloadBoardAsset,
  downloadTeamAsset,
  editCloudCommentMessage,
  ensureBoardTeamAssets,
  fetchBoardPeople,
  fetchCloudBoard,
  fetchCloudComments,
  generateCloudImage,
  getAccount,
  getBoardCollaborators,
  getCloudVersion,
  getConnectedApps,
  getImageGenModels,
  getTeamDetails,
  inviteBoardCollaborator,
  inviteToTeam,
  listCloudBoards,
  listCloudVersions,
  listTeamBoards,
  moveLocalBoardToTeam,
  removeBoardCollaborator,
  renameTeamBoard,
  replyCloudComment,
  resolveCloudComment,
  restoreCloudVersion,
  saveCloudVersion,
  sendEmailCode,
  serverUrl,
  setCloudVersionPublished,
  setServerUrl,
  signInWithEmailCode,
  signOut,
  startDeviceSignIn,
  updateBoardShare,
  updateCloudVersion,
  updateProfile,
  uploadBoardLod,
} from "../cloud/client.js";
import { bringBoardOnline, closeAllLiveRooms, closeLiveRoom, openCloudBoard, openTeamBoard, pushSyncedOps, reconnectOfflineRooms, releaseLiveRoomIfIdle, sendLivePresence, settleBoardSync, subscribeLive, triggerOutboxDrain, type PeerPresence } from "../cloud/sync.js";
import { scheduleBoardThumb } from "../board/thumbs.js";
import { cachedLodFile, ensureLodFile, lodStatus, warmLodBatch } from "../board/lod.js";
import { drawLayers, maskFontsFor, previewDocument } from "../board/render.js";
import { importWebsite } from "../board/web-import.js";
import { importFigma } from "../board/figma-import.js";
import { importFig } from "../board/fig-import.js";
import { installedAgents, type AgentId } from "../agent/agents.js";
import { attachAgentBridge, closeAgentBridge, connectedBridgeAgents, renameBridgeAgent, setBridgeBoardOpsListener } from "../agent/bridge.js";
import { attachStudioLiveWs, broadcastLocalBoardEvent, closeStudioLiveWs } from "./live-ws.js";
import { deleteThread, getThread, listThreads, send as sendChat, stop as stopChat } from "../agent/chat.js";
import { VIDEO_EXT, readVideo } from "../board/video.js";
import { runBooleanOp } from "../board/boolean.js";
import { outlineText } from "../board/text-outline.js";
import { createBoardFromSnapshot, deleteVersion, duplicateVersionAsBoard, getVersionSnapshot, listVersions, maybeAutoSnapshot, restoreVersion, saveVersion, scheduleAutoSnapshot, updateVersion } from "../board/versions.js";
import { maybeCloudAutoSnapshot, saveBoardVersion, versionsInCloud } from "../cloud/board-versions.js";
import type { Op } from "../board/core.js";
import { createWelcomeBoard } from "../board/welcome.js";
import { agentsNow, anchorFor, bringIn, deliver, deliverBatch, editMessage, getComments, markBatchSending, markSending, markThreadsForDispatch, remove, reply, sendPending, setResolved, startThread, writeSyncedComments, type AnchorInput } from "../board/comments.js";
import { imageSize } from "../util/image.js";
import { loadState, saveState, scaledImage, searchUnsplash, thumbnail } from "./assets.js";

const here = path.dirname(fileURLToPath(import.meta.url));

function findAsset(name: string): string {
  const candidates = [path.join(here, name), path.join(here, "..", "..", "src", "studio", name), path.join(here, "..", "..", name)];
  const hit = candidates.find((p) => existsSync(p));
  if (!hit) throw new Error(`Missing studio asset ${name}`);
  return hit;
}

/** This build's version, from its package.json. */
let appVersion: string | undefined;
function version(): string {
  if (!appVersion) {
    try {
      appVersion = (JSON.parse(readFileSync(findAsset("package.json"), "utf8")) as { version?: string }).version ?? "0.0.0";
    } catch {
      appVersion = "0.0.0";
    }
  }
  return appVersion;
}

/** The Studio UI folder: dist/studio/ui when built, src/studio/ui when run with tsx. */
function uiDir(): string {
  const candidates = [path.join(here, "ui"), path.join(here, "..", "..", "src", "studio", "ui")];
  const hit = candidates.find((p) => existsSync(path.join(p, "index.html")));
  if (!hit) throw new Error("Missing Studio UI. Run npm run build.");
  return hit;
}
/** Preact and htm, served from the build (dist/studio/ui/vendor) or straight from node_modules. */
const VENDOR: Record<string, string> = {
  "preact.js": "preact/dist/preact.module.js",
  "hooks.js": "preact/hooks/dist/hooks.module.js",
  "htm.js": "htm/dist/htm.module.js",
};
function vendorFile(name: string): string | undefined {
  const built = path.join(uiDir(), "vendor", name);
  if (existsSync(built)) return built;
  const rel = VENDOR[name];
  if (!rel) return undefined;
  for (const base of [path.join(here, "..", "..", "node_modules"), path.join(process.cwd(), "node_modules")]) {
    if (existsSync(path.join(base, rel))) return path.join(base, rel);
  }
  return undefined;
}

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mov": "video/quicktime",
  ".json": "application/json",
};

/** Aborts when the Studio drops a streamed request before it's answered: its Stop button. */
function stopOnClose(res: http.ServerResponse): AbortController {
  const stop = new AbortController();
  res.on("close", () => {
    if (!res.writableFinished) stop.abort();
  });
  return stop;
}

/**
 * A file streamed as the answer. One that goes (or can't be read) between being found and being
 * read ends the answer there, instead of an unhandled stream error taking the engine down.
 */
function stream(res: http.ServerResponse, file: string, range?: { start: number; end: number }) {
  const s = createReadStream(file, range);
  s.on("error", () => res.destroy());
  res.on("close", () => s.destroy());
  s.pipe(res);
}

class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

const boardExists = (id: string) => validBoardId(id) && existsSync(boardFile(id));

/**
 * Your online boards (your own and those shared with you; a team's are on its page), as Home lists
 * them, for the ones not on this Mac yet. Read from the server at most every 30 seconds, in the
 * background once there's a list; Home asks every few seconds. Boards whose id this Mac can't keep
 * are left out.
 */
const onlineCache: { at: number; boards: Array<Record<string, unknown>>; loaded?: boolean; loading?: Promise<void> } = { at: 0, boards: [] };
async function onlineBoards(): Promise<Array<Record<string, unknown>>> {
  if (!authToken() || process.env.SCREENSHOTTER_NO_ACCOUNT === "1") return [];
  if (Date.now() - onlineCache.at > 30_000 && !onlineCache.loading) {
    onlineCache.loading = listCloudBoards({ previews: false })
      .then((r) => {
        const shape = (b: (typeof r.personal)[number], shared: boolean) => ({
          id: b.id,
          name: b.name,
          rev: b.rev,
          createdAt: (b as { updatedAt?: string }).updatedAt,
          updatedAt: (b as { updatedAt?: string }).updatedAt,
          pages: [],
          layers: 0,
          working: [],
          artboardCount: Number((b as { artboardCount?: number }).artboardCount ?? 0),
          online: true,
          away: true,
          ...(b.isLibrary ? { isLibrary: true, libraryVersion: b.libraryVersion, ...(b.libraryDefault ? { libraryDefault: true } : {}) } : {}),
          ...(shared ? { shared: true, ownerName: b.ownerName ?? b.ownerEmail ?? null, role: b.role } : {}),
        });
        onlineCache.boards = [...r.personal.map((b) => shape(b, false)), ...r.sharedWithMe.map((b) => shape(b, true))].filter((b) => validBoardId(b.id));
        onlineCache.at = Date.now();
        onlineCache.loaded = true;
      })
      .catch((e) => {
        // Offline or signed out: what was known stays, and it's asked again later.
        onlineCache.at = Date.now();
        if (!(e instanceof CloudError)) console.error("[cloud] couldn't list online boards:", (e as Error).message);
      })
      .finally(() => {
        onlineCache.loading = undefined;
      });
  }
  // The first time, wait a moment for the list; after that, never.
  if (!onlineCache.loaded && onlineCache.loading) await Promise.race([onlineCache.loading, new Promise((r) => setTimeout(r, 2000))]);
  return onlineCache.boards;
}

async function body(req: http.IncomingMessage, limit = 60 * 1024 * 1024): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new HttpError(413, "Upload too large");
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks);
}

async function json<T>(req: http.IncomingMessage): Promise<T> {
  const raw = (await body(req)).toString("utf8");
  try {
    return raw ? JSON.parse(raw) : ({} as T);
  } catch {
    throw new HttpError(400, "Body must be JSON");
  }
}

/** Exports under way that the Studio asked to follow (`job` in the request): how far along each is. */
const jobs = new Map<string, { started: number; fraction: number; at: number; step?: string }>();
function jobProgress(url: URL): ((f: number, step?: string) => void) | undefined {
  const id = url.searchParams.get("job");
  if (!id || !/^[a-z0-9]{4,32}$/i.test(id)) return undefined;
  const now = Date.now();
  jobs.set(id, { started: now, fraction: 0, at: now });
  // Forgotten a while after they stop moving.
  for (const [k, j] of jobs) if (now - j.at > 10 * 60_000) jobs.delete(k);
  return (f, step) => {
    const j = jobs.get(id);
    if (j) Object.assign(j, { fraction: Math.max(j.fraction, Math.min(1, f)), at: Date.now(), ...(step ? { step } : {}) });
  };
}

/** Exports copied out of the library (Save to), which Show in Finder may point at. */
const copiedOut = new Set<string>();

function allowedFile(p: string): boolean {
  const resolved = path.resolve(p);
  return [outputRoot(), cacheDir("")].some((root) => resolved === root || resolved.startsWith(root + path.sep));
}

function imageLibrary(): Array<{ path: string; mtime: number }> {
  const dir = path.join(outputRoot(), "images");
  if (!existsSync(dir)) return [];
  const hidden = new Set(hiddenPictures());
  return readdirSync(dir)
    .filter((f) => /\.(png|jpe?g|webp|gif|svg)$/i.test(f) && !hidden.has(f))
    .map((f) => ({ path: path.join(dir, f), mtime: statSync(path.join(dir, f)).mtimeMs }))
    .sort((a, b) => b.mtime - a.mtime)
    .slice(0, 120);
}

/**
 * Deleting a picture you added. One that a design uses (a saved one, or the one open) only leaves
 * the list (images/.hidden.json): its file stays, so no design loses it. Any other moves aside
 * (images/.deleted) so Undo can bring it back, and goes for good after 30 days. Only pictures in
 * the library's images folder.
 */
const imagesDir = () => path.join(outputRoot(), "images");
const deletedDir = () => ensureDir(path.join(imagesDir(), ".deleted"));
const hiddenFile = () => path.join(imagesDir(), ".hidden.json");
function hiddenPictures(): string[] {
  try {
    const list = JSON.parse(readFileSync(hiddenFile(), "utf8"));
    return Array.isArray(list) ? list.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}
const setHidden = (names: string[]) => writeFileSync(hiddenFile(), JSON.stringify([...new Set(names)], null, 1));
function libraryPicture(p: unknown): string {
  if (typeof p !== "string" || path.dirname(path.resolve(p)) !== path.resolve(imagesDir()) || !/\.(png|jpe?g|webp|gif|svg)$/i.test(p)) throw new HttpError(403, "Only pictures you added can be deleted");
  return path.resolve(p);
}
function deletePicture(p: unknown, inUse = false): { usedIn: string[]; kept: boolean } {
  const file = libraryPicture(p);
  if (!existsSync(file)) throw new HttpError(404, "That picture isn't there any more");
  const usedIn = boardsUsing(file);
  if (usedIn.length || inUse) {
    setHidden([...hiddenPictures(), path.basename(file)]);
    return { usedIn, kept: true };
  }
  const cutoff = Date.now() - 30 * 24 * 3600 * 1000;
  for (const f of readdirSync(deletedDir())) if (statSync(path.join(deletedDir(), f)).mtimeMs < cutoff) rmSync(path.join(deletedDir(), f), { force: true });
  renameSync(file, path.join(deletedDir(), path.basename(file)));
  return { usedIn, kept: false };
}
function restorePicture(p: unknown): void {
  const file = libraryPicture(p);
  const name = path.basename(file);
  const hidden = hiddenPictures();
  if (hidden.includes(name)) return setHidden(hidden.filter((x) => x !== name));
  const kept = path.join(deletedDir(), name);
  if (!existsSync(kept)) throw new HttpError(404, "That picture can't be brought back");
  renameSync(kept, file);
}

/** The boards (by name) that use a picture, so deleting it from the list never breaks one. */
function boardsUsing(file: string): string[] {
  const needle = JSON.stringify(file).slice(1, -1);
  return listBoards()
    .filter((b) => {
      try {
        if (readFileSync(boardFile(b.id), "utf8").includes(needle)) return true;
        const wal = boardWalFile(b.id);
        return existsSync(wal) && readFileSync(wal, "utf8").includes(needle);
      } catch {
        return false;
      }
    })
    .map((b) => b.name);
}

/**
 * What the Studio polls an open board for (every 0.7 s): its revision, who made it, the artboards
 * agents are working on, and `talk`, which changes with the comments and the agents who worked
 * there (so the Studio fetches those again). Kept while neither the board's file nor its comments'
 * changed: reading and parsing a big board at every poll cost the engine far more than the answer.
 */
type Presence = { key: string; name: string; kind: string; at: string; ids: string[]; doing: string; session?: string; state?: string; activeAt?: number };

const revs = new Map<string, { key: string; rev: number; by?: string; updatedAt: string; working: Record<string, string> | undefined; talk: string; presence: Presence[] }>();
function boardRev(id: string | null) {
  if (!validBoardId(id)) throw new Error("Unknown board");
  const stamp = (f: string) => {
    try {
      const s = statSync(f);
      return `${s.ino}:${s.size}:${s.mtimeMs}`;
    } catch {
      return "";
    }
  };
  const key = `${stamp(boardFile(id))}|${stamp(boardWalFile(id))}|${stamp(commentsFile(id))}`;
  let c = revs.get(id);
  if (!c || c.key !== key || key.startsWith("|")) {
    const b = getBoard(id);
    const agents = Object.values(b.agents ?? {});
    const presence = agents
      .filter((a) => a.last)
      .map((a) => ({ key: a.key, name: a.name, kind: a.kind, session: a.session, ...a.last! }))
      .sort((x, y) => y.at.localeCompare(x.at))
      .slice(0, 8);
    c = { key, rev: b.rev, by: b.by, updatedAt: b.updatedAt, working: b.working, talk: `${getComments(b.id).rev}:${agents.length}:${agents.reduce((n, a) => n + a.artboards.length, 0)}`, presence };
    revs.set(id, c);
  }
  const bridge = new Map(connectedBridgeAgents(id).map((a) => [a.connectionId, a]));
  const presence = c.presence.map((p) => {
    const b = bridge.get(p.session ?? p.key);
    return b ? { ...p, name: b.name, state: b.state, activeAt: Date.parse(b.lastSeenAt) } : p;
  });
  return { rev: c.rev, by: c.by, updatedAt: c.updatedAt, working: workingNow(c.working), talk: c.talk, presence };
}

const CommentSchema = z.discriminatedUnion("do", [
  z.object({ do: z.literal("new"), id: z.string(), anchor: z.custom<AnchorInput>((v) => typeof v === "object" && v !== null), text: z.string(), mentions: z.array(z.string()).optional(), to: z.array(z.string()).optional(), pending: z.boolean().optional() }),
  z.object({ do: z.literal("reply"), id: z.string(), comment: z.string(), text: z.string(), mentions: z.array(z.string()).optional(), to: z.array(z.string()).optional(), pending: z.boolean().optional() }),
  z.object({ do: z.literal("edit"), id: z.string(), comment: z.string(), message: z.string(), text: z.string(), to: z.array(z.string()).optional() }),
  z.object({ do: z.literal("dispatch"), id: z.string(), threads: z.array(z.string()).min(1), to: z.array(z.string()).min(1) }),
  z.object({ do: z.literal("send"), id: z.string(), to: z.array(z.string()) }),
  z.object({ do: z.literal("resolve"), id: z.string(), comment: z.string(), resolved: z.boolean() }),
  z.object({ do: z.literal("delete"), id: z.string(), comment: z.string(), message: z.string().optional() }),
  z.object({ do: z.literal("retry"), id: z.string(), comment: z.string(), message: z.string(), agents: z.array(z.string()).min(1) }),
]);

/**
 * Human-first comments on a board:
 *   - Posting/replying/resolving/editing/deleting syncs to Postgres when the board is online-synced
 *     (and always updates the local cache so MCP `board_comments` sees changes immediately).
 *   - Supports @human mentions (`mentions: userId[]`) alongside strictly active-connection-only local agent dispatch (`to`).
 */
async function commentRoute(body: unknown) {
  const a = CommentSchema.parse(body);
  const synced = isSyncedBoard(a.id) && Boolean(authToken());
  const tell = (thread: string, message: string, only?: string[]) => void deliver(a.id, thread, message, only);
  if (a.do !== "resolve" && a.do !== "delete" && a.do !== "retry" && a.to?.length) await bringIn(a.id, a.to);

  switch (a.do) {
    case "new": {
      if (synced && !a.pending) {
        const board = getBoard(a.id);
        const anchor = anchorFor(board, a.anchor);
        const created = await createCloudComment(a.id, { anchor, text: a.text, ...(a.mentions?.length ? { mentions: a.mentions } : {}) });
        const refreshed = await fetchCloudComments(a.id).catch(() => null);
        if (refreshed) writeSyncedComments(a.id, refreshed);
        if (a.to?.length) {
          const disp = markThreadsForDispatch(a.id, [created.thread.id], a.to);
          void deliverBatch(a.id, disp.batch);
        }
        const localThread = getComments(a.id).threads.find((t) => t.id === created.thread.id) ?? created.thread;
        return { thread: localThread, rev: created.rev };
      }
      const r = startThread(a.id, a.anchor, { text: a.text, by: "person", authorKind: "user", mentions: a.mentions, to: a.to, pending: a.pending });
      if (!a.pending && a.to?.length) tell(r.thread.id, r.message.id);
      return { thread: r.thread, rev: r.rev };
    }
    case "reply": {
      if (synced && !a.pending) {
        const replied = await replyCloudComment(a.id, a.comment, { text: a.text, ...(a.mentions?.length ? { mentions: a.mentions } : {}) });
        const refreshed = await fetchCloudComments(a.id).catch(() => null);
        if (refreshed) writeSyncedComments(a.id, refreshed);
        if (a.to?.length) {
          const disp = markThreadsForDispatch(a.id, [a.comment], a.to);
          void deliverBatch(a.id, disp.batch);
        }
        const localThread = getComments(a.id).threads.find((t) => t.id === a.comment) ?? replied.thread;
        return { thread: localThread, rev: replied.rev };
      }
      const r = reply(a.id, a.comment, { text: a.text, by: "person", authorKind: "user", mentions: a.mentions, to: a.to, pending: a.pending });
      if (!a.pending && a.to?.length) tell(r.thread.id, r.message.id);
      return { thread: r.thread, rev: r.rev };
    }
    case "edit": {
      if (synced) {
        const updated = await editCloudCommentMessage(a.id, a.comment, a.message, a.text);
        const refreshed = await fetchCloudComments(a.id).catch(() => null);
        if (refreshed) writeSyncedComments(a.id, refreshed);
        return { thread: updated.thread, rev: updated.rev };
      }
      return editMessage(a.id, a.comment, a.message, a.text, a.to);
    }
    case "dispatch": {
      const r = markThreadsForDispatch(a.id, a.threads, a.to);
      void deliverBatch(a.id, r.batch);
      return r;
    }
    case "send": {
      const r = sendPending(a.id, a.to);
      void deliverBatch(a.id, r.batch);
      return r;
    }
    case "resolve": {
      if (synced) {
        const res = await resolveCloudComment(a.id, a.comment, a.resolved);
        const refreshed = await fetchCloudComments(a.id).catch(() => null);
        if (refreshed) writeSyncedComments(a.id, refreshed);
        return { thread: res.thread, rev: res.rev };
      }
      return setResolved(a.id, a.comment, a.resolved, "person");
    }
    case "delete": {
      if (synced) {
        const res = await deleteCloudComment(a.id, a.comment, a.message);
        const refreshed = await fetchCloudComments(a.id).catch(() => null);
        if (refreshed) writeSyncedComments(a.id, refreshed);
        return { rev: res.rev };
      }
      return remove(a.id, a.comment, a.message);
    }
    case "retry": {
      const batch = getComments(a.id).threads.find((t) => t.id === a.comment)?.messages.find((m) => m.id === a.message)?.batch;
      if (batch) {
        const messages = markBatchSending(a.id, batch, a.agents);
        if (messages.length) void deliverBatch(a.id, batch, { agents: a.agents, messages });
      } else {
        const keys = markSending(a.id, a.comment, a.message, a.agents);
        tell(a.comment, a.message, keys);
      }
      return { rev: getComments(a.id).rev };
    }
  }
}

/** What the board's Assets panel offers: the built-in stickers and illustrations. */
function options() {
  return {
    outputRoot: outputRoot(),
    stickers: stickerNames(),
    art: artNames(),
    colouredArt: COLOURED_ART,
    // Unsplash's photo search has an access key to use (UNSPLASH_ACCESS_KEY).
    unsplashKey: Boolean(process.env.UNSPLASH_ACCESS_KEY?.trim()),
    ...appIdentity(),
  };
}

/**
 * This copy of the app: its name, and the command an agent runs for its MCP server. Inside the
 * app that's the app itself (`<App>.app/Contents/MacOS/Screenshotter mcp`); from a checkout, this
 * Node and the built engine.
 */
function appIdentity() {
  const appName = process.env.SCREENSHOTTER_APP_NAME || "Screenshotter";
  const swift = /^(.*\.app)\/Contents\/Helpers\/node$/.exec(process.execPath);
  const electron = /^(.*\.app)\/Contents\/MacOS\/[^/]+$/.exec(process.execPath);
  const here = path.dirname(fileURLToPath(import.meta.url));
  const mcpCommand = electron
    ? [process.execPath, "mcp"]
    : swift
      ? [path.join(swift[1], "Contents", "MacOS", "Screenshotter"), "mcp"]
      : [process.execPath, path.resolve(here, here.includes(`${path.sep}src${path.sep}`) ? "../../dist/index.js" : "../index.js")];
  // Glassine opens on its sign-in screen; tests and scripts that drive the Studio skip it.
  const requireAccount = process.env.SCREENSHOTTER_NO_ACCOUNT !== "1";
  // A copy can be installed under another name ("Glassine New UI") and still call itself Glassine.
  const shown = process.env.SCREENSHOTTER_PRODUCT_NAME || appName;
  return { appName: shown, mcpName: appName.toLowerCase().replace(/[^a-z0-9]+/g, "-"), mcpCommand, requireAccount };
}

async function route(req: http.IncomingMessage, res: http.ServerResponse, port: number): Promise<void> {
  // Only answer requests addressed to this machine by name. A web page on another domain that
  // resolves to 127.0.0.1 (DNS rebinding) would carry its own Host and is refused.
  const host = (req.headers.host ?? "").toLowerCase();
  if (![`127.0.0.1:${port}`, `localhost:${port}`, `[::1]:${port}`].includes(host)) throw new HttpError(403, "Unexpected Host header");
  const url = new URL(req.url ?? "/", `http://127.0.0.1:${port}`);
  const send = (status: number, payload: unknown) => {
    res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
    res.end(JSON.stringify(payload));
  };

  if (req.method === "GET" && (url.pathname === "/" || url.pathname === "/index.html")) {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
    // The saved theme goes on the page itself, so the first frame is already the right colours.
    const theme = (loadState() as { ui?: { theme?: unknown } })?.ui?.theme;
    const pref = theme === "light" || theme === "dark" ? theme : "system";
    res.end(readFileSync(path.join(uiDir(), "index.html"), "utf8").replace('<html lang="en">', `<html lang="en" data-theme-pref="${pref}">`));
    return;
  }
  // The canvas draws shapes with the engine's own code: its compiled module (from the build when
  // running from source).
  // The engine's pure modules (shapes, animation), so the canvas draws and animates with the same code.
  const engineModule = /^\/ui\/(shapes)\.js$/.exec(url.pathname);
  if (req.method === "GET" && engineModule) {
    const name = `${engineModule[1]}.js`;
    const file = [path.join(here, "..", "render", name), path.join(here, "..", "..", "dist", "render", name)].find((f) => existsSync(f));
    if (!file) throw new HttpError(404, "Not found");
    res.writeHead(200, { "Content-Type": "text/javascript; charset=utf-8", "Cache-Control": "no-cache" });
    res.end(readFileSync(file, "utf8").replace(/\n\/\/# sourceMappingURL=.*$/, ""));
    return;
  }
  // Boards: the canvas works on boards with the engine's own core (HTML in and out, every change)
  // and its pure shader, effects & interactions models (./shaders.js, ./effects.js, ./interactions.js).
  if (req.method === "GET" && (url.pathname === "/ui/board-core.js" || url.pathname === "/ui/shaders.js" || url.pathname === "/ui/effects.js" || url.pathname === "/ui/interactions.js")) {
    const name = url.pathname === "/ui/shaders.js" ? "shaders.js" : url.pathname === "/ui/effects.js" ? "effects.js" : url.pathname === "/ui/interactions.js" ? "interactions.js" : "core.js";
    const file = [path.join(here, "..", "board", name), path.join(here, "..", "..", "dist", "board", name)].find((f) => existsSync(f));
    if (!file) throw new HttpError(404, "Not found");
    res.writeHead(200, { "Content-Type": "text/javascript; charset=utf-8", "Cache-Control": "no-cache" });
    res.end(readFileSync(file, "utf8").replace(/\n\/\/# sourceMappingURL=.*$/, ""));
    return;
  }
  if (req.method === "GET" && url.pathname.startsWith("/ui/")) {
    const rel = decodeURIComponent(url.pathname.slice(4));
    const file = rel.startsWith("vendor/") ? vendorFile(rel.slice(7)) : path.join(uiDir(), rel);
    const root = uiDir();
    if (!file || (!rel.startsWith("vendor/") && !path.resolve(file).startsWith(root + path.sep)) || !existsSync(file) || !statSync(file).isFile()) {
      throw new HttpError(404, "Not found");
    }
    res.writeHead(200, { "Content-Type": MIME[path.extname(file).toLowerCase()] ?? "application/octet-stream", "Cache-Control": "no-cache" });
    stream(res, file);
    return;
  }
  if (req.method === "GET" && url.pathname === "/thumb") {
    const p = url.searchParams.get("path") ?? "";
    if (!allowedFile(p) || !existsSync(p)) throw new HttpError(404, "Not found");
    let file = p;
    if (/\.(png|jpe?g|webp|gif|heic)$/i.test(p)) {
      try {
        file = await thumbnail(p, Number(url.searchParams.get("w") ?? 360) || 360);
      } catch {
        // Unreadable here: fall back to the original.
      }
    }
    res.writeHead(200, { "Content-Type": MIME[path.extname(file).toLowerCase()] ?? "image/jpeg", "Cache-Control": "max-age=86400" });
    stream(res, file);
    return;
  }
  if (req.method === "GET" && url.pathname === "/api/unsplash") {
    const q = (url.searchParams.get("q") ?? "").trim();
    if (!q) throw new HttpError(400, "Search for something");
    return send(200, await searchUnsplash(q, Number(url.searchParams.get("page") ?? 1) || 1));
  }
  if (req.method === "GET" && url.pathname === "/api/state") return send(200, loadState());
  if (req.method === "GET" && url.pathname === "/api/boards") {
    const list = listBoards();
    // Boards an agent changed since their thumbnail was drawn get a new one.
    for (const b of list) if (!b.damaged && (!b.thumb || Date.parse(b.updatedAt) > (b.thumbAt ?? 0))) scheduleBoardThumb(b.id, 400);
    // Your online boards that aren't on this Mac yet (made on the web or another Mac, or shared with
    // you): listed too, and opening one brings it here.
    const here = new Set(list.map((b) => b.id));
    const away = (await onlineBoards()).filter((b) => !here.has(String(b.id)));
    return send(200, [...list, ...away]);
  }
  if (req.method === "GET" && url.pathname === "/api/board") {
    const id = url.searchParams.get("id");
    // An online board that isn't on this Mac yet: fetched now, then kept in sync like the rest.
    if (id && !boardExists(id) && authToken() && process.env.SCREENSHOTTER_NO_ACCOUNT !== "1") {
      await openCloudBoard(id);
      onlineCache.boards = onlineCache.boards.filter((b) => b.id !== id);
    }
    const board = getBoard(id);
    const sync = id ? getSyncMeta(id) : null;
    return send(200, sync ? { ...board, _team: { teamId: sync.teamId, teamName: sync.teamName, scope: sync.scope ?? (sync.teamId ? "team" : "personal") } } : board);
  }
  const boardAsset = req.method === "GET" ? /^\/api\/boards\/([^/]+)\/assets\/([a-f0-9]{16,64})$/i.exec(url.pathname) : null;
  if (boardAsset) {
    const hit = await downloadBoardAsset(decodeURIComponent(boardAsset[1]), boardAsset[2]);
    const w = Number(url.searchParams.get("w") ?? 0);
    let file = hit.file;
    let mime = hit.mime;
    if (w > 0 && /^image\/(png|jpeg|webp|heic)$/i.test(hit.mime)) {
      try {
        file = await scaledImage(hit.file, w);
        mime = MIME[path.extname(file).toLowerCase()] ?? hit.mime;
      } catch {}
    }
    const stat = statSync(file);
    res.writeHead(200, { "Content-Type": mime, "Content-Length": stat.size, "Cache-Control": "private, max-age=31536000, immutable" });
    stream(res, file);
    return;
  }
  const teamAsset = req.method === "GET" ? /^\/api\/assets\/([^/]+)\/([a-f0-9]{16,64})$/i.exec(url.pathname) : null;
  if (teamAsset) {
    const hit = await downloadTeamAsset(decodeURIComponent(teamAsset[1]), teamAsset[2]);
    const w = Number(url.searchParams.get("w") ?? 0);
    let file = hit.file;
    let mime = hit.mime;
    if (w > 0 && /^image\/(png|jpeg|webp|heic)$/i.test(hit.mime)) {
      try {
        file = await scaledImage(hit.file, w);
        mime = MIME[path.extname(file).toLowerCase()] ?? hit.mime;
      } catch {}
    }
    const stat = statSync(file);
    res.writeHead(200, { "Content-Type": mime, "Content-Length": stat.size, "Cache-Control": "private, max-age=31536000, immutable" });
    stream(res, file);
    return;
  }
  if (req.method === "GET" && url.pathname === "/api/cloud/account") return send(200, await getAccount());
  if (req.method === "GET" && url.pathname === "/api/cloud/connections") return send(200, await getConnectedApps());
  if (req.method === "GET" && url.pathname === "/api/cloud/boards") return send(200, await listCloudBoards());
  if (req.method === "GET" && url.pathname === "/api/cloud/boards/collaborators") {
    const id = url.searchParams.get("id") ?? "";
    if (!id) throw new HttpError(400, "Missing board id");
    return send(200, await getBoardCollaborators(id));
  }
  if (req.method === "GET" && url.pathname === "/api/cloud/images/models") return send(200, await getImageGenModels());
  if (req.method === "GET" && url.pathname === "/api/cloud/signin/status") {
    const st = deviceSignInStatus(url.searchParams.get("consume") === "1");
    if (st.status === "approved") reconnectOfflineRooms();
    return send(200, st);
  }
  if (req.method === "GET" && url.pathname === "/api/cloud/teams/boards") {
    const team = url.searchParams.get("team") ?? "";
    if (!team) throw new HttpError(400, "Missing team id");
    return send(200, { boards: await listTeamBoards(team) });
  }
  if (req.method === "GET" && url.pathname === "/api/cloud/teams/details") {
    const team = url.searchParams.get("team") ?? "";
    if (!team) throw new HttpError(400, "Missing team id");
    return send(200, await getTeamDetails(team));
  }
  if (req.method === "GET" && url.pathname === "/api/cloud/live/stream") {
    const boardId = url.searchParams.get("board") ?? "";
    if (!subscribeLive(boardId, res)) throw new HttpError(404, "That board isn't synced online.");
    return;
  }
  if (req.method === "GET" && url.pathname === "/board/preview") {
    const b = getBoard(url.searchParams.get("board"));
    const id = url.searchParams.get("node") ?? "";
    const page = (status: number, body: string) => {
      res.writeHead(status, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
      res.end(body);
    };
    if (!b.nodes[id]) return page(404, `<!doctype html><html><head><meta charset="utf-8"><title>Preview</title></head><body style="margin:0;min-height:100vh;display:grid;place-items:center;font:14px system-ui;color:#666;background:#e9e9ec">That frame isn't on the board any more.</body></html>`);
    const src = (s: string) => (/^(https?:|data:|blob:|\/api\/assets\/|\/api\/boards\/[^/]+\/assets\/)/i.test(s) ? s : `/file?path=${encodeURIComponent(fromFileRef(s))}`);
    await maskFontsFor(b);
    return page(200, previewDocument(b, id, { width: Number(url.searchParams.get("w")) || undefined, src }));
  }
  // Connected agents: strictly agents with an active singleton WebSocket bridge connection.
  if (req.method === "GET" && url.pathname === "/api/agents-connected") {
    const bridge = connectedBridgeAgents();
    return send(200, {
      agents: bridge.map((a) => ({
        name: a.name,
        label: a.name,
        namedBy: a.namedBy,
        kind: a.kind,
        kindLabel: a.kindLabel,
        folder: a.cwd ? path.basename(a.cwd) : "",
        client: a.client,
        since: a.connectedAt,
        connectionId: a.connectionId,
        state: a.state,
        wakeMode: a.capabilities.wakeMode,
        bridge: true,
      })),
    });
  }
  // Chats with agents: the ones on this Mac, a board's chats, and one chat (polled while it runs).
  if (req.method === "GET" && url.pathname === "/api/agents") return send(200, { agents: installedAgents().map(({ id, label }) => ({ id, label })) });
  if (req.method === "GET" && url.pathname === "/api/chats") return send(200, { chats: listThreads(url.searchParams.get("board") ?? "") });
  if (req.method === "GET" && url.pathname === "/api/chat") return send(200, getThread(url.searchParams.get("id") ?? ""));
  if (req.method === "GET" && url.pathname === "/api/figma") return send(200, { hasToken: Boolean(process.env.FIGMA_TOKEN?.trim()) });
  if (req.method === "GET" && url.pathname === "/api/board/rev") return send(200, boardRev(url.searchParams.get("id")));
  if (req.method === "GET" && url.pathname === "/api/board/agents") {
    return send(200, await agentsNow(url.searchParams.get("id") ?? ""));
  }
  if (req.method === "GET" && url.pathname === "/api/board/people") {
    const id = url.searchParams.get("id") ?? "";
    if (id && isSyncedBoard(id) && authToken()) {
      try {
        return send(200, await fetchBoardPeople(id));
      } catch {}
    }
    return send(200, { people: [] });
  }
  if (req.method === "GET" && url.pathname === "/api/board/comments") {
    const b = getBoard(url.searchParams.get("id"));
    if (isSyncedBoard(b.id) && authToken()) {
      try {
        const cloud = await fetchCloudComments(b.id);
        writeSyncedComments(b.id, cloud);
      } catch {}
    }
    return send(200, { ...getComments(b.id), agents: b.agents ?? {} });
  }
  if (req.method === "GET" && url.pathname === "/api/cloud/boards/share-info") {
    const id = url.searchParams.get("id") ?? "";
    if (!id || !isSyncedBoard(id) || !authToken()) {
      return send(200, { synced: false });
    }
    const fetched = await fetchCloudBoard(id);
    const shareUrl = `${serverUrl().replace(/\/+$/, "")}/b/${encodeURIComponent(id)}`;
    if (fetched.teamId) {
      const details = await getTeamDetails(fetched.teamId).catch(() => ({ id: fetched.teamId!, name: fetched.teamName || "Team", slug: "", members: [], invitations: [] }));
      return send(200, {
        synced: true,
        id: fetched.id,
        teamId: fetched.teamId,
        teamName: fetched.teamName || details.name,
        ownerId: fetched.ownerId ?? null,
        ownerName: fetched.ownerName ?? null,
        ownerImage: fetched.ownerImage ?? null,
        share: fetched.share,
        access: fetched.access,
        publishedVersionCount: fetched.publishedVersionCount ?? 0,
        shareUrl,
        teamMembers: details.members,
        teamInvitations: details.invitations,
      });
    }
    const collab = await getBoardCollaborators(id).catch(() => ({ collaborators: [], invitations: [] }));
    return send(200, {
      synced: true,
      id: fetched.id,
      teamId: null,
      ownerId: fetched.ownerId ?? null,
      ownerName: fetched.ownerName ?? null,
      ownerImage: fetched.ownerImage ?? null,
      share: fetched.share,
      access: fetched.access,
      publishedVersionCount: fetched.publishedVersionCount ?? 0,
      shareUrl,
      collaborators: collab.collaborators,
      invitations: collab.invitations,
    });
  }
  if (req.method === "GET" && url.pathname === "/api/board/versions") {
    const b = getBoard(url.searchParams.get("id"));
    if (isSyncedBoard(b.id) && authToken()) {
      try {
        const cloud = await listCloudVersions(b.id);
        return send(200, { versions: cloud.versions, currentRev: cloud.currentRev, cloud: true });
      } catch {}
    }
    return send(200, { versions: listVersions(b.id), currentRev: b.rev, cloud: false });
  }
  if (req.method === "GET" && url.pathname === "/api/libraries") {
    const boardId = url.searchParams.get("board");
    const teamParam = url.searchParams.get("teamId");
    const sync = boardId ? getSyncMeta(boardId) : null;
    const teamId = teamParam ?? sync?.teamId ?? null;
    const libraries = await listAllLibraries({ teamId });
    if (boardId && boardExists(boardId)) {
      const board = getBoard(boardId);
      const updates = await checkBoardLibraryUpdates(board);
      return send(200, {
        libraries,
        enabled: board.libraries ?? [],
        updates,
        thisBoard: {
          id: board.id,
          name: board.name,
          scope: sync?.teamId ? "team" : "personal",
          teamId: sync?.teamId ?? null,
          teamName: sync?.teamName ?? null,
          library: board.library ?? null,
          hasUnpublishedChanges: hasUnpublishedLibraryChanges(board),
        },
      });
    }
    return send(200, { libraries });
  }
  if (req.method === "GET" && url.pathname === "/api/library") {
    const id = url.searchParams.get("id") ?? "";
    if (!id) throw new HttpError(400, "Missing library id");
    const pkg = await resolveLibraryPackage(id);
    return send(200, { library: pkg ?? null });
  }
  if (req.method === "GET" && url.pathname === "/api/board/library-updates") {
    const id = url.searchParams.get("id") ?? "";
    if (!id || !boardExists(id)) return send(200, { updates: [] });
    const updates = await checkBoardLibraryUpdates(getBoard(id));
    return send(200, { updates });
  }
  if (req.method === "GET" && url.pathname === "/api/board/version") {
    const id = url.searchParams.get("id") ?? "";
    const ver = url.searchParams.get("version") ?? "";
    if (id && isSyncedBoard(id) && authToken()) {
      try {
        return send(200, await getCloudVersion(id, ver));
      } catch {}
    }
    return send(200, getVersionSnapshot(id, ver));
  }
  if (req.method === "GET" && url.pathname === "/api/board/lod") {
    const id = url.searchParams.get("id") ?? "";
    const root = url.searchParams.get("root") ?? "";
    const h = url.searchParams.get("h") ?? "";
    const w = Number(url.searchParams.get("w") ?? 768);
    const file = (h ? cachedLodFile(h) : null) ?? (id && root ? await ensureLodFile(id, root, h || undefined, w) : null);
    if (!file || !existsSync(file)) throw new HttpError(404, "LOD unavailable");
    const stat = statSync(file);
    res.writeHead(200, {
      "Content-Type": "image/webp",
      "Content-Length": stat.size,
      "Cache-Control": h ? "public, max-age=31536000, immutable" : "no-cache",
    });
    stream(res, file);
    return;
  }
  if (req.method === "GET" && url.pathname === "/api/progress") {
    // How far along an export is, and about how long it has to go (from how fast it's been).
    const j = jobs.get(url.searchParams.get("job") ?? "");
    if (!j) return send(200, { fraction: null });
    const elapsed = (Date.now() - j.started) / 1000;
    return send(200, { fraction: j.fraction, step: j.step, elapsed, left: j.fraction > 0.02 && j.fraction < 1 ? (elapsed * (1 - j.fraction)) / j.fraction : null });
  }
  if (req.method === "GET" && url.pathname === "/file") {
    const p = url.searchParams.get("path") ?? "";
    if (!allowedFile(p) || !existsSync(p)) throw new HttpError(404, "Not found");
    const w = Number(url.searchParams.get("w") ?? 0);
    let file = p;
    if (w > 0 && !req.headers.range && /\.(png|jpe?g|webp|heic)$/i.test(p)) {
      try {
        file = await scaledImage(p, w);
      } catch {
        // Fall back to the original if it can't be read here.
      }
    }
    const stat = statSync(file);
    const type = MIME[path.extname(file).toLowerCase()] ?? "application/octet-stream";
    // One range: "bytes=10-20", "bytes=10-" (to the end) or "bytes=-500" (the last 500). Several, or
    // a malformed one, get the whole file.
    const range = req.headers.range && /^bytes=(\d*)-(\d*)$/.exec(req.headers.range.trim());
    if (range && (range[1] || range[2])) {
      const suffix = !range[1];
      const start = suffix ? Math.max(0, stat.size - Number(range[2])) : Number(range[1]);
      const end = suffix || !range[2] ? stat.size - 1 : Math.min(Number(range[2]), stat.size - 1);
      if (start >= stat.size || start > end) {
        res.writeHead(416, { "Content-Range": `bytes */${stat.size}` });
        res.end();
        return;
      }
      res.writeHead(206, { "Content-Type": type, "Content-Range": `bytes ${start}-${end}/${stat.size}`, "Accept-Ranges": "bytes", "Content-Length": end - start + 1 });
      stream(res, file, { start, end });
      return;
    }
    res.writeHead(200, { "Content-Type": type, "Content-Length": stat.size, "Accept-Ranges": "bytes", "Cache-Control": w > 0 ? "public, max-age=86400" : "no-cache" });
    stream(res, file);
    return;
  }
  if (req.method === "GET" && url.pathname === "/api/options") return send(200, options());
  if (req.method === "GET" && url.pathname === "/api/images") return send(200, { images: imageLibrary() });
  if (req.method !== "POST") throw new HttpError(404, "Not found");
  // A custom header can't be sent cross-site without a CORS preflight, which this server never
  // grants, so other web pages can't drive it.
  if (req.headers["x-screenshotter"] !== "studio") throw new HttpError(403, "Missing studio header");

  switch (url.pathname) {
    case "/api/state": {
      const state = await json<{ ui?: { imageQuality?: unknown } }>(req);
      saveState(state);
      setImageQuality(state?.ui?.imageQuality);
      return send(200, { ok: true });
    }
    case "/api/images/delete": {
      const b = await json<{ path: string; inUse?: boolean }>(req);
      return send(200, deletePicture(b.path, b.inUse === true));
    }
    case "/api/images/restore":
      restorePicture((await json<{ path: string }>(req)).path);
      return send(200, { ok: true });
    case "/api/board/welcome": {
      // The board a new account starts with: made once, when the first-run steps finish. One there
      // already (from an earlier first run) is the one: never a second.
      const name = `Welcome to ${appIdentity().appName}`;
      const had = listBoards().find((b) => b.name === name && !b.teamId);
      if (had) return send(200, had);
      const made = createWelcomeBoard(appIdentity().appName);
      // Its picture straight away: it's the first card a new person sees on Home.
      scheduleBoardThumb(made.id, 0);
      return send(200, summarizeBoard(made));
    }
    case "/api/board/new": {
      const name = (await json<{ name?: string }>(req)).name;
      // Online-first: when signed in, create the personal board online and keep a hidden local synced replica.
      if (authToken() && process.env.SCREENSHOTTER_NO_ACCOUNT !== "1") {
        try {
          const created = await createPersonalBoard(name ?? "Untitled board");
          const opened = await openCloudBoard(created.id);
          await applyDefaultLibrariesToNewBoard(opened.board.id, {
            teamId: null,
            by: "studio",
            onOps: (ops) => {
              if (ops.length && isSyncedBoard(opened.board.id)) {
                void pushSyncedOps(opened.board.id, ops).catch(() => undefined);
              }
            },
          });
          const finalBoard = getBoard(opened.board.id);
          return send(200, { ...finalBoard, _team: { teamId: null, scope: "personal" }, live: opened.live });
        } catch (e) {
          console.error("[cloud] online-first create fell back to local:", (e as Error).message);
        }
      }
      const b = createBoard(name, "studio");
      await applyDefaultLibrariesToNewBoard(b.id, { teamId: null, by: "studio" });
      return send(200, getBoard(b.id));
    }
    case "/api/libraries/publish": {
      const a = z
        .object({
          boardId: z.string().min(1),
          scope: z.enum(["personal", "team"]).optional(),
          isDefault: z.boolean().optional(),
        })
        .parse(await json(req));
      const { pkg, board } = await publishBoardAsLibrary(a.boardId, { scope: a.scope, isDefault: a.isDefault });
      if (isSyncedBoard(a.boardId) && board.library) {
        void pushSyncedOps(a.boardId, [{ op: "libraryMeta", meta: board.library }]).catch(() => undefined);
      }
      onlineCache.at = 0;
      return send(200, { library: pkg, rev: board.rev, meta: board.library });
    }
    case "/api/libraries/unpublish": {
      const a = z.object({ boardId: z.string().min(1) }).parse(await json(req));
      const board = await unpublishBoardAsLibrary(a.boardId);
      if (board && isSyncedBoard(a.boardId)) {
        void pushSyncedOps(a.boardId, [{ op: "libraryMeta", meta: null }]).catch(() => undefined);
      }
      onlineCache.at = 0;
      return send(200, { ok: true, rev: board?.rev });
    }
    case "/api/libraries/default": {
      const a = z.object({ boardId: z.string().min(1), isDefault: z.boolean() }).parse(await json(req));
      const summary = await setBoardLibraryDefault(a.boardId, a.isDefault);
      if (boardExists(a.boardId) && isSyncedBoard(a.boardId)) {
        const b = getBoard(a.boardId);
        if (b.library) void pushSyncedOps(a.boardId, [{ op: "libraryMeta", meta: b.library }]).catch(() => undefined);
      }
      onlineCache.at = 0;
      return send(200, { library: summary });
    }
    case "/api/board/library/enable": {
      const a = z.object({ boardId: z.string().min(1), libraryId: z.string().min(1) }).parse(await json(req));
      const r = await enableLibraryOnBoard(a.boardId, a.libraryId, "studio");
      if (r.ops.length && isSyncedBoard(a.boardId)) void pushSyncedOps(a.boardId, r.ops).catch(() => undefined);
      return send(200, { rev: r.board.rev, ops: r.ops, library: r.pkg });
    }
    case "/api/board/library/disable": {
      const a = z.object({ boardId: z.string().min(1), libraryId: z.string().min(1) }).parse(await json(req));
      const r = disableLibraryOnBoard(a.boardId, a.libraryId, "studio");
      if (r.ops.length && isSyncedBoard(a.boardId)) void pushSyncedOps(a.boardId, r.ops).catch(() => undefined);
      return send(200, { rev: r.board.rev, ops: r.ops });
    }
    case "/api/board/library/update": {
      const a = z
        .object({
          boardId: z.string().min(1),
          libraryId: z.string().min(1),
          tokens: z.boolean().optional(),
          fonts: z.boolean().optional(),
          shaders: z.boolean().optional(),
          components: z.array(z.string()).optional(),
        })
        .parse(await json(req));
      const r = await updateLibraryOnBoard(a.boardId, a.libraryId, {
        tokens: a.tokens,
        fonts: a.fonts,
        shaders: a.shaders,
        components: a.components,
        by: "studio",
      });
      if (r.ops.length && isSyncedBoard(a.boardId)) void pushSyncedOps(a.boardId, r.ops).catch(() => undefined);
      return send(200, { rev: r.board.rev, ops: r.ops, diff: r.diff });
    }
    case "/api/board/lod/meta": {
      const a = z.object({ id: z.string().min(1), roots: z.array(z.string()).max(2000).optional(), w: z.number().optional() }).parse(await json(req));
      const b = getBoard(a.id);
      const roots = a.roots ?? b.pages.flatMap((p) => p.children);
      return send(200, { rev: b.rev, items: lodStatus(b, roots, a.w) });
    }
    case "/api/board/lod/warm": {
      const a = z.object({ id: z.string().min(1), roots: z.array(z.string()).min(1).max(24), w: z.number().optional() }).parse(await json(req));
      const items = await warmLodBatch(a.id, a.roots, a.w);
      // Lazily upload baked WebP LODs for synced boards so browser viewers get 60fps zoom too.
      if (isSyncedBoard(a.id) && authToken()) {
        const tier: "256" | "768" = (a.w ?? 768) <= 320 ? "256" : "768";
        const boardRevNow = getBoard(a.id).rev;
        for (const [rootId, info] of Object.entries(items)) {
          if (!info.ready) continue;
          const f = cachedLodFile(info.hash);
          if (f && existsSync(f)) {
            void uploadBoardLod(a.id, rootId, tier, boardRevNow, readFileSync(f)).catch(() => undefined);
          }
        }
      }
      return send(200, { items });
    }
    case "/api/board/ops": {
      const b = await json<{ id: string; ops: Op[]; base?: number; client?: string }>(req);
      const beforeBoard = getBoard(b.id);
      const beforeFirstId = beforeBoard.pages[0]?.children[0];
      const beforeFirstNode = beforeFirstId ? beforeBoard.nodes[beforeFirstId] : undefined;
      // The Studio sends steps with components' copies already worked out.
      // A copy placed meanwhile (by an agent) that they didn't know of is brought in line too.
      const changed = changeBoard(b.id, b.ops, "studio", b.base, { expand: false, reconcile: true });
      const resPayload = { rev: changed.board.rev, updatedAt: changed.board.updatedAt, stale: changed.stale || Boolean(changed.repaired) };
      if (!b.ops.every((o) => o.op === "working" || o.op === "agent")) {
        const afterFirstId = changed.board.pages[0]?.children[0];
        const afterFirstNode = afterFirstId ? changed.board.nodes[afterFirstId] : undefined;
        const globalsTouched =
          changed.board.tokens !== beforeBoard.tokens ||
          changed.board.fonts !== beforeBoard.fonts ||
          changed.board.shaders !== beforeBoard.shaders;
        if (afterFirstId !== beforeFirstId || afterFirstNode !== beforeFirstNode || globalsTouched) {
          scheduleBoardThumb(b.id);
        }
        if (versionsInCloud(b.id)) void maybeCloudAutoSnapshot(b.id);
        else scheduleAutoSnapshot(b.id, { board: changed.board });
        if (isSyncedBoard(b.id)) void pushSyncedOps(b.id, changed.applied).catch((e) => console.error("[cloud] push", e));
        // Fan out local Studio edits immediately to any sibling browser tabs viewing the same board.
        broadcastLocalBoardEvent(b.id, {
          t: "studio_ops",
          boardId: b.id,
          rev: changed.board.rev,
          ops: changed.applied,
          updatedAt: changed.board.updatedAt,
          ...(b.client ? { client: b.client } : {}),
        });
      }
      return send(200, resPayload);
    }
    case "/api/board/versions/save": {
      const a = z
        .object({
          id: z.string().min(1),
          label: z.string().max(160).optional(),
          note: z.string().max(1000).optional(),
          kind: z.enum(["manual", "auto", "agent"]).optional(),
          published: z.boolean().optional(),
          // An outside agent's checkpoint or finished work (its MCP server asks here, so a board
          // that's online gets it in the cloud like the person's own).
          by: z.string().max(80).optional(),
          agent: z.string().max(40).optional(),
        })
        .parse(await json(req));
      const saved = await saveBoardVersion(a.id, { kind: a.kind ?? "manual", label: a.label, note: a.note, published: a.published, by: a.by ?? "You", agent: a.agent });
      if (saved.cloud) return send(200, { entry: saved.entry, versions: (await listCloudVersions(a.id)).versions, cloud: true });
      return send(200, { entry: saved.entry, versions: listVersions(a.id) });
    }
    case "/api/board/versions/update": {
      const a = z
        .object({
          id: z.string().min(1),
          version: z.string().min(1),
          label: z.string().max(160).optional(),
          note: z.string().max(1000).optional(),
          published: z.boolean().optional(),
        })
        .parse(await json(req));
      if (isSyncedBoard(a.id) && authToken()) {
        const updated = await updateCloudVersion(a.id, a.version, { label: a.label, note: a.note, published: a.published });
        const list = await listCloudVersions(a.id);
        return send(200, { entry: updated.entry, versions: list.versions, cloud: true });
      }
      const entry = updateVersion(a.id, a.version, { label: a.label, note: a.note });
      return send(200, { entry, versions: listVersions(a.id) });
    }
    case "/api/board/versions/delete": {
      const a = z.object({ id: z.string().min(1), version: z.string().min(1) }).parse(await json(req));
      if (isSyncedBoard(a.id) && authToken()) {
        const deleted = await deleteCloudVersion(a.id, a.version);
        const list = await listCloudVersions(a.id);
        return send(200, { ...deleted, versions: list.versions, cloud: true });
      }
      const resDel = deleteVersion(a.id, a.version);
      return send(200, { ...resDel, versions: listVersions(a.id) });
    }
    case "/api/board/versions/restore": {
      const a = z.object({ id: z.string().min(1), version: z.string().min(1) }).parse(await json(req));
      if (isSyncedBoard(a.id) && authToken()) {
        await settleBoardSync(a.id, 3000).catch(() => false);
        const restored = await restoreCloudVersion(a.id, a.version);
        await openCloudBoard(a.id, undefined, { discardPending: true });
        const list = await listCloudVersions(a.id);
        scheduleBoardThumb(a.id, 0);
        return send(200, { board: restored.board, rev: restored.rev, backup: true, versions: list.versions, cloud: true });
      }
      const out = restoreVersion(a.id, a.version, { by: "You" });
      scheduleBoardThumb(a.id, 0);
      return send(200, { ...out, versions: listVersions(a.id) });
    }
    case "/api/board/versions/duplicate": {
      const a = z.object({ id: z.string().min(1), version: z.string().min(1), name: z.string().max(160).optional() }).parse(await json(req));
      if (isSyncedBoard(a.id) && authToken()) {
        const snap = await getCloudVersion(a.id, a.version);
        await ensureBoardTeamAssets(snap.board).catch(() => undefined);
        const suffix = snap.entry?.label ? ` (${snap.entry.label})` : " (version copy)";
        const created = createBoardFromSnapshot(snap.board, a.name, suffix);
        scheduleBoardThumb(created.id, 0);
        return send(200, { board: summarizeBoard(created), id: created.id });
      }
      const created = duplicateVersionAsBoard(a.id, a.version, a.name);
      scheduleBoardThumb(created.id, 0);
      return send(200, { board: summarizeBoard(created), id: created.id });
    }
    case "/api/board/versions/auto": {
      const a = z.object({ id: z.string().min(1), idle: z.boolean().optional() }).parse(await json(req));
      const entry = versionsInCloud(a.id) ? await maybeCloudAutoSnapshot(a.id, { idle: a.idle !== false }) : maybeAutoSnapshot(a.id, { idle: a.idle !== false });
      return send(200, { entry });
    }
    case "/api/board/boolean": {
      const a = z
        .object({
          op: z.enum(["union", "subtract", "intersect", "exclude"]),
          paths: z.array(z.object({ d: z.string(), fillRule: z.string().optional() })).min(1).max(64),
        })
        .parse(await json(req));
      return send(200, await runBooleanOp(a.op, a.paths));
    }
    case "/api/board/outline-text": {
      const a = z.object({ id: z.string().min(1), nodes: z.array(z.string()).min(1).max(200) }).parse(await json(req));
      return send(200, { outlines: await outlineText(getBoard(a.id), a.nodes) });
    }
    case "/api/cloud/signin/start": {
      const a = await json<{ serverUrl?: string }>(req);
      return send(200, await startDeviceSignIn(a.serverUrl));
    }
    case "/api/cloud/signin/email/send": {
      const a = await json<{ email: string }>(req);
      return send(200, await sendEmailCode(a.email ?? ""));
    }
    case "/api/cloud/signin/email/verify": {
      const a = await json<{ email: string; code: string }>(req);
      const signed = await signInWithEmailCode(a.email ?? "", a.code ?? "");
      onlineCache.boards = [];
      onlineCache.at = 0;
      onlineCache.loaded = false;
      reconnectOfflineRooms();
      return send(200, signed);
    }
    case "/api/cloud/profile": {
      const a = await json<{ name: string }>(req);
      return send(200, await updateProfile(a.name ?? ""));
    }
    case "/api/cloud/signin/cancel": {
      cancelDeviceSignIn();
      return send(200, { ok: true });
    }
    case "/api/cloud/signout": {
      closeAllLiveRooms();
      onlineCache.boards = [];
      onlineCache.at = 0;
      onlineCache.loaded = false;
      await signOut();
      return send(200, { ok: true });
    }
    case "/api/cloud/server": {
      const a = await json<{ serverUrl: string }>(req);
      closeAllLiveRooms();
      onlineCache.boards = [];
      onlineCache.at = 0;
      onlineCache.loaded = false;
      return send(200, { serverUrl: setServerUrl(a.serverUrl) });
    }
    case "/api/cloud/teams/create": {
      const a = z.object({ name: z.string().trim().min(1).max(120) }).parse(await json(req));
      return send(200, await createTeam(a.name));
    }
    case "/api/cloud/teams/invite": {
      const a = z.object({ teamId: z.string().min(1), email: z.string().trim().email(), role: z.enum(["member", "admin"]).optional() }).parse(await json(req));
      return send(200, await inviteToTeam(a.teamId, a.email, a.role ?? "member"));
    }
    case "/api/cloud/teams/cancel-invite": {
      const a = z.object({ invitationId: z.string().min(1) }).parse(await json(req));
      await cancelTeamInvitation(a.invitationId);
      return send(200, { ok: true });
    }
    case "/api/cloud/teams/delete": {
      const a = z.object({ teamId: z.string().min(1) }).parse(await json(req));
      const gone = await deleteTeam(a.teamId);
      for (const id of gone.boards) closeLiveRoom(id);
      return send(200, { ok: true, boards: gone.boards.length });
    }
    case "/api/cloud/teams/boards/new": {
      const a = z.object({ teamId: z.string().min(1), teamName: z.string().optional(), name: z.string().trim().min(1).max(200).optional() }).parse(await json(req));
      const made = await createTeamBoard(a.teamId, a.name ?? "Untitled board");
      return send(200, await openTeamBoard(made.id, a.teamName));
    }
    case "/api/cloud/boards/new": {
      const a = z.object({ name: z.string().trim().min(1).max(200).optional() }).parse(await json(req));
      const made = await createPersonalBoard(a.name ?? "Untitled board");
      return send(200, await openCloudBoard(made.id));
    }
    case "/api/cloud/boards/share": {
      const a = z
        .object({
          id: z.string().min(1),
          linkEnabled: z.boolean().optional(),
          allowComments: z.boolean().optional(),
          allowInspect: z.boolean().optional(),
          allowExport: z.boolean().optional(),
        })
        .parse(await json(req));
      const { id, ...patch } = a;
      return send(200, await updateBoardShare(id, patch));
    }
    case "/api/cloud/connections/disconnect": {
      const a = z.object({ id: z.string().min(1) }).parse(await json(req));
      return send(200, await disconnectApp(a.id));
    }
    case "/api/cloud/boards/collaborators/invite": {
      const a = z.object({ id: z.string().min(1), email: z.string().trim().email() }).parse(await json(req));
      return send(200, await inviteBoardCollaborator(a.id, a.email));
    }
    case "/api/cloud/boards/collaborators/remove": {
      const a = z.object({ id: z.string().min(1), target: z.string().min(1) }).parse(await json(req));
      return send(200, await removeBoardCollaborator(a.id, a.target));
    }
    case "/api/board/versions/publish": {
      const a = z.object({ id: z.string().min(1), version: z.string().min(1), published: z.boolean() }).parse(await json(req));
      return send(200, await setCloudVersionPublished(a.id, a.version, a.published));
    }
    case "/api/bridge/rename": {
      const a = z.object({ connectionId: z.string().min(1), name: z.string().trim().min(1).max(48), boardId: z.string().optional() }).parse(await json(req));
      const agent = renameBridgeAgent(a.connectionId, a.name);
      if (a.boardId && validBoardId(a.boardId)) {
        try {
          const b = getBoard(a.boardId);
          if (b.agents?.[agent.connectionId]) {
            changeBoard(a.boardId, [{ op: "agent", agent: { key: agent.connectionId, session: agent.connectionId, kind: agent.kind, name: agent.name, cwd: agent.cwd }, at: new Date().toISOString() }], "studio", undefined, { expand: false });
          }
        } catch {}
      }
      return send(200, { agent });
    }
    case "/api/cloud/boards/open": {
      const a = z.object({ id: z.string().min(1), teamName: z.string().optional() }).parse(await json(req));
      return send(200, await openTeamBoard(a.id, a.teamName));
    }
    case "/api/cloud/boards/online": {
      // You opened a board that's only on this Mac: it goes online (agents' calls never come here).
      const a = z.object({ id: z.string().min(1) }).parse(await json(req));
      return send(200, await bringBoardOnline(a.id));
    }
    case "/api/cloud/boards/close": {
      const a = await json<{ id?: string }>(req);
      if (a.id) releaseLiveRoomIfIdle(a.id);
      return send(200, { ok: true });
    }
    case "/api/cloud/boards/rename": {
      const a = z.object({ id: z.string().min(1), name: z.string().trim().min(1).max(200) }).parse(await json(req));
      const renamed = await renameTeamBoard(a.id, a.name);
      if (boardExists(a.id)) {
        try {
          writeSyncedBoard({ ...getBoard(a.id), name: renamed.name });
        } catch {}
      }
      for (const b of onlineCache.boards) if (b.id === a.id) b.name = renamed.name;
      return send(200, renamed);
    }
    case "/api/cloud/boards/delete": {
      const a = z.object({ id: z.string().min(1) }).parse(await json(req));
      closeLiveRoom(a.id);
      await deleteTeamBoard(a.id);
      return send(200, { ok: true });
    }
    case "/api/cloud/boards/move": {
      const a = z.object({ id: z.string().min(1), teamId: z.string().min(1), teamName: z.string().optional() }).parse(await json(req));
      const moved = await moveLocalBoardToTeam(a.id, a.teamId, a.teamName);
      if (a.id !== "scratchpad") {
        closeLiveRoom(a.id);
        onlineCache.boards = onlineCache.boards.filter((b) => b.id !== a.id);
      }
      return send(200, await openTeamBoard(moved.id, a.teamName));
    }
    case "/api/cloud/live/presence": {
      const a = await json<{ id: string; p: PeerPresence }>(req);
      if (a.id && a.p) sendLivePresence(a.id, a.p);
      return send(200, { ok: true });
    }
    case "/api/cloud/images/generate": {
      const a = z
        .object({
          prompt: z.string().trim().min(1, "Describe the image you want.").max(4000),
          provider: z.enum(["openai", "gemini"]),
          model: z.string().trim().min(1).max(100).optional(),
          aspect: z.enum(["1:1", "4:3", "3:2", "16:9", "3:4", "2:3", "9:16"]).optional(),
          quality: z.enum(["fast", "balanced", "best"]).optional(),
          background: z.enum(["auto", "opaque", "transparent"]).optional(),
          referencePath: z.string().trim().optional(),
          referenceDataUrl: z.string().optional(),
        })
        .parse(await json(req));
      let reference: { data: string; mimeType: string } | undefined;
      if (a.referenceDataUrl) {
        const m = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=\s]+)$/i.exec(a.referenceDataUrl);
        if (!m) throw new HttpError(400, "Reference images must be PNG, JPEG or WebP.");
        reference = { mimeType: m[1].toLowerCase(), data: m[2].replace(/\s+/g, "") };
      } else if (a.referencePath) {
        let localPath = a.referencePath;
        let mimeType = "";
        const teamMatch = /^\/api\/assets\/([^/]+)\/([a-f0-9]{16,64})$/i.exec(localPath);
        const boardMatch = /^\/api\/boards\/([^/]+)\/assets\/([a-f0-9]{16,64})$/i.exec(localPath);
        if (teamMatch) {
          const hit = await downloadTeamAsset(decodeURIComponent(teamMatch[1]), teamMatch[2]);
          localPath = hit.file;
          mimeType = hit.mime;
        } else if (boardMatch) {
          const hit = await downloadBoardAsset(decodeURIComponent(boardMatch[1]), boardMatch[2]);
          localPath = hit.file;
          mimeType = hit.mime;
        } else {
          if (!allowedFile(localPath) || !existsSync(localPath)) throw new HttpError(404, "That reference image couldn't be found.");
        }
        const ext = path.extname(localPath).toLowerCase();
        mimeType = (mimeType || MIME[ext] || "").split(";")[0].trim().toLowerCase();
        if (mimeType === "image/png" || mimeType === "image/jpeg" || mimeType === "image/webp") {
          reference = { mimeType, data: readFileSync(localPath).toString("base64") };
        } else if (/\.(gif|heic|tiff?|bmp)$/i.test(ext)) {
          const tmp = path.join(cacheDir("tmp"), `ref-${timestamp()}.png`);
          try {
            await convertImage(localPath, tmp, { format: "png" });
            reference = { mimeType: "image/png", data: readFileSync(tmp).toString("base64") };
          } finally {
            rmSync(tmp, { force: true });
          }
        } else {
          throw new HttpError(415, "Reference images must be PNG, JPEG or WebP.");
        }
      }
      const ac = new AbortController();
      const abort = () => !res.writableEnded && ac.abort();
      res.on("close", abort);
      try {
        const out = await generateCloudImage({
          prompt: a.prompt,
          provider: a.provider,
          model: a.model,
          aspect: a.aspect,
          quality: a.quality,
          background: a.background,
          reference,
          signal: ac.signal,
        });
        const ext = out.mimeType === "image/jpeg" ? ".jpg" : out.mimeType === "image/webp" ? ".webp" : ".png";
        const file = path.join(ensureDir(path.join(outputRoot(), "images")), `ai-${slug(a.prompt.slice(0, 32)) || a.provider}-${timestamp()}${ext}`);
        writeFileSync(file, out.bytes);
        const dim = await imageSize(file).catch(() => ({}));
        return send(200, { path: file, ...dim, provider: out.provider, model: out.model, mimeType: out.mimeType });
      } finally {
        res.off("close", abort);
      }
    }
    case "/api/board/import-website": {
      // A website onto a board (a new one, without `id`), as layers: it takes a while, so it says how far it's got.
      const a = z.object({ id: z.string().optional(), url: z.string(), width: z.number().optional(), fullPage: z.boolean().optional(), page: z.string().optional() }).parse(await json(req));
      const progress = jobProgress(url);
      const { applied, ...imported } = await importWebsite(a.id || null, { url: a.url, width: a.width, fullPage: a.fullPage, page: a.page }, "studio", (f, step) => progress?.(f, step));
      scheduleBoardThumb(imported.board);
      if (versionsInCloud(imported.board)) void maybeCloudAutoSnapshot(imported.board);
      else maybeAutoSnapshot(imported.board);
      if (isSyncedBoard(imported.board) && applied?.length) void pushSyncedOps(imported.board, applied).catch((e) => console.error("[cloud] import push", e));
      return send(200, imported);
    }
    case "/api/board/import-figma": {
      // A Figma file (or one frame of it) onto a board (a new one, without `id`), as layers.
      const a = z.object({ id: z.string().optional(), url: z.string(), token: z.string().optional(), page: z.string().optional() }).parse(await json(req));
      const progress = jobProgress(url);
      const { applied, ...imported } = await importFigma(a.id || null, { url: a.url, token: a.token, page: a.page }, "studio", (f, step) => progress?.(f, step));
      scheduleBoardThumb(imported.board);
      if (versionsInCloud(imported.board)) void maybeCloudAutoSnapshot(imported.board);
      else maybeAutoSnapshot(imported.board);
      if (isSyncedBoard(imported.board) && applied?.length) void pushSyncedOps(imported.board, applied).catch((e) => console.error("[cloud] import push", e));
      return send(200, imported);
    }
    case "/api/chat/send": {
      const a = z.object({ thread: z.string().optional(), board: z.string(), agent: z.enum(["claude", "codex", "opencode", "agy"]), text: z.string().min(1).max(20000), page: z.string().optional(), selection: z.array(z.string()).max(200).optional() }).parse(await json(req));
      return send(200, sendChat({ ...a, agent: a.agent as AgentId }));
    }
    case "/api/chat/stop": {
      const { id } = await json<{ id: string }>(req);
      stopChat(id);
      return send(200, { ok: true });
    }
    case "/api/chat/delete": {
      const { id } = await json<{ id: string }>(req);
      deleteThread(id);
      return send(200, { ok: true });
    }
    case "/api/board/import-fig": {
      // A .fig file (Figma's File › Save local copy), its bytes as the body: onto a board (a new one, without `id`).
      const chunks: Buffer[] = [];
      let size = 0;
      for await (const c of req) {
        size += (c as Buffer).length;
        if (size > 1024 * 1024 * 1024) throw new HttpError(413, "That .fig file is larger than 1 GB");
        chunks.push(c as Buffer);
      }
      const progress = jobProgress(url);
      const { applied, ...imported } = await importFig(url.searchParams.get("id") || null, { data: Buffer.concat(chunks), page: url.searchParams.get("page") ?? undefined, figmaPage: url.searchParams.get("figmaPage") ?? undefined }, "studio", (f, step) => progress?.(f, step));
      scheduleBoardThumb(imported.board);
      if (versionsInCloud(imported.board)) void maybeCloudAutoSnapshot(imported.board);
      else maybeAutoSnapshot(imported.board);
      if (isSyncedBoard(imported.board) && applied?.length) void pushSyncedOps(imported.board, applied).catch((e) => console.error("[cloud] import push", e));
      return send(200, imported);
    }
    case "/api/board/import-fig-paste": {
      // Frames copied in Figma (⌘C): what Figma put on the clipboard, as HTML.
      const a = z.object({ id: z.string().optional(), html: z.string().max(200 * 1024 * 1024), page: z.string().optional() }).parse(await json(req));
      const { applied, ...imported } = await importFig(a.id || null, { html: a.html, page: a.page }, "studio");
      scheduleBoardThumb(imported.board);
      if (versionsInCloud(imported.board)) void maybeCloudAutoSnapshot(imported.board);
      else maybeAutoSnapshot(imported.board);
      if (isSyncedBoard(imported.board) && applied?.length) void pushSyncedOps(imported.board, applied).catch((e) => console.error("[cloud] import push", e));
      return send(200, imported);
    }
    case "/api/figma-token": {
      // The token for this run (the Mac app keeps it in the Keychain for the next).
      const { token } = await json<{ token?: string }>(req);
      if (token?.trim()) process.env.FIGMA_TOKEN = token.trim();
      else delete process.env.FIGMA_TOKEN;
      return send(200, { hasToken: Boolean(process.env.FIGMA_TOKEN) });
    }
    case "/api/board/comment":
      return send(200, await commentRoute(await json(req)));
    case "/api/board/agent-comment": {
      // An outside agent's reply or new thread on an online board, from its MCP server: only the
      // Studio is sure to be signed in (the app keeps the sign-in in Keychain), and a comment that
      // only reaches this Mac is wiped by the next sync from the server.
      const a = z
        .object({
          id: z.string().min(1),
          do: z.enum(["reply", "new"]),
          comment: z.string().optional(),
          layer: z.string().optional(),
          messageId: z.string().max(64).optional(),
          threadId: z.string().max(64).optional(),
          text: z.string().min(1).max(8000),
          agent: z.object({ key: z.string().max(80), name: z.string().max(80), kind: z.string().max(40).optional() }),
        })
        .parse(await json(req));
      if (!isSyncedBoard(a.id)) throw new HttpError(400, "That board isn't online: its comments are on this Mac.");
      if (!authToken()) throw new HttpError(401, "Glassine isn't signed in.");
      if (a.do === "reply") {
        if (!a.comment) throw new HttpError(400, "Which comment?");
        await replyCloudComment(a.id, a.comment, { ...(a.messageId ? { id: a.messageId } : {}), text: a.text, agent: a.agent });
      } else {
        if (!a.layer) throw new HttpError(400, "Which layer?");
        await createCloudComment(a.id, { ...(a.threadId ? { id: a.threadId } : {}), anchor: anchorFor(getBoard(a.id), { layer: a.layer }), text: a.text, agent: a.agent });
      }
      const refreshed = await fetchCloudComments(a.id).catch(() => null);
      if (refreshed) writeSyncedComments(a.id, refreshed);
      return send(200, { ok: true });
    }
    case "/api/board/delete": {
      const id = (await json<{ id: string }>(req)).id;
      // An online board (or one only online): deleted online too, else it would come back. Only its
      // owner can; the server says so to anyone else.
      const meta = getSyncMeta(id);
      const here = boardExists(id);
      if ((meta || !here) && authToken()) {
        try {
          await deleteOnlineBoard(id);
        } catch (e) {
          // Gone online already (or never yours to see): what's left is the copy here, if there is one.
          if (!(e instanceof CloudError && e.status === 404)) throw e;
          if (!here) throw new HttpError(404, "There's no such board.");
          deleteBoard(id);
        }
        closeLiveRoom(id);
        onlineCache.boards = onlineCache.boards.filter((b) => b.id !== id);
      } else deleteBoard(id);
      deleteLocalLibrary(id);
      return send(200, { ok: true });
    }
    case "/api/board/duplicate": {
      const copy = duplicateBoard((await json<{ id: string }>(req)).id);
      scheduleBoardThumb(copy.id, 200);
      return send(200, summarizeBoard(copy));
    }
    case "/api/board/export": {
      const a = await json<{ id: string; nodes: string[]; scale?: number; format?: "png" | "jpeg" }>(req);
      const b = getBoard(a.id);
      const format = a.format === "jpeg" ? "jpeg" : "png";
      const { images } = await drawLayers(b, a.nodes, { scale: Math.max(0.5, Math.min(4, a.scale ?? 2)), format, transparent: format === "png" });
      const folder = ensureDir(path.join(outputRoot(), "boards", slug(b.name) || b.id));
      const files: string[] = [];
      const taken = new Map<string, number>();
      for (const id of a.nodes) {
        if (!images[id]) continue;
        // Two artboards called the same (a duplicate keeps its name) go to "Name" and "Name 2".
        const name = fileNameOf(b.nodes[id]?.name ?? id);
        const n = (taken.get(name.toLowerCase()) ?? 0) + 1;
        taken.set(name.toLowerCase(), n);
        const f = path.join(folder, `${name}${n > 1 ? ` ${n}` : ""}${a.scale && a.scale !== 1 ? ` @${a.scale}x` : ""}.${format === "jpeg" ? "jpg" : "png"}`);
        writeFileSync(f, images[id]);
        files.push(f);
      }
      return send(200, { files });
    }
    case "/api/upload":
      return send(200, await upload(req, url));
    case "/api/reveal": {
      const { path: p } = await json<{ path: string }>(req);
      if (!allowedFile(p) && !copiedOut.has(p)) throw new HttpError(404, "Not found");
      await revealFile(p);
      return send(200, { ok: true });
    }
    default:
      throw new HttpError(404, "Not found");
  }
}

const UPLOAD_LIMIT = 4 * 1024 * 1024 * 1024;

/** Save a picture (images/) or a video (videos/, with its first frame as its still) into the library, streamed to disk. */
async function upload(req: http.IncomingMessage, url: URL) {
  const raw = url.searchParams.get("name") ?? "upload";
  const ext = (path.extname(raw).toLowerCase() || ".png").replace(/[^.a-z0-9]/g, "");
  const video = url.searchParams.get("kind") === "video";
  if (video && !VIDEO_EXT.test(ext)) throw new HttpError(400, "Add an MP4, MOV or WebM video");
  if (!video && ![".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg"].includes(ext)) throw new HttpError(400, "Add a PNG, JPEG, WebP, GIF or SVG");
  const file = path.join(ensureDir(path.join(outputRoot(), video ? "videos" : "images")), `${slug(path.parse(raw).name)}-${timestamp()}${ext}`);
  const declared = Number(req.headers["content-length"] ?? 0);
  if (declared > UPLOAD_LIMIT) throw new HttpError(413, "That file is larger than 4 GB");
  try {
    await pipeline(req, createWriteStream(file));
  } catch (e) {
    rmSync(file, { force: true });
    throw e;
  }
  if (video) {
    const { still, info } = await readVideo(file);
    return { path: portablePath(file), poster: still && portablePath(still), width: info?.width, height: info?.height, length: info?.length };
  }
  if (ext === ".svg") return { path: portablePath(file), ...(svgSize(readFileSync(file, "utf8")) ?? {}) };
  return { path: portablePath(file), ...(await imageSize(file).catch(() => ({}))) };
}

export async function startStudio(port = Number(process.env.SCREENSHOTTER_STUDIO_PORT ?? 4545), open = true): Promise<http.Server> {
  const server = http.createServer((req, res) => {
    route(req, res, port).catch((e) => {
      const status = e instanceof HttpError ? e.status : e instanceof CloudError ? (e.status || 502) : e instanceof z.ZodError ? 400 : 500;
      const message = e instanceof z.ZodError ? e.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") : (e as Error).message;
      if (!res.headersSent) res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: message }));
    });
  });
  server.on("close", () => {
    setBridgeBoardOpsListener(null);
    closeStudioLiveWs();
    closeAgentBridge();
    closeAllLiveRooms();
    flushBoardSnapshots();
  });
  attachAgentBridge(server);
  attachStudioLiveWs(server);
  setBridgeBoardOpsListener((ev) => {
    // 1. Trigger immediate cloud outbox flush for synced boards (eliminates 160ms polling lag).
    if (!ev.onlyWorking) triggerOutboxDrain(ev.boardId);
    // 2. Push delta directly to any open Studio UI tab over /studio-live (eliminates 700ms poll & full reload).
    const bridge = new Map(connectedBridgeAgents(ev.boardId).map((a) => [a.connectionId, a]));
    const presence = Array.isArray(ev.presence)
      ? ev.presence.map((p: any) => {
          const b = bridge.get(p?.session ?? p?.key);
          return b ? { ...p, name: b.name, state: b.state, activeAt: Date.parse(b.lastSeenAt) } : p;
        })
      : undefined;
    broadcastLocalBoardEvent(ev.boardId, {
      t: "mcp_ops",
      boardId: ev.boardId,
      rev: ev.rev,
      ops: ev.ops,
      onlyWorking: Boolean(ev.onlyWorking),
      agent: ev.agent,
      ...(ev.working ? { working: ev.working } : {}),
      ...(presence ? { presence } : {}),
    });
  });
  server.requestTimeout = 0;
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error(`Invalid port "${port}". Use --port <0-65535> (0 picks a free port).`);
  await new Promise<void>((resolve, reject) => {
    server.once("error", (e: NodeJS.ErrnoException) =>
      reject(e.code === "EADDRINUSE" ? new Error(`Port ${port} is already in use (is the studio already running?). Try --port ${port + 1}.`) : e),
    );
    server.listen(port, "127.0.0.1", () => {
      port = (server.address() as import("node:net").AddressInfo).port;
      resolve();
    });
  });
  const url = `http://127.0.0.1:${port}`;
  // Agents using the MCP server find this Studio's library and local WS bridge port through this note.
  noteStudioFolder(outputRoot(), port);
  // Start the renderer now, so the first board doesn't wait for it.
  void getBrowser().catch(() => undefined);
  // Settings › AI pictures: Fast or Best, as last saved.
  setImageQuality((loadState() as { ui?: { imageQuality?: unknown } })?.ui?.imageQuality);
  console.error(`Screenshotter Studio running at ${url} (output: ${outputRoot()})`);
  console.error(`SCREENSHOTTER_STUDIO_PORT=${port}`);
  if (open) await openExternal(url).catch(() => undefined);
  return server;
}
