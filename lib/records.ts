import { queryHistory, queryPage } from "./pagination";
import { numberKey } from "./number-search";
import { db, first } from "./db";
import type { TaskTerms } from "./task-terms";

// All task queries use alias t. For older tasks use the original hall number.
export const taskCodeSql = "'WM–' || coalesce(t.display_number,upper(left(t.id::text,8)))";

export type Settings = { tutorial: string; tutorial_url: string | null; practice_url: string | null; rubric_url: string | null; support_wechat: string | null; bonus_cents: number; bonus_hours: number };
export type Task = TaskTerms & { deleted_at: Date | null; id: string; title: string; requirements: string; material_url: string | null; preview_url: string | null; video_duration_ms: number | null; capacity: number; claim_hours: number; delivery_hours: number; claim_until: Date; due_at: Date; active: boolean; remaining: number; my_order: string | null;
  is_draft: boolean; code: string; display_number: string | null; in_progress: boolean; customer_order_id: string | null };
export type Order = { first_at_zero: boolean; first_freeze_at: Date | null; revision_count: number; third_return_at: Date | null; net_point_hundredths: number | null; code: string; id: string; task_id: string; title: string; requirements: string; material_url: string | null; preview_url: string | null; duration_seconds: number | null; point_tenths: number | null; amount_cents: number; status: string; revision_kind: "revise" | null; due_at: Date; rework_until: Date | null; resolution: string | null; created_at: Date; username?: string; appeal_note?: string | null };
export type Submission = { review_epoch:number; screenshots: string[]; id: string; url: string | null; attachment_name: string | null; worker_note: string | null; review_note: string | null; created_at: Date; reviewer: string | null;
  reviewed_at: Date | null; revision_kind: "revise" | null; training_scores: number[] | null; training_decision: string | null; course_version: number | null };
export type Payout = { frozen_until: Date | null; deduction_hundredths: number | null; code: string | null; id: string; order_id: string | null; title: string | null; amount_cents: number; point_tenths: number | null; status: string; username?: string; handled_by: string | null; handler: string | null; paid_at: Date | null; reference: string | null; created_at: Date };

export async function settings() {
  const row = await first<Settings>(await db(), "SELECT * FROM settings WHERE id=1");
  if (!row) throw new Error("Settings are missing");
  return row;
}

const taskSelect = `SELECT t.*, ${taskCodeSql} AS code, greatest(0,t.capacity-(SELECT count(*)::int FROM orders o
    WHERE o.task_id=t.id AND o.status NOT IN ('cancelled','expired'))) AS remaining,
    EXISTS (SELECT 1 FROM orders o WHERE o.task_id=t.id AND o.status IN ('inspection','claimed','material_review','pending','rework','disputed')) AS in_progress,
    (SELECT id FROM orders WHERE task_id=t.id AND account_id=$1 AND status<>'expired') AS my_order
    FROM tasks t`;

export async function taskById(taskId: string, accountId: string | null, admin = false) {
  return first<Task>(await db(), `${taskSelect} WHERE t.id=$3 AND ($2 OR (active AND NOT is_draft AND claim_until>now()))`,
    [accountId,admin,taskId]);
}

export async function marketPage(accountId: string | null, tier: string | null, query: string, remaining: number | null, page: number, size: number) {
  const sql = await db();
  const available = `SELECT * FROM (${taskSelect}
    WHERE t.active AND NOT t.is_draft AND t.claim_until>now()
      AND ($2::text IS NULL OR CASE WHEN t.eligible_tiers IS NOT NULL THEN $2=ANY(t.eligible_tiers)
        WHEN $2='basic' THEN t.basic_cents IS NOT NULL ELSE t.pro_cents IS NOT NULL END)
    ) listed WHERE remaining>0 AND ($3='' OR position($3 IN code)>0)`;
  const params = [accountId,tier,numberKey(query)];
  const result = await queryPage<Task>(sql,page,`${available}
    AND ($4::int IS NULL OR (my_order IS NULL AND (duration_seconds IS NULL OR duration_seconds<=$4)))
    ORDER BY created_at DESC,id`,[...params,remaining],size);
  const blockedByQuota = remaining !== null && !result.pagination.total && Boolean(await first(sql,
    `${available} AND my_order IS NULL AND duration_seconds>$4 LIMIT 1`,[...params,remaining]));
  return { ...result, blockedByQuota };
}

export type AdminTaskState = "draft" | "claimed" | "paused" | "closed" | "live" | "deleted";

