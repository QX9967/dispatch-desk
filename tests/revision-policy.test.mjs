import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { applyOrderDecision, lockClaimMember } from "../lib/order-decision.ts";

const schema = await readFile(new URL("../lib/schema.sql", import.meta.url), "utf8");

async function fixture(t) {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(schema);
  const actor = randomUUID(), worker = randomUUID();
  await db.query(`INSERT INTO accounts(id,username,password_hash,role,tier)
    VALUES($1,'admin','-','admin',null),($2,'member','-','worker','basic')`,[actor,worker]);
  const create = async index => {
    const {rows:[row]} = await db.query(`WITH task AS (
      INSERT INTO tasks(title,requirements,capacity,basic_cents,claim_until,due_at)
      VALUES('test','test',1,100,now()+interval '6 hours',now()+interval '18 hours') RETURNING id)
      INSERT INTO orders(task_id,account_id,title,requirements,amount_cents,point_tenths,status,created_at,due_at)
      SELECT task.id,$1,'test','-',0,12,'pending',timestamp '2026-01-01'+$2*interval '1 hour',now()+interval '12 hours'
      FROM task RETURNING id`, [worker,index]);
    return row.id;
  };
  const review = (id,decision="revise") => db.transaction(async tx => {
    await tx.query("UPDATE orders SET status='pending' WHERE id=$1", [id]);
    const {rows:[s]} = await tx.query(`INSERT INTO submissions(order_id,account_id,attachment_key,revision_kind)
      VALUES($1,$2,gen_random_uuid()::text,$3) RETURNING id`, [id,worker,decision==="revise" ? "revise" : null]);
    return applyOrderDecision(tx,id,actor,decision,"test",s.id);
  });
  const strike = async id => {
    await review(id);
    await review(id);
    return review(id);
  };
  const read = async id => (await db.query("SELECT * FROM orders WHERE id=$1",[id])).rows[0];
  const blocked = async () => (await lockClaimMember(db,worker)).blocked_until;
  return {db,worker,create,review,strike,read,blocked};
}

test("warn twice, deduct exactly 10% once and preserve gross rate through approval and schema replay", async t => {
  const {db,create,review,read,blocked} = await fixture(t);
  await create(0); // A returning worker with a zero balance still receives the normal deduction.
  const id = await create(1);
  for (const count of [1,2]) {
    assert.equal(await review(id),undefined);
    const row = await read(id);
    assert.equal(row.revision_count,count);
    assert.equal(row.net_point_hundredths,120);
    assert.equal(row.third_return_at,null);
  }
  assert.equal((await review(id)).deductionHundredths,12);
  const third = await read(id);
  assert.equal(third.net_point_hundredths,108);
  assert.equal(await review(id),undefined);
  await review(id,"approved");
  await db.exec(schema);
  const approved = await read(id);
  assert.equal(approved.point_tenths,12);
  assert.equal(approved.net_point_hundredths,108);
  assert.equal(approved.revision_count,4);
  assert.deepEqual(approved.third_return_at,third.third_return_at);
  assert.equal(await blocked(),null);
});

test("consecutive claims trigger 48 hours even when reviewed out of order, without affecting existing deliveries", async t => {
  const {db,worker,create,review,strike,blocked} = await fixture(t);
  const a = await create(1), b = await create(2), c = await create(3), d = await create(4);
  await strike(c);
  await strike(a);
  assert.equal(await blocked(),null);
  const {blockedUntil} = await strike(b);
  assert.deepEqual(await blocked(),blockedUntil);
  const {rows:[duration]} = await db.query(`SELECT round(extract(epoch FROM (a.claim_blocked_until-o.third_return_at)))::int AS seconds
    FROM accounts a JOIN orders o ON a.id=o.account_id WHERE o.id=$1`,[b]);
  assert.equal(duration.seconds,48*3600);
  await review(b);
  await review(a,"approved");
  await strike(d);
  assert.deepEqual(await blocked(),blockedUntil);
  await db.query("UPDATE accounts SET claim_blocked_until=now()-interval '1 second' WHERE id=$1",[worker]);
  assert.equal(await blocked(),null);
});

test("a task with fewer than three returns breaks a streak", async t => {
  const {create,review,strike,blocked} = await fixture(t);
  await strike(await create(1));
  const gap = await create(2);
  await review(gap);
  await review(gap);
  await review(gap,"approved");
  await strike(await create(3));
  await strike(await create(4));
  assert.equal(await blocked(),null);
  await strike(await create(5));
  assert.ok(await blocked());
});

test("zero-balance first claim freezes for 24 hours once, with no deduction even after approval and thaw", async t => {
  const {db,worker,create,review,read} = await fixture(t);
  const first = await create(1);
  await create(2);
  await db.query("INSERT INTO payouts(account_id,amount_cents) VALUES($1,100)",[worker]);
  for (let i=1;i<=2;i++) {
    await review(first);
    assert.equal((await lockClaimMember(db,worker)).frozen_until,null);
  }
  const result = await review(first);
  const order = await read(first);
  assert.equal(result.deductionHundredths,0);
  assert.equal(order.third_return_at,null);
  assert.equal(order.net_point_hundredths,120);
  assert.equal(+result.frozenUntil - +order.first_freeze_at,24*60*60*1000);
  await review(first);
  await review(first,"approved");
  await db.exec(schema);
  const member = await lockClaimMember(db,worker);
  assert.deepEqual(member.frozen_until,result.frozenUntil);
  assert.equal(member.blocked_until,null);
  await db.query("UPDATE accounts SET frozen_until=now()-interval '1 second' WHERE id=$1",[worker]);
  assert.equal((await lockClaimMember(db,worker)).frozen_until,null);
  assert.equal((await read(first)).net_point_hundredths,120);
});

test("points earned from a later claim before the first claim's third review prevent freezing", async t => {
  const {db,worker,create,review,strike,read} = await fixture(t);
  const first = await create(1);
  const second = await create(2);
  await review(second,"approved");
  await db.query("INSERT INTO payouts(account_id,order_id,amount_cents) VALUES($1,$2,0)",[worker,second]);
  assert.equal((await strike(first)).deductionHundredths,12);
  assert.equal((await read(first)).net_point_hundredths,108);
  assert.equal((await lockClaimMember(db,worker)).frozen_until,null);
});
