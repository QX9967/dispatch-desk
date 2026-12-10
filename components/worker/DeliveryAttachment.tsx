"use client";

import { useRef } from "react";
import { Upload } from "lucide-react";

export function DeliveryAttachment() {
  const input = useRef<HTMLInputElement>(null);
  return <label className="wb-upload" onDragOver={event => event.preventDefault()} onDrop={event => {
    event.preventDefault();
    const file = event.dataTransfer.files[0];
    if (!file || !input.current) return;
    const selection = new DataTransfer();
    selection.items.add(file);
    input.current.files = selection.files;
  }}>
    <span><Upload size={17} aria-hidden="true" /> 上传附件</span>
    <input ref={input} name="file" type="file" accept=".png,.jpg,.jpeg,.webp,.pdf,.zip" />
    <small>可拖入文件。支持 ZIP、PDF 和图片，最大 5 MB。</small>
  </label>;
}
