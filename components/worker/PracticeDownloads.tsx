"use client";

import { RowNumber } from "@/components/RowNumber";
import { Download } from "lucide-react";
import { useState, useTransition } from "react";
import { acceptCourseAgreement } from "@/app/platform-course-actions";
import type { practiceFiles } from "@/lib/course-content";
import { WorkspaceDialog } from "./WorkspaceDialog";

type Files = ReturnType<typeof practiceFiles>;

export function PracticeDownloads({ accountId, version, agreement, initialFiles }: {
  accountId: string; version?: number; agreement: string; initialFiles: Files | null;
}) {
  const [files, setFiles] = useState(initialFiles);
  const [checked, setChecked] = useState(false);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const draft = version === undefined;
  const [previewConfirmed, setPreviewConfirmed] = useState(false);
  const needsAgreement = draft ? Boolean(agreement) && !previewConfirmed : !files;

  function confirm() {
    if (!checked || pending) return;
    if (draft) {
      setPreviewConfirmed(true);
      return;
    }
    setError("");
    startTransition(async () => {
      try {
        const result = await acceptCourseAgreement(accountId, version, checked, agreement);
        if (result.files) setFiles(result.files);
        else setError(result.error);
      } catch {
        setError("未能保存确认记录，请重试。");
      }
    });
  }

  return <WorkspaceDialog title={needsAgreement ? "素材使用与免责协议" : "练习资料下载"}
    label="查看练习资料" secondary onClose={() => { setChecked(false); setError(""); }}>
    {needsAgreement ? <>
      <div className="wb-agreement" tabIndex={0}>
        <p className="verbatim">{agreement}</p>
        <a className="wb-text-link" href="/support">有素材使用问题？提交工单</a>
      </div>
      <div className="wb-agreement-actions">
        <label><input type="checkbox" checked={checked} disabled={pending}
          onChange={event => setChecked(event.target.checked)} />我同意这个协议</label>
        <button type="button" className="button" disabled={!checked || pending} onClick={confirm}>
          {pending ? "确认中…" : "确定"}
        </button>
      </div>
      {error && <p role="alert" className="notice danger">{error}</p>}
    </> : files && <ul className="wb-course-downloads">
      {files.filter((file): file is { url: string; label: string } => Boolean(file.url)).map(({ url, label }, index) => {
        const local = url.startsWith("/media/");
        return <li key={label}>
          <a className="external" href={local ? url + "?download=1" : url}
            download={local} target={local ? undefined : "_blank"} rel="noreferrer">
            <RowNumber index={index} />{label}<Download size={14} aria-hidden="true" />
          </a>
        </li>;
      })}
      {!files[0].url && <li><small>练习素材待发布</small></li>}
    </ul>}
  </WorkspaceDialog>;
}
