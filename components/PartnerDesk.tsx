import Link from "next/link";
import { Plus } from "lucide-react";
import { saveSubLink } from "@/app/channel-actions";
import { channelLinks, channelReferrals, type RecruitingLink } from "@/lib/recruiting";
import { amount, money } from "@/lib/records";
import { ActionForm } from "./ActionForm";
import { RefreshChannel } from "./ChannelControls";
import { InviteActions } from "./partner/PartnerOverview";
import { ReferralList } from "./ReferralList";
import { PartnerTable } from "./partner/PartnerPrimitives";

function SubLinkForm({ link, back, cash }: { link?: RecruitingLink; back: string; cash: boolean }) {
  return <section className="surface body-section">
    <div className="row-head"><h2>{link ? "编辑招募链接" : "新建招募链接"}</h2><Link className="button secondary" href={back}>返回</Link></div>
    <ActionForm action={saveSubLink}>
      {link && <input type="hidden" name="id" value={link.id} />}
      <div className="form-grid">
        <label>链接名称<input name="name" defaultValue={link?.name} maxLength={60} required /></label>
        {cash && <label>下游单人成本上限（元）<input name="cap" inputMode="decimal" defaultValue={amount(link?.cost_cap_cents ?? null)} required /></label>}
      </div>
      {cash && <p className="form-note">下游费用由链主自行处理。平台仍按约定单价结算。</p>}
      <button className="button">{link ? "保存链接" : "生成链接"}</button>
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
  const totals = links.reduce((acc, item) => ({
    registered: acc.registered + item.registered, approved: acc.approved + item.approved,
    due: acc.due + Number(item.due_cents), paid: acc.paid + Number(item.paid_cents), overdue: acc.overdue + item.overdue,
  }), { registered: 0, approved: 0, due: 0, paid: 0, overdue: 0 });
  return <>
    <div className="page-heading">
      <div><h1>渠道招募</h1><p>{name}</p></div>
      <div className="actions"><RefreshChannel /><Link className="button" href={recruiting + "&edit=new"}><Plus size={16} aria-hidden="true" />新建招募链接</Link></div>
    </div>
    {(done === "created" || done === "saved") && <p className="notice success" role="status">{done === "created" ? "招募链接已生成。" : "招募链接已保存。"}</p>}
    {!active && <p className="notice warning">渠道已暂停，历史招募与结算仍可查询。</p>}
    <div className="channel-work">
      {(edit === "new" || editing) && <SubLinkForm link={editing ? link : undefined} back={href} cash={cash} />}
      <section className="surface body-section" aria-label="招募统计">
        <dl className="channel-stats">
          <div><dt>注册</dt><dd>{totals.registered} 人</dd></div>
          <div><dt>试做通过</dt><dd>{totals.approved} 人</dd></div>
          {(cash || totals.due > 0 || totals.paid > 0) && <>
            <div><dt>现金待结算</dt><dd>{money(totals.due)}</dd></div>
            <div><dt>现金已结清</dt><dd>{money(totals.paid)}</dd></div>
          </>}
        </dl>
        {totals.overdue > 0 && <p className="notice danger">{totals.overdue} 笔招募费用逾期未付</p>}
      </section>
      <PartnerTable label="招募链接" columns={["链接名称", "注册", "试做通过", "操作"]} empty="暂无招募链接。"
        rows={links.map(item => {
          const path = recruiting + "&link=" + item.id;
          return { id: item.id, cells: [
            <div><Link className="external" href={path + "#recruiting-records"} aria-current={link?.id === item.id ? "true" : undefined}>{item.name}</Link>
              {cash && item.cost_cap_cents !== null && <p className="meta">单人成本上限 {money(item.cost_cap_cents)}</p>}</div>,
            item.registered + " 人", item.approved + " 人",
            <div className="actions"><InviteActions link={item} />
              {item.cost_cap_cents !== null && <Link className="button secondary" href={path + "&edit=yes"}>编辑</Link>}</div>,
          ] };
        })} />
      <div id="recruiting-records">
        {link && <div className="row-head"><strong>{link.name}</strong><Link className="button secondary" href={recruiting + "#recruiting-records"}>清除链接筛选</Link></div>}
        <ReferralList records={records} more={more} page={page} href={href} />
      </div>
    </div>
  </>;
}
