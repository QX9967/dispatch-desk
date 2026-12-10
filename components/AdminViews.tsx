import Link from "next/link";
import { ArrowRight, ClipboardCheck, Plus, Search } from "lucide-react";
import { handlePayout, reviewOrder, reviewTraining, saveTask, setTaskAvailability, updateSettings } from "@/app/actions";
import type { Account } from "@/lib/auth";
import { db } from "@/lib/db";
import { uuid } from "@/lib/input";
import { amount, dateTime, history, money, payoutList, settings, taskList, type Order, type Task } from "@/lib/records";
import { ActionForm } from "./ActionForm";
import { Empty, Status, SubmissionHistory } from "./Records";

export const adminTabs = [
  { id: "review", title: "审核工作台" }, { id: "tasks", title: "任务管理" }, { id: "payouts", title: "发放台账" },
  { id: "channels", title: "渠道管理" }, { id: "materials", title: "素材复核" },
];

type QueueItem = { id: string; account_id: string; username: string; title: string; kind: string; status: string; date: Date; amount_cents: number | null; resolution: string | null };

export async function ReviewDesk({ item }: { item?: string }) {
  const sql = await db();
  const queue = (await sql.query<QueueItem>(`SELECT t.account_id AS id,t.account_id,a.username,'新人试做' AS title,
    'training' AS kind,t.status,a.created_at AS date,NULL::int AS amount_cents,NULL::text AS resolution
    FROM training t JOIN accounts a ON a.id=t.account_id WHERE t.status='pending'
    UNION ALL
    SELECT o.id,o.account_id,a.username,o.title,'order',o.status,o.created_at,o.amount_cents,o.resolution
    FROM orders o JOIN accounts a ON a.id=o.account_id WHERE o.status IN ('pending','disputed')
      OR (o.status IN ('claimed','rework') AND coalesce(o.rework_until,o.due_at)<=now())
    ORDER BY date`)).rows;
  const selected = uuid(item) ? queue.find(record => record.id === item) : queue[0];
  const records = selected ? await history(selected.account_id, selected.kind === "order" ? selected.id : null) : [];
  const order = selected?.kind === "order" ? (await sql.query<Order>("SELECT * FROM orders WHERE id=$1", [selected.id])).rows[0] : undefined;
  return <>
    <div className="page-heading"><div><h1>审核工作台</h1><p>处理新人试做、订单验收和超时交付。</p></div><span className="count">{queue.length} 项待处理</span></div>
    {queue.length === 0 ? <Empty>当前没有待处理的试做或订单。</Empty> : <div className="review-layout">
      <nav className="surface order-list" aria-label="待审核列表">{queue.map(record =>
        <Link key={record.id} className="order-link" href={`/admin?item=${record.id}`} aria-current={selected?.id === record.id ? "page" : undefined}>
          <div><strong>{record.title}</strong><small>{record.username}</small></div>
          <Status value={record.status} label={record.status === "pending" && record.kind === "order" ? "待验收" : ["claimed","rework"].includes(record.status) ? "已超时" : undefined} />
        </Link>)}</nav>
      {selected ? <section className="surface body-section" key={selected.id}>
        <div className="row-head"><div className="section-title"><ClipboardCheck size={20} /><h2>{selected.title}</h2></div>
          {selected.amount_cents !== null && <strong className="money">{money(selected.amount_cents)}</strong>}</div>
        <p className="meta"><strong>{selected.username}</strong><span className="mono">{selected.id}</span></p>
        {order && <p className="verbatim">{order.requirements}</p>}
        {selected.resolution && <p className="notice warning">{selected.resolution}</p>}
        <SubmissionHistory records={records} />
        <ActionForm className="work-form" action={selected.kind === "training" ? reviewTraining : reviewOrder}>
          <input name="id" type="hidden" value={selected.id} />
          <label>处理说明<textarea name="note" maxLength={1000} rows={2} placeholder="退回、拒绝或关闭时填写原因" /></label>
          {selected.status === "pending" && <label className="short-field">补交时限（小时）<input name="hours" type="number" min={1} max={720} defaultValue={48} /></label>}
          <div className="actions">{selected.kind === "training" ? <>
            <button className="button" name="decision" value="basic">通过并定为基础</button>
            <button className="button secondary" name="decision" value="pro">通过并定为进阶</button>
            <button className="button secondary" name="decision" value="rework">退回补交</button>
            <button className="button secondary" name="decision" value="invalid">判为无效提交</button>
          </> : ["claimed", "rework"].includes(selected.status) ?
            <button className="button secondary" name="decision" value="cancelled">关闭逾期订单</button> : <>
              <button className="button" name="decision" value="approved">通过并生成报酬</button>
              {selected.status === "pending" && <button className="button secondary" name="decision" value="rework">退回补交</button>}
              <button className="button secondary" name="decision" value="rejected">不通过</button>
            </>}</div>
        </ActionForm>
      </section> : <Empty>这条记录已离开待处理列表。</Empty>}
    </div>}
  </>;
}

