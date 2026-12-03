/**
 * Human-first synced comments on boards: stored in Postgres, broadcast live over WebSockets,
 * and bundled into Resend email digests for offline board owners and thread participants.
 *
 * Rules:
 *   - Reading comments: allowed for editors, and on Pro/Team boards when allow_comments is on.
 *   - Creating / replying: signed-in users with canComment only (Free boards cannot enable external comments).
 *   - Resolving / reopening: board editors (owner, team members, Pro co-editors) OR the thread's author.
 *   - Editing / deleting a message: author only (or board editor for deletion).
 *   - Agent replies: only board editors can submit replies tagged with an agent identity (their own local agent).
 */
import { Hono, type Context } from "hono";
import type pg from "pg";
import { z } from "zod";
import type { Auth } from "./auth.js";
import { APP_NAME } from "./auth.js";
import type { Config } from "./config.js";
import { AccessError, accessForBoard } from "./entitlements.js";
import { letter, mailer } from "./mail.js";
import { measure, traced } from "./telemetry.js";
import { newId } from "./shared/core.js";
import { HttpError, sessionOf, type Session } from "./boards.js";

export interface SyncedCommentAnchor {
  page: string;
  artboard: string;
  layer?: string;
  rect?: { x: number; y: number; width: number; height: number };
  layers?: string[];
  at?: { x: number; y: number };
  names: Record<string, string>;
}

export interface SyncedCommentMessage {
  id: string;
  by: string;
  authorKind: "user" | "agent";
  authorUserId?: string | null;
  authorName: string;
  authorEmail?: string | null;
  authorImage?: string | null;
  agentKey?: string | null;
  agentKind?: string | null;
  mentions?: string[];
  text: string;
  createdAt: string;
  updatedAt?: string | null;
}

export interface SyncedCommentThread {
  id: string;
  boardId: string;
  anchor: SyncedCommentAnchor;
  createdBy?: string | null;
  createdByName: string;
  createdByEmail?: string | null;
  createdByImage?: string | null;
  messages: SyncedCommentMessage[];
  resolved?: { at: string; by: string; byName?: string | null };
  createdAt: string;
  updatedAt: string;
}

export interface CommentsLiveBridge {
  broadcastComments(boardId: string, event: Record<string, unknown>): void;
  activeUserIds(boardId: string): Set<string>;
}

const AnchorSchema = z.object({
  page: z.string().min(1).max(120),
  artboard: z.string().min(1).max(120),
  layer: z.string().max(120).optional(),
  rect: z
    .object({
      x: z.number().finite(),
      y: z.number().finite(),
      width: z.number().finite().positive(),
      height: z.number().finite().positive(),
    })
    .optional(),
  layers: z.array(z.string().max(120)).max(200).optional(),
  at: z.object({ x: z.number().finite(), y: z.number().finite() }).optional(),
  names: z.record(z.string(), z.string().max(200)).default({}),
});

const AgentIdentitySchema = z
  .object({
    key: z.string().trim().min(1).max(120),
    name: z.string().trim().min(1).max(120),
    kind: z.string().trim().min(1).max(60).optional(),
  })
  .optional();

const CreateThreadSchema = z.object({
  id: z.string().trim().min(4).max(64).optional(),
  anchor: AnchorSchema,
  text: z.string().trim().min(1, "Write a comment first.").max(8000),
  mentions: z.array(z.string().trim().min(1).max(120)).max(50).optional(),
  agent: AgentIdentitySchema,
});

const ReplySchema = z.object({
  id: z.string().trim().min(4).max(64).optional(),
  text: z.string().trim().min(1, "Write a reply first.").max(8000),
  mentions: z.array(z.string().trim().min(1).max(120)).max(50).optional(),
  agent: AgentIdentitySchema,
});

const ResolveSchema = z.object({
  resolved: z.boolean(),
});

const EditMessageSchema = z.object({
  text: z.string().trim().min(1, "Comment text can't be empty.").max(8000),
});

