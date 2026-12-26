import type { Sql } from "./db";

export async function auditPlatform(sql: Sql, actor: string, action: string, target: string, note?: string | null) {
  await sql.query("INSERT INTO platform_audit (actor_id,action,target,note) VALUES ($1,$2,$3,$4)", [actor, action, target, note ?? null]);
}
