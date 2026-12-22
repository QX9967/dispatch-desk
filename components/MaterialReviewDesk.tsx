import { RowNumber } from "@/components/RowNumber";
import { Pagination } from "@/components/Pagination";
import { TaskNumbers } from "@/components/TaskNumbers";
import { Back } from "./admin/AdminPrimitives";
import { uuid } from "@/lib/input";
import { dateTime } from "@/lib/records";
import { reviewMaterial } from "@/app/material-actions";
import { materialQueue } from "@/lib/workbench";
import { ActionForm } from "./ActionForm";
import { Empty, External } from "./Records";
import { MaterialReportDetails } from "./MaterialReportDetails";
import { PendingReviewNav } from "./admin/PendingReviewNav";

export async function MaterialReviewDesk({ item,page }: { item?: string; page:number }) {
  const {rows:queue,pagination} = await materialQueue(page,uuid(item) ? item : undefined);
  return <>
    <div className="row-head">
      <Back href="/admin?view=review&type=materials">返回素材复核列表</Back>
      {uuid(item) && <PendingReviewNav kind="materials" id={item} />}
    </div>
    <div className="page-heading"><div><h1>素材复核工作台</h1><p>核对原片、工程和异常说明，处理后恢复计时或作废本单。</p></div><span className="count">{item ? queue.filter(row => !row.verdict).length : pagination.total} 项待处理</span></div>
    <div className="list">
      {queue.length === 0 && <Empty>暂无待复核的素材申请。</Empty>}
      {queue.map((report, index) => <article key={report.id}>
        <div className="adm-section-title"><h2><RowNumber ascending index={index} pagination={pagination} />{report.title}</h2><span className="meta">{report.username} · <TaskNumbers code={report.code} orderId={report.order_id} copy /></span></div>
        <div className="review-detail">
          <section className="surface body-section">
            <h3>本次审核材料</h3>
            {report.preview_url && (/\.mp4(?:[?#]|$)/i.test(report.preview_url) ?
              <video className="adm-asset" src={report.preview_url} controls playsInline preload="metadata" aria-label="任务原片" /> :
              <External url={report.preview_url}>查看原片</External>)}
            <MaterialReportDetails report={report} />
            <p className="meta">提交时间 {dateTime(report.created_at)} · 暂停时剩余 {Math.ceil(report.remaining_ms / 60000)} 分钟</p>
            {report.material_url && <External url={report.material_url}>查看项目素材</External>}
            {report.reviewed_at && <p className="meta">复核于 {dateTime(report.reviewed_at)} · {report.reviewer}</p>}
          </section>
          {!report.verdict && <section className="surface body-section"><h3>平台处理意见</h3>
            <ActionForm action={reviewMaterial} className="work-form" confirm={{
              resume: "确认素材正常并恢复订单计时？",
              void: "确认素材异常并作废本单？",
            }}>
              <input type="hidden" name="id" value={report.id} />
              <label>处理说明<textarea name="reply" required rows={3} maxLength={1000} /></label>
              <div className="actions">
                <button name="decision" value="resume" className="button">素材正常，恢复计时</button>
                <button name="decision" value="void" className="button secondary">确认异常，作废本单</button>
              </div>
            </ActionForm>
          </section>}
        </div>
      </article>)}
    </div>
    {!item && <Pagination pagination={pagination} />}
  </>;
}
