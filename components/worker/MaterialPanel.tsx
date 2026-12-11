import Link from "next/link";
import { acceptMaterial, reportMaterial } from "@/app/material-actions";
import type { Order } from "@/lib/records";
import type { MaterialReport } from "@/lib/workbench";
import { ActionForm } from "@/components/ActionForm";
import { AttachmentInput } from "@/components/AttachmentInput";
import { External } from "@/components/Records";
import { MaterialReportDetails } from "@/components/MaterialReportDetails";
import { Countdown } from "./Countdown";
import { WorkspaceDialog } from "./WorkspaceDialog";

export function MaterialPanel({ order, reports, now }: { order: Order; reports: MaterialReport[]; now: number }) {
  if (!order.duration_seconds) return null;
  const open = ["inspection", "claimed"].includes(order.status);
  return <>
    {order.status === "expired" && <div className="notice warning">
      <strong>首次交付超时，任务已回收</strong><p>已扣 {order.duration_seconds} 经验，并释放 {order.duration_seconds} 秒在手额度。</p>
      <Link className="wb-text-link" href="/?view=tasks">返回任务大厅</Link>
    </div>}
    {order.status === "material_void" && <div className="notice info">
      <strong>素材异常已确认，本单作废</strong><p>已释放 {order.duration_seconds} 秒在手额度。本单不扣经验、不计积分。</p>
    </div>}
    {order.status === "material_review" && <div className="notice warning">
      <strong>人工复核中 · 交付计时暂停</strong>
      <p>剩余 {Math.ceil((reports[0]?.remaining_ms ?? 0) / 60000)} 分钟，复核期间仍占用 {order.duration_seconds} 秒额度。</p>
    </div>}
    {open && <section className="wb-panel">
      <div className="row-head"><h2>领取后检查素材</h2><Countdown key={String(order.due_at)} deadline={+new Date(order.due_at)} initial={Math.max(0, +new Date(order.due_at) - now)} /></div>
      <p>检查原片和工程是否缺失、损坏或与镜头不符。提交打回申请后暂停计时。</p>
      <div className="actions">
        {order.material_url && <External url={order.material_url}>打开项目素材</External>}
        {order.preview_url && <External url={order.preview_url}>查看原片</External>}
        {order.status === "inspection" && <ActionForm action={acceptMaterial}>
          <input type="hidden" name="id" value={order.id} /><button className="button">素材正常，开始制作</button>
        </ActionForm>}
        <WorkspaceDialog title="申请打回任务素材" label="素材异常，申请打回" secondary>
          <p>填写问题说明，并提供异常位置或截图，便于审核员定位。</p>
          <ActionForm action={reportMaterial} className="work-form">
            <input type="hidden" name="id" value={order.id} />
            <label>异常位置<input name="location" maxLength={160} placeholder="例如：原视频.mp4，00:09–00:11 黑屏" /></label>
            <AttachmentInput label="异常截图" accept="image/png,image/jpeg,image/webp" formats="PNG、JPG 和 WebP" />
            <label>问题说明<textarea name="note" maxLength={1000} rows={3} required /></label>
            <button className="button">提交申请并暂停计时</button>
          </ActionForm>
        </WorkspaceDialog>
      </div>
    </section>}
  </>;
}

export function MaterialHistory({ reports }: { reports: MaterialReport[] }) {
  return reports.map(report => <section className="wb-panel" key={report.id}>
    <h2>素材打回申请</h2><MaterialReportDetails report={report} />
  </section>);
}
