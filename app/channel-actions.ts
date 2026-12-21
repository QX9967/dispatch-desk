"use server";

import { run, type Result } from "@/lib/action-result";
import { createManagedAccount, requireAccount, requireAdmin } from "@/lib/auth";
import { auditPlatform } from "@/lib/platform-audit";
import { db, first } from "@/lib/db";
import { channelMilestone, issueChannelPoints } from "@/lib/channel-points";
import { cents, field, id, InputError, passwordField, shanghaiDate, usernameField } from "@/lib/input";

const channelDesk = "/admin?view=channels";
const channelLedger = "/admin?view=payouts&ledger=channels";

export async function saveChannel(_: Result, data: FormData) {
  return run(async () => {
    const actor = await requireAdmin();
    const cash = data.get("cash_enabled") === "yes";
    const rate = cash ? cents(data, "rate", "平台结算单价") : 0;
    if (cash && !rate) throw new InputError("平台结算单价须大于 0");
    const name = field(data, "name", "渠道名称", 60);
    const wechat = cash ? field(data, "wechat", "链主收款微信", 100) : "";
    const sql = await db();
    if (data.has("id")) {
      const owner = id(data);
      const updated = await first(sql, `UPDATE recruiting_channels SET name=$1,cash_enabled=$2,
        rate_cents=CASE WHEN $2 THEN $3 ELSE rate_cents END,wechat=CASE WHEN $2 THEN $4 ELSE wechat END
        WHERE owner_id=$5 RETURNING owner_id`, [name, cash, rate, wechat, owner]);
      if (!updated) throw new InputError("渠道不存在");
      return channelDesk + "&done=saved";
    }
    await sql.transaction(async tx => {
      const username = usernameField(data);
      const owner = await createManagedAccount(tx, username, passwordField(data, "partner"), "partner");
      await tx.query("INSERT INTO recruiting_channels(owner_id,name,rate_cents,wechat,cash_enabled) VALUES ($1,$2,$3,$4,$5)", [owner, name, rate, wechat, cash]);
      await tx.query("INSERT INTO recruiting_links(owner_id,name) VALUES ($1,'招募链接')", [owner]);
      await auditPlatform(tx, actor.id, "开通渠道商账号", owner, username);
    });
    return channelDesk + "&done=created";
  });
}

export async function toggleChannel(_: Result, data: FormData) {
  return run(async () => {
    await requireAccount(["admin"]);
    const updated = await first(await db(), "UPDATE recruiting_channels SET active=$2 WHERE owner_id=$1 RETURNING owner_id", [id(data), data.get("enable") === "yes"]);
    if (!updated) throw new InputError("渠道不存在");
    return channelDesk + "&done=saved";
  });
}

export async function saveSubLink(_: Result, data: FormData) {
  return run(async () => {
    const partner = await requireAccount(["partner"]);
    const name = field(data, "name", "分链接名称", 60);
    return (await db()).transaction(async tx => {
      const channel = await first<{ cash_enabled: boolean }>(tx,"SELECT cash_enabled FROM recruiting_channels WHERE owner_id=$1 FOR SHARE",[partner.id]);
      if (!channel) throw new InputError("渠道不存在");
      const cap = channel.cash_enabled ? cents(data, "cap", "下游单人成本上限") : null;
      if (channel.cash_enabled && cap === null) throw new InputError("请填写下游单人成本上限");
      if (!data.has("id")) {
        await tx.query("INSERT INTO recruiting_links(owner_id,name,cost_cap_cents) VALUES ($1,$2,$3)", [partner.id, name, cap ?? 0]);
        return "/partner?view=recruiting&done=created";
      }
      const link = id(data);
      const updated = await first(tx, `UPDATE recruiting_links SET name=$1,cost_cap_cents=coalesce($2,cost_cap_cents)
        WHERE id=$3 AND owner_id=$4 AND cost_cap_cents IS NOT NULL RETURNING id`, [name, cap, link, partner.id]);
      if (!updated) throw new InputError("分链接不存在");
      return `/partner?view=recruiting&link=${link}&done=saved`;
    });
  });
}

