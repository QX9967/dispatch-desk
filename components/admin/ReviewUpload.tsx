"use client";

import { ImagePlus } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { screenshotIssue, screenshotLimit, screenshotMb, screenshotTypes } from "@/lib/screenshot-rules";
import { ScreenshotGallery } from "../ReviewScreenshots";

export function ReviewUpload({ enabled }: { enabled: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [urls, setUrls] = useState<string[]>([]);
  const [error, setError] = useState("");

  const add = useCallback((incoming: FileList) => {
    if (!incoming.length || input.current?.matches(":disabled")) return;
    const next = [...files, ...incoming];
    const issue = screenshotIssue(next);
    setError(issue);
    if (!issue) setFiles(next);
  }, [files]);

  useEffect(() => {
    const previews = files.map(file => URL.createObjectURL(file));
    setUrls(previews);
    return () => previews.forEach(url => URL.revokeObjectURL(url));
  }, [files]);

  useEffect(() => {
    const form = input.current?.form;
    if (!form || !enabled) return;
    // Include pasted and dropped screenshots when ActionForm constructs FormData.
    function append(event: FormDataEvent) {
      for (const file of files) event.formData.append("screenshots", file);
    }
    function paste(event: ClipboardEvent) {
      const pasted = event.clipboardData?.files;
      if (!pasted?.length) return;
      event.preventDefault();
      add(pasted);
    }
    form.addEventListener("formdata", append);
    form.addEventListener("paste", paste);
    return () => {
      form.removeEventListener("formdata", append);
      form.removeEventListener("paste", paste);
    };
  }, [add, files, enabled]);

  return <div hidden={!enabled}>
    <div className="review-images" onDragOver={event => event.preventDefault()} onDrop={event => {
      event.preventDefault();
      add(event.dataTransfer.files);
    }}>
      <div className="row-head">
        <strong>问题截图（选填）</strong>
        <span aria-live="polite">{files.length} / {screenshotLimit} 张</span>
      </div>
      {urls.length > 0 && <ScreenshotGallery urls={urls} remove={index => {
        setError("");
        setFiles(files.filter((_, i) => i !== index));
      }} />}
      <input type="file" ref={input} multiple hidden accept={screenshotTypes.join(",")} aria-label="选择问题截图"
        onChange={event => {
          if (event.target.files) add(event.target.files);
          event.target.value = "";
        }} />
      <button className="review-pick" type="button" disabled={files.length >= screenshotLimit} onClick={() => input.current?.click()}>
        <ImagePlus size={17} />{files.length >= screenshotLimit ? "已达上限" : files.length ? "继续添加截图" : "添加截图"}
      </button>
      <small>支持拖入图片或在修改要求中粘贴。PNG、JPG、WebP，每张不超过 {screenshotMb} MB。</small>
      {error && <p role="alert" className="notice danger">{error}本次选择未添加。</p>}
    </div>
  </div>;
}
