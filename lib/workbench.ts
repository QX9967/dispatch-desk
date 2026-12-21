import { db, first, type Sql } from "./db";
import { firstOrderAtZeroSql } from "./order-decision";
import { taskCodeSql, type Order } from "./records";

export const levels = [
  { title: "1 级", min: 0, cap: 20, rate: 10 },
  { title: "2 级", min: 50, cap: 50, rate: 12 },
  { title: "3 级", min: 200, cap: 100, rate: 14 },
  { title: "4 级", min: 500, cap: 200, rate: 16 },
  { title: "5 级", min: 1000, cap: 500, rate: 18 },
  { title: "6 级", min: 2000, cap: 1000, rate: 20 },
];

export const pointLabel = (tenths: number) => (tenths / 10).toLocaleString("zh-CN") + " 积分";
export const pointRate = (tenths: number) => pointLabel(tenths) + "/秒";
export const experienceLevel = (experience: number) => Math.max(0, levels.findLastIndex(level => experience >= level.min));
export const orderNumber = (id: string) => id.slice(0, 8).toUpperCase();
export const claimDurationIssue = (seconds: number | null, remaining: number) => seconds !== null && seconds > remaining
  ? `这个任务的视频时长为 ${seconds} 秒，你当前还能领取 ${remaining} 秒。` : null;

export async function recoverExpiredOrders() {
  await (await db()).query(`UPDATE orders SET status='expired'
    WHERE duration_seconds IS NOT NULL AND status IN ('inspection','claimed') AND due_at<=clock_timestamp()`);
}

export async function workerLevel(accountId: string, sql?: Sql) {
  const { completed, penalty, held, firstClaim } = (await first<{ firstClaim: boolean; completed: number; penalty: number; held: number }>(
    sql ?? await db(), `SELECT
      count(*)=0 AS "firstClaim",
      coalesce(sum(duration_seconds) FILTER (WHERE status='approved'),0)::int AS completed,
      coalesce(sum(duration_seconds) FILTER (WHERE status='expired'),0)::int AS penalty,
      coalesce(sum(duration_seconds) FILTER (WHERE status IN ('inspection','claimed','material_review','pending','rework','rejected','disputed')),0)::int AS held
      FROM orders WHERE account_id=$1`, [accountId]))!;
  const experience = completed - penalty;
  const index = experienceLevel(experience);
  const level = levels[index];
  return { firstClaim, level, next: levels[index + 1], completed, experience, held, remaining: Math.max(0, level.cap - held) };
}

export const deliveryDeadline = (order: Order) => order.rework_until ?? order.due_at;

export async function workerOrders(accountId: string) {
  return (await (await db()).query<Order>(`SELECT o.*,${firstOrderAtZeroSql} AS first_at_zero,${taskCodeSql} AS code
    FROM orders o JOIN tasks t ON t.id=o.task_id WHERE o.account_id=$1 ORDER BY o.created_at DESC`, [accountId])).rows;
}

export type MaterialReport = {
  id: string; order_id: string; location: string | null; note: string; attachment_name: string | null;
  remaining_ms: number; verdict: "void" | "resume" | null; reply: string | null;
};

export async function orderReports(orderId: string) {
  return (await (await db()).query<MaterialReport>(
    "SELECT *,remaining_ms::double precision AS remaining_ms FROM material_reports WHERE order_id=$1 ORDER BY created_at DESC", [orderId])).rows;
}

export async function materialQueue(id?: string) {
  return (await (await db()).query<MaterialReport & { code: string; title: string; username: string; material_url: string | null; preview_url: string | null; reviewer: string | null; created_at: Date; reviewed_at: Date | null }>(
    `SELECT r.*,r.remaining_ms::double precision AS remaining_ms,${taskCodeSql} AS code,o.title,o.material_url,o.preview_url,a.username,reviewer.username AS reviewer FROM material_reports r
    JOIN orders o ON o.id=r.order_id JOIN tasks t ON t.id=o.task_id JOIN accounts a ON a.id=o.account_id
    LEFT JOIN accounts reviewer ON reviewer.id=r.reviewed_by
    WHERE ($1::uuid IS NULL AND r.verdict IS NULL) OR r.id=$1 ORDER BY r.created_at`,[id??null])).rows;
}
