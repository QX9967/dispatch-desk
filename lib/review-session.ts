import { topicList } from "./lesson-catalog";
import type { Sql } from "./db";
import { first } from "./db";
import { uuid, InputError } from "./input";
import { type Batch, type BatchItem, type Sheet, validSheet, listFilters, nextItem, batchLink } from "./review-sheet";

export async function activeBatch(sql:Sql, actor:string):Promise<Batch|undefined> {
  const row=await first<Omit<Batch,"items">>(sql,"SELECT id,filters,cursor_id FROM review_batches WHERE reviewer_id=$1",[actor]);
  if (!row) return;
  const {rows}=await sql.query<BatchItem>(`
    SELECT s.id AS submission,coalesce(s.order_id,s.account_id) AS id,
      CASE WHEN s.order_id IS NULL THEN 'training' ELSE 'delivery' END AS kind,
      coalesce(o.title,'新人试做') AS title,a.username,
      CASE WHEN s.reviewed_at IS NOT NULL THEN
        CASE WHEN s.reviewed_by IS DISTINCT FROM $2::uuid THEN 'changed'
          WHEN f.decision IN ('basic','pro','approved') THEN 'approved'
          WHEN f.decision IN ('revise','invalid') THEN 'revise' WHEN f.decision='rejected' THEN 'rejected' ELSE 'changed' END
        WHEN coalesce(o.status,t.status,'')<>'pending' OR EXISTS (SELECT 1 FROM submissions v
          WHERE (v.order_id=s.order_id OR (s.order_id IS NULL AND v.order_id IS NULL AND v.account_id=s.account_id))
          AND (v.created_at,v.id)>(s.created_at,s.id)) THEN 'changed'
        WHEN d.deferred THEN 'held' ELSE 'pending' END AS state
    FROM review_batch_items b JOIN submissions s ON s.id=b.submission_id
    JOIN accounts a ON a.id=s.account_id LEFT JOIN orders o ON o.id=s.order_id
    LEFT JOIN training t ON t.account_id=s.account_id AND s.order_id IS NULL
    LEFT JOIN review_drafts d ON d.submission_id=s.id AND d.reviewer_id=$2
    LEFT JOIN review_sheets f ON f.submission_id=s.id
    WHERE b.batch_id=$1 ORDER BY b.position`,[row.id,actor]);
  return {...row,items:rows};
}

export async function advanceBatch(sql:Sql,actor:string,batchId:string,submission:string) {
  const batch=await activeBatch(sql,actor);
  if (!batch || batch.id!==batchId) return "/admin?view=review";
  const next=nextItem(batch,submission);
  await sql.query("UPDATE review_batches SET cursor_id=$1 WHERE id=$2 AND reviewer_id=$3",[next?.submission??null,batch.id,actor]);
  return batchLink(batch,next);
}

export async function saveDecisionSheet(sql:Sql,actor:string,submission:string,data:FormData,decision:string) {
  const raw=data.get("sheet");
  if (!raw) return;
  let sheet:Sheet;
  try { sheet=JSON.parse(String(raw)); } catch { throw new InputError("标注格式错误"); }
  if (!validSheet(sheet,(await topicList(sql)).map(t=>t.short))) throw new InputError("请检查标注和意见，每次最多记录 100 处问题。");
  const batch=data.get("batch");
  if (batch && (!uuid(batch) || !await first(sql,`SELECT 1 FROM review_batches b JOIN review_batch_items i ON i.batch_id=b.id
    WHERE b.id=$1 AND reviewer_id=$2 AND submission_id=$3 FOR UPDATE OF b`,[batch,actor,submission]))) {
    throw new InputError("批次已更新，请返回审核中心。");
  }
  if (sheet.nominate && !sheet.marks.length && !String(data.get("note")||"").trim()) throw new InputError("提名前请添加意见或标注。");
  await sql.query("INSERT INTO review_sheets(submission_id,decision,content) VALUES ($1,$2,$3)",
    [submission,decision,JSON.stringify({...sheet,notes:{},scores:{}})]);
  await sql.query("DELETE FROM review_drafts WHERE submission_id=$1",[submission]);
}

export async function reviewDestination(sql:Sql,actor:string,data:FormData,fallback:string) {
  const batch=data.get("batch"),version=data.get("submission");
  if (uuid(batch) && uuid(version) && data.has("sheet")) return advanceBatch(sql,actor,batch,version);
  if (!data.has("filters")) return fallback;
  return "/admin?view=review&done=reviewed&"+listFilters(String(data.get("filters")))+"#row-"+data.get("id");
}

export type StudioVersion = {
  id:string; epoch:number; file:string|null; url:string|null; note:string|null; shots:string[]; sheet:Sheet|null;
  reviewed:boolean; available:boolean;
};
export async function studioData(sql:Sql,actor:string,latest:string) {
  const {rows}=await sql.query<StudioVersion>(`
    SELECT s.id,s.review_epoch AS epoch,s.attachment_name AS file,s.url,s.review_note AS note,f.content AS sheet,
      s.reviewed_at IS NOT NULL AS reviewed,
      (nullif(s.url,'') IS NOT NULL OR (s.attachment_key IS NOT NULL AND s.attachment_name IS NOT NULL)) AS available,
      ARRAY(SELECT id::text FROM review_screenshots WHERE submission_id=s.id ORDER BY position) AS shots
    FROM submissions ref JOIN submissions s ON
      (s.order_id=ref.order_id OR (ref.order_id IS NULL AND s.order_id IS NULL AND s.account_id=ref.account_id))
    LEFT JOIN review_sheets f ON f.submission_id=s.id
    WHERE ref.id=$1 ORDER BY s.created_at DESC,s.id DESC`,[latest]);
  const draft=await first<{content:Sheet}>(sql,`SELECT content FROM review_drafts WHERE submission_id=$1 AND reviewer_id=$2`,[latest,actor]);
  return {versions:rows,draft:draft?.content};
}
