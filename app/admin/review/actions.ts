"use server";

import { redirect } from "next/navigation";
import { topicList } from "@/lib/lesson-catalog";
import { requireAdmin } from "@/lib/auth";
import { db, first } from "@/lib/db";
import { undoReview } from "@/lib/review-reversal";
import { run, type Result } from "@/lib/action-result";
import { uuid, field, id } from "@/lib/input";
import { batchCandidates } from "@/lib/admin-review";
import { activeBatch, advanceBatch } from "@/lib/review-session";
import { batchLink, listFilters, validSheet, type Sheet } from "@/lib/review-sheet";

export async function startBatch(raw:string,selected:string[],replace:string|null) {
  const actor=await requireAdmin();
  if (!Array.isArray(selected)||!selected.every(uuid)) return "选择无效";
  const filters=listFilters(raw);
  const ids=await batchCandidates(actor.id,Object.fromEntries(new URLSearchParams(filters)),selected);
  if (!ids.length || (selected.length && ids.length!==selected.length)) return "所选版本已变化，请刷新总表。";
  const sql=await db();
  const batch=await sql.transaction(async tx=>{
    await tx.query("SELECT id FROM accounts WHERE id=$1 FOR UPDATE",[actor.id]);
    if (uuid(replace)) await tx.query("DELETE FROM review_batches WHERE reviewer_id=$1 AND id=$2",[actor.id,replace]);
    const row=await first<{id:string}>(tx,`INSERT INTO review_batches(reviewer_id,filters,cursor_id)
      VALUES ($1,$2,$3) ON CONFLICT DO NOTHING RETURNING id`,[actor.id,filters,ids[0]]);
    if (!row) return;
    await tx.query(`INSERT INTO review_batch_items(batch_id,submission_id,position)
      SELECT $1,sid,ord FROM unnest($2::uuid[]) WITH ORDINALITY AS list(sid,ord)`,[row.id,ids]);
    if (new URLSearchParams(filters).get("status")==="held") {
      await tx.query("UPDATE review_drafts SET deferred=false WHERE reviewer_id=$1 AND submission_id=ANY($2::uuid[])",[actor.id,ids]);
    }
    return activeBatch(tx,actor.id);
  });
  if (!batch) return "已有其他批次，请刷新后继续。";
  redirect(batchLink(batch,batch.items.find(i=>i.state==="pending")));
}

export async function endBatch(id:string) {
  const actor=await requireAdmin();
  if (!uuid(id)) return;
  const row=await first<{filters:string}>(await db(),"DELETE FROM review_batches WHERE id=$1 AND reviewer_id=$2 RETURNING filters",[id,actor.id]);
  redirect("/admin?view=review&"+(row?.filters??""));
}

export async function saveReviewDraft(submission:string,sheet:Sheet,epoch:number,hold=false,batch?:string,raw="") {
  const actor=await requireAdmin();
  if (!uuid(submission)||!validSheet(sheet,(await topicList(await db())).map(t=>t.short))) return "请检查意见和标注，每次最多记录 100 处问题。";
  const sql=await db();
  const saved=await sql.transaction(async tx=>{
    const row=await first(tx,`SELECT s.id FROM submissions s
      LEFT JOIN orders o ON o.id=s.order_id
      LEFT JOIN training t ON t.account_id=s.account_id AND s.order_id IS NULL
      WHERE s.id=$1 AND s.review_epoch=$2 AND s.reviewed_at IS NULL AND coalesce(o.status,t.status)='pending'
        AND NOT EXISTS (SELECT 1 FROM submissions newer WHERE
          (newer.order_id=s.order_id OR (s.order_id IS NULL AND newer.order_id IS NULL AND newer.account_id=s.account_id))
          AND (newer.created_at,newer.id)>(s.created_at,s.id)) FOR UPDATE OF s`,[submission,epoch]);
    if (!row) return false;
    await tx.query(`INSERT INTO review_drafts(submission_id,reviewer_id,content,deferred) VALUES ($1,$2,$3,$4)
      ON CONFLICT(submission_id,reviewer_id) DO UPDATE SET content=excluded.content,
      deferred=review_drafts.deferred OR excluded.deferred`,[submission,actor.id,JSON.stringify(sheet),hold]);
    return true;
  });
  if (!saved) return "该版本已处理，请刷新后查看。";
  if (hold) redirect(uuid(batch) ? await advanceBatch(sql,actor.id,batch,submission) : "/admin?view=review&"+listFilters(raw));
  return "";
}

export async function rememberBatch(batch:string,submission:string) {
  const actor=await requireAdmin();
  if (!uuid(batch)||!uuid(submission)) return;
  await (await db()).query(`UPDATE review_batches SET cursor_id=$1 WHERE id=$2 AND reviewer_id=$3
    AND EXISTS (SELECT 1 FROM review_batch_items WHERE batch_id=$2 AND submission_id=$1)`,[submission,batch,actor.id]);
}

export async function reverseDecision(_:Result,data:FormData) {
  return run(async()=>{
    const actor=await requireAdmin();
    const reason=field(data,"reason","撤销原因",300);
    return (await db()).transaction(tx=>undoReview(tx,actor.id,id(data),String(data.get("token")),reason));
  });
}
