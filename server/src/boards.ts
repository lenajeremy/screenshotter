/**
 * Online-first Personal & Team boards over HTTP:
 *   - Personal boards (team_id IS NULL, owner_id set) and Team boards (team_id set)
 *   - Unified access control (Free / Pro / Team tiers, default-closed share links, Pro-to-Pro co-editing)
 *   - Board-scoped assets & uploaded WebP LOD bitmaps
 *   - Published version checkpoints for signed-in link viewers
 */
import { createHash } from "node:crypto";
import { Hono, type Context } from "hono";
import type pg from "pg";
import { z } from "zod";
import type { Auth } from "./auth.js";
import { roleIn } from "./db.js";
import type { Files } from "./files.js";
import {
  AccessError,
  accessForBoard,
  assetScopeForBoard,
  boardOwnerHasPaid,
  claimPendingCollaboratorInvites,
  effectivePlan,
  getUserPlan,
  plansPhase,
  teamPlanActive,
  teamPlanDetails,
  userPlanDetails,
  hasPaidAccess,
  loadBoardDoc,
  loadBoardRow,
  shareSettingsOf,
  type BoardRow,
} from "./entitlements.js";
import { applyOps, emptyBoard, enableLibraryOps, newId, type Board } from "./shared/core.js";
import { defaultLibrariesFor } from "./libraries.js";

/** Largest board accepted whole (a board brought from the Mac with everything in it). */
export const BOARD_LIMIT = 20 * 1024 * 1024;
export const ASSET_LIMIT = 25 * 1024 * 1024;
export const LOD_LIMIT = 4 * 1024 * 1024;
const ASSET_TYPES = /^(image\/(png|jpeg|webp|gif|svg\+xml|avif)|video\/(mp4|webm|quicktime)|font\/(woff2?|ttf|otf)|application\/(octet-stream|json))$/;

export interface Session {
  user: { id: string; email: string; name: string; image?: string | null };
}

/**
 * Requests the server makes to its own routes for someone it has already let in (mcp/), by their
 * headers object itself: nothing that comes from outside can be one of these.
 */
const inside = new WeakMap<Headers, Session>();
export const actAs = (headers: Headers, session: Session): void => void inside.set(headers, session);

/** Who's asking: their session from a cookie (pages) or a Bearer token (the Mac). */
export async function sessionOf(auth: Auth, headers: Headers): Promise<Session | null> {
  const here = inside.get(headers);
  if (here) return here;
  const s = await auth.api.getSession({ headers });
  return s ? { user: { id: s.user.id, email: s.user.email, name: s.user.name, image: s.user.image } } : null;
}

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export type { BoardRow };

export async function loadBoard(pool: pg.Pool, id: string): Promise<BoardRow | null> {
  return loadBoardRow(pool, id);
}

/** Legacy helper preserved for callers needing a signed-in user's board access. */
export async function boardFor(pool: pg.Pool, userId: string, id: string): Promise<{ board: BoardRow; role: string; canEdit: boolean }> {
  const access = await accessForBoard(pool, userId, id);
  return { board: access.board, role: access.role, canEdit: access.canEdit };
}

const NewBoard = z.object({
  id: z
    .string()
    .trim()
    .regex(/^[a-z0-9_-]{4,32}$/i)
    .optional(),
  name: z.string().trim().min(1).max(200),
  board: z.record(z.string(), z.unknown()).optional(),
});

const SharePatch = z.object({
  linkEnabled: z.boolean().optional(),
  allowComments: z.boolean().optional(),
  allowInspect: z.boolean().optional(),
  allowExport: z.boolean().optional(),
});

const InviteCollaborator = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  role: z.enum(["editor"]).optional(),
});

function serializeAccess(a: Awaited<ReturnType<typeof accessForBoard>>) {
  return {
    role: a.role,
    ownerHasPro: a.ownerHasPro,
    canEdit: a.canEdit,
    canAdmin: a.canAdmin,
    canManageShare: a.canManageShare,
    canComment: a.canComment,
    canInspect: a.canInspect,
    canExport: a.canExport,
    canSeeLiveCursors: a.canSeeLiveCursors,
    canSeeAllVersions: a.canSeeAllVersions,
    canSeePublishedVersions: a.canSeePublishedVersions,
    upgradeRequiredForEdit: a.upgradeRequiredForEdit,
  };
}

export interface LiveBoardLookup {
  now?: {
    currentBoard(boardId: string): { doc: Board; rev: number; name: string } | null;
    replaceBoard?<T>(
      boardId: string,
      fn: (current: { doc: Board; rev: number; name: string } | null) => Promise<{ doc: Board; rev: number; reason?: string; result: T }>,
    ): Promise<T>;
    renameBoard?(boardId: string, name: string): Promise<void>;
    closeBoard?(boardId: string, reason?: string): Promise<void>;
  };
}

