import { queryPage } from "./pagination";
import { db, type Sql } from "./db";
import { taskCodeSql } from "./records";

export async function auditPlatform(sql: Sql, actor: string, action: string, target: string, note?: string | null) {
  await sql.query("INSERT INTO platform_audit (actor_id,action,target,note) VALUES ($1,$2,$3,$4)", [actor, action, target, note ?? null]);
}

export async function platformAudit(page: number) {
  return queryPage<{ id: string; created_at: Date; username: string; action: string; target: string; note: string | null;
    import_number: string | null; code: string | null }>(await db(), page,
    `SELECT e.*,a.username,t.import_number,${taskCodeSql} AS code FROM platform_audit e JOIN ledger_members a ON a.id=e.actor_id
    LEFT JOIN tasks t ON t.import_number IS NOT NULL AND e.target=t.id::text AND e.action='模拟·发布任务'
    ORDER BY e.created_at DESC,e.id DESC`);
}
