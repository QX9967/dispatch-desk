import { TaskNumbers } from "@/components/TaskNumbers";
import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { CopyInvite } from "@/components/ChannelControls";
import { BackLink, FilterLinks, PageHeading } from "@/components/worker/Primitives";
import { channelPointPath, channelPoints, channelPointSummary, type ChannelBand } from "@/lib/channel-points";
import { memberStages, partnerActivity, queryPath } from "@/lib/partner-members";
import { dateTime } from "@/lib/records";
import { channelLinks, registrationPath, type RecruitingLink } from "@/lib/recruiting";
import { pointLabel, pointRate } from "@/lib/workbench";
import { briefDate, PartnerTable } from "./PartnerPrimitives";
import { ChannelRules } from "./PartnerShell";

export function InviteActions({ link }: { link: RecruitingLink }) {
  return <div className="actions partner-invites">
    <CopyInvite key={link.id} path={registrationPath(link.id)} />
    <Link className="button secondary" href={"/partner?view=invite&link=" + link.id}>预览注册页 <ArrowUpRight size={15} aria-hidden="true" /></Link>
  </div>;
}

export function PartnerInvitePreview({ channel, link, active }: { channel: string; link: RecruitingLink; active: boolean }) {
  return <>
    <BackLink href={"/partner?view=recruiting&link=" + link.id}>返回招募链接</BackLink>
    <PageHeading title="邀请注册预览" description={link.name} />
    <section className="wb-panel partner-invite-preview">
      <h2>加入{channel}</h2>
      <p>通过此招募链接创建接单账号，注册后进入新人培训。</p>
      <p className="meta">注册时会记录「{channel}」为你的招募渠道。</p>
      {active ? <CopyInvite path={registrationPath(link.id)} /> : <p className="notice warning">渠道已暂停，此链接暂不可注册。</p>}
    </section>
  </>;
}

const periods = { week: "近 7 天", month: "本月", all: "全部" } as const;

export async function PartnerOverview({ owner, name, active, bands, period }: {
  owner: string; name: string; active: boolean; bands: ChannelBand[]; period: keyof typeof periods;
}) {
  const today = dateTime(new Date()).slice(0, 10);
  const from = period === "all" ? undefined : period === "month" ? today.slice(0, 7) + "-01 00:00" :
    dateTime(new Date(Date.now() - 6 * 86_400_000)).slice(0, 10) + " 00:00";
  const [summary, activity, { rows }, links] = await Promise.all([
    channelPointSummary(owner, period), partnerActivity(owner, period), channelPoints(owner, { type: "commission", from }, 1, 4), channelLinks(owner),
  ]);
  const level = bands.findLast(band => summary.seconds >= band.start_seconds);
  const reward = bands.find(band => band.reward_tenths && band.end_seconds !== null && band.end_seconds > summary.seconds);
  const primary = links.find(link => link.cost_cap_cents === null);
  const followUps = (["training", "review", "first", "active"] as const).map(status => ({
    status, label: memberStages[status], value: activity[status === "active" ? "recent" : status],
  }));
  return <>
    <PageHeading title="渠道概览" description={name} aside={active && primary ? <InviteActions link={primary} /> : undefined} />
    {!active && <p className="notice warning">渠道已暂停，仍可查看历史招募和积分。</p>}
    <div className="partner-split">
      <section className="wb-panel partner-acceptance">
        <div className="row-head"><h2>团队累计达标</h2>{level && <span className="wb-level-tag">{level.level} 级渠道</span>}</div>
        <p className="partner-acceptance-value"><strong>{summary.seconds.toLocaleString("zh-CN")}</strong> 秒</p>
        {level && <p>下一秒提成 {pointRate(level.rate_tenths)}</p>}
        {reward?.end_seconds && <>
          <progress aria-label="下一奖励节点进度" value={summary.seconds} max={reward.end_seconds} />
          <small>还差 {reward.end_seconds - summary.seconds} 秒达到下一节点 · 奖励 {pointLabel(reward.reward_tenths)}</small>
        </>}
        <div className="partner-mobile-rules"><ChannelRules bands={bands} /></div>
      </section>
      <section className="wb-panel partner-overview-points">
        <div className="row-head"><h2>渠道积分</h2><Link className="button secondary" href="/partner?view=points">查看流水</Link></div>
        <Link className="partner-pending" href="/partner?view=points&state=pending"><span>当前待兑换</span><strong>{pointLabel(summary.pending)}</strong></Link>
        <div className="partner-point-totals">
          <Link href="/partner?view=points&type=commission"><span>累计任务提成</span><strong>{pointLabel(summary.commission)}</strong></Link>
          <Link href="/partner?view=points&type=reward"><span>累计达标奖励</span><strong>{pointLabel(summary.reward)}</strong></Link>
        </div>
      </section>
    </div>
    <section className="wb-section">
      <div className="wb-section-head"><h2>渠道动态</h2><FilterLinks label="统计周期"
        items={Object.entries(periods).map(([key, title]) => ({ title, href: "/partner?period=" + key, active: period === key }))} /></div>
      <div className="partner-metrics">
        <Link href={queryPath("/partner", { view: "members", from })}><span>新增学员</span><strong>{activity.joined} 人</strong></Link>
        <Link href={queryPath("/partner", { view: "points", type: "commission", from })}><span>新增达标秒数</span><strong>{summary.period_seconds} 秒</strong></Link>
        <Link href={queryPath("/partner", { view: "points", from })}><span>新增积分</span><strong>{pointLabel(summary.period_points)}</strong></Link>
      </div>
    </section>
    <section className="wb-section">
      <div className="wb-section-head"><h2>学员跟进</h2><Link className="external" href="/partner?view=members">全部 {activity.registered} 人 <ArrowRight size={14} aria-hidden="true" /></Link></div>
      <div className="partner-metrics">{followUps.map(item =>
        <Link key={item.status} href={"/partner?view=members&stage=" + item.status}><span>{item.label}</span><strong>{item.value} 人</strong></Link>)}</div>
    </section>
    <section className="wb-section">
      <div className="wb-section-head"><h2>最近贡献</h2><Link className="button secondary" href="/partner?view=points&type=commission">查看全部</Link></div>
      <PartnerTable label="最近贡献" columns={["验收时间", "贡献学员", "正式任务", "达标秒数", "任务提成"]}
        rows={rows.map(row => ({ id: row.order_id, cells: [
          briefDate(row.accepted_at), <Link href={"/partner?view=members&member=" + row.account_id}>{row.username}</Link>,
          <Link className="external" href={channelPointPath(row.order_id, 0)}>{row.title} · <TaskNumbers code={row.code} orderId={row.order_id} /></Link>,
          row.seconds + " 秒", <strong>+{pointLabel(row.point_tenths)}</strong>,
        ] }))} empty="渠道还没有已验收的正式任务。" />
    </section>
  </>;
}
