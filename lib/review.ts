import { db } from "./db";

export type ReviewItem = {
  id: string;
  account_id: string;
  username: string;
  title: string;
  kind: "training" | "order";
  status: string;
  date: Date;
  amount_cents: number | null;
  requirements: string | null;
  resolution: string | null;
};

export const reviewRoute = (id: string) => `/admin/review/${id}`;
export const overdueReview = (item: ReviewItem) => item.status === "claimed" || item.status === "rework";

export function reviewStatusLabel(item: ReviewItem) {
  if (overdueReview(item)) return "已超时";
  if (item.kind === "order" && item.status === "pending") return "待验收";
}

export async function reviewQueue(itemId: string | null = null) {
  const sql = await db();
  return (await sql.query<ReviewItem>(`
    SELECT * FROM (
      SELECT t.account_id AS id,t.account_id,a.username,'新人试做' AS title,
        'training' AS kind,t.status,a.created_at AS date,NULL::int AS amount_cents,
        NULL::text AS requirements,NULL::text AS resolution
      FROM training t JOIN accounts a ON a.id=t.account_id WHERE t.status='pending'
      UNION ALL
      SELECT o.id,o.account_id,a.username,o.title,'order',o.status,o.created_at,o.amount_cents,
        CASE WHEN $1::uuid IS NOT NULL THEN o.requirements END,o.resolution
      FROM orders o JOIN accounts a ON a.id=o.account_id WHERE o.status IN ('pending','disputed')
        OR (o.status IN ('claimed','rework') AND coalesce(o.rework_until,o.due_at)<=now())
    ) queue
    WHERE ($1::uuid IS NULL OR id=$1) ORDER BY date,id`, [itemId])).rows;
}
