import { RowAction } from "@/components/RowAction";
import Link from "next/link";
import { referralLabel } from "@/lib/recruiting";
import { reviewRoute, trainingApplications } from "@/lib/review";
import type { QueryArgs } from "@/lib/partner-members";
import { FilterSelect, FilterTheme } from "./partner/PartnerFilters";
import { briefDate, PartnerPagination, PartnerTable, TrainingStatus } from "./partner/PartnerPrimitives";

const statuses = { pending: "待审核", rework: "待修改", approved: "已通过", all: "全部状态" };

export async function TrainingReviewDesk({ args, page }: { args: QueryArgs; page: number }) {
  const status = typeof args.status === "string" && Object.hasOwn(statuses, args.status) ? args.status : "pending";
  const { rows, more } = await trainingApplications(null, status, page);
  return <>
    <div className="page-heading"><div><h1>平台培训审核</h1><p>查看试做版本、附件、评分和修改记录。</p></div></div>
    <FilterTheme>
      <form action="/admin" method="get" className="partner-filters wb-panel" key={status}>
        <input type="hidden" name="view" value="training-review" />
        <FilterSelect name="status" label="培训状态" initial={status} options={statuses} />
        <div className="actions partner-filter-actions"><button className="button">筛选</button><Link className="button secondary" href="/admin?view=training-review">清空筛选</Link></div>
      </form>
    </FilterTheme>
    <PartnerTable label="培训审核队列" columns={["学员", "招募渠道", "培训状态", "提交版本", "最近提交", "操作"]}
      rows={rows.map(item => ({ id: item.id, cells: [
        <div><strong>{item.username}</strong><span className="meta">{referralLabel(item.id)}</span></div>, item.channel_name ?? "—",
        <TrainingStatus value={item.status as "pending" | "approved" | "rework"} />, item.version ? "第 " + item.version + " 版" : "—", briefDate(item.date),
        <RowAction action={item.status === "pending" ? "review" : "view"} href={reviewRoute(item.id, true)} label={(item.status === "pending" ? "开始审核 " : "查看记录 ")+item.username} />,
      ] }))} empty="没有符合当前条件的培训审核记录。" />
    <PartnerPagination href="/admin" args={{ view: "training-review", status }} page={page} more={more} />
  </>;
}
