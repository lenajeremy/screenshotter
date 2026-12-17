/**
 * Cloud account, teams, team boards and team assets.
 *
 * Talks to the collaboration server (server/): device sign-in for the Mac app, Better Auth teams
 * and invitations, team boards, and content-addressed pictures cached locally so the canvas and
 * headless exports read them quickly without exposing the bearer token to the page.
 */
import { createHash } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { mapCssUrls, mapSvgImages, settleStyle, svgImageAttrs, type Board, type BoardNode, type LibraryPackage, type LibrarySummary, type Op } from "../board/core.js";
import { boardThumb, clearSyncMeta, deleteBoard, getBoard, getSyncMeta, linkOnlineBoard, listBoards, setSyncMeta, writeSyncedBoard } from "../board/store.js";
import { cacheDir, ensureDir, libraryFolder, outputRoot, resolveUserPath } from "../util/files.js";
import { LOCAL_REF, fromFileRef } from "../util/platform.js";

export const DEFAULT_SERVER_URL = "https://glassine.thesunset.live";
const MAC_CLIENT_ID = "glassine-mac";

export interface CloudUser {
  id: string;
  email: string;
  name: string;
  image?: string | null;
  plan?: "free" | "pro";
  effectivePlan?: "free" | "pro" | "team";
  /** The plans' phase ("preview": everything unlocked for testing) and the account's own plan. */
  plans?: { mode: "preview" | "enforce"; graceUntil: string | null; personal?: { plan: "free" | "pro"; source: string | null; endsAt: string | null } };
}

export interface CloudTeam {
  id: string;
  name: string;
  slug: string;
  role: string;
  /** Whether the team has Team now, where its plan came from and when it ends. */
  plan?: { active: boolean; source: string | null; endsAt: string | null };
}

export interface BoardShareSettings {
  linkEnabled: boolean;
  allowComments: boolean;
  allowInspect: boolean;
  allowExport: boolean;
}

export interface BoardAccessInfo {
  role: "owner" | "admin" | "member" | "editor" | "viewer";
  ownerHasPro: boolean;
  canEdit: boolean;
  canAdmin: boolean;
  canManageShare: boolean;
  canComment: boolean;
  canInspect: boolean;
  canExport: boolean;
  canSeeLiveCursors: boolean;
  canSeeAllVersions: boolean;
  canSeePublishedVersions: boolean;
  upgradeRequiredForEdit: boolean;
}

export interface CloudBoardSummary {
  id: string;
  teamId?: string | null;
  teamName?: string;
  ownerId?: string | null;
  ownerName?: string | null;
  ownerEmail?: string | null;
  role?: string;
  name: string;
  rev: number;
  commentRev?: number;
  linkEnabled?: boolean;
  allowComments?: boolean;
  allowInspect?: boolean;
  allowExport?: boolean;
  updatedAt: string;
  thumb?: string;
  thumbAt?: number;
  isLibrary?: boolean;
  libraryVersion?: number;
  libraryDefault?: boolean;
}

export interface TeamBoardSummary {
  id: string;
  teamId: string;
  name: string;
  rev: number;
  updatedAt: string;
  thumb?: string;
  thumbAt?: number;
  isLibrary?: boolean;
  libraryVersion?: number;
  libraryDefault?: boolean;
}

export interface TeamMember {
  id: string;
  userId: string;
  role: string;
  user: { id: string; name: string; email: string; image?: string | null };
}

export interface TeamInvitation {
  id: string;
  email: string;
  role: string;
  status: string;
  expiresAt?: string;
}

interface StoredAccount {
  serverUrl?: string;
  /** Kept in .studio/account.json (0600) outside the Mac app; inside the app Keychain holds it. */
  token?: string;
  user?: CloudUser;
  teams?: CloudTeam[];
}

// In the library's folder: the Studio's own, and the one an agent's MCP server points at the
// Studio's, so an agent finds the person's sign-in. (outputRoot() was the agent's project folder
// there, so agents never found it and their replies on online boards stayed on the Mac.)
const accountFile = () => {
  const dir = path.join(libraryFolder(), ".studio");
  mkdirSync(dir, { recursive: true });
  return path.join(dir, "account.json");
};

function readStored(): StoredAccount {
  try {
    const raw = readFileSync(accountFile(), "utf8");
    const data = JSON.parse(raw);
    return data && typeof data === "object" ? (data as StoredAccount) : {};
  } catch {
    return {};
  }
}

function writeStored(next: StoredAccount): void {
  const file = accountFile();
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify(next, null, 2), { mode: 0o600 });
  try {
    chmodSync(tmp, 0o600);
  } catch {}
  renameSync(tmp, file);
}

/** In-memory token for this run (takes precedence over env/disk once signed in or signed out). */
let memoryToken: string | null = null;
let memoryServerUrl: string | null = null;

export function normalizeServerUrl(url?: string): string {
  const raw = (url ?? "").trim();
  if (!raw) return DEFAULT_SERVER_URL;
  const withProto = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  return withProto.replace(/\/+$/, "");
}

export function serverUrl(): string {
  if (memoryServerUrl) return memoryServerUrl;
  const env = process.env.GLASSINE_SERVER_URL || process.env.SCREENSHOTTER_SERVER_URL;
  if (env?.trim()) return normalizeServerUrl(env);
  const stored = readStored().serverUrl;
  return stored ? normalizeServerUrl(stored) : DEFAULT_SERVER_URL;
}

export function setServerUrl(url: string): string {
  const normalized = normalizeServerUrl(url);
  memoryServerUrl = normalized;
  const cur = readStored();
  writeStored({ ...cur, serverUrl: normalized });
  return normalized;
}

export function authToken(): string {
  if (memoryToken !== null) return memoryToken;
  const env = process.env.GLASSINE_AUTH_TOKEN?.trim();
  if (env) return env;
  return readStored().token?.trim() ?? "";
}

export function setAuthToken(token: string, persistToFile = true): void {
  const clean = token.trim();
  memoryToken = clean;
  if (clean) process.env.GLASSINE_AUTH_TOKEN = clean;
  else delete process.env.GLASSINE_AUTH_TOKEN;
  const cur = readStored();
  if (persistToFile) {
    if (clean) writeStored({ ...cur, serverUrl: serverUrl(), token: clean });
    else {
      const { token: _t, user: _u, teams: _ts, ...rest } = cur;
      writeStored(rest);
    }
  } else if (!clean) {
    const { token: _t, user: _u, teams: _ts, ...rest } = cur;
    writeStored(rest);
  }
}

export class CloudError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Call the collaboration server with our Bearer token and Origin header. */
export async function cloudFetch<T = any>(
  route: string,
  opts: { method?: string; body?: unknown; raw?: Buffer | Uint8Array; contentType?: string; token?: string; base?: string; timeoutMs?: number; signal?: AbortSignal } = {},
): Promise<T> {
  const base = opts.base ?? serverUrl();
  const token = opts.token ?? authToken();
  const headers: Record<string, string> = { Origin: base };
  if (token) headers.Authorization = `Bearer ${token}`;
  let body: BodyInit | undefined;
  if (opts.raw !== undefined) {
    headers["Content-Type"] = opts.contentType || "application/octet-stream";
    body = Buffer.from(opts.raw);
  } else if (opts.body !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(opts.body);
  }
  let res: Response;
  const timeout = AbortSignal.timeout(opts.timeoutMs ?? 20_000);
  const signal = opts.signal ? AbortSignal.any([opts.signal, timeout]) : timeout;
  try {
    res = await fetch(`${base}${route}`, {
      method: opts.method ?? (body !== undefined ? "POST" : "GET"),
      headers,
      body,
      signal,
    });
  } catch (e) {
    if (opts.signal?.aborted) throw new CloudError(499, "Generation cancelled.");
    throw new CloudError(0, `Couldn't reach the server at ${base}.`);
  }
  const text = await res.text();
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = { error: text };
  }
  if (!res.ok) {
    const msg = json?.error_description || json?.message || json?.error || `Server returned HTTP ${res.status}`;
    throw new CloudError(res.status, typeof msg === "string" ? msg : JSON.stringify(msg));
  }
  return json as T;
}

// ---------------------------------------------------------------------------------------------
// Device sign-in (Mac app approves a code in the browser, gets a Bearer token)

export interface DeviceSignInState {
  status: "idle" | "pending" | "approved" | "denied" | "expired" | "error";
  serverUrl: string;
  userCode?: string;
  displayCode?: string;
  verificationUrl?: string;
  user?: CloudUser;
  teams?: CloudTeam[];
  error?: string;
  /** Handed once to the Mac app so it can keep the token in Keychain. */
  token?: string;
}

