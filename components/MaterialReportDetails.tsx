import { FileDown } from "lucide-react";
import type { MaterialReport } from "@/lib/workbench";
import { Status } from "./Records";

export function MaterialReportDetails({ report }: { report: MaterialReport }) {
  const label = report.verdict === "void" ? "确认异常 · PASS" : report.verdict === "resume" ? "素材正常 · 申请驳回" : "待人工复核";
  return <>
    <Status value={!report.verdict ? "material_review" : "approved"} label={label} />
    {report.location && <p className="verbatim">异常位置 · {report.location}</p>}
    <p className="verbatim">问题说明 · {report.note}</p>
    {report.attachment_name && <div className="material-proof">
      {/\.(png|jpe?g|webp)$/i.test(report.attachment_name) && <a href={`/files/${report.id}?preview=1`} target="_blank" rel="noreferrer">
        <img src={`/files/${report.id}?preview=1`} alt="查看素材异常截图" width={96} height={96} loading="lazy" />
      </a>}
      <a className="external" href={`/files/${report.id}`}><FileDown size={16} />{report.attachment_name}</a>
    </div>}
    {report.reply && <p className="verbatim">审核反馈 · {report.reply}</p>}
  </>;
}
