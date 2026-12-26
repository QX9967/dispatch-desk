import Link from "next/link";
import { BookOpen, Plus } from "lucide-react";
import { changeExample, editTopic } from "@/app/admin/lessons/actions";
import { db } from "@/lib/db";
import { lessonHistory, submissionSource, teachingExample, topicList, type Topic, type TeachingCase } from "@/lib/lesson-catalog";
import { lessonCode, topics, type Lesson } from "@/lib/mistakes";
import { uuid } from "@/lib/input";
import { pageInfo, queryPage } from "@/lib/pagination";
import { ActionForm } from "../ActionForm";
import { ExampleViewer } from "../worker/ExampleViewer";
import { AdminHeading, AdminTabs, type AdminArgs } from "./AdminPrimitives";
import { CollectLesson } from "./CollectLesson";
import "../worker/mistakes.css";
import "./lessons.css";

const base="/admin?view=lessons";
const tabs={nominated:"审核提名",all:"全部审核",topics:"题目管理",cases:"案例收录",history:"历史索引"};
type Entry={id:string;title:string;detail:string};
const link=(tab:string,item="")=>base+"&tab="+tab+(item?"&item="+item:"");

export async function LessonDesk({args,page}:{args:AdminArgs;page:number}) {
  const sql=await db(), all=await topicList(sql);
  const tab=args.tab&&Object.hasOwn(tabs,args.tab)?args.tab:"nominated";
  const q=args.q?.trim().slice(0,100)??"";
  const choices=all.map(({n,title,short})=>({n,title,short}));
  const history=tab==="history"?await lessonHistory():[];
  const cases=tab==="cases"||tab==="topics"?(await sql.query<TeachingCase>("SELECT * FROM lesson_cases ORDER BY created_at DESC,id")).rows:[];
  const title=(n:number)=>lessonCode(n)+" · "+all.find(t=>t.n===n)?.short;
  const records:Entry[]=tab==="topics"?all.map(t=>({id:String(t.n),title:lessonCode(t.n)+" · "+t.title,detail:t.topic+" · "+(t.visible?"已上架":"未上架")})):
    tab==="cases"?cases.map(c=>({id:c.id,title:title(c.n)+" · "+c.hint,detail:c.stage+" · "+(c.published?"已发布":"未发布")})):
    history.map(h=>({id:h.key,title:title(h.n)+" · 案例 "+h.index,detail:"#"+h.record+" · "+h.stage+" · "+(h.verify?"待核":h.video?"有视频":"待补视频")}));
  const filtered=records.filter(r=>(r.title+r.detail).toLowerCase().includes(q.toLowerCase()));
  const liveTab=tab==="nominated"||tab==="all";
  const result=liveTab?await queryPage<Entry>(sql,page,`SELECT s.id,coalesce(o.title,'新人试做') AS title,
    concat_ws(' · ',a.username,CASE WHEN f.content->'nominate'='true'::jsonb THEN '已提名' END,
    CASE WHEN EXISTS (SELECT 1 FROM lesson_cases c WHERE c.submission_id=s.id) THEN '已收录' END,
    left(s.review_note,50)) AS detail
    FROM submissions s JOIN accounts a ON a.id=s.account_id LEFT JOIN orders o ON s.order_id=o.id
    LEFT JOIN review_sheets f ON f.submission_id=s.id WHERE s.reviewed_at IS NOT NULL
    AND (NOT $1::boolean OR f.content->'nominate'='true'::jsonb)
    AND position(lower($2) IN lower(concat_ws(' ',o.title,a.username,s.attachment_name,s.review_note,f.content->'marks')))>0
    ORDER BY s.reviewed_at DESC,s.id`,[tab==="nominated",q]):undefined;
  const pager=result?.pagination??pageInfo(filtered.length,page);
  const rows=result?.rows??filtered.slice((pager.page-1)*pager.size,pager.page*pager.size);
  const item=args.item??rows[0]?.id;
  const old=history.find(h=>h.key===item);
  const live=liveTab&&uuid(item)?await submissionSource(sql,item):undefined;
  const entry=cases.find(c=>c.id===item);
  const topic=all.find(t=>String(t.n)===item);
  const target=all.find(t=>t.n===entry?.n);
  const href=(p:number,id="")=>link(tab,id)+"&page="+p+"&q="+encodeURIComponent(q);
  return <div className="ls">
    <AdminHeading title="错题管理"><Link className="button secondary" href="/?view=mistakes"><BookOpen size={16}/>查看常见错误</Link>
      <Link className="button" href={link("topics","new")}><Plus size={16}/>新建问题</Link></AdminHeading>
    <AdminTabs label="错题管理" active={tab} tabs={Object.entries(tabs).map(([id,label])=>({id,label,href:link(id)}))}/>
    <div className="ls-layout">
      <aside className="wb-panel">
        {tab==="history"&&<details><summary>补导原片</summary><small>将解压后的素材目录作为第二个参数交给 scripts/install-lesson-history.mjs，重新生成私有索引。文件不会自动公开。</small></details>}
        <form action="/admin" className="ls-search">
          <input type="hidden" name="view" value="lessons"/><input type="hidden" name="tab" value={tab}/>
          <input key={q} name="q" type="search" aria-label="搜索记录" placeholder={liveTab?"任务、成员、文件或反馈":"题号、关键词或状态"} defaultValue={q}/>
          <button className="button secondary">搜索</button>
        </form>
        <div className="ls-list">{rows.map(r=><Link key={r.id} href={href(pager.page,r.id)} scroll={false} aria-current={r.id===item?"page":undefined}>
          <strong>{r.title}</strong><small>{r.detail}</small></Link>)}</div>
        <div className="row-head"><small>共 {pager.total} 条 · {pager.page}/{pager.pages}</small><div className="actions">
          {pager.page>1&&<Link className="wb-text-link" href={href(pager.page-1)}>上一页</Link>}
          {pager.page<pager.pages&&<Link className="wb-text-link" href={href(pager.page+1)}>下一页</Link>}</div></div>
      </aside>
      <section key={item} className="wb-panel">
        {tab==="topics"&&(item==="new"||topic)?<TopicEditor topic={topic} cases={cases.filter(c=>c.n===topic?.n)}/>:
        entry&&target?<CaseEditor entry={entry} topic={target}/>:
        live||old?<>
          <div className="row-head"><h2>{live?live.title+" · 第 "+live.round+" 轮":title(old!.n)+" · "+old!.stage}</h2>
            {live?<Link className="wb-text-link" href={"/admin/review/"+(live.order_id??live.account_id)+"?source="+(live.order_id?"delivery":"training")+"&round="+live.id}>进入审片</Link>:
              <small>记录 #{old!.record} · 原案例 {old!.index}</small>}</div>
          <CollectLesson live={live} old={old} topics={choices}/>
        </>:<div className="ls-empty"><BookOpen/><h2>{q?"没有匹配的记录":tab==="nominated"?"暂无审核提名":"暂无记录"}</h2>
          {tab==="nominated"&&<Link className="wb-text-link" href={link("all")}>从已审核记录中收录</Link>}</div>}
      </section>
    </div>
  </div>;
}

function CaseEditor({entry,topic}:{entry:TeachingCase;topic:Topic}){
  const lesson:Lesson={...topic,cases:[teachingExample(entry)]};
  return <>
    <div className="row-head"><h2>案例预览 · {lessonCode(topic.n)}</h2><Link href={link("topics",String(topic.n))}>管理题目</Link></div>
    <h3>{topic.title}</h3>
    <ExampleViewer lesson={lesson} index={0}/>
    {!topic.visible&&<p className="notice warning">题目尚未上架，访客无法查看。</p>}
    <ActionForm action={changeExample} className="ls-form" confirm={{remove:"撤回后将删除这条收录和教学副本，原审核记录保留。确认撤回？"}}>
      <input type="hidden" name="id" value={entry.id}/><input type="hidden" name="version" value={entry.version}/>
      {!entry.published&&<label className="ls-check"><input type="checkbox" name="approved"/>已核对全部画面、声音和文字，确认有权公开且不含个人信息</label>}
      <div className="actions"><button className="button" name="op" value={entry.published?"hide":"publish"}>{entry.published?"撤下案例":"公开案例"}</button>
        <button className="button secondary" name="op" value="remove">撤回收录</button></div>
    </ActionForm>
  </>;
}

async function TopicEditor({topic:t,cases}:{topic?:Topic;cases:TeachingCase[]}) {
  const hidden=new Set(t?(await (await db()).query<{video:string}>("SELECT video FROM lesson_hidden WHERE n=$1",[t.n])).rows.map(r=>r.video):[]);
  const fields=<><input type="hidden" name="n" value={t?.n??0}/><input type="hidden" name="version" value={t?.version??""}/></>;
  return <>
    <div className="row-head"><h2>{t?lessonCode(t.n)+" · "+t.short:"新建问题"}</h2>
      {t&&<div className="actions">{t.visible&&<Link className="wb-text-link" href={"/?view=mistakes&item="+t.n}>前台预览</Link>}
        <ActionForm action={editTopic}>{fields}<button className="button secondary" name="op" value={t.visible?"hide":"publish"}>{t.visible?"下架题目":"上架题目"}</button></ActionForm></div>}</div>
    <ActionForm action={editTopic} className="ls-form">
      {fields}
      <label>标题<input name="title" maxLength={100} required defaultValue={t?.title}/></label>
      <div className="ls-time"><label>问题简称<input name="short" required maxLength={36} defaultValue={t?.short}/></label>
        <label>分类<select name="topic" defaultValue={t?.topic}>{topics.map(s=><option key={s}>{s}</option>)}</select></label></div>
      <label>搜索词<input name="terms" defaultValue={t?.terms}/></label>
      <label>修改建议<textarea name="answer" rows={2} required defaultValue={t?.answer}/></label>
      <label>操作步骤（每行一条）<textarea name="steps" rows={3} required defaultValue={t?.steps.join("\n")}/></label>
      <label>提交前自检（每行一条）<textarea name="check" rows={2} required defaultValue={t?.check.join("\n")}/></label>
      <small>{t?"更改自检项将重置该题的账号自检进度，保留收藏。":"新题默认不上架，可先添加案例。"}</small>
      <button className="button" name="op" value="save">保存题目</button>
    </ActionForm>
    {t&&<><h3>同类案例 · {t.cases.length+cases.length}</h3>
      {cases.map(c=><Link className="ls-case" href={link("cases",c.id)} key={c.id}>{c.hint} · {c.published?"已发布":"待发布"}</Link>)}
      {t.cases.map((c,i)=><div key={c.video} className="ls-case row-head">
        <span>案例 {i+1} · {c.stage} · {c.shots.length} 张图</span>
        {!hidden.has(c.video)&&t.visible&&<Link href={"/?view=mistakes&item="+t.n+"&example="+t.cases.slice(0,i+1).filter(v=>!hidden.has(v.video)).length}>查看</Link>}
        <ActionForm action={editTopic}>{fields}<input type="hidden" name="video" value={c.video}/>
          <button className="plain" name="op" value={hidden.has(c.video)?"restoreCase":"hideCase"}>{hidden.has(c.video)?"恢复展示":"撤下"}</button></ActionForm>
      </div>)}</>}
  </>;
}