export function boardRoutes(auth: Auth, pool: pg.Pool, files: Files, live?: LiveBoardLookup) {
  const app = new Hono<{ Variables: { session: Session | null } }>();
  /** The board's latest document: the live room's when it's open and ahead, else Postgres's. */
  const latestOf = async (b: BoardRow) => {
    const snap = live?.now?.currentBoard(b.id);
    if (snap && snap.rev >= b.rev) return { doc: snap.doc, rev: snap.rev, name: snap.name || b.name };
    const saved = await loadBoardDoc(pool, b.id);
    if (!saved) throw new HttpError(404, "There's no such board.");
    return saved;
  };
  const latestRev = (b: BoardRow) => Math.max(b.rev, live?.now?.currentBoard(b.id)?.rev ?? 0);

  /**
   * The files a board's document mentions (hex hashes in its asset links), kept per board and
   * revision: a viewer's page asks for each of its pictures, and reading the whole document for
   * every one of them was the cost.
   */
  const mentions = new Map<string, { rev: number; hashes: Set<string> }>();
  const mentionsOf = async (b: BoardRow): Promise<Set<string>> => {
    const snap = live?.now?.currentBoard(b.id);
    const inRoom = snap && snap.rev >= b.rev;
    const had = mentions.get(b.id);
    if (had && had.rev === (inRoom ? snap.rev : b.rev)) return had.hashes;
    let rev = b.rev;
    let text = "";
    if (inRoom) {
      rev = snap.rev;
      text = JSON.stringify(snap.doc);
    } else {
      // As text: Postgres writes it out and Node never parses it.
      const r = await pool.query<{ rev: number; doc: string }>(`select rev, doc::text as doc from boards where id = $1`, [b.id]);
      rev = r.rows[0]?.rev ?? rev;
      text = r.rows[0]?.doc ?? "";
    }
    const hashes = new Set(text.match(/[a-f0-9]{16,}/g) ?? []);
    mentions.delete(b.id);
    mentions.set(b.id, { rev, hashes });
    if (mentions.size > 64) mentions.delete(mentions.keys().next().value!);
    return hashes;
  };

  app.use("*", async (c, next) => {
    const s = await sessionOf(auth, c.req.raw.headers);
    c.set("session", s);
    await next();
  });

  app.onError((e, c) =>
    e instanceof HttpError || e instanceof AccessError
      ? c.json({ error: e.message }, e.status as 400)
      : (console.error(e), c.json({ error: "Something went wrong on the server." }, 500)),
  );

  const requireUser = (c: Context<{ Variables: { session: Session | null } }>) => {
    const s = c.get("session");
    if (!s) throw new HttpError(401, "Sign in first.");
    return s.user;
  };
  const member = async (userId: string, teamId: string) => {
    const role = await roleIn(pool, userId, teamId);
    if (!role) throw new HttpError(404, "There's no such team.");
    return role;
  };

  // Who's signed in, their plan, and their teams.
  app.get("/me", async (c) => {
    const u = requireUser(c);
    await claimPendingCollaboratorInvites(pool, u.id, u.email);
    const [teams, personalPlan, plan, own, teamPlans] = await Promise.all([
      pool.query(
        `select o.id, o.name, o.slug, m.role,
                (select count(*)::int from member m2 where m2."organizationId" = o.id) as "memberCount"
         from member m join organization o on o.id = m."organizationId"
         where m."userId" = $1 order by o.name`,
        [u.id],
      ),
      getUserPlan(pool, u.id),
      effectivePlan(pool, u.id),
      userPlanDetails(pool, u.id),
      teamPlanDetails(pool, u.id),
    ]);
    const teamPlan = new Map(teamPlans.map((t) => [t.teamId, t]));
    return c.json({
      user: { ...u, plan: personalPlan, effectivePlan: plan },
      plan: personalPlan,
      effectivePlan: plan,
      // What the app shows in Settings: the phase, the account's own plan, and each team's.
      plans: { ...plansPhase(), personal: own },
      teams: teams.rows.map((t: { id: string }) => ({ ...t, plan: teamPlan.get(t.id) ?? { active: false, source: null, endsAt: null } })),
    });
  });

  // Extract a tiny dashboard card summary + first artboard preview subtree without sending the whole board doc.
  function boardCardMeta(doc: any, lodMap: Map<string, string>, boardId: string) {
    const pages = Array.isArray(doc?.pages) ? doc.pages : [];
    const nodes = doc?.nodes && typeof doc.nodes === "object" ? doc.nodes : {};
    const artboardIds: string[] = [];
    for (const p of pages) {
      if (Array.isArray(p?.children)) {
        for (const cid of p.children) if (nodes[cid]) artboardIds.push(cid);
      }
    }
    const firstId = artboardIds[0] ?? null;
    const lodTier = firstId ? lodMap.get(`${boardId}:${firstId}`) ?? null : null;
    // With no picture of the first artboard yet, its first layers in order, for the card to draw: the top
    // of a page, whole (a card shows little more), within a size.
    let preview: { rootId: string; nodes: Record<string, any>; tokens?: any[]; fonts?: any[] } | null = null;
    if (firstId && !lodTier) {
      const sub: Record<string, any> = {};
      let room = 90_000;
      const take = (nid: string) => {
        const n = nodes[nid];
        if (!n || sub[nid] || n.hidden) return;
        const size = JSON.stringify(n).length;
        if (size > room || Object.keys(sub).length >= 400) return;
        room -= size;
        sub[nid] = n;
        if (Array.isArray(n.children)) for (const c of n.children) take(c);
      };
      take(firstId);
      preview = { rootId: firstId, nodes: sub, ...(Array.isArray(doc?.tokens) ? { tokens: doc.tokens } : {}), ...(Array.isArray(doc?.fonts) ? { fonts: doc.fonts } : {}) };
    }
    return {
      artboardCount: artboardIds.length,
      pageCount: pages.length,
      firstArtboardId: firstId,
      thumbUrl: firstId && lodTier ? `/api/boards/${encodeURIComponent(boardId)}/lods/${encodeURIComponent(firstId)}/${lodTier}` : null,
      ...(preview ? { preview } : {}),
    };
  }

  // Online-first dashboard: all Personal boards, boards shared with me, and Team boards.
  // Lightweight SQL metadata avoids pulling multi-MB full board docs when LOD thumbnails already exist.
  app.get("/boards", async (c) => {
    const u = requireUser(c);
    await claimPendingCollaboratorInvites(pool, u.id, u.email);
    // Kept beside each document by a trigger (db.ts), so listing never unpacks the documents.
    const metaSql = `b.page_count as "pageCount", b.first_artboard_id as "firstArtboardId", b.artboard_count as "artboardCount", (l.board_id is not null) as "isLibrary", l.version as "libraryVersion", coalesce(l.is_default, false) as "libraryDefault"`;
    // ?previews=0 (the Mac app's list): no drawn previews, so no board documents are read.
    const previews = c.req.query("previews") !== "0";
    const [personalRes, sharedRes, teamRes] = await Promise.all([
      pool.query(
        `select b.id, b.name, b.rev, b.comment_rev as "commentRev", b.link_enabled as "linkEnabled", b.allow_comments as "allowComments",
                b.allow_inspect as "allowInspect", b.allow_export as "allowExport", b.updated_at as "updatedAt", ${metaSql}
         from boards b left join libraries l on l.board_id = b.id where b.team_id is null and b.owner_id = $1 order by b.updated_at desc`,
        [u.id],
      ),
      pool.query(
        `select b.id, b.name, b.rev, b.comment_rev as "commentRev", b.owner_id as "ownerId",
                u.name as "ownerName", u.email as "ownerEmail", u.image as "ownerImage", bc.role, b.updated_at as "updatedAt", ${metaSql}
         from board_collaborators bc
         join boards b on b.id = bc.board_id
         left join libraries l on l.board_id = b.id
         left join "user" u on u.id = b.owner_id
         where bc.user_id = $1 and b.team_id is null
         order by b.updated_at desc`,
        [u.id],
      ),
      pool.query(
        `select b.id, b.team_id as "teamId", o.name as "teamName", b.name, b.rev, b.comment_rev as "commentRev",
                b.link_enabled as "linkEnabled", b.allow_comments as "allowComments",
                b.allow_inspect as "allowInspect", b.allow_export as "allowExport", b.updated_at as "updatedAt", ${metaSql}
         from boards b
         join member m on m."organizationId" = b.team_id and m."userId" = $1
         join organization o on o.id = b.team_id
         left join libraries l on l.board_id = b.id
         order by b.updated_at desc`,
        [u.id],
      ),
    ]);
    const allRows = [...personalRes.rows, ...sharedRes.rows, ...teamRes.rows];
    const allIds = [...new Set(allRows.map((r) => r.id))];
    const lodMap = new Map<string, string>();
    if (allIds.length) {
      const lods = await pool.query(`select board_id, artboard_id, tier from board_lods where board_id = any($1::text[])`, [allIds]);
      for (const r of lods.rows) {
        const k = `${r.board_id}:${r.artboard_id}`;
        // Prefer 768/high over 256/low for crisp Retina dashboard cards.
        if (!lodMap.has(k) || r.tier === "768" || r.tier === "high") lodMap.set(k, r.tier);
      }
    }
    // Only load doc JSONB for the small subset of boards that have artboards but no uploaded LOD thumbnail yet.
    const needPreviewIds = [
      ...new Set(
        allRows
          .filter((r) => previews && r.firstArtboardId && !lodMap.has(`${r.id}:${r.firstArtboardId}`))
          .map((r) => r.id),
      ),
    ].slice(0, 24);
    const previewDocs = new Map<string, any>();
    if (needPreviewIds.length) {
      const dr = await pool.query(`select id, doc from boards where id = any($1::text[])`, [needPreviewIds]);
      for (const row of dr.rows) previewDocs.set(row.id, row.doc);
    }
    const shape = (rows: any[]) =>
      rows.map((r) => {
        const doc = previewDocs.get(r.id);
        if (doc) return { ...r, ...boardCardMeta(doc, lodMap, r.id) };
        const firstId: string | null = r.firstArtboardId ?? null;
        const lodTier = firstId ? lodMap.get(`${r.id}:${firstId}`) ?? null : null;
        return {
          ...r,
          artboardCount: Number(r.artboardCount ?? 0),
          pageCount: Number(r.pageCount ?? 0),
          firstArtboardId: firstId,
          thumbUrl: firstId && lodTier ? `/api/boards/${encodeURIComponent(r.id)}/lods/${encodeURIComponent(firstId)}/${lodTier}` : null,
        };
      });
    return c.json({
      personal: shape(personalRes.rows),
      sharedWithMe: shape(sharedRes.rows),
      teamBoards: shape(teamRes.rows),
    });
  });

  // Create a new Personal online-first board (unlimited for Free, Pro & Team).
  app.post("/boards", async (c) => {
    const u = requireUser(c);
    const raw = await c.req.text();
    if (raw.length > BOARD_LIMIT) throw new HttpError(413, "That board is too big to bring in whole.");
    const body = NewBoard.safeParse(JSON.parse(raw || "{}"));
    if (!body.success) throw new HttpError(400, "A board needs a name.");
    const id = body.data.id ?? newId(12);
    if (body.data.id) {
      const exists = await pool.query(`select 1 from boards where id = $1`, [id]);
      if (exists.rows[0]) throw new HttpError(409, "A board with that ID already exists.");
    }
    const now = new Date().toISOString();
    const base = emptyBoard(id, body.data.name, now);
    const given = body.data.board as Partial<Board> | undefined;
    let doc: Board = given
      ? {
          ...base,
          pages: given.pages ?? base.pages,
          nodes: given.nodes ?? {},
          tokens: given.tokens ?? [],
          fonts: given.fonts ?? [],
          shaders: given.shaders ?? [],
          ...(given.library ? { library: given.library } : {}),
          ...(given.libraries?.length ? { libraries: given.libraries } : {}),
          ...(given.libraryNodes && Object.keys(given.libraryNodes).length ? { libraryNodes: given.libraryNodes } : {}),
          id,
          name: body.data.name,
          rev: 0,
        }
      : base;
    if (given && (!Array.isArray(doc.pages) || typeof doc.nodes !== "object")) throw new HttpError(400, "That isn't a board.");
    if (!given) {
      const defaults = await defaultLibrariesFor(pool, { ownerId: u.id });
      for (const pkg of defaults) {
        const ops = enableLibraryOps(doc, pkg);
        if (ops.length) doc = applyOps(doc, ops).board;
      }
    }
    await pool.query(
      `insert into boards (id, team_id, owner_id, name, rev, doc, created_by) values ($1, null, $2, $3, 0, $4, $2)`,
      [id, u.id, body.data.name, JSON.stringify(doc)],
    );
    return c.json({ id, ownerId: u.id, teamId: null, name: body.data.name, rev: 0 }, 201);
  });

  // Replace a board's snapshot document (used during local-to-online migration after board-scoped asset upload).
  app.put("/boards/:id/doc", async (c) => {
    const u = requireUser(c);
    const access = await accessForBoard(pool, u.id, c.req.param("id"));
    if (!access.canEdit) throw new HttpError(403, "Only editors can update this board.");
    const raw = await c.req.text();
    if (raw.length > BOARD_LIMIT) throw new HttpError(413, "That board is too big to bring in whole.");
    const parsed = z
      .object({
        name: z.string().trim().min(1).max(200).optional(),
        board: z.record(z.string(), z.unknown()),
      })
      .safeParse(JSON.parse(raw || "{}"));
    if (!parsed.success) throw new HttpError(400, "Invalid board document.");
    const given = parsed.data.board as Partial<Board>;
    if (!Array.isArray(given.pages) || typeof given.nodes !== "object" || !given.nodes) {
      throw new HttpError(400, "That isn't a board.");
    }
    const givenPages = given.pages;
    const givenNodes = given.nodes;
    const doReplace = async (roomCur: { doc: Board; rev: number; name: string } | null) => {
      const saved = roomCur ?? (await loadBoardDoc(pool, access.board.id));
      if (!saved) throw new HttpError(404, "There's no such board.");
      const nextRev = saved.rev + 1;
      const nextName = parsed.data.name || given.name || saved.name || access.board.name;
      const nextDoc: Board = {
        ...saved.doc,
        ...given,
        id: access.board.id,
        name: nextName,
        pages: givenPages,
        nodes: givenNodes,
        tokens: given.tokens ?? saved.doc.tokens ?? [],
        fonts: given.fonts ?? saved.doc.fonts ?? [],
        shaders: given.shaders ?? saved.doc.shaders ?? [],
        rev: nextRev,
        updatedAt: new Date().toISOString(),
      };
      await pool.query(`update boards set name = $2, rev = $3, doc = $4, updated_at = now() where id = $1`, [
        access.board.id,
        nextName,
        nextRev,
        JSON.stringify(nextDoc),
      ]);
      return { doc: nextDoc, rev: nextRev, reason: "The board was updated.", result: { id: access.board.id, name: nextName, rev: nextRev } };
    };
    const out = live?.now?.replaceBoard ? await live.now.replaceBoard(access.board.id, doReplace) : (await doReplace(null)).result;
    return c.json(out);
  });

  // Delete a team: only its owner. Its boards go with it (and their comments, versions and changes),
  // its members and invitations, its plan, and the files its boards used. It can't be undone.
  app.delete("/teams/:team", async (c) => {
    const u = requireUser(c);
    const team = c.req.param("team");
    const role = await member(u.id, team);
    if (role !== "owner") throw new HttpError(403, "Only the team's owner can delete it.");
    const boards = await pool.query<{ id: string }>(`select id from boards where team_id = $1`, [team]);
    for (const row of boards.rows) await live?.now?.closeBoard?.(row.id, "This team was deleted.");
    // The sign-in library deletes the team (and checks the owner may), and the database the rest.
    await auth.api.deleteOrganization({ body: { organizationId: team }, headers: c.req.raw.headers });
    const filesGone = await files.forget(team).catch((e) => {
      console.error("[teams] couldn't remove a deleted team's files:", (e as Error).message);
      return 0;
    });
    console.log(`[teams] ${u.id} deleted team ${team}: ${boards.rows.length} boards, ${filesGone} files`);
    return c.json({ ok: true, boards: boards.rows.map((r) => r.id), files: filesGone });
  });

  app.get("/teams/:team/boards", async (c) => {
    const u = requireUser(c);
    await member(u.id, c.req.param("team"));
    const r = await pool.query(
      `select b.id, b.name, b.rev, b.comment_rev as "commentRev", b.link_enabled as "linkEnabled", b.updated_at as "updatedAt",
              (l.board_id is not null) as "isLibrary", l.version as "libraryVersion", coalesce(l.is_default, false) as "libraryDefault"
       from boards b left join libraries l on l.board_id = b.id where b.team_id = $1 order by b.updated_at desc`,
      [c.req.param("team")],
    );
    return c.json({ boards: r.rows });
  });

  // A new team board: empty, or one brought from the Mac (its layers, pages and tokens as they are).
  app.post("/teams/:team/boards", async (c) => {
    const u = requireUser(c);
    const team = c.req.param("team");
    await member(u.id, team);
    // Once plans are enforced, a team needs Team to start boards (its boards stay there to look at).
    if (!(await teamPlanActive(pool, team))) throw new HttpError(402, "This team needs a Team plan to start boards.");
    const raw = await c.req.text();
    if (raw.length > BOARD_LIMIT) throw new HttpError(413, "That board is too big to bring in whole.");
    const body = NewBoard.safeParse(JSON.parse(raw || "{}"));
    if (!body.success) throw new HttpError(400, "A board needs a name.");
    const id = newId(12);
    const now = new Date().toISOString();
    const base = emptyBoard(id, body.data.name, now);
    const given = body.data.board as Partial<Board> | undefined;
    let doc: Board = given
      ? {
          ...base,
          pages: given.pages ?? base.pages,
          nodes: given.nodes ?? {},
          tokens: given.tokens ?? [],
          fonts: given.fonts ?? [],
          shaders: given.shaders ?? [],
          ...(given.library ? { library: given.library } : {}),
          ...(given.libraries?.length ? { libraries: given.libraries } : {}),
          ...(given.libraryNodes && Object.keys(given.libraryNodes).length ? { libraryNodes: given.libraryNodes } : {}),
          id,
          name: body.data.name,
          rev: 0,
        }
      : base;
    if (given && (!Array.isArray(doc.pages) || typeof doc.nodes !== "object")) throw new HttpError(400, "That isn't a board.");
    if (!given) {
      const defaults = await defaultLibrariesFor(pool, { teamId: team });
      for (const pkg of defaults) {
        const ops = enableLibraryOps(doc, pkg);
        if (ops.length) doc = applyOps(doc, ops).board;
      }
    }
    await pool.query(
      `insert into boards (id, team_id, owner_id, name, rev, doc, created_by) values ($1, $2, $3, $4, 0, $5, $3)`,
      [id, team, u.id, body.data.name, JSON.stringify(doc)],
    );
    return c.json({ id, teamId: team, ownerId: u.id, name: body.data.name, rev: 0 }, 201);
  });

  // Read a board (works signed-in OR anonymously when link_enabled = true).
  app.get("/boards/:id", async (c) => {
    const user = c.get("session")?.user ?? null;
    const access = await accessForBoard(pool, user?.id ?? null, c.req.param("id"));
    const b = access.board;
    const [teamRes, ownerRes, lodsRes, pubRes] = await Promise.all([
      b.team_id ? pool.query(`select name from organization where id = $1 limit 1`, [b.team_id]) : Promise.resolve({ rows: [] }),
      b.owner_id ? pool.query(`select name, email, image from "user" where id = $1 limit 1`, [b.owner_id]) : Promise.resolve({ rows: [] }),
      pool.query(`select artboard_id as "artboardId", tier, rev from board_lods where board_id = $1`, [b.id]),
      pool.query(`select count(*)::int as n from board_versions where board_id = $1 and published = true`, [b.id]),
    ]);
    const cur = await latestOf(b);
    return c.json({
      id: b.id,
      teamId: b.team_id,
      teamName: teamRes.rows[0]?.name ?? null,
      ownerId: b.owner_id,
      ownerName: ownerRes.rows[0]?.name || ownerRes.rows[0]?.email || null,
      ownerImage: ownerRes.rows[0]?.image ?? null,
      name: cur.name,
      rev: cur.rev,
      commentRev: b.comment_rev,
      role: access.role,
      access: serializeAccess(access),
      share: access.share,
      publishedVersionCount: pubRes.rows[0]?.n ?? 0,
      lods: lodsRes.rows,
      viewer: user ? { id: user.id, name: user.name, email: user.email, image: user.image ?? null } : null,
      doc: cur.doc,
    });
  });

  // Update per-board share settings (default-closed; Pro/Team enforced server-side for comments/inspect/export).
  app.patch("/boards/:id/share", async (c) => {
    const u = requireUser(c);
    const access = await accessForBoard(pool, u.id, c.req.param("id"));
    if (!access.canManageShare) throw new HttpError(403, "Only the board owner or team members can change share settings.");
    const parsed = SharePatch.safeParse(await c.req.json().catch(() => ({})));
    if (!parsed.success) throw new HttpError(400, "Invalid share settings.");
    const patch = parsed.data;
    const ownerPaid = await boardOwnerHasPaid(pool, access.board);
    if (!ownerPaid && (patch.allowComments === true || patch.allowInspect === true || patch.allowExport === true)) {
      throw new HttpError(403, "Upgrade to Pro to enable comments, inspect, or export on shared links.");
    }
    const nextLink = patch.linkEnabled ?? access.board.link_enabled;
    const nextComments = ownerPaid ? (patch.allowComments ?? access.board.allow_comments) : false;
    const nextInspect = ownerPaid ? (patch.allowInspect ?? access.board.allow_inspect) : false;
    const nextExport = ownerPaid ? (patch.allowExport ?? access.board.allow_export) : false;
    await pool.query(
      `update boards set link_enabled = $2, allow_comments = $3, allow_inspect = $4, allow_export = $5, updated_at = now() where id = $1`,
      [access.board.id, nextLink, nextComments, nextInspect, nextExport],
    );
    return c.json({
      id: access.board.id,
      share: shareSettingsOf(
        { link_enabled: nextLink, allow_comments: nextComments, allow_inspect: nextInspect, allow_export: nextExport },
        ownerPaid,
      ),
    });
  });

  // People on this board (for @human mentions in comments): owner, team members, collaborators, and commenters.
  app.get("/boards/:id/people", async (c) => {
    const u = requireUser(c);
    const access = await accessForBoard(pool, u.id, c.req.param("id"));
    const b = access.board;
    const seen = new Map<string, { id: string; name: string; email: string; image?: string | null; role: string }>();
    const add = (row: any, role: string) => {
      if (!row?.id || seen.has(row.id)) return;
      seen.set(row.id, { id: row.id, name: row.name || row.email || "Member", email: row.email || "", image: row.image ?? null, role });
    };
    if (b.team_id) {
      const members = await pool.query(
        `select u.id, u.name, u.email, u.image, m.role from member m join "user" u on u.id = m."userId" where m."organizationId" = $1 order by u.name asc`,
        [b.team_id],
      );
      for (const r of members.rows) add(r, r.role || "member");
    } else {
      if (b.owner_id) {
        const ow = await pool.query(`select id, name, email, image from "user" where id = $1 limit 1`, [b.owner_id]);
        if (ow.rows[0]) add(ow.rows[0], "owner");
      }
      const collabs = await pool.query(
        `select u.id, u.name, u.email, u.image, bc.role from board_collaborators bc join "user" u on u.id = bc.user_id where bc.board_id = $1 order by u.name asc`,
        [b.id],
      );
      for (const r of collabs.rows) add(r, r.role || "editor");
    }
    const commenters = await pool.query(
      `select distinct u.id, u.name, u.email, u.image
       from board_comment_messages m join "user" u on u.id = m.author_user_id
       where m.board_id = $1 and m.author_kind = 'user'`,
      [b.id],
    );
    for (const r of commenters.rows) add(r, "commenter");
    return c.json({ people: [...seen.values()] });
  });

  // Per-board collaborators on Personal boards (Pro-to-Pro co-editing without double-billing).
  app.get("/boards/:id/collaborators", async (c) => {
    const u = requireUser(c);
    const access = await accessForBoard(pool, u.id, c.req.param("id"));
    if (!access.canEdit) throw new HttpError(403, "Only board editors can view collaborators.");
    const [collabs, invites] = await Promise.all([
      pool.query(
        `select bc.user_id as "userId", bc.role, bc.created_at as "createdAt", u.name, u.email, u.image, coalesce(up.plan, 'free') as plan
         from board_collaborators bc
         join "user" u on u.id = bc.user_id
         left join user_plans up on up.user_id = bc.user_id
         where bc.board_id = $1
         order by bc.created_at asc`,
        [access.board.id],
      ),
      pool.query(
        `select id, email, role, created_at as "createdAt" from board_collaborator_invites where board_id = $1 order by created_at asc`,
        [access.board.id],
      ),
    ]);
    const members = await Promise.all(
      collabs.rows.map(async (r) => ({
        userId: r.userId,
        role: r.role,
        createdAt: r.createdAt,
        hasPaidAccess: await hasPaidAccess(pool, r.userId),
        user: { id: r.userId, name: r.name, email: r.email, image: r.image },
      })),
    );
    return c.json({ collaborators: members, invitations: invites.rows });
  });

  app.post("/boards/:id/collaborators", async (c) => {
    const u = requireUser(c);
    const access = await accessForBoard(pool, u.id, c.req.param("id"));
    if (access.board.team_id) throw new HttpError(400, "Invite people through the team for team boards.");
    if (!access.canAdmin) throw new HttpError(403, "Only the board owner can invite collaborators.");
    if (!access.ownerHasPro) throw new HttpError(403, "Upgrade to Pro to invite co-editors to a personal board.");
    const parsed = InviteCollaborator.safeParse(await c.req.json().catch(() => ({})));
    if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message || "Invalid email.");
    const email = parsed.data.email.toLowerCase();
    if (email === u.email.toLowerCase()) throw new HttpError(400, "You already own this board.");

    const existingUser = (await pool.query(`select id, name, email, image from "user" where lower(email) = $1 limit 1`, [email])).rows[0];
    if (existingUser) {
      await pool.query(
        `insert into board_collaborators (board_id, user_id, role, invited_by) values ($1, $2, 'editor', $3)
         on conflict (board_id, user_id) do update set role = 'editor'`,
        [access.board.id, existingUser.id, u.id],
      );
      const canEditNow = await hasPaidAccess(pool, existingUser.id);
      return c.json(
        {
          status: "added",
          canEditNow,
          collaborator: { userId: existingUser.id, role: "editor", hasPaidAccess: canEditNow, user: existingUser },
        },
        201,
      );
    }
    const inviteId = newId(12);
    await pool.query(
      `insert into board_collaborator_invites (id, board_id, email, role, invited_by) values ($1, $2, $3, 'editor', $4)
       on conflict (board_id, email) do nothing`,
      [inviteId, access.board.id, email, u.id],
    );
    return c.json({ status: "invited", invitation: { id: inviteId, email, role: "editor" } }, 201);
  });

  app.delete("/boards/:id/collaborators/:target", async (c) => {
    const u = requireUser(c);
    const access = await accessForBoard(pool, u.id, c.req.param("id"));
    const target = c.req.param("target");
    if (!access.canAdmin && target !== u.id) throw new HttpError(403, "Only the board owner can remove collaborators.");
    await pool.query(`delete from board_collaborators where board_id = $1 and user_id = $2`, [access.board.id, target]);
    await pool.query(`delete from board_collaborator_invites where board_id = $1 and id = $2`, [access.board.id, target]);
    return c.json({ removed: target });
  });

  // The changes after a revision, to catch up (or 410 when too far behind: open the board whole).
  app.get("/boards/:id/changes", async (c) => {
    const u = requireUser(c);
    const access = await accessForBoard(pool, u.id, c.req.param("id"));
    const board = access.board;
    const since = Number(c.req.query("since") ?? NaN);
    if (!Number.isInteger(since) || since < 0 || since > board.rev) throw new HttpError(400, "since must be a revision of this board.");
    const r = await pool.query(`select rev, ops, by_user as "by", by_agent as agent from board_changes where board_id = $1 and rev > $2 order by rev`, [board.id, since]);
    if (r.rows.length && r.rows[0].rev !== since + 1) return c.json({ error: "Too far behind: open the board whole." }, 410);
    return c.json({ rev: board.rev, changes: r.rows });
  });

  app.patch("/boards/:id", async (c) => {
    const u = requireUser(c);
    const access = await accessForBoard(pool, u.id, c.req.param("id"));
    if (!access.canEdit) throw new HttpError(403, "Only editors can rename this board.");
    const name = z.object({ name: z.string().trim().min(1).max(200) }).safeParse(await c.req.json().catch(() => ({})));
    if (!name.success) throw new HttpError(400, "A board needs a name.");
    await pool.query(`update boards set name = $2, doc = jsonb_set(doc, '{name}', to_jsonb($2::text)), updated_at = now() where id = $1`, [access.board.id, name.data.name]);
    await live?.now?.renameBoard?.(access.board.id, name.data.name);
    return c.json({ id: access.board.id, name: name.data.name });
  });

  // Deleting a board: personal owner, or on team boards its team's owners/admins or whoever made it.
  app.delete("/boards/:id", async (c) => {
    const u = requireUser(c);
    const access = await accessForBoard(pool, u.id, c.req.param("id"));
    const b = access.board;
    if (b.team_id) {
      if (access.role !== "owner" && access.role !== "admin" && b.created_by !== u.id) {
        throw new HttpError(403, "Only the team's owners and admins, or whoever made it, can delete a board.");
      }
    } else if (b.owner_id !== u.id) {
      throw new HttpError(403, "Only the board owner can delete this board.");
    }
    await live?.now?.closeBoard?.(b.id, "This board was deleted.");
    await pool.query(`delete from boards where id = $1`, [b.id]);
    return c.json({ deleted: b.id });
  });

  // Board-scoped asset upload & download (works for Personal boards, Team boards, AND shared-link viewers).
  app.post("/boards/:id/assets", async (c) => {
    const u = requireUser(c);
    const access = await accessForBoard(pool, u.id, c.req.param("id"));
    if (!access.canEdit) throw new HttpError(403, "Only editors can upload assets to this board.");
    const mime = (c.req.header("content-type") ?? "").split(";")[0].trim().toLowerCase();
    if (!ASSET_TYPES.test(mime)) throw new HttpError(415, "That kind of file can't be kept on a board.");
    const bytes = Buffer.from(await c.req.arrayBuffer());
    if (!bytes.length) throw new HttpError(400, "That file is empty.");
    if (bytes.length > ASSET_LIMIT) throw new HttpError(413, "That file is larger than 25 MB.");
    const hash = createHash("sha1").update(bytes).digest("hex");
    await files.keep(assetScopeForBoard(access.board), hash, mime, bytes);
    return c.json({ hash, url: `/api/boards/${access.board.id}/assets/${hash}`, size: bytes.length }, 201);
  });

  app.get("/boards/:id/assets/:hash", async (c) => {
    const user = c.get("session")?.user ?? null;
    const access = await accessForBoard(pool, user?.id ?? null, c.req.param("id"));
    const hash = c.req.param("hash");
    if (!/^[a-f0-9]{16,64}$/i.test(hash)) throw new HttpError(400, "Invalid asset hash.");
    // Prevent non-editors from probing hashes from unrelated boards under the same owner/team scope.
    if (!access.canEdit) {
      const referenced = (await mentionsOf(access.board)).has(hash);
      if (!referenced) {
        let inPublished = false;
        if (access.canSeePublishedVersions) {
          const pv = await pool.query(`select 1 from board_versions where board_id = $1 and published = true and doc::text like $2 limit 1`, [access.board.id, `%${hash}%`]);
          inPublished = pv.rows.length > 0;
        }
        if (!inPublished) throw new HttpError(404, "There's no such file.");
      }
    }
    const file = await files.send(assetScopeForBoard(access.board), hash, c.req.header("range"));
    if (!file) throw new HttpError(404, "There's no such file.");
    return file;
  });

  // Legacy team-scoped asset endpoints (kept for backwards compatibility with existing boards/clients).
  app.post("/teams/:team/assets", async (c) => {
    const u = requireUser(c);
    const team = c.req.param("team");
    await member(u.id, team);
    const mime = (c.req.header("content-type") ?? "").split(";")[0].trim().toLowerCase();
    if (!ASSET_TYPES.test(mime)) throw new HttpError(415, "That kind of file can't be kept on a board.");
    const bytes = Buffer.from(await c.req.arrayBuffer());
    if (!bytes.length) throw new HttpError(400, "That file is empty.");
    if (bytes.length > ASSET_LIMIT) throw new HttpError(413, "That file is larger than 25 MB.");
    const hash = createHash("sha1").update(bytes).digest("hex");
    await files.keep(team, hash, mime, bytes);
    return c.json({ hash, url: `/api/assets/${team}/${hash}`, size: bytes.length }, 201);
  });

  app.get("/assets/:team/:hash", async (c) => {
    const u = requireUser(c);
    const team = c.req.param("team");
    await member(u.id, team);
    const file = await files.send(team, c.req.param("hash"), c.req.header("range"));
    if (!file) throw new HttpError(404, "There's no such file.");
    return file;
  });

  // Uploaded WebP LOD bitmaps so browser viewers get 60fps zoomed-out rendering on large boards.
  app.put("/boards/:id/lods/:artboardId/:tier", async (c) => {
    const u = requireUser(c);
    const access = await accessForBoard(pool, u.id, c.req.param("id"));
    if (!access.canEdit) throw new HttpError(403, "Only editors can upload LOD snapshots.");
    const artboardId = c.req.param("artboardId");
    const tier = c.req.param("tier");
    if (!/^[a-z0-9_-]{1,64}$/i.test(artboardId) || !/^(256|768|low|high)$/.test(tier)) {
      throw new HttpError(400, "Invalid LOD parameters.");
    }
    const mime = (c.req.header("content-type") ?? "image/webp").split(";")[0].trim().toLowerCase();
    if (!/^image\/(webp|png|jpeg)$/.test(mime)) throw new HttpError(415, "LOD snapshots must be WebP, PNG, or JPEG.");
    const bytes = Buffer.from(await c.req.arrayBuffer());
    if (!bytes.length || bytes.length > LOD_LIMIT) throw new HttpError(413, "Invalid LOD snapshot size.");
    const rev = Number(c.req.query("rev") ?? access.board.rev) || access.board.rev;
    await pool.query(
      `insert into board_lods (board_id, artboard_id, tier, rev, mime, bytes, updated_at)
       values ($1, $2, $3, $4, $5, $6, now())
       on conflict (board_id, artboard_id, tier) do update
       set rev = excluded.rev, mime = excluded.mime, bytes = excluded.bytes, updated_at = now()`,
      [access.board.id, artboardId, tier, rev, mime, bytes],
    );
    return c.json({ ok: true, rev, size: bytes.length });
  });

  app.get("/boards/:id/lods", async (c) => {
    const user = c.get("session")?.user ?? null;
    const access = await accessForBoard(pool, user?.id ?? null, c.req.param("id"));
    const r = await pool.query(`select artboard_id as "artboardId", tier, rev from board_lods where board_id = $1`, [access.board.id]);
    return c.json({ lods: r.rows });
  });

  app.get("/boards/:id/lods/:artboardId/:tier", async (c) => {
    const user = c.get("session")?.user ?? null;
    const access = await accessForBoard(pool, user?.id ?? null, c.req.param("id"));
    const r = await pool.query(
      `select mime, bytes, rev from board_lods where board_id = $1 and artboard_id = $2 and tier = $3`,
      [access.board.id, c.req.param("artboardId"), c.req.param("tier")],
    );
    if (!r.rows[0]) throw new HttpError(404, "No LOD snapshot yet.");
    return new Response(r.rows[0].bytes, {
      headers: {
        "Content-Type": r.rows[0].mime,
        "Cache-Control": "private, max-age=300",
        "X-Board-Rev": String(r.rows[0].rev),
      },
    });
  });

  // Version history: editors see all versions; signed-in non-editor viewers see ONLY published versions (Pro/Team);
  // anonymous visitors cannot view version history.
  app.get("/boards/:id/versions", async (c) => {
    const u = requireUser(c);
    const access = await accessForBoard(pool, u.id, c.req.param("id"));
    if (!access.canSeeAllVersions && !access.canSeePublishedVersions) {
      throw new HttpError(403, "Version history isn't available on this board.");
    }
    const sql = access.canSeeAllVersions
      ? `select id, rev, kind, label, note, by_name as "by", by_agent as "agent", published, created_at as "createdAt"
         from board_versions where board_id = $1 order by created_at desc limit 120`
      : `select id, rev, kind, label, note, by_name as "by", by_agent as "agent", published, created_at as "createdAt"
         from board_versions where board_id = $1 and published = true order by created_at desc limit 120`;
    const r = await pool.query(sql, [access.board.id]);
    return c.json({ versions: r.rows, currentRev: latestRev(access.board) });
  });

  app.post("/boards/:id/versions", async (c) => {
    const u = requireUser(c);
    const access = await accessForBoard(pool, u.id, c.req.param("id"));
    if (!access.canEdit) throw new HttpError(403, "Only editors can save versions.");
    const body = z
      .object({
        kind: z.enum(["manual", "auto", "agent"]).optional(),
        label: z.string().trim().max(160).optional(),
        note: z.string().trim().max(1000).optional(),
        agent: z.string().max(40).optional(),
        published: z.boolean().optional(),
      })
      .safeParse(await c.req.json().catch(() => ({})));
    if (!body.success) throw new HttpError(400, "Invalid version metadata.");
    if (body.data.published && !access.ownerHasPro) {
      throw new HttpError(403, "Publishing version milestones requires a Pro or Team plan.");
    }
    const vid = newId(12);
    const kind = body.data.kind ?? "manual";
    const published = Boolean(body.data.published && access.ownerHasPro);
    const cur = await latestOf(access.board);
    const r = await pool.query(
      `insert into board_versions (id, board_id, rev, kind, label, note, by_user, by_name, by_agent, published, doc)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       returning id, rev, kind, label, note, by_name as "by", by_agent as "agent", published, created_at as "createdAt"`,
      [vid, access.board.id, cur.rev, kind, body.data.label || null, body.data.note || null, u.id, u.name || u.email, body.data.agent || null, published, JSON.stringify(cur.doc)],
    );
    return c.json({ entry: r.rows[0] }, 201);
  });

  app.get("/boards/:id/versions/:vid", async (c) => {
    const u = requireUser(c);
    const access = await accessForBoard(pool, u.id, c.req.param("id"));
    if (!access.canSeeAllVersions && !access.canSeePublishedVersions) {
      throw new HttpError(403, "Version history isn't available on this board.");
    }
    const r = await pool.query(
      `select id, rev, kind, label, note, by_name as "by", by_agent as "agent", published, created_at as "createdAt", doc
       from board_versions where board_id = $1 and id = $2`,
      [access.board.id, c.req.param("vid")],
    );
    if (!r.rows[0]) throw new HttpError(404, "That version doesn't exist.");
    if (!access.canSeeAllVersions && !r.rows[0].published) throw new HttpError(404, "That version doesn't exist.");
    const { doc, ...entry } = r.rows[0];
    return c.json({ entry, board: doc });
  });

  app.patch("/boards/:id/versions/:vid", async (c) => {
    const u = requireUser(c);
    const access = await accessForBoard(pool, u.id, c.req.param("id"));
    if (!access.canEdit) throw new HttpError(403, "Only editors can update versions.");
    const body = z
      .object({
        label: z.string().trim().max(160).optional(),
        note: z.string().trim().max(1000).optional(),
        published: z.boolean().optional(),
      })
      .safeParse(await c.req.json().catch(() => ({})));
    if (!body.success) throw new HttpError(400, "Invalid version update.");
    if (body.data.published === true && !access.ownerHasPro) {
      throw new HttpError(403, "Publishing version milestones requires a Pro or Team plan.");
    }
    const r = await pool.query(
      `update board_versions
       set label = coalesce($3, label),
           note = coalesce($4, note),
           published = coalesce($5, published),
           kind = case when kind = 'auto' then 'manual' else kind end
       where board_id = $1 and id = $2
       returning id, rev, kind, label, note, by_name as "by", by_agent as "agent", published, created_at as "createdAt"`,
      [access.board.id, c.req.param("vid"), body.data.label ?? null, body.data.note ?? null, body.data.published ?? null],
    );
    if (!r.rows[0]) throw new HttpError(404, "That version doesn't exist.");
    return c.json({ entry: r.rows[0] });
  });

  app.delete("/boards/:id/versions/:vid", async (c) => {
    const u = requireUser(c);
    const access = await accessForBoard(pool, u.id, c.req.param("id"));
    if (!access.canEdit) throw new HttpError(403, "Only editors can delete versions.");
    const r = await pool.query(`delete from board_versions where board_id = $1 and id = $2 returning id`, [access.board.id, c.req.param("vid")]);
    if (!r.rows[0]) throw new HttpError(404, "That version doesn't exist.");
    return c.json({ deleted: r.rows[0].id });
  });

  app.post("/boards/:id/versions/:vid/restore", async (c) => {
    const u = requireUser(c);
    const access = await accessForBoard(pool, u.id, c.req.param("id"));
    if (!access.canEdit) throw new HttpError(403, "Only editors can restore versions.");
    const board = access.board;
    const vr = await pool.query(`select id, label, rev, doc from board_versions where board_id = $1 and id = $2`, [board.id, c.req.param("vid")]);
    if (!vr.rows[0]) throw new HttpError(404, "That version doesn't exist.");
    const snap = vr.rows[0].doc as Board;
    const doRestore = async (roomCur: { doc: Board; rev: number; name: string } | null) => {
      const saved = roomCur ?? (await latestOf(board));
      const backupId = newId(12);
      await pool.query(
        `insert into board_versions (id, board_id, rev, kind, label, by_user, by_name, doc) values ($1, $2, $3, 'restore', $4, $5, $6, $7)`,
        [backupId, board.id, saved.rev, `Before restoring ${vr.rows[0].label || `v${vr.rows[0].rev}`}`, u.id, u.name || u.email, JSON.stringify(saved.doc)],
      );
      const nextRev = saved.rev + 1;
      const nextDoc: Board = { ...saved.doc, pages: snap.pages, nodes: snap.nodes, tokens: snap.tokens ?? [], fonts: snap.fonts, shaders: snap.shaders, rev: nextRev, updatedAt: new Date().toISOString() };
      await pool.query(`update boards set rev = $2, doc = $3, updated_at = now() where id = $1`, [board.id, nextRev, JSON.stringify(nextDoc)]);
      return { doc: nextDoc, rev: nextRev, reason: "A version was restored.", result: { board: nextDoc, rev: nextRev } };
    };
    const out = live?.now?.replaceBoard ? await live.now.replaceBoard(board.id, doRestore) : (await doRestore(null)).result;
    return c.json(out);
  });

  return app;
}
