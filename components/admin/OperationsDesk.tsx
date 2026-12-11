import Link from "next/link";
import { BookOpenCheck, CircleAlert, ClipboardCheck, Gavel, Plus } from "lucide-react";
import type { Account } from "@/lib/auth";
import { adminAllowed } from "@/lib/admin-navigation";
import { operationsQueue, operationsStats, queueCounts, queueLink, queueTypes, type QueueEntry, type QueueType } from "@/lib/admin-review";
import { dateTime, platformTaskPage } from "@/lib/records";
import { pointLabel } from "@/lib/workbench";
import { platformMembers } from "@/lib/platform-people";
import { platformPoints } from "@/lib/platform-points";
import { FilterSelect, FilterTheme } from "@/components/partner/PartnerFilters";
import { Empty, Status } from "@/components/Records";
import { adminHref } from "./AdminShell";
import { AdminFilters, AdminHeading, AdminPages, AdminTable, AdminTabs, param, type AdminArgs } from "./AdminPrimitives";

const metrics = [
  { kind: "training", icon: BookOpenCheck }, { kind: "materials", icon: CircleAlert },
  { kind: "delivery", icon: ClipboardCheck }, { kind: "appeal", icon: Gavel },
] as const;

function waitSince(value: Date) {
  const minutes = Math.max(0,Math.floor((Date.now()-new Date(value).valueOf())/60000));
  return minutes >= 60 ? `${Math.floor(minutes/60)} 小时 ${minutes%60} 分` : `${minutes} 分钟`;
}

function QueueTable({ rows }: { rows: QueueEntry[] }) {
  return <AdminTable label="审核记录" empty="没有符合条件的审核记录。" columns={["任务 / 申请","类型","成员 / 渠道","提交时间","等待时长","状态","操作"]}
    rows={rows.map(row => ({ id: row.kind + row.id, cells: [<div><strong>{row.title}</strong><div className="meta">{row.code}</div></div>, queueTypes[row.kind],
      <div>{row.username}<div className="meta">{row.team}</div></div>, dateTime(row.date),row.pending ? waitSince(row.date) : "—", <Status value={row.pending ? "pending" : "approved"} label={row.pending ? "待处理" : "已处理"} />,
      <Link className="adm-link" href={queueLink(row)}>{row.pending ? "处理" : "查看"}</Link>] }))} />;
}

export async function OperationsDesk({ account }: { account: Account }) {
  const review = adminAllowed(account, "review");
  const tasks = adminAllowed(account, "tasks");
  const points = adminAllowed(account, "points");
  const [stats, counts, queue] = await Promise.all([
    tasks || points ? operationsStats() : null, review ? queueCounts() : [], review ? operationsQueue(null, "pending", "", 1, 8) : null,
  ]);
  const featured = queue?.rows[0];
  return <>
    <AdminHeading title="运营工作台" summary={dateTime(new Date()).slice(0, 10) + " · 北京时间"}>
      {tasks && <Link href={adminHref("tasks", { item: "new" })} className="button"><Plus size={17} aria-hidden="true" />新建任务</Link>}
    </AdminHeading>
    {review && <div className="adm-key">{metrics.map(({ kind, icon: Icon }) => {
      const info = counts.find(row => row.kind === kind);
      return <Link key={kind} href={adminHref("review", { type: kind })} className="surface adm-kpi">
        <span><Icon size={18} aria-hidden="true" />{queueTypes[kind]}</span>
        <strong>{info?.count ?? 0}</strong><small>{info ? "最久等待 " + waitSince(info.oldest) : "暂无待处理"}</small>
      </Link>;
    })}</div>}
    <div className="adm-grid">
      {review && <section className="adm-section"><div className="adm-section-title"><h2>待处理队列</h2><Link className="adm-link" href={adminHref("review")}>全部审核</Link></div>
        <QueueTable rows={queue?.rows ?? []} />
      </section>}
      <div className="adm-column">
        {featured && <aside className="adm-spotlight" style={{backgroundImage:"linear-gradient(95deg, #102e2cf5 15%, #102e2cc0 58%, #102e2c6b), url(/workbench/frame-original.jpg)"}}><p>最早待处理 · {queueTypes[featured.kind]}</p><h2>{featured.title}</h2><p>{featured.username} · {featured.team}</p>
          <Link className="button" href={queueLink(featured)}>进入审核</Link></aside>}
        {stats && <section className="adm-section"><div className="adm-section-title"><h2>运营概况</h2></div><div className="surface adm-card"><dl className="wb-facts">
          {tasks && <><div><dt>开放领取</dt><dd>{stats.open} 项</dd></div><div><dt>在制订单</dt><dd>{stats.in_flight} 单</dd></div><div><dt>今日验收时长</dt><dd>{stats.today} 秒</dd></div></>}
          {points && <div><dt>待兑换积分</dt><dd>{pointLabel(stats.points)}</dd></div>}
        </dl></div></section>}
      </div>
    </div>
    {!review && !stats && <Empty>请选择侧栏中的运营模块。</Empty>}
  </>;
}

