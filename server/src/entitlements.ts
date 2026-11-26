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
  doc: Board;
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

export async function getUserPlan(pool: pg.Pool, userId: string): Promise<UserPlan> {
  const r = await pool.query(`select plan from user_plans where user_id = $1 limit 1`, [userId]);
  return r.rows[0]?.plan === "pro" ? "pro" : "free";
}

export async function setUserPlan(pool: pg.Pool, userId: string, plan: UserPlan): Promise<UserPlan> {
  await pool.query(
    `insert into user_plans (user_id, plan, updated_at) values ($1, $2, now())
     on conflict (user_id) do update set plan = excluded.plan, updated_at = now()`,
    [userId, plan],
  );
  return plan;
}

export async function hasTeamMembership(pool: pg.Pool, userId: string): Promise<boolean> {
  const r = await pool.query(`select 1 from member where "userId" = $1 limit 1`, [userId]);
  return r.rows.length > 0;
}

export async function effectivePlan(pool: pg.Pool, userId: string): Promise<EffectivePlan> {
  if (await hasTeamMembership(pool, userId)) return "team";
  return await getUserPlan(pool, userId);
}

/** True for Personal Pro accounts and Team members; strictly false for Free solo accounts. */
export async function hasPaidAccess(pool: pg.Pool, userId: string): Promise<boolean> {
  return (await effectivePlan(pool, userId)) !== "free";
}

export async function boardOwnerHasPaid(pool: pg.Pool, board: Pick<BoardRow, "team_id" | "owner_id">): Promise<boolean> {
  if (board.team_id) return true;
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

export async function loadBoardRow(pool: pg.Pool, id: string): Promise<BoardRow | null> {
  const r = await pool.query(
    `select id, team_id, owner_id, name, rev, comment_rev, doc, link_enabled, allow_comments, allow_inspect, allow_export, created_by, updated_at
     from boards where id = $1`,
    [id],
  );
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
    const ownerHasPro = true;
    const share = shareSettingsOf(board, ownerHasPro);
    if (userId) {
      const teamRole = await roleIn(pool, userId, board.team_id);
      if (teamRole) {
        const role = teamRole === "owner" || teamRole === "admin" ? teamRole : "member";
        return {
          board,
          role,
          ownerHasPro,
          canEdit: true,
          canAdmin: role === "owner" || role === "admin",
          canManageShare: true,
          canComment: true,
          canInspect: true,
          canExport: true,
          canSeeLiveCursors: true,
          canSeeAllVersions: true,
          canSeePublishedVersions: true,
          upgradeRequiredForEdit: false,
          share,
        };
      }
    }
    if (!board.link_enabled) throw new AccessError(404, "There's no such board.");
    const signedIn = Boolean(userId);
    return {
      board,
      role: "viewer",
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
