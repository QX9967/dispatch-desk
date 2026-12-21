"use server";

import { enqueueNotice, finishNotices } from "@/lib/operations-mail";
import { auditPlatform } from "@/lib/platform-audit";
import { requireAccount, requireAdmin } from "@/lib/auth";
import { run, type Result } from "@/lib/action-result";
import { db, first } from "@/lib/db";
import { field, id, InputError } from "@/lib/input";
import { attachment, saveAttachment } from "@/lib/storage";

const orderPage = (order: string, done: string) => `/?view=orders&item=${order}&done=${done}`;

export async function acceptMaterial(_: Result, data: FormData) {
  return run(async () => {
    const account = await requireAccount(["worker"]);
    const order = id(data);
    const changed = await first<{ status: string }>(await db(), `UPDATE orders
      SET status=CASE WHEN due_at<=clock_timestamp() THEN 'expired' ELSE 'claimed' END
      WHERE id=$1 AND account_id=$2 AND status='inspection' AND duration_seconds IS NOT NULL RETURNING status`, [order, account.id]);
    if (!changed) throw new InputError("当前订单无法确认素材，请刷新后查看状态");
    if (changed.status === "expired") return `/?view=orders&item=${order}`;
    return orderPage(order, "material-ok");
  });
}

export async function reportMaterial(_: Result, data: FormData) {
  return run(async () => {
    const account = await requireAccount(["worker"]);
    const order = id(data);
    const location = field(data, "location", "异常位置", 160, true);
    const note = field(data, "note", "问题说明", 1000);
    const file = attachment(data);
    if (!location && !file) throw new InputError("请提供异常位置或附件");
    const reported = await (await db()).transaction(async tx => {
      const current = await first<{ status: string }>(tx, `SELECT status FROM orders
        WHERE id=$1 AND account_id=$2 AND duration_seconds IS NOT NULL
        AND status IN ('inspection','claimed') FOR UPDATE`, [order, account.id]);
      if (!current) throw new InputError("当前订单无法申请打回");
      const remaining = await first<{ ms: number }>(tx, `SELECT greatest(0,ceil(extract(epoch FROM (due_at-clock_timestamp()))*1000))::double precision AS ms FROM orders WHERE id=$1`, [order]);
      if (!remaining?.ms) {
        await tx.query("UPDATE orders SET status='expired' WHERE id=$1", [order]);
        return false;
      }
      const key = file ? await saveAttachment(file) : null;
      const report = await first<{ id: string }>(tx, `INSERT INTO material_reports(order_id,previous_status,remaining_ms,location,note,attachment_key,attachment_name)
        VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id`, [order, current.status, remaining.ms, location || null, note, key, file?.name ?? null]);
      if (!report) throw new Error("Missing material report");
      await enqueueNotice(tx, { kind: "materials", targetId: report.id });
      await tx.query("UPDATE orders SET status='material_review' WHERE id=$1", [order]);
      return true;
    });
    if (!reported) return `/?view=orders&item=${order}`;
    return orderPage(order, "material-reported");
  });
}

export async function reviewMaterial(_: Result, data: FormData) {
  return run(async () => {
    const actor = await requireAdmin();
    const reportId = id(data);
    const verdict = data.get("decision");
    if (verdict !== "void" && verdict !== "resume") throw new InputError("请选择复核结论");
    const reply = field(data, "reply", "处理说明", 1000);
    await (await db()).transaction(async tx => {
      const current = await first<{ id: string }>(tx, `SELECT o.id FROM orders o JOIN material_reports r ON r.order_id=o.id
        WHERE r.id=$1 AND r.verdict IS NULL AND o.status='material_review' FOR UPDATE OF o`, [reportId]);
      if (!current) throw new InputError("申请已处理");
      const report = await first<{ previous_status: string; remaining_ms: number }>(tx, `UPDATE material_reports
        SET verdict=$2,reply=$3,reviewed_by=$4,reviewed_at=clock_timestamp() WHERE id=$1 AND verdict IS NULL
        RETURNING previous_status,remaining_ms`, [reportId, verdict, reply, actor.id]);
      if (!report) throw new InputError("申请已处理");
      await tx.query(`UPDATE orders SET status=$2,
        due_at=CASE WHEN $2='material_void' THEN due_at ELSE clock_timestamp()+$3::double precision*interval '1 millisecond' END
        WHERE id=$1`, [current.id, verdict === "void" ? "material_void" : report.previous_status, report.remaining_ms]);
      await finishNotices(tx, reportId, "materials");
      await auditPlatform(tx,actor.id,"处理素材异常",reportId,reply);
    });
    return "/admin?view=materials&item="+reportId+"&done=reviewed";
  });
}
