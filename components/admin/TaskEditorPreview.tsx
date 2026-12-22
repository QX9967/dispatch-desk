"use client";

import { durationLabel, taskPreviewUrl, videoDurationMs } from "@/lib/task-video";
import { attachmentLimitBytes, attachmentLimitMb } from "@/lib/attachment-limits";
import { taskTiers } from "@/lib/task-terms";
import { Film } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";

type Preview = {
  title: string; videoMs: number | null;
  video: string | null; archive: string | null; localVideo?: boolean;
};

export function TaskEditorPreview({ children, initial }: { children: ReactNode; initial: Preview & { claimed: number; claimUntil?: string } }) {
  const [error, setError] = useState("");
  const [formError, setFormError] = useState("");
  const root = useRef<HTMLElement>(null);
  const [preview, setPreview] = useState<Preview>(initial);

  useEffect(() => {
    const form = root.current?.querySelector("form");
    if (!form) return;
    const objectUrls = new Map<string,{ file: File; url: string }>();
    function update() {
      if (!form) return;
      setFormError("");
      function local(name: string) {
        const file = (form?.elements.namedItem(name) as HTMLInputElement)?.files?.[0];
        const existing = objectUrls.get(name);
        if (existing && existing.file === file) return existing.url;
        if (existing) URL.revokeObjectURL(existing.url);
        objectUrls.delete(name);
        if (!(file instanceof File) || !file.size) return null;
        const url = URL.createObjectURL(file);
        objectUrls.set(name, {file,url});
        return url;
      }
      const previous = objectUrls.get("task_video")?.url;
      const uploadedVideo = local("task_video");
      const archive = local("task_archive") ?? initial.archive;
      const title = (form.elements.namedItem("title") as HTMLInputElement).value.trim();
      setPreview(current => ({
        title, archive, localVideo: Boolean(uploadedVideo), video: uploadedVideo ?? initial.video,
        videoMs: uploadedVideo ? previous === uploadedVideo ? current.videoMs : null : initial.videoMs,
      }));
      if (uploadedVideo === previous) return;
      setError("");
      const asset = objectUrls.get("task_video");
      if (asset) videoDurationMs(asset.file).then(videoMs => {
        if (asset === objectUrls.get("task_video")) setPreview(current => ({...current,videoMs}));
      }).catch(error => {
        if (asset === objectUrls.get("task_video")) setError(error instanceof RangeError ? "原片文件不完整，请重新上传。" : error.message);
      });
    }
    update();
    form.addEventListener("input",update);
    form.addEventListener("change",update);
    return () => {
      form.removeEventListener("input",update);
      form.removeEventListener("change",update);
      for (const asset of objectUrls.values()) URL.revokeObjectURL(asset.url);
      objectUrls.clear();
    };
  }, [initial]);

  // Capture before ActionForm dispatches the multipart request. A failed check keeps both files selected.
  function checkBeforeUpload(event: FormEvent<HTMLElement>) {
    const form = event.target;
    if (!(form instanceof HTMLFormElement)) return;
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const data = new FormData(form, submitter);
    const publish = data.get("intent") !== "draft";
    function invalid(name: string, message: string) {
      event.preventDefault();
      event.stopPropagation();
      setFormError(message);
      const target = root.current?.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[name="${name}"]`);
      target?.focus();
      if (target?.willValidate) {
        target.setCustomValidity(message);
        target.reportValidity();
        target.setCustomValidity("");
      }
    }
    if (!String(data.get("title") ?? "").trim()) return invalid("title", "请填写任务标题");
    if (!String(data.get("requirements") ?? "").trim()) return invalid("requirements", "请填写执行要求与验收标准");
    if (publish && !Object.keys(taskTiers).some(tier => data.getAll("eligible_tiers").includes(tier))) {
      return invalid("eligible_tiers", "发布前至少选择一种领取资格");
    }
    for (const name of ["capacity", "claim_hours", "delivery_hours"]) {
      if (data.has(name) && !/^\d+$/.test(String(data.get(name)))) return invalid(name, "请填写正整数");
    }
    if (Number(data.get("capacity")) < initial.claimed) return invalid("capacity", "名额不能少于已领取数量");
    if (initial.claimUntil && data.get("claim_until") !== initial.claimUntil) {
      const time = Date.parse(String(data.get("claim_until")).replace(" ", "T") + ":00+08:00");
      if (!Number.isFinite(time) || time <= Date.now()) return invalid("claim_until", "领取截止须晚于当前时间");
    }
    let bytes = 0;
    for (const [name, extension, label, saved] of [
      ["task_video", ".mp4", "原片 MP4", initial.video && initial.videoMs],
      ["task_archive", ".zip", "任务素材 ZIP", initial.archive],
    ] as const) {
      const file = data.get(name);
      if (!(file instanceof File) || !file.name) {
        if (publish && !saved) return invalid(name, "发布前请上传" + label);
        continue;
      }
      if (!file.size || !file.name.toLowerCase().endsWith(extension)) return invalid(name, "请选择有效的" + label + "文件");
      if (file.name.length > 255) return invalid(name, "附件名称不能超过 255 个字符");
      bytes += file.size;
      if (bytes > attachmentLimitBytes) return invalid(name, `文件合计不能超过 ${attachmentLimitMb} MB`);
      if (name === "task_video" && (!preview.localVideo || !preview.videoMs)) {
        return invalid(name, error || "正在读取原片时长，请稍后再提交");
      }
    }
    setFormError("");
  }

  return <div className="adm-grid">
    <section ref={root} className="surface adm-card" onSubmitCapture={checkBeforeUpload}>
      {children}
      {formError && <p className="notice danger" role="alert">{formError}</p>}
    </section>
    <aside className="surface adm-card">
      <h2>发布预览</h2>
      {preview.video && (preview.localVideo || /\.mp4(?:[?#]|$)/i.test(preview.video)) ?
        <video className="adm-asset" key={preview.video} controls playsInline preload="metadata" src={taskPreviewUrl(preview.video)} aria-label="任务原片预览" /> :
        preview.video && /\.(png|jpe?g|webp|gif|avif)(?:[?#]|$)/i.test(preview.video) ?
          <img className="adm-asset" src={preview.video} alt="任务封面预览" /> :
          <div className="wb-task-preview"><Film size={27} aria-hidden="true" />{preview.video ? <a className="button secondary" href={preview.video} target="_blank" rel="noreferrer">打开原片预览</a> : <span>暂无原片预览</span>}</div>}
      <div><h3>{preview.title || "任务标题"}</h3>
        {error ? <p className="notice warning" role="alert">{error}</p> :
          <p className="meta" role="status">{preview.videoMs ? `原片时长 ${durationLabel(preview.videoMs)}` : preview.localVideo ? "正在读取时长…" : "上传 MP4 后自动读取时长"}</p>}
      </div>
      {preview.archive && (preview.archive.startsWith("blob:") ?
        <a className="button secondary" href={preview.archive} download="任务素材.zip">检查已选素材包</a> : <a className="button secondary" href={preview.archive} target="_blank" rel="noreferrer">检查任务素材包</a>)}
    </aside>
  </div>;
}
