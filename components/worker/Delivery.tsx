import { Pagination } from "@/components/Pagination";
import { ArrowRight, ChevronDown } from "lucide-react";
import type { Result } from "@/lib/action-result";
import { ActionForm } from "@/components/ActionForm";
import { AttachmentInput } from "@/components/AttachmentInput";
import { Empty, External, Status, SubmissionHistory } from "@/components/Records";
import { dateTime, type SubmissionPage } from "@/lib/records";
import { archiveAccept, deliveryChecklist } from "@/lib/delivery-archive";
import { SubmissionResultDialog } from "./SubmissionResultDialog";
import "./delivery.css";

export function DeliveryRules({ rubric }: { rubric?: string | null }) {
  return <>
    <p>请提交 ZIP 或 RAR。{deliveryChecklist}正式任务请用领取编号开头命名文件。</p>
    <p>对比视频上方放原片、下方放白模。两段等长，并从第 0 帧逐帧对齐。</p>
    {rubric && <External url={rubric}>查看完整验收原则</External>}
  </>;
}

export function DeliveryForm({ action, orderId, label, learning, courseVersion }: {
  action: (state: Result, data: FormData) => Promise<Result>; orderId?: string; label: string; learning?: boolean; courseVersion?: number;
}) {
  return <section id="delivery" className="wb-panel"><h2>{label}</h2>
    <ActionForm action={action} className="work-form">
      {orderId && <input type="hidden" name="id" value={orderId} />}
      {learning && <input type="hidden" name="learning" value="yes" />}
      {courseVersion && <input type="hidden" name="course_version" value={courseVersion} />}
      <p className="form-note">{deliveryChecklist}视频支持 MP4、MOV、M4V、WebM、OGV。</p>
      <AttachmentInput label="上传交付包（ZIP / RAR）" dropzone accept={archiveAccept} required />
      <label>交付说明（选填）<textarea name="worker_note" maxLength={500} rows={3} placeholder="可以注明修改内容和时间点" /></label>
      <button className="button">提交人工审核 <ArrowRight size={16} aria-hidden="true" /></button>
    </ActionForm>
  </section>;
}

export function DeliveryHistory({ records,withPager=true }: { records: SubmissionPage; withPager?:boolean }) {
  return <details open={records.pagination.page > 1 || undefined} className="wb-panel wb-delivery-history" id="submission-history">
    <summary>
      <span className="wb-history-title">提交与审核记录</span>
      {records.pagination.total > 0 && <span className="meta">{records.pagination.total} 次提交</span>}
      <ChevronDown size={19} aria-hidden="true" />
    </summary>
    {records.pagination.total ? <SubmissionHistory records={records} /> : <Empty>首次提交后，这里会显示附件、版本和审核意见。</Empty>}
    {withPager && <Pagination pagination={records.pagination} anchor="submission-history" />}
  </details>;
}

export function SubmissionResult({ kind, status, statusLabel, records, justSubmitted, resolution, deadline, revision }: {
  kind: "training" | "order"; status: string; statusLabel?: string; records: SubmissionPage;
  revision?: React.ReactNode; justSubmitted?: boolean; resolution?: string | null; deadline?: Date | null;
}) {
  const latest = records.latest;
  if (!latest) return null;
  return <SubmissionResultDialog title={kind === "training" ? "试做处理结果" : "任务处理结果"} autoOpenKey={justSubmitted ? latest.id : undefined}>
    <div className="wb-result-status">
      <Status value={status} label={statusLabel} />
      <p className="meta">第 {records.pagination.total} 次提交 · {dateTime(latest.created_at)}</p>
      {status === "pending" && <p>成果已提交，等待平台审核。</p>}
      {revision}
      {resolution && resolution !== latest.review_note && <p className="verbatim">{resolution}</p>}
      {status === "rework" && deadline && <p className="meta">{kind === "training" ? "新人奖励提交截止" : "重新提交截止"} {dateTime(deadline)}（北京时间）</p>}
    </div>
    <div><h3>提交与审核记录</h3><SubmissionHistory records={records} /></div>
    <Pagination pagination={records.pagination} />
  </SubmissionResultDialog>;
}
