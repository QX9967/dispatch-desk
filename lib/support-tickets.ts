import { db, first } from "./db";

export const ticketCategories = { support: "问题求助", feedback: "功能反馈" };
type TicketSummary = { category: keyof typeof ticketCategories; id: string; description: string; created_at: Date; resolved_at: Date | null };
export type SupportTicket = TicketSummary & {
  account_id: string | null; username: string | null; contact: string;
  attachment_name: string | null; resolution: string | null; operator: string | null;
};

const pageSize = 30;

export const supportReference = (id: string) => "TK-" + id.slice(0, 8).toUpperCase();

export async function supportReceipt(id: string, accountId: string | null) {
  return first<{ category: keyof typeof ticketCategories; id: string; created_at: Date; resolved_at: Date | null; resolution: string | null }>(await db(), `
    SELECT id,category,created_at,resolved_at,CASE WHEN account_id=$2 THEN resolution END AS resolution
    FROM support_tickets WHERE id=$1 AND (account_id=$2 OR account_id IS NULL)`, [id, accountId]);
}

export async function recentSupportTickets(accountId: string) {
  return (await (await db()).query<TicketSummary>(`SELECT id,category,description,created_at,resolved_at
    FROM support_tickets WHERE account_id=$1 ORDER BY created_at DESC,id DESC LIMIT 20`, [accountId])).rows;
}

export async function supportQueue(state: string, page: number) {
  const { rows } = await (await db()).query<TicketSummary & { username: string | null }>(`
    SELECT t.id,t.category,t.description,t.created_at,t.resolved_at,a.username
    FROM support_tickets t LEFT JOIN accounts a ON a.id=t.account_id
    WHERE CASE $1 WHEN 'resolved' THEN t.resolved_at IS NOT NULL WHEN 'all' THEN true ELSE t.resolved_at IS NULL END
    ORDER BY t.created_at DESC,t.id DESC LIMIT $2 OFFSET $3`, [state, pageSize + 1, (page - 1) * pageSize]);
  return { rows: rows.slice(0, pageSize), more: rows.length > pageSize };
}

export async function supportTicket(id: string) {
  return first<SupportTicket>(await db(), `SELECT t.id,t.category,t.account_id,t.contact,t.description,t.created_at,t.resolved_at,t.attachment_name,
    t.resolution,a.username,o.username AS operator FROM support_tickets t
    LEFT JOIN accounts a ON a.id=t.account_id
    LEFT JOIN accounts o ON o.id=t.resolved_by WHERE t.id=$1`, [id]);
}
