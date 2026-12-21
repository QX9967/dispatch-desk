import type { Sql } from "./db";
import type { TaskTier } from "./task-terms";

export function isOrderDecision(value: string) {
  return value === "approved" || value === "revise" || value === "rejected" || value === "cancelled";
}

// Compare the first claim, not the first review. Only unredeemed task points
// count toward the balance shown in 我的积分. Cash bonuses do not count.
export const firstOrderAtZeroSql = `(o.point_tenths IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM orders earlier WHERE earlier.account_id=o.account_id
    AND (earlier.created_at,earlier.id)<(o.created_at,o.id))
  AND NOT EXISTS (SELECT 1 FROM payouts p JOIN ledger_orders paid ON paid.id=p.order_id
    WHERE p.account_id=o.account_id AND p.status<>'paid' AND paid.net_point_hundredths>0))`;

export async function lockClaimMember(tx: Sql, account: string) {
  const { rows: [member] } = await tx.query<{tier: TaskTier | null; blocked_until: Date | null; frozen_until: Date | null}>(`
    SELECT tier,CASE WHEN claim_blocked_until>clock_timestamp() THEN claim_blocked_until END AS blocked_until,
      CASE WHEN frozen_until>clock_timestamp() THEN frozen_until END AS frozen_until
    FROM accounts WHERE id=$1 FOR UPDATE`, [account]);
  return member;
}

async function checkConsecutiveReturns(tx: Sql, account: string, order: string) {
  // A later claim can reach its third return first. Check all three-order windows
  // containing this order, including its successors. Don't reuse a previous ban's orders.
  const {rows:[block]} = await tx.query<{claim_blocked_until: Date}>(`
    UPDATE accounts a SET claim_blocked_until=statement_timestamp()+interval '48 hours'
    WHERE a.id=$1 AND EXISTS (
      SELECT 1 FROM (
        SELECT bool_or(o.id=$2) OVER claims AS includes_current,
          count(*) FILTER (WHERE coalesce(o.third_return_at,o.first_freeze_at) >
            coalesce(a.claim_blocked_until-interval '48 hours','-infinity'::timestamptz)) OVER claims AS strikes
        FROM orders o WHERE o.account_id=a.id
        WINDOW claims AS (ORDER BY o.created_at,o.id ROWS BETWEEN 2 PRECEDING AND CURRENT ROW)
      ) streak WHERE includes_current AND strikes=3
    ) RETURNING claim_blocked_until`, [account,order]);
  return block?.claim_blocked_until;
}

// While pending, retain the deadline for that round so every review pauses the clock.
export async function applyOrderDecision(tx: Sql, order: string, actor: string, decision: "approved" | "revise" | "rejected" | "cancelled",
  note: string, submission: string | null) {
  const revise = decision === "revise";
  const {rows:[result]} = await tx.query<{account_id:string; revision_count:number; point_tenths:number|null}>(`
    UPDATE orders SET status=$1,resolution=$2,resolved_by=$3,resolved_at=statement_timestamp(),
    rework_until=CASE WHEN $6::text IS NOT NULL THEN statement_timestamp() +
      greatest(interval '0',coalesce(rework_until,due_at) - (SELECT created_at FROM submissions WHERE id=$4 AND order_id=$5)) END,
    revision_kind=$6,
    revision_count=revision_count+CASE WHEN $6 IS NOT NULL THEN 1 ELSE 0 END,
    appeal_resolved_at=CASE WHEN status='disputed' THEN now() ELSE appeal_resolved_at END WHERE id=$5
    RETURNING account_id,revision_count,point_tenths`,
    [revise ? "rework" : decision, note || null, actor, submission, order, revise ? "revise" : null]);
  // Serialize balance changes with claims, approvals, redemptions and other third returns.
  const third = revise && result.revision_count === 3;
  if (!third && decision !== "approved") return;
  await tx.query("SELECT id FROM accounts WHERE id=$1 FOR NO KEY UPDATE", [result.account_id]);
  if (!third) return;

  const {rows:[outcome]} = await tx.query<{first_freeze_at: Date | null}>(`
    WITH policy AS MATERIALIZED (SELECT ${firstOrderAtZeroSql} AS freeze FROM orders o WHERE o.id=$1)
    UPDATE orders SET
      first_freeze_at=CASE WHEN policy.freeze THEN statement_timestamp() END,
      third_return_at=CASE WHEN NOT policy.freeze THEN statement_timestamp() END
    FROM policy WHERE id=$1 RETURNING first_freeze_at`, [order]);
  let frozenUntil: Date | undefined;
  if (outcome.first_freeze_at) {
    const {rows:[account]} = await tx.query<{frozen_until: Date}>(`
      UPDATE accounts SET frozen_until=$2::timestamptz+interval '24 hours'
      WHERE id=$1 RETURNING frozen_until`, [result.account_id,outcome.first_freeze_at]);
    frozenUntil = account.frozen_until;
  }
  const blockedUntil = await checkConsecutiveReturns(tx, result.account_id, order);
  return { deductionHundredths: frozenUntil ? 0 : result.point_tenths, frozenUntil, blockedUntil };
}
