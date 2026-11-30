/**
 * Plan tiers, entitlements, and unified board access control.
 *
 * Three tiers:
 *   - free: unlimited online-first personal boards, view-only share links, $0 AI image COGS.
 *   - pro:  Personal Pro ($15/mo yearly, $18 monthly) — shared-link comments/inspect/export/published
 *           versions, unlimited version history, hosted AI image generation, and Pro-to-Pro per-board co-editing.
 *   - team: Organization workspace ($20/seat/mo yearly, $24 monthly) — everything in Pro plus
 *           company-owned boards, roles, invites, centralized billing & admin controls.
 */
import type pg from "pg";
import { roleIn } from "./db.js";
import type { Board } from "./shared/core.js";

export type UserPlan = "free" | "pro";
export type EffectivePlan = "free" | "pro" | "team";
export type PlansMode = "preview" | "enforce";

/**
 * The plans' phase (see Config.plans): in "preview" everyone signed in has Pro and every team has
 * Team; in "enforce" the plans in the database decide. Set once as the server starts.
 */
let plans: { mode: PlansMode; graceUntil?: Date } = { mode: "preview" };
export function configurePlans(p: { mode: PlansMode; graceUntil?: Date }) {
  plans = { ...p };
}
export const plansPhase = () => ({ mode: plans.mode, graceUntil: plans.graceUntil ? plans.graceUntil.toISOString() : null });

interface PlanRow {
  source: string;
  ends_at: Date | string | null;
}
/**
 * Whether a plan counts now. A team's plan from the preview counts while the preview lasts, and once
 * plans are enforced, until the grace date if there is one; any other plan until it ends.
 */
function planActive(row: PlanRow | undefined): boolean {
  if (!row) return false;
  const now = Date.now();
  if (row.source === "preview") return plans.mode === "preview" || Boolean(plans.graceUntil && plans.graceUntil.getTime() > now);
  return !row.ends_at || new Date(row.ends_at).getTime() > now;
}

export class AccessError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export interface BoardRow {
  id: string;
  team_id: string | null;
  owner_id: string | null;
  name: string;
  rev: number;
  comment_rev: number;
  link_enabled: boolean;
  allow_comments: boolean;
  allow_inspect: boolean;
  allow_export: boolean;
  created_by: string | null;
  updated_at: Date;
}

export interface BoardShareSettings {
  linkEnabled: boolean;
  allowComments: boolean;
  allowInspect: boolean;
  allowExport: boolean;
}

export interface BoardAccess {
  board: BoardRow;
  role: "owner" | "admin" | "member" | "editor" | "viewer";
  /** How the person gets in: they own it, they're in its team, they were invited to it, or its link is on. */
  via: "owner" | "team" | "invited" | "link";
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
  share: BoardShareSettings;
}

/** An account's own plan as the database has it: Pro only while it hasn't ended. */
export async function getUserPlan(pool: pg.Pool, userId: string): Promise<UserPlan> {
  const r = await pool.query(`select plan, source, ends_at from user_plans where user_id = $1 limit 1`, [userId]);
  const row = r.rows[0];
  return row?.plan === "pro" && planActive(row) ? "pro" : "free";
}

/** An account's own plan with where it came from and when it ends, for the app to show. */
export async function userPlanDetails(pool: pg.Pool, userId: string): Promise<{ plan: UserPlan; source: string | null; endsAt: string | null }> {
  const r = await pool.query(`select plan, source, ends_at from user_plans where user_id = $1 limit 1`, [userId]);
  const row = r.rows[0];
  const active = row?.plan === "pro" && planActive(row);
  return { plan: active ? "pro" : "free", source: row?.source ?? null, endsAt: row?.ends_at ? new Date(row.ends_at).toISOString() : null };
}

export async function setUserPlan(pool: pg.Pool, userId: string, plan: UserPlan, opts: { source?: string; endsAt?: Date | null } = {}): Promise<UserPlan> {
  await pool.query(
    `insert into user_plans (user_id, plan, source, ends_at, updated_at) values ($1, $2, $3, $4, now())
     on conflict (user_id) do update set plan = excluded.plan, source = excluded.source, ends_at = excluded.ends_at, updated_at = now()`,
    [userId, plan, opts.source ?? "manual", opts.endsAt ?? null],
  );
  return plan;
}

/** A team's plan (Team, with seats, where it came from, when it ends). */
export async function setTeamPlan(pool: pg.Pool, teamId: string, opts: { seats?: number | null; source?: string; endsAt?: Date | null } = {}) {
  await pool.query(
    `insert into team_plans (team_id, plan, seats, source, ends_at, updated_at) values ($1, 'team', $2, $3, $4, now())
     on conflict (team_id) do update set seats = excluded.seats, source = excluded.source, ends_at = excluded.ends_at, updated_at = now()`,
    [teamId, opts.seats ?? null, opts.source ?? "manual", opts.endsAt ?? null],
  );
}

