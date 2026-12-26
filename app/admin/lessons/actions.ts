"use server";

import { File } from "node:buffer";
import { readFile, stat } from "node:fs/promises";
import sharp from "sharp";
import { run, type Result } from "@/lib/action-result";
import { requireAdmin } from "@/lib/auth";
import { db, first } from "@/lib/db";
import { field, id, InputError, integer, uuid } from "@/lib/input";
import { auditPlatform } from "@/lib/platform-audit";
import { historyPath, lessonHistory, submissionSource, topicList, type TopicText, type TeachingCase } from "@/lib/lesson-catalog";
import { lessonCode, topics } from "@/lib/mistakes";
import { attachment, attachmentBytes, discardAttachment, loadAttachment, saveAttachment } from "@/lib/storage";
import { attachmentLimitBytes } from "@/lib/attachment-limits";
import { videoDurationMs } from "@/lib/task-video";
import { clipRate } from "@/lib/review-frames";

const home="/admin?view=lessons&done=saved";
const conflict=()=>new InputError("内容已更新，请刷新后重新操作。");
function lines(data:FormData,key:string,label:string) {
  const values=field(data,key,label,2000).split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
  if (values.length>15||new Set(values).size!==values.length) throw new InputError(label+"最多 15 条，请删除重复内容。");
  return values;
}

export async function editTopic(_:Result,data:FormData) {
  return run(async()=>{
    const actor=await requireAdmin();
    const n=integer(data,"n","题号",0,999999);
    const op=String(data.get("op"));
    const number=await (await db()).transaction(async tx=>{
      await tx.query("SELECT pg_advisory_xact_lock(7623092)");
      const all=await topicList(tx);
      const current=all.find(s=>s.n===n);
      if (n && (!current||current.version!==data.get("version"))) throw conflict();
      if (op==="hideCase"||op==="restoreCase") {
        const video=String(data.get("video"));
        if (!current?.cases.some(c=>c.video===video)) throw conflict();
        await tx.query(op==="hideCase"?"INSERT INTO lesson_hidden(n,video) VALUES ($1,$2) ON CONFLICT DO NOTHING":
          "DELETE FROM lesson_hidden WHERE n=$1 AND video=$2",[n,video]);
        await auditPlatform(tx,actor.id,op==="hideCase"?"撤下教学案例":"恢复教学案例",lessonCode(n),video);
        return n;
      }
      let content:TopicText|undefined;
      if(op==="save") {
        content={title:field(data,"title","标题",100),short:field(data,"short","问题简称",36),
          topic:field(data,"topic","分类",10),terms:field(data,"terms","搜索词",200,true),
          answer:field(data,"answer","修改建议",1500),steps:lines(data,"steps","操作步骤"),check:lines(data,"check","自检项")};
        if(!topics.includes(content.topic)) throw new InputError("请选择分类。");
        if(all.some(s=>s.n!==n&&(s.short===content!.short||s.title===content!.title))) throw new InputError("题目或简称重复，请合并到已有问题。");
        if(current&&JSON.stringify(content.check)!==JSON.stringify(current.check)) {
          await tx.query("DELETE FROM lesson_marks WHERE question=$1 AND mark>=0",[n]);
        }
      } else if (!current||!["publish","hide"].includes(op)) throw conflict();
      const visible=op==="save"?current?.visible??false:op==="publish";
      const row=await first<{n:number}>(tx,`INSERT INTO lesson_topics(n,content,visible)
        VALUES(coalesce(nullif($1::int,0),nextval('lesson_number')),$2,$3)
        ON CONFLICT(n) DO UPDATE SET version=gen_random_uuid(),content=coalesce(excluded.content,lesson_topics.content),
        visible=excluded.visible RETURNING n`,[n,content?JSON.stringify(content):null,visible]);
      await auditPlatform(tx,actor.id,op==="save"?"保存常见错误":visible?"上架常见错误":"下架常见错误",lessonCode(row!.n),content?.title);
      return row!.n;
    });
    return home+"&tab=topics&item="+number;
  });
}

async function bytes(key:string) {
  if((await attachmentBytes(key)??Infinity)>attachmentLimitBytes) throw new InputError("素材过大，请先导出教学片段。");
  return new Response(await loadAttachment(key)).arrayBuffer();
}
async function historical(ref:string) {
  const path=historyPath(ref);
  if((await stat(path)).size>attachmentLimitBytes) throw new InputError("素材过大，请先导出教学片段。");
  return new Uint8Array(await readFile(path));
}

