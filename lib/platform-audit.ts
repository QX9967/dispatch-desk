import { db, type Sql } from "./db";

export async function auditPlatform(sql: Sql, actor: string, action: string, target: string, note?: string | null) {
  await sql.query("INSERT INTO platform_audit (actor_id,action,target,note) VALUES ($1,$2,$3,$4)", [actor, action, target, note ?? null]);
}

export async function platformAudit(page: number) {
  const { rows } = await (await db()).query<{ id: string; created_at: Date; username: string; action: string; target: string; note: string | null }>(
    `SELECT e.*,a.username FROM platform_audit e JOIN accounts a ON a.id=e.actor_id
    ORDER BY e.created_at DESC,e.id DESC LIMIT 41 OFFSET $1`, [(page - 1) * 40]);
  return { rows: rows.slice(0, 40), more: rows.length > 40 };
}
