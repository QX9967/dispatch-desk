import type { Sql } from "./db";
import type { TaskTier } from "./task-terms";

export function isOrderDecision(value: string) {
  return value === "approved" || value === "revise" || value === "rejected" || value === "cancelled";
}

export async function lockClaimMember(tx: Sql, account: string) {
  const { rows: [member] } = await tx.query<{tier: TaskTier | null; blocked_until: Date | null}>(`
    SELECT tier,CASE WHEN claim_blocked_until>clock_timestamp() THEN claim_blocked_until END AS blocked_until
    FROM accounts WHERE id=$1 FOR UPDATE`, [account]);
  return member;
}

async function checkConsecutiveReturns(tx: Sql, account: string, order: string) {
  // Serialize reviews with new claims and other third returns for the same worker.
  await tx.query("SELECT id FROM accounts WHERE id=$1 FOR NO KEY UPDATE", [account]);
  // A later claim can reach its third return first. Check all three-order windows
  // containing this order, including its successors. Don't reuse a previous ban's orders.
  const {rows:[block]} = await tx.query<{claim_blocked_until: Date}>(`
    UPDATE accounts a SET claim_blocked_until=statement_timestamp()+interval '48 hours'
    WHERE a.id=$1 AND EXISTS (
      SELECT 1 FROM (
        SELECT bool_or(o.id=$2) OVER claims AS includes_current,
          count(*) FILTER (WHERE o.third_return_at >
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
    third_return_at=CASE WHEN $6 IS NOT NULL AND revision_count=2 THEN statement_timestamp() ELSE third_return_at END,
    appeal_resolved_at=CASE WHEN status='disputed' THEN now() ELSE appeal_resolved_at END WHERE id=$5
    RETURNING account_id,revision_count,point_tenths`,
    [revise ? "rework" : decision, note || null, actor, submission, order, revise ? "revise" : null]);
  if (!revise || result.revision_count !== 3) return;
  const blockedUntil = await checkConsecutiveReturns(tx, result.account_id, order);
  return { deductionHundredths: result.point_tenths, blockedUntil };
}
