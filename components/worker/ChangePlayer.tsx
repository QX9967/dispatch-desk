"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { BookOpen, Crosshair } from "lucide-react";
import { FramePlayer } from "../admin/FramePlayer";
import { useClips, type Version } from "../admin/use-clips";
import type { Mark } from "@/lib/review-sheet";
import { lessonCode, type Lesson } from "@/lib/mistakes";
import { ReviewScreenshots } from "../ReviewScreenshots";
import { isVideoUrl } from "./Primitives";

export type Revision=Version & {note:string|null;marks:Mark[];shots:string[];returned:boolean|null;reviewed:boolean};
type Props={rounds:Revision[]; original:string|null; lessons:(Pick<Lesson,"n"|"short"|"title"|"terms">&{original?:string})[]};
export function ChangePlayer({rounds,original,lessons}:Props) {
  const [index,setIndex]=useState(()=>{
    const last=rounds.findLastIndex(r=>r.returned);
    return last===-1?rounds.length-1:last;
  });
  return <>
    <div className="changes-buttons" aria-label="提交轮次">{rounds.map((r,i)=>
      <button key={r.id} className="button secondary" aria-pressed={i===index} onClick={()=>setIndex(i)}>
        第 {i+1} 轮{r.returned?" · 已退回":!r.reviewed?" · 待审":""}</button>)}</div>
    <Playback key={index} current={rounds[index]} next={rounds[index+1]} original={original} lessons={lessons}/>
  </>;
}

function Playback({current,next,original,lessons}:Omit<Props,"rounds">&{current:Revision;next?:Revision}) {
  const [mode,setMode]=useState("本轮");
  const [name,setName]=useState("");
  const [jump,setJump]=useState<{time:number;fps:number}>();
  const position=useRef(0);
  const screen=useRef<HTMLDivElement>(null);
  const version=mode==="修改稿"?next:current;
  const {clips,error}=useClips(version,mode!=="源片");
  const file=mode==="源片"?original&&isVideoUrl(original)?{url:original,name:"源片"}:undefined:
    name?clips.find(c=>c.name===name):clips[0];
  const marks=mode==="源片"?[]:version?.marks.filter(m=>m.clip===file?.name)??[];
  const issues=new Set(current.marks.map(m=>m.issue));
  const suggested=lessons.filter(t=>issues.has(t.short)||(t.original&&issues.has(t.original))||[t.short,...(t.terms??"").split(/\s+/)].some(s=>s.length>=2&&current.note?.includes(s)));
  return <>
    <div className="changes-buttons">
      {["本轮",...(original?["源片"]:[]),...(next?["修改稿"]:[])].map(label=>
        <button key={label} className="button secondary" aria-pressed={mode===label} onClick={()=>{setMode(label);setName("");setJump(undefined);}}>{label}</button>)}
      {mode!=="源片"&&clips.length>1&&<select aria-label="选择片段" value={file?.name??""} onChange={e=>{setName(e.target.value);setJump(undefined);}}>
        {clips.map(c=><option key={c.name}>{c.name}</option>)}</select>}
    </div>
    <div ref={screen} className="rc rc-studio changes-screen">
      {file?<FramePlayer key={file.url+mode} main={{...file,marks,label:mode}} editable={false} jump={jump} position={position}
        add={()=>{}} changeTask={()=>{}} reportPlayback={()=>{}}/>:<p className="meta">{mode==="源片"?"请打开原片链接查看。":error??(clips.length?"该标注对应的片段不可用。":"正在读取片段…")}</p>}
    </div>
    <div className="changes-buttons">
      {mode!=="源片"&&version?.file&&<a className="wb-text-link" href={"/files/"+version.id}>下载{mode}文件</a>}
      {(mode==="源片"?original:version?.url)&&<a className="wb-text-link" target="_blank" rel="noreferrer" href={(mode==="源片"?original:version?.url)!}>打开{mode}链接</a>}
    </div>
    <h3>本轮审核意见</h3>
    {current.note?<p className="verbatim">{current.note}</p>:!current.marks.length&&<small>{current.reviewed?"本轮没有文字意见。":"等待审核结果。"}</small>}
    {current.marks.map((m,i)=><button className="changes-cue" key={i} onClick={()=>{
      screen.current?.scrollIntoView({block:"center"});
      setMode("本轮");setName(m.clip);setJump({time:m.time,fps:m.fps});
    }}><Crosshair size={16}/>第 {m.frame} 帧 · {m.issue||"标注"} {m.text}</button>)}
    <ReviewScreenshots ids={current.shots}/>
    <h3>相关修改方法</h3>
    {suggested.length?suggested.map(s=><Link key={s.n} className="wb-text-link" href={"/?view=mistakes&item="+s.n}>
      <BookOpen size={16}/>{lessonCode(s.n)} · {s.title}</Link>):<Link className="wb-text-link" href="/?view=mistakes">浏览常见错误</Link>}
  </>;
}
