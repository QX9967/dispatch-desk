import { RowNumber } from "@/components/RowNumber";
import { RowAction } from "@/components/RowAction";
import { NumberField } from "@/components/NumberSearch";
import { TaskNumbers } from "@/components/TaskNumbers";
import { CopyNumber } from "@/components/worker/CopyNumber";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Status } from "@/components/Records";
import { BackLink, Facts, PageHeading } from "@/components/worker/Primitives";
import { channelMilestone, channelPointDetail, channelPointPath, channelPoints, channelPointSummary } from "@/lib/channel-points";
import type { QueryArgs } from "@/lib/partner-members";
import { orderNumber, pointLabel, pointRate } from "@/lib/workbench";
import { FilterDates, FilterSelect, FilterTheme } from "./PartnerFilters";
import { briefDate, PartnerTable, WindowError } from "./PartnerPrimitives";

const pointsPath = "/partner?view=points";

export const channelPointType = (milestone: number) => milestone ? "达标奖励" : "任务提成";

export async function PartnerPoints({ owner, args, page }: { owner: string; args: QueryArgs; page: number }) {
  const [totals, { rows, pagination, window, kind, status }] = await Promise.all([
    channelPointSummary(owner), channelPoints(owner, args, page),
  ]);
  return <>
    <PageHeading title="积分明细" description="查看正式任务提成、达标奖励和兑换记录。" />
    <nav className="partner-metrics partner-points-summary" aria-label="按兑换状态查看积分">
      <Link aria-current={status === "all" ? "page" : undefined} href={pointsPath}><span>累计渠道积分</span><strong>{pointLabel(totals.total)}</strong></Link>
      <Link aria-current={status === "pending" ? "page" : undefined} href={pointsPath + "&state=pending"}><span>待兑换</span><strong>{pointLabel(totals.pending)}</strong></Link>
      <Link aria-current={status === "issued" ? "page" : undefined} href={pointsPath + "&state=issued"}><span>已兑换</span><strong>{pointLabel(totals.issued)}</strong></Link>
    </nav>
    <FilterTheme>
      <form action="/partner" method="get" className="partner-filters wb-panel" key={JSON.stringify([args.q, kind, status, window.from, window.to])}>
        <input type="hidden" name="view" value="points" />
        <NumberField value={args.q} />
        <FilterSelect name="type" label="流水类型" initial={kind} options={{ "": "全部类型", commission: "任务提成", reward: "达标奖励" }} />
        <FilterSelect name="state" label="兑换状态" initial={status} options={{ all: "全部状态", pending: "待兑换", issued: "已兑换" }} />
        <FilterDates from={window.from} to={window.to} />
        <div className="actions partner-filter-actions"><button className="button">筛选</button><Link className="button secondary" href={pointsPath}>清空筛选</Link></div>
      </form>
    </FilterTheme>
    <WindowError reversed={window.reversed} />
    <PartnerTable pagination={pagination} label="渠道积分流水" columns={["验收时间", "类型", "来源", "有效秒数", "积分", "兑换状态", "明细"]}
      rows={rows.map(line => ({ id: line.order_id + ":" + line.milestone, cells: [
        briefDate(line.accepted_at), channelPointType(line.milestone),
        <div>{line.milestone ? "团队满 " + line.milestone + " 秒" :
          <Link href={"/partner?view=members&member=" + line.account_id}>{line.username}</Link>}
          <p className="meta"><TaskNumbers code={line.code} orderId={line.order_id} /></p></div>,
        line.milestone ? "—" : line.seconds + " 秒", <strong className="partner-number">+{pointLabel(line.point_tenths)}</strong>,
        <Status value={line.issued_at ? "paid" : "unpaid"} />, <RowAction href={channelPointPath(line.order_id, line.milestone)} label={"查看明细 "+line.code} />,
      ] }))} empty="没有符合当前条件的积分流水。" />
  </>;
}

export async function PartnerPointDetail({ owner, id, rawMilestone }: { owner: string; id: string; rawMilestone: unknown }) {
  const milestone = channelMilestone(rawMilestone);
  if (milestone === null) notFound();
  const data = await channelPointDetail(owner, id, milestone);
  if (!data) notFound();
  const { entry, segments, related } = data;
  const before = Number(entry.seconds_before);
  return <>
    <BackLink href={pointsPath}>返回积分明细</BackLink>
    <PageHeading title={milestone ? "达标奖励明细" : "任务提成计算"}
      description={briefDate(entry.accepted_at)} aside={<Status value={entry.issued_at ? "paid" : "unpaid"} />} />
    <div className="partner-split">
      <section className="wb-panel">
        <h2>团队累计达标秒数</h2>
        <dl className="partner-before-after">
          <div><dt>本单验收前</dt><dd>{before.toLocaleString("zh-CN")} 秒</dd></div>
          <div><dt>本单验收后</dt><dd>{(before + entry.seconds).toLocaleString("zh-CN")} 秒</dd></div>
        </dl>
        {milestone ? <>
          <h3>首次达到 {milestone} 秒</h3><p>此任务验收通过后，团队累计秒数达到奖励节点。</p>
        </> : <>
          <h3>按秒分段计提</h3>
          <PartnerTable label="任务提成分段" columns={["档位", "计提秒数", "单价", "小计"]}
            rows={segments.map(segment => ({ id: String(segment.level), cells: [
              segment.level + " 级", segment.seconds + " 秒", pointRate(segment.rate_tenths), pointLabel(segment.rate_tenths * segment.seconds),
            ] }))} empty="暂无分段记录。" />
        </>}
        <p className="partner-point-total">本笔入账 <strong>+{pointLabel(entry.point_tenths)}</strong></p>
      </section>
      <div className="wb-stack">
        <section className="wb-panel">
          <h2>来源任务</h2>
          <Facts rows={[
            ["正式任务", entry.title],
            ["任务编号", <CopyNumber label="任务编号" value={entry.code} />],
            ["领取编号", <CopyNumber label="领取编号" value={orderNumber(id)} />],
            ["贡献学员", <Link href={"/partner?view=members&member=" + entry.account_id}>{entry.username}</Link>],
            ["本单有效时长", entry.seconds + " 秒"],
            ["兑换时间", briefDate(entry.issued_at)],
            ["兑换流水", entry.issue_reference ?? "—"],
          ]} />
        </section>
        {related.length > 0 && <section className="wb-panel">
          <h2>同单积分流水</h2>
          {related.map((line, index) => <Link className="partner-related" key={line.milestone} href={channelPointPath(line.order_id, line.milestone)}>
            <span><RowNumber index={index} />{line.milestone ? line.milestone + " 秒达标奖励" : "任务提成计算"}</span><strong>+{pointLabel(line.point_tenths)}</strong>
          </Link>)}
        </section>}
      </div>
    </div>
  </>;
}
