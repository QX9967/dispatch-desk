import { RowNumber } from "@/components/RowNumber";
import Link from "next/link";
import { Plus } from "lucide-react";
import { saveChannel, toggleChannel } from "@/app/channel-actions";
import { channels, registrationPath, type Channel } from "@/lib/recruiting";
import { managedAccountPath } from "@/lib/managed-accounts";
import { Pagination } from "@/components/Pagination";
import { amount, money } from "@/lib/records";
import { ActionForm } from "./ActionForm";
import { CopyInvite } from "./ChannelControls";
import { Empty, Status } from "./Records";
import { ChannelCashFields } from "./admin/ChannelCashFields";
import { adminHref } from "./admin/AdminShell";

function ChannelForm({ channel }: { channel?: Channel }) {
  return <section className="surface body-section">
    <div className="row-head"><h2>{channel ? "编辑渠道" : "开通渠道"}</h2><div className="actions">
      {channel && <Link className="button secondary" href={managedAccountPath(channel.owner_id)}>管理账号</Link>}
      <Link className="button secondary" href="/admin?view=channels">返回列表</Link>
    </div></div>
    <ActionForm action={saveChannel}>
      {channel ? <input type="hidden" name="id" value={channel.owner_id} /> : <div className="form-grid">
        <label>链主账号<input name="username" autoCapitalize="none" maxLength={40} minLength={3} required /></label>
        <label>初始密码<input type="password" name="password" autoComplete="new-password" minLength={8} maxLength={128} required /></label>
      </div>}
      <label>渠道名称<input name="name" maxLength={60} defaultValue={channel?.name} required /></label>
      <ChannelCashFields initial={channel?.cash_enabled ?? false} rate={amount(channel?.rate_cents || null)} wechat={channel?.wechat ?? ""} />
      <button className="button">{channel ? "保存渠道" : "开通并生成招募链接"}</button>
    </ActionForm>
  </section>;
}

export async function ChannelAdmin({ item,page }: { item?: string; page:number }) {
  const {rows,pagination} = await channels(page,item);
  const selected = rows.find(row => row.owner_id === item);
  return <>
    <div className="page-heading"><div><h1>渠道管理</h1><p>开通链主账号并配置渠道结算方式。</p></div>
      {!selected && item !== "new" && <Link className="button" href="/admin?view=channels&item=new"><Plus size={16} aria-hidden="true" />开通渠道</Link>}</div>
    {selected || item === "new" ? <ChannelForm channel={selected} /> : !rows.length ? <Empty>尚未开通招募渠道。</Empty> :
      <section className="surface payout-list" aria-label="招募渠道">{rows.map((row, index) => {
        return <article className="payout-row" key={row.owner_id}>
        <div className="ledger-row">
          <div><h2><RowNumber ascending index={index} pagination={pagination} />{row.name}</h2><p className="meta">渠道商账号 {row.username}{row.cash_enabled && ` · 收款微信 ${row.wechat}`}</p>
            <p className="meta">{row.count} 位成员 · 累计合格 {row.total_seconds} 秒</p></div>
          <strong className="money">{row.cash_enabled ? money(row.rate_cents)+"/人" : "纯积分提成"}</strong>
          <Status value={row.active ? "approved" : "cancelled"} label={row.active ? "招募中" : "已暂停"} />
        </div>
        <div className="actions">
          <Link className="button secondary" href={`/admin?view=channels&item=${row.owner_id}`}>编辑渠道</Link>
          <Link className="button secondary" href={adminHref("people", {team:row.owner_id})}>查看成员</Link>
          {row.active && <CopyInvite path={registrationPath(row.main_link)} />}
          <ActionForm action={toggleChannel}>
            <input type="hidden" name="id" value={row.owner_id} />
            <input type="hidden" name="enable" value={row.active ? "no" : "yes"} />
            <button className="button secondary">{row.active ? "暂停招募" : "恢复招募"}</button>
          </ActionForm>
        </div>
        </article>;
      })}</section>}
    {!selected && item !== "new" && <Pagination pagination={pagination} />}
  </>;
}
