import { queryPage, defaultPageSize } from "./pagination";
import { numberKey } from "./number-search";
import { db, first } from "./db";
import { firstOrderAtZeroSql } from "./order-decision";
import { taskCodeSql } from "./records";
import type { ReviewItem } from "./review";

export const queueTypes = {
  training: "培训试做", materials: "素材异常", delivery: "正式交付", appeal: "申诉复核", overdue: "交付逾期",
} as const;
export type QueueType = keyof typeof queueTypes;
export type QueueEntry = { order_id: string | null; id: string; kind: QueueType; title: string; username: string; team: string; code: string; date: Date; pending: boolean };

const channel = `LEFT JOIN recruiting_referrals ar ON ar.account_id=a.id
  LEFT JOIN recruiting_links l ON l.id=ar.link_id LEFT JOIN recruiting_channels c ON c.owner_id=l.owner_id`;
const team = "CASE WHEN a.id IS NULL THEN '历史导入' ELSE coalesce(c.name,'直属成员') END";
const member = "coalesce(a.username,'未关联成员')";

const entries = `
  SELECT a.id,'training'::text AS kind,'新人试做'::text AS title,a.username,${team} AS team,upper(left(a.id::text,8)) AS code,NULL::uuid AS order_id,
    s.created_at AS date,t.status='pending' AS pending
  FROM training t JOIN accounts a ON a.id=t.account_id ${channel}
  JOIN LATERAL (SELECT created_at FROM submissions WHERE account_id=a.id AND order_id IS NULL ORDER BY created_at DESC,id DESC LIMIT 1) s ON true
  UNION ALL
  SELECT m.id,'materials',o.title,a.username,${team},${taskCodeSql},o.id,m.created_at,m.verdict IS NULL
  FROM material_reports m JOIN orders o ON o.id=m.order_id JOIN accounts a ON a.id=o.account_id
  JOIN tasks t ON t.id=o.task_id ${channel}
  UNION ALL
  SELECT o.id,'delivery',o.title,${member},${team},${taskCodeSql},o.id,coalesce(s.created_at,o.resolved_at,o.created_at),o.status='pending'
  FROM orders o LEFT JOIN accounts a ON coalesce(o.account_id,o.linked_member_id)=a.id JOIN tasks t ON t.id=o.task_id ${channel}
  LEFT JOIN LATERAL (SELECT created_at FROM submissions WHERE order_id=o.id ORDER BY created_at DESC,id DESC LIMIT 1) s ON true
  WHERE s.created_at IS NOT NULL OR o.status IN ('approved','rejected','disputed','pending','rework')
  UNION ALL
  SELECT o.id,'appeal',o.title,${member},${team},${taskCodeSql},o.id,coalesce(o.appealed_at,o.resolved_at,o.created_at),o.status='disputed'
  FROM orders o LEFT JOIN accounts a ON coalesce(o.account_id,o.linked_member_id)=a.id JOIN tasks t ON t.id=o.task_id ${channel}
  WHERE o.appealed_at IS NOT NULL OR o.status='disputed'
  UNION ALL
  SELECT o.id,'overdue',o.title,a.username,${team},${taskCodeSql},o.id,coalesce(o.rework_until,o.due_at),
    o.status IN ('claimed','rework')
  FROM orders o JOIN accounts a ON o.account_id=a.id JOIN tasks t ON t.id=o.task_id ${channel}
  WHERE o.status='expired' OR (o.status IN ('claimed','rework') AND coalesce(o.rework_until,o.due_at)<=now())
`;

export function queueLink(item: QueueEntry) {
  return reviewItemLink(item.kind,item.id);
}

export function reviewItemLink(kind: QueueType, id: string) {
  return kind === "materials" ? "/admin?view=materials&item="+id : `/admin/review/${id}?source=${kind}`;
}

export async function pendingReviewNeighbors(kind: QueueType, id: string) {
  return first<{ previous: string | null; next: string | null }>(await db(), `
    WITH queue AS (SELECT id,date,pending FROM (${entries}) items WHERE kind=$1)
    SELECT
      (SELECT q.id FROM queue q WHERE q.pending AND (q.date,q.id)<(anchor.date,anchor.id)
        ORDER BY q.date DESC,q.id DESC LIMIT 1) AS previous,
      (SELECT q.id FROM queue q WHERE q.pending AND (q.date,q.id)>(anchor.date,anchor.id)
        ORDER BY q.date,q.id LIMIT 1) AS next
    FROM queue anchor WHERE anchor.id=$2`, [kind,id]);
}

