"use client";

import { Film } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";

type Preview = {
  title: string; reference: string; seconds: string;
  video: string | null; archive: string | null; localVideo?: boolean;
};

const webUrl = (value: string) => /^https?:\/\/\S+$/i.test(value) ? value : null;

export function TaskEditorPreview({ children, initial, courseVideo, courseArchive }: {
  children: ReactNode; initial: Preview; courseVideo?: string | null; courseArchive?: string | null;
}) {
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
      const course = text("material_source") === "course";
      const uploadedVideo = local("task_video");
      setPreview({
        title: text("title"), reference: text("display_number"), seconds: text("duration_seconds"), localVideo: Boolean(uploadedVideo),
        video: uploadedVideo ?? (course ? courseVideo : null) ?? webUrl(text("preview_url")) ?? (text("keep_preview") === "yes" ? initial.video : null),
        archive: local("task_archive") ?? (course ? courseArchive : null) ?? webUrl(text("material_url")) ?? (text("keep_material") === "yes" ? initial.archive : null),
      });
    }

    form.addEventListener("input",update);
    form.addEventListener("change",update);
    // The custom material source select updates a hidden field instead of emitting a native change event.
    const source = form.querySelector('[name="material_source"]');
    const observer = source ? new MutationObserver(update) : null;
    if (source) observer?.observe(source,{attributes:true,attributeFilter:["value"]});
    return () => {
      form.removeEventListener("input",update);
      form.removeEventListener("change",update);
      observer?.disconnect();
      for (const asset of objectUrls.values()) URL.revokeObjectURL(asset.url);
    };
  }, [initial,courseVideo,courseArchive]);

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
        <p className="meta">{preview.reference && <span>WM–{preview.reference}</span>}{preview.seconds && <span>{preview.seconds} 秒 · 单人领取（1 个名额）</span>}</p>
      </div>
      {preview.archive && (preview.archive.startsWith("blob:") ?
        <a className="external" href={preview.archive} download="任务素材.zip">检查已选素材包</a> : <a className="external" href={preview.archive} target="_blank" rel="noreferrer">检查任务素材包</a>)}
    </aside>
  </div>;
}
