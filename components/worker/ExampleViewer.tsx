"use client";

import { Shape } from "../MarkShape";
import { ChevronLeft, ChevronRight, Crosshair, Maximize2, StepBack, StepForward } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { lessonVideoUrl, type Example, type Lesson } from "@/lib/mistakes";
import { frameAt, frameTime, lastFrame } from "@/lib/review-frames";
import { WorkspaceDialog } from "./WorkspaceDialog";

export function ExampleViewer({ lesson, index=0, choose=()=>{} }: { lesson: Lesson; index?: number; choose?: (i: number) => void }) {
  const examples = lesson.cases;
  const current = examples[index];
  return <section className="wb-panel ml-examples" aria-label="教学案例">
    <div className="ml-row ml-picker">
      {examples.length > 4 ? <>
        <button className="wb-icon" aria-label="上一个案例" disabled={!index} onClick={() => choose(index - 1)}><ChevronLeft size={18} /></button>
        <select aria-label="选择案例" value={index} onChange={event => choose(Number(event.target.value))}>
          {examples.map((_, i) => <option key={i} value={i}>案例 {i + 1} / {examples.length}</option>)}
        </select>
        <button className="wb-icon" aria-label="下一个案例" disabled={index === examples.length - 1} onClick={() => choose(index + 1)}><ChevronRight size={18} /></button>
      </> : <div className="ml-pills">{examples.map((_, i) =>
        <button key={i} aria-pressed={index === i} onClick={() => choose(i)}>案例 {i + 1}</button>)}</div>}
      <small>{current.stage}</small>
    </div>
    <Evidence key={lesson.n + "-" + index} example={current} label={lesson.short} focus={current.hint ?? lesson.focus} />
  </section>;
}

function Evidence({ example, focus, label }: { label:string; example: Example; focus?: string }) {
  const video = useRef<HTMLVideoElement>(null);
  const { shots, fps, revision } = example;
  const [index, setIndex] = useState(0);
  const [frame, setFrame] = useState(1);
  const [bounds,setBounds]=useState({width:0,height:0});
  useEffect(()=>{
    const el=video.current;
    if(!el||!example.drawing)return;
    const resize=()=>{
      if(!el.videoWidth)return;
      const scale=Math.min(el.clientWidth/el.videoWidth,el.clientHeight/el.videoHeight);
      setBounds({width:el.videoWidth*scale,height:el.videoHeight*scale});
    };
    const observer=new ResizeObserver(resize);
    observer.observe(el);
    el.addEventListener("loadedmetadata",resize);
    return ()=>{observer.disconnect();el.removeEventListener("loadedmetadata",resize);};
  },[example.drawing]);
  const [failed, setFailed] = useState(false);
  const shot = shots[index];
  const position = (i: number) => i === 0 ? example.time ?? shots[i]?.time : shots[i].time;
  const time = position(index);
  const approximate = index !== 0 || example.approx || example.time == null;

  const seek = useCallback((seconds?: number | null) => {
    const el = video.current;
    if (seconds == null || !el?.readyState) return;
    el.pause();
    const frame=frameAt(seconds,fps);
    const at=example.drawing || Math.abs(seconds*fps-Math.round(seconds*fps))<0.00001 ? (frame-.5)/fps : seconds;
    el.currentTime = Math.min(at,el.duration-.00001);
  }, [fps,example.drawing]);

  // On a direct visit the browser may finish loading metadata before hydration.
  useEffect(() => {
    const el = video.current;
    if (!el || time == null) return;
    const locate = () => seek(time);
    if (el.readyState) locate();
    else el.addEventListener("loadedmetadata", locate, { once: true });
    return () => el.removeEventListener("loadedmetadata", locate);
  }, [seek, time, index]);

  function step(delta: number) {
    const el = video.current;
    if (el) seek(frameTime(Math.max(1, frameAt(el.currentTime, fps) + delta), fps));
  }

  return <>
    <div className={shot && example.video ? "ml-compare" : "ml-compare ml-single"}>
      {example.video&&<div>
        <div className="ml-row ml-caption">
          <h3>本轮对比</h3>
          {time != null && <button className="plain" onClick={() => seek(time)}><Crosshair size={15} />
            {approximate ? "约 " : "定位 "}{Number(time.toFixed(2))} 秒</button>}
        </div>
        <div className="ml-screen"><video controls muted playsInline preload="metadata" aria-label="本轮对比视频" ref={video}
          src={lessonVideoUrl(example.video)}
          onTimeUpdate={event => {
            const el = event.currentTarget;
            if (Number.isFinite(el.duration)) setFrame(Math.min(lastFrame(el.duration, fps), frameAt(el.currentTime, fps)));
          }}
          onError={() => setFailed(true)} />
        {example.drawing&&time!=null&&frame===frameAt(time,fps)&&<svg viewBox="0 0 1000 600" preserveAspectRatio="none" style={bounds}>
          <Shape mark={{drawing:example.drawing,issue:label,text:""}}/>
        </svg>}</div>
        {failed ? <p role="alert">视频暂时无法播放，请刷新重试。</p> : <div className="ml-row ml-step">
          <button className="wb-icon" disabled={frame === 1} aria-label="上一帧" onClick={() => step(-1)}><StepBack size={16} /></button>
          <span>第 {frame} 帧</span>
          <button className="wb-icon" aria-label="下一帧" onClick={() => step(1)}><StepForward size={16} /></button>
        </div>}
      </div>}
      {shot && <div>
        <div className="ml-row ml-caption"><h3>审核截图</h3><small><Maximize2 size={14} /> 点击放大</small></div>
        <WorkspaceDialog title={"审核截图 · 图 " + shot.number} triggerClassName="ml-shot"
          label={<img src={"/lesson-media/" + shot.file + "?catalog=2"} alt={"放大审核截图 " + shot.number} />} onOpen={() => video.current?.pause()}>
          <img src={"/lesson-media/" + shot.file + "?catalog=2"} alt={"审核截图 " + shot.number} />
        </WorkspaceDialog>
        <div className="ml-pills ml-shots">{shots.map((s, i) =>
          <button key={s.number} aria-pressed={i === index} onClick={() => { if (i === index) seek(time); else setIndex(i); }}>图 {s.number}</button>)}</div>
      </div>}
    </div>
    {focus && <p className="ml-hint"><strong>看哪里</strong>{focus}</p>}
    {revision && <WorkspaceDialog title="返修稿（未核实是否通过）" label="查看返修稿（未核实是否通过）"
      triggerClassName="plain ml-revision" onOpen={() => video.current?.pause()}>
      <video controls muted playsInline preload="none" src={lessonVideoUrl(revision)} />
    </WorkspaceDialog>}
  </>;
}