/** Whether a team has Team now: always in the preview; once enforced, only with a plan that counts. */
export async function teamPlanActive(pool: pg.Pool, teamId: string): Promise<boolean> {
  if (plans.mode === "preview") return true;
  const r = await pool.query(`select source, ends_at from team_plans where team_id = $1 limit 1`, [teamId]);
  return planActive(r.rows[0]);
}

/** Each of a person's teams: whether it has Team now, where its plan came from and when it ends. */
export async function teamPlanDetails(pool: pg.Pool, userId: string): Promise<Array<{ teamId: string; active: boolean; source: string | null; endsAt: string | null }>> {
  const r = await pool.query(
    `select m."organizationId" as team_id, tp.source, tp.ends_at
     from member m left join team_plans tp on tp.team_id = m."organizationId" where m."userId" = $1`,
    [userId],
  );
  return r.rows.map((row) => ({
    teamId: row.team_id,
    active: plans.mode === "preview" || planActive(row.source ? row : undefined),
    source: row.source ?? null,
    endsAt: row.source === "preview" && plans.mode === "enforce" ? (plans.graceUntil?.toISOString() ?? null) : row.ends_at ? new Date(row.ends_at).toISOString() : null,
  }));
}

/** While the preview lasts, a team started now is marked as one of the preview's (for its grace later). */
export async function notePreviewTeam(pool: pg.Pool, teamId: string) {
  if (plans.mode !== "preview") return;
  await pool.query(`insert into team_plans (team_id, plan, source) values ($1, 'team', 'preview') on conflict do nothing`, [teamId]);
}

/** In the preview, teams started before plans were kept are marked as the preview's too. */
export async function markPreviewTeams(pool: pg.Pool) {
  if (plans.mode !== "preview") return;
  await pool.query(`insert into team_plans (team_id, plan, source) select o.id, 'team', 'preview' from organization o where not exists (select 1 from team_plans tp where tp.team_id = o.id)`);
}

export async function hasTeamMembership(pool: pg.Pool, userId: string): Promise<boolean> {
  const r = await pool.query(`select 1 from member where "userId" = $1 limit 1`, [userId]);
  return r.rows.length > 0;
}

/** Whether a person is in a team that has Team now. */
export async function hasPaidTeamMembership(pool: pg.Pool, userId: string): Promise<boolean> {
  if (plans.mode === "preview") return await hasTeamMembership(pool, userId);
  const r = await pool.query(
    `select tp.source, tp.ends_at from member m join team_plans tp on tp.team_id = m."organizationId" where m."userId" = $1`,
    [userId],
  );
  return r.rows.some((row) => planActive(row));
}

/** What a person has: Team (in a team that has it), else their own plan; everyone has Pro in the preview. */
export async function effectivePlan(pool: pg.Pool, userId: string): Promise<EffectivePlan> {
  if (await hasPaidTeamMembership(pool, userId)) return "team";
  if (plans.mode === "preview") return "pro";
  return await getUserPlan(pool, userId);
}

/** True for Personal Pro accounts and Team members; strictly false for Free solo accounts. */
export async function hasPaidAccess(pool: pg.Pool, userId: string): Promise<boolean> {
  return (await effectivePlan(pool, userId)) !== "free";
}

export async function boardOwnerHasPaid(pool: pg.Pool, board: Pick<BoardRow, "team_id" | "owner_id">): Promise<boolean> {
  if (board.team_id) return await teamPlanActive(pool, board.team_id);
  if (!board.owner_id) return false;
  return await hasPaidAccess(pool, board.owner_id);
}

/** Asset deduplication scope: team_id for Team boards, 'u:<owner_id>' for Personal boards. */
export function assetScopeForBoard(board: Pick<BoardRow, "id" | "team_id" | "owner_id">): string {
  if (board.team_id) return board.team_id;
  if (board.owner_id) return `u:${board.owner_id}`;
  return `b:${board.id}`;
}

/** Convert pending email invites into real collaborator rows once the invitee signs in. */
export async function claimPendingCollaboratorInvites(pool: pg.Pool, userId: string, email: string): Promise<void> {
  const clean = email.trim().toLowerCase();
  if (!clean) return;
  const r = await pool.query(
    `delete from board_collaborator_invites where lower(email) = $1 returning board_id, role, invited_by`,
    [clean],
  );
  for (const row of r.rows) {
    await pool.query(
      `insert into board_collaborators (board_id, user_id, role, invited_by) values ($1, $2, $3, $4) on conflict do nothing`,
      [row.board_id, userId, row.role || "editor", row.invited_by ?? null],
    );
  }
}

/**
 * A board's row without its document: who owns it, its revision and share settings. This is what
 * every access check reads, so it leaves out the document, which can be megabytes (one is 8 MB):
 * reading it here made each request load, send and parse the whole board.
 */
export async function loadBoardRow(pool: pg.Pool, id: string): Promise<BoardRow | null> {
  const r = await pool.query(
    `select id, team_id, owner_id, name, rev, comment_rev, link_enabled, allow_comments, allow_inspect, allow_export, created_by, updated_at
     from boards where id = $1`,
    [id],
  );
  return r.rows[0] ?? null;
}

