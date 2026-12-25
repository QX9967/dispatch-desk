"use client";

import { useEffect, useRef, useState, type PointerEvent, type RefObject } from "react";
import { Select } from "antd";
import { Maximize, Pause, Play, StepBack, StepForward, MousePointer2, Circle, MoveUpRight, Type, MapPin } from "lucide-react";
import type { Clip } from "./archive-videos";
import { frameAt, frameTime, lastFrame } from "@/lib/review-frames";
import { issues, type Drawing, type Mark } from "@/lib/review-sheet";

type Track=Clip & {label:string;marks:Mark[]};
const clamp=(x:number)=>Math.max(0,Math.min(1,x));
const tools=[["圈",Circle],["箭头",MoveUpRight],["文字",Type]] as const;
function Shape({mark}:{mark:Mark}) {
  const d=mark.drawing;
  if(!d)return null;
  const x=d.x*1000,y=d.y*600,u=d.u*1000,v=d.v*600;
  const angle=Math.atan2(v-y,u-x)*180/Math.PI;
  return (d.pair?[0,y<300?300:-300]:[0]).map(offset=>
    <g key={offset} transform={`translate(0 ${offset})`} stroke="currentColor" fill="none" strokeWidth={5}>
      {d.tool==="圈"?<ellipse cx={(x+u)/2} cy={(y+v)/2} rx={Math.max(18,Math.abs(x-u)/2)} ry={Math.max(18,Math.abs(y-v)/2)}/>:
        d.tool==="箭头"?<><path d={`M${x},${y} L${u},${v}`}/><path transform={`translate(${u} ${v}) rotate(${angle})`} d="M-20,-12 L0,0 L-20,12"/></>:
        <text x={x} y={y} fill="currentColor" stroke="none" fontSize={32}>{mark.text||mark.issue}</text>}
    </g>);
}

