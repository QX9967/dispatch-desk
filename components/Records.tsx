import { FileDown, ExternalLink, Inbox } from "lucide-react";
import { dateTime, type Submission } from "@/lib/records";
import { ActionForm } from "./ActionForm";
import type { Result } from "@/app/actions";

const labels: Record<string, string> = {
  pending: "待审核", rework: "待补交", approved: "已通过", claimed: "待交付",
  rejected: "未通过", cancelled: "已关闭", disputed: "待复核",
  unpaid: "待发放", processing: "处理中", paid: "已发放",
  basic: "基础", pro: "进阶",
};

export function Status({ value, label }: { value: string; label?: string }) {
  const color = ["approved", "paid"].includes(value) ? "success" :
    ["rework", "disputed", "processing"].includes(value) ? "warning" :
    ["rejected", "cancelled"].includes(value) ? "danger" : "info";
  return <span className={`status ${color}`}>{label || labels[value] || value}</span>;
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="empty"><Inbox size={22} aria-hidden="true" /><p>{children}</p></div>;
}

export function External({ url, children }: { url: string; children: React.ReactNode }) {
  return <a className="external" href={url} target="_blank" rel="noreferrer">{children}<ExternalLink size={14} aria-hidden="true" /></a>;
}

export function SubmissionHistory({ records }: { records: Submission[] }) {
  if (!records.length) return null;
  return <div className="history" aria-label="提交记录">
    {records.map((record, index) => <div className="history-line" key={record.id}>
      <div className="meta"><strong>第 {records.length - index} 次提交</strong><time>{dateTime(record.created_at)}</time></div>
      <div className="links">{record.url && <External url={record.url}>打开成果链接</External>}
        {record.attachment_name && <a className="external" href={`/files/${record.id}`}><FileDown size={15} />{record.attachment_name}</a>}</div>
      {(record.reviewer || record.review_note) && <p>{record.reviewer && <span className="muted">{record.reviewer}　</span>}{record.review_note || "审核已记录"}</p>}
    </div>)}
  </div>;
}

export function SubmitWork({ action, orderId, label }: {
  action: (state: Result, data: FormData) => Promise<Result>; orderId?: string; label: string;
}) {
  return <ActionForm action={action} className="work-form">
    {orderId && <input type="hidden" name="id" value={orderId} />}
    <div className="form-grid">
      <label>成果链接<input name="url" type="url" maxLength={2000} placeholder="https://" /></label>
      <label>上传附件<input name="file" type="file" accept=".png,.jpg,.jpeg,.webp,.pdf,.zip" /></label>
    </div>
    <p className="form-note">链接或附件填写一项即可。附件支持图片、PDF 或 ZIP，最大 5 MB。</p>
    <button className="button">{label}</button>
  </ActionForm>;
}
