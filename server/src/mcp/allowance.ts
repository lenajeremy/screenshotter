/**
 * Who may use their boards from another app, and how much: it's part of Pro (and of Team), and each
 * person has a number of tool calls a month (MCP_CALLS_PER_MONTH). A month is a calendar month, UTC.
 * The Mac app's own MCP server isn't counted: it runs on the person's computer, not here.
 */
import type pg from "pg";
import { effectivePlan, type EffectivePlan } from "../entitlements.js";

export interface Allowance {
  plan: EffectivePlan;
  /** Whether their plan has it. */
  included: boolean;
  used: number;
  limit: number;
  /** When the count starts again. */
  resetsAt: string;
}

const MONTH = `date_trunc('month', now() at time zone 'utc')::date`;
export const nextMonth = (now = new Date()) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
const plain = (n: number) => n.toLocaleString("en-US");
const day = (d: Date) => d.toLocaleDateString("en-US", { day: "numeric", month: "long", timeZone: "UTC" });

export async function allowanceOf(pool: pg.Pool, userId: string, limit: number): Promise<Allowance> {
  const [plan, r] = await Promise.all([effectivePlan(pool, userId), pool.query(`select calls from mcp_calls where user_id = $1 and month = ${MONTH}`, [userId])]);
  return { plan, included: plan !== "free", used: r.rows[0]?.calls ?? 0, limit, resetsAt: nextMonth().toISOString() };
}

/** Why a call can't run, in words for the person (their app passes them on). Not a fault of ours. */
export class NotAllowed extends Error {}

/**
 * Count one call, if they have one left. The count and the check are one statement, so calls made at
 * the same moment can't get past the limit together.
 */
export async function spendCall(pool: pg.Pool, userId: string, limit: number, app: string, baseUrl: string): Promise<void> {
  if ((await effectivePlan(pool, userId)) === "free") {
    throw new NotAllowed(`Using Glassine from ${app} is part of Glassine Pro, and this account is on the Free plan. Nothing was read or changed. Tell the person they can see the plans at ${baseUrl}/#pricing, and that the Glassine app still works with agents on their computer for free.`);
  }
  const r = await pool.query(
    `insert into mcp_calls (user_id, month, calls) values ($1, ${MONTH}, 1)
     on conflict (user_id, month) do update set calls = mcp_calls.calls + 1 where mcp_calls.calls < $2
     returning calls`,
    [userId, limit],
  );
  if (!r.rowCount) {
    throw new NotAllowed(`All ${plain(limit)} of this month's tool calls are used, so this one didn't run. They start again on ${day(nextMonth())}. Tell the person, and that until then they can carry on in the Glassine app, which has no limit. Don't try again before then.`);
  }
}

/** Give a call back: it failed because of us. */
export async function returnCall(pool: pg.Pool, userId: string): Promise<void> {
  await pool.query(`update mcp_calls set calls = greatest(calls - 1, 0) where user_id = $1 and month = ${MONTH}`, [userId]);
}
