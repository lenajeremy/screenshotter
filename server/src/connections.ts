/**
 * The apps a person has connected over MCP (ChatGPT, Claude, Claude Code...): who each one is, the
 * list on /connect, and disconnecting one. Better Auth keeps them: an app is an oauthClient, and a
 * person's approval of it is an oauthConsent.
 */
import { Hono } from "hono";
import type pg from "pg";
import type { Auth } from "./auth.js";
import { sessionOf } from "./boards.js";
import { allowanceOf } from "./mcp/allowance.js";

/** An app as people are shown it. Its own name is only what it calls itself: anyone can register "Claude". */
export interface AppIdentity {
  /** What to call it: the product's name when we know the address it answers at, else its own name. */
  name: string;
  /** Whose mark to show ("claude", "chatgpt"), only when the address it answers at is theirs. */
  mark?: "claude" | "chatgpt";
  /** Where it sends people back to: the site's host, or "this computer" for an app on their machine. */
  host: string;
  /** Whether its name can be taken at its word: a product we know, or an app on the person's own computer. */
  known: boolean;
}

const LOOPBACK = /^(localhost|127(?:\.\d+){3}|\[::1\])$/i;
const under = (host: string, domain: string) => host === domain || host.endsWith(`.${domain}`);

/** One line, with nothing invisible or reversed in it, short enough for a label. */
export const plainName = (s: unknown) =>
  String(s ?? "")
    .normalize("NFKC")
    .replace(/[\p{C}\p{Z}]+/gu, " ")
    .trim()
    .slice(0, 60);

/** Who an app is, going by where its sign-in comes back to (which it can't pretend about). */
export function identify(redirect: string, ownName?: string | null): AppIdentity {
  const name = plainName(ownName);
  let url: URL | undefined;
  try {
    url = new URL(redirect);
  } catch {}
  if (url?.protocol === "https:") {
    if (under(url.hostname, "claude.ai") || under(url.hostname, "claude.com")) return { name: "Claude", mark: "claude", host: url.hostname, known: true };
    if (under(url.hostname, "chatgpt.com") || under(url.hostname, "openai.com")) return { name: "ChatGPT", mark: "chatgpt", host: url.hostname, known: true };
    return { name: name || url.hostname, host: url.hostname, known: false };
  }
  // A desktop or terminal app: only something on the person's own computer can be answering there.
  if (url?.protocol === "http:" && LOOPBACK.test(url.hostname)) {
    return { name: name || "An app on this computer", ...(/^claude\b/i.test(name) ? { mark: "claude" as const } : {}), host: "this computer", known: true };
  }
  return { name: name || "An app", host: url ? url.protocol.replace(/:$/, "") + " app" : "unknown", known: false };
}

/**
 * Who an app is from every address it registered: one that isn't a product we know decides it, so an
 * app can't list claude.ai first to be shown as Claude.
 */
function identifyAll(redirects: string[], ownName?: string | null): AppIdentity {
  const all = redirects.map((r) => identify(r, ownName));
  return all.find((a) => !a.known) ?? all[0] ?? identify("", ownName);
}

/** Better Auth keeps lists as JSON text or as an array, depending on the database. */
const listOf = (v: unknown): string[] => {
  if (Array.isArray(v)) return v.map(String);
  try {
    const p = JSON.parse(String(v ?? "[]"));
    return Array.isArray(p) ? p.map(String) : [];
  } catch {
    return [];
  }
};

/**
 * The app a token was given to, if the person still has it connected. Asked on every request, so
 * disconnecting an app stops it at once and not when its token runs out.
 */
export async function connectedApp(pool: pg.Pool, userId: string, clientId: string): Promise<AppIdentity | null> {
  const r = await pool.query(
    `select c.name, c."redirectUris" as redirects from "oauthClient" c
     where c."clientId" = $1 and coalesce(c.disabled, false) = false
       and exists (select 1 from "oauthConsent" k where k."clientId" = c."clientId" and k."userId" = $2)
     limit 1`,
    [clientId, userId],
  );
  const row = r.rows[0];
  return row ? identifyAll(listOf(row.redirects), row.name) : null;
}

export interface Connection extends AppIdentity {
  id: string;
  since: string;
  lastUsed: string | null;
}

export async function connectionsOf(pool: pg.Pool, userId: string): Promise<Connection[]> {
  const r = await pool.query(
    `select c."clientId" as id, c.name, c."redirectUris" as redirects, min(k."createdAt") as since,
       (select max(u.at) from mcp_uses u where u.user_id = $1 and u.client_id = c."clientId") as used
     from "oauthConsent" k join "oauthClient" c on c."clientId" = k."clientId"
     where k."userId" = $1 group by c."clientId", c.name, c."redirectUris" order by since desc`,
    [userId],
  );
  return r.rows.map((x) => ({
    id: x.id,
    ...identifyAll(listOf(x.redirects), x.name),
    since: new Date(x.since).toISOString(),
    lastUsed: x.used ? new Date(x.used).toISOString() : null,
  }));
}

/** Take back what a person gave an app: its approval and every token it has for them. */
export async function disconnect(pool: pg.Pool, userId: string, clientId: string): Promise<boolean> {
  const db = await pool.connect();
  try {
    await db.query("begin");
    const gone = await db.query(`delete from "oauthConsent" where "userId" = $1 and "clientId" = $2`, [userId, clientId]);
    await db.query(`delete from "oauthAccessToken" where "userId" = $1 and "clientId" = $2`, [userId, clientId]);
    await db.query(`delete from "oauthRefreshToken" where "userId" = $1 and "clientId" = $2`, [userId, clientId]);
    await db.query(`delete from mcp_uses where user_id = $1 and client_id = $2`, [userId, clientId]);
    await db.query("commit");
    noted.delete(`${userId} ${clientId}`);
    return (gone.rowCount ?? 0) > 0;
  } catch (e) {
    await db.query("rollback").catch(() => undefined);
    throw e;
  } finally {
    db.release();
  }
}

/** Remember when a person's app was last used, at most once a minute. */
const noted = new Map<string, number>();
export function noteUse(pool: pg.Pool, userId: string, clientId: string): void {
  const key = `${userId} ${clientId}`;
  const now = Date.now();
  if (now - (noted.get(key) ?? 0) < 60_000) return;
  if (noted.size > 5000) noted.clear();
  noted.set(key, now);
  pool
    .query(`insert into mcp_uses (user_id, client_id, at) values ($1, $2, now()) on conflict (user_id, client_id) do update set at = now()`, [userId, clientId])
    .catch((e) => console.error("[mcp] couldn't note an app's last use:", (e as Error).message));
}

export function connectionRoutes(auth: Auth, pool: pg.Pool, callsPerMonth: number) {
  const app = new Hono();
  app.get("/connections", async (c) => {
    const s = await sessionOf(auth, c.req.raw.headers);
    if (!s) return c.json({ error: "Sign in first." }, 401);
    const [connections, allowance] = await Promise.all([connectionsOf(pool, s.user.id), allowanceOf(pool, s.user.id, callsPerMonth)]);
    return c.json({ connections, allowance });
  });
  app.delete("/connections/:id{.+}", async (c) => {
    const s = await sessionOf(auth, c.req.raw.headers);
    if (!s) return c.json({ error: "Sign in first." }, 401);
    return (await disconnect(pool, s.user.id, c.req.param("id"))) ? c.json({ ok: true }) : c.json({ error: "That app isn't connected." }, 404);
  });
  return app;
}
