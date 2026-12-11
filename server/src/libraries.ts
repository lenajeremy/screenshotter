/**
 * Published Design Systems (Libraries) over HTTP:
 *   - Any Personal or Team board can be published as a reusable Design System snapshot
 *   - Stores theme tokens, fonts, saved shaders, and self-contained component/variant definitions
 *   - Supports optional default-on-new-boards per team or personal workspace
 */
import { Hono, type Context } from "hono";
import type pg from "pg";
import { z } from "zod";
import type { Auth } from "./auth.js";
import { HttpError, sessionOf, type Session } from "./boards.js";
import { AccessError, accessForBoard } from "./entitlements.js";
import type { LibraryPackage, LibrarySummary } from "./shared/core.js";

const LIBRARY_LIMIT = 15 * 1024 * 1024;

const PublishSchema = z.object({
  isDefault: z.boolean().optional(),
  package: z.object({
    id: z.string().min(1),
    name: z.string().min(1).max(200),
    version: z.number().int().min(1).optional(),
    hash: z.string().default(""),
    tokens: z.array(z.any()).default([]),
    fonts: z.array(z.any()).default([]),
    shaders: z.array(z.any()).default([]),
    components: z.array(z.any()).default([]),
  }),
});

const PatchSchema = z.object({
  isDefault: z.boolean(),
});

function rowToSummary(r: any): LibrarySummary {
  return {
    id: r.board_id,
    name: r.name,
    version: Number(r.version ?? 1),
    publishedAt: r.published_at instanceof Date ? r.published_at.toISOString() : String(r.published_at ?? ""),
    scope: r.team_id ? "team" : "personal",
    ...(r.team_id ? { teamId: r.team_id } : {}),
    ...(r.team_name ? { teamName: r.team_name } : {}),
    ...(r.is_default ? { isDefault: true } : {}),
    hash: r.hash ?? "",
    tokenCount: Number(r.token_count ?? 0),
    fontCount: Number(r.font_count ?? 0),
    shaderCount: Number(r.shader_count ?? 0),
    componentCount: Number(r.component_count ?? 0),
    componentNames: Array.isArray(r.component_names) ? r.component_names : [],
  };
}

/** Load default LibraryPackages for a personal user or team (used when creating brand-new empty boards). */
export async function defaultLibrariesFor(pool: pg.Pool, opts: { teamId?: string | null; ownerId?: string | null }): Promise<LibraryPackage[]> {
  const res = opts.teamId
    ? await pool.query(`select package from libraries where team_id = $1 and is_default = true order by published_at asc`, [opts.teamId])
    : opts.ownerId
      ? await pool.query(`select package from libraries where team_id is null and owner_id = $1 and is_default = true order by published_at asc`, [opts.ownerId])
      : { rows: [] };
  return res.rows.map((r) => r.package as LibraryPackage).filter((p) => p && typeof p.id === "string");
}