function TaskForm({ task }: { task?: Task }) {
  const fromNow = (hours: number) => dateTime(new Date(Date.now() + hours * 3600000));
  return <section className="surface body-section">
    <div className="row-head"><h2>{task ? "编辑任务" : "发布任务"}</h2><Link className="external" href="/admin?view=tasks">返回列表</Link></div>
    <ActionForm action={saveTask} className="work-form">
      {task && <input type="hidden" name="id" value={task.id} />}
      <label>任务标题<input name="title" required maxLength={100} defaultValue={task?.title} /></label>
      <label>执行要求与验收标准<textarea name="requirements" required maxLength={3000} rows={5} defaultValue={task?.requirements} /></label>
      <label>物料链接<input name="material_url" type="url" maxLength={2000} defaultValue={task?.material_url ?? ""} placeholder="https://" /></label>
      <div className="form-grid">
        <label>原片或封面链接<input name="preview_url" type="url" maxLength={2000} defaultValue={task?.preview_url ?? ""} placeholder="https://" /></label>
        <label>视频时长（秒）<input name="duration_seconds" type="number" min={1} max={1000} defaultValue={task?.duration_seconds ?? ""} /></label>
      </div>
      <p className="form-note">填写时长将启用单人领取、领取后 24 小时首次交付、素材复核和积分。留空使用下方名额与固定交付时间。</p>
      <div className="form-grid three">
        <label>基础报价（元）<input name="basic_price" inputMode="decimal" defaultValue={amount(task?.basic_cents ?? null)} /></label>
        <label>进阶报价（元）<input name="pro_price" inputMode="decimal" defaultValue={amount(task?.pro_cents ?? null)} /></label>
        <label>领取名额<input name="capacity" type="number" min={1} max={10000} defaultValue={task?.capacity ?? 5} /></label>
      </div>
      <p className="form-note">一个等级留空，该等级用户无法领取。</p>
      <div className="form-grid">
        <label>领取截止（北京时间）<input name="claim_until" required maxLength={16} defaultValue={task ? dateTime(task.claim_until) : fromNow(24)} /></label>
        <label>固定交付截止（北京时间）<input name="due_at" maxLength={16} defaultValue={task ? dateTime(task.due_at) : fromNow(72)} /></label>
      </div>
      <p className="form-note">时间格式为 YYYY-MM-DD HH:mm。</p>
      <button className="button">{task ? "保存任务" : "确认发布"}</button>
    </ActionForm>
  </section>;
}

