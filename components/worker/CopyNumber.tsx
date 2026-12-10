"use client";

import { Copy } from "lucide-react";
import { useState } from "react";

export function CopyNumber({ value, display = value, label }: { value: string; display?: string; label: string }) {
  const [state, setState] = useState<"ready" | "copied" | "manual">("ready");

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setState("copied");
    } catch {
      setState("manual");
    }
  }

  return <span className="wb-copy">
    <span className="mono">{state === "manual" ? value : display}</span>
    <button className="wb-icon" type="button" onClick={copy} aria-label={`复制${label}`}><Copy size={15} aria-hidden="true" /></button>
    <small role="status">{state === "copied" ? "已复制" : state === "manual" ? "请选中复制" : ""}</small>
  </span>;
}
