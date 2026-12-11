"use client";

import { useRef } from "react";

export function ReviewVideos({ original, comparison }: { original?: string; comparison?: string }) {
  const first = useRef<HTMLVideoElement>(null);
  const second = useRef<HTMLVideoElement>(null);

  function align() {
    if (!first.current || !second.current || !Number.isFinite(second.current.duration)) return;
    second.current.currentTime = Math.min(first.current.currentTime, second.current.duration);
  }

  if (!original && !comparison) return null;
  return <div className="adm-stack">
    <div className="adm-evidence">
      {original && <figure><video ref={first} className="adm-asset" controls playsInline preload="metadata" src={original} aria-label="任务原片" /><figcaption>任务原片</figcaption></figure>}
      {comparison && <figure><video ref={second} className="adm-asset" controls playsInline preload="metadata" src={comparison} aria-label="提交视频" /><figcaption>提交视频</figcaption></figure>}
    </div>
    {original && comparison && <div><button type="button" className="button secondary" onClick={align}>对齐到原片当前时间</button></div>}
  </div>;
}
