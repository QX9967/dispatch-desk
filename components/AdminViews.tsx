import Link from "next/link";
import { ArrowRight, Plus, Search, Settings2 } from "lucide-react";
import { handlePayout, saveTask, setTaskAvailability } from "@/app/actions";
import type { Account } from "@/lib/auth";
import { uuid } from "@/lib/input";
import { amount, dateTime, money, payoutList, taskList, type Task } from "@/lib/records";
import { levels, pointLabel } from "@/lib/workbench";
import { ActionForm } from "./ActionForm";
import { Empty, Status } from "./Records";
import { TaskDeadlineFields } from "./TaskDeadlineFields";

function TaskForm({ task }: { task?: Task }) {
  const fromNow = (hours: number) => dateTime(new Date(Date.now() + hours * 3600000));
  return <section className="surface body-section">
    <div className="row-head"><h2>{task ? "编辑任务" : "发布任务"}</h2><Link className="external" href="/admin?view=tasks">返回列表</Link></div>
    <ActionForm key={task?.id ?? "new-task"} action={saveTask} className="work-form">
      {task && <input type="hidden" name="id" value={task.id} />}
      <label>任务标题<input name="title" required maxLength={100} defaultValue={task?.title} /></label>
      <label>执行要求与验收标准<textarea name="requirements" required maxLength={3000} rows={5} defaultValue={task?.requirements} /></label>
      <label>物料链接<input name="material_url" type="url" maxLength={2000} defaultValue={task?.material_url ?? ""} placeholder="https://" /></label>
      <div className="form-grid">
        <label>原片或封面链接<input name="preview_url" type="url" maxLength={2000} defaultValue={task?.preview_url ?? ""} placeholder="https://" /></label>
        <label>原视频时长（秒）<input name="duration_seconds" type="number" min={1} max={1000} defaultValue={task?.duration_seconds ?? ""} />
          <span className="form-note">面向新人的任务须在 {levels[0].cap} 秒以内，并填写对应接单资格的兑换金额。</span>
        </label>
      </div>
      <p className="form-note">填写时长将启用单人领取、领取后 24 小时首次交付、素材复核和积分。留空使用下方名额与固定交付时间。</p>
      <div className="form-grid three">
        <label>基础兑换金额（元）<input name="basic_price" inputMode="decimal" defaultValue={amount(task?.basic_cents ?? null)} /></label>
        <label>进阶兑换金额（元）<input name="pro_price" inputMode="decimal" defaultValue={amount(task?.pro_cents ?? null)} /></label>
        <label>领取名额<input name="capacity" type="number" min={1} max={10000} defaultValue={task?.capacity ?? 5} /></label>
      </div>
      <p className="form-note">某项兑换金额留空时，对应接单资格的用户无法领取。</p>
      <TaskDeadlineFields claimUntil={task ? dateTime(task.claim_until) : fromNow(24)} dueAt={task ? dateTime(task.due_at) : fromNow(72)} />
      <button className="button">{task ? "保存任务" : "确认发布"}</button>
    </ActionForm>
  </section>;
}

export async function TaskDesk({ item }: { item?: string }) {
  const tasks = await taskList(null, true);
  const selected = uuid(item) ? tasks.find(t => t.id === item) : undefined;
  return <>
    <div className="page-heading">
      <h1>任务管理</h1>
      {item !== "new" && !selected && <div className="actions">
        <Link className="button secondary" href="/admin?view=training"><Settings2 size={16} aria-hidden="true" />培训与客服设置</Link>
        <Link className="button" href="/admin?view=tasks&item=new"><Plus size={17} aria-hidden="true" />发布任务</Link>
      </div>}
    </div>
    {item === "new" || selected ? <TaskForm task={selected} /> : <>
      {!tasks.length ? <Empty>还没有发布任务。</Empty> :
        <section className="surface payout-list" aria-label="任务列表">{tasks.map(t => <article className="ledger-row task-admin" key={t.id}>
          <div><h2>{t.title}</h2><p className="meta">{t.duration_seconds && <span>视频 {t.duration_seconds} 秒</span>}
            <span>剩余 {t.remaining} / {t.capacity}</span><span>截至 {dateTime(t.claim_until)}</span></p></div>
          <Status value={t.active && new Date(t.claim_until).valueOf() > Date.now() ? "approved" : "cancelled"}
            label={!t.active ? "已暂停" : new Date(t.claim_until).valueOf() <= Date.now() ? "已截止" : "开放中"} />
          <div className="actions"><Link className="button secondary" href={`/admin?view=tasks&item=${t.id}`}>编辑</Link>
            <ActionForm action={setTaskAvailability}><input type="hidden" name="id" value={t.id} /><input type="hidden" name="enable" value={t.active ? "no" : "yes"} />
              <button className="button secondary">{t.active ? "暂停领取" : "恢复领取"}</button>
            </ActionForm></div>
        </article>)}</section>}
    </>}
  </>;
}

export async function PayoutDesk({ actor, query }: { actor: Account; query?: string }) {
  const rows = await payoutList(null);
  const q = typeof query === "string" ? query.trim().toLowerCase().slice(0, 120) : "";
  const results = q ? rows.filter(p => [p.id, p.order_id, p.username, p.reference].some(field => field?.toLowerCase().includes(q))) : rows;
  return <>
    <div className="page-heading"><div><h1>兑换台账</h1><p>认领待办，核实外部转账成功后登记流水。</p></div></div>
    <form className="search" action="/admin">
      <input type="hidden" name="view" value="payouts" />
      <label><span className="sr-only">查找编号或账号</span><input name="q" defaultValue={q} placeholder="兑换编号、订单编号、账号或流水" /></label>
      <button className="button secondary"><Search size={16} />查询</button>
    </form>
    {!results.length ? <Empty>{q ? "没有匹配的兑换记录。" : "当前没有兑换记录。"}</Empty> :
      <section className="surface payout-list" aria-label="兑换记录">{results.map(p => <article className="payout-row" key={p.id}>
        <div className="ledger-row">
          <div><h2>{p.title ?? "新人奖励"}</h2><p className="meta"><strong>{p.username}</strong><span className="mono">{p.id}</span></p>{p.order_id && <p className="meta">订单 <span className="mono">{p.order_id}</span></p>}</div>
          <div>{p.point_tenths !== null && <strong className="money">{pointLabel(p.point_tenths)}</strong>}
            <p className="meta">兑换金额 {money(p.amount_cents)}</p></div><Status value={p.status} />
        </div>
        {p.status === "paid" ? <p className="meta">经办 {p.handler}　流水 {p.reference}　{p.paid_at && dateTime(p.paid_at)}</p>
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
  </>;
}
