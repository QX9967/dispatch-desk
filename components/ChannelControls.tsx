"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Copy, RefreshCw } from "lucide-react";

export function CopyInvite({ path, label = "招募链接" }: { path: string; label?: string }) {
  const [status, setStatus] = useState("");
  const [manual, setManual] = useState("");
  async function copy() {
    const url = new URL(path, window.location.origin).href;
    try {
      await navigator.clipboard.writeText(url);
      setStatus("已复制");
      setManual("");
    } catch {
      setManual(url);
      setStatus("请长按或选中复制");
    }
  }
  return <div className="channel-copy">
    <button type="button" className="button secondary" onClick={copy}><Copy size={16} aria-hidden="true" />复制{label}</button>
    <span className="meta" role="status">{status}</span>
    {manual && <label>{label}<input readOnly value={manual} onFocus={event => event.currentTarget.select()} /></label>}
  </div>;
}

export function RefreshChannel() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    const timer = window.setInterval(refresh, 15_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [router]);
  return <button className="button secondary" disabled={pending} type="button" onClick={() => startTransition(() => router.refresh())}>
    <RefreshCw size={16} aria-hidden="true" />{pending ? "刷新中" : "刷新数据"}
  </button>;
}