export async function TaskDesk({ item }: { item?: string }) {
  const [tasks, config] = await Promise.all([taskList(null, true), settings()]);
  const selected = uuid(item) ? tasks.find(t => t.id === item) : undefined;
  return <>
    <div className="page-heading"><div><h1>任务管理</h1><p>维护对外任务、试做要求和客服入口。</p></div>
      {!item && <Link className="button" href="/admin?view=tasks&item=new"><Plus size={17} />发布任务</Link>}</div>
    {item === "new" || selected ? <TaskForm task={selected} /> : <>
      {!tasks.length ? <Empty>还没有发布任务。</Empty> :
        <section className="surface payout-list" aria-label="任务列表">{tasks.map(t => <article className="ledger-row task-admin" key={t.id}>
          <div><h2>{t.title}</h2><p className="meta"><span>剩余 {t.remaining} / {t.capacity}</span><span>截至 {dateTime(t.claim_until)}</span></p></div>
          <Status value={t.active && new Date(t.claim_until).valueOf() > Date.now() ? "approved" : "cancelled"}
            label={!t.active ? "已暂停" : new Date(t.claim_until).valueOf() <= Date.now() ? "已截止" : "开放中"} />
          <div className="actions"><Link className="button secondary" href={`/admin?view=tasks&item=${t.id}`}>编辑</Link>
            <ActionForm action={setTaskAvailability}><input type="hidden" name="id" value={t.id} /><input type="hidden" name="enable" value={t.active ? "no" : "yes"} />
              <button className="button secondary">{t.active ? "暂停领取" : "恢复领取"}</button>
            </ActionForm></div>
        </article>)}</section>}
      <section className="surface body-section settings">
        <h2>培训与客服设置</h2>
        <ActionForm action={updateSettings} className="work-form">
          <label>试做要求<textarea name="tutorial" rows={3} maxLength={2500} required defaultValue={config.tutorial} /></label>
          <div className="form-grid">
            <label>教程或资料链接<input type="url" name="tutorial_url" maxLength={2000} defaultValue={config.tutorial_url ?? ""} /></label>
            <label>客服微信号<input name="support_wechat" maxLength={100} defaultValue={config.support_wechat ?? ""} /></label>
          </div>
          <div className="form-grid">
            <label>练习素材链接<input type="url" name="practice_url" maxLength={2000} defaultValue={config.practice_url ?? ""} /></label>
            <label>验收文档链接<input type="url" name="rubric_url" maxLength={2000} defaultValue={config.rubric_url ?? ""} /></label>
          </div>
          <div className="form-grid">
            <label>新人奖励（元，0 表示关闭）<input name="bonus" defaultValue={amount(config.bonus_cents)} inputMode="decimal" /></label>
            <label>注册后活动时长（小时）<input type="number" name="hours" min={1} max={720} required defaultValue={config.bonus_hours} /></label>
          </div>
          <p className="form-note">奖励规则随注册保存，调整仅影响之后注册的账号。</p>
          <button className="button">保存设置</button>
        </ActionForm>
      </section>
    </>}
  </>;
}

export async function PayoutDesk({ actor, query }: { actor: Account; query?: string }) {
  const rows = await payoutList(null);
  const q = typeof query === "string" ? query.trim().toLowerCase().slice(0, 120) : "";
  const results = q ? rows.filter(p => [p.id, p.order_id, p.username, p.reference].some(field => field?.toLowerCase().includes(q))) : rows;
  return <>
    <div className="page-heading"><div><h1>发放台账</h1><p>认领待办，核实外部转账成功后登记流水。</p></div></div>
    <form className="search" action="/admin">
      <input type="hidden" name="view" value="payouts" />
      <label><span className="sr-only">查找编号或账号</span><input name="q" defaultValue={q} placeholder="发放编号、订单编号、账号或流水" /></label>
      <button className="button secondary"><Search size={16} />查询</button>
    </form>
    {!results.length ? <Empty>{q ? "没有匹配的发放记录。" : "当前没有发放记录。"}</Empty> :
      <section className="surface payout-list" aria-label="发放记录">{results.map(p => <article className="payout-row" key={p.id}>
        <div className="ledger-row">
          <div><h2>{p.title ?? "新人奖励"}</h2><p className="meta"><strong>{p.username}</strong><span className="mono">{p.id}</span></p>{p.order_id && <p className="meta">订单 <span className="mono">{p.order_id}</span></p>}</div>
          <strong className="money">{money(p.amount_cents)}</strong><Status value={p.status} />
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
                <button className="button">确认已发放</button>
              </ActionForm>}
      </article>)}</section>}
  </>;
}
