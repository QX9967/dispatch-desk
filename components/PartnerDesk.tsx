import Link from "next/link";
import { Link2, Plus } from "lucide-react";
import { saveSubLink } from "@/app/channel-actions";
import { channelLinks, channelReferrals, type RecruitingLink } from "@/lib/recruiting";
import { amount, money } from "@/lib/records";
import { ActionForm } from "./ActionForm";
import { RefreshChannel } from "./ChannelControls";
import { InviteActions } from "./partner/PartnerOverview";
import { Status } from "./Records";
import { ReferralList } from "./ReferralList";

function SubLinkForm({ link, back, cash }: { link?: RecruitingLink; back: string; cash: boolean }) {
  return <section className="surface body-section">
    <div className="row-head"><h2>{link ? "编辑分链接" : "创建分链接"}</h2><Link className="external" href={back}>返回</Link></div>
    <ActionForm action={saveSubLink}>
      {link && <input type="hidden" name="id" value={link.id} />}
      <div className="form-grid">
        <label>分链接名称<input name="name" defaultValue={link?.name} maxLength={60} required /></label>
        {cash && <label>下游单人成本上限（元）<input name="cap" inputMode="decimal" defaultValue={amount(link?.cost_cap_cents ?? null)} required /></label>}
      </div>
      {cash && <p className="form-note">下游费用由链主自行处理。平台仍按约定单价结算。</p>}
      <button className="button">{link ? "保存分链接" : "生成分链接"}</button>
    </ActionForm>
  </section>;
}

export async function PartnerDesk({ owner, name, active, cash, linkId, edit, page, done }: {
  owner: string; name: string; active: boolean; cash: boolean; linkId?: string; edit?: string; page: number; done?: string;
}) {
  const links = await channelLinks(owner);
  const link = links.find(item => item.id === linkId);
  const editing = link && link.cost_cap_cents !== null && edit === "yes";
  const recruiting = "/partner?view=recruiting";
  const href = link ? `${recruiting}&link=${link.id}` : recruiting;
  const { more, records } = await channelReferrals(owner, link?.id ?? null, page);
  const totals = (link ? [link] : links).reduce((acc, item) => ({
    registered: acc.registered + item.registered, approved: acc.approved + item.approved,
    due: acc.due + Number(item.due_cents), paid: acc.paid + Number(item.paid_cents), overdue: acc.overdue + item.overdue,
  }), { registered: 0, approved: 0, due: 0, paid: 0, overdue: 0 });
  return <>
    <div className="page-heading">
      <div><h1>渠道招募</h1><p>{name}</p></div>
      <div className="actions"><RefreshChannel /><Link className="button" href={recruiting + "&edit=new"}><Plus size={16} aria-hidden="true" />新建分链接</Link></div>
    </div>
    {(done === "created" || done === "saved") && <p className="notice success" role="status">{done === "created" ? "分链接已生成。" : "分链接已保存。"}</p>}
    {!active && <p className="notice warning">渠道已暂停，历史招募与结算仍可查询。</p>}
    <div className="review-layout">
      <nav className="surface order-list" aria-label="招募链接">
        <Link href={recruiting} aria-current={!link ? "page" : undefined} className="order-link"><strong>全部链接</strong></Link>
        {links.map(item => <Link href={`${recruiting}&link=${item.id}`} key={item.id} aria-current={link?.id === item.id ? "page" : undefined} className="order-link">
          <div><strong>{item.name}</strong><small>注册 {item.registered} · 通过 {item.approved}</small></div>
          {item.cost_cap_cents === null && <Status value="info" label="主链接" />}
        </Link>)}
      </nav>
      <div className="channel-work">
        {edit === "new" || editing ? <SubLinkForm link={editing ? link : undefined} back={href} cash={cash} /> : <section className="surface body-section">
          <div className="row-head"><div className="section-title"><Link2 size={18} aria-hidden="true" /><h2>{link?.name ?? "全部链接"}</h2></div>
            {link?.cost_cap_cents != null && <Link className="external" href={`${href}&edit=yes`}>编辑分链接</Link>}</div>
          {cash && link?.cost_cap_cents != null && <p className="meta">下游单人成本上限 {money(link.cost_cap_cents)}</p>}
          {link && <InviteActions link={link} />}
          <dl className="channel-stats">
            <div><dt>注册</dt><dd>{totals.registered} 人</dd></div>
            <div><dt>试做通过</dt><dd>{totals.approved} 人</dd></div>
            {(cash || totals.due > 0 || totals.paid > 0) && <>
              <div><dt>现金待结算</dt><dd>{money(totals.due)}</dd></div>
              <div><dt>现金已结清</dt><dd>{money(totals.paid)}</dd></div>
            </>}
          </dl>
          {totals.overdue > 0 && <p className="notice danger">{totals.overdue} 笔招募费用逾期未付</p>}
        </section>}
        <ReferralList records={records} more={more} page={page} href={href} />
      </div>
    </div>
  </>;
}
