import { first, type Sql } from "./db.ts";
import { InputError, uuid } from "./input.ts";
import { auditPlatform } from "./audit-write.ts";
import { enqueueNotice } from "./operations-mail.ts";
import { blankSheet } from "./review-sheet.ts";

// The caller holds the job lock. Capture only fields changed by this decision, with
// PostgreSQL precision (including infinity on expired training eligibility).
export async function rememberReview(tx:Sql, submission:string, decision:string, data:FormData) {
  const version=await first<{account_id:string;review_epoch:number}>(tx,
    "SELECT account_id,review_epoch FROM submissions WHERE id=$1 FOR UPDATE",[submission]);
  if (!version||String(version.review_epoch)!==String(data.get("epoch")??"0")) throw new InputError("审核记录已变化，请刷新。");
  await tx.query("SELECT id FROM accounts WHERE id=$1 FOR NO KEY UPDATE",[version.account_id]);
  let draft=blankSheet;
  if(data.get("sheet")) {
    try { draft=JSON.parse(String(data.get("sheet"))); } catch { throw new InputError("标注格式错误"); }
  } else {
    const choice=decision==="revise"||decision==="rejected"?decision:"approved";
    draft={...blankSheet,decision:choice,notes:{[choice]:String(data.get("note")??"")}};
  }
  await tx.query(`INSERT INTO review_reversals(submission_id,decision,previous,draft)
    SELECT s.id,$2,jsonb_build_object(
      'rework',coalesce(o.rework_until,t.rework_until),'count',o.revision_count,
      'resolution',o.resolution,'resolved_at',o.resolved_at,'resolved_by',o.resolved_by,
      'freeze',o.first_freeze_at,'third',o.third_return_at,'blocked',a.claim_blocked_until,'frozen',a.frozen_until,
      'tier',a.tier,'submitted',t.first_submitted_at,'referred',r.approved_at,
      'payout',(SELECT id FROM payouts WHERE account_id=s.account_id AND order_id IS NOT DISTINCT FROM s.order_id)
    ),$3 FROM submissions s JOIN accounts a ON a.id=s.account_id
    LEFT JOIN orders o ON o.id=s.order_id LEFT JOIN training t ON t.account_id=a.id AND s.order_id IS NULL
    LEFT JOIN recruiting_referrals r ON r.account_id=a.id WHERE s.id=$1`,[submission,decision,JSON.stringify(draft)]);
}

const changed=()=>new InputError("已有新提交、复核或其他状态变化，无法撤销。");
const settled=()=>new InputError("已进入结算或有后续积分记录，无法撤销。");

async function rollbackAcceptance(tx:Sql,order:string) {
  const channel=await first<{owner_id:string;seconds_before:string}>(tx,
    "SELECT owner_id,seconds_before FROM channel_acceptances WHERE order_id=$1 FOR UPDATE",[order]);
  if(channel) {
    await tx.query("SELECT owner_id FROM recruiting_channels WHERE owner_id=$1 FOR UPDATE",[channel.owner_id]);
    if(await first(tx,`SELECT 1 FROM channel_acceptances WHERE owner_id=$1 AND seconds_before>$2
      UNION ALL SELECT 1 FROM channel_point_issues WHERE order_id=$3`,[channel.owner_id,channel.seconds_before,order])) throw settled();
    await tx.query("DELETE FROM channel_acceptances WHERE order_id=$1",[order]);
  }
  await tx.query("DELETE FROM ledger_orders WHERE id=$1",[order]);
}