function rowToMessage(r: any): SyncedCommentMessage {
  const isAgent = r.author_kind === "agent";
  const mentions = Array.isArray(r.mentions) ? r.mentions.filter((x: unknown): x is string => typeof x === "string" && x.length > 0) : [];
  return {
    id: r.id,
    by: isAgent ? r.agent_key || "agent" : r.author_user_id || "person",
    authorKind: isAgent ? "agent" : "user",
    authorUserId: r.author_user_id ?? null,
    authorName: r.author_name || (isAgent ? "Agent" : "Member"),
    authorEmail: r.author_email ?? null,
    authorImage: r.author_image ?? null,
    agentKey: r.agent_key ?? null,
    agentKind: r.agent_kind ?? null,
    ...(mentions.length ? { mentions } : {}),
    text: r.text,
    createdAt: new Date(r.created_at).toISOString(),
    updatedAt: r.updated_at ? new Date(r.updated_at).toISOString() : null,
  };
}

export async function loadBoardComments(pool: pg.Pool, boardId: string): Promise<{ rev: number; threads: SyncedCommentThread[] }> {
  const [bRes, tRes, mRes] = await Promise.all([
    pool.query(`select comment_rev from boards where id = $1`, [boardId]),
    pool.query(
      `select id, board_id, anchor, created_by, created_by_name, created_by_email, created_by_image, resolved_at, resolved_by, resolved_by_name, created_at, updated_at
       from board_comments where board_id = $1 order by created_at asc`,
      [boardId],
    ),
    pool.query(
      `select id, thread_id, author_kind, author_user_id, author_name, author_email, author_image, agent_key, agent_kind, mentions, text, created_at, updated_at
       from board_comment_messages where board_id = $1 order by created_at asc`,
      [boardId],
    ),
  ]);
  const byThread = new Map<string, SyncedCommentMessage[]>();
  for (const row of mRes.rows) {
    const list = byThread.get(row.thread_id) ?? [];
    list.push(rowToMessage(row));
    byThread.set(row.thread_id, list);
  }
  const threads: SyncedCommentThread[] = tRes.rows.map((r) => ({
    id: r.id,
    boardId: r.board_id,
    anchor: r.anchor,
    createdBy: r.created_by ?? null,
    createdByName: r.created_by_name || "Member",
    createdByEmail: r.created_by_email ?? null,
    createdByImage: r.created_by_image ?? null,
    messages: byThread.get(r.id) ?? [],
    ...(r.resolved_at
      ? {
          resolved: {
            at: new Date(r.resolved_at).toISOString(),
            by: r.resolved_by || "person",
            byName: r.resolved_by_name ?? null,
          },
        }
      : {}),
    createdAt: new Date(r.created_at).toISOString(),
    updatedAt: new Date(r.updated_at).toISOString(),
  }));
  return { rev: Number(bRes.rows[0]?.comment_rev ?? 0), threads };
}

async function loadThread(pool: pg.Pool, boardId: string, threadId: string): Promise<SyncedCommentThread | null> {
  const tRes = await pool.query(
    `select id, board_id, anchor, created_by, created_by_name, created_by_email, created_by_image, resolved_at, resolved_by, resolved_by_name, created_at, updated_at
     from board_comments where board_id = $1 and id = $2`,
    [boardId, threadId],
  );
  const r = tRes.rows[0];
  if (!r) return null;
  const mRes = await pool.query(
    `select id, thread_id, author_kind, author_user_id, author_name, author_email, author_image, agent_key, agent_kind, mentions, text, created_at, updated_at
     from board_comment_messages where thread_id = $1 order by created_at asc`,
    [threadId],
  );
  return {
    id: r.id,
    boardId: r.board_id,
    anchor: r.anchor,
    createdBy: r.created_by ?? null,
    createdByName: r.created_by_name || "Member",
    createdByEmail: r.created_by_email ?? null,
    createdByImage: r.created_by_image ?? null,
    messages: mRes.rows.map(rowToMessage),
    ...(r.resolved_at
      ? {
          resolved: {
            at: new Date(r.resolved_at).toISOString(),
            by: r.resolved_by || "person",
            byName: r.resolved_by_name ?? null,
          },
        }
      : {}),
    createdAt: new Date(r.created_at).toISOString(),
    updatedAt: new Date(r.updated_at).toISOString(),
  };
}

async function bumpCommentRev(pool: pg.Pool, boardId: string): Promise<number> {
  const r = await pool.query(`update boards set comment_rev = comment_rev + 1, updated_at = now() where id = $1 returning comment_rev`, [boardId]);
  return Number(r.rows[0]?.comment_rev ?? 0);
}

