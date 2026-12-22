import { RowNumber } from "@/components/RowNumber";
import { Pagination } from "@/components/Pagination";
import Link from "next/link";
import { confirmChannelBatch, startChannelBatch } from "@/app/channel-actions";
import type { Account } from "@/lib/auth";
import { db, first } from "@/lib/db";
import { batchLabel, channelLedger, channelReferrals, type Batch } from "@/lib/recruiting";
import { dateTime, money } from "@/lib/records";
import { ActionForm } from "./ActionForm";
import { Status, Empty } from "./Records";
import { ReferralList } from "./ReferralList";

const ledger = "/admin?view=payouts&ledger=channels";
const batchPath = (id: string) => `${ledger}&batch=${id}`;

function BatchDetails({ batch, actor }: { batch: Batch; actor: Account }) {
  return <section className="surface body-section">
    <div className="row-head"><h2>{batch.name}微信批次</h2><strong className="money">{money(Number(batch.total_cents))}</strong></div>
    <p className="meta"><span className="mono">{batchLabel(batch.id)}</span><span>{batch.count} 人</span><span>收款微信 {batch.wechat}</span><span>经办 {batch.handler}</span></p>
    {batch.paid_at ? <p className="notice success">已结清　微信流水 {batch.reference}　{dateTime(batch.paid_at)}（北京时间）</p>
      : batch.handled_by !== actor.id ? <p className="notice warning">由 {batch.handler} 办理，请等待经办人确认结果。</p>
        : <ActionForm action={confirmChannelBatch}>
          <input type="hidden" name="id" value={batch.id} />
          <div className="form-grid">
            <label>微信转账流水<input name="reference" maxLength={120} required /></label>
            <label>实际付款时间（北京时间，可选）<input name="paid_at" maxLength={16} placeholder="YYYY-MM-DD HH:mm" /></label>
          </div>
          <p className="form-note">请核实收款人和金额，确认微信转账成功后登记。时间留空按登记时刻结清。</p>
          <button className="button">确认微信已付款</button>
        </ActionForm>}
  </section>;
}

export async function ChannelPayoutDesk({ actor, batchId, owner, page, batchesPage }: { actor: Account; batchId?: string; owner?: string; page: number; batchesPage:number }) {
  const { pending, batches, pendingPages, batchPages } = await channelLedger(page,batchesPage,owner,batchId);
  const batch = batches.find(item => item.id === batchId);
  const channel = !batch && pending.find(item => item.owner_id === owner);
  return <>
    <div className="page-heading"><div><h1>渠道结算</h1><p>试做通过后 72 小时内付给链主。</p></div>
      {(batch || channel) && <Link className="button secondary" href={ledger}>返回结算台账</Link>}</div>
    {batch ? <BatchPanel batch={batch} actor={actor} page={page} />
      : channel ? <PendingPanel owner={channel.owner_id} name={channel.name} page={page} />
        : <div className="channel-work">
          <section aria-label="待组批费用">
            <div className="channel-subheading"><h2>待组批费用</h2><span className="meta">{pendingPages.total} 个链主</span></div>
            {!pending.length ? <Empty>没有待组批的招募费用。</Empty> : <div className="surface payout-list">{pending.map((row, index) => <article className="ledger-row task-admin" key={row.owner_id}>
              <div><h2><RowNumber ascending index={index} pagination={pendingPages} />{row.name}</h2><p className="meta">{row.count} 人　最晚先付 {dateTime(row.earliest_due)}</p>{row.overdue > 0 && <Status value="rejected" label={`${row.overdue} 笔逾期`} />}</div>
              <strong className="money">{money(Number(row.total_cents))}</strong>
              <div className="actions"><Link href={`${ledger}&owner=${row.owner_id}`} className="button secondary">查看明细</Link>
                {row.open_batch ? <Link href={batchPath(row.open_batch)} className="button secondary">查看办理中批次</Link>
                  : <ActionForm action={startChannelBatch}><input type="hidden" name="id" value={row.owner_id} />
                    <button className="button">认领付款批次</button></ActionForm>}</div>
            </article>)}</div>}
          </section>
          <section aria-label="微信付款批次">
            <div className="channel-subheading"><h2>微信付款批次</h2></div>
            {!batches.length ? <Empty>暂无微信付款批次。</Empty> : <div className="surface payout-list">{batches.map((item, index) => <article className="ledger-row task-admin" key={item.id}>
              <div><h2><RowNumber index={index} pagination={batchPages} />{item.name}</h2><p className="meta"><span className="mono">{batchLabel(item.id)}</span><span>{item.count} 人</span>
                <span>{item.paid_at ? `结清于 ${dateTime(item.paid_at)}` : `最晚先付 ${dateTime(item.earliest_due)}`}</span></p>
                {item.overdue > 0 && <Status value="rejected" label={`${item.overdue} 笔逾期`} />}</div>
              <strong className="money">{money(Number(item.total_cents))}</strong>
              <div className="actions"><Status value={item.paid_at ? "paid" : "processing"} label={item.paid_at ? "已结清" : undefined} />
                <Link href={batchPath(item.id)} className="button secondary">查看批次</Link></div>
            </article>)}</div>}
          </section>
          <Pagination pagination={pendingPages} label="待组批" secondary={{pagination:batchPages,param:"batchesPage",label:"付款批次"}} />
        </div>}
  </>;
}

async function BatchPanel({ batch, actor, page }: { batch: Batch; actor: Account; page: number }) {
  const { records, pagination } = await channelReferrals(batch.owner_id, null, page, batch.id);
  return <div className="channel-work"><BatchDetails batch={batch} actor={actor} />
    <ReferralList records={records} pagination={pagination} />
  </div>;
}

async function PendingPanel({ owner, name, page }: { owner: string; name: string; page: number }) {
  const { records, pagination } = await channelReferrals(owner, null, page, "unbatched");
  const channel = await first<{ wechat: string }>(await db(), "SELECT wechat FROM ledger_channels WHERE owner_id=$1", [owner]);
  return <div className="channel-work"><section className="surface body-section"><h2>{name}待组批费用</h2><p className="meta">收款微信 {channel?.wechat}</p></section>
    <ReferralList records={records} pagination={pagination} />
  </div>;
}
