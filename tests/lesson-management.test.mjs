import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { applyOrderDecision } from "../lib/order-decision.ts";
import { rememberReview, undoReview } from "../lib/review-reversal.ts";
import { blankSheet, validSheet } from "../lib/review-sheet.ts";

const schema=await readFile(new URL("../lib/schema.sql",import.meta.url),"utf8");
async function fixture(t) {
  const db=new PGlite();
  t.after(()=>db.close());
  await db.exec(schema);
  const admin=randomUUID(),member=randomUUID(),order=randomUUID(),submission=randomUUID();
  await db.query("INSERT INTO accounts(id,username,password_hash,role) VALUES ($1,'tester','-','admin'),($2,'worker','-','worker')",[admin,member]);
  await db.query(`WITH t AS (INSERT INTO tasks(title,requirements,capacity,basic_cents,claim_until,due_at)
    VALUES('sample','-',1,10,now()+interval '6 hours',now()+interval '12 hours') RETURNING id)
    INSERT INTO orders(id,task_id,account_id,title,requirements,amount_cents,point_tenths,status,due_at)
    SELECT $1,t.id,$2,'sample','-',0,12,'pending',now()+interval '12 hours' FROM t`,[order,member]);
  await db.query("INSERT INTO submissions(id,order_id,account_id,url) VALUES($1,$2,$3,'https://example.com')",[submission,order,member]);
  const one=async sql=>(await db.query(sql)).rows[0];
  async function decide(decision) {
    const data=new FormData();
    data.set("note","旧意见");
    await db.transaction(async tx=>{
      await rememberReview(tx,submission,decision,data);
      await tx.query("UPDATE submissions SET reviewed_at=now(),reviewed_by=$1,review_note='旧意见'",[admin]);
      await applyOrderDecision(tx,order,admin,decision,"旧意见",submission);
      if(decision==="approved")await tx.query("INSERT INTO payouts(account_id,order_id,amount_cents) VALUES ($1,$2,0)",[member,order]);
    });
    const {token}=await one("SELECT token FROM review_reversals");
    return (actor=admin)=>db.transaction(tx=>undoReview(tx,actor,submission,token,"复核画面"));
  }
  return {db,one,decide,submission};
}

test("undo restores the prior clock, third-return penalties and private draft, with a single-use token",async t=>{
  const {db,one,decide,submission}=await fixture(t);
  await db.exec("UPDATE orders SET revision_count=2,rework_until=now()+interval '31 minutes'");
  const prior=await one("SELECT rework_until FROM orders");
  const undo=await decide("revise");
  assert((await one("SELECT first_freeze_at FROM orders")).first_freeze_at);
  await assert.rejects(undo(randomUUID()),/状态变化/);
  await undo();
  assert.deepEqual(await one("SELECT revision_count,status,first_freeze_at,rework_until FROM orders"),
    {...prior,revision_count:2,status:"pending",first_freeze_at:null});
  assert.equal((await one("SELECT content FROM review_drafts")).content.notes.revise,"旧意见");
  assert.equal((await one("SELECT action FROM platform_audit")).action,"撤销审核结论");
  await assert.rejects(undo(),/状态变化/);
  await assert.rejects(rememberReview(db,submission,"approved",new FormData()),/刷新/);
});

test("a claimed payout and a newer version prevent reversal, leaving settlement intact",async t=>{
  const {db,one,decide}=await fixture(t);
  const undo=await decide("approved");
  await db.exec("UPDATE payouts SET status='processing'");
  await assert.rejects(undo(),/结算/);
  assert.equal((await one("SELECT status FROM orders")).status,"approved");
  await db.exec(`UPDATE payouts SET status='unpaid';
    INSERT INTO submissions(order_id,account_id,url,created_at) SELECT order_id,account_id,url,now()+interval '2 minutes' FROM submissions`);
  await assert.rejects(undo(),/新提交/);
  assert(await one("SELECT id FROM ledger_orders"));
  await db.exec("DELETE FROM submissions WHERE reviewed_at IS NULL");
  await undo();
  assert.equal(await one("SELECT id FROM payouts"),undefined);
  assert.equal(await one("SELECT id FROM ledger_orders"),undefined);
});

test("case drafts are private, unique per submission and topic, and release copied files on withdrawal",async t=>{
  const {db,one,decide,submission}=await fixture(t);
  const undo=await decide("revise");
  const video=randomUUID(),image=randomUUID();
  const add=()=>db.query(`INSERT INTO lesson_cases(n,submission_id,hint,stage,images,video_key)
    VALUES(34,$1,'肘部','首交',ARRAY[$2::uuid],$3)`,[submission,image,video]);
  await add();
  assert.equal((await one("SELECT published FROM lesson_cases")).published,false);
  await assert.rejects(add(),/duplicate/);
  await assert.rejects(undo(),/撤回/);
  await db.exec("DELETE FROM lesson_cases");
  assert.equal((await one("SELECT count(*)::int AS n FROM pending_file_deletions")).n,2);
  await undo();
});

test("review categories added through the catalog require a server-side match",()=>{
  const sheet={...blankSheet,marks:[{issue:"新题",text:"",clip:"compare.mp4",fps:30,time:0,frame:1}]};
  assert(!validSheet(sheet));
  assert(validSheet(sheet,["新题"]));
});

test("tags support multiple public questions without affecting other tags, private topics or marks", async t => {
  const { updateLessonTag } = await import("../lib/lesson-tags.ts");
  const { matchesLesson } = await import("../lib/mistakes.ts");
  const { db, one } = await fixture(t);
  const { id } = await one("SELECT id FROM accounts WHERE role='admin'");
  const save = (tag, add, remove = []) => db.transaction(tx =>
    updateLessonTag(tx, id, new Set([34, 77]), tag, add, remove));
  await db.query("INSERT INTO lesson_marks VALUES ($1,34,-1)", [id]);
  await save("  高频   问题 ", [34, 77]);
  await save("高频 问题", [34]);
  await save("专题", [34]);
  await save("高频 问题", [], [34]);
  for (const invalid of ["人物", "全部", " ", "a".repeat(17)]) await assert.rejects(save(invalid, [34]));
  await assert.rejects(save("专题", [77, 110]));
  await assert.rejects(save("专题", [34], [34]));
  const rows = (await db.query("SELECT * FROM lesson_tags ORDER BY n")).rows;
  assert.deepEqual(rows, [{ n: 34, tag: "专题" }, { n: 77, tag: "高频 问题" }]);
  assert(matchesLesson({ n: 34, tags: ["专题"], steps: [], check: [], cases: [] }, "专题 Q034"));
  assert.equal((await one("SELECT mark FROM lesson_marks")).mark, -1);
  assert.equal((await one("SELECT action FROM platform_audit")).action, "调整常见错误标签");
});