export async function confirmChannelPointIssue(_: Result, data: FormData) {
  return run(async () => {
    const actor = await requireAdmin();
    const milestone = channelMilestone(field(data, "milestone", "流水类型", 4));
    if (milestone === null) throw new InputError("流水类型无效");
    const order = id(data);
    const reference = field(data,"reference","兑换编号",120);
    await (await db()).transaction(async tx => {
      await issueChannelPoints(order, milestone, actor.id, reference, tx);
      await auditPlatform(tx,actor.id,milestone ? "登记里程碑奖励兑换" : "登记渠道积分兑换",order,reference);
    });
    return data.get("source") === "calculation" ? "/admin?view=points&item="+order+"&done=points-issued" : "/admin?view=payouts&ledger=points&done=points-issued";
  });
}

export async function startChannelBatch(_: Result, data: FormData) {
  return run(async () => {
    const actor = await requireAdmin();
    const owner = id(data);
    const batchId = await (await db()).transaction(async tx => {
      const channel = await first<{ wechat: string }>(tx, "SELECT wechat FROM ledger_channels WHERE owner_id=$1 FOR UPDATE", [owner]);
      if (!channel) throw new InputError("渠道不存在");
      if (await first(tx, "SELECT id FROM recruiting_batches WHERE owner_id=$1 AND paid_at IS NULL", [owner])) {
        throw new InputError("已有待确认的微信批次，请先查账并完成该批次");
      }
      const batch = await first<{ id: string }>(tx, "INSERT INTO recruiting_batches(owner_id,wechat,handled_by) VALUES ($1,$2,$3) RETURNING id",
        [owner, channel.wechat, actor.id]);
      if (!batch) throw new Error("Channel batch insert returned no row");
      const assigned = await first(tx, `UPDATE recruiting_referrals r SET batch_id=$1 FROM recruiting_links l
        WHERE l.id=r.link_id AND l.owner_id=$2 AND r.rate_cents>0 AND r.approved_at IS NOT NULL AND r.batch_id IS NULL RETURNING r.account_id`, [batch.id, owner]);
      const archived = await first(tx, "UPDATE retired_referrals SET batch_id=$1 WHERE owner_id=$2 AND batch_id IS NULL RETURNING account_id", [batch.id,owner]);
      if (!assigned && !archived) throw new InputError("当前没有可纳入批次的招募费用");
      return batch.id;
    });
    return `${channelLedger}&batch=${batchId}&done=started`;
  });
}

export async function confirmChannelBatch(_: Result, data: FormData) {
  return run(async () => {
    const actor = await requireAdmin();
    const batch = id(data);
    const reference = field(data, "reference", "微信转账流水", 120);
    const paidAt = data.get("paid_at") ? shanghaiDate(data, "paid_at", "实际付款时间") : null;
    const status = await (await db()).transaction(async tx => {
      const row = await first<{ handled_by: string; paid_at: Date | null; earliest_paid_at: Date }>(tx, `SELECT b.handled_by,b.paid_at,
        (SELECT date_trunc('minute',max(r.approved_at)) FROM ledger_referrals r WHERE r.batch_id=b.id) AS earliest_paid_at
        FROM recruiting_batches b WHERE b.id=$1 FOR UPDATE`, [batch]);
      if (!row || row.handled_by !== actor.id || row.paid_at) throw new InputError("请由该批次的经办人确认未结清的批次");
      if (paidAt && (new Date(paidAt) < new Date(row.earliest_paid_at) || new Date(paidAt) > new Date())) {
        throw new InputError("实际付款时间应在本批最后一位试做通过之后，且不能晚于当前时间");
      }
      return first(tx, "UPDATE recruiting_batches SET paid_at=coalesce($2::timestamptz,now()),reference=$3 WHERE id=$1 RETURNING id",
        [batch, paidAt, reference]);
    }).catch(error => {
      if (error?.code === "23505") throw new InputError("此微信转账流水已登记");
      throw error;
    });
    if (!status) throw new InputError("批次不存在");
    return `${channelLedger}&batch=${batch}&done=paid`;
  });
}
