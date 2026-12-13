"use server";

import { refresh } from "next/cache";
import { run, type Result } from "@/lib/action-result";
import { requireAccount, requireAdmin } from "@/lib/auth";
import { lockCustomerOrder } from "@/lib/customer-orders";
import { db, first } from "@/lib/db";
import { field, id, InputError, optionalUrl, uuid } from "@/lib/input";
import { auditPlatform } from "@/lib/platform-audit";

function orderFields(data: FormData) {
  const title = field(data, "title", "订单名称", 120);
  const reference = field(data, "reference", "委托方订单编号", 60, true) || null;
  const instructions = field(data, "instructions", "制作要求", 3000, true) || null;
  const material = optionalUrl(data, "material_url", "素材链接");
  return { title, reference, instructions, material };
}

export async function submitCustomerOrder(_: Result, data: FormData) {
  return run(async () => {
    const customer = await requireAccount(["customer"]);
    const order = id(data);
    const { title, reference, instructions, material } = orderFields(data);
    await (await db()).transaction(async tx => {
      const values = [order, customer.id, title, reference, instructions, material];
      const created = await first(tx, `INSERT INTO customer_orders
        (id,customer_id,title,reference,instructions,material_url,self_submitted)
        VALUES($1,$2,$3,$4,$5,$6,true) ON CONFLICT (id) DO NOTHING RETURNING id`, values);
      if (created) {
        await auditPlatform(tx, customer.id, "委托方发布订单", order, title);
      } else if (!await first(tx, `SELECT id FROM customer_orders WHERE id=$1 AND customer_id=$2 AND self_submitted
        AND title=$3 AND reference IS NOT DISTINCT FROM $4 AND instructions IS NOT DISTINCT FROM $5
        AND material_url IS NOT DISTINCT FROM $6`, values)) {
        throw new InputError("该表单已提交，请重新打开发布页面");
      }
    });
    return "/customer?item=" + order + "&done=published";
  });
}

export async function saveCustomerOrder(_: Result, data: FormData) {
  return run(async () => {
    const actor = await requireAdmin();
    const order = data.has("id") ? id(data) : null;
    const customer = data.get("customer_id");
    if (!uuid(customer)) throw new InputError("请选择委托方账号");
    const { title, reference, instructions, material } = orderFields(data);
    await (await db()).transaction(async tx => {
      if (!await first(tx, "SELECT id FROM accounts WHERE id=$1 AND role='customer'", [customer])) {
        throw new InputError("找不到该委托方账号");
      }
      const existing = order ? await lockCustomerOrder(tx, order) : null;
      if (existing && existing.customer_id !== customer &&
          (existing.self_submitted || await first(tx, "SELECT id FROM tasks WHERE customer_order_id=$1 LIMIT 1", [order]))) {
        throw new InputError("委托方自行发布或已关联任务的订单不能更换委托方");
      }
      const result = await first<{ id: string }>(tx, order ? `UPDATE customer_orders
        SET customer_id=$2,title=$3,reference=$4,instructions=$5,material_url=$6,updated_at=clock_timestamp()
        WHERE id=$1 RETURNING id`
        : `INSERT INTO customer_orders(id,customer_id,title,reference,instructions,material_url)
        VALUES(coalesce($1::uuid,gen_random_uuid()),$2,$3,$4,$5,$6) RETURNING id`,
      [order, customer, title, reference, instructions, material]);
      if (!result) throw new InputError("未能保存该订单");
      await auditPlatform(tx, actor.id, order ? "更新委托方订单" : "发布委托方订单", result.id, title);
    });
    return "/admin?view=customer-orders&done=saved";
  });
}

export async function changeCustomerOrderStatus(_: Result, data: FormData): Promise<Result> {
  try {
    const actor = await requireAdmin();
    const order = id(data);
    const status = data.get("completed") === "yes" ? "completed" : "incomplete";
    await (await db()).transaction(async tx => {
      const current = await lockCustomerOrder(tx, order);
      if (current.status !== data.get("previous_status")) throw new InputError("订单状态已变更，请刷新后重试");
      if (current.status === status) return;
      await tx.query("UPDATE customer_orders SET status=$2,updated_at=clock_timestamp() WHERE id=$1", [order, status]);
      await auditPlatform(tx, actor.id, "修改委托方订单状态", order, status === "completed" ? "已完成" : "未完成");
    });
    refresh();
    return null;
  } catch (error) {
    if (error instanceof InputError) return { error: error.message };
    throw error;
  }
}
