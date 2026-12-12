import Link from "next/link";
import type { Account } from "@/lib/auth";
import { uuid } from "@/lib/input";
import { dateTime } from "@/lib/records";
import { queryWindow, trainingStates } from "@/lib/partner-members";
import { personRate, platformMember, platformMembers, platformTeams, type PlatformPerson } from "@/lib/platform-people";
import { experienceLevel, levels, orderNumber, workerLevel, workerOrders } from "@/lib/workbench";
import { Empty, Status } from "@/components/Records";
import { FilterDates, FilterSelect, FilterTheme } from "@/components/partner/PartnerFilters";
import { WindowError } from "@/components/partner/PartnerPrimitives";
import { adminHref } from "./AdminShell";
import { BusinessAccountRecovery } from "./BusinessAccountRecovery";
import { AdminFilters, AdminHeading, AdminPages, AdminTable, AdminTabs, Back, param, type AdminArgs } from "./AdminPrimitives";

const peoplePath = (params: Record<string,string | undefined> = {}) => adminHref("people",params);
function MemberRows({ rows }: { rows: PlatformPerson[] }) {
  return <AdminTable label="成员列表" empty="没有找到匹配的成员。" columns={["成员","所属渠道","等级","验收通过率","培训状态","注册时间","操作"]}
    rows={rows.map(row => ({id:row.id,cells:[row.username,row.team,levels[experienceLevel(row.experience)].title,personRate(row),
      <Status value={row.training_status} label={trainingStates[row.training_status as keyof typeof trainingStates]} />,
      dateTime(row.registered),<Link className="adm-link" href={peoplePath({item:row.id})}>查看</Link>]}))} />;
}

async function MemberDetail({ id, canReview, canRecover }: { id: string; canReview: boolean; canRecover: boolean }) {
  const [row, stats, orders] = await Promise.all([platformMember(id),workerLevel(id),workerOrders(id)]);
  if (!row) return <><Back href={peoplePath()} /><Empty>没有找到这名成员。</Empty></>;
  return <>
    <Back href={peoplePath()} />
    <AdminHeading title={row.username} summary={row.team}>
      {canReview && row.training_status !== "new" && row.training_status !== "learning" &&
        <Link className="button secondary" href={`/admin/review/${row.id}?source=training`}>查看培训审核</Link>}
      {canRecover && <BusinessAccountRecovery id={row.id} role="worker" username={row.username} channel={row.team} channelId={row.team_id} />}
    </AdminHeading>
    <div className="surface adm-card"><dl className="wb-facts">
      <div><dt>等级 / 经验</dt><dd>{stats.level.title} / {stats.experience}</dd></div>
      <div><dt>接单资格</dt><dd>{row.tier === "pro" ? "进阶" : row.tier === "basic" ? "基础" : "待通过试做"}</dd></div>
      <div><dt>可领额度</dt><dd>{stats.remaining} / {stats.level.cap} 秒</dd></div>
      <div><dt>验收通过率</dt><dd>{personRate(row)}</dd></div>
      <div><dt>累计合格时长</dt><dd>{row.passed} 秒</dd></div>
      <div><dt>注册时间</dt><dd>{dateTime(row.registered)}</dd></div>
    </dl></div>
    <section className="adm-section"><div className="adm-section-title"><h2>最近领取记录</h2></div>
      <AdminTable label="成员订单" empty="当前没有领取记录。" columns={["订单","任务","状态","领取时间","审核"]}
        rows={orders.slice(0,40).map(order => ({id:order.id,cells:[orderNumber(order.id),order.title,<Status value={order.status} />,dateTime(order.created_at),
          canReview ? <Link className="adm-link" href={`/admin/review/${order.id}`}>详情</Link> : "—"]}))} />
    </section>
  </>;
}

export async function PeopleDesk({ account, args, page, canReview }: { account:Account; args:AdminArgs; page:number; canReview:boolean }) {
  if (uuid(args.item)) return <MemberDetail id={args.item} canReview={canReview} canRecover={account.role === "admin"} />;
  const isTeam = args.tab === "teams";
  const selected = uuid(args.team) ? args.team : undefined;
  const teams = await platformTeams();
  const team = selected ? teams.find(row => row.owner_id === selected) : undefined;
  const q = param(args.q);
  const level = typeof args.level === "string" && /^[0-5]$/.test(args.level) ? args.level : "";
  const rate = args.rate === "full" || args.rate === "low" || args.rate === "none" ? args.rate : "";
  const window = queryWindow(args);
  const members = !window.reversed && (!isTeam || team) ?
    await platformMembers({q,team: args.team === "direct" ? "direct" : selected ?? "",level,rate,from:window.fromAt,to:window.toAt},page) : {rows:[],more:false};
  const teamOptions = Object.fromEntries([["","全部渠道"],["direct","直属成员"],...teams.map(row => [row.owner_id,row.name])]);
  return <>
    {isTeam && team && <Back href={peoplePath({tab:"teams"})}>返回渠道列表</Back>}
    <AdminHeading title={team && isTeam ? team.name : "成员与渠道"} summary={team && isTeam ? `${team.count} 位成员 · 累计合格 ${team.total_seconds} 秒` : "查看成员等级、培训进度和渠道数据。"}>
      {account.role === "admin" && <Link className="button secondary" href={adminHref("channels",team ? {item:team.owner_id} : {})}>渠道配置</Link>}
    </AdminHeading>
    <AdminTabs label="成员和渠道" active={isTeam ? "teams" : "members"} tabs={[
      {id:"members",label:"成员列表",href:peoplePath()}, {id:"teams",label:"渠道列表",href:peoplePath({tab:"teams"})},
    ]} />
    {isTeam && !team ? <AdminTable label="渠道列表" empty="当前没有渠道。" columns={["渠道","渠道商账号","成员数","累计合格时长","状态","操作"]}
      rows={teams.map(row => ({id:row.owner_id,cells:[row.name,row.username,row.count,row.total_seconds+" 秒",
        <Status value={row.active ? "approved" : "cancelled"} label={row.active ? "已启用" : "已停用"} />,
        <Link className="adm-link" href={peoplePath({tab:"teams",team:row.owner_id})}>查看成员</Link>]}))} /> : <>
      <FilterTheme><AdminFilters view="people" q={q} placeholder="成员账号或编号" params={isTeam && team ? {tab:"teams",team:team.owner_id} : {}}>
        {!isTeam && <FilterSelect name="team" label="所属渠道" initial={args.team === "direct" ? "direct" : selected ?? ""} options={teamOptions} />}
        <FilterSelect name="level" label="成员等级" initial={level} options={Object.fromEntries([["","全部等级"],...levels.map((item,i) => [String(i),item.title])])} />
        <FilterSelect name="rate" label="通过率" initial={rate} options={{"":"全部通过率",full:"100%",low:"低于 100%",none:"暂无样本"}} />
        <FilterDates from={window.from} to={window.to} />
      </AdminFilters></FilterTheme>
      <WindowError reversed={window.reversed} />
      <MemberRows rows={members.rows} />
      <AdminPages view="people" params={{q,level,rate,team:args.team,tab:isTeam ? "teams" : undefined,from:window.from,to:window.to}} page={page} more={members.more} />
    </>}
  </>;
}