export async function collectExample(_:Result,data:FormData) {
  return run(async()=>{
    const actor=await requireAdmin(),sql=await db();
    const n=integer(data,"n","题号",1,999999),source=field(data,"source","来源",64);
    const hint=field(data,"hint","观察重点",400);
    const topic=(await topicList(sql)).find(s=>s.n===n);
    if(!topic) throw conflict();
    const live=uuid(source)?await submissionSource(sql,source):undefined;
    const old=!uuid(source)?(await lessonHistory()).find(c=>c.key===source):undefined;
    if(!live&&!old) throw conflict();
    if(live&&String(live.epoch)!==data.get("epoch")) throw conflict();
    const images=data.getAll("shot").map(String);
    if(images.length>9||new Set(images).size!==images.length) throw new InputError("最多选 9 张不同的截图。");
    const selected=field(data,"mark","标注",4,true);
    const mark=selected?live?.marks[integer(data,"mark","标注",0,99)]:undefined;
    if(selected&&!mark) throw conflict();
    let movie:File|null=attachment(data,"video");
    if(data.get("include")==="on") {
      if(movie) throw new InputError("请只选择一种视频来源。");
      if(live?.file?.toLowerCase().endsWith(".mp4")) {
        const row=await first<{attachment_key:string}>(sql,"SELECT attachment_key FROM submissions WHERE id=$1",[live.id]);
        if(!row?.attachment_key||mark&&mark.clip!==live.file) throw conflict();
        movie=new File([new Uint8Array(await bytes(row.attachment_key))],"lesson.mp4");
      } else if(old?.video) movie=new File([await historical(old.video)],"lesson.mp4");
      else throw conflict();
    }
    if(!movie&&!images.length) throw new InputError("请至少选择一张截图或一段教学视频。");
    if(mark&&!movie) throw new InputError("视频标注需要配套的教学视频。");
    if(old?.verify&&data.get("verified")!=="on") throw new InputError("请先核对待核资料。");
    if(old?.video&&topic.cases.some(c=>old.video==="lessons/"+c.video)) throw new InputError("该案例已在此题中，可在题目管理中查看。");
    const timeValue=field(data,"time","定位秒数",32,true);
    const time=mark?.time??(timeValue?Number(timeValue):null);
    let cue=null;
    if(movie) {
      const duration=await videoDurationMs(movie).catch(()=>{throw new InputError("请使用有效的 MP4 教学视频。")});
      if(time!==null&&(!Number.isFinite(time)||time<0||time*1000>=duration)) throw new InputError("定位时间超出视频范围。");
      const d=mark?.drawing;
      const drawing=d?{tool:d.tool,x:d.x,y:d.y,u:d.u,v:d.v,pair:d.pair}:undefined;
      cue={time,fps:mark?.fps??await clipRate(movie)??30,drawing};
    }
    const keys:string[]=[];
    const caseId=crypto.randomUUID();
    try {
      for(const shot of images) {
        const file=old?.images.find(i=>String(i.number)===shot&&!i.verify)?.file;
        const row=live&&uuid(shot)&&live.shots.includes(shot)?await first<{attachment_key:string}>(sql,
          "SELECT attachment_key FROM review_screenshots WHERE id=$1 AND submission_id=$2",[shot,live.id]):undefined;
        if(!row&&!file) throw conflict();
        const input=row?new Uint8Array(await bytes(row.attachment_key)):await historical(file!);
        const webp=await sharp(input,{limitInputPixels:40_000_000}).webp({quality:90}).toBuffer();
        keys.push(await saveAttachment(new File([new Uint8Array(webp)],"lesson.webp")));
      }
      const shots=[...keys];
      if(movie) keys.push(await saveAttachment(movie));
      await sql.transaction(async tx=>{
        if(live&&!await first(tx,"SELECT id FROM submissions WHERE id=$1 AND reviewed_at IS NOT NULL AND review_epoch=$2 FOR UPDATE",[live.id,live.epoch])) throw conflict();
        const row=await first(tx,`INSERT INTO lesson_cases(id,n,submission_id,history_key,hint,stage,cue,images,video_key)
          VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT DO NOTHING RETURNING id`,
          [caseId,n,live?.id??null,old?.key??null,hint,old?.stage??"第 "+live!.round+" 轮",cue?JSON.stringify(cue):null,shots,movie?keys.at(-1):null]);
        if(!row) throw new InputError("此轮已经收录到该题，请在收录列表中查看。");
        await auditPlatform(tx,actor.id,"收录教学案例",caseId,lessonCode(n));
      });
    } catch(error) {
      const persisted=await sql.query("SELECT 1 FROM lesson_cases WHERE id=$1",[caseId]).catch(()=>null);
      if(persisted&&!persisted.rows.length) await Promise.allSettled(keys.map(discardAttachment));
      throw error;
    }
    return home+"&tab=cases&item="+caseId;
  });
}

export async function changeExample(_:Result,data:FormData) {
  return run(async()=>{
    const actor=await requireAdmin(),key=id(data),op=String(data.get("op"));
    await (await db()).transaction(async tx=>{
      const row=await first<TeachingCase>(tx,"SELECT * FROM lesson_cases WHERE id=$1 FOR UPDATE",[key]);
      if(!row||data.get("version")!==row.version) throw conflict();
      if(op==="publish"&&data.get("approved")!=="on") throw new InputError("请核对视频、截图和文字的公开权限及脱敏情况。");
      if(op==="remove") await tx.query("DELETE FROM lesson_cases WHERE id=$1",[key]);
      else if(op==="publish"||op==="hide") await tx.query("UPDATE lesson_cases SET published=$1,version=gen_random_uuid() WHERE id=$2",[op==="publish",key]);
      else throw conflict();
      await auditPlatform(tx,actor.id,op==="publish"?"公开教学案例":op==="hide"?"撤下教学案例":"撤回收录",key,lessonCode(row.n));
    });
    return home+"&tab=cases"+(op==="remove"?"":"&item="+key);
  });
}
