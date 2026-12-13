import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { missingCourseRequirements } from "../lib/course-content.ts";
import { matchesNumber, numberKey } from "../lib/number-search.ts";

test("course publication needs every practice resource", () => {
  const course = { tutorial: "test", tutorial_url: "/t", practice_url: "/zip", model_url: "/model", rubric_url: "/pdf" };
  assert.deepEqual(missingCourseRequirements(course), []);
  for (const field of Object.keys(course)) {
    assert.equal(missingCourseRequirements({ ...course, [field]: "  " }).length, 1, field);
  }
});

test("task and claim numbers accept copy/paste, case and dash variants", () => {
  for (const q of [" wm-012345 ", "WM–012345", "012345", "ab12cd34"]) {
    assert.ok(matchesNumber(numberKey(q), "WM–012345", "AB12CD34-9999"));
  }
  assert.ok(!matchesNumber("9999", "WM–012345", "AB12CD34-9999"));
});

const acceptance = async (db,username,initial) => {
  const orders = [];
  let seconds = initial;
  // Two consecutive acceptances at 998 seconds cross the 1,000-second boundary.
  for (const end of [498, 505, 998, 1015, 1023, 1999, 2002, 2999, 3502, 4500, 5500, 6001, 6011]) {
    const duration = end - seconds;
    const { rows: [order] } = await db.query(`WITH task AS (
        INSERT INTO tasks(title,capacity,requirements,claim_until,due_at,duration_seconds,eligible_tiers,settlement_mode,material_url,preview_url)
        VALUES ('跨档'||$1::text,1,'test',now()+interval '1 day',now()+interval '2 days',$2,ARRAY['basic'],'points','/test','/test')
        RETURNING id,title,due_at)
      INSERT INTO orders(task_id,account_id,title,requirements,amount_cents,due_at,status,duration_seconds,point_tenths)
      SELECT task.id,a.id,task.title,'test',0,task.due_at,'pending',$2,10*$2 FROM task JOIN accounts a ON a.username=$3 RETURNING id`, [String(end),duration,username]);
    await db.query("UPDATE orders SET status='approved',resolved_at=now() WHERE id=$1",[order.id]);
    await db.query("INSERT INTO payouts(account_id,order_id,amount_cents) SELECT account_id,id,0 FROM orders WHERE id=$1",[order.id]);
    orders.push(order.id);
    seconds=end;
  }
  return orders;
};

test("channel segments and one-time awards survive tied timestamps and schema replay", async t => {
  const db = new PGlite();
  t.after(() => db.close());
  const schema = await readFile(new URL("../lib/schema.sql", import.meta.url), "utf8");
  await db.exec(schema);
  await db.exec(`
    INSERT INTO accounts(username,password_hash,role) VALUES ('channel','unused','partner'),('member','unused','worker');
    INSERT INTO recruiting_channels(owner_id,name,rate_cents,wechat,cash_enabled)
      SELECT id,'test',0,'',false FROM accounts WHERE username='channel';
    INSERT INTO recruiting_links(owner_id,name) SELECT owner_id,'test' FROM recruiting_channels;
    INSERT INTO recruiting_referrals(account_id,link_id,rate_cents)
      SELECT a.id,l.id,0 FROM accounts a CROSS JOIN recruiting_links l WHERE a.username='member';
  `);
  const ids = await acceptance(db, 'member', 0);
  await db.exec("UPDATE channel_acceptances SET accepted_at = TIMESTAMPTZ '2026-01-01 00:00+08'");
  const snapshot = async () => (await db.query(`
    SELECT order_id,milestone,point_tenths FROM channel_point_entries
    ORDER BY seconds_before,milestone`)).rows;
  const lines = await snapshot();
  assert.deepEqual(lines.filter(x => x.milestone).map(x => [x.order_id,x.milestone,x.point_tenths]), [
    [ids[1],500,1000], [ids[3],1000,3000], [ids[6],2000,5000],
  ]);
  const base = lines.filter(x => !x.milestone).map(x => x.point_tenths);
  assert.deepEqual(base.slice(3,5), [49,24]);
  assert.equal(base.at(-1),50);
  assert.equal(base.reduce((sum,n) => sum+n,0),23055);
  await db.exec(schema);
  assert.deepEqual(await snapshot(),lines);
  const {rows} = await db.query("SELECT count(*)::int AS n FROM payouts WHERE amount_cents > 0");
  assert.equal(rows[0].n,0);
});
