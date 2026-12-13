"use server";

import { enqueueNotice, finishNotices } from "@/lib/operations-mail";
import type { File } from "node:buffer";
import { run, type Result } from "@/lib/action-result";
import { currentAccount, requireAdmin } from "@/lib/auth";
import { auditPlatform } from "@/lib/platform-audit";
import { db, first } from "@/lib/db";
import { field, id, InputError } from "@/lib/input";
import { attachment, discardAttachment, saveAttachment } from "@/lib/storage";

const ticketUrl = (id: string) => "/support?ticket=" + id;

async function imageType(file: File) {
  const bytes = Buffer.from(await file.slice(0, 16).arrayBuffer());
  if (bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return "image/png";
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return "image/jpeg";
  if (bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  if (/^GIF8[79]a$/.test(bytes.toString("ascii", 0, 6))) return "image/gif";
  throw new InputError("请上传 PNG、JPG、WebP 或 GIF 格式的问题图片");
}

function contactField(data: FormData) {
  const contact = field(data, "contact", "邮箱或手机号", 160).trim();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact)) return contact;
  const phone = contact.replace(/[\s()-]/g, "");
  if (/^\+?[1-9]\d{6,14}$/.test(phone)) return phone;
  throw new InputError("请输入有效的邮箱或手机号");
}

export async function submitSupportTicket(_: Result, data: FormData) {
  return run(async () => {
    const [account, sql] = await Promise.all([currentAccount(), db()]);
    if (account?.role === "customer") throw new InputError("当前账号没有此操作权限");
    const ticket = id(data);
    const accountId = account?.id ?? null;
    const category = data.get("category") ?? "support";
    if (category !== "support" && category !== "feedback") throw new InputError("请选择有效的工单类型");
    const contact = contactField(data);
    const description = field(data, "description", "问题描述", 4000);
    const file = attachment(data);
    const type = file ? await imageType(file) : null;
    const save = file ? await saveAttachment(file) : null;
    const inserted = await sql.transaction(async tx => {
      const row = await first(tx, `INSERT INTO support_tickets
        (id,account_id,contact,description,attachment_key,attachment_name,image_type,category)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (id) DO NOTHING RETURNING id`,
      [ticket, accountId, contact, description, save, file?.name ?? null, type, category]);
      if (row) await enqueueNotice(tx, { kind: category, targetId: ticket });
      return row;
    }).catch(async error => {
      // The write may have reached the database even if the connection failed.
      if (save) await sql.query("SELECT 1 FROM support_tickets WHERE attachment_key=$1", [save])
        .then(result => result.rows.length ? undefined : discardAttachment(save))
        .catch(() => undefined);
      throw error;
    });
    if (!inserted) {
      if (save) await discardAttachment(save);
      const existing = await first(sql, `SELECT id FROM support_tickets WHERE id=$1 AND
        account_id IS NOT DISTINCT FROM $2::uuid AND contact=$3 AND description=$4 AND category=$5`, [ticket, accountId, contact, description, category]);
      if (!existing) throw new InputError("此工单表单已提交，请重新打开后再创建工单");
    }
    return ticketUrl(ticket);
  });
}

export async function resolveSupportTicket(_: Result, data: FormData) {
  return run(async () => {
    const actor = await requireAdmin();
    const ticket = id(data);
    const resolution = field(data, "resolution", "处理说明", 4000);
    await (await db()).transaction(async tx => {
      const updated = await first(tx, `UPDATE support_tickets SET resolution=$2,resolved_at=now(),resolved_by=$3
        WHERE id=$1 AND resolved_at IS NULL RETURNING id`, [ticket, resolution, actor.id]);
      if (!updated) throw new InputError("工单已处理或不存在");
      await finishNotices(tx, ticket, "support", "feedback");
      await auditPlatform(tx,actor.id,"处理使用帮助工单",ticket);
    });
    return "/admin?view=support&item=" + ticket + "&done=reviewed";
  });
}
