"use client";

import Image from "next/image";
import { ChevronLeft, ChevronRight, ChevronsLeftRight } from "lucide-react";
import { useRef, useState, type CSSProperties, type PointerEvent } from "react";

const concepts = [
  ["用简单形体搭出人物", "白模把角色、道具或场景搭成基础 3D 结构。用球体和方块就能检查前后位置、身体比例和抱臂姿态。", "由几何体搭成的两个人物"],
  ["白模在 AI 视频里做什么？", "先确定角色轮廓、比例和位置，再检查人物动起来是否符合参考。结构清晰的白模可作为视频和动画制作的参考。", "由方块身体和球形头部组成的人物"],
  ["为什么还要在 Blender 里手调？", "用 Blender 检查破面、重叠和多余的面，再修正角色的比例和姿态。", "原片与简化场景对照"],
  ["新人从哪里开始练？", "先练习切换视角、选择物体、移动和缩放。做完一段动作后，将白模和原片放到同一时间轴，检查朝向、四肢位置和节奏。", "用于练习人物姿态和站位的多个模型"],
  ["从练习到交稿", "按任务要求制作白模，提交原片、白模视频、对比视频和可编辑工程。收到反馈后按指出的位置重做或修改后重新提交。", "领取任务、制作、交付到审核的流程图"],
];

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

export function ConceptGallery() {
  const [index, setIndex] = useState(0);
  const gallery = useRef<HTMLDivElement>(null);
  const end = concepts.length - 1;
  function move(step: number) {
    const track = gallery.current;
    if (track) track.scrollTo({ left: Math.min(end, Math.max(0, index + step)) * track.clientWidth, behavior: "auto" });
  }
  return <section className="wb-panel wb-concepts" aria-label="什么是白模">
    <div className="row-head"><h2>什么是白模？</h2>
      <div className="actions">
        <button className="wb-icon" aria-label="上一张" disabled={index === 0} onClick={() => move(-1)}><ChevronLeft size={17} /></button>
        <span className="meta" aria-live="polite">{index + 1} / {concepts.length}</span>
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
      {concepts.map(([title, copy, alt], position) => <article className="wb-slide" key={title}>
        <div><Image src={`/workbench/concept-${position + 1}.jpg`} fill sizes="(max-width: 620px) 100vw, 320px"
          loading={position === 0 ? "eager" : "lazy"} alt={alt} draggable={false} /></div>
        <div><h3>{title}</h3><p>{copy}</p></div>
      </article>)}
    </div>
  </section>;
}
