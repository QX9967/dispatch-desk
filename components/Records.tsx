import { RowNumber } from "@/components/RowNumber";
import { ReviewScreenshots } from "@/components/ReviewScreenshots";
import { FileDown, ExternalLink, Inbox } from "lucide-react";
import { dateTime, type SubmissionPage } from "@/lib/records";
import { trainingDecisionLabels, trainingScoreFields } from "@/lib/training-scores";

const labels: Record<string, string> = {
  pending: "待审核", rework: "待修改", approved: "已通过", claimed: "待交付",
  rejected: "未通过", cancelled: "已关闭", disputed: "待复核",
  unpaid: "待兑换", processing: "兑换中", paid: "已兑换",
  basic: "基础", pro: "进阶",
  inspection: "待验素材", material_review: "素材复核中", material_void: "素材作废", expired: "超时回收",
};

export function Status({ value, label }: { value: string; label?: string }) {
  const color = ["approved", "paid"].includes(value) ? "success" :
    ["rework", "disputed", "processing", "material_review", "expired"].includes(value) ? "warning" :
    ["rejected", "cancelled", "material_void"].includes(value) ? "danger" : "info";
  return <span className={`status ${color}`}>{label || labels[value] || value}</span>;
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="empty"><Inbox size={22} aria-hidden="true" /><p>{children}</p></div>;
}

export function External({ url, children }: { url: string; children: React.ReactNode }) {
  return <a className="external" href={url} target="_blank" rel="noreferrer">{children}<ExternalLink size={14} aria-hidden="true" /></a>;
}

export function SubmissionHistory({ records }: { records: SubmissionPage }) {
  if (!records.rows.length) return null;
  return <div className="history" aria-label="提交记录">
    {records.rows.map((record, index) => <div className="history-line" key={record.id}>
      <div className="meta"><RowNumber index={index} pagination={records.pagination} /><strong>第 {records.firstVersion - index} 次提交</strong><time>{dateTime(record.created_at)}</time>
        {record.course_version && <span>课程 V{record.course_version}</span>}
        {record.training_decision && <span>{trainingDecisionLabels[record.training_decision]}</span>}
        {record.revision_kind && <span>打回修改</span>}</div>
      <div className="links">{record.url && <External url={record.url}>打开成果链接</External>}
        {record.attachment_name && <a className="external" href={`/files/${record.id}`}><FileDown size={15} />{record.attachment_name}</a>}</div>
      {record.worker_note && <p className="verbatim">{record.worker_note}</p>}
      {record.reviewed_at && <p className="meta">审核时间 <time>{dateTime(record.reviewed_at)}</time></p>}
      {(record.reviewer || record.review_note) && <p>{record.reviewer && <span className="muted">{record.reviewer}　</span>}{record.review_note || "审核已记录"}</p>}
      <ReviewScreenshots ids={record.screenshots} />
      {record.training_scores && <TrainingScoreSummary scores={record.training_scores} />}
    </div>)}
  </div>;
}

export function TrainingScoreSummary({ scores }: { scores: number[] }) {
  return <p className="meta"><strong>总分 {scores.reduce((total, score) => total + score, 0)} / 100</strong>
    {trainingScoreFields.map((field, index) => <span key={field.name}>{field.label} {scores[index]} / {field.max}</span>)}</p>;
}
