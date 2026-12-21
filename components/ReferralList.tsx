import { RowNumber } from "@/components/RowNumber";
import { Pagination } from "./Pagination";
import type { PageInfo } from "@/lib/pagination";
import { batchLabel, type Referral } from "@/lib/recruiting";
import { dateTime, money } from "@/lib/records";
import { Empty, Status } from "./Records";

export function ReferralList({ records, pagination, links }: {
  records: Referral[]; pagination: PageInfo; links?: PageInfo;
}) {
  return <section aria-label="招募明细">
    <div className="channel-subheading"><h2>招募明细</h2><span className="meta">时间为北京时间</span></div>
    {!records.length ? <Empty>暂无招募记录。</Empty> : <ul className="referrals surface">
      {records.map((record, index) => {
        const settlement = record.paid_at ? "paid" : record.batch_id ? "processing" : record.approved_at ? "unpaid" : null;
        return <li className="referral-row" key={record.label}>
          <div><RowNumber index={index} pagination={pagination} /><strong className="mono">{record.label}</strong><p className="meta">{record.link_name}　{dateTime(record.joined_at)} 注册</p></div>
          <div><Status value={record.training_status ?? "new"} label={record.approved_at ? "试做通过" : record.training_status === "pending" ? "试做待审核" : record.training_status === "rework" ? "试做已打回" : "未交试做"} />
            {record.approved_at && <p className="meta">{dateTime(record.approved_at)} 通过</p>}</div>
          <div>
            {record.rate_cents === 0 ? <p className="meta">按任务验收计入渠道积分</p> : settlement ? <div className="actions"><strong className="money">{money(record.rate_cents)}</strong><Status value={record.overdue ? "rejected" : settlement}
              label={record.overdue ? "逾期未付" : settlement === "paid" ? "已结清" : settlement === "unpaid" ? "待结算" : "结算中"} /></div> : <p className="meta">通过试做后入账</p>}
            {record.due_at && <p className="meta">最晚付款 {dateTime(record.due_at)}</p>}
            {record.batch_id && <p className="meta">微信批次 <span className="mono">{batchLabel(record.batch_id)}</span>{record.paid_at && <span>{dateTime(record.paid_at)} 结清</span>}</p>}
          </div>
        </li>;
      })}
    </ul>}
    <Pagination pagination={pagination} label={links ? "招募明细" : undefined} anchor="recruiting-records"
      secondary={links && {pagination:links,param:"linksPage",label:"招募链接"}} />
  </section>;
}
