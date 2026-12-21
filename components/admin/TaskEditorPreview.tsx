"use client";

import { durationLabel, videoDurationMs } from "@/lib/task-video";
import { Film } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";

type Preview = {
  title: string; videoMs: number | null;
  video: string | null; archive: string | null; localVideo?: boolean;
};

export function TaskEditorPreview({ children, initial }: { children: ReactNode; initial: Preview }) {
  const [error, setError] = useState("");
  const root = useRef<HTMLElement>(null);
  const [preview, setPreview] = useState(initial);

  useEffect(() => {
    const form = root.current?.querySelector("form");
    if (!form) return;
    const objectUrls = new Map<string,{ file: File; url: string }>();
    function update() {
      if (!form) return;
      const data = new FormData(form);
      const text = (field: string) => String(data.get(field) ?? "").trim();
      function local(name: string) {
        const file = data.get(name);
        const existing = objectUrls.get(name);
        if (file instanceof File && file.size && file.name === existing?.file.name && file.lastModified === existing.file.lastModified
          && file.size === existing.file.size) return existing.url;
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
      const title = text("title");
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
    form.addEventListener("input",update);
    form.addEventListener("change",update);
    return () => {
      form.removeEventListener("input",update);
      form.removeEventListener("change",update);
      for (const asset of objectUrls.values()) URL.revokeObjectURL(asset.url);
      objectUrls.clear();
    };
  }, [initial]);

  return <div className="adm-grid">
    <section ref={root} className="surface adm-card">{children}</section>
    <aside className="surface adm-card">
      <h2>发布预览</h2>
      {preview.video && (preview.localVideo || /\.mp4(?:[?#]|$)/i.test(preview.video)) ?
        <video className="adm-asset" key={preview.video} controls playsInline preload="metadata" src={preview.video} aria-label="任务原片预览" /> :
        preview.video && /\.(png|jpe?g|webp|gif|avif)(?:[?#]|$)/i.test(preview.video) ?
          <img className="adm-asset" src={preview.video} alt="任务封面预览" /> :
          <div className="wb-task-preview"><Film size={27} aria-hidden="true" />{preview.video ? <a className="external" href={preview.video} target="_blank" rel="noreferrer">打开原片预览</a> : <span>暂无原片预览</span>}</div>}
      <div><h3>{preview.title || "任务标题"}</h3>
        {error ? <p className="notice warning" role="alert">{error}</p> :
          <p className="meta" role="status">{preview.videoMs ? `原片时长 ${durationLabel(preview.videoMs)}` : preview.localVideo ? "正在读取时长…" : "上传 MP4 后自动读取时长"}</p>}
      </div>
      {preview.archive && (preview.archive.startsWith("blob:") ?
        <a className="external" href={preview.archive} download="任务素材.zip">检查已选素材包</a> : <a className="external" href={preview.archive} target="_blank" rel="noreferrer">检查任务素材包</a>)}
    </aside>
  </div>;
}