export async function operationsQueue(kind: QueueType | null, status: string, page = 1, query = "", size = defaultPageSize) {
  return queryPage<QueueEntry>(await db(), page, `
    SELECT * FROM (${entries}) items WHERE ($1::text IS NULL OR kind=$1)
    AND ($2='all' OR pending=($2='pending'))
    AND ($3='' OR (order_id IS NOT NULL AND (position($3 IN code)>0 OR position($3 IN upper(left(order_id::text,8)))>0)))
    ORDER BY CASE WHEN pending THEN date END ASC, date DESC,id,kind`,[kind,status,numberKey(query)],size);
}

export async function queueCounts() {
  return (await (await db()).query<{ kind: QueueType; count: number; oldest: Date }>(`
    SELECT kind,count(*)::int,min(date) AS oldest FROM (${entries}) items WHERE pending GROUP BY kind`)).rows;
}

export async function operationsStats() {
  return (await first<{ open: number; in_flight: number; today: number; points: number }>(await db(),`
    SELECT (SELECT count(*)::int FROM tasks t WHERE active AND NOT is_draft AND claim_until>now()
          AND capacity>(SELECT count(*) FROM orders o WHERE o.task_id=t.id AND o.status NOT IN ('cancelled','expired'))) AS open,
      (SELECT count(*)::int FROM orders WHERE status IN ('inspection','claimed','material_review','pending','rework','disputed')) AS in_flight,
      (SELECT coalesce(sum(duration_seconds),0)::double precision FROM orders WHERE status='approved'
        AND resolved_at>=date_trunc('day',now() AT TIME ZONE 'Asia/Shanghai') AT TIME ZONE 'Asia/Shanghai') AS today,
      ((SELECT coalesce(sum(o.net_point_hundredths),0)::double precision/10 FROM payouts p JOIN ledger_orders o ON o.id=p.order_id WHERE p.status<>'paid')
      + (SELECT coalesce(sum(point_tenths),0) FROM channel_point_entries WHERE issued_at IS NULL))::double precision AS points`))!;
}

export type OrderReview = ReviewItem & {
  import_number: string | null;
  preview_url: string | null; material_url: string | null; duration_seconds: number | null;
  appeal_note: string | null; appealed_at: Date | null; appeal_resolved_at: Date | null; team: string; code: string;
  first_at_zero: boolean; first_freeze_at: Date | null; frozen_until: Date | null;
  revision_count: number; third_return_at: Date | null; net_point_hundredths: number | null; blocked_until: Date | null;
  remaining_seconds: number | null; pending: boolean; original_note: string | null;
};

export async function orderReview(id: string, source?: string) {
  return first<OrderReview>(await db(), `
    SELECT o.*,t.import_number,${firstOrderAtZeroSql} AS first_at_zero,${member} AS username,${team} AS team,${taskCodeSql} AS code,o.created_at AS date,'order' AS kind,
      s.review_note AS original_note,
      CASE WHEN a.frozen_until>clock_timestamp() THEN a.frozen_until END AS frozen_until,
      CASE WHEN a.claim_blocked_until>clock_timestamp() THEN a.claim_blocked_until END AS blocked_until,
      ceil(extract(epoch FROM (coalesce(o.rework_until,o.due_at)-s.created_at)))::int AS remaining_seconds,
      CASE WHEN $2='appeal' THEN o.status='disputed'
        WHEN $2='overdue' THEN o.status IN ('claimed','rework') AND coalesce(o.rework_until,o.due_at)<=now()
        WHEN $2='delivery' THEN o.status='pending'
        ELSE o.status IN ('pending','disputed') OR (o.status IN ('claimed','rework') AND coalesce(o.rework_until,o.due_at)<=now())
      END AS pending
    FROM orders o LEFT JOIN accounts a ON a.id=coalesce(o.account_id,o.linked_member_id) JOIN tasks t ON t.id=o.task_id ${channel}
    LEFT JOIN LATERAL (SELECT review_note,created_at FROM submissions WHERE order_id=o.id ORDER BY created_at DESC,id DESC LIMIT 1) s ON true
    WHERE o.id=$1`,[id,source??""]);
}
