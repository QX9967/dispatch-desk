"use client";

import { useRef, useState } from "react";
import { collectExample } from "@/app/admin/lessons/actions";
import type { HistoryCase, SubmissionSource } from "@/lib/lesson-catalog";
import { lessonCode } from "@/lib/mistakes";
import { ActionForm } from "../ActionForm";
import { ScreenshotGallery } from "../ReviewScreenshots";
import { useClips } from "./use-clips";

const archive=(ref:string)=>"/lesson-media/archive-"+ref.replace("/","-");
export function CollectLesson({ live, old, topics }: {
  live?:SubmissionSource; old?:HistoryCase; topics:{n:number;title:string;short:string}[];
}) {
  const video=useRef<HTMLVideoElement>(null);
  const {clips,error}=useClips(live);
  const [name,setName]=useState("");
  const [time,setTime]=useState(String(old?.time??""));
  const [mark,setMark]=useState("");
  const current=clips.find(c=>c.name===name)??clips[0];
  const available=old?.images.filter(i=>i.file&&!i.verify)??[];
  const shots=live?live.shots.map((id,i)=>({value:id,url:"/files/"+id+"?review=1&preview=1",n:i+1})):
    available.map(i=>({value:String(i.number),url:archive(i.file!),n:i.number}));
  const options=old?[["本轮",old.video],["源片",old.original],["修改稿",old.revision]].filter(pair=>pair[1]):[];
  const url=old?options.find(pair=>pair[0]===(name||"本轮"))?.[1]:current?.url;
  const chosen=live?.marks[Number(mark||0)];
  const target=old?.n??topics.find(t=>t.short===chosen?.issue)?.n;
  const include=old?.video||live?.file?.toLowerCase().endsWith(".mp4");
  return <ActionForm action={collectExample} className="ls-form">
    <input type="hidden" name="source" value={live?.id??old?.key} />
    <input type="hidden" name="epoch" value={live?.epoch??0} />
    {old&&!!options.length&&<div className="actions">{options.map(([label])=>
      <button className={"button"+((name||"本轮")===label?"":" secondary")} type="button" key={label} onClick={()=>setName(label!)}>{label}</button>)}</div>}
    {clips.length>1&&<select value={current.name} aria-label="视频文件" onChange={e=>{setName(e.target.value);setMark("");setTime("");}}>
      {clips.map(c=><option key={c.name}>{c.name}</option>)}</select>}
    {url?<video key={url} ref={video} src={old?archive(url):url} controls muted playsInline preload="metadata"
      onLoadedMetadata={e=>{if(time)e.currentTarget.currentTime=Number(time);}} />:<p className="meta">{old?"本轮视频待补":error??"正在读取视频…"}</p>}
    {live?.url&&<a className="wb-text-link" target="_blank" rel="noreferrer" href={live.url}>打开提交链接</a>}
    {current?.url.startsWith("blob:")&&<a className="wb-text-link" href={current.url} download={current.name}>下载片段，核对后上传教学版</a>}
    {live?.note&&<p className="ls-note verbatim">{live.note}</p>}
    {old?.verify&&<label className="ls-check"><input type="checkbox" name="verified" required/>已复核此记录，待核截图不参与收录</label>}
    {!!shots.length&&<><ScreenshotGallery urls={shots.map(s=>s.url)} />
      <div className="actions">{shots.map((s,i)=><label key={s.value} className="ls-check">
        <input type="checkbox" name="shot" value={s.value}/>图 {i+1}{old&&"（原图 "+s.n+"）"}</label>)}</div></>}
    {old&&<small>原始截图 {old.images.length} 张，可选 {available.length} 张。未附或待核的图片不展示。</small>}
    <label>归入问题<select name="n" defaultValue={target??""} required>
      <option value="">选择已有问题</option>{topics.map(t=><option key={t.n} value={t.n}>{lessonCode(t.n)} · {t.title}</option>)}
    </select></label>
    {include&&<label className="ls-check"><input type="checkbox" name="include"/>复制本轮完整 MP4 作为教学视频</label>}
    <label>或上传已脱敏的教学视频（MP4）<input type="file" name="video" accept="video/mp4"/></label>
    {!!live?.marks.length&&<label>关联审核标注<select name="mark" value={mark} onChange={e=>{
      const value=e.target.value;
      setMark(value);
      if(value){
        const m=live.marks[Number(value)];
        setTime(String(Number(m.time.toFixed(4))));setName(m.clip);
        if(current?.name===m.clip&&video.current){video.current.pause();video.current.currentTime=m.time;}
      }
    }}><option value="">不附标注</option>{live.marks.map((m,i)=><option key={i} value={i}>第 {m.frame} 帧 · {m.issue} {m.text}</option>)}</select></label>}
    <div className="ls-time"><label>定位秒数<input type="number" name="time" step="any" min="0" value={time} readOnly={!!mark} onChange={e=>setTime(e.target.value)}/></label>
      {url&&<button type="button" className="button secondary" onClick={()=>{setMark("");setTime(String(video.current?.currentTime.toFixed(3)??""));}}>取当前时间</button>}</div>
    <label>看哪里<textarea rows={3} name="hint" required maxLength={400} placeholder="说明观察位置和问题，避免包含姓名、账号或内部信息。"/></label>
    <small>选择截图或视频后先保存为草稿。文字标注只显示问题简称。</small>
    <button className="button">收录并预览</button>
  </ActionForm>;
}