/** A board's document as Postgres has it, with the revision and name saved with it. */
export async function loadBoardDoc(pool: pg.Pool, id: string): Promise<{ doc: Board; rev: number; name: string } | null> {
  const r = await pool.query(`select doc, rev, name from boards where id = $1`, [id]);
  return r.rows[0] ?? null;
}

export function shareSettingsOf(board: Pick<BoardRow, "link_enabled" | "allow_comments" | "allow_inspect" | "allow_export">, ownerHasPro: boolean): BoardShareSettings {
  return {
    linkEnabled: Boolean(board.link_enabled),
    allowComments: Boolean(board.allow_comments && ownerHasPro),
    allowInspect: Boolean(board.allow_inspect && ownerHasPro),
    allowExport: Boolean(board.allow_export && ownerHasPro),
  };
}

/**
 * Single source of truth for board authorization across HTTP APIs, assets, versions, comments, and WebSockets.
 * Pass `userId = null` for anonymous/signed-out browser visitors.
 */
export async function accessForBoard(pool: pg.Pool, userId: string | null, boardId: string): Promise<BoardAccess> {
  const board = await loadBoardRow(pool, boardId);
  if (!board) throw new AccessError(404, "There's no such board.");

  // Team board
  if (board.team_id) {
    // A team without Team (once plans are enforced) keeps its boards to look at, not to change.
    const ownerHasPro = await teamPlanActive(pool, board.team_id);
    const share = shareSettingsOf(board, ownerHasPro);
    if (userId) {
      const teamRole = await roleIn(pool, userId, board.team_id);
      if (teamRole) {
        const role = teamRole === "owner" || teamRole === "admin" ? teamRole : "member";
        return {
          board,
          role,
          via: "team",
          ownerHasPro,
          canEdit: ownerHasPro,
          canAdmin: role === "owner" || role === "admin",
          canManageShare: true,
          canComment: ownerHasPro,
          canInspect: true,
          canExport: true,
          canSeeLiveCursors: true,
          canSeeAllVersions: ownerHasPro,
          canSeePublishedVersions: true,
          upgradeRequiredForEdit: !ownerHasPro,
          share,
        };
      }
    }
    if (!board.link_enabled) throw new AccessError(404, "There's no such board.");
    const signedIn = Boolean(userId);
    return {
      board,
      role: "viewer",
      via: "link",
      ownerHasPro,
      canEdit: false,
      canAdmin: false,
      canManageShare: false,
      canComment: signedIn && share.allowComments,
      canInspect: share.allowInspect,
      canExport: share.allowExport,
      canSeeLiveCursors: signedIn,
      canSeeAllVersions: false,
      canSeePublishedVersions: signedIn,
      upgradeRequiredForEdit: false,
      share,
    };
  }

  // Personal board
  const ownerHasPro = await boardOwnerHasPaid(pool, board);
  const share = shareSettingsOf(board, ownerHasPro);

  if (userId && board.owner_id === userId) {
    return {
      board,
      role: "owner",
      via: "owner",
      ownerHasPro,
      canEdit: true,
      canAdmin: true,
      canManageShare: true,
      // Owner can comment on their own Pro board (and personal notes/agents); external reviewers require Pro + allowComments.
      canComment: ownerHasPro,
      canInspect: true,
      canExport: true,
      canSeeLiveCursors: true,
      canSeeAllVersions: true,
      canSeePublishedVersions: true,
      upgradeRequiredForEdit: false,
      share,
    };
  }

  if (userId) {
    const collab = await pool.query(`select role from board_collaborators where board_id = $1 and user_id = $2 limit 1`, [board.id, userId]);
    if (collab.rows[0]) {
      const collabHasPaid = await hasPaidAccess(pool, userId);
      const canCoEdit = ownerHasPro && collabHasPaid;
      return {
        board,
        role: canCoEdit ? "editor" : "viewer",
        via: "invited",
        ownerHasPro,
        canEdit: canCoEdit,
        canAdmin: false,
        canManageShare: false,
        canComment: ownerHasPro,
        canInspect: canCoEdit || share.allowInspect,
        canExport: canCoEdit || share.allowExport,
        canSeeLiveCursors: true,
        canSeeAllVersions: canCoEdit,
        canSeePublishedVersions: ownerHasPro,
        upgradeRequiredForEdit: !canCoEdit,
        share,
      };
    }
  }

  if (!board.link_enabled) throw new AccessError(404, "There's no such board.");
  const signedIn = Boolean(userId);
  return {
    board,
    role: "viewer",
    via: "link",
    ownerHasPro,
    canEdit: false,
    canAdmin: false,
    canManageShare: false,
    canComment: signedIn && share.allowComments,
    canInspect: share.allowInspect,
    canExport: share.allowExport,
    canSeeLiveCursors: signedIn,
    canSeeAllVersions: false,
    canSeePublishedVersions: signedIn && ownerHasPro,
    upgradeRequiredForEdit: false,
    share,
  };
}
