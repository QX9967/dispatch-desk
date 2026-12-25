import { RowAction } from "@/components/RowAction";
import { db } from "@/lib/db";
import { activeBatch } from "@/lib/review-session";
import { listFilters, reviewStates } from "@/lib/review-sheet";
import { ReviewLedger, BatchSummary } from "./ReviewLedger";
import "./review-center.css";
import { TaskNumbers } from "@/components/TaskNumbers";
import Link from "next/link";
import { BookOpenCheck, CircleAlert, ClipboardCheck, Gavel, Plus } from "lucide-react";
import { operationsQueue, reviewLedger, operationsStats, queueCounts, queueLink, queueTypes, type QueueEntry, type QueueType } from "@/lib/admin-review";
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

export async function ReviewQueueDesk({ args, page, actor }: { args: AdminArgs; page: number; actor:string }) {
  const type = args.type && Object.hasOwn(queueTypes,args.type) ? args.type : "";
  const [ledger,batch]=await Promise.all([reviewLedger(actor,args,page),activeBatch(await db(),actor)]);
  const {rows,pagination,groups,counts,status}=ledger;
  const current={type,status,q:args.q,group:args.group};
  const filters=listFilters(adminHref("review",{...current,page:String(page)}).split("?")[1]);
  const available=counts.find(c=>c.state===(status==="all"?"pending":status))?.films??0;
  const totals=Object.entries(reviewStates).map(([id,label])=>({id,label:label+" "+counts.reduce((n,c)=>n+(id==="all"||id===c.state?c.n:0),0),
    href:adminHref("review",{...current,status:id})}));
  return <div className="rc">
    {batch && args.summary===batch.id && <BatchSummary batch={batch}/>}
    <ReviewLedger key={filters} filters={filters} batch={batch} pagination={pagination}
      available={["all","held","pending"].includes(status)?available:0}
      rows={rows.map(r=>({...r,link:queueLink(r),label:queueTypes[r.kind],date:dateTime(r.date)}))}>
      <AdminTabs label="审核分类" active={type} tabs={[{id:"",label:"全部类型",href:adminHref("review",{...current,type:""})},
        ...Object.entries(queueTypes).map(([id,label])=>({id,label,href:adminHref("review",{...current,type:id})}))]}/>
      <div className="rc-tools">
        <AdminTabs label="审核状态" active={status} tabs={totals}/>
        <FilterTheme><AdminFilters view="review" params={{type,status}}>
          <input type="search" name="q" aria-label="搜索审核记录" placeholder="任务、成员、编号或问题" defaultValue={args.q} maxLength={40}/>
          <FilterSelect name="group" label="小组 / 渠道" initial={args.group??""} options={{"":"全部小组",...Object.fromEntries(groups.map(g=>[g,g]))}}/>
        </AdminFilters></FilterTheme>
      </div>
      {status==="check" && <p className="notice warning">提交材料缺失或状态不一致，请核对后再处理。</p>}
    </ReviewLedger>
  </div>;
}
