import { ArrowRight } from "lucide-react";
import type { Result } from "@/lib/action-result";
import { ActionForm } from "@/components/ActionForm";
import { AttachmentInput } from "@/components/AttachmentInput";
import { Empty, External, SubmissionHistory } from "@/components/Records";
import type { Submission } from "@/lib/records";

export function DeliveryRules({ rubric }: { rubric?: string | null }) {
  return <>
    <p>交付包包含白模视频、原视频、对比视频和可编辑的动画工程。正式订单请用本单编号开头命名文件。</p>
    <p>对比视频上方放原片、下方放白模。两段等长，并从第 0 帧逐帧对齐。</p>
    {rubric && <External url={rubric}>查看完整验收原则</External>}
  </>;
}

export function DeliveryForm({ action, orderId, label, learning }: {
  action: (state: Result, data: FormData) => Promise<Result>; orderId?: string; label: string; learning?: boolean;
}) {
  return <section id="delivery" className="wb-panel"><h2>{label}</h2>
    <ActionForm action={action} className="work-form">
      {orderId && <input type="hidden" name="id" value={orderId} />}
      {learning && <input type="hidden" name="learning" value="yes" />}
      <AttachmentInput label="上传附件" accept=".png,.jpg,.jpeg,.webp,.pdf,.zip" formats="ZIP、PDF 和图片" dropzone />
      <details className="wb-delivery-link">
        <summary>使用成果链接交付</summary>
        <label>成果链接<input name="url" type="url" maxLength={2000} placeholder="https://" />
          <small>支持网盘或文件链接，请确认运营可打开。</small></label>
      </details>
      <label>交付说明（选填）<textarea name="worker_note" maxLength={500} rows={3} placeholder="可以注明修改的镜头和时间点" /></label>
      <button className="button">提交人工审核 <ArrowRight size={16} aria-hidden="true" /></button>
    </ActionForm>
  </section>;
}

export function DeliveryHistory({ records }: { records: Submission[] }) {
  return <section className="wb-panel"><h2>提交与审核记录</h2>
    {records.length ? <SubmissionHistory records={records} /> : <Empty>首次提交后，这里会显示文件名、版本和审核结果。</Empty>}
  </section>;
}