interface ActiveDeviceFlow {
  id: number;
  deviceCode: string;
  userCode: string;
  displayCode: string;
  verificationUrl: string;
  serverUrl: string;
  intervalMs: number;
  expiresAt: number;
  status: DeviceSignInState["status"];
  user?: CloudUser;
  teams?: CloudTeam[];
  error?: string;
  token?: string;
  timer?: NodeJS.Timeout;
  cancelled?: boolean;
}

let flowSeq = 0;
let activeFlow: ActiveDeviceFlow | null = null;

function stopFlow(flow: ActiveDeviceFlow | null) {
  if (!flow) return;
  flow.cancelled = true;
  if (flow.timer) clearTimeout(flow.timer);
  flow.timer = undefined;
}

export async function startDeviceSignIn(customServerUrl?: string): Promise<DeviceSignInState> {
  stopFlow(activeFlow);
  const base = customServerUrl?.trim() ? setServerUrl(customServerUrl) : serverUrl();
  const data = await cloudFetch<{
    device_code: string;
    user_code: string;
    verification_uri: string;
    verification_uri_complete?: string;
    expires_in?: number;
    interval?: number;
  }>("/api/auth/device/code", { method: "POST", body: { client_id: MAC_CLIENT_ID }, token: "", base });

  const code = String(data.user_code ?? "").toUpperCase();
  const displayCode = code.length > 4 ? `${code.slice(0, 4)}-${code.slice(4)}` : code;
  const verificationUrl = data.verification_uri_complete || `${base}/device?user_code=${encodeURIComponent(code)}`;
  const flow: ActiveDeviceFlow = {
    id: ++flowSeq,
    deviceCode: data.device_code,
    userCode: code,
    displayCode,
    verificationUrl,
    serverUrl: base,
    intervalMs: Math.max(2000, Number(data.interval || 2) * 1000) + 150,
    expiresAt: Date.now() + Number(data.expires_in || 900) * 1000,
    status: "pending",
  };
  activeFlow = flow;
  schedulePoll(flow);
  return deviceSignInStatus();
}

function schedulePoll(flow: ActiveDeviceFlow) {
  if (flow.cancelled || flow.status !== "pending") return;
  flow.timer = setTimeout(() => void pollDevice(flow), flow.intervalMs);
  flow.timer.unref?.();
}

async function pollDevice(flow: ActiveDeviceFlow) {
  if (flow.cancelled || activeFlow?.id !== flow.id || flow.status !== "pending") return;
  if (Date.now() > flow.expiresAt) {
    flow.status = "expired";
    flow.error = "That sign-in code expired. Start again.";
    return;
  }
  try {
    const res = await fetch(`${flow.serverUrl}/api/auth/device/token`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: flow.serverUrl },
      body: JSON.stringify({
        grant_type: "urn:ietf:params:oauth:grant-type:device_code",
        device_code: flow.deviceCode,
        client_id: MAC_CLIENT_ID,
      }),
      signal: AbortSignal.timeout(15_000),
    });
    const json = (await res.json().catch(() => ({}))) as { access_token?: string; error?: string; error_description?: string };
    if (flow.cancelled || activeFlow?.id !== flow.id) return;
    if (json.access_token) {
      setServerUrl(flow.serverUrl);
      const persistToDisk = process.env.SCREENSHOTTER_APP !== "1" || process.env.SCREENSHOTTER_NO_KEYCHAIN === "1";
      setAuthToken(json.access_token, persistToDisk);
      // Also write token into account.json in all non-keychain setups; in native app UI saves to Keychain too.
      // Keep a fallback copy in 0600 account.json unless explicitly disabled so local studio restarts keep it.
      if (!persistToDisk) {
        const cur = readStored();
        writeStored({ ...cur, serverUrl: flow.serverUrl, token: json.access_token });
      }
      const me = await cloudFetch<{ user: CloudUser; teams: CloudTeam[] }>("/api/me", { token: json.access_token, base: flow.serverUrl });
      const cur = readStored();
      writeStored({ ...cur, serverUrl: flow.serverUrl, user: me.user, teams: me.teams });
      flow.user = me.user;
      flow.teams = me.teams;
      flow.token = json.access_token;
      flow.status = "approved";
      return;
    }
    if (json.error === "authorization_pending") {
      schedulePoll(flow);
      return;
    }
    if (json.error === "slow_down") {
      flow.intervalMs = Math.min(10_000, flow.intervalMs + 2000);
      schedulePoll(flow);
      return;
    }
    if (json.error === "access_denied") {
      flow.status = "denied";
      flow.error = "Sign-in was cancelled in your browser.";
      return;
    }
    if (json.error === "expired_token") {
      flow.status = "expired";
      flow.error = "That sign-in code expired. Start again.";
      return;
    }
    flow.status = "error";
    flow.error = json.error_description || json.error || "Sign-in didn't finish.";
  } catch {
    // Transient network blip while waiting for the person to approve in the browser: keep polling.
    schedulePoll(flow);
  }
}

export function deviceSignInStatus(consumeToken = false): DeviceSignInState {
  if (!activeFlow) return { status: "idle", serverUrl: serverUrl() };
  const token = consumeToken ? activeFlow.token : undefined;
  if (consumeToken && activeFlow.token) activeFlow.token = undefined;
  return {
    status: activeFlow.status,
    serverUrl: activeFlow.serverUrl,
    userCode: activeFlow.userCode,
    displayCode: activeFlow.displayCode,
    verificationUrl: activeFlow.verificationUrl,
    user: activeFlow.user,
    teams: activeFlow.teams,
    error: activeFlow.error,
    ...(token ? { token } : {}),
  };
}

export function cancelDeviceSignIn(): void {
  stopFlow(activeFlow);
  activeFlow = null;
}

// ---------------------------------------------------------------------------------------------
// Email sign-in: a six-digit code, typed in the app itself

const cleanEmail = (email: string) => email.trim().toLowerCase();

/** Email a six-digit sign-in code. */
export async function sendEmailCode(email: string): Promise<{ email: string }> {
  const to = cleanEmail(email);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) throw new CloudError(400, "That doesn't look like an email address.");
  await cloudFetch("/api/auth/email-otp/send-verification-otp", { method: "POST", body: { email: to, type: "sign-in" }, token: "" });
  return { email: to };
}

/** Sign in with the code from the email: keeps the session as the device flow does. */
export async function signInWithEmailCode(email: string, code: string): Promise<{ user: CloudUser; teams: CloudTeam[]; token: string }> {
  const base = serverUrl();
  const otp = code.replace(/\D/g, "");
  if (otp.length !== 6) throw new CloudError(400, "The code has six digits.");
  let res: Response;
  try {
    res = await fetch(`${base}/api/auth/sign-in/email-otp`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: base },
      body: JSON.stringify({ email: cleanEmail(email), otp }),
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new CloudError(0, "Couldn't reach Glassine. Check your connection and try again.");
  }
  const body = (await res.json().catch(() => ({}))) as { token?: string; message?: string; code?: string };
  if (!res.ok) {
    const why = `${body.code ?? ""} ${body.message ?? ""}`.toLowerCase();
    throw new CloudError(res.status, /expire/.test(why) ? "That code has expired. Send a new one." : /attempt/.test(why) ? "Too many tries. Send a new code." : "That code isn't right. Check it and try again.");
  }
  const token = res.headers.get("set-auth-token") || body.token || "";
  if (!token) throw new CloudError(500, "Signed in, but the server sent no session. Try again.");
  const persistToDisk = process.env.SCREENSHOTTER_APP !== "1" || process.env.SCREENSHOTTER_NO_KEYCHAIN === "1";
  setAuthToken(token, persistToDisk);
  if (!persistToDisk) writeStored({ ...readStored(), serverUrl: base, token });
  const me = await cloudFetch<{ user: CloudUser; teams: CloudTeam[] }>("/api/me", { token, base });
  writeStored({ ...readStored(), serverUrl: base, user: me.user, teams: me.teams });
  return { user: me.user, teams: me.teams, token };
}

/** Change the name teammates see. */
export async function updateProfile(name: string): Promise<{ name: string }> {
  const clean = name.trim().slice(0, 80);
  if (!clean) throw new CloudError(400, "A name can't be empty.");
  await cloudFetch("/api/auth/update-user", { method: "POST", body: { name: clean } });
  const cur = readStored();
  if (cur.user) writeStored({ ...cur, user: { ...cur.user, name: clean } });
  return { name: clean };
}

