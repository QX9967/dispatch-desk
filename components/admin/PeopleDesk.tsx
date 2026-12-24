import { pageInfo, pageNumber, type PageInfo } from "@/lib/pagination";
import { RowAction } from "@/components/RowAction";
import { db } from "@/lib/db";
import Link from "next/link";
import { uuid } from "@/lib/input";
import { dateTime, taskCodeSql } from "@/lib/records";
import { queryWindow, trainingStates } from "@/lib/partner-members";
import { personRate, platformMember, platformMembers, platformTeams, type PlatformPerson } from "@/lib/platform-people";
import { AccountManagement } from "@/components/AccountManagement";
import { experienceLevel, levels, orderNumber, workerLevel, workerOrders } from "@/lib/workbench";
import { Empty, Status } from "@/components/Records";
import { FilterDates, FilterSelect, FilterTheme } from "@/components/partner/PartnerFilters";
import { WindowError } from "@/components/partner/PartnerPrimitives";
import { adminHref } from "./AdminShell";
import { AdminFilters, AdminHeading, AdminTable, Back, type AdminArgs } from "./AdminPrimitives";

const peoplePath = (params: Record<string,string | undefined> = {}) => adminHref("people",params);
function MemberRows({ rows, params,pagination }: { pagination:PageInfo; rows: PlatformPerson[]; params: AdminArgs }) {
  return <AdminTable pagination={pagination} label="成员列表" empty="没有找到匹配的成员。" columns={["成员","所属渠道","等级","验收通过率","培训状态","注册时间","操作"]}
    rows={rows.map(row => ({id:row.id,cells:[row.username,row.team,levels[experienceLevel(row.experience)].title,personRate(row),
      <Status value={row.training_status} label={trainingStates[row.training_status as keyof typeof trainingStates]} />,
      dateTime(row.registered),
      <AccountManagement id={row.id} username={row.username} enabled={row.enabled} canIssueCode>
        <RowAction href={peoplePath({...params,item:row.id})} label={"查看成员 "+row.username} />
      </AccountManagement>]}))} />;
}

async function MemberDetail({ id, params, page }: { id: string; params: AdminArgs; page:number }) {
  const [row, stats, {rows:orders,pagination}] = await Promise.all([platformMember(id),workerLevel(id),workerOrders(id,page)]);
  const back = peoplePath(params);
  if (!row) return <><Back href={back} /><Empty>没有找到这名成员。</Empty></>;
  const { rows: imports } = await (await db()).query<{id:string;title:string;code:string}>(`
    SELECT o.id,o.title,${taskCodeSql} AS code FROM orders o JOIN tasks t ON t.id=o.task_id
    WHERE o.linked_member_id=$1 ORDER BY o.resolved_at DESC,o.id`,[id]);
  return <>
    <Back href={back} />
    <AdminHeading title={row.username} summary={row.team}>
      {row.training_status !== "new" && row.training_status !== "learning" &&
        <Link className="button secondary" href={`/admin/review/${row.id}?source=training`}>查看培训审核</Link>}
      <AccountManagement id={row.id} username={row.username} enabled={row.enabled} canIssueCode />
    </AdminHeading>
    <div className="surface adm-card"><dl className="wb-facts">
      <div><dt>等级 / 经验</dt><dd>{stats.level.title} / {stats.experience}</dd></div>
      <div><dt>接单资格</dt><dd>{row.tier === "pro" ? "进阶" : row.tier === "basic" ? "基础" : "待通过试做"}</dd></div>
      <div><dt>可领额度</dt><dd>{stats.remaining} / {stats.level.cap} 秒</dd></div>
      <div><dt>验收通过率</dt><dd>{personRate(row)}</dd></div>
      <div><dt>累计合格时长</dt><dd>{row.passed} 秒</dd></div>
      <div><dt>注册时间</dt><dd>{dateTime(row.registered)}</dd></div>
    </dl></div>
    {!!imports.length && <section className="adm-section"><div className="adm-section-title"><h2>关联的历史订单</h2></div>
      <AdminTable label="关联的历史订单" empty="" columns={["任务编号","任务","审核","积分"]}
        rows={imports.map(o => ({id:o.id,cells:[o.code,o.title,
          <Link className="external" href={"/admin/review/"+o.id}>审核记录</Link>,
          <Link className="external" href={adminHref("points",{item:o.id})}>积分明细</Link>]}))} />
    </section>}
    <section className="adm-section"><div className="adm-section-title"><h2>最近领取记录</h2></div>
      <AdminTable pagination={pagination} pageParam="ordersPage" label="成员任务" empty="当前没有领取记录。" columns={["领取编号","任务","状态","领取时间","审核"]}
        rows={orders.map(order => ({id:order.id,cells:[orderNumber(order.id),<div>{order.title}<p className="meta">{order.code}</p></div>,<Status value={order.status} />,dateTime(order.created_at),
          <RowAction href={`/admin/review/${order.id}`} label={"查看审核详情 "+order.title} />]}))} />
    </section>
  </>;
}

export async function PeopleDesk({ args, page }: { args:AdminArgs; page:number }) {
  const teamFilter = args.team === "direct" || uuid(args.team) ? args.team : "";
  const q = args.q?.trim().slice(0,60) ?? "";
  const level = typeof args.level === "string" && /^[0-5]$/.test(args.level) ? args.level : "";
  const rate = args.rate === "full" || args.rate === "low" || args.rate === "none" ? args.rate : "";
  const window = queryWindow(args);
  const params = { q, level, rate, team:teamFilter, from:window.from, to:window.to, page:page > 1 ? String(page) : undefined };
  if (uuid(args.item)) return <MemberDetail page={pageNumber(args.ordersPage)} id={args.item} params={params} />;
  const teams = await platformTeams();
  const team = teams.find(row => row.owner_id === teamFilter);
  const members = !window.reversed ?
    await platformMembers({q,team:teamFilter,level,rate,from:window.fromAt,to:window.toAt},page) : {rows:[],pagination:pageInfo(0,1)};
  const teamOptions = Object.fromEntries([["","全部渠道"],["direct","直属成员"],...teams.map(row => [row.owner_id,row.name])]);
  return <>
    <AdminHeading title="成员列表" summary={team ? `所属渠道 ${team.name}` : "查看制作成员的培训、接单资格和任务表现。"} />
    <FilterTheme><AdminFilters view="people" key={JSON.stringify(params)}>
      <label className="adm-member-search">搜索成员<input type="search" name="q" defaultValue={q} maxLength={60} placeholder="登录账号" /></label>
      <FilterSelect name="team" label="所属渠道" initial={teamFilter} options={teamOptions} />
      <FilterSelect name="level" label="成员等级" initial={level} options={Object.fromEntries([["","全部等级"],...levels.map((item,i) => [String(i),item.title])])} />
      <FilterSelect name="rate" label="通过率" initial={rate} options={{"":"全部通过率",full:"100%",low:"低于 100%",none:"暂无样本"}} />
      <FilterDates from={window.from} to={window.to} />
    </AdminFilters></FilterTheme>
    <WindowError reversed={window.reversed} />
    <MemberRows {...members} params={params} />
  </>;
}
