import { db, first } from "./db";
import { referralsPageSize } from "./recruiting";

export const customerOrderStatuses = {
  incomplete: "未完成", completed: "已完成",
} as const;

export type CustomerOrderStatus = keyof typeof customerOrderStatuses;
export type CustomerOrder = {
  id: string; title: string; reference: string | null; status: CustomerOrderStatus;
};
type PlatformOrder = CustomerOrder & { customer_id: string; customer_name: string; updated_at: Date };

const fields = "o.id,o.title,o.reference,o.status";
const orders = `SELECT ${fields},o.created_at,o.updated_at,a.id AS customer_id,coalesce(a.display_name,a.username) AS customer_name
  FROM customer_orders o JOIN accounts a ON a.id=o.customer_id`;

export async function customerOrders(customer: string, page: number) {
  const { rows } = await (await db()).query<CustomerOrder>(`SELECT ${fields} FROM customer_orders o
    WHERE o.customer_id=$1 ORDER BY o.created_at DESC,o.id LIMIT $2 OFFSET $3`,
  [customer, referralsPageSize + 1, (page - 1) * referralsPageSize]);
  return { rows: rows.slice(0, referralsPageSize), more: rows.length > referralsPageSize };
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
