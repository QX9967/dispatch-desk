"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Select } from "antd";
import { Clock3, X, CircleCheck, ListVideo } from "lucide-react";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { rememberBatch, saveReviewDraft } from "@/app/admin/review/actions";
import { frameAt,frameTime } from "@/lib/review-frames";
import { blankSheet, batchLink, batchLabels, nextItem, type Batch, type Mark, type Sheet } from "@/lib/review-sheet";
import type { StudioVersion } from "@/lib/review-session";
import { ReviewScreenshots } from "../ReviewScreenshots";
import { ReviewContext } from "./ReviewContext";
import { Timeline } from "./ReviewVideos";
import { FramePlayer } from "./FramePlayer";
import { useClips } from "./use-clips";

export function ReviewStudio({lessons,versions,draft,original,batch,round,stale,filters,children}:{
  lessons:{n:number;short:string;original?:string}[]; versions:StudioVersion[]; draft?:Sheet; original?:string; batch?:Batch; round?:string; stale:boolean;
  filters:string; children:ReactNode;
}) {
  const router=useRouter();
  function lessonLink(mark:Mark) {
    const target=lessons.find(t=>t.short===mark.issue||t.original===mark.issue);
    return target?<Link className="wb-text-link" target="_blank" rel="noopener" href={"/?view=mistakes&item="+target.n}>修改方法 ↗</Link>:null;
  }
  const [index,setIndex]=useState(Math.max(0,versions.findIndex(v=>v.id===round)));
  const current=versions[index],previous=versions[index+1],latest=versions[0];
  const [sheet,setSheet]=useState(draft??blankSheet),[saved,setSaved]=useState(draft?"草稿已恢复":"自动暂存");
  const [busy,start]=useTransition();
  const editable=!!children&&!latest.reviewed&&latest.available&&!stale;
  const canEdit=editable&&index===0;
  const [multi,setMulti]=useState(false);
  const [mode,setMode]=useState<"本轮"|"上版"|"同步对比"|"源片">("本轮");
  const [clip,setClip]=useState(""),[priorClip,setPriorClip]=useState("");
  const position=useRef(0);
  const [playback,setPlayback]=useState("loading");
  const [checkedOffline,setCheckedOffline]=useState(false);
  const [jump,setJump]=useState<{time:number;fps?:number}>();
  const main=useClips(current),prior=useClips(previous,mode==="上版"||mode==="同步对比");
  const file=main.clips.find(c=>c.name===clip)??main.clips[0];
  const old=prior.clips.find(c=>c.name===priorClip)??prior.clips[0];
  const visible=canEdit?sheet:current.sheet??blankSheet;
  const marks=visible.marks,oldMarks=(previous?.sheet?.marks??[]).map((m,i)=>{
    const corrected=visible.calibrated?.[i];
    return corrected?{...m,frame:corrected,time:frameTime(corrected,m.fps)}:m;
  });
  function calibrate(i:number,reset=false){
    const calibrated={...sheet.calibrated};
    if(reset)delete calibrated[i];
    else calibrated[i]=frameAt(position.current,oldMarks[i].fps);
    update({calibrated});
  }
  const source=mode==="源片",compare=mode==="同步对比",past=mode==="上版";
  const selected=source&&original?{name:"源片",url:original}:past?old:file;
  const error=source?null:past?prior.error:main.error||(compare&&prior.error);
  const videoUnavailable=!!error||playback==="error";
  const pending=useRef<Sheet|null>(null);
  const timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  const attempted=useRef(0);
  async function persist(value:Sheet) {
    const seq=++attempted.current;
    const message=await saveReviewDraft(latest.id,value,latest.epoch).catch(()=>"保存失败，请重试");
    if(seq===attempted.current&&(!pending.current||pending.current===value)) {
      if(!message)pending.current=null;
      setSaved(message||"草稿已保存");
    }
    return !message;
  }
  function update(patch:Partial<Sheet>){
    const value={...sheet,...patch};
    setSheet(value);pending.current=value;setSaved("正在暂存…");
    clearTimeout(timer.current);
    timer.current=setTimeout(()=>void persist(value),450);
  }
  useEffect(()=>{
    if(batch&&!stale&&editable)void rememberBatch(batch.id,latest.id);
    const warn=(e:BeforeUnloadEvent)=>{if(pending.current){e.preventDefault();}};
    window.addEventListener("beforeunload",warn);
    return ()=>{
      window.removeEventListener("beforeunload",warn);
      clearTimeout(timer.current);
      if(pending.current)void saveReviewDraft(latest.id,pending.current,latest.epoch).catch(()=>{});
    };
  },[batch?.id,latest.id,stale]);
  function go(url:string) {
    if(busy)return;
    start(async()=>{
      clearTimeout(timer.current);
      if(pending.current&&!await persist(pending.current))return;
      router.push(url);
    });
  }
  function changeTask(step:number){
    if(!batch)return;
    const list=batch.items.filter(i=>i.state==="pending"||i.state==="held");
    const pos=list.findIndex(i=>i.submission===latest.id);
    if(pos!==-1&&list[pos+step])go(batchLink(batch,list[pos+step]));
  }
  function switchMode(next:typeof mode) {
    if(mode===next)return;
    setMode(next);setJump({time:position.current});
    setPlayback("loading");
  }
  function locate(m:Mark,previous=false) {
    if(previous){setPriorClip(m.clip);setMode("同步对比");}
    else {setClip(m.clip);setMode("本轮");}
    setJump({time:m.time,fps:previous?undefined:m.fps});
  }
  const suffix=batch?(nextItem(batch,latest.id)?"并下一条":"并小结"):"并返回";
  const items=batch?.items??[],done=items.filter(i=>!["held","pending"].includes(i.state)).length;
  if(!current)return <p className="notice warning">提交记录已变化，请返回审核总表。</p>;
  return <div className={"rc rc-studio"+(batch?" rc-batch":"")}>
    {batch && <aside className="surface adm-card rc-queue">
      <strong><ListVideo size={16}/> 本批进度　{done} / {items.length}</strong>
      <progress max={items.length} value={done}/>
      <div>{items.map(i=><button key={i.submission} aria-current={i.submission===(stale?round:latest.id)?"step":undefined}
        disabled={busy} onClick={()=>go(batchLink(batch,i))}><strong>{i.title}</strong><small>{i.username} · {batchLabels[i.state]}</small></button>)}</div>
      <button className="button secondary" onClick={()=>go(batchLink(batch))}>查看小结</button>
    </aside>}
    <div className="rc-film">
      <div className="rc-switch">
        {(["本轮","上版","同步对比","源片"] as const).map(v=>
          (v==="本轮"||(v==="源片"?original:previous))&&<button key={v} aria-pressed={mode===v} onClick={()=>switchMode(v)}>{v}</button>)}
        <small>空格 播放　← → 逐帧</small>
      </div>
      <div className="rc-files">
        {!source&&!past&&main.clips.length>1&&<Select aria-label="本轮视频" value={file?.name} onChange={v=>{setClip(v);setPlayback("loading");setJump({time:position.current})}}
          options={main.clips.map(c=>({value:c.name,label:c.name}))}/>}
        {(compare||past)&&prior.clips.length>1&&<Select aria-label="上版视频" value={old?.name} onChange={v=>{setPriorClip(v);setJump(undefined)}}
          options={prior.clips.map(c=>({value:c.name,label:c.name}))}/>}
      </div>
      {selected&&(!compare||old)?<FramePlayer key={selected.url+(compare?old?.url:"")+mode}
        categories={lessons.map(t=>t.short)} main={{...selected,label:source?"源片":past?"上版":"本轮",marks:source?[]:(past?oldMarks:marks).filter(m=>m.clip===selected.name)}}
        other={compare&&old?{...old,label:"上版",marks:oldMarks.filter(m=>m.clip===old.name)}:undefined}
        editable={canEdit&&!past&&!source} jump={jump} changeTask={changeTask} position={position} reportPlayback={setPlayback}
        add={m=>update({marks:[...marks,m]})}/>:
        <div className="rc-deck rc-empty">{error||"正在读取视频…"}</div>}
      <div className="rc-versions"><strong>版本</strong>{versions.map((v,i)=><button key={v.id} aria-pressed={index===i}
        onClick={()=>{if(i!==index){setPlayback("loading");setIndex(i);setClip("");setPriorClip("");setMode("本轮");setJump(undefined)}}}>
        第 {versions.length-i} 轮 · {i?"只读":"最新"}</button>)}</div>
      {(main.clips.length>1||original&&main.clips.length>0)&&<details className="rc-compare-extra" open={multi}
        onToggle={e=>setMulti(e.currentTarget.open)}>
        <summary>同步查看源片和交付视频</summary>
        {multi&&<Timeline key={current.id} tracks={[...(original?[{name:"任务原片",url:original}]:[]),...main.clips.slice(0,3)]}/>}
      </details>}
      {current.note&&<p className="verbatim">{current.note}</p>}
      <ReviewScreenshots ids={current.shots}/>
      {current.file&&<a href={"/files/"+current.id}>下载本轮 · {current.file}</a>}
      {current.url&&<a target="_blank" rel="noreferrer" href={current.url}>打开本轮成果链接</a>}
    </div>
    <aside className="rc-inspect">
      <div className="surface adm-card">
        <div className="row-head"><strong>{canEdit?batch?"连续审片":"单条审片":"只读回看"}</strong>
          {canEdit&&<small role="status">{saved}</small>}</div>
        {stale&&<p className="notice warning">提交版本或批次已变化，请返回总表核对。</p>}
        {!latest.available&&<p className="notice warning">材料不完整，暂停审批。</p>}
        {previous&&(previous.note||oldMarks.length>0||previous.shots.length>0)&&<div className="rc-checks">
          <strong>上轮问题 · 已核 {Object.keys(visible.checks).length} / {oldMarks.length}</strong>
          {previous.note&&<p className="verbatim">{previous.note}</p>}
          <ReviewScreenshots ids={previous.shots}/>
          {oldMarks.map((m,i)=><div key={i}>
            <button className="rc-cue" onClick={()=>locate(m,true)}>{m.issue||m.text||m.drawing?.tool} · 第 {m.frame} 帧</button>
            <div className="rc-versions">
              {lessonLink(m)}
              {canEdit&&compare&&old?.name===m.clip&&playback==="ready"&&<button onClick={()=>calibrate(i)}>校准到当前帧</button>}
              {canEdit&&visible.calibrated?.[i]&&<button onClick={()=>calibrate(i,true)}>恢复帧位</button>}
              {(["已解决","仍有问题"] as const).map(value=><button key={value}
              disabled={!canEdit} aria-pressed={visible.checks[i]===value} onClick={()=>{
                const checks={...sheet.checks};
                if(checks[i]===value)delete checks[i];else checks[i]=value;
                update({checks});
              }}>{value}</button>)}</div>
          </div>)}
        </div>}
        <strong>本轮标注 · {marks.length}</strong>
        {marks.map((m,i)=><div key={i} className="rc-marker">
          <button className="rc-cue" title={m.clip} onClick={()=>locate(m)}>
            {m.issue||m.drawing?.tool||"问题"} · 第 {m.frame} 帧 · {m.time.toFixed(3)} s
            {m.text&&<small>{m.text}</small>}</button>
          {lessonLink(m)}
          {canEdit&&<button aria-label={"删除标注 "+(i+1)} onClick={()=>update({marks:marks.filter((_,j)=>j!==i)})}><X size={16}/></button>}
        </div>)}
        {current.reviewed&&<Link className="wb-text-link" href={"/admin?view=lessons&tab=all&item="+current.id}>到错题管理收录本轮</Link>}
        {canEdit?<><label className="rc-nominate"><input className="adm-check" type="checkbox" checked={sheet.nominate}
          onChange={e=>update({nominate:e.target.checked})}/>提名为错题案例</label>
          <div className="actions"><button className="button secondary" onClick={()=>{clearTimeout(timer.current);void persist(sheet)}}><CircleCheck size={15}/>保存草稿</button>
          <button className="button secondary" disabled={busy} onClick={()=>{
            clearTimeout(timer.current);
            start(async()=>{
              const message=await saveReviewDraft(latest.id,sheet,latest.epoch,true,batch?.id,filters);
              if(message)setSaved(message);
            });
          }}><Clock3 size={15}/>稍后看</button></div></>:visible.nominate&&<small>已提名为错题案例</small>}
        {canEdit&&mode==="本轮"&&videoUnavailable&&<label className="rc-nominate">
          <input type="checkbox" className="adm-check" checked={checkedOffline} onChange={e=>setCheckedOffline(e.target.checked)}/>
          已通过下载文件或成果链接核对材料</label>}
        {canEdit&&mode!=="本轮"&&<button className="button" onClick={()=>switchMode("本轮")}>回到本轮审批</button>}
      </div>
      {editable&&<div hidden={!canEdit||mode!=="本轮"} onSubmitCapture={e=>{
        if(sheet.decision==="approved"&&(sheet.marks.length||Object.values(sheet.checks).includes("仍有问题"))&&
          !window.confirm("本轮有标注或上轮仍有问题，确认继续通过？")){e.preventDefault();e.stopPropagation();}
      }}>
        <ReviewContext.Provider value={{sheet,update,suffix,blocked:busy||!canEdit||mode!=="本轮"||(!checkedOffline&&(videoUnavailable||playback!=="ready")),filters,batch:batch?.id}}>
          {children}
        </ReviewContext.Provider>
      </div>}
    </aside>
  </div>;
}
