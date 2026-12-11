import { db, first } from "./db";
import type { revisionKind } from "./revisions";

export type Settings = { tutorial: string; tutorial_url: string | null; practice_url: string | null; rubric_url: string | null; support_wechat: string | null; bonus_cents: number; bonus_hours: number };
export type Task = { id: string; title: string; requirements: string; material_url: string | null; preview_url: string | null; duration_seconds: number | null; basic_cents: number | null; pro_cents: number | null; capacity: number; claim_until: Date; due_at: Date; active: boolean; remaining: number; my_order: string | null };
export type Order = { id: string; task_id: string; title: string; requirements: string; material_url: string | null; preview_url: string | null; duration_seconds: number | null; point_tenths: number | null; amount_cents: number; status: string; revision_kind: ReturnType<typeof revisionKind>; due_at: Date; rework_until: Date | null; resolution: string | null; created_at: Date; username?: string };
export type Submission = { id: string; url: string | null; attachment_name: string | null; worker_note: string | null; review_note: string | null; created_at: Date; reviewer: string | null;
  reviewed_at: Date | null; revision_kind: ReturnType<typeof revisionKind>; training_scores: number[] | null; training_decision: string | null };
export type Payout = { id: string; order_id: string | null; title: string | null; amount_cents: number; point_tenths: number | null; status: string; username?: string; handled_by: string | null; handler: string | null; paid_at: Date | null; reference: string | null; created_at: Date };

export async function settings() {
  const row = await first<Settings>(await db(), "SELECT * FROM settings WHERE id=1");
  if (!row) throw new Error("Settings are missing");
  return row;
}

export async function taskList(accountId: string | null, staff = false, taskId: string | null = null) {
  return (await (await db()).query<Task>(`SELECT t.*, t.capacity-(SELECT count(*)::int FROM orders o
    WHERE o.task_id=t.id AND o.status NOT IN ('cancelled','expired')) AS remaining,
    (SELECT id FROM orders WHERE task_id=t.id AND account_id=$1 AND status<>'expired') AS my_order
    FROM tasks t WHERE ($2 OR (active AND claim_until>now())) AND ($3::uuid IS NULL OR t.id=$3)
    ORDER BY t.created_at DESC, t.id`, [accountId, staff, taskId])).rows;
}

export async function history(accountId: string, orderId: string | null) {
  return (await (await db()).query<Submission>(`SELECT s.id,s.url,s.attachment_name,s.worker_note,s.review_note,s.created_at,
    s.reviewed_at,s.revision_kind,s.training_scores,s.training_decision,a.username AS reviewer
    FROM submissions s LEFT JOIN accounts a ON a.id=s.reviewed_by
    WHERE s.account_id=$1 AND s.order_id IS NOT DISTINCT FROM $2::uuid ORDER BY s.created_at DESC,s.id DESC`, [accountId, orderId])).rows;
}

export async function payoutList(accountId: string | null) {
  return (await (await db()).query<Payout>(`SELECT p.*,o.title,o.point_tenths,a.username,h.username AS handler FROM payouts p
    JOIN accounts a ON a.id=p.account_id LEFT JOIN accounts h ON h.id=p.handled_by
    LEFT JOIN orders o ON o.id=p.order_id
    WHERE ($1::uuid IS NULL OR p.account_id=$1) ORDER BY p.status='paid',p.created_at DESC`, [accountId])).rows;
}

export const money = (value: number) => new Intl.NumberFormat("zh-CN", { style: "currency", currency: "CNY" }).format(value / 100);
export const amount = (value: number | null) => value === null ? "" : (value / 100).toFixed(2);
const dateFormat = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Shanghai", dateStyle: "short", timeStyle: "short" });
export const dateTime = (value: Date | string) => dateFormat.format(new Date(value));