export async function platformTaskPage(state: string, page: number, query = "") {
  return queryPage<Task & { state: AdminTaskState }>(await db(), page, `
    SELECT * FROM (
      SELECT t.*, CASE
        WHEN deleted_at IS NOT NULL THEN 'deleted'
        WHEN is_draft THEN 'draft'
        WHEN in_progress AND (NOT active OR remaining<=0 OR claim_until<=now()) THEN 'claimed'
        WHEN NOT active THEN 'paused'
        WHEN remaining<=0 OR claim_until<=now() THEN 'closed'
        ELSE 'live' END AS state
      FROM (${taskSelect}) t WHERE (deleted_at IS NOT NULL)=($2='deleted')
    ) items WHERE ($2='' OR state=$2) AND ($3='' OR position($3 IN items.code)>0
      OR $3=items.import_number OR $3='WM–'||items.import_number
      OR EXISTS (SELECT 1 FROM orders claim WHERE claim.task_id=items.id AND position($3 IN upper(left(claim.id::text,8)))>0))
    ORDER BY created_at DESC,id`,[null,state,numberKey(query)]);
}

export async function history(accountId: string | null, orderId: string | null, page:number) {
  if (!accountId && !orderId) throw new Error("Missing submission owner or order");
  return queryHistory<Submission>(await db(),page,`SELECT s.id,s.review_epoch,s.url,s.attachment_name,s.worker_note,s.review_note,s.created_at,
    s.reviewed_at,s.revision_kind,s.training_scores,s.training_decision,s.course_version,a.username AS reviewer,
    ARRAY(SELECT r.id::text FROM review_screenshots r WHERE r.submission_id=s.id ORDER BY r.position) AS screenshots
    FROM submissions s LEFT JOIN ledger_members a ON a.id=s.reviewed_by
    WHERE s.account_id IS NOT DISTINCT FROM $1::uuid AND s.order_id IS NOT DISTINCT FROM $2::uuid ORDER BY s.created_at DESC,s.id DESC`, [accountId, orderId]);
}

export type SubmissionPage = Awaited<ReturnType<typeof history>>;

export async function payoutList(accountId: string | null, page: number, showMoney = false, query = "") {
  return queryPage<Payout>(await db(), page, `SELECT p.*,CASE WHEN a.frozen_until>clock_timestamp() THEN a.frozen_until END AS frozen_until,o.code,o.title,
    o.net_point_hundredths::double precision/10 AS point_tenths,
    o.point_tenths*10-o.net_point_hundredths AS deduction_hundredths,a.username,h.username AS handler FROM payouts p
    JOIN ledger_members a ON a.id=p.account_id LEFT JOIN accounts h ON h.id=p.handled_by
    LEFT JOIN ledger_orders o ON o.id=p.order_id
    WHERE ($1::uuid IS NULL OR p.account_id=$1)
      AND CASE WHEN $1 IS NULL THEN p.amount_cents>0 WHEN $2 THEN p.amount_cents>0 OR p.status<>'unpaid' ELSE o.point_tenths IS NOT NULL END
      AND ($3='' OR position($3 IN o.code)>0 OR position($3 IN upper(left(p.order_id::text,8)))>0 OR position($3 IN upper(left(p.id::text,8)))>0)
    ORDER BY p.status='paid',p.created_at DESC,p.id`, [accountId,showMoney,numberKey(query)]);
}

export async function earningsTotals(accountId: string) {
  return (await first<{pendingPoints:number; convertedPoints:number; hasPending:boolean}>(await db(), `
    SELECT coalesce(sum(o.net_point_hundredths) FILTER (WHERE p.status<>'paid'),0)::double precision/10 AS "pendingPoints",
      coalesce(sum(o.net_point_hundredths) FILTER (WHERE p.status='paid'),0)::double precision/10 AS "convertedPoints",
      coalesce(bool_or(p.status<>'paid' AND (p.amount_cents>0 OR p.status<>'unpaid')),false) AS "hasPending"
    FROM payouts p LEFT JOIN ledger_orders o ON o.id=p.order_id WHERE p.account_id=$1`,[accountId]))!;
}

export const money = (value: number) => new Intl.NumberFormat("zh-CN", { style: "currency", currency: "CNY" }).format(value / 100);
export const amount = (value: number | null) => value === null ? "" : (value / 100).toFixed(2);
const dateFormat = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Shanghai", dateStyle: "short", timeStyle: "short" });
export const dateTime = (value: Date | string) => dateFormat.format(new Date(value));