export async function undoReview(tx:Sql,actor:string,id:string,token:string,reason:string) {
  if(!uuid(id)||!uuid(token)||!reason.trim()) throw changed();
  const ref=await first<{account_id:string;order_id:string|null}>(tx,"SELECT account_id,order_id FROM submissions WHERE id=$1",[id]);
  if(!ref) throw changed();
  const {account_id:member,order_id:order}=ref;
  if(order) await tx.query("SELECT id FROM orders WHERE id=$1 FOR UPDATE",[order]);
  await tx.query("SELECT id FROM accounts WHERE id=$1 FOR UPDATE",[member]);
  if(!order) await tx.query("SELECT account_id FROM training WHERE account_id=$1 FOR UPDATE",[member]);
  const row=await first<{decision:string;previous:{payout:string|null};status:string;revision_count:number;review_note:string|null}>(tx,`
    SELECT r.decision,r.previous,coalesce(o.status,t.status) AS status,o.revision_count,s.review_note
    FROM review_reversals r JOIN submissions s ON s.id=r.submission_id
    LEFT JOIN orders o ON o.id=s.order_id LEFT JOIN training t ON t.account_id=s.account_id AND s.order_id IS NULL
    WHERE s.id=$1 AND r.token=$2 AND s.reviewed_by=$3 AND s.reviewed_at IS NOT NULL
    AND (s.order_id IS NULL OR (o.appealed_at IS NULL AND o.resolved_by=$3))
    AND NOT EXISTS(SELECT 1 FROM submissions v WHERE v.account_id=s.account_id AND v.order_id IS NOT DISTINCT FROM s.order_id
      AND (v.created_at,v.id)>(s.created_at,s.id)) FOR UPDATE OF s,r`,[id,token,actor]);
  if(!row) throw changed();
  const approved=["approved","basic","pro"].includes(row.decision);
  if(row.status!==(approved?"approved":row.decision==="rejected"?"rejected":"rework")) throw changed();
  if(await first(tx,"SELECT 1 FROM lesson_cases WHERE submission_id=$1",[id])) throw new InputError("请先从错题管理撤回该轮收录。");
  const third=order&&row.decision==="revise"&&row.revision_count===3;
  if((approved||third)&&await first(tx,`SELECT 1 FROM orders o JOIN submissions s ON s.account_id=o.account_id
    WHERE s.id=$1 AND o.id IS DISTINCT FROM s.order_id AND (o.created_at>=s.reviewed_at OR o.resolved_at>=s.reviewed_at)`,[id])) throw changed();
  if(approved) {
    const payout=await first<{id:string;status:string}>(tx,
      "SELECT id,status FROM payouts WHERE account_id=$1 AND order_id IS NOT DISTINCT FROM $2::uuid FOR UPDATE",[member,order]);
    if(payout?.id!==row.previous.payout && payout) {
      if(payout.status!=="unpaid") throw settled();
      await tx.query("DELETE FROM payouts WHERE id=$1",[payout.id]);
    }
    if(order) {
      if(row.previous.payout||!payout) throw settled();
      await rollbackAcceptance(tx,order);
    } else {
      const referral=await first<{batch_id:string|null}>(tx,"SELECT batch_id FROM recruiting_referrals WHERE account_id=$1 FOR UPDATE",[member]);
      if(referral?.batch_id) throw settled();
      await tx.query(`UPDATE recruiting_referrals SET approved_at=(r.previous->>'referred')::timestamptz
        FROM review_reversals r WHERE r.submission_id=$1 AND account_id=$2 AND batch_id IS NULL`,[id,member]);
      if(!await first(tx,`UPDATE accounts SET tier=r.previous->>'tier' FROM review_reversals r
        WHERE r.submission_id=$1 AND accounts.id=$2 AND tier=r.decision RETURNING accounts.id`,[id,member])) throw changed();
    }
  }
  if(order) {
    if(third) await tx.query(`UPDATE accounts SET frozen_until=(r.previous->>'frozen')::timestamptz,
      claim_blocked_until=(r.previous->>'blocked')::timestamptz FROM review_reversals r
      WHERE r.submission_id=$1 AND accounts.id=$2`,[id,member]);
    await tx.query(`UPDATE orders SET status='pending',revision_kind=NULL,resolution=r.previous->>'resolution',
      resolved_at=(r.previous->>'resolved_at')::timestamptz,resolved_by=(r.previous->>'resolved_by')::uuid,
      rework_until=(r.previous->>'rework')::timestamptz,revision_count=(r.previous->>'count')::int,
      first_freeze_at=(r.previous->>'freeze')::timestamptz,third_return_at=(r.previous->>'third')::timestamptz
      FROM review_reversals r WHERE r.submission_id=$1 AND orders.id=$2`,[id,order]);
  } else {
    await tx.query(`UPDATE training SET status='pending',first_submitted_at=(r.previous->>'submitted')::timestamptz,
      rework_until=(r.previous->>'rework')::timestamptz FROM review_reversals r WHERE r.submission_id=$1 AND account_id=$2`,[id,member]);
  }
  await tx.query(`INSERT INTO review_drafts(submission_id,reviewer_id,content)
    SELECT submission_id,$2,draft FROM review_reversals WHERE submission_id=$1
    ON CONFLICT(submission_id,reviewer_id) DO UPDATE SET content=excluded.content,deferred=false`,[id,actor]);
  await tx.query(`WITH removed AS (DELETE FROM review_screenshots WHERE submission_id=$1 RETURNING attachment_key)
    INSERT INTO pending_file_deletions SELECT attachment_key FROM removed ON CONFLICT DO NOTHING`,[id]);
  await tx.query("DELETE FROM review_sheets WHERE submission_id=$1",[id]);
  await tx.query("DELETE FROM review_reversals WHERE submission_id=$1",[id]);
  await tx.query(`UPDATE submissions SET review_note=NULL,reviewed_by=NULL,reviewed_at=NULL,revision_kind=NULL,
    training_decision=NULL,training_scores=NULL,review_epoch=review_epoch+1 WHERE id=$1`,[id]);
  await auditPlatform(tx,actor,"撤销审核结论",id,[row.decision,reason,row.review_note].filter(Boolean).join(" · "));
  await enqueueNotice(tx,{kind:order?"delivery":"training",targetId:order??member,submissionId:id});
  return "/admin/review/"+(order??member)+"?source="+(order?"delivery":"training")+"&done=reopened";
}