export function FramePlayer({main,other,editable,add,jump,changeTask,position,reportPlayback}:{
  main:Track; other?:Track; editable:boolean; add:(mark:Mark)=>void; jump?:{time:number;fps?:number};
  changeTask:(step:number)=>void; position:RefObject<number>; reportPlayback:(state:string)=>void;
}) {
  const deck=useRef<HTMLDivElement>(null),first=useRef<HTMLVideoElement>(null),second=useRef<HTMLVideoElement>(null);
  const [duration,setDuration]=useState(0),[time,setTime]=useState(0),[playing,setPlaying]=useState(false);
  const [fps,setFps]=useState(main.fps??jump?.fps??main.marks[0]?.fps??30);
  const [speed,setSpeed]=useState(1),[error,setError]=useState("");
  const [tool,setTool]=useState<Drawing["tool"]|null>(null),[pair,setPair]=useState(false);
  const [drawing,setDrawing]=useState<Drawing>(),[issue,setIssue]=useState(""),[text,setText]=useState("");
  const [ratios,setRatios]=useState([16/9,16/9]);
  const frame=frameAt(time,fps),end=lastFrame(duration,fps),shown=Math.min(frame,end);
  const videos=()=>[first.current,second.current].filter((v):v is HTMLVideoElement=>!!v);
  function pause(){ videos().forEach(v=>v.pause());setPlaying(false); }
  function seek(t:number,rate=fps){
    pause();
    const target=frameTime(Math.min(lastFrame(duration,rate),frameAt(Math.max(0,t),rate)),rate);
    setTime(target);
    videos().forEach((v,i)=>{
      const hz=i?other?.fps??other?.marks[0]?.fps??rate:rate;
      v.currentTime=Math.min(v.duration-0.0001,(frameAt(target,hz)-0.5)/hz);
    });
  }
  function loaded(){
    const all=videos();
    if(!all.every(v=>Number.isFinite(v.duration)&&v.duration>0))return;
    reportPlayback("ready");
    setRatios(all.map(v=>v.videoWidth/v.videoHeight||16/9));
    setDuration(Math.min(...all.map(v=>v.duration)));
  }
  useEffect(()=>{if(duration)position.current=frameTime(shown,fps);},[duration,shown,fps,position]);
  useEffect(()=>{
    if(!duration)return;
    const rate=jump?.fps??main.fps??fps;
    setFps(rate);
    seek(jump?.time??0,rate);
  },[jump,duration]);
  async function toggle(){
    if(!duration)return;
    if(playing)return pause();
    if(shown>=end)seek(0);
    setTool(null);
    try{
      await Promise.all(videos().map(v=>v.play()));
      setPlaying(true);
    }catch{ pause();setError("播放失败，请检查视频格式。"); }
  }
  useEffect(()=>{
    if(!playing)return;
    let id=0;
    const tick=()=>{
      const v=first.current,b=second.current;
      if(!v)return;
      if(v.currentTime>=duration||v.ended||b?.ended){seek(frameTime(end,fps));return;}
      setTime(v.currentTime);
      if(b && !b.seeking && Math.abs(b.currentTime-v.currentTime)>0.09)b.currentTime=v.currentTime;
      id=requestAnimationFrame(tick);
    };
    id=requestAnimationFrame(tick);
    return ()=>cancelAnimationFrame(id);
  },[playing,fps,duration]);
  function step(n:number){if(duration)seek(frameTime(Math.max(1,shown+n),fps));}
  useEffect(()=>{
    function key(e:KeyboardEvent){
      if((e.target as HTMLElement)?.closest(".rc-compare-extra")||e.altKey||e.metaKey||e.ctrlKey||document.querySelector("dialog[open]")||
        (e.target as HTMLElement)?.closest("input,select,textarea,[contenteditable],.ant-select"))return;
      if(e.code==="Space"&&(e.target as HTMLElement).closest("button"))return;
      const fn:Record<string,()=>void>={Space:toggle,ArrowRight:()=>step(1),ArrowLeft:()=>step(-1),
        ArrowUp:()=>changeTask(-1),ArrowDown:()=>changeTask(1)};
      if(fn[e.code]){e.preventDefault();fn[e.code]();}
    }
    window.addEventListener("keydown",key);
    return ()=>window.removeEventListener("keydown",key);
  });
  function point(e:PointerEvent<SVGSVGElement>){
    const rect=e.currentTarget.getBoundingClientRect();
    return {x:clamp((e.clientX-rect.left)/rect.width),y:clamp((e.clientY-rect.top)/rect.height)};
  }
  function mark(shape?:Drawing,label=issue){
    pause();
    add({frame:shown,time:frameTime(shown,fps),fps,clip:main.name,issue:label,text:text.trim(),drawing:shape});
    setText("");setIssue("");setDrawing(undefined);setTool(null);
  }
  const ready=!!duration&&!error;
  return <div ref={deck} className="rc-deck">
    <div className="rc-screens">
      {[main,...(other?[other]:[])].map((track,i)=>{
        const hz=i?track.fps??track.marks[0]?.fps??fps:fps;
        const selected=track.marks.filter(m=>frameAt(m.time,hz)===frameAt(frameTime(shown,fps),hz));
        return <div key={track.url+i} className="rc-screen" style={{maxWidth:`calc(53dvh * ${ratios[i]??1})`}}>
          <video ref={i?second:first} muted playsInline preload="auto" src={track.url} aria-label={track.label}
            onLoadedData={loaded} onError={()=>{pause();reportPlayback("error");setError("视频无法播放，请下载原包检查编码。")}}/>
          <span>{track.label} · 第 {frameAt(frameTime(shown,fps),hz)} 帧</span>
          <svg className={!i&&tool?"drawing":""} viewBox="0 0 1000 600" preserveAspectRatio="none"
            onPointerDown={e=>{
              if(i||!tool||!ready)return;
              const {x,y}=point(e);
              e.currentTarget.setPointerCapture(e.pointerId);
              setDrawing({x,y,u:x,v:y,tool,pair});
            }} onPointerMove={e=>{
              if(!drawing||!e.currentTarget.hasPointerCapture(e.pointerId))return;
              const {x,y}=point(e);
              setDrawing({...drawing,u:x,v:pair?(drawing.y<0.5?Math.min(y,0.5):Math.max(y,0.5)):y});
            }} onPointerCancel={()=>setDrawing(undefined)} onPointerUp={e=>{
              if(!drawing||!e.currentTarget.hasPointerCapture(e.pointerId))return;
              mark(drawing);
            }}>
            {selected.map((m,k)=><Shape key={k} mark={m}/>)}
            {!i&&drawing&&<Shape mark={{drawing,text,issue,frame:shown,time,fps,clip:main.name}}/>}
          </svg>
        </div>;
      })}
    </div>
    {error&&<p role="alert">{error}</p>}
    <div className="rc-track">
      <input type="range" aria-label="定位帧" min={1} max={end} value={shown} disabled={!ready} onChange={e=>seek(frameTime(+e.target.value,fps))}/>
      {[...main.marks,...(other?.marks??[])].map((m,i)=>m.time<duration&&<button type="button" key={i} style={{left:100*m.time/duration+"%"}}
        aria-label={m.issue+" 第 "+m.frame+" 帧"} title={m.issue||m.text} onClick={()=>seek(m.time)}/>)}
    </div>
    <div className="rc-controls">
      <button disabled={!ready} onClick={toggle} aria-label={playing?"暂停":"播放"}>{playing?<Pause/>:<Play/>}</button>
      <button disabled={!ready||shown<=1} onClick={()=>step(-1)} aria-label="上一帧"><StepBack/></button>
      <strong>{shown} / {ready?end:"—"} 帧</strong>
      <button disabled={!ready||shown>=end} onClick={()=>step(1)} aria-label="下一帧"><StepForward/></button>
      <output>{frameTime(shown,fps).toFixed(3)} / {duration.toFixed(3)} s</output>
      <button aria-label="切换全屏" onClick={()=>document.fullscreenElement?document.exitFullscreen():deck.current?.requestFullscreen?.()}><Maximize/></button>
      <Select aria-label="播放速度" value={speed} onChange={v=>{videos().forEach(el=>el.playbackRate=v);setSpeed(v)}}
        getPopupContainer={()=>deck.current!} options={[0.25,0.5,0.75,1,1.5,2].map(value=>({value,label:value+"×"}))}/>
      <Select aria-label="逐帧帧率" value={fps} onChange={v=>{setFps(v);if(ready)seek(time,v)}} getPopupContainer={()=>deck.current!}
        options={[...new Set([fps,24,25,30,50,60])].map(value=>({value,label:+value.toFixed(3)+" fps"+(main.fps===value?" · 自动":" · 手动")}))}/>
    </div>
    {editable&&<div className="rc-markbar">
      <div className="rc-controls">
        <button onClick={()=>setTool(null)} aria-pressed={!tool}><MousePointer2/>浏览</button>
        {tools.map(([name,Icon])=><button key={name} disabled={!ready||name==="文字"&&!text.trim()&&!issue} aria-pressed={tool===name}
          onClick={()=>{pause();setTool(name===tool?null:name)}}><Icon/>{name}</button>)}
        <label><input className="adm-check" type="checkbox" checked={pair} onChange={e=>setPair(e.target.checked)}/>上下同步</label>
      </div>
      <div className="rc-add">
        <Select aria-label="问题分类" placeholder="问题分类" allowClear showSearch={{optionFilterProp:"label"}} value={issue||undefined}
          onChange={v=>{pause();setIssue(v||"")}} options={issues.map(value=>({value,label:value}))} getPopupContainer={()=>deck.current!}/>
        <input placeholder="具体位置和改法" aria-label="标注说明" maxLength={200} value={text} onFocus={pause} onChange={e=>setText(e.target.value)}/>
        <button className="button" disabled={!ready||(!issue&&!text.trim())} onClick={()=>mark()}><MapPin size={15}/>标记此帧</button>
      </div>
      {tool&&<small>在本轮画面上{tool==="文字"?"点击放置文字":"拖动画出"+tool}，松开即记录。</small>}
    </div>}
  </div>;
}
