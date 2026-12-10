import { reviewMaterial } from "@/app/material-actions";
import { materialQueue, orderNumber } from "@/lib/workbench";
import { ActionForm } from "./ActionForm";
import { Empty, External } from "./Records";
import { MaterialReportDetails } from "./MaterialReportDetails";

export async function MaterialReviewDesk() {
  const queue = await materialQueue();
  return <>
    <div className="page-heading"><div><h1>素材复核工作台</h1><p>核对原片、工程和异常说明，处理后恢复计时或作废本单。</p></div><span className="count">{queue.length} 项待处理</span></div>
    <div className="list">
      {queue.length === 0 && <Empty>暂无待复核的素材申请。</Empty>}
      {queue.map(report => <article className="surface body-section" key={report.id}>
        <h2>{report.title}</h2>
        <p className="meta">{report.username} · 本单 {orderNumber(report.order_id)} · 剩余 {Math.ceil(report.remaining_ms / 60000)} 分钟</p>
        <MaterialReportDetails report={report} />
        <div className="links">
          {report.material_url && <External url={report.material_url}>查看项目素材</External>}
          {report.preview_url && <External url={report.preview_url}>查看原片</External>}
        </div>
        <ActionForm action={reviewMaterial} className="work-form">
          <input type="hidden" name="id" value={report.id} />
          <label>处理说明<textarea name="reply" required rows={2} maxLength={1000} /></label>
          <div className="actions">
            <button name="decision" value="resume" className="button">素材正常，恢复计时</button>
            <button name="decision" value="void" className="button secondary">确认异常，作废本单</button>
          </div>
        </ActionForm>
      </article>)}
    </div>
  </>;
}
