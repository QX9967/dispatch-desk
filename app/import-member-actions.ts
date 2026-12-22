"use server";

import { requireAdmin } from "@/lib/auth";
import { run, type Result } from "@/lib/action-result";
import { db, first } from "@/lib/db";
import { id, InputError, uuid } from "@/lib/input";
import { auditPlatform } from "@/lib/platform-audit";

export async function linkImportMember(_: Result, data: FormData) {
  return run(async () => {
    const actor = await requireAdmin();
    const order = id(data);
    const current = data.get("current");
    const member = data.get("member");
    if ((current !== "" && !uuid(current)) || (member !== "" && !uuid(member)) || member === current) {
      throw new InputError("请选择需要关联的成员。");
    }
    await (await db()).transaction(async tx => {
      const target = member ? await first<{ username: string }>(tx,
        "SELECT username FROM accounts WHERE id=$1 AND enabled AND role='worker' FOR SHARE",[member]) : null;
      if (member && !target) throw new InputError("成员不存在或已停用，请重新选择。");
      const source = await first<{ username: string | null }>(tx,`
        SELECT a.username FROM orders o LEFT JOIN accounts a ON a.id=o.linked_member_id
        WHERE o.id=$1 AND o.account_id IS NULL AND o.import_member_id IS NOT NULL AND o.status='approved'
          AND o.point_tenths IS NOT NULL AND o.linked_member_id IS NOT DISTINCT FROM $2::uuid
          AND NOT EXISTS (SELECT FROM ledger_orders saved WHERE saved.id=o.id)
        FOR UPDATE OF o`, [order,current || null]);
      if (!source) throw new InputError("订单归属或状态已变化，请刷新后重试。");
      await tx.query("UPDATE orders SET linked_member_id=$2 WHERE id=$1",[order,member || null]);
      await auditPlatform(tx,actor.id,member ? "关联历史订单成员" : "解除历史订单关联",order,
        [source.username ?? "未关联",target?.username ?? "未关联"].join(" → "));
    });
    return "/admin?view=points&item="+order+"&done=saved";
  });
}
