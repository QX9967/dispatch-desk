"use client";

import { useId, useRef, useState } from "react";
import { FileCheck, Upload } from "lucide-react";
import { attachmentLimitBytes, attachmentLimitMb, attachmentSizeError } from "@/lib/attachment-limits";

export function AttachmentInput({ label, dropzone = false, accept, required }: {
  label: string; dropzone?: boolean; accept?: string; required?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const hint = useId();
  const [selected, setSelected] = useState<File | null>(null);
  function issue(file: File | null) {
    if (!file) return "";
    if (file.size > attachmentLimitBytes) return attachmentSizeError;
    if (accept && !accept.split(",").some(ext => file.name.toLowerCase().endsWith(ext))) return "仅支持 ZIP 或 RAR 压缩包。";
    return file.size ? "" : "不能上传空文件。";
  }
  const error = issue(selected);

  function update(field: HTMLInputElement) {
    const file = field.files?.[0] ?? null;
    field.setCustomValidity(issue(file));
    setSelected(file);
  }

  function remove() {
    if (!input.current) return;
    input.current.value = "";
    update(input.current);
    input.current.focus();
  }

  return <div className={dropzone ? "wb-upload" : undefined} onDragOver={event => event.preventDefault()} onDrop={event => {
    event.preventDefault();
    const file = event.dataTransfer.files[0];
    const field = input.current;
    if (!file || !field || field.matches(":disabled")) return;
    const selection = new DataTransfer();
    selection.items.add(file);
    field.files = selection.files;
    update(field);
  }}>
    <span className="attachment-title">{dropzone && <Upload size={17} aria-hidden="true" />}{label}</span>
    <div id={hint} aria-live="polite" aria-atomic="true">
      {selected && <p className="attachment-selection">
        <FileCheck size={16} aria-hidden="true" />
        <strong>{selected.name}</strong>（{fileSize(selected.size)}）
      </p>}
      <small className={error ? "attachment-error" : undefined}>
        {error || `${dropzone ? "可拖入文件。" : ""}单个文件最大 ${attachmentLimitMb} MB。`}
      </small>
    </div>
    <div className="actions">
      <label className="button secondary attachment-picker">
        {selected ? "替换文件" : "选择文件"}
        <input ref={input} name="file" type="file" accept={accept} required={required} aria-describedby={hint}
          aria-label={selected ? "替换文件" : label} aria-invalid={Boolean(error)} onChange={event => update(event.currentTarget)} />
      </label>
      {selected && <button type="button" className="plain" onClick={remove}>移除文件</button>}
    </div>
  </div>;
}

function fileSize(bytes: number) {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / (1024 * 1024)).toFixed(2) + " MB";
}
