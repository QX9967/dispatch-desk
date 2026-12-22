import { RowAction } from "@/components/RowAction";
import { NumberField } from "@/components/NumberSearch";
import { TaskNumbers } from "@/components/TaskNumbers";
import Link from "next/link";
import { BookOpenCheck, CircleAlert, ClipboardCheck, Gavel, Plus } from "lucide-react";
import { operationsQueue, operationsStats, queueCounts, queueLink, queueTypes, type QueueEntry, type QueueType } from "@/lib/admin-review";
import { dateTime } from "@/lib/records";
import { pointLabel } from "@/lib/workbench";
import { FilterSelect, FilterTheme } from "@/components/partner/PartnerFilters";
import { Status } from "@/components/Records";
import { adminHref } from "./AdminShell";
import { AdminFilters, AdminHeading, AdminTable, AdminTabs, type AdminArgs } from "./AdminPrimitives";

const metrics = [
  { kind: "training", icon: BookOpenCheck }, { kind: "materials", icon: CircleAlert },
  { kind: "delivery", icon: ClipboardCheck }, { kind: "appeal", icon: Gavel },
] as const;

function waitSince(value: Date) {
  const minutes = Math.max(0,Math.floor((Date.now()-new Date(value).valueOf())/60000));
  return minutes >= 60 ? `${Math.floor(minutes/60)} 小时 ${minutes%60} 分` : `${minutes} 分钟`;
}

function QueueTable({ rows, pagination, ascending }: Awaited<ReturnType<typeof operationsQueue>> & { ascending: boolean }) {
  return <AdminTable ascending={ascending} pagination={pagination} label="审核记录" empty="没有符合条件的审核记录。" columns={["任务 / 申请","类型","成员 / 渠道","提交时间","等待时长","状态","操作"]}
    rows={rows.map(row => ({ id: row.kind + row.id, cells: [<div><strong>{row.title}</strong><div className="meta">{row.order_id ? <TaskNumbers code={row.code} orderId={row.order_id} /> : row.code}</div></div>, queueTypes[row.kind],
      <div>{row.username}<div className="meta">{row.team}</div></div>, dateTime(row.date),row.pending ? waitSince(row.date) : "—", <Status value={row.pending ? "pending" : "approved"} label={row.pending ? "待处理" : "已处理"} />,
      <RowAction action={row.pending ? "review" : "view"} href={queueLink(row)} label={(row.pending ? "处理 " : "查看 ")+row.title} />] }))} />;
}

export async function OperationsDesk({page}: {page:number}) {
  const [stats, counts, queue] = await Promise.all([
    operationsStats(), queueCounts(), operationsQueue(null, "pending", page),
  ]);
  const featured = queue.pagination.page === 1 ? queue.rows[0] : (await operationsQueue(null,"pending",1,"",1)).rows[0];
  return <>
    <AdminHeading title="运营工作台" summary={dateTime(new Date()).slice(0, 10) + " · 北京时间"}>
      <Link href={adminHref("tasks", { item: "new" })} className="button"><Plus size={17} aria-hidden="true" />新建任务</Link>
    </AdminHeading>
    <div className="adm-key">{metrics.map(({ kind, icon: Icon }) => {
      const info = counts.find(row => row.kind === kind);
      return <Link key={kind} href={adminHref("review", { type: kind })} className="surface adm-kpi">
        <span><Icon size={18} aria-hidden="true" />{queueTypes[kind]}</span>
        <strong>{info?.count ?? 0}</strong><small>{info ? "最久等待 " + waitSince(info.oldest) : "暂无待处理"}</small>
      </Link>;
    })}</div>
    <div className="adm-grid">
      <section className="adm-section"><div className="adm-section-title"><h2>待处理队列</h2><Link className="button secondary" href={adminHref("review")}>全部审核</Link></div>
        <QueueTable ascending {...queue} />
      </section>
      <div className="adm-column">
        {featured && <aside className="adm-spotlight" style={{backgroundImage:"linear-gradient(95deg, #102e2cf5 15%, #102e2cc0 58%, #102e2c6b), url(/workbench/frame-original.jpg)"}}><p>最早待处理 · {queueTypes[featured.kind]}</p><h2>{featured.title}</h2><p>{featured.username} · {featured.team}</p>
          <Link className="button" href={queueLink(featured)}>进入审核</Link></aside>}
        <section className="adm-section"><div className="adm-section-title"><h2>运营概况</h2></div><div className="surface adm-card"><dl className="wb-facts">
          <div><dt>开放领取</dt><dd>{stats.open} 项</dd></div><div><dt>制作中任务</dt><dd>{stats.in_flight} 单</dd></div><div><dt>今日验收时长</dt><dd>{stats.today} 秒</dd></div>
          <div><dt>待兑换积分</dt><dd>{pointLabel(stats.points)}</dd></div>
        </dl></div></section>
      </div>
    </div>
  </>;
}

export async function ReviewQueueDesk({ args, page }: { args: AdminArgs; page: number }) {
  const type = typeof args.type === "string" && Object.hasOwn(queueTypes, args.type) ? args.type as QueueType : null;
  const state = args.status === "handled" || args.status === "all" ? args.status : "pending";
  const { rows, pagination } = await operationsQueue(type, state, page, args.q);
  return <>
    <AdminHeading title="审核中心" summary="查看待处理申请、验收反馈和历史记录。" />
    <AdminTabs label="审核分类" active={type ?? ""} tabs={[{ id:"", label:"全部", href:adminHref("review",{status:state,q:args.q}) },
      ...Object.entries(queueTypes).map(([id,label]) => ({id,label,href:adminHref("review",{type:id,status:state,q:args.q})}))]} />
    <FilterTheme><AdminFilters view="review" params={type ? { type } : {}}>
      <NumberField value={args.q} />
      <FilterSelect name="status" label="处理状态" initial={state} options={{pending:"待处理",handled:"已处理",all:"全部状态"}} />
    </AdminFilters></FilterTheme>
    <QueueTable ascending={state === "pending"} rows={rows} pagination={pagination} />
  </>;
}