export async function signOut(): Promise<void> {
  stopFlow(activeFlow);
  activeFlow = null;
  const tok = authToken();
  if (tok) {
    await cloudFetch("/api/auth/sign-out", { method: "POST", body: {}, token: tok }).catch(() => undefined);
  }
  setAuthToken("", true);
}

// ---------------------------------------------------------------------------------------------
// Account & teams

export interface AccountInfo {
  signedIn: boolean;
  serverUrl: string;
  user?: CloudUser;
  teams: CloudTeam[];
  offline?: boolean;
  error?: string;
}

export async function getAccount(): Promise<AccountInfo> {
  const base = serverUrl();
  const tok = authToken();
  if (!tok) return { signedIn: false, serverUrl: base, teams: [] };
  try {
    const me = await cloudFetch<{ user: CloudUser; plan?: "free" | "pro"; effectivePlan?: "free" | "pro" | "team"; plans?: CloudUser["plans"]; teams: CloudTeam[] }>("/api/me");
    const user: CloudUser = {
      ...me.user,
      ...(me.plan ? { plan: me.plan } : {}),
      ...(me.effectivePlan ? { effectivePlan: me.effectivePlan } : {}),
      ...(me.plans ? { plans: me.plans } : {}),
    };
    const cur = readStored();
    writeStored({ ...cur, serverUrl: base, user, teams: me.teams });
    return { signedIn: true, serverUrl: base, user, teams: me.teams };
  } catch (e) {
    if (e instanceof CloudError && e.status === 401) {
      setAuthToken("", true);
      return { signedIn: false, serverUrl: base, teams: [] };
    }
    const cached = readStored();
    return {
      signedIn: true,
      serverUrl: base,
      user: cached.user,
      teams: cached.teams ?? [],
      offline: true,
      error: (e as Error).message,
    };
  }
}

function slugifyTeam(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return base || `team-${Math.random().toString(36).slice(2, 7)}`;
}

export async function createTeam(name: string): Promise<CloudTeam> {
  const clean = name.trim();
  if (!clean) throw new CloudError(400, "A team needs a name.");
  const slug = slugifyTeam(clean);
  let created: { id: string; name: string; slug: string };
  try {
    created = await cloudFetch("/api/auth/organization/create", { method: "POST", body: { name: clean, slug } });
  } catch (e) {
    // Slug taken by another team: retry once with a short suffix.
    if (e instanceof CloudError && (e.status === 400 || e.status === 409)) {
      const suffix = Math.random().toString(36).slice(2, 6);
      created = await cloudFetch("/api/auth/organization/create", { method: "POST", body: { name: clean, slug: `${slug}-${suffix}` } });
    } else {
      throw e;
    }
  }
  return { id: created.id, name: created.name, slug: created.slug, role: "owner" };
}

export async function getTeamDetails(teamId: string): Promise<{ id: string; name: string; slug: string; members: TeamMember[]; invitations: TeamInvitation[] }> {
  const res = await cloudFetch<{
    id: string;
    name: string;
    slug: string;
    members?: TeamMember[];
    invitations?: TeamInvitation[];
  }>(`/api/auth/organization/get-full-organization?organizationId=${encodeURIComponent(teamId)}`);
  return {
    id: res.id,
    name: res.name,
    slug: res.slug,
    members: res.members ?? [],
    invitations: (res.invitations ?? []).filter((i) => i.status === "pending"),
  };
}

export async function inviteToTeam(teamId: string, email: string, role: "member" | "admin" = "member"): Promise<{ id: string }> {
  const clean = email.trim().toLowerCase();
  if (!clean || !clean.includes("@")) throw new CloudError(400, "Enter an email address.");
  return cloudFetch("/api/auth/organization/invite-member", {
    method: "POST",
    body: { organizationId: teamId, email: clean, role },
  });
}

export async function cancelTeamInvitation(invitationId: string): Promise<void> {
  await cloudFetch("/api/auth/organization/cancel-invitation", {
    method: "POST",
    body: { invitationId },
  });
}

// ---------------------------------------------------------------------------------------------
// Online-first Personal & Team boards

function withLocalThumb<T extends { id: string }>(b: T): T & { thumb?: string; thumbAt?: number } {
  const thumb = boardThumb(b.id);
  const hasThumb = existsSync(thumb);
  return {
    ...b,
    thumb: hasThumb ? thumb : undefined,
    thumbAt: hasThumb ? statSync(thumb).mtimeMs : undefined,
  };
}

/** An app using this person's online boards over MCP (Claude, ChatGPT...), as the server lists it. */
export interface ConnectedApp {
  id: string;
  name: string;
  mark?: "claude" | "chatgpt";
  host: string;
  known: boolean;
  since: string;
  lastUsed: string | null;
}
export interface ConnectedApps {
  connections: ConnectedApp[];
  /** Whether their plan has it, and this month's tool calls. */
  allowance: { plan: "free" | "pro" | "team"; included: boolean; used: number; limit: number; resetsAt: string };
}

export async function getConnectedApps(): Promise<ConnectedApps> {
  return cloudFetch("/api/connections");
}

export async function disconnectApp(id: string): Promise<{ ok: true }> {
  return cloudFetch(`/api/connections/${encodeURIComponent(id)}`, { method: "DELETE" });
}

/** Every board you have online. `previews: false` skips the server drawing previews (it reads board documents for them). */
export async function listCloudBoards(opts: { previews?: boolean } = {}): Promise<{ personal: CloudBoardSummary[]; sharedWithMe: CloudBoardSummary[]; teamBoards: CloudBoardSummary[] }> {
  const res = await cloudFetch<{ personal: CloudBoardSummary[]; sharedWithMe: CloudBoardSummary[]; teamBoards: CloudBoardSummary[] }>(`/api/boards${opts.previews === false ? "?previews=0" : ""}`);
  return {
    personal: (res.personal ?? []).map(withLocalThumb),
    sharedWithMe: (res.sharedWithMe ?? []).map(withLocalThumb),
    teamBoards: (res.teamBoards ?? []).map(withLocalThumb),
  };
}

export async function createPersonalBoard(name: string, board?: Partial<Board>): Promise<{ id: string; ownerId: string; teamId: null; name: string; rev: number }> {
  return cloudFetch("/api/boards", {
    method: "POST",
    body: { name: name.trim() || "Untitled board", ...(board ? { board } : {}) },
  });
}

export async function listTeamBoards(teamId: string): Promise<TeamBoardSummary[]> {
  const res = await cloudFetch<{ boards: Array<{ id: string; name: string; rev: number; updatedAt: string }> }>(`/api/teams/${encodeURIComponent(teamId)}/boards`);
  return (res.boards ?? []).map((b) => withLocalThumb({ ...b, teamId }));
}

export async function createTeamBoard(teamId: string, name: string, board?: Partial<Board>): Promise<{ id: string; teamId: string; name: string; rev: number }> {
  return cloudFetch(`/api/teams/${encodeURIComponent(teamId)}/boards`, {
    method: "POST",
    body: { name: name.trim() || "Untitled board", ...(board ? { board } : {}) },
  });
}

export interface FetchedCloudBoard {
  id: string;
  teamId: string | null;
  teamName?: string | null;
  ownerId?: string | null;
  ownerName?: string | null;
  ownerImage?: string | null;
  name: string;
  rev: number;
  commentRev?: number;
  role: string;
  access?: BoardAccessInfo;
  share?: BoardShareSettings;
  publishedVersionCount?: number;
  doc: Board;
}

export async function fetchCloudBoard(boardId: string): Promise<FetchedCloudBoard> {
  return cloudFetch(`/api/boards/${encodeURIComponent(boardId)}`);
}

export const fetchTeamBoard = fetchCloudBoard;

export async function updateBoardShare(boardId: string, patch: Partial<BoardShareSettings>): Promise<{ id: string; share: BoardShareSettings }> {
  return cloudFetch(`/api/boards/${encodeURIComponent(boardId)}/share`, { method: "PATCH", body: patch });
}

export async function getBoardCollaborators(boardId: string): Promise<{
  collaborators: Array<{ userId: string; role: string; hasPaidAccess: boolean; user: { id: string; name: string; email: string; image?: string | null } }>;
  invitations: Array<{ id: string; email: string; role: string; createdAt: string }>;
}> {
  return cloudFetch(`/api/boards/${encodeURIComponent(boardId)}/collaborators`);
}

