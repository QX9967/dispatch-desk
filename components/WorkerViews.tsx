import Link from "next/link";
import { ArrowRight, BookOpen, CalendarClock, ClipboardCheck, Wallet } from "lucide-react";
import { claimTask, disputeOrder, submitOrder, submitTraining } from "@/app/actions";
import type { Account } from "@/lib/auth";
import { db, first } from "@/lib/db";
import { uuid } from "@/lib/input";
import { referralLabel, workerReferral } from "@/lib/recruiting";
import { dateTime, history, money, payoutList, settings, taskList, type Order } from "@/lib/records";
import { ActionForm } from "./ActionForm";
import { Empty, External, Status, SubmissionHistory, SubmitWork } from "./Records";

export const workerTabs = [
  { id: "tasks", title: "任务大厅" }, { id: "training", title: "新人培训" },
  { id: "orders", title: "我的订单" }, { id: "earnings", title: "我的收益" },
];

export async function TaskMarket({ account }: { account?: Account }) {
  const tasks = await taskList(account?.id ?? null);
  const available = account?.tier ? tasks.filter(t => account.tier === "pro" ? t.pro_cents : t.basic_cents) : tasks;
  return <>
    <div className="page-heading"><div><h1>任务大厅</h1><p>查看当前可领取的任务与交付要求。</p></div><span className="count">{available.length} 个开放任务</span></div>
    <div className="market">
      <section className="list" aria-label="开放任务">
        {!available.length && <Empty>当前暂无适合你的开放任务。</Empty>}
        {available.map((task) => {
          const price = account?.tier === "pro" ? task.pro_cents : account?.tier === "basic" ? task.basic_cents : null;
          return <article className="task" key={task.id}>
            <div className="row-head"><h2>{task.title}</h2>{price !== null && <strong className="money">{money(price)}</strong>}</div>
            <p className="verbatim">{task.requirements}</p>
            <div className="task-foot">
              <div className="meta"><CalendarClock size={16} aria-hidden="true" /><span>领取截至 {dateTime(task.claim_until)}</span><span>剩余 {task.remaining} / {task.capacity}</span></div>
              {task.my_order ? <Link className="button secondary" href={`/?view=orders&item=${task.my_order}`}>查看订单</Link>
                : !account ? <Link className="button secondary" href="/login">登录查看资格</Link>
                  : !account.tier ? <Link className="button secondary" href="/?view=training">前往培训</Link>
                    : task.remaining < 1 ? <Status value="warning" label="已领完" />
                      : <ActionForm action={claimTask}><input type="hidden" name="id" value={task.id} /><button className="button">领取任务 <ArrowRight size={16} /></button></ActionForm>}
            </div>
          </article>;
        })}
      </section>
      <aside className="work-ticket">
        <div className="ticket-top"><ClipboardCheck size={20} /><h2>接单资格</h2></div>
        {account?.tier ? <><p className="ticket-emphasis">已开通接单</p><Status value={account.tier} />
          <Link className="external" href="/?view=orders">查看我的订单 <ArrowRight size={15} /></Link></>
          : <><p className="ticket-emphasis">{account ? "完成新人试做" : "首次接单先注册"}</p>
            <p className="muted">试做审核通过后，可查看自己的报价并领取任务。</p>
            <Link className="button" href={account ? "/?view=training" : "/login?mode=register"}>{account ? "打开新人培训" : "注册接单账号"}<ArrowRight size={16} /></Link></>}
      </aside>
    </div>
  </>;
}

export async function TrainingView({ account }: { account: Account }) {
  const [config, training, records, referral] = await Promise.all([
    settings(), db().then(sql => first<{ status: string; rework_until: Date | null }>(sql, "SELECT * FROM training WHERE account_id=$1", [account.id])),
    history(account.id, null), workerReferral(account.id),
  ]);
  return <>
    <div className="page-heading"><div><h1>新人培训</h1><p>提交试做，通过审核后开通接单资格。</p></div><Status value={training?.status ?? "new"} label={!training ? "待提交" : undefined} /></div>
    <section className="surface body-section">
      <div className="section-title"><BookOpen size={19} /><h2>试做要求</h2></div>
      {referral && <p className="meta">招募核对编号 <span className="mono">{referralLabel(account.id)}</span></p>}
      <p className="verbatim">{config.tutorial}</p>
      <div className="links">{config.tutorial_url && <External url={config.tutorial_url}>打开培训材料</External>}</div>
      {account.bonus_until && <p className="notice info">新人奖励 {money(account.bonus_cents)}，首次有效提交截止 {dateTime(account.bonus_until)}（北京时间）。</p>}
      {training?.status === "rework" && training.rework_until && <p className="notice warning">奖励补交截止 {dateTime(training.rework_until)}。超过时限仍可提交试做。</p>}
      {training?.status === "approved" ? <Link className="button" href="/">去任务大厅 <ArrowRight size={16} /></Link>
        : (!training || training.status === "rework") ? <SubmitWork action={submitTraining} label={training ? "重新提交试做" : "提交试做"} /> : null}
    </section>
    <SubmissionHistory records={records} />
  </>;
}

