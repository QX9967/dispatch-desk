import { RowNumber } from "@/components/RowNumber";
import { Pagination } from "@/components/Pagination";
import { ArrowRight } from "lucide-react";
import { handlePayout } from "@/app/actions";
import type { Account } from "@/lib/auth";
import { dateTime, money, payoutList } from "@/lib/records";
import { pointLabel } from "@/lib/workbench";
import { ActionForm } from "./ActionForm";
import { Empty, Status } from "./Records";

export async function PayoutDesk({ actor,page }: { actor: Account; page:number }) {
  const { rows, pagination } = await payoutList(null,page);
  return <>
    <div className="page-heading"><div><h1>兑换台账</h1><p>认领待办，核实外部转账成功后登记流水。</p></div></div>
    {!rows.length ? <Empty>当前没有兑换记录。</Empty> :
      <section className="surface payout-list" aria-label="兑换记录">{rows.map((p, index) => <article className="payout-row" key={p.id}>
        <div className="ledger-row">
          <div><h2><RowNumber index={index} pagination={pagination} />{p.title ?? "新人奖励"}</h2><p className="meta"><strong>{p.username}</strong><span className="mono">{p.id}</span></p>{p.order_id && <p className="meta">订单 <span className="mono">{p.order_id}</span></p>}</div>
          <div>{p.point_tenths !== null && <strong className="money">{pointLabel(p.point_tenths)}</strong>}
            <p className="meta">兑换金额 {money(p.amount_cents)}</p></div><Status value={p.status} />
        </div>
        {p.status === "paid" ? <p className="meta">经办 {p.handler}　流水 {p.reference}　{p.paid_at && dateTime(p.paid_at)}</p>
          : p.frozen_until ? <p className="notice danger">账户已冻结，暂停兑换。{dateTime(p.frozen_until)}（北京时间）自动解冻。</p>
          : p.status === "unpaid" ? <ActionForm action={handlePayout}>
            <input type="hidden" name="id" value={p.id} /><button className="button secondary">开始办理 <ArrowRight size={16} /></button>
          </ActionForm>
            : p.handled_by !== actor.id ? <p className="meta">正在由 {p.handler} 办理。</p> :
              <ActionForm action={handlePayout}>
                <input type="hidden" name="id" value={p.id} /><input type="hidden" name="phase" value="paid" />
                <div className="form-grid"><label>成功转账流水<input name="reference" maxLength={120} required /></label></div>
                <p className="form-note">若转账结果不明，保留处理中并先查账。仅在明确失败后重试。</p>
                <button className="button">确认已兑换</button>
              </ActionForm>}
      </article>)}</section>}
    <Pagination pagination={pagination} />
  </>;
}
