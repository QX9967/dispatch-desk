import type { Sql } from "./db";

export function isOrderDecision(value: string) {
  return value === "approved" || value === "revise" || value === "rejected" || value === "cancelled";
}

// The order is locked and the version verified by reviewOrder. While pending, retain
// the deadline for that round, so every review pauses exactly the time spent waiting.
export async function applyOrderDecision(tx: Sql, order: string, actor: string, decision: "approved" | "revise" | "rejected" | "cancelled",
  note: string, submission: string | null) {
  const revise = decision === "revise";
  await tx.query(`UPDATE orders SET status=$1,resolution=$2,resolved_by=$3,resolved_at=statement_timestamp(),
    rework_until=CASE WHEN $6::text IS NOT NULL THEN statement_timestamp() +
      greatest(interval '0',coalesce(rework_until,due_at) - (SELECT created_at FROM submissions WHERE id=$4 AND order_id=$5)) END,
    revision_kind=$6,
    appeal_resolved_at=CASE WHEN status='disputed' THEN now() ELSE appeal_resolved_at END WHERE id=$5`,
    [revise ? "rework" : decision, note || null, actor, submission, order, revise ? "revise" : null]);
}
