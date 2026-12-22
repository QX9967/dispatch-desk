"use client";

import Image from "next/image";
import { ChevronLeft, ChevronRight, Maximize2, X } from "lucide-react";
import { useRef, useState } from "react";
import "./review-screenshots.css";

export function ReviewScreenshots({ ids }: { ids?: string[] }) {
  if (!ids?.length) return null;
  return <section className="review-images">
    <strong>问题截图（{ids.length} 张）</strong>
    <ScreenshotGallery urls={ids.map(id => `/files/${id}?review=1&preview=1`)} />
  </section>;
}

export function ScreenshotGallery({ urls, remove, label }: { urls: string[]; remove?: (index: number) => void; label?: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [index, setIndex] = useState<number | null>(null);
  const current = index ?? 0;
  const previous = () => setIndex(Math.max(0, current - 1));
  const next = () => setIndex(Math.min(urls.length - 1, current + 1));
  return <>
    <div className="review-thumbs">
      {urls.map((url, i) => <div key={url}>
        <button type="button" aria-label={`查看问题截图 ${label ?? i + 1}`} onClick={() => {
          setIndex(i);
          dialog.current?.showModal();
        }}>
          <Image src={url} alt="" width={144} height={96} unoptimized />
          <span>{i + 1}</span>
        </button>
        {remove && <button className="review-remove" type="button" aria-label={`移除截图 ${i + 1}`} onClick={() => remove(i)}>
          <X size={15} />
        </button>}
      </div>)}
    </div>
    <dialog className="review-lightbox" ref={dialog} aria-label="问题截图预览"
      onClose={() => setIndex(null)}
      onClick={event => { if (event.target === event.currentTarget) dialog.current?.close(); }}
      onKeyDown={event => {
        if (event.key === "ArrowLeft") previous();
        if (event.key === "ArrowRight") next();
      }}>
      <div className="row-head">
        <strong aria-live="polite">问题截图 {current + 1} / {urls.length}</strong>
        <div>
          <button type="button" aria-label="上一张" disabled={!current} onClick={previous}><ChevronLeft size={19} /></button>
          <button type="button" aria-label="下一张" disabled={current >= urls.length - 1} onClick={next}><ChevronRight size={19} /></button>
          <a href={urls[current]} target="_blank" rel="noreferrer" aria-label="打开原图" title="打开原图"><Maximize2 size={16} /></a>
          <button type="button" aria-label="关闭截图" onClick={() => dialog.current?.close()}><X size={19} /></button>
        </div>
      </div>
      {index !== null && <Image src={urls[current]} width={1200} height={800} alt={`问题截图 ${label ?? current + 1}`} unoptimized loading="eager" />}
    </dialog>
  </>;
}