export async function ReviewQueueDesk({ args, page }: { args: AdminArgs; page: number }) {
  const q = param(args.q);
  const type = typeof args.type === "string" && Object.hasOwn(queueTypes, args.type) ? args.type as QueueType : null;
  const state = args.status === "handled" || args.status === "all" ? args.status : "pending";
  const { rows, more } = await operationsQueue(type, state, q, page);
  return <>
    <AdminHeading title="审核中心" summary="查看待处理申请、验收反馈和历史记录。" />
    <AdminTabs label="审核分类" active={type ?? ""} tabs={[{ id:"", label:"全部", href:adminHref("review",{status:state}) },
      ...Object.entries(queueTypes).map(([id,label]) => ({id,label,href:adminHref("review",{type:id,status:state})}))]} />
    <FilterTheme><AdminFilters view="review" q={q} placeholder="编号、任务、成员或渠道" params={type ? { type } : {}}>
      <FilterSelect name="status" label="处理状态" initial={state} options={{pending:"待处理",handled:"已处理",all:"全部状态"}} />
    </AdminFilters></FilterTheme>
    <QueueTable rows={rows} />
    <AdminPages view="review" params={{ q,type:type ?? undefined,status:state }} page={page} more={more} />
  </>;
}

export async function AdminSearch({ account, query }: { account: Account; query?: string }) {
  const q = param(query);
  const enabled = (view: "tasks" | "review" | "people" | "points") => q.length > 0 && adminAllowed(account, view);
  const [tasks, queue, members, points] = await Promise.all([
    enabled("tasks") ? platformTaskPage(q,"",1,8) : null, enabled("review") ? operationsQueue(null,"all",q,1,8) : null,
    enabled("people") ? platformMembers({q,team:"",level:"",rate:"",from:null,to:null},1) : null,
    enabled("points") ? platformPoints(q,"","",false,1) : null,
  ]);
  const results = [
    ...(tasks?.rows.map(task => ({type:"任务",label:task.title,href:adminHref("tasks",{item:task.id}),detail:task.display_number ?? task.id.slice(0,8)})) ?? []),
    ...(queue?.rows.map(row => ({type:queueTypes[row.kind],label:row.title,href:queueLink(row),detail:row.username})) ?? []),
    ...(members?.rows.slice(0,8).map(row => ({type:"成员",label:row.username,href:adminHref("people",{item:row.id}),detail:row.team})) ?? []),
    ...(points?.rows.slice(0,8).map(row => ({type:"积分",label:row.recipient,href:adminHref("points",{item:row.order_id}),detail:pointLabel(row.point_tenths)})) ?? []),
  ];
  return <><AdminHeading title="全局搜索" /><AdminFilters view="search" q={q} placeholder="任务、成员、审核、积分编号或流水" />
    <AdminTable label="全局搜索结果" empty={q ? "没有找到匹配的记录。" : "输入关键词以搜索后台记录。"} columns={["类型","记录","信息"]}
      rows={results.map((row,index) => ({id:row.href+index,cells:[row.type,<Link className="adm-link" href={row.href}>{row.label}</Link>,row.detail]}))} /></>;
}