export async function inviteBoardCollaborator(boardId: string, email: string): Promise<any> {
  return cloudFetch(`/api/boards/${encodeURIComponent(boardId)}/collaborators`, { method: "POST", body: { email } });
}

export async function removeBoardCollaborator(boardId: string, target: string): Promise<{ removed: string }> {
  return cloudFetch(`/api/boards/${encodeURIComponent(boardId)}/collaborators/${encodeURIComponent(target)}`, { method: "DELETE" });
}

export async function listCloudVersions(boardId: string): Promise<{ versions: any[]; currentRev: number }> {
  return cloudFetch(`/api/boards/${encodeURIComponent(boardId)}/versions`);
}

export async function saveCloudVersion(
  boardId: string,
  body: { kind?: "manual" | "auto" | "agent"; label?: string; note?: string; agent?: string; published?: boolean },
): Promise<{ entry: any }> {
  return cloudFetch(`/api/boards/${encodeURIComponent(boardId)}/versions`, { method: "POST", body });
}

export async function getCloudVersion(boardId: string, versionId: string): Promise<{ entry: any; board: Board }> {
  return cloudFetch(`/api/boards/${encodeURIComponent(boardId)}/versions/${encodeURIComponent(versionId)}`);
}

export async function updateCloudVersion(
  boardId: string,
  versionId: string,
  body: { label?: string; note?: string; published?: boolean },
): Promise<{ entry: any }> {
  return cloudFetch(`/api/boards/${encodeURIComponent(boardId)}/versions/${encodeURIComponent(versionId)}`, {
    method: "PATCH",
    body,
  });
}

export async function deleteCloudVersion(boardId: string, versionId: string): Promise<{ deleted: string }> {
  return cloudFetch(`/api/boards/${encodeURIComponent(boardId)}/versions/${encodeURIComponent(versionId)}`, {
    method: "DELETE",
  });
}

export async function restoreCloudVersion(boardId: string, versionId: string): Promise<{ board: Board; rev: number }> {
  return cloudFetch(`/api/boards/${encodeURIComponent(boardId)}/versions/${encodeURIComponent(versionId)}/restore`, {
    method: "POST",
  });
}

export async function setCloudVersionPublished(boardId: string, versionId: string, published: boolean): Promise<{ entry: any }> {
  return updateCloudVersion(boardId, versionId, { published });
}

export interface BoardPerson {
  id: string;
  name: string;
  email: string;
  image?: string | null;
  role: string;
}

export async function fetchBoardPeople(boardId: string): Promise<{ people: BoardPerson[] }> {
  return cloudFetch(`/api/boards/${encodeURIComponent(boardId)}/people`);
}

// ---------------------------------------------------------------------------------------------
// Synced comments (Postgres + live WebSockets)

export async function fetchCloudComments(boardId: string): Promise<{ rev: number; threads: any[]; canPost: boolean }> {
  return cloudFetch(`/api/boards/${encodeURIComponent(boardId)}/comments`);
}

export async function createCloudComment(
  boardId: string,
  body: { id?: string; anchor: any; text: string; mentions?: string[]; agent?: { key: string; name: string; kind?: string } },
): Promise<{ rev: number; thread: any; message: any }> {
  return cloudFetch(`/api/boards/${encodeURIComponent(boardId)}/comments`, { method: "POST", body });
}

export async function replyCloudComment(
  boardId: string,
  threadId: string,
  body: { id?: string; text: string; mentions?: string[]; agent?: { key: string; name: string; kind?: string } },
): Promise<{ rev: number; thread: any; message: any }> {
  return cloudFetch(`/api/boards/${encodeURIComponent(boardId)}/comments/${encodeURIComponent(threadId)}/reply`, { method: "POST", body });
}

export async function resolveCloudComment(boardId: string, threadId: string, resolved: boolean): Promise<{ rev: number; thread: any }> {
  return cloudFetch(`/api/boards/${encodeURIComponent(boardId)}/comments/${encodeURIComponent(threadId)}`, { method: "PATCH", body: { resolved } });
}

export async function editCloudCommentMessage(boardId: string, threadId: string, messageId: string, text: string): Promise<{ rev: number; thread: any }> {
  return cloudFetch(`/api/boards/${encodeURIComponent(boardId)}/comments/${encodeURIComponent(threadId)}/messages/${encodeURIComponent(messageId)}`, {
    method: "PATCH",
    body: { text },
  });
}

export async function deleteCloudComment(boardId: string, threadId: string, messageId?: string): Promise<{ rev: number; thread?: any; deleted: string }> {
  const suffix = messageId ? `/messages/${encodeURIComponent(messageId)}` : "";
  return cloudFetch(`/api/boards/${encodeURIComponent(boardId)}/comments/${encodeURIComponent(threadId)}${suffix}`, { method: "DELETE" });
}

export async function renameTeamBoard(boardId: string, name: string): Promise<{ id: string; name: string }> {
  return cloudFetch(`/api/boards/${encodeURIComponent(boardId)}`, { method: "PATCH", body: { name } });
}

/**
 * Delete a team (its owner only). Its boards go with it, online and their copies on this Mac, with
 * their comments, versions and files. Returns the boards that went.
 */
export async function deleteTeam(teamId: string): Promise<{ boards: string[] }> {
  const res = await cloudFetch<{ boards: string[] }>(`/api/teams/${encodeURIComponent(teamId)}`, { method: "DELETE" });
  for (const b of listBoards()) {
    if (getSyncMeta(b.id)?.teamId !== teamId) continue;
    clearSyncMeta(b.id);
    try {
      deleteBoard(b.id);
    } catch {}
  }
  return { boards: res.boards ?? [] };
}

/** Delete an online board (personal or team) for everyone, and its copy on this Mac. */
export const deleteOnlineBoard = (boardId: string) => deleteTeamBoard(boardId);

export async function deleteTeamBoard(boardId: string): Promise<void> {
  await cloudFetch(`/api/boards/${encodeURIComponent(boardId)}`, { method: "DELETE" });
  clearSyncMeta(boardId);
  try {
    deleteBoard(boardId);
  } catch {
    // Not cached locally yet.
  }
}

// ---------------------------------------------------------------------------------------------
// Team assets: upload local files to /api/teams/:team/assets, cache downloads locally

const EXT_MIME: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".avif": "image/avif",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mov": "video/quicktime",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".json": "application/json",
};

const MIME_EXT: Record<string, string> = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/webp": ".webp",
  "image/gif": ".gif",
  "image/svg+xml": ".svg",
  "image/avif": ".avif",
  "video/mp4": ".mp4",
  "video/webm": ".webm",
  "video/quicktime": ".mov",
  "font/woff2": ".woff2",
  "font/woff": ".woff",
  "font/ttf": ".ttf",
  "font/otf": ".otf",
  "application/json": ".json",
};

const uploadedCache = new Map<string, string>();
const isLocalRef = (src: string) => LOCAL_REF.test(src) && !src.startsWith("/api/assets/") && !/^\/api\/boards\/[^/]+\/assets\//i.test(src);

export type AssetUploadTarget = string | { teamId: string | null; boardId: string };

export async function uploadBoardAsset(boardId: string, src: string): Promise<string> {
  if (!isLocalRef(src)) return src;
  const file = resolveUserPath(fromFileRef(src));
  if (!existsSync(file)) return src;
  const st = statSync(file);
  if (!st.isFile() || st.size === 0 || st.size > 25 * 1024 * 1024) return src;
  const cacheKey = `${serverUrl()}|b:${boardId}|${file}|${st.size}|${st.mtimeMs}`;
  const hit = uploadedCache.get(cacheKey);
  if (hit) return hit;
  const bytes = readFileSync(file);
  const hash = createHash("sha1").update(bytes).digest("hex");
  const hashKey = `${serverUrl()}|b:${boardId}|sha1:${hash}`;
  const hashHit = uploadedCache.get(hashKey);
  if (hashHit) {
    uploadedCache.set(cacheKey, hashHit);
    return hashHit;
  }
  const ext = path.extname(file).toLowerCase();
  const contentType = EXT_MIME[ext] ?? "application/octet-stream";
  const res = await cloudFetch<{ hash: string; url: string }>(`/api/boards/${encodeURIComponent(boardId)}/assets`, {
    method: "POST",
    raw: bytes,
    contentType,
    timeoutMs: 60_000,
  });
  uploadedCache.set(cacheKey, res.url);
  uploadedCache.set(hashKey, res.url);
  saveAssetCache(`b-${boardId}`, res.hash, contentType, bytes);
  return res.url;
}

