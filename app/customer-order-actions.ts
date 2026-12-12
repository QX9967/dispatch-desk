"use server";

import { run, type Result } from "@/lib/action-result";
import { requireAdmin } from "@/lib/auth";
import { customerOrderStatuses } from "@/lib/customer-orders";
import { db, first } from "@/lib/db";
import { field, id, InputError, uuid } from "@/lib/input";
import { auditPlatform } from "@/lib/platform-audit";

export async function saveCustomerOrder(_: Result, data: FormData) {
  return run(async () => {
    const actor = await requireAdmin();
    const order = data.has("id") ? id(data) : null;
    const customer = data.get("customer_id");
    if (!uuid(customer)) throw new InputError("请选择委托方账号");
    const title = field(data, "title", "订单名称", 120);
    const reference = field(data, "reference", "委托方订单编号", 60, true) || null;
    const status = order ? data.get("status") : "incomplete";
    if (typeof status !== "string" || !Object.hasOwn(customerOrderStatuses, status)) throw new InputError("请选择订单状态");
    await (await db()).transaction(async tx => {
      if (!await first(tx, "SELECT id FROM accounts WHERE id=$1 AND role='customer'", [customer])) {
        throw new InputError("找不到该委托方账号");
      }
      const existing = order ? await first<{ status: string }>(tx,
        "SELECT status FROM customer_orders WHERE id=$1 FOR UPDATE", [order]) : null;
      if (order && !existing) throw new InputError("找不到该订单");
      if (existing && data.get("previous_status") !== existing.status) throw new InputError("订单进度已被更新，请刷新页面后重试");
      const result = await first<{ id: string }>(tx, order ? `UPDATE customer_orders
        SET customer_id=$2,title=$3,reference=$4,status=$5,updated_at=clock_timestamp() WHERE id=$1 RETURNING id`
        : `INSERT INTO customer_orders(id,customer_id,title,reference,status)
        VALUES(coalesce($1::uuid,gen_random_uuid()),$2,$3,$4,$5) RETURNING id`, [order, customer, title, reference, status]);
      if (!result) throw new InputError("未能保存该订单");
      await auditPlatform(tx, actor.id, order ? "更新委托方订单" : "发布委托方订单", result.id, title);
    });
    return "/admin?view=customer-orders&done=saved";
  });
}
