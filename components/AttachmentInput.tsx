"use client";

import { useId, useRef, useState } from "react";
import { Upload } from "lucide-react";
import { attachmentLimitBytes, attachmentLimitMb, attachmentSizeError } from "@/lib/attachment-limits";

export function AttachmentInput({ label, dropzone = false, accept, required }: {
  label: string; dropzone?: boolean; accept?: string; required?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const hint = useId();
  const [error, setError] = useState("");

  function checkSize(field: HTMLInputElement) {
    const message = (field.files?.[0]?.size ?? 0) > attachmentLimitBytes ? attachmentSizeError : "";
    field.setCustomValidity(message);
    setError(message);
  }

  return <label className={dropzone ? "wb-upload" : undefined} onDragOver={event => event.preventDefault()} onDrop={event => {
    event.preventDefault();
    const file = event.dataTransfer.files[0];
    const field = input.current;
    if (!file || !field) return;
    const selection = new DataTransfer();
    selection.items.add(file);
    field.files = selection.files;
    checkSize(field);
  }}>
    <span>{dropzone && <Upload size={17} aria-hidden="true" />}{label}</span>
    <input ref={input} name="file" type="file" accept={accept} required={required} aria-describedby={hint}
      aria-invalid={error ? true : undefined} onChange={event => checkSize(event.currentTarget)} />
    <small id={hint} className={error ? "attachment-error" : undefined} aria-live="polite">
      {error || `${dropzone ? "可拖入文件。" : ""}单个文件最大 ${attachmentLimitMb} MB。`}
    </small>
  </label>;
}
