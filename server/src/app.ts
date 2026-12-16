/**
 * The server: sign-in and teams (Better Auth, under /api/auth), online-first Personal & Team
 * boards (/api), synced comments (/api/boards/:id/comments), AI image generation (/api/images),
 * live WebSocket sync (/live), the boards over MCP for ChatGPT and Claude (/mcp), and browser
 * pages (/signin, /consent, /device, /invite).
 */
import { configurePlans, markPreviewTeams } from "./entitlements.js";
import type http from "node:http";
import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { makeAuth } from "./auth.js";
import { boardRoutes, sessionOf } from "./boards.js";
import { commentRoutes } from "./comments.js";
import { connectionRoutes } from "./connections.js";
import { libraryRoutes } from "./libraries.js";
import type { Config } from "./config.js";
import { makePool, migrate } from "./db.js";
import { Bucket, Files } from "./files.js";
import { imageRoutes } from "./images.js";
import { attachLive } from "./live.js";
import { mcpRoutes } from "./mcp/index.js";
import { pageRoutes } from "./pages.js";
import { siteRoutes } from "./site.js";
import { nameRoute, untraced, watchTotals } from "./telemetry.js";

export async function startServer(config: Config) {
  const pool = makePool(config.databaseUrl);
  const auth = makeAuth(config, pool);
  // Starting up isn't traced: dozens of one-query traces on every deploy say nothing.
  await untraced(() => migrate(auth, pool));
  // Plans: everything unlocked while testing, or as each plan says (see Config.plans).
  configurePlans(config.plans);
  await untraced(() => markPreviewTeams(pool));
  console.log(`[plans] ${config.plans.mode === "preview" ? "preview: every account has Pro, every team has Team" : `enforced${config.plans.graceUntil ? `; teams from the preview keep Team until ${config.plans.graceUntil.toISOString().slice(0, 10)}` : ""}`}`);

  // Board files: in the project's bucket when there is one, else in Postgres (see files.ts).
  const bucket = config.bucket ? new Bucket(config.bucket) : undefined;
  const files = new Files(pool, bucket);
  console.log(config.bucket ? `[files] kept in the bucket ${config.bucket.bucket}` : "[files] kept in Postgres (no STORAGE_BUCKET)");
  const stopMoving = new AbortController();
  const moving = untraced(() => files.moveIntoBucket(stopMoving.signal)).then((r) => {
    if (r.skipped) return r;
    if (r.moved || r.waiting || r.error) {
      console.log(`[files] moved ${r.moved} into the bucket (${(r.bytes / 1048576).toFixed(1)} MB)${r.waiting ? `; ${r.waiting} still in Postgres` : ""}${r.error ? `; stopped: ${r.error}` : ""}`);
    }
    return r;
  });

  const app = new Hono();
  // Each request's trace and metrics are named for its route (telemetry.ts).
  app.use("*", async (c, next) => {
    try {
      await next();
    } finally {
      nameRoute(c);
    }
  });
  const live: { now?: ReturnType<typeof attachLive> } = {};
  app.get("/health", (c) => c.json({ ok: true }));
  app.on(["GET", "POST"], "/api/auth/*", (c) => auth.handler(c.req.raw));
  // Where ChatGPT and Claude read how to sign in (OAuth's discovery documents), before the website.
  app.on(["GET", "HEAD", "OPTIONS"], ["/.well-known/oauth-authorization-server", "/.well-known/oauth-authorization-server/*", "/.well-known/openid-configuration", "/.well-known/openid-configuration/*", "/.well-known/oauth-protected-resource", "/.well-known/oauth-protected-resource/*"], (c) => auth.handler(c.req.raw));
  // A browser's way into a live board (it can't send an Authorization header with a WebSocket).
  app.post("/api/live/ticket", async (c) => {
    const s = await sessionOf(auth, c.req.raw.headers);
    if (!s) return c.json({ error: "Sign in first." }, 401);
    const { board } = await c.req.json<{ board?: string }>().catch(() => ({ board: undefined }));
    try {
      return c.json({ ticket: await live.now!.ticket(s.user, String(board ?? "")) });
    } catch {
      return c.json({ error: "There's no such board." }, 404);
    }
  });
  const comments = commentRoutes(auth, pool, config, live);
  app.route("/api/images", imageRoutes(auth, pool, config));
  app.route("/api/boards", comments.app);
  app.route("/api", libraryRoutes(auth, pool));
  app.route("/api", connectionRoutes(auth, pool, config.mcpCallsPerMonth));
  app.route("/api", boardRoutes(auth, pool, files, live));
  const mcp = mcpRoutes({ auth, pool, config, files, live, fetch: (req) => app.fetch(req) });
  app.route("/", mcp.app);
  app.route("/", pageRoutes(auth, pool, config));
  // The website (landing page, Downloads): whatever the routes above don't answer.
  app.route("/", siteRoutes(config, bucket));

  const server = serve({ fetch: app.fetch, port: config.port, hostname: "0.0.0.0" }) as http.Server;
  await new Promise<void>((ok) => (server.listening ? ok() : server.once("listening", () => ok())));
  live.now = attachLive(server, auth, pool);
  const stopTotals = watchTotals(pool);
  const port = (server.address() as { port: number }).port;

  return {
    app,
    auth,
    pool,
    port,
    /** Moving files still in Postgres into the bucket, started with the server: what it did. */
    moving,
    /** Keep every open board, close every connection, and stop. */
    async close() {
      stopMoving.abort();
      stopTotals();
      await moving;
      await comments.close();
      await mcp.close();
      await live.now?.close();
      await new Promise<void>((ok) => server.close(() => ok()));
      server.closeAllConnections?.();
      await pool.end();
    },
  };
}
