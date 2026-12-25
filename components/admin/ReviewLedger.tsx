"use client";

import Link from "next/link";
import { ChevronDown, ChevronRight, Film, ListVideo, Play } from "lucide-react";
import { useEffect, useState, useTransition, type ReactNode } from "react";
import type { LedgerRow } from "@/lib/admin-review";
import { type Batch, batchLabels, batchLink, nextItem, reviewStates } from "@/lib/review-sheet";
import { startBatch, endBatch } from "@/app/admin/review/actions";
import { ScreenshotGallery } from "../ReviewScreenshots";
import { Pagination } from "../Pagination";
import type { PageInfo } from "@/lib/pagination";
import { useClips, type Version } from "./use-clips";

export function BatchSummary({batch}:{batch:Batch}) {
  return <section className="surface adm-card rc-summary">
    <div className="row-head"><h2>本批小结 · {batch.items.length} 条</h2>
      <form action={endBatch.bind(null,batch.id)}><button className="button secondary">结束本批并返回</button></form></div>
    <div className="actions">{Object.entries(batchLabels).map(([id,label])=>
      <span key={id}>{label} <strong>{batch.items.filter(i=>i.state===id).length}</strong></span>)}</div>
    <div className="rc-summary-list">{batch.items.map(i=>
      <Link key={i.submission} href={batchLink(batch,i)}>{i.title} · {i.username}　{batchLabels[i.state]} <ChevronRight size={14}/></Link>)}</div>
  </section>;
}

function Preview({version}:{version:Version}) {
  const [active,setActive]=useState(false);
  const {clips,error}=useClips(version,active);
  const clip=clips[0];
  return <div className="rc-preview" onMouseEnter={()=>setActive(true)} onMouseLeave={()=>setActive(false)}
    onKeyDown={e=>{if(e.key==="Escape")setActive(false)}} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setActive(false)}}>
    <button type="button" aria-label="预览本轮视频" aria-expanded={active} onClick={()=>setActive(true)}>
      {clip ? <video muted playsInline src={clip.url} preload="metadata"/> : <Film size={19}/>}
      <Play size={13}/></button>
    {active && <div className="rc-pop">{clip?<video src={clip.url} controls autoPlay muted playsInline/>:error||"读取本轮视频…"}</div>}
  </div>;
}

type Row=Omit<LedgerRow,"date">&{date:string;label:string;link:string};
export function ReviewLedger({rows,filters,batch,pagination,available,children}:{
  rows:Row[]; filters:string; batch?:Batch; pagination:PageInfo; available:number; children:ReactNode;
}) {
  const [selected,setSelected]=useState<string[]>([]);
  const [expanded,setExpanded]=useState<string[]>([]);
  const [busy,start]=useTransition();
  const [error,setError]=useState("");
  const state=new URLSearchParams(filters).get("status");
  const selectable=(r:Row)=>r.submission && r.state===(state==="held"?"held":"pending");
  const ids=rows.filter(selectable).map(r=>r.submission!);
  const cursor=batch?.items.find(i=>i.submission===batch.cursor_id && ["held","pending"].includes(i.state));
  const key="review-scroll:"+filters;
  useEffect(()=>{
    const offset=sessionStorage.getItem(key);
    if (offset!==null) {
      sessionStorage.removeItem(key);
      requestAnimationFrame(()=>window.scrollTo(0,Number(offset)));
    }
  },[key]);
  function launch(){
    if (batch && !window.confirm("结束上一批并开始新批次？已保存的意见和审核结果将保留。")) return;
    start(async()=>setError(await startBatch(filters,selected,batch?.id??null)));
  }
  return <>
    <div className="adm-heading"><div><h1>审核总表</h1></div>
      <div className="actions">
        {batch && <Link className="button secondary" href={batchLink(batch,cursor??nextItem(batch))}>
          <ListVideo size={16}/>{cursor||nextItem(batch)?"继续本批":"本批小结"} · {batch.items.filter(i=>!["held","pending"].includes(i.state)).length}/{batch.items.length}</Link>}
        <button className="button" disabled={busy||!available} onClick={launch}><Play size={15}/>连续审片 · {selected.length?"已选 "+selected.length:available} 条</button>
      </div>
    </div>
    {error && <p role="alert" className="notice danger">{error}</p>}
    {children}
    <div className="surface rc-ledger">
      <div className="rc-row rc-head">
        <input className="adm-check" type="checkbox" aria-label="全选本页可审版本" disabled={!ids.length} checked={!!ids.length&&selected.length===ids.length}
          ref={el=>{if(el)el.indeterminate=selected.length>0&&selected.length<ids.length}} onChange={e=>setSelected(e.target.checked?ids:[])}/>
        <span>作业名称 / 编号</span><span>成员 / 版本</span><span>本轮视频</span><span>审核截图</span><span>反馈与问题</span><span>审核状态</span><span>操作</span>
      </div>
      {rows.map(row=>{
        const id=row.kind+row.id,open=expanded.includes(id),round=row.rounds[0];
        const url=row.kind==="materials"?row.link:row.link+"&filters="+encodeURIComponent(filters);
        const shots=round?.shots??[];
        const remember=()=>sessionStorage.setItem(key,String(window.scrollY));
        return <article key={id} id={"row-"+(row.kind==="appeal"||row.kind==="overdue"?row.kind+"-":"")+row.id}>
          <div className="rc-row">
            {selectable(row)?<input className="adm-check" type="checkbox" aria-label={"选择 "+row.title+" "+row.username}
              checked={selected.includes(row.submission!)} onChange={e=>setSelected(e.target.checked?[...selected,row.submission!]:selected.filter(i=>i!==row.submission))}/>:<span/>}
            <div className="rc-title">
              {row.rounds.length>1&&<button aria-label="展开历史版本" aria-expanded={open} onClick={()=>setExpanded(open?expanded.filter(v=>v!==id):[...expanded,id])}>
                {open?<ChevronDown size={16}/>:<ChevronRight size={16}/>}</button>}
              <div><Link href={url} onClick={remember}>{row.title}</Link><small>{row.label} · {row.code}{row.order_id?" / "+row.order_id.slice(0,8).toUpperCase():""}</small></div>
            </div>
            <div>{row.username}<small>{row.team}{round?" · 第 "+row.rounds.length+" 轮":""}</small></div>
            <div>{round?<Preview version={round}/>:"—"}</div>
            <div>{shots.length?<ScreenshotGallery urls={shots.map(i=>"/files/"+i+"?review=1&preview=1")}/>: "—"}</div>
            <div className="rc-note"><span title={row.feedback||""}>{round?.tags.join("、")||row.feedback||"—"}</span><small>{row.date}</small></div>
            <div><span className={"rc-state "+row.state}>{reviewStates[row.state]}</span>{row.draft&&<small>有草稿</small>}</div>
            <Link className={"button "+(row.pending&&row.state!=="check"?"":"secondary")} href={url} onClick={remember}>
              {row.state==="check"||!row.pending?"查看":round?"审片":"处理"}</Link>
          </div>
          {open&&row.rounds.map((r,index)=><div className="rc-history" key={r.id}>
            <strong>第 {row.rounds.length-index} 轮</strong><span>{r.note||r.file||"—"}</span>
            <Link href={url+"&round="+r.id} onClick={remember}>{index?"只读回看":"当前版本"}</Link></div>)}
        </article>;
      })}
      {!rows.length && <div className="rc-empty"><ListVideo size={26}/>没有符合条件的审核记录<Link href="/admin?view=review&status=all">查看全部记录</Link></div>}
    </div>
    <Pagination pagination={pagination}/>
  </>;
}
