import { taskCodeSql } from "./records";
import { db, first, type Sql } from "./db";
import { InputError, uuid } from "./input";
import { referralsPageSize } from "./recruiting";

export const customerOrderStatuses = {
  incomplete: "未完成", completed: "已完成",
} as const;

export type CustomerOrderStatus = keyof typeof customerOrderStatuses;
export type CustomerOrder = {
  id: string; title: string; reference: string | null; status: CustomerOrderStatus;
  instructions: string | null; material_url: string | null; created_at: Date; task_count: number;
};
type PlatformOrder = CustomerOrder & { customer_id: string; customer_name: string; updated_at: Date; self_submitted: boolean };

const fields = "o.id,o.title,o.reference,o.status,o.created_at,o.instructions,o.material_url";
const customerFields = `${fields},(SELECT count(*)::int FROM tasks WHERE customer_order_id=o.id AND deleted_at IS NULL AND NOT is_draft) AS task_count`;
const orders = `SELECT ${fields},o.updated_at,o.self_submitted,a.id AS customer_id,coalesce(a.display_name,a.username) AS customer_name,
    (SELECT count(*)::int FROM tasks WHERE customer_order_id=o.id) AS task_count
  FROM customer_orders o JOIN accounts a ON a.id=o.customer_id`;

export async function customerOrders(customer: string, page: number) {
  const { rows } = await (await db()).query<CustomerOrder>(`SELECT ${customerFields} FROM customer_orders o
    WHERE o.customer_id=$1 ORDER BY o.created_at DESC,o.id LIMIT $2 OFFSET $3`,
  [customer, referralsPageSize + 1, (page - 1) * referralsPageSize]);
  return { rows: rows.slice(0, referralsPageSize), more: rows.length > referralsPageSize };
}

export async function customerOrder(customer: string, order: string) {
  return first<CustomerOrder>(await db(), `SELECT ${customerFields} FROM customer_orders o
    WHERE o.customer_id=$1 AND o.id=$2`, [customer, order]);
}

type TaskSummary = { id: string; title: string; code: string };

export async function linkedTasks(order: string, customer: string | null) {
  return (await (await db()).query<TaskSummary & { progress: string }>(`
    SELECT t.id,t.title,${taskCodeSql} AS code,CASE
      WHEN t.deleted_at IS NOT NULL THEN '已删除'
      WHEN t.is_draft THEN '草稿'
      WHEN stats.approved >= t.capacity THEN '已验收'
      WHEN stats.working > 0 THEN '制作中'
      WHEN stats.pending > 0 THEN '待验收'
      WHEN stats.approved > 0 THEN '部分验收'
      WHEN t.active AND t.claim_until > now() AND stats.taken < t.capacity THEN '待领取'
      WHEN NOT t.active THEN '已下架'
      ELSE '已结束' END AS progress
    FROM tasks t JOIN customer_orders c ON c.id=t.customer_order_id
    CROSS JOIN LATERAL (
      SELECT count(*) FILTER (WHERE status='approved') AS approved,
        count(*) FILTER (WHERE status IN ('inspection','claimed','material_review','rework')) AS working,
        count(*) FILTER (WHERE status IN ('pending','disputed')) AS pending,
        count(*) FILTER (WHERE status NOT IN ('cancelled','expired')) AS taken
      FROM orders WHERE task_id=t.id
        AND NOT (duration_seconds IS NOT NULL AND status IN ('inspection','claimed') AND due_at<=now())
    ) stats
    WHERE c.id=$1 AND ($2::uuid IS NULL OR (c.customer_id=$2 AND NOT t.is_draft AND t.deleted_at IS NULL))
    ORDER BY t.created_at DESC,t.id`, [order, customer])).rows;
}

export async function taskOrderOptions() {
  return (await (await db()).query<Pick<PlatformOrder, "id" | "title" | "reference" | "customer_name" | "customer_id" | "status">>(`
    SELECT o.id,o.title,o.reference,o.customer_id,o.status,coalesce(a.display_name,a.username) AS customer_name
    FROM customer_orders o JOIN accounts a ON a.id=o.customer_id
    ORDER BY o.status='completed',o.created_at DESC,o.id`)).rows;
}

export async function lockCustomerOrder(tx: Sql, order: unknown) {
  if (!uuid(order)) throw new InputError("请选择委托方订单");
  const row = await first<{ customer_id: string; status: string; self_submitted: boolean }>(tx,
    "SELECT customer_id,status,self_submitted FROM customer_orders WHERE id=$1 FOR UPDATE", [order]);
  if (!row) throw new InputError("找不到该委托方订单");
  return row;
}

export async function platformCustomerOrders(status: string, page: number) {
  const { rows } = await (await db()).query<PlatformOrder>(`SELECT * FROM (${orders}) o
    WHERE ($1='' OR status=$1)
    ORDER BY created_at DESC,id LIMIT $2 OFFSET $3`, [status, referralsPageSize + 1, (page - 1) * referralsPageSize]);
  return { rows: rows.slice(0, referralsPageSize), more: rows.length > referralsPageSize };
}

export async function platformCustomerOrder(id: string) {
  return first<PlatformOrder>(await db(), `${orders} WHERE o.id=$1`, [id]);
}

export async function customerOptions() {
  return (await (await db()).query<{ id: string; username: string; name: string }>(`
    SELECT id,username,coalesce(display_name,username) AS name FROM accounts
    WHERE role='customer' ORDER BY name,username`)).rows;
}