export async function uploadTeamAsset(teamId: string, src: string): Promise<string> {
  if (!isLocalRef(src)) return src;
  const file = resolveUserPath(fromFileRef(src));
  if (!existsSync(file)) return src;
  const st = statSync(file);
  if (!st.isFile() || st.size === 0 || st.size > 25 * 1024 * 1024) return src;
  const cacheKey = `${serverUrl()}|${teamId}|${file}|${st.size}|${st.mtimeMs}`;
  const hit = uploadedCache.get(cacheKey);
  if (hit) return hit;
  const bytes = readFileSync(file);
  const hash = createHash("sha1").update(bytes).digest("hex");
  const hashKey = `${serverUrl()}|${teamId}|sha1:${hash}`;
  const hashHit = uploadedCache.get(hashKey);
  if (hashHit) {
    uploadedCache.set(cacheKey, hashHit);
    return hashHit;
  }
  const ext = path.extname(file).toLowerCase();
  const contentType = EXT_MIME[ext] ?? "application/octet-stream";
  const res = await cloudFetch<{ hash: string; url: string }>(`/api/teams/${encodeURIComponent(teamId)}/assets`, {
    method: "POST",
    raw: bytes,
    contentType,
    timeoutMs: 60_000,
  });
  uploadedCache.set(cacheKey, res.url);
  uploadedCache.set(hashKey, res.url);
  // Seed local download cache so rendering this asset back needs no extra round trip.
  saveAssetCache(teamId, res.hash, contentType, bytes);
  return res.url;
}

const assetCacheDir = () => ensureDir(cacheDir("team-assets"));
const safePart = (s: string) => s.replace(/[^a-zA-Z0-9_-]/g, "");

function saveAssetCache(teamId: string, hash: string, mime: string, bytes: Buffer): { file: string; mime: string } {
  const dir = assetCacheDir();
  const stem = `${safePart(teamId)}-${safePart(hash)}`;
  const ext = MIME_EXT[mime.split(";")[0].trim().toLowerCase()] ?? "";
  const file = path.join(dir, `${stem}${ext}`);
  const meta = path.join(dir, `${stem}.meta.json`);
  if (!existsSync(file)) {
    const tmp = `${file}.${process.pid}.tmp`;
    writeFileSync(tmp, bytes);
    renameSync(tmp, file);
  }
  writeFileSync(meta, JSON.stringify({ file, mime }));
  return { file, mime };
}

export function cachedTeamAsset(teamId: string, hash: string): { file: string; mime: string } | null {
  const meta = path.join(assetCacheDir(), `${safePart(teamId)}-${safePart(hash)}.meta.json`);
  try {
    const m = JSON.parse(readFileSync(meta, "utf8")) as { file: string; mime: string };
    if (m.file && existsSync(m.file)) return m;
  } catch {}
  return null;
}

const assetDownloads = new Map<string, Promise<{ file: string; mime: string }>>();

