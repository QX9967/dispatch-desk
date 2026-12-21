import { RowNumber } from "@/components/RowNumber";
import { Pagination } from "@/components/Pagination";
import { RowAction } from "@/components/RowAction";
import { TaskNumbers } from "@/components/TaskNumbers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CopyInvite } from "@/components/ChannelControls";
import { AccountManagement } from "@/components/AccountManagement";
import { Empty, Status, TrainingScoreSummary } from "@/components/Records";
import { BackLink, Facts, PageHeading } from "@/components/worker/Primitives";
import { channelPointPath } from "@/lib/channel-points";
import {
  memberDateFields, memberOrders, memberStages, memberVersions, partnerMember, partnerMembers, partnerTraining,
  rateFilters, trainingStates, type ChannelMember, type QueryArgs,
} from "@/lib/partner-members";
import { learningPath, referralLabel } from "@/lib/recruiting";
import { trainingDecisionLabels } from "@/lib/training-scores";
import { experienceLevel, levels, pointLabel } from "@/lib/workbench";
import { FilterDates, FilterSelect, FilterTheme } from "./PartnerFilters";
import { briefDate, PartnerTable, TrainingStatus, WindowError } from "./PartnerPrimitives";

const membersPath = "/partner?view=members";
const trainingPath = "/partner?view=training";

function MemberName({ member }: { member: Pick<ChannelMember, "id" | "username" | "display_name"> }) {
  const name = member.display_name ?? member.username;
  return <div className="partner-person">
    <span className="wb-avatar" aria-hidden="true">{name.slice(0, 1).toUpperCase()}</span>
    <div><Link href={membersPath + "&member=" + member.id}>{name}</Link><small>{referralLabel(member.id)}</small></div>
  </div>;
}

function acceptanceRate(member: ChannelMember) {
  if (!member.final_seconds) return "暂无样本";
  return new Intl.NumberFormat("zh-CN", { style: "percent", maximumFractionDigits: 1 }).format(member.passed_seconds / member.final_seconds);
}

function DateColumn(member: ChannelMember, field: string) {
  return briefDate(field === "approved" ? member.approved_at : field === "accepted" ? member.accepted_at : member.joined_at);
}

export async function PartnerMembers({ owner, args, page }: { owner: string; args: QueryArgs; page: number }) {
  const { rows, filters: f, pagination } = await partnerMembers(owner, args, page);
  return <>
    <PageHeading title="我的用户" description="查看通过本渠道注册的成员、培训进度和正式任务表现。" />
    <FilterTheme>
      <form action="/partner" method="get" className="partner-filters wb-panel" key={JSON.stringify(f)}>
        <input type="hidden" name="view" value="members" />
        <label>搜索成员<input type="search" name="q" defaultValue={f.q} maxLength={60} placeholder="账号、名称或招募编号" /></label>
        <FilterSelect name="status" label="培训状态" initial={f.status} options={{ "": "全部状态", ...trainingStates }} />
        <FilterSelect name="first" label="首单状态" initial={f.first} options={{ "": "全部状态", yes: "已完成", no: "未完成" }} />
        <FilterSelect name="level" label="成员等级" initial={f.level}
          options={{ "": "全部等级", ...Object.fromEntries(levels.map((level, index) => [String(index), level.title])) }} />
        <FilterSelect name="rate" label="正式任务达标率" initial={f.rate} options={{ "": "全部", ...rateFilters }} />
        <FilterSelect name="stage" label="跟进事项" initial={f.stage} options={{ "": "全部成员", ...memberStages }} />
        <FilterSelect name="date" label="时间类型" initial={f.date} options={memberDateFields} />
        <FilterDates from={f.window.from} to={f.window.to} />
        <div className="actions partner-filter-actions"><button className="button">筛选</button><a className="button secondary" href={membersPath}>清空筛选</a></div>
      </form>
    </FilterTheme>
    <WindowError reversed={f.window.reversed} />
    <PartnerTable pagination={pagination} label="渠道成员列表" columns={["学员", "账号状态", "等级", "培训进度", "首单", "正式任务达标率", "达标秒数", "贡献提成", memberDateFields[f.date as keyof typeof memberDateFields]]}
      rows={rows.map(member => ({ id: member.id, cells: [
        <MemberName member={member} />, member.enabled ? "已启用" : "已禁用", levels[experienceLevel(member.experience)].title,
        <TrainingStatus value={member.training_status} />, member.first_accepted_at ? "已完成" : "未完成", acceptanceRate(member),
        member.passed_seconds + " 秒", pointLabel(member.commission_tenths), DateColumn(member, f.date),
      ] }))} empty="没有符合当前条件的成员。" />
  </>;
}