interface DigestItem {
  authorName: string;
  text: string;
  isReply: boolean;
  mentioned?: boolean;
}

interface DigestBucket {
  boardId: string;
  boardName: string;
  recipientId: string;
  items: DigestItem[];
  timer?: NodeJS.Timeout;
}

export function commentRoutes(auth: Auth, pool: pg.Pool, config: Config, liveRef: { now?: CommentsLiveBridge }) {
  const app = new Hono<{ Variables: { session: Session | null } }>();
  const sendMail = mailer(config);
  const digestMs = Math.max(20, Number(process.env.COMMENT_DIGEST_MS ?? 45_000));
  const digests = new Map<string, DigestBucket>();

  const flushBucket = (key: string) => traced("comment digest", {}, () => sendDigest(key));
  const sendDigest = async (key: string) => {
    const bucket = digests.get(key);
    if (!bucket) return;
    digests.delete(key);
    if (bucket.timer) clearTimeout(bucket.timer);
    if (!bucket.items.length) return;
    try {
      // Skip emailing if the recipient opened the board before the digest window elapsed.
      if (liveRef.now?.activeUserIds(bucket.boardId).has(bucket.recipientId)) return;
      const uRes = await pool.query(`select email, name from "user" where id = $1 limit 1`, [bucket.recipientId]);
      const email = uRes.rows[0]?.email;
      if (!email) return;
      const count = bucket.items.length;
      const firstAuthor = bucket.items[0].authorName;
      const anyMention = bucket.items.some((i) => i.mentioned);
      const uniqueAuthors = [...new Set(bucket.items.map((i) => i.authorName))];
      const who = uniqueAuthors.length === 1 ? firstAuthor : `${uniqueAuthors[0]} and ${uniqueAuthors.length - 1} other${uniqueAuthors.length > 2 ? "s" : ""}`;
      const subject =
        anyMention && count === 1
          ? `${firstAuthor} mentioned you on ${bucket.boardName}`
          : anyMention
            ? `${who} mentioned you in ${count} comments on ${bucket.boardName}`
            : count === 1
              ? `${firstAuthor} ${bucket.items[0].isReply ? "replied" : "commented"} on ${bucket.boardName}`
              : `${who} left ${count} comments on ${bucket.boardName}`;
      const previewLines = bucket.items.slice(0, 5).map((i) => {
        const body = i.text.replace(/\s+/g, " ").trim();
        const clipped = body.length > 140 ? `${body.slice(0, 139)}…` : body;
        return `${i.authorName}: “${clipped}”`;
      });
      if (count > 5) previewLines.push(`…and ${count - 5} more.`);
      const url = `${config.baseUrl}/b/${encodeURIComponent(bucket.boardId)}`;
      await sendMail({
        kind: "digest",
        to: email,
        subject,
        ...letter({
          heading: anyMention ? `You were mentioned on ${bucket.boardName}` : count === 1 ? `New comment on ${bucket.boardName}` : `${count} new comments on ${bucket.boardName}`,
          lines: previewLines,
          button: { label: "Open board", url },
        }),
      });
    } catch (e) {
      console.error("[comments] digest mail failed:", (e as Error).message);
    }
  };

  async function queueDigest(opts: {
    boardId: string;
    boardName: string;
    ownerId: string | null;
    teamId: string | null;
    threadId: string;
    actorUserId: string;
    authorName: string;
    text: string;
    isReply: boolean;
    mentions?: string[];
  }) {
    const active = liveRef.now?.activeUserIds(opts.boardId) ?? new Set<string>();
    const mentionedSet = new Set(opts.mentions ?? []);
    const recipients = new Set<string>(mentionedSet);
    if (opts.ownerId) recipients.add(opts.ownerId);
    const partRes = await pool.query(`select distinct author_user_id from board_comment_messages where thread_id = $1 and author_user_id is not null`, [opts.threadId]);
    for (const row of partRes.rows) if (row.author_user_id) recipients.add(row.author_user_id);
    if (opts.teamId) {
      const teamRes = await pool.query(`select "userId" from member where "organizationId" = $1`, [opts.teamId]);
      for (const row of teamRes.rows) if (row.userId) recipients.add(row.userId);
    }
    recipients.delete(opts.actorUserId);
    for (const rid of recipients) {
      if (active.has(rid)) continue;
      const key = `${opts.boardId}:${rid}`;
      let bucket = digests.get(key);
      if (!bucket) {
        bucket = { boardId: opts.boardId, boardName: opts.boardName, recipientId: rid, items: [] };
        digests.set(key, bucket);
      }
      bucket.items.push({ authorName: opts.authorName, text: opts.text, isReply: opts.isReply, mentioned: mentionedSet.has(rid) });
      if (!bucket.timer) {
        bucket.timer = setTimeout(() => void flushBucket(key), digestMs);
        bucket.timer.unref?.();
      }
    }
  }

  app.use("/:id/comments", async (c, next) => {
    const s = await sessionOf(auth, c.req.raw.headers);
    c.set("session", s);
    await next();
  });
  app.use("/:id/comments/*", async (c, next) => {
    const s = await sessionOf(auth, c.req.raw.headers);
    c.set("session", s);
    await next();
  });

  app.onError((e, c) => {
    if (e instanceof HttpError || e instanceof AccessError) return c.json({ error: e.message }, e.status as 400);
    console.error("[comments]", e);
    return c.json({ error: "Something went wrong with comments." }, 500);
  });

  const requireUser = (c: Context<{ Variables: { session: Session | null } }>) => {
    const s = c.get("session");
    if (!s) throw new HttpError(401, "Sign in first.");
    return s.user;
  };

  // List comments on a board (v1: everyone with access sees all comments when comments are enabled on Pro/Team boards;
  // anonymous viewers can read if link + comments are enabled, but must sign in to post).
  app.get("/:id/comments", async (c) => {
    const user = c.get("session")?.user ?? null;
    const access = await accessForBoard(pool, user?.id ?? null, c.req.param("id"));
    const canViewComments = access.canEdit || (access.ownerHasPro && access.share.allowComments);
    if (!canViewComments) {
      return c.json({ rev: access.board.comment_rev, threads: [], canPost: false });
    }
    const data = await loadBoardComments(pool, access.board.id);
    return c.json({ ...data, canPost: Boolean(user && access.canComment) });
  });

  // Start a new comment thread (signed-in users with canComment only; Pro/Team gate enforced via accessForBoard).
  app.post("/:id/comments", async (c) => {
    const user = requireUser(c);
    const access = await accessForBoard(pool, user.id, c.req.param("id"));
    if (!access.canComment) {
      throw new HttpError(403, access.ownerHasPro ? "Commenting isn't enabled on this board." : "Commenting requires a Pro or Team plan.");
    }
    const parsed = CreateThreadSchema.safeParse(await c.req.json().catch(() => ({})));
    if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message || "Invalid comment.");
    const data = parsed.data;
    if (data.agent && !access.canEdit) {
      throw new HttpError(403, "Only editors can post replies from their own agents.");
    }
    const threadId = data.id || newId(10);
    const msgId = newId(10);
    const authorName = data.agent ? data.agent.name : user.name || user.email;
    const authorKind = data.agent ? "agent" : "user";

    const mentions = data.mentions?.length ? [...new Set(data.mentions)] : [];
    await pool.query(
      `insert into board_comments (id, board_id, anchor, created_by, created_by_name, created_by_email, created_by_image)
       values ($1, $2, $3, $4, $5, $6, $7)`,
      [threadId, access.board.id, JSON.stringify(data.anchor), user.id, user.name || user.email, user.email, user.image ?? null],
    );
    await pool.query(
      `insert into board_comment_messages (id, thread_id, board_id, author_kind, author_user_id, author_name, author_email, author_image, agent_key, agent_kind, mentions, text)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
      [
        msgId,
        threadId,
        access.board.id,
        authorKind,
        user.id,
        authorName,
        data.agent ? null : user.email,
        data.agent ? null : user.image ?? null,
        data.agent?.key ?? null,
        data.agent?.kind ?? null,
        mentions.length ? JSON.stringify(mentions) : null,
        data.text,
      ],
    );
    const rev = await bumpCommentRev(pool, access.board.id);
    const thread = (await loadThread(pool, access.board.id, threadId))!;
    liveRef.now?.broadcastComments(access.board.id, { t: "comments", action: "created", rev, thread });
    measure.comments.add(1, { kind: "thread", who: data.agent ? "agent" : "person" });
    if (!data.agent) {
      void queueDigest({
        boardId: access.board.id,
        boardName: access.board.name,
        ownerId: access.board.owner_id,
        teamId: access.board.team_id,
        threadId,
        actorUserId: user.id,
        authorName,
        text: data.text,
        isReply: false,
        mentions,
      });
    }
    return c.json({ rev, thread, message: thread.messages[0] }, 201);
  });

  // Reply to an existing comment thread.
  app.post("/:id/comments/:tid/reply", async (c) => {
    const user = requireUser(c);
    const access = await accessForBoard(pool, user.id, c.req.param("id"));
    if (!access.canComment) {
      throw new HttpError(403, access.ownerHasPro ? "Commenting isn't enabled on this board." : "Commenting requires a Pro or Team plan.");
    }
    const tid = c.req.param("tid");
    const existing = await pool.query(`select id from board_comments where board_id = $1 and id = $2`, [access.board.id, tid]);
    if (!existing.rows[0]) throw new HttpError(404, "That comment thread doesn't exist.");
    const parsed = ReplySchema.safeParse(await c.req.json().catch(() => ({})));
    if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message || "Invalid reply.");
    const data = parsed.data;
    if (data.agent && !access.canEdit) {
      throw new HttpError(403, "Only editors can post replies from their own agents.");
    }
    const msgId = data.id || newId(10);
    const authorName = data.agent ? data.agent.name : user.name || user.email;
    const authorKind = data.agent ? "agent" : "user";
    const mentions = data.mentions?.length ? [...new Set(data.mentions)] : [];
    await pool.query(
      `insert into board_comment_messages (id, thread_id, board_id, author_kind, author_user_id, author_name, author_email, author_image, agent_key, agent_kind, mentions, text)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
      [
        msgId,
        tid,
        access.board.id,
        authorKind,
        user.id,
        authorName,
        data.agent ? null : user.email,
        data.agent ? null : user.image ?? null,
        data.agent?.key ?? null,
        data.agent?.kind ?? null,
        mentions.length ? JSON.stringify(mentions) : null,
        data.text,
      ],
    );
    await pool.query(`update board_comments set updated_at = now(), resolved_at = null, resolved_by = null, resolved_by_name = null where id = $1`, [tid]);
    const rev = await bumpCommentRev(pool, access.board.id);
    const thread = (await loadThread(pool, access.board.id, tid))!;
    const message = thread.messages.find((m) => m.id === msgId) ?? thread.messages.at(-1)!;
    liveRef.now?.broadcastComments(access.board.id, { t: "comments", action: "replied", rev, thread, message });
    measure.comments.add(1, { kind: "reply", who: data.agent ? "agent" : "person" });
    if (!data.agent) {
      void queueDigest({
        boardId: access.board.id,
        boardName: access.board.name,
        ownerId: access.board.owner_id,
        teamId: access.board.team_id,
        threadId: tid,
        actorUserId: user.id,
        authorName,
        text: data.text,
        isReply: true,
        mentions,
      });
    }
    return c.json({ rev, thread, message }, 201);
  });

  // Resolve or reopen a thread (board owner / editors OR the thread's original author).
  app.patch("/:id/comments/:tid", async (c) => {
    const user = requireUser(c);
    const access = await accessForBoard(pool, user.id, c.req.param("id"));
    const tid = c.req.param("tid");
    const row = (await pool.query(`select created_by from board_comments where board_id = $1 and id = $2`, [access.board.id, tid])).rows[0];
    if (!row) throw new HttpError(404, "That comment thread doesn't exist.");
    const isAuthor = row.created_by === user.id;
    if (!access.canEdit && !isAuthor) {
      throw new HttpError(403, "Only board editors or the comment's author can resolve this thread.");
    }
    const parsed = ResolveSchema.safeParse(await c.req.json().catch(() => ({})));
    if (!parsed.success) throw new HttpError(400, "Specify resolved: true or false.");
    if (parsed.data.resolved) {
      await pool.query(`update board_comments set resolved_at = now(), resolved_by = $2, resolved_by_name = $3, updated_at = now() where id = $1`, [tid, user.id, user.name || user.email]);
    } else {
      await pool.query(`update board_comments set resolved_at = null, resolved_by = null, resolved_by_name = null, updated_at = now() where id = $1`, [tid]);
    }
    const rev = await bumpCommentRev(pool, access.board.id);
    const thread = (await loadThread(pool, access.board.id, tid))!;
    liveRef.now?.broadcastComments(access.board.id, { t: "comments", action: "updated", rev, thread });
    return c.json({ rev, thread });
  });

  // Edit a message (author only).
  app.patch("/:id/comments/:tid/messages/:mid", async (c) => {
    const user = requireUser(c);
    const access = await accessForBoard(pool, user.id, c.req.param("id"));
    const tid = c.req.param("tid");
    const mid = c.req.param("mid");
    const msg = (await pool.query(`select author_user_id from board_comment_messages where board_id = $1 and thread_id = $2 and id = $3`, [access.board.id, tid, mid])).rows[0];
    if (!msg) throw new HttpError(404, "That comment message doesn't exist.");
    if (msg.author_user_id !== user.id) throw new HttpError(403, "You can only edit your own comments.");
    const parsed = EditMessageSchema.safeParse(await c.req.json().catch(() => ({})));
    if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message || "Invalid text.");
    await pool.query(`update board_comment_messages set text = $2, updated_at = now() where id = $1`, [mid, parsed.data.text]);
    await pool.query(`update board_comments set updated_at = now() where id = $1`, [tid]);
    const rev = await bumpCommentRev(pool, access.board.id);
    const thread = (await loadThread(pool, access.board.id, tid))!;
    liveRef.now?.broadcastComments(access.board.id, { t: "comments", action: "updated", rev, thread });
    return c.json({ rev, thread });
  });

  // Delete an entire thread (board editor OR thread author).
  app.delete("/:id/comments/:tid", async (c) => {
    const user = requireUser(c);
    const access = await accessForBoard(pool, user.id, c.req.param("id"));
    const tid = c.req.param("tid");
    const row = (await pool.query(`select created_by from board_comments where board_id = $1 and id = $2`, [access.board.id, tid])).rows[0];
    if (!row) throw new HttpError(404, "That comment thread doesn't exist.");
    if (!access.canEdit && row.created_by !== user.id) {
      throw new HttpError(403, "Only board editors or the comment's author can delete this thread.");
    }
    await pool.query(`delete from board_comments where id = $1`, [tid]);
    const rev = await bumpCommentRev(pool, access.board.id);
    liveRef.now?.broadcastComments(access.board.id, { t: "comments", action: "deleted", rev, threadId: tid });
    return c.json({ rev, deleted: tid });
  });

  // Delete a single message (board editor OR message author; removes thread if last message).
  app.delete("/:id/comments/:tid/messages/:mid", async (c) => {
    const user = requireUser(c);
    const access = await accessForBoard(pool, user.id, c.req.param("id"));
    const tid = c.req.param("tid");
    const mid = c.req.param("mid");
    const row = (await pool.query(`select author_user_id from board_comment_messages where board_id = $1 and thread_id = $2 and id = $3`, [access.board.id, tid, mid])).rows[0];
    if (!row) throw new HttpError(404, "That comment message doesn't exist.");
    if (!access.canEdit && row.author_user_id !== user.id) {
      throw new HttpError(403, "Only board editors or the message author can delete this comment.");
    }
    await pool.query(`delete from board_comment_messages where id = $1`, [mid]);
    const left = (await pool.query(`select count(*)::int as n from board_comment_messages where thread_id = $1`, [tid])).rows[0]?.n ?? 0;
    let thread: SyncedCommentThread | null = null;
    if (left === 0) {
      await pool.query(`delete from board_comments where id = $1`, [tid]);
    } else {
      await pool.query(`update board_comments set updated_at = now() where id = $1`, [tid]);
      thread = await loadThread(pool, access.board.id, tid);
    }
    const rev = await bumpCommentRev(pool, access.board.id);
    liveRef.now?.broadcastComments(access.board.id, thread ? { t: "comments", action: "updated", rev, thread } : { t: "comments", action: "deleted", rev, threadId: tid });
    return c.json({ rev, thread, deleted: mid });
  });

  return {
    app,
    async close() {
      for (const bucket of digests.values()) {
        if (bucket.timer) clearTimeout(bucket.timer);
      }
      digests.clear();
    },
  };
}