export async function downloadTeamAsset(teamId: string, hash: string): Promise<{ file: string; mime: string }> {
  const hit = cachedTeamAsset(teamId, hash);
  if (hit) return hit;
  const key = `${teamId}/${hash}`;
  const inflight = assetDownloads.get(key);
  if (inflight) return inflight;
  const job = (async () => {
    const tok = authToken();
    if (!tok) throw new CloudError(401, "Sign in to load team pictures.");
    const base = serverUrl();
    const res = await fetch(`${base}/api/assets/${encodeURIComponent(teamId)}/${encodeURIComponent(hash)}`, {
      headers: { Authorization: `Bearer ${tok}`, Origin: base },
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) throw new CloudError(res.status, `Couldn't fetch team asset (${res.status}).`);
    const mime = res.headers.get("content-type") || "application/octet-stream";
    const bytes = Buffer.from(await res.arrayBuffer());
    return saveAssetCache(teamId, hash, mime, bytes);
  })().finally(() => assetDownloads.delete(key));
  assetDownloads.set(key, job);
  return job;
}

export async function downloadBoardAsset(boardId: string, hash: string): Promise<{ file: string; mime: string }> {
  const scope = `b-${boardId}`;
  const hit = cachedTeamAsset(scope, hash);
  if (hit) return hit;
  const key = `b/${boardId}/${hash}`;
  const inflight = assetDownloads.get(key);
  if (inflight) return inflight;
  const job = (async () => {
    const tok = authToken();
    const base = serverUrl();
    const headers: Record<string, string> = { Origin: base };
    if (tok) headers.Authorization = `Bearer ${tok}`;
    const res = await fetch(`${base}/api/boards/${encodeURIComponent(boardId)}/assets/${encodeURIComponent(hash)}`, {
      headers,
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) throw new CloudError(res.status, `Couldn't fetch board asset (${res.status}).`);
    const mime = res.headers.get("content-type") || "application/octet-stream";
    const bytes = Buffer.from(await res.arrayBuffer());
    return saveAssetCache(scope, hash, mime, bytes);
  })().finally(() => assetDownloads.delete(key));
  assetDownloads.set(key, job);
  return job;
}

export async function uploadBoardLod(boardId: string, artboardId: string, tier: "256" | "768", rev: number, bytes: Buffer): Promise<void> {
  await cloudFetch(`/api/boards/${encodeURIComponent(boardId)}/lods/${encodeURIComponent(artboardId)}/${tier}?rev=${rev}`, {
    method: "PUT",
    raw: bytes,
    contentType: "image/webp",
    timeoutMs: 30_000,
  });
}

const TEAM_ASSET_RE = /^\/api\/assets\/([^/]+)\/([a-f0-9]{16,64})$/i;
const BOARD_ASSET_RE = /^\/api\/boards\/([^/]+)\/assets\/([a-f0-9]{16,64})$/i;

function isForeignCloudRef(target: AssetUploadTarget, src: string): boolean {
  const targetTeam = typeof target === "string" ? target : target.teamId;
  const targetBoard = typeof target === "string" ? null : target.boardId;
  const tm = TEAM_ASSET_RE.exec(src);
  if (tm) return !targetTeam || decodeURIComponent(tm[1]) !== targetTeam;
  const bm = BOARD_ASSET_RE.exec(src);
  if (bm) return Boolean(targetTeam) || !targetBoard || decodeURIComponent(bm[1]) !== targetBoard;
  return false;
}

function isMovableRef(target: AssetUploadTarget, src: string, from?: Map<string, string>): boolean {
  return isLocalRef(src) || Boolean(from?.has(src)) || isForeignCloudRef(target, src);
}

async function uploadForTarget(target: AssetUploadTarget, src: string, from?: Map<string, string>): Promise<string> {
  let localSrc = from?.get(src) ?? src;
  if (!isLocalRef(localSrc)) {
    const tm = TEAM_ASSET_RE.exec(localSrc);
    if (tm) {
      const hit = await downloadTeamAsset(decodeURIComponent(tm[1]), tm[2]);
      localSrc = hit.file;
    } else {
      const bm = BOARD_ASSET_RE.exec(localSrc);
      if (bm) {
        const hit = await downloadBoardAsset(decodeURIComponent(bm[1]), bm[2]);
        localSrc = hit.file;
      }
    }
  }
  if (typeof target === "string") return uploadTeamAsset(target, localSrc);
  if (target.teamId) return uploadTeamAsset(target.teamId, localSrc);
  return uploadBoardAsset(target.boardId, localSrc);
}

/**
 * Collect every local file path (or foreign cloud asset from another team/board) referenced inside
 * a node (or style/SVG) and upload it once to `target`.
 */
async function rewriteNodeAssets(target: AssetUploadTarget, n: BoardNode, map: Map<string, string>, from?: Map<string, string>): Promise<BoardNode> {
  // Settled, as the server won't keep the order of a style's properties (a board made before edits were).
  const out: BoardNode = { ...n, style: { ...settleStyle(n.style ?? {}) } };
  const movable = (src: string) => isMovableRef(target, src, from);
  const resolve = async (src: string) => {
    if (!movable(src)) return src;
    let url = map.get(src);
    if (!url) {
      url = await uploadForTarget(target, src, from);
      map.set(src, url);
    }
    return url;
  };
  if (out.src && movable(out.src)) out.src = await resolve(out.src);
  if (out.poster && movable(out.poster)) out.poster = await resolve(out.poster);
  for (const [k, v] of Object.entries(out.style)) {
    if (typeof v !== "string" || !v.includes("url(")) continue;
    const refs: string[] = [];
    mapCssUrls(v, (s) => (movable(s) && refs.push(s), s));
    if (!refs.length) continue;
    for (const r of refs) await resolve(r);
    out.style[k] = mapCssUrls(v, (s) => map.get(s) ?? s);
  }
  if (out.type === "svg" || out.type === "vector") {
    const refs: string[] = [];
    if (out.attrs) svgImageAttrs(out.tag, out.attrs, (s) => (movable(s) && refs.push(s), s));
    for (const k of ["svg", "defs", "text"] as const) if (out[k]) mapSvgImages(out[k]!, (s) => (movable(s) && refs.push(s), s));
    if (refs.length) {
      for (const r of refs) await resolve(r);
      if (out.attrs) out.attrs = svgImageAttrs(out.tag, out.attrs, (s) => map.get(s) ?? s);
      for (const k of ["svg", "defs", "text"] as const) if (out[k]) out[k] = mapSvgImages(out[k]!, (s) => map.get(s) ?? s);
    }
  }
  return out;
}

/** Upload every local (or foreign cloud) picture/video/font referenced by a list of operations, returning rewritten ops. */
export async function rewriteOpsAssets(target: AssetUploadTarget, ops: Op[]): Promise<Op[]> {
  const map = new Map<string, string>();
  const movable = (src: string) => isMovableRef(target, src);
  const resolve = async (src: string) => {
    if (!movable(src)) return src;
    let url = map.get(src);
    if (!url) {
      url = await uploadForTarget(target, src);
      map.set(src, url);
    }
    return url;
  };
  const rewriteCss = async (v: string) => {
    if (!v.includes("url(")) return v;
    const refs: string[] = [];
    mapCssUrls(v, (s) => (movable(s) && refs.push(s), s));
    if (!refs.length) return v;
    for (const r of refs) await resolve(r);
    return mapCssUrls(v, (s) => map.get(s) ?? s);
  };
  const rewriteSvgStr = async (v: string) => {
    const refs: string[] = [];
    mapSvgImages(v, (s) => (movable(s) && refs.push(s), s));
    if (!refs.length) return v;
    for (const r of refs) await resolve(r);
    return mapSvgImages(v, (s) => map.get(s) ?? s);
  };
  const out: Op[] = [];
  for (const op of ops) {
    if (op.op === "add") {
      const nodes: Record<string, BoardNode> = {};
      for (const [id, n] of Object.entries(op.nodes)) nodes[id] = await rewriteNodeAssets(target, n, map);
      out.push({ ...op, nodes });
    } else if (op.op === "set") {
      let next = { ...op };
      if (typeof next.src === "string" && movable(next.src)) next.src = await resolve(next.src);
      if (typeof next.poster === "string" && movable(next.poster)) next.poster = await resolve(next.poster);
      if (next.style) {
        const style = { ...next.style };
        for (const [k, v] of Object.entries(style)) {
          if (typeof v === "string" && v.includes("url(")) style[k] = await rewriteCss(v);
        }
        next.style = style;
      }
      if (next.replaceStyle) {
        const style = { ...next.replaceStyle };
        for (const [k, v] of Object.entries(style)) {
          if (typeof v === "string" && v.includes("url(")) style[k] = await rewriteCss(v);
        }
        next.replaceStyle = style;
      }
      if (typeof next.svg === "string") next.svg = await rewriteSvgStr(next.svg);
      if (typeof next.defs === "string") next.defs = await rewriteSvgStr(next.defs);
      if (typeof next.text === "string" && next.text.includes("<image")) next.text = await rewriteSvgStr(next.text);
      if (next.attrs) {
        const refs: string[] = [];
        const attrs = { ...next.attrs };
        for (const [ak, av] of Object.entries(attrs)) {
          if (typeof av === "string" && /^(?:xlink:)?href$/i.test(ak) && movable(av)) refs.push(av);
        }
        if (refs.length) {
          for (const r of refs) await resolve(r);
          for (const [ak, av] of Object.entries(attrs)) {
            if (typeof av === "string" && /^(?:xlink:)?href$/i.test(ak) && map.has(av)) attrs[ak] = map.get(av)!;
          }
          next.attrs = attrs;
        }
      }
      out.push(next);
    } else if (op.op === "replace") {
      const nodes: Record<string, BoardNode> = {};
      for (const [id, n] of Object.entries(op.nodes)) nodes[id] = await rewriteNodeAssets(target, n, map);
      const libraryNodes = op.libraryNodes ? ({} as Record<string, BoardNode>) : undefined;
      if (op.libraryNodes && libraryNodes) {
        for (const [id, n] of Object.entries(op.libraryNodes)) libraryNodes[id] = await rewriteNodeAssets(target, n, map);
      }
      out.push({ ...op, nodes, ...(libraryNodes ? { libraryNodes } : {}) });
    } else if (op.op === "libraryNodes") {
      const nodes: Record<string, BoardNode | null> = {};
      for (const [id, n] of Object.entries(op.nodes ?? {})) {
        nodes[id] = n ? await rewriteNodeAssets(target, n, map) : null;
      }
      out.push({ ...op, nodes });
    } else if (op.op === "font") {
      const src = movable(op.font.src) ? await resolve(op.font.src) : op.font.src;
      out.push({ ...op, font: { ...op.font, src } });
    } else if (op.op === "token" && typeof op.value === "string" && op.value.includes("url(")) {
      out.push({ ...op, value: await rewriteCss(op.value) });
    } else {
      out.push(op);
    }
  }
  return out;
}

/** Upload every local asset referenced by a whole board and move (or copy, for scratchpad) it into a team. */
export async function moveLocalBoardToTeam(localBoardId: string, teamId: string, teamName?: string): Promise<{ id: string; teamId: string; name: string }> {
  const local = getBoard(localBoardId);
  const was = getSyncMeta(localBoardId);
  // Files the board already has online (its own, or another team's) go to the team too: the team's
  // people can't open the old ones, and a moved board's old ones go with it.
  const from = await ensureBoardTeamAssets(local);
  for (const url of from.keys()) if (url.startsWith(`/api/assets/${teamId}/`)) from.delete(url);
  const map = new Map<string, string>();
  const nodes: Record<string, BoardNode> = {};
  for (const [id, n] of Object.entries(local.nodes)) nodes[id] = await rewriteNodeAssets(teamId, n, map, from);
  const libraryNodes = local.libraryNodes ? ({} as Record<string, BoardNode>) : undefined;
  if (local.libraryNodes && libraryNodes) {
    for (const [id, n] of Object.entries(local.libraryNodes)) libraryNodes[id] = await rewriteNodeAssets(teamId, n, map, from);
  }
  const fonts = await Promise.all(
    (local.fonts ?? []).map(async (f) => ({ ...f, src: isLocalRef(f.src) || from.has(f.src) ? await uploadTeamAsset(teamId, from.get(f.src) ?? f.src) : f.src })),
  );
  const uploaded: Partial<Board> = {
    pages: local.pages,
    nodes,
    tokens: local.tokens,
    fonts,
    shaders: local.shaders ?? [],
    ...(local.libraries?.length ? { libraries: local.libraries } : {}),
    ...(libraryNodes && Object.keys(libraryNodes).length ? { libraryNodes } : {}),
  };
  const created = await createTeamBoard(teamId, local.name, uploaded);
  const fetched = await fetchTeamBoard(created.id);
  setSyncMeta({ boardId: fetched.id, teamId, teamName, serverUrl: serverUrl(), syncedRev: fetched.rev });
  writeSyncedBoard({ ...fetched.doc, id: fetched.id, name: fetched.name, rev: fetched.rev });
  // Moving removes the old one; the scratchpad stays as a copy. An online board of your own is
  // deleted online too, or it would stay there (and on Home) beside its team copy.
  if (localBoardId !== "scratchpad") {
    if (was && !was.teamId) {
      await cloudFetch(`/api/boards/${encodeURIComponent(localBoardId)}`, { method: "DELETE" }).catch((e) => {
        if (!(e instanceof CloudError && (e.status === 404 || e.status === 403))) throw e;
      });
    }
    try {
      deleteBoard(localBoardId);
    } catch {}
  }
  return { id: fetched.id, teamId, name: fetched.name };
}

/**
 * Put a board that's only on this Mac online as a personal board under the same id, so agents
 * working on it by that id carry on, now synced. It's made empty, its pictures, videos and fonts go
 * up (they belong to the board), then its contents. A change made during the upload starts it over,
 * with only new files to send. Returns the server's revision and owner once the board is linked.
 */
export async function uploadLocalBoard(id: string): Promise<{ rev: number; ownerId: string | null }> {
  let ownerId: string | null = null;
  try {
    ownerId = (await cloudFetch<{ ownerId: string }>("/api/boards", { method: "POST", body: { id, name: (getBoard(id).name || "Untitled board").slice(0, 200) } })).ownerId;
  } catch (e) {
    if (!(e instanceof CloudError && e.status === 409)) throw e;
    // Already there: an earlier try that didn't finish. Only ever this person's own personal board.
    const there = await fetchCloudBoard(id);
    if (there.teamId || there.role !== "owner") throw new CloudError(409, "A board with this id is already online.");
    ownerId = there.ownerId ?? null;
  }
  const target = { teamId: null, boardId: id };
  const map = new Map<string, string>();
  for (let attempt = 0; attempt < 5; attempt++) {
    const local = getBoard(id);
    const from = await ensureBoardTeamAssets(local);
    for (const url of from.keys()) if (url.startsWith(`/api/boards/${id}/assets/`)) from.delete(url);
    const nodes: Record<string, BoardNode> = {};
    for (const [nid, n] of Object.entries(local.nodes)) nodes[nid] = await rewriteNodeAssets(target, n, map, from);
    const libraryNodes = local.libraryNodes ? ({} as Record<string, BoardNode>) : undefined;
    if (local.libraryNodes && libraryNodes) {
      for (const [nid, n] of Object.entries(local.libraryNodes)) libraryNodes[nid] = await rewriteNodeAssets(target, n, map, from);
    }
    const fonts = await Promise.all(
      (local.fonts ?? []).map(async (f) => ({
        ...f,
        src: isMovableRef(target, f.src, from) ? await uploadForTarget(target, f.src, from) : f.src,
      })),
    );
    const tokens = await Promise.all(
      (local.tokens ?? []).map(async (t) => {
        if (typeof t.value !== "string" || !t.value.includes("url(")) return t;
        const refs: string[] = [];
        mapCssUrls(t.value, (s) => (isMovableRef(target, s, from) && refs.push(s), s));
        if (!refs.length) return t;
        for (const r of refs) if (!map.has(r)) map.set(r, await uploadForTarget(target, r, from));
        return { ...t, value: mapCssUrls(t.value, (s) => map.get(s) ?? s) };
      }),
    );
    const saved = await cloudFetch<{ rev: number }>(`/api/boards/${encodeURIComponent(id)}/doc`, {
      method: "PUT",
      body: {
        name: (local.name || "Untitled board").slice(0, 200),
        board: {
          pages: local.pages,
          nodes,
          tokens,
          fonts,
          shaders: local.shaders ?? [],
          ...(local.library ? { library: local.library } : {}),
          ...(local.libraries?.length ? { libraries: local.libraries } : {}),
          ...(libraryNodes && Object.keys(libraryNodes).length ? { libraryNodes } : {}),
        },
      },
      timeoutMs: 120_000,
    });
    const meta = { boardId: id, teamId: null, ownerId, scope: "personal" as const, serverUrl: serverUrl(), syncedRev: saved.rev };
    if (linkOnlineBoard(meta, local.rev)) return { rev: saved.rev, ownerId };
  }
  throw new Error("The board kept changing while it was going online; it will try again next time it's opened.");
}

/** Ensure every /api/assets/:team/:hash and /api/boards/:id/assets/:hash referenced by a board is cached locally for headless exports/thumbnails. */
export async function ensureBoardTeamAssets(board: Board): Promise<Map<string, string>> {
  const teamFound = new Set<string>();
  const boardFound = new Set<string>();
  const scan = (s?: string) => {
    if (!s) return;
    for (const m of s.matchAll(/\/api\/assets\/([^/"')]+)\/([a-f0-9]{16,64})/gi)) teamFound.add(`${m[1]}/${m[2]}`);
    for (const m of s.matchAll(/\/api\/boards\/([^/"')]+)\/assets\/([a-f0-9]{16,64})/gi)) boardFound.add(`${m[1]}/${m[2]}`);
  };
  for (const n of [...Object.values(board.nodes), ...Object.values(board.libraryNodes ?? {})]) {
    scan(n.src);
    scan(n.poster);
    for (const v of Object.values(n.style)) scan(v);
    if (n.svg) scan(n.svg);
    if (n.defs) scan(n.defs);
    if (n.text) scan(n.text);
    if (n.attrs) for (const v of Object.values(n.attrs)) scan(v);
  }
  for (const f of board.fonts ?? []) scan(f.src);
  for (const t of board.tokens ?? []) scan(t.value);
  const resolved = new Map<string, string>();
  await Promise.all([
    ...[...teamFound].map(async (pair) => {
      const [team, hash] = pair.split("/");
      try {
        const hit = await downloadTeamAsset(team, hash);
        resolved.set(`/api/assets/${team}/${hash}`, hit.file);
      } catch {}
    }),
    ...[...boardFound].map(async (pair) => {
      const [bId, hash] = pair.split("/");
      try {
        const hit = await downloadBoardAsset(bId, hash);
        resolved.set(`/api/boards/${bId}/assets/${hash}`, hit.file);
      } catch {}
    }),
  ]);
  return resolved;
}

// ---------------------------------------------------------------------------------------------
// Cloud Design Systems (Libraries)

const cloudLibSupport = new Map<string, { supported: boolean; at: number }>();
const cloudLibProbeInFlight = new Map<string, Promise<boolean>>();

/** Record whether a cloud server supports Design Systems (/api/libraries & library ops). */
export function markCloudLibrariesSupported(supported: boolean, url = serverUrl()): void {
  cloudLibSupport.set(url.replace(/\/+$/, ""), { supported, at: Date.now() });
}

/** Probe (and cache per server) whether the connected Glassine cloud server supports Design Systems. */
export async function cloudSupportsLibraries(): Promise<boolean> {
  if (!authToken() || process.env.SCREENSHOTTER_NO_ACCOUNT === "1") return false;
  const key = serverUrl().replace(/\/+$/, "");
  const cached = cloudLibSupport.get(key);
  if (cached) {
    const ttl = cached.supported ? 30 * 60_000 : 5 * 60_000;
    if (Date.now() - cached.at < ttl) return cached.supported;
  }
  const existing = cloudLibProbeInFlight.get(key);
  if (existing) return existing;
  const probe = (async () => {
    try {
      await cloudFetch<{ libraries: LibrarySummary[] }>("/api/libraries", { timeoutMs: 4000 });
      markCloudLibrariesSupported(true, key);
      return true;
    } catch (e) {
      if (e instanceof CloudError && (e.status === 404 || e.status === 405 || e.status === 501)) {
        markCloudLibrariesSupported(false, key);
        return false;
      }
      // Transient / offline error: do not send library ops right now, retry soon.
      cloudLibSupport.set(key, { supported: false, at: Date.now() - 4 * 60_000 - 45_000 });
      return false;
    } finally {
      cloudLibProbeInFlight.delete(key);
    }
  })();
  cloudLibProbeInFlight.set(key, probe);
  return probe;
}

/** Upload local assets referenced by a LibraryPackage to its source board/team scope before cloud publishing. */
export async function rewriteLibraryPackageAssets(target: AssetUploadTarget, pkg: LibraryPackage): Promise<LibraryPackage> {
  const map = new Map<string, string>();
  const resolve = async (src: string) => {
    if (!isMovableRef(target, src)) return src;
    let url = map.get(src);
    if (!url) {
      url = await uploadForTarget(target, src);
      map.set(src, url);
    }
    return url;
  };
  const tokens = await Promise.all(
    pkg.tokens.map(async (t) => {
      if (typeof t.value !== "string" || !t.value.includes("url(")) return t;
      const refs: string[] = [];
      mapCssUrls(t.value, (s) => (isMovableRef(target, s) && refs.push(s), s));
      if (!refs.length) return t;
      for (const r of refs) await resolve(r);
      return { ...t, value: mapCssUrls(t.value, (s) => map.get(s) ?? s) };
    }),
  );
  const fonts = await Promise.all(
    pkg.fonts.map(async (f) => ({
      ...f,
      src: isMovableRef(target, f.src) ? await resolve(f.src) : f.src,
    })),
  );
  const components = await Promise.all(
    pkg.components.map(async (comp) => {
      const nodes: Record<string, BoardNode> = {};
      for (const [nid, n] of Object.entries(comp.nodes)) {
        nodes[nid] = await rewriteNodeAssets(target, n, map);
      }
      return { ...comp, nodes };
    }),
  );
  return { ...pkg, tokens, fonts, components };
}

/** Download every cloud asset URL referenced inside a LibraryPackage into the local asset cache. */
export async function ensureLibraryPackageAssets(pkg: LibraryPackage): Promise<Map<string, string>> {
  const syntheticBoard = {
    nodes: Object.assign({}, ...pkg.components.map((c) => c.nodes)),
    fonts: pkg.fonts,
    tokens: pkg.tokens,
  } as Board;
  return ensureBoardTeamAssets(syntheticBoard);
}

export async function listCloudLibraries(teamId?: string): Promise<LibrarySummary[]> {
  const qs = teamId ? `?teamId=${encodeURIComponent(teamId)}` : "";
  try {
    const r = await cloudFetch<{ libraries: LibrarySummary[] }>(`/api/libraries${qs}`);
    markCloudLibrariesSupported(true);
    return r.libraries ?? [];
  } catch (e) {
    if (e instanceof CloudError && (e.status === 404 || e.status === 405 || e.status === 501)) {
      markCloudLibrariesSupported(false);
    }
    throw e;
  }
}

export async function fetchCloudLibrary(boardId: string): Promise<LibraryPackage | null> {
  try {
    const r = await cloudFetch<{ library: LibraryPackage }>(`/api/libraries/${encodeURIComponent(boardId)}`);
    markCloudLibrariesSupported(true);
    return r.library ?? null;
  } catch (e) {
    if (e instanceof CloudError && (e.status === 404 || e.status === 403)) return null;
    throw e;
  }
}

export async function publishCloudLibrary(boardId: string, pkg: LibraryPackage, isDefault?: boolean): Promise<LibrarySummary> {
  try {
    const r = await cloudFetch<{ library: LibrarySummary }>(`/api/libraries/${encodeURIComponent(boardId)}/publish`, {
      method: "POST",
      body: { package: pkg, ...(isDefault !== undefined ? { isDefault } : {}) },
      timeoutMs: 120_000,
    });
    markCloudLibrariesSupported(true);
    return r.library;
  } catch (e) {
    if (e instanceof CloudError && (e.status === 404 || e.status === 405 || e.status === 501)) {
      markCloudLibrariesSupported(false);
    }
    throw e;
  }
}

export async function patchCloudLibrary(boardId: string, patch: { isDefault: boolean }): Promise<LibrarySummary> {
  const r = await cloudFetch<{ library: LibrarySummary }>(`/api/libraries/${encodeURIComponent(boardId)}`, {
    method: "PATCH",
    body: patch,
  });
  markCloudLibrariesSupported(true);
  return r.library;
}

export async function unpublishCloudLibrary(boardId: string): Promise<void> {
  await cloudFetch(`/api/libraries/${encodeURIComponent(boardId)}`, { method: "DELETE" });
  markCloudLibrariesSupported(true);
}

// ---------------------------------------------------------------------------------------------
// AI image generation (through the Glassine cloud API: GPT Image + Gemini Nano Banana)

export type CloudImageProvider = "openai" | "gemini";
export type CloudImageQuality = "fast" | "balanced" | "best";
export type CloudImageBackground = "auto" | "opaque" | "transparent";
export type CloudImageAspect = "1:1" | "4:3" | "3:2" | "16:9" | "3:4" | "2:3" | "9:16";

export interface CloudImageModelInfo {
  id: string;
  label: string;
  hint: string;
}

export interface CloudImageProviderInfo {
  available: boolean;
  label: string;
  vendor: string;
  defaultModel: string;
  models: CloudImageModelInfo[];
  supportsTransparent: boolean;
}

export interface CloudImageCatalog {
  signedIn: boolean;
  allowed?: boolean;
  plan?: string;
  serverUrl: string;
  offline?: boolean;
  error?: string;
  providers: Record<CloudImageProvider, CloudImageProviderInfo>;
  aspects: CloudImageAspect[];
}

const FALLBACK_CATALOG: Pick<CloudImageCatalog, "providers" | "aspects"> = {
  providers: {
    openai: {
      available: false,
      label: "GPT Image",
      vendor: "OpenAI",
      defaultModel: "gpt-image-2",
      models: [
        { id: "gpt-image-2", label: "GPT Image 2", hint: "Balanced quality and typography" },
        { id: "gpt-image-2.6-flare", label: "GPT Image 2.6 Flare", hint: "Fast iteration" },
        { id: "gpt-image-2.6-sunburst", label: "GPT Image 2.6 Sunburst", hint: "Highest detail" },
        { id: "gpt-image-1.5", label: "GPT Image 1.5", hint: "Classic GPT Image" },
      ],
      supportsTransparent: true,
    },
    gemini: {
      available: false,
      label: "Nano Banana",
      vendor: "Google Gemini",
      defaultModel: "gemini-3.1-flash-image",
      models: [
        { id: "gemini-3.1-flash-image", label: "Nano Banana 2", hint: "Fast, crisp 2K output" },
        { id: "gemini-3-pro-image", label: "Nano Banana Pro", hint: "Best detail and text" },
        { id: "gemini-2.5-flash-image", label: "Nano Banana", hint: "Classic Flash Image" },
      ],
      supportsTransparent: false,
    },
  },
  aspects: ["1:1", "4:3", "3:2", "16:9", "3:4", "2:3", "9:16"],
};

/** Available AI image models on the Glassine server (requires being signed in). */
export async function getImageGenModels(): Promise<CloudImageCatalog> {
  const base = serverUrl();
  const token = authToken();
  if (!token) {
    return { signedIn: false, serverUrl: base, ...FALLBACK_CATALOG };
  }
  try {
    const r = await cloudFetch<{ allowed?: boolean; plan?: string; providers: Record<CloudImageProvider, CloudImageProviderInfo>; aspects: CloudImageAspect[] }>("/api/images/models", { token, base, timeoutMs: 10_000 });
    return {
      signedIn: true,
      allowed: r.allowed ?? true,
      plan: r.plan,
      serverUrl: base,
      providers: r.providers ?? FALLBACK_CATALOG.providers,
      aspects: r.aspects?.length ? r.aspects : FALLBACK_CATALOG.aspects,
    };
  } catch (e) {
    const err = e instanceof CloudError ? e : new CloudError(0, (e as Error).message);
    if (err.status === 401) {
      return { signedIn: false, serverUrl: base, ...FALLBACK_CATALOG };
    }
    return {
      signedIn: true,
      serverUrl: base,
      offline: err.status === 0,
      error: err.status === 404 ? "This server hasn't been updated for image generation yet." : err.message,
      ...FALLBACK_CATALOG,
    };
  }
}

export interface GenerateCloudImageInput {
  prompt: string;
  provider: CloudImageProvider;
  model?: string;
  aspect?: CloudImageAspect;
  quality?: CloudImageQuality;
  background?: CloudImageBackground;
  reference?: { data: string; mimeType: string };
  signal?: AbortSignal;
}

/** Generate (or edit) an image through the Glassine cloud server. */
export async function generateCloudImage(input: GenerateCloudImageInput): Promise<{ bytes: Buffer; mimeType: string; provider: CloudImageProvider; model: string }> {
  const token = authToken();
  if (!token) throw new CloudError(401, "Sign in to Glassine to generate images.");
  const r = await cloudFetch<{ data: string; mimeType?: string; provider: CloudImageProvider; model: string }>("/api/images/generate", {
    method: "POST",
    token,
    timeoutMs: 185_000,
    signal: input.signal,
    body: {
      prompt: input.prompt,
      provider: input.provider,
      ...(input.model ? { model: input.model } : {}),
      aspect: input.aspect ?? "1:1",
      quality: input.quality ?? "balanced",
      background: input.background ?? "auto",
      ...(input.reference ? { reference: input.reference } : {}),
    },
  });
  if (!r?.data) throw new CloudError(502, "The server returned no picture.");
  const bytes = Buffer.from(r.data, "base64");
  if (!bytes.length) throw new CloudError(502, "The server returned an empty picture.");
  return {
    bytes,
    mimeType: (r.mimeType || "image/png").split(";")[0].trim().toLowerCase() || "image/png",
    provider: r.provider ?? input.provider,
    model: r.model ?? input.model ?? "",
  };
}
