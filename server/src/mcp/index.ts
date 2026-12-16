/**
 * /mcp: people's boards, for the AI apps they've connected (ChatGPT and Claude, on the web, a
 * computer or a phone). An app signs in as its person (auth.ts, /consent) and calls the same board
 * tools an agent on their computer has (tools.ts), on boards that are online; nothing of theirs has
 * to be on. Each request stands alone: MCP's own sessions aren't used, so any copy of the server can
 * answer, and a deploy breaks no conversation.
 */
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { requireMcpAuth } from "@better-auth/mcp";
import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import { Hono } from "hono";
import type pg from "pg";
import { APP_NAME, MCP_SCOPE, mcpUrl, type Auth } from "../auth.js";
import { actAs, type Session } from "../boards.js";
import type { Config } from "../config.js";
import { connectedApp, noteUse, type AppIdentity } from "../connections.js";
import type { Files } from "../files.js";
import type { attachLive } from "../live.js";
import { untraced } from "../telemetry.js";
import { ctx, runIn, type McpContext } from "./context.js";
import { closeBrowser } from "./render/browser.js";
import { instructions, registerTools, type ToolServices } from "./tools.js";

const MAX_BODY = 6 * 1024 * 1024;
const PER_MINUTE = 240;
const WEEK = 7 * 24 * 60 * 60 * 1000;

export interface McpOptions {
  auth: Auth;
  pool: pg.Pool;
  config: Config;
  files: Files;
  live: { now?: ReturnType<typeof attachLive> };
  /** The whole server, to ask its own routes without the network in between. */
  fetch(req: Request): Response | Promise<Response>;
}

export function mcpRoutes(o: McpOptions) {
  const { auth, pool, config, files } = o;

  const services: ToolServices = {
    pool,
    callsPerMonth: config.mcpCallsPerMonth,
    async seat(boardId) {
      const { user, agent } = ctx();
      return o.live.now!.seat(user, boardId, agent.name);
    },
    async share(bytes, mime, name) {
      const hash = createHash("sha1").update(bytes).digest("hex");
      const scope = `export:${ctx().user.id}`;
      await files.keep(scope, hash, mime, bytes);
      await files.renew(scope, hash);
      const what = Buffer.from(JSON.stringify([scope, hash, Date.now() + WEEK])).toString("base64url");
      return `${config.baseUrl}/export/${what}.${sign(what)}/${encodeURIComponent(name)}`;
    },
  };
  const sign = (what: string) => createHmac("sha256", config.secret).update(`export link\n${what}`).digest("base64url").slice(0, 32);

  const handler = createMcpHandler(
    () => {
      const server = new McpServer(
        { name: "glassine", title: APP_NAME, version: "1.0.0", websiteUrl: config.baseUrl, icons: [{ src: `${config.baseUrl}/icon-192.png`, mimeType: "image/png", sizes: ["192x192"] }] },
        { instructions: instructions(config.baseUrl) },
      );
      registerTools(server, services);
      return server;
    },
    { maxRequestBodySize: MAX_BODY, onerror: (e) => console.warn("[mcp]", e.message) },
  );

  /** "Sign in (again)": how an app learns where, as the library says it for a missing token. */
  const signInAgain = (why: string) =>
    Response.json(
      { error: "invalid_token", error_description: why },
      { status: 401, headers: { "WWW-Authenticate": `Bearer error="invalid_token", error_description="${why}", resource_metadata="${config.baseUrl}/.well-known/oauth-protected-resource/mcp", scope="${MCP_SCOPE}"` } },
    );

  const calls = new Map<string, { since: number; count: number }>();
  const tooMany = (userId: string) => {
    const now = Date.now();
    if (calls.size > 5000) for (const [k, v] of calls) if (now - v.since > 60_000) calls.delete(k);
    const c = calls.get(userId);
    if (!c || now - c.since > 60_000) return void calls.set(userId, { since: now, count: 1 });
    return ++c.count > PER_MINUTE;
  };

  const guarded = requireMcpAuth(
    auth,
    async (request, claims) => {
      const userId = String(claims.sub ?? "");
      const clientId = String(claims.azp ?? "");
      const [app, person] = await Promise.all([connectedApp(pool, userId, clientId), pool.query<Session["user"]>(`select id, email, name, image from "user" where id = $1`, [userId])]);
      const user = person.rows[0];
      if (!app || !user) return signInAgain("This app was disconnected from Glassine. Connect it again.");
      if (tooMany(userId)) return Response.json({ error: "Too many requests in a minute. Wait a moment and try again." }, { status: 429, headers: { "Retry-After": "30" } });
      noteUse(pool, userId, clientId);
      const context = contextFor(user, app, request.signal);
      return runIn(context, () => handler.fetch(request, { authInfo: { token: "", clientId, scopes: [MCP_SCOPE] } }));
    },
    { resource: mcpUrl(config), requiredScopes: [MCP_SCOPE] },
  );

  function contextFor(user: Session["user"], app: AppIdentity, signal: AbortSignal): McpContext {
    const kind = app.mark ?? "agent";
    return {
      user,
      // The same app is the same agent each time it's connected, so a board knows its own comments.
      agent: { key: `${kind}-${createHash("sha1").update(`${user.id}\n${app.mark ?? app.name}`).digest("hex").slice(0, 10)}`, kind, name: app.name },
      baseUrl: config.baseUrl,
      files,
      seats: new Map(),
      names: new Map(),
      comments: new Map(),
      memory: new Map(),
      kept: new Map(),
      signal,
      async api(path, init) {
        const req = new Request(new URL(path, config.baseUrl), init);
        actAs(req.headers, { user });
        return o.fetch(req);
      },
    };
  }

  const app = new Hono();
  app.all("/mcp", (c) => guarded(c.req.raw));

  // A picture board_export made: the link is the key, and it runs out.
  app.get("/export/:key/:name", async (c) => {
    const [what = "", sig = ""] = c.req.param("key").split(".");
    const want = Buffer.from(sign(what));
    const got = Buffer.from(sig);
    if (want.length !== got.length || !timingSafeEqual(want, got)) return c.text("There's no such picture.", 404);
    const [scope, hash, until] = JSON.parse(Buffer.from(what, "base64url").toString()) as [string, string, number];
    const file = until > Date.now() ? await files.send(scope, hash, c.req.header("range")) : null;
    if (!file) return c.text("This link has run out. Export the picture again for a new one.", 410);
    file.headers.set("Content-Disposition", `inline; filename*=UTF-8''${encodeURIComponent(c.req.param("name"))}`);
    file.headers.set("X-Content-Type-Options", "nosniff");
    file.headers.set("Cache-Control", "private, max-age=3600");
    return file;
  });

  // Exported pictures outlive their links by a day, then go.
  const tidy = () => void untraced(() => files.forgetOlder("export:", WEEK + 24 * 60 * 60 * 1000)).catch((e) => console.error("[mcp] old exports", (e as Error).message));
  const tidying = setInterval(tidy, 6 * 60 * 60 * 1000);
  tidying.unref();
  const first = setTimeout(tidy, 60_000);
  first.unref();

  return {
    app,
    async close() {
      clearInterval(tidying);
      clearTimeout(first);
      await handler.close();
      await closeBrowser();
    },
  };
}
