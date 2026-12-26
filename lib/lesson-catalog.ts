import { join } from "node:path";
import { readFile, readdir } from "node:fs/promises";
import { db, dataDir, first, type Sql } from "./db";
import type { Example, Lesson } from "./mistakes";
import type { Mark } from "./review-sheet";
import seeds from "./mistakes.json";

export type TopicText = Pick<Lesson,"title"|"short"|"topic"|"answer"|"steps"|"check"|"terms">;
export type Topic = Lesson & { visible:boolean; version:string };
export type TeachingCase = {
  id:string; n:number; submission_id:string|null; history_key:string|null; stage:string; hint:string;
  published:boolean; version:string; video_key:string|null; images:string[];
  cue:Pick<Mark,"time"|"fps"|"drawing">|null;
};
export type HistoryCase = {
  key:string; record:number; n:number; index:number; stage:string; time:number|null; approx:boolean;
  verify:boolean; images:{number:number; time:number|null; verify:boolean; file?:string}[];
  video?:string; original?:string; revision?:string;
};
export async function lessonHistory():Promise<HistoryCase[]> {
  try { return JSON.parse(await readFile(join(dataDir,"lesson-history","index.json"),"utf8")); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
}
export function historyPath(name:string) {
  if (!/^(lessons|private)\/[a-f0-9]{24}\.(webp|png|jpg|jpeg|mp4)$/.test(name)) throw new Error("Invalid lesson file");
  return join(dataDir,name.replace(/^private\//,"lesson-history/"));
}

export async function topicList(sql:Sql):Promise<Topic[]> {
  const {rows}=await sql.query<{n:number;content:TopicText|null;visible:boolean;version:string}>("SELECT * FROM lesson_topics ORDER BY n");
  const topics=new Map<number,Topic>((seeds as Lesson[]).map(s=>[s.n,{...s,visible:true,version:"seed"}]));
  for (const {n,content,visible,version} of rows) {
    const base=topics.get(n);
    if (base || content) topics.set(n,{jobs:0,manual:0,cases:[],cover:null,...base,...content,n,visible,version} as Topic);
  }
  return [...topics.values()];
}

export function lessonRefs(topics:Topic[]) {
  return topics.filter(t=>t.visible).map(({short,n,title,terms})=>({
    n,title,short,terms,original:seeds.find(s=>s.n===n)?.short,
  }));
}

export function teachingExample(row:TeachingCase):Example {
  return {stage:row.stage,hint:row.hint,video:row.video_key ? row.id+"-v" : "",
    fps:row.cue?.fps??30,time:row.cue?.time??null,drawing:row.cue?.drawing,
    shots:row.images.map((_,i)=>({file:row.id+"-i"+i,number:i+1,time:row.cue?.time??null}))};
}

export async function publicLessons() {
  const sql=await db();
  const [topics,hidden,added,files,labels]=await Promise.all([
    topicList(sql),sql.query<{n:number;video:string}>("SELECT n,video FROM lesson_hidden"),
    sql.query<TeachingCase>("SELECT * FROM lesson_cases WHERE published ORDER BY created_at,id"),
    readdir(join(dataDir,"lessons")).catch(e=>{if(e.code!=="ENOENT")throw e;return [];}),
    sql.query<{n:number;tags:string[]}>("SELECT n,array_agg(tag ORDER BY tag) AS tags FROM lesson_tags GROUP BY n")
  ]);
  const tags=new Map(labels.rows.map(row=>[row.n,row.tags]));
  const available=new Set(files);
  const removed=new Set(hidden.rows.map(c=>c.n+":"+c.video));
  return topics.filter(t=>t.visible).map(({visible,version,...s})=>{
    const extra=added.rows.filter(c=>c.n===s.n).map(teachingExample);
    const cases=s.cases.filter(c=>available.has(c.video)&&!removed.has(s.n+":"+c.video)).map(c=>({
      ...c,shots:c.shots.filter(i=>available.has(i.file)),
      revision:c.revision&&available.has(c.revision)?c.revision:undefined,
    }));
    const cover=s.cover&&available.has(s.cover)&&cases[0]?.video===s.cases[0]?.video?s.cover:cases[0]?.shots[0]?.file??extra[0]?.shots[0]?.file??null;
    return {...s,tags:tags.get(s.n),cover,cases:[...cases,...extra],jobs:s.jobs+extra.length};
  }).sort((a,b)=>b.jobs-a.jobs);
}

export type SubmissionSource = {
  id:string; order_id:string|null; account_id:string; title:string; username:string; file:string|null; url:string|null;
  note:string|null; marks:Mark[]; nominate:boolean; round:number; shots:string[]; epoch:number;
};
const sourceQuery=`SELECT s.id,s.account_id,s.order_id,coalesce(o.title,'新人试做') AS title,a.username,
  s.attachment_name AS file,s.url,s.review_note AS note,s.review_epoch AS epoch,
  coalesce(f.content->'marks','[]') AS marks,coalesce(f.content->'nominate'='true'::jsonb,false) AS nominate,
  (SELECT count(*)::int FROM submissions v WHERE v.account_id=s.account_id AND v.order_id IS NOT DISTINCT FROM s.order_id
   AND (v.created_at,v.id)<=(s.created_at,s.id)) AS round,
  ARRAY(SELECT id::text FROM review_screenshots WHERE submission_id=s.id ORDER BY position) AS shots
  FROM submissions s JOIN accounts a ON a.id=s.account_id LEFT JOIN orders o ON o.id=s.order_id
  LEFT JOIN review_sheets f ON f.submission_id=s.id WHERE s.reviewed_at IS NOT NULL`;
export async function submissionSource(sql:Sql,id:string) {
  return first<SubmissionSource>(sql,sourceQuery+" AND s.id=$1",[id]);
}