export async function PartnerMemberDetail({ owner, id, page, saved }: { owner: string; id: string; page: number; saved: boolean }) {
  const member = await partnerMember(owner, id);
  if (!member) notFound();
  const { rows, pagination } = await memberOrders(member, page);
  const timeline = [
    ["通过「" + member.link_name + "」注册", member.joined_at],
    ["开始学习", member.learning_started_at], ["最近试做提交", member.submitted_at],
    ["平台审核通过", member.approved_at], ["首单验收通过", member.first_accepted_at], ["最近正式验收", member.accepted_at],
  ] as const;
  return <>
    <BackLink href={membersPath}>返回我的用户</BackLink>
    <PageHeading title={member.display_name ?? member.username} description={referralLabel(member.id) + " · " + levels[experienceLevel(member.experience)].title}
      aside={<Link className="button secondary" href={trainingPath + "&member=" + member.id}>查看培训记录</Link>} />
    {saved && <p className="notice success" role="status">账号资料已更新。</p>}
    <section className="wb-panel">
      <AccountManagement id={member.id} username={member.username} displayName={member.display_name} enabled={member.enabled} />
    </section>
    <div className="partner-split">
      <section className="wb-panel">
        <h2>正式任务表现</h2>
        <Facts rows={[
          ["净经验", member.experience],
          ["正式任务达标率", acceptanceRate(member)],
          ["已通过／已有最终验收结论", member.passed_seconds + " 秒 / " + member.final_seconds + " 秒"],
          ["贡献提成", pointLabel(member.commission_tenths)],
        ]} />
        <p className="meta">达标率按正式任务验收通过秒数除以已有最终结论的秒数计算。</p>
      </section>
      <section className="wb-panel">
        <h2>学员进度</h2>
        <ol className="partner-timeline">{timeline.map(([label, date], index) => <li key={label} data-done={date ? "yes" : "no"}>
          <span><RowNumber index={index} />{label}</span>{date ? <time dateTime={new Date(date).toISOString()}>{briefDate(date)}</time> : <span className="meta">暂无记录</span>}
        </li>)}</ol>
      </section>
    </div>
    <section className="wb-section">
      <div className="wb-section-head"><h2>正式验收记录</h2></div>
      <PartnerTable pagination={pagination} label="正式验收记录" columns={["任务", "验收时间", "时长", "结果", "提成"]}
        rows={rows.map(order => ({ id: order.id, cells: [
          <div><strong>{order.title}</strong><p className="meta"><TaskNumbers code={order.code} orderId={order.id} /></p></div>, briefDate(order.date), order.seconds + " 秒",
          <Status value={order.status} />, order.has_commission ? <RowAction href={channelPointPath(order.id, 0)} label="查看计算明细" /> : "—",
        ] }))} empty="这个成员还没有带有效时长的正式任务验收记录。" />
    </section>
  </>;
}

export async function PartnerTraining({ owner, args, page }: { owner: string; args: QueryArgs; page: number }) {
  const { totals, rows, pagination, q, status } = await partnerTraining(owner, args, page);
  return <>
    <PageHeading title="新人培训" aside={<Link className="button secondary" href="/partner?view=course">预览完整课程</Link>} />
    <nav className="partner-metrics partner-training-counts" aria-label="按培训进度查看成员">
      {Object.entries(trainingStates).map(([key, name]) => <Link key={key} href={trainingPath + "&status=" + key}
        aria-current={status === key ? "page" : undefined}><span>{name}</span><strong>{totals.get(key as keyof typeof trainingStates) ?? 0}</strong></Link>)}
    </nav>
    <FilterTheme>
      <form action="/partner" method="get" className="partner-filters wb-panel" key={q + ":" + status}>
        <input type="hidden" name="view" value="training" />
        <label>搜索成员<input type="search" name="q" defaultValue={q} maxLength={60} placeholder="账号、名称或招募编号" /></label>
        <FilterSelect name="status" label="培训状态" initial={status} options={{ "": "全部状态", ...trainingStates }} />
        <div className="actions partner-filter-actions"><button className="button">筛选</button><Link className="button secondary" href={trainingPath}>清空筛选</Link></div>
      </form>
    </FilterTheme>
    <PartnerTable pagination={pagination} label="成员培训进度" columns={["学员", "培训状态", "最近提交", "最近平台审核", "操作"]}
      rows={rows.map(member => ({ id: member.id, cells: [
        <MemberName member={member} />, <TrainingStatus value={member.training_status} />, briefDate(member.submitted_at), briefDate(member.reviewed_at),
        <div className="actions"><RowAction href={trainingPath + "&member=" + member.id} label={"查看记录 "+member.username} />
          <CopyInvite path={learningPath(member.id)} label="学习链接" /></div>,
      ] }))} empty="没有符合当前条件的培训成员。" />
  </>;
}

export async function PartnerTrainingRecord({ owner, id,page }: { owner: string; id: string; page:number }) {
  const member = await partnerMember(owner, id);
  if (!member) notFound();
  const {rows:versions,pagination} = await memberVersions(member,page);
  return <>
    <BackLink href={trainingPath}>返回培训进度</BackLink>
    <PageHeading title={member.username + " · 培训记录"} description={referralLabel(member.id)}
      aside={<div className="actions"><Link className="button secondary" href={membersPath + "&member=" + member.id}>学员详情</Link>
        <CopyInvite path={learningPath(member.id)} label="学习链接" /></div>} />
    <section className="wb-panel">
      <div className="row-head"><h2>试做版本</h2><TrainingStatus value={member.training_status} /></div>
      {versions.length ? <ol className="partner-versions">{versions.map((version, index) => <li key={version.id}>
        <h3><RowNumber index={index} pagination={pagination} />第 {pagination.total - (pagination.page-1)*pagination.size - index} 版</h3>
        <p className="meta">提交 {briefDate(version.created_at)}{version.reviewed_at && <> · 审核 {briefDate(version.reviewed_at)}</>}
          {version.training_decision && <> · {trainingDecisionLabels[version.training_decision]}</>}</p>
        {version.training_scores && <TrainingScoreSummary scores={version.training_scores} />}
        {version.review_note && <p className="verbatim">{version.review_note}</p>}
      </li>)}</ol> : <Empty>成员还没有提交试做。</Empty>}
      <Pagination pagination={pagination} />
    </section>
  </>;
}
