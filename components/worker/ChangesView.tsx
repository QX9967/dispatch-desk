import Link from "next/link";
import { db } from "@/lib/db";
import { queryPage } from "@/lib/pagination";
import { uuid } from "@/lib/input";
import { lessonRefs, topicList } from "@/lib/lesson-catalog";
import { Pagination } from "../Pagination";
import { Empty } from "../Records";
import { PageHeading, FilterLinks } from "./Primitives";
import { ChangePlayer, type Revision } from "./ChangePlayer";
import "../admin/review-center.css";
import "./changes.css";

type Job={id:string; title:string; status:string; rounds:number; returns:number; training:boolean; original:string|null};
const home="/?view=changes";
const jobs=`WITH jobs AS (
  SELECT coalesce(s.order_id,s.account_id) AS id,coalesce(o.title,'新人试做') AS title,
    coalesce(o.status,t.status) AS status,o.preview_url AS original,s.order_id IS NULL AS training,
    count(*)::int AS rounds,count(*) FILTER(WHERE s.revision_kind='revise' OR s.training_decision IN ('revise','invalid')
      OR f.decision IN ('rejected','revise'))::int AS returns,max(s.created_at) AS recent
  FROM submissions s LEFT JOIN orders o ON o.id=s.order_id AND o.account_id=$1
  LEFT JOIN training t ON t.account_id=s.account_id AND s.order_id IS NULL
  LEFT JOIN review_sheets f ON f.submission_id=s.id
  WHERE s.account_id=$1 AND (o.id IS NOT NULL OR t.account_id IS NOT NULL)
  GROUP BY s.order_id,s.account_id,o.title,o.status,t.status,o.preview_url)
  SELECT * FROM jobs WHERE (returns>0 OR status IN ('rework','rejected'))`;

export async function ChangesView({accountId,item,page,filter}:{accountId:string;item?:string;page:number;filter?:string}) {
  const sql=await db();
  const waiting=filter==="waiting";
  const {rows,pagination}=await queryPage<Job>(sql,page,jobs+
    " AND (NOT $2::boolean OR status='rework') ORDER BY (status='rework') DESC,recent DESC,id",[accountId,waiting],10);
  const job=rows.find(j=>j.id===item)??(uuid(item)?(await sql.query<Job>(jobs+" AND id=$2",[accountId,item])).rows[0]:!item?rows[0]:undefined);
  const rounds=job?(await sql.query<Revision>(`SELECT s.id,s.attachment_name AS file,s.url,s.review_note AS note,
    s.reviewed_at IS NOT NULL AS reviewed,coalesce(f.content->'marks','[]') AS marks,
    s.revision_kind='revise' OR s.training_decision IN ('revise','invalid') OR f.decision IN ('revise','rejected') AS returned,
    ARRAY(SELECT id::text FROM review_screenshots WHERE submission_id=s.id ORDER BY position) AS shots
    FROM submissions s LEFT JOIN review_sheets f ON f.submission_id=s.id
    WHERE s.account_id=$1 AND s.order_id IS NOT DISTINCT FROM $2::uuid ORDER BY s.created_at,s.id`,[accountId,job.training?null:job.id])).rows:[];
  const lessons=lessonRefs(await topicList(sql));
  return <>
    <PageHeading title="修改中心" aside={<FilterLinks label="修改状态" items={[
      {title:"全部记录",href:home,active:!waiting},{title:"待修改",href:home+"&filter=waiting",active:waiting}
    ]}/>}/>
    {rows.length||job?<div className="changes-layout">
      <nav className="wb-panel changes-nav" aria-label="修改记录">
        {rows.map(r=><Link key={r.id} aria-current={r.id===job?.id?"page":undefined}
          href={home+"&item="+r.id+"&page="+pagination.page+(waiting?"&filter=waiting":"")}>
          <strong>{r.title}</strong>
          <small>{r.status==="rework"?"待修改":r.status==="approved"?"已通过":r.status==="pending"?"审核中":"历史记录"} · {r.rounds} 轮提交</small>
        </Link>)}
      </nav>
      {job&&rounds.length?<section className="wb-panel">
        <div className="row-head"><h2>{job.title}</h2>
          <Link className="button" href={job.training?"/?view=training":"/?view=orders&item="+job.id}>
            {job.status==="rework"?"去重新提交":"查看提交记录"}</Link></div>
        <ChangePlayer key={job.id} rounds={rounds} original={job.original} lessons={lessons}/>
      </section>:<Empty>找不到该修改记录。</Empty>}
    </div>:<Empty>{waiting?"当前没有待修改的任务。":"收到修改要求后，可在这里查看审核意见与视频标注。"}</Empty>}
    {pagination.pages>1&&<Pagination pagination={pagination} resetItem/>}
  </>;
}
