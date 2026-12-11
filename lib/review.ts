import { db } from "./db";
import { referralsPageSize } from "./recruiting";

export type ReviewItem = {
  id: string;
  account_id: string;
  username: string;
  title: string;
  kind: "training" | "order";
  status: string;
  date: Date;
  amount_cents: number | null;
  point_tenths: number | null;
  requirements: string | null;
  resolution: string | null;
};

export const reviewRoute = (id: string, training = false) => `/admin/review/${id}${training ? "?source=training" : ""}`;
export const overdueReview = (item: ReviewItem) => item.kind === "order" && (item.status === "claimed" || item.status === "rework");

type TrainingApplication = ReviewItem & { channel_name: string | null; version: number };

export async function trainingApplications(itemId: string | null, term = "", state = "all", page = 1) {
  const { rows } = await (await db()).query<TrainingApplication>(`SELECT a.id,a.id AS account_id,a.username,
    '新人试做' AS title, 'training' AS kind,t.status,coalesce(s.submitted_at,a.created_at) AS date,
    NULL::int AS amount_cents,NULL::int AS point_tenths,NULL::text AS requirements,NULL::text AS resolution, c.name AS channel_name,s.version
    FROM training t JOIN accounts a ON a.id=t.account_id
    LEFT JOIN recruiting_referrals r ON r.account_id=a.id LEFT JOIN recruiting_links l ON l.id=r.link_id
    LEFT JOIN recruiting_channels c ON c.owner_id=l.owner_id
    CROSS JOIN LATERAL (
      SELECT count(*)::int AS version,max(created_at) AS submitted_at FROM submissions WHERE account_id=a.id AND order_id IS NULL
    ) s
    WHERE ($1::uuid IS NULL OR a.id=$1) AND ($2='all' OR t.status=$2)
    AND ($3='' OR position(lower($3::text) IN lower(a.username || ' R-' || replace(left(a.id::text,12),'-',''))) > 0)
    ORDER BY date DESC,a.id LIMIT $4 OFFSET $5`, [itemId, state, term, referralsPageSize + 1, (page - 1) * referralsPageSize]);
  return { rows: rows.slice(0, referralsPageSize), more: rows.length > referralsPageSize };
}
