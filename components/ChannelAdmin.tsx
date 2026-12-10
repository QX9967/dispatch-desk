import Link from "next/link";
import { Plus } from "lucide-react";
import { saveChannel, toggleChannel } from "@/app/channel-actions";
import { channels, registrationPath, type Channel } from "@/lib/recruiting";
import { amount, money } from "@/lib/records";
import { ActionForm } from "./ActionForm";
import { CopyInvite } from "./ChannelControls";
import { Empty, Status } from "./Records";

function ChannelForm({ channel }: { channel?: Channel }) {
  return <section className="surface body-section">
    <div className="row-head"><h2>{channel ? "编辑渠道" : "开通渠道"}</h2><Link className="external" href="/admin?view=channels">返回列表</Link></div>
    <ActionForm action={saveChannel}>
      {channel ? <input type="hidden" name="id" value={channel.owner_id} /> : <div className="form-grid">
        <label>链主账号<input name="username" autoCapitalize="none" maxLength={40} minLength={3} required /></label>
        <label>初始密码<input type="password" name="password" autoComplete="new-password" minLength={12} maxLength={128} required /></label>
      </div>}
      <label>渠道名称<input name="name" maxLength={60} defaultValue={channel?.name} required /></label>
      <div className="form-grid">
        <label>平台结算单价（元/人）<input name="rate" inputMode="decimal" defaultValue={amount(channel?.rate_cents ?? null)} required /></label>
        <label>链主收款微信<input name="wechat" maxLength={100} defaultValue={channel?.wechat} required /></label>
      </div>
      <p className="form-note">单价随新人注册锁定。调价从之后注册的人开始生效。</p>
      <button className="button">{channel ? "保存渠道" : "开通并生成主链接"}</button>
    </ActionForm>
  </section>;
}

export async function ChannelAdmin({ item }: { item?: string }) {
  const rows = await channels();
  const selected = rows.find(row => row.owner_id === item);
  return <>
    <div className="page-heading"><div><h1>渠道管理</h1><p>开通链主账号，设置结算单价和收款微信。</p></div>
      {!selected && item !== "new" && <Link className="button" href="/admin?view=channels&item=new"><Plus size={16} aria-hidden="true" />开通渠道</Link>}</div>
    {selected || item === "new" ? <ChannelForm channel={selected} /> : !rows.length ? <Empty>尚未开通招募渠道。</Empty> :
      <section className="surface payout-list" aria-label="招募渠道">{rows.map(row => <article className="payout-row" key={row.owner_id}>
        <div className="ledger-row">
          <div><h2>{row.name}</h2><p className="meta">链主账号 {row.username}　收款微信 {row.wechat}</p></div>
          <strong className="money">{money(row.rate_cents)}/人</strong>
          <Status value={row.active ? "approved" : "cancelled"} label={row.active ? "招募中" : "已暂停"} />
        </div>
        <div className="actions">
          <Link className="button secondary" href={`/admin?view=channels&item=${row.owner_id}`}>编辑渠道</Link>
          {row.active && <CopyInvite path={registrationPath(row.main_link)} />}
          <ActionForm action={toggleChannel}>
            <input type="hidden" name="id" value={row.owner_id} />
            <input type="hidden" name="enable" value={row.active ? "no" : "yes"} />
            <button className="button secondary">{row.active ? "暂停招募" : "恢复招募"}</button>
          </ActionForm>
        </div>
      </article>)}</section>}
  </>;
}
