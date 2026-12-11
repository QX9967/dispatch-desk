"use client";

import Image from "next/image";
import { ChevronLeft, ChevronRight, ChevronsLeftRight } from "lucide-react";
import { useRef, useState, type CSSProperties, type PointerEvent } from "react";

import { defaultSlides } from "@/lib/course-content";

export function FrameCompare() {
  const [split, setSplit] = useState(50);
  const slider = useRef<HTMLInputElement>(null);

  function moveDivider(event: PointerEvent<HTMLDivElement>) {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    setSplit(Math.max(0, Math.min(100, Math.round((event.clientX - left) / width * 100))));
  }

  return <div className="wb-studio">
    <div className="wb-studio-head"><span>项目 1 · 同帧对照</span><span className="mono">00:02.4</span></div>
    <div className="wb-frame" style={{ "--split": `${split}%` } as CSSProperties}
      onPointerDown={event => {
        if (!event.isPrimary || event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        if (event.pointerType !== "touch") {
          slider.current?.focus({ preventScroll: true });
          moveDivider(event);
        }
      }}
      onPointerMove={event => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) moveDivider(event);
      }}
      onPointerUp={event => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) moveDivider(event);
      }}>
      <Image src="/workbench/frame-model.jpg" fill sizes="(max-width: 780px) 100vw, 45vw" loading="eager" alt="白模对应帧" draggable={false} />
      <Image className="wb-frame-original" src="/workbench/frame-original.jpg" fill sizes="(max-width: 780px) 100vw, 45vw" loading="eager" alt="原视频参考帧" draggable={false} />
      <span className="wb-frame-divider" aria-hidden="true" />
      <span className="wb-frame-handle" aria-hidden="true"><ChevronsLeftRight size={20} /></span>
      <span className="wb-frame-label">原视频</span><span className="wb-frame-label wb-frame-right">白模</span>
      <input ref={slider} type="range" className="sr-only wb-frame-control" min="0" max="100" value={split}
        aria-label="原视频与白模的分界位置" aria-valuetext={`原视频 ${split}%，白模 ${100 - split}%`}
        onChange={event => setSplit(Number(event.target.value))} />
    </div>
    <div className="wb-frame-hint">在图上拖动分割线<span className="mono" aria-hidden="true">{split}% / {100 - split}%</span></div>
  </div>;
}

export function ConceptGallery({ slides = defaultSlides }: { slides?: typeof defaultSlides }) {
  const [index, setIndex] = useState(0);
  const gallery = useRef<HTMLDivElement>(null);
  const end = slides.length - 1;
  function move(step: number) {
    const track = gallery.current;
    if (track) track.scrollTo({ left: Math.min(end, Math.max(0, index + step)) * track.clientWidth, behavior: "auto" });
  }
  return <section className="wb-panel wb-concepts" aria-label="什么是白模">
    <div className="row-head"><h2>什么是白模？</h2>
      <div className="actions">
        <button className="wb-icon" aria-label="上一张" disabled={index === 0} onClick={() => move(-1)}><ChevronLeft size={17} /></button>
        <span className="meta" aria-live="polite">{index + 1} / {slides.length}</span>
        <button className="wb-icon" aria-label="下一张" disabled={index === end} onClick={() => move(1)}><ChevronRight size={17} /></button>
      </div>
    </div>
    <div className="wb-gallery" ref={gallery} tabIndex={0} aria-label="白模图文，可滑动或使用方向键"
      onScroll={event => { const track = event.currentTarget; setIndex(Math.min(end, Math.max(0, Math.round(track.scrollLeft / track.clientWidth)))); }}
      onKeyDown={event => {
        if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
          event.preventDefault();
          move(event.key === "ArrowLeft" ? -1 : 1);
        }
      }}>
      {slides.map(({title,text,alt,image}, position) => <article className="wb-slide" key={position}>
        <div><Image src={image} unoptimized={image.startsWith("/media/")} fill sizes="(max-width: 620px) 100vw, 320px"
          loading={position === 0 ? "eager" : "lazy"} alt={alt} draggable={false} /></div>
        <div><h3>{title}</h3><p>{text}</p></div>
      </article>)}
    </div>
  </section>;
}
