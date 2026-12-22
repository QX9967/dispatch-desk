"use server";

import { requireAdmin } from "@/lib/auth";
import { run, type Result } from "@/lib/action-result";
import { db, type Sql } from "@/lib/db";
import { InputError, uuid } from "@/lib/input";
import { auditPlatform } from "@/lib/platform-audit";
import { DeletionConflict, deletionKinds, isDeletionKind, permanentlyDelete } from "@/lib/permanent-deletion";
import { discardAttachment } from "@/lib/storage";

// Storage is outside PostgreSQL. Delete only after commit and keep failures queued for retry.
async function drainFiles(sql: Sql) {
  const { rows } = await sql.query<{attachment_key:string}>("SELECT attachment_key FROM pending_file_deletions");
  for (let i=0;i<rows.length;i+=8) {
    const keys = rows.slice(i,i+8).map(row => row.attachment_key);
    const results = await Promise.allSettled(keys.map(discardAttachment));
    await sql.query("DELETE FROM pending_file_deletions WHERE attachment_key=ANY($1::uuid[])",
      [keys.filter((_,index) => results[index].status === "fulfilled")]);
  }
}

export async function retryFileDeletion(_: Result) {
  return run(async () => {
    await requireAdmin();
    await drainFiles(await db());
    return "/admin?view=deletion";
  });
}

export async function deletePermanently(_: Result, data: FormData) {
  return run(async () => {
    const actor = await requireAdmin();
    const kind = data.get("kind");
    const ids = data.getAll("id");
    if ((kind !== "accounts" && !isDeletionKind(kind)) || !ids.length || ids.length>40 || !ids.every(uuid) || new Set(ids).size !== ids.length) {
      throw new InputError("请选择有效的记录");
    }
    if (data.get("confirmation") !== "永久删除") throw new InputError("请输入“永久删除”确认操作");
    const sql = await db();
    try {
      await sql.transaction(async tx => {
        const result = await permanentlyDelete(tx,kind,ids);
        const label = kind === "accounts" ? "账号" : deletionKinds[kind];
        for (const id of ids) await auditPlatform(tx,actor.id,"永久删除"+label,id,
          `本批共 ${ids.length} 项，委托方订单 ${result.clients}，任务 ${result.tasks}，领取记录 ${result.orders}，提交 ${result.submissions}`);
      });
    } catch (error) {
      if (error instanceof DeletionConflict || ["23503","40P01","40001"].includes((error as {code:string}).code)) {
        throw new InputError("关联数据已变化，本次未删除任何记录，请刷新后重新核对。");
      }
      throw error;
    }
    await drainFiles(sql).catch(() => console.error("Pending attachment deletion needs retry"));
    return kind === "accounts" ? "/admin?view=accounts&done=purged" : "/admin?view=deletion&kind="+kind+"&done=purged";
  });
}