export async function OrdersView({ account, item }: { account: Account; item?: string }) {
  const sql = await db();
  const orders = (await sql.query<Order>("SELECT * FROM orders WHERE account_id=$1 ORDER BY created_at DESC", [account.id])).rows;
  const chosen = uuid(item) ? orders.find(order => order.id === item) : undefined;
  const records = chosen ? await history(account.id, chosen.id) : [];
  return <>
    <div className="page-heading"><div><h1>我的订单</h1><p>查看领取时约定的要求和最新交付状态。</p></div><Link className="button secondary" href="/">任务大厅</Link></div>
    {!orders.length ? <Empty>还没有领取任务。</Empty> : <div className="order-layout">
      <section className="surface order-list" aria-label="订单列表">{orders.map(order => <Link key={order.id} className="order-link"
        aria-current={order.id === chosen?.id ? "page" : undefined} href={`/?view=orders&item=${order.id}`}>
        <div><strong>{order.title}</strong><small className="mono">{order.id.slice(0, 8)}</small></div><Status value={order.status} />
      </Link>)}</section>
      {chosen ? <article className="surface body-section">
        <div className="row-head"><h2>{chosen.title}</h2><strong className="money">{money(chosen.amount_cents)}</strong></div>
        <p className="meta"><span className="mono">{chosen.id}</span><span>交付截至 {dateTime(chosen.rework_until ?? chosen.due_at)}</span></p>
        <p className="verbatim">{chosen.requirements}</p>
        {chosen.material_url && <External url={chosen.material_url}>打开任务物料</External>}
        {chosen.resolution && <p className="notice warning">{chosen.resolution}</p>}
        {["claimed", "rework"].includes(chosen.status) && (
          new Date(chosen.rework_until ?? chosen.due_at).valueOf() > Date.now()
            ? <SubmitWork action={submitOrder} orderId={chosen.id} label={chosen.status === "rework" ? "补交成果" : "提交订单成果"} />
            : <p className="notice warning">交付已截止。请联系运营处理。</p>)}
        {chosen.status === "approved" && <Link className="button secondary" href="/?view=earnings">查看对应报酬</Link>}
        {chosen.status === "rejected" && <ActionForm action={disputeOrder} className="work-form">
          <input type="hidden" name="id" value={chosen.id} /><label>复核说明<textarea name="note" rows={2} required maxLength={1000} /></label>
          <button className="button secondary">申请复核</button>
        </ActionForm>}
        <SubmissionHistory records={records} />
      </article> : <Empty>{item ? "找不到该订单。" : "打开一个订单查看或提交成果。"}</Empty>}
    </div>}
  </>;
}

export async function EarningsView({ account }: { account: Account }) {
  const [payouts, config] = await Promise.all([payoutList(account.id), settings()]);
  const pending = payouts.filter(p => p.status !== "paid").reduce((sum, p) => sum + p.amount_cents, 0);
  return <>
    <div className="page-heading"><div><h1>我的收益</h1><p>按编号查询订单报酬和新人奖励。</p></div>
      <div className="sum"><Wallet size={19} />待发放 <strong className="money">{money(pending)}</strong></div></div>
    {pending > 0 && <p className="notice info">{config.support_wechat ? <>带上发放编号，私聊客服微信 <strong>{config.support_wechat}</strong> 领取。</> : "带上发放编号联系平台运营领取。"}</p>}
    {!payouts.length ? <Empty>尚无收益。订单验收通过后会在这里显示。</Empty> :
      <section className="surface payout-list" aria-label="收益记录">{payouts.map(p => <article className="ledger-row" key={p.id}>
        <div><h2>{p.title ?? "新人奖励"}</h2><p className="mono muted">{p.id}</p>{p.paid_at && <p className="muted">发放于 {dateTime(p.paid_at)}</p>}</div>
        <strong className="money">{money(p.amount_cents)}</strong><Status value={p.status} />
      </article>)}</section>}
  </>;
}