export function libraryRoutes(auth: Auth, pool: pg.Pool) {
  const app = new Hono<{ Variables: { session: Session | null } }>();

  app.use("*", async (c, next) => {
    c.set("session", await sessionOf(auth, c.req.raw.headers));
    await next();
  });

  app.onError((err, c) => {
    if (err instanceof AccessError) return c.json({ error: err.message }, err.status as 400);
    if (err instanceof HttpError) return c.json({ error: err.message }, err.status as 400);
    console.error("[libraries]", err);
    return c.json({ error: "Something went wrong on the server." }, 500);
  });

  const requireUser = (c: Context<{ Variables: { session: Session | null } }>) => {
    const s = c.get("session");
    if (!s) throw new HttpError(401, "Sign in first.");
    return s.user;
  };

  // List all Design Systems accessible to the signed-in user (personal + every team they belong to).
  app.get("/libraries", async (c) => {
    const u = requireUser(c);
    const teamFilter = c.req.query("teamId");
    const [personalRes, teamRes] = await Promise.all([
      teamFilter
        ? Promise.resolve({ rows: [] })
        : pool.query(
            `select l.board_id, l.team_id, l.owner_id, l.name, l.version, l.is_default, l.hash,
                    l.token_count, l.font_count, l.shader_count, l.component_count, l.component_names, l.published_at
             from libraries l
             where l.team_id is null and l.owner_id = $1
             order by l.published_at desc`,
            [u.id],
          ),
      pool.query(
        `select l.board_id, l.team_id, o.name as team_name, l.owner_id, l.name, l.version, l.is_default, l.hash,
                l.token_count, l.font_count, l.shader_count, l.component_count, l.component_names, l.published_at
         from libraries l
         join member m on m."organizationId" = l.team_id and m."userId" = $1
         join organization o on o.id = l.team_id
         ${teamFilter ? "where l.team_id = $2" : ""}
         order by l.published_at desc`,
        teamFilter ? [u.id, teamFilter] : [u.id],
      ),
    ]);
    return c.json({
      libraries: [...teamRes.rows, ...personalRes.rows].map(rowToSummary),
    });
  });

  // Fetch the full published LibraryPackage for a board (access checked via team membership or ownership).
  app.get("/libraries/:boardId", async (c) => {
    const u = requireUser(c);
    const boardId = c.req.param("boardId");
    const r = await pool.query(
      `select l.board_id, l.team_id, o.name as team_name, l.owner_id, l.name, l.version, l.is_default, l.hash,
              l.package, l.published_at
       from libraries l
       left join organization o on o.id = l.team_id
       where l.board_id = $1`,
      [boardId],
    );
    const row = r.rows[0];
    if (!row) throw new HttpError(404, "That Design System isn't published.");
    if (row.team_id) {
      const mem = await pool.query(`select 1 from member where "organizationId" = $1 and "userId" = $2 limit 1`, [row.team_id, u.id]);
      if (!mem.rows[0]) throw new HttpError(403, "You're not in the team that owns this Design System.");
    } else if (row.owner_id !== u.id) {
      const collab = await pool.query(`select 1 from board_collaborators where board_id = $1 and user_id = $2 limit 1`, [boardId, u.id]);
      if (!collab.rows[0]) throw new HttpError(403, "You don't have access to this Design System.");
    }
    const pkg = {
      ...(row.package as LibraryPackage),
      id: row.board_id,
      name: row.name,
      version: Number(row.version ?? 1),
      scope: row.team_id ? "team" : "personal",
      ...(row.team_id ? { teamId: row.team_id } : {}),
      ...(row.team_name ? { teamName: row.team_name } : {}),
      isDefault: Boolean(row.is_default),
      publishedAt: row.published_at instanceof Date ? row.published_at.toISOString() : String(row.published_at ?? ""),
    } satisfies LibraryPackage;
    return c.json({ library: pkg });
  });

  // Publish or update a board as a Design System.
  app.post("/libraries/:boardId/publish", async (c) => {
    const u = requireUser(c);
    const boardId = c.req.param("boardId");
    const access = await accessForBoard(pool, u.id, boardId);
    if (!access.canEdit) throw new HttpError(403, "Only editors can publish this board as a Design System.");
    const raw = await c.req.text();
    if (raw.length > LIBRARY_LIMIT) throw new HttpError(413, "That Design System package is too large.");
    const parsed = PublishSchema.safeParse(JSON.parse(raw || "{}"));
    if (!parsed.success) throw new HttpError(400, "Invalid Design System package.");

    const existing = await pool.query(`select version, is_default from libraries where board_id = $1`, [boardId]);
    const nextVersion = Math.max(Number(existing.rows[0]?.version ?? 0) + 1, parsed.data.package.version ?? 1);
    const isDefault = parsed.data.isDefault ?? Boolean(existing.rows[0]?.is_default ?? false);
    const teamId = access.board.team_id ?? null;
    const ownerId = access.board.owner_id ?? u.id;
    let teamName: string | undefined;
    if (teamId) {
      const tr = await pool.query(`select name from organization where id = $1 limit 1`, [teamId]);
      teamName = tr.rows[0]?.name;
    }
    const now = new Date().toISOString();
    const pkg: LibraryPackage = {
      ...parsed.data.package,
      id: boardId,
      version: nextVersion,
      publishedAt: now,
      publishedBy: u.name || u.email,
      scope: teamId ? "team" : "personal",
      ...(teamId ? { teamId } : {}),
      ...(teamName ? { teamName } : {}),
      ...(isDefault ? { isDefault: true } : {}),
    };
    const compNames = pkg.components.map((cp: any) => String(cp?.name ?? "")).filter(Boolean).slice(0, 40);
    await pool.query(
      `insert into libraries (board_id, team_id, owner_id, name, version, is_default, hash, token_count, font_count, shader_count, component_count, component_names, package, published_by, published_at, updated_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, now(), now())
       on conflict (board_id) do update set
         team_id = excluded.team_id,
         name = excluded.name,
         version = excluded.version,
         is_default = excluded.is_default,
         hash = excluded.hash,
         token_count = excluded.token_count,
         font_count = excluded.font_count,
         shader_count = excluded.shader_count,
         component_count = excluded.component_count,
         component_names = excluded.component_names,
         package = excluded.package,
         published_by = excluded.published_by,
         published_at = now(),
         updated_at = now()`,
      [
        boardId,
        teamId,
        ownerId,
        pkg.name,
        nextVersion,
        isDefault,
        pkg.hash,
        pkg.tokens.length,
        pkg.fonts.length,
        pkg.shaders.length,
        pkg.components.length,
        JSON.stringify(compNames),
        JSON.stringify(pkg),
        u.id,
      ],
    );
    return c.json({
      library: {
        id: boardId,
        name: pkg.name,
        version: nextVersion,
        publishedAt: now,
        scope: teamId ? "team" : "personal",
        ...(teamId ? { teamId } : {}),
        ...(teamName ? { teamName } : {}),
        ...(isDefault ? { isDefault: true } : {}),
        hash: pkg.hash,
        tokenCount: pkg.tokens.length,
        fontCount: pkg.fonts.length,
        shaderCount: pkg.shaders.length,
        componentCount: pkg.components.length,
        componentNames: compNames,
      } satisfies LibrarySummary,
    });
  });

  // Update default-on-new-boards flag for a published Design System.
  app.patch("/libraries/:boardId", async (c) => {
    const u = requireUser(c);
    const boardId = c.req.param("boardId");
    const access = await accessForBoard(pool, u.id, boardId);
    if (!access.canEdit) throw new HttpError(403, "Only editors can update this Design System.");
    const parsed = PatchSchema.safeParse(await c.req.json().catch(() => ({})));
    if (!parsed.success) throw new HttpError(400, "Invalid update.");
    const r = await pool.query(
      `update libraries set is_default = $2, updated_at = now(),
         package = jsonb_set(package, '{isDefault}', to_jsonb($2::boolean), true)
       where board_id = $1
       returning board_id, team_id, owner_id, name, version, is_default, hash, token_count, font_count, shader_count, component_count, component_names, published_at`,
      [boardId, parsed.data.isDefault],
    );
    if (!r.rows[0]) throw new HttpError(404, "That Design System isn't published.");
    return c.json({ library: rowToSummary(r.rows[0]) });
  });

  // Unpublish a board as a Design System (keeps the board itself intact).
  app.delete("/libraries/:boardId", async (c) => {
    const u = requireUser(c);
    const boardId = c.req.param("boardId");
    const access = await accessForBoard(pool, u.id, boardId);
    if (!access.canEdit) throw new HttpError(403, "Only editors can unpublish this Design System.");
    await pool.query(`delete from libraries where board_id = $1`, [boardId]);
    return c.json({ ok: true });
  });

  return app;
}
