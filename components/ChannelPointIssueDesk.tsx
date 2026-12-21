import { NumberField } from "@/components/NumberSearch";
import { TaskNumbers } from "@/components/TaskNumbers";
import Link from "next/link";
import { confirmChannelPointIssue } from "@/app/channel-actions";
import { channelPoints } from "@/lib/channel-points";
import type { QueryArgs } from "@/lib/partner-members";
import { pointLabel } from "@/lib/workbench";
import { ActionForm } from "./ActionForm";
import { Status } from "./Records";
import { FilterDates, FilterSelect, FilterTheme } from "./partner/PartnerFilters";
import { briefDate, PartnerPagination, PartnerTable, WindowError } from "./partner/PartnerPrimitives";

const ledger = "/admin?view=payouts&ledger=points";

export async function ChannelPointIssueDesk({ args, page }: { args: QueryArgs; page: number }) {
  const { rows, status, kind, window, more } = await channelPoints(null, args, page);
  return <>
    <div className="page-heading"><div><h1>渠道积分兑换</h1><p>核对正式订单提成和达标奖励，登记兑换结果。</p></div></div>
    <FilterTheme>
      <form action="/admin" method="get" className="partner-filters wb-panel" key={JSON.stringify([args.q, kind, status, window.from, window.to])}>
        <input type="hidden" name="view" value="payouts" />
        <input type="hidden" name="ledger" value="points" />
        <FilterSelect name="state" label="兑换状态" initial={status} options={{ pending: "待兑换", issued: "已兑换", all: "全部状态" }} />
        <NumberField value={args.q} />
        <FilterSelect name="type" label="流水类型" initial={kind} options={{ "": "全部类型", commission: "任务提成", reward: "达标奖励" }} />
        <FilterDates from={window.from} to={window.to} />
        <div className="actions partner-filter-actions"><button className="button">筛选</button><Link className="button secondary" href={ledger}>清空筛选</Link></div>
      </form>
    </FilterTheme>
    <WindowError reversed={window.reversed} />
    <PartnerTable label="渠道积分兑换流水" columns={["渠道", "来源", "验收时间", "积分", "兑换状态", "操作"]}
      rows={rows.map(line => ({ id: line.order_id + ":" + line.milestone, cells: [
        line.channel_name, <div><strong>{line.milestone ? line.milestone + " 秒达标奖励" : line.title}</strong>
          <p className="meta">{line.username} · <TaskNumbers code={line.code} orderId={line.order_id} /></p></div>,
        briefDate(line.accepted_at), pointLabel(line.point_tenths), <Status value={line.issued_at ? "paid" : "unpaid"} />,
        line.issued_at ? <p className="meta">{briefDate(line.issued_at)} · {line.issuer}</p> : <ActionForm action={confirmChannelPointIssue}>
          <input type="hidden" name="id" value={line.order_id} /><input type="hidden" name="milestone" value={line.milestone} />
          <label>兑换编号<input name="reference" maxLength={120} required /></label>
          <button className="button secondary">登记兑换</button>
        </ActionForm>,
      ] }))} empty="没有符合当前条件的积分流水。" />
    <PartnerPagination href="/admin" args={args} page={page} more={more} />
  </>;
}
