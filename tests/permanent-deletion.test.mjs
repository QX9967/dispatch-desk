import test from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import { deletionCandidates, permanentlyDelete, DeletionConflict } from "../lib/permanent-deletion.ts";

const schema = await readFile(new URL("../lib/schema.sql",import.meta.url),"utf8");
const fixture = `
  INSERT INTO accounts(username,password_hash,role) VALUES ('admin','x','admin'),('buyer','x','customer'),('member','x','worker'),('channel','x','partner');
  INSERT INTO recruiting_channels(owner_id,name,rate_cents,wechat) SELECT id,'channel',120,'test' FROM accounts WHERE role='partner';
  INSERT INTO recruiting_links(owner_id,name) SELECT owner_id,'link' FROM recruiting_channels;
  INSERT INTO recruiting_referrals(account_id,link_id,rate_cents,approved_at) SELECT a.id,l.id,120,now() FROM accounts a CROSS JOIN recruiting_links l WHERE role='worker';
  INSERT INTO customer_orders(customer_id,title) SELECT id,'job' FROM accounts WHERE role='customer';
  INSERT INTO tasks(customer_order_id,title,requirements,capacity,claim_until,due_at,duration_seconds,eligible_tiers,settlement_mode,material_url,preview_url)
    SELECT id,'demo','abc',2,now()+interval '1 day',now()+interval '2 days',10,ARRAY['basic'],'points','/test','/test' FROM customer_orders;
  INSERT INTO orders(task_id,account_id,title,requirements,amount_cents,due_at,status,duration_seconds,point_tenths)
    SELECT t.id,a.id,t.title,'abc',0,t.due_at,'pending',10,100 FROM tasks t CROSS JOIN accounts a WHERE role='worker';
  INSERT INTO submissions(account_id,order_id,attachment_key) SELECT account_id,id,gen_random_uuid()::text FROM orders;
  INSERT INTO review_screenshots(submission_id,position,attachment_key,image_type) SELECT id,1,gen_random_uuid(),'image/png' FROM submissions;
  UPDATE orders SET status='approved',resolved_at=now();
  INSERT INTO payouts(account_id,order_id,amount_cents) SELECT account_id,id,0 FROM orders;
  INSERT INTO payouts(account_id,amount_cents,status,reference) SELECT id,100,'paid','receipt' FROM accounts WHERE role='worker';
  INSERT INTO channel_point_issues(order_id,milestone,issued_by,reference) SELECT o.id,0,a.id,'channel-receipt' FROM orders o CROSS JOIN accounts a WHERE a.role='admin';
`;

test("account batches protect admins, reject stale selections and delete overlapping data once", async t => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(schema);
  await db.exec(fixture);
  const { rows } = await db.query("SELECT id,username FROM accounts");
  const { admin, buyer, member, channel } = Object.fromEntries(rows.map(row => [row.username,row.id]));
  const remove = ids => db.transaction(tx => permanentlyDelete(tx,"accounts",ids));
  await assert.rejects(remove([member,admin]),DeletionConflict);
  await assert.rejects(remove([member,member]),DeletionConflict);
  await assert.rejects(remove([member,"00000000-0000-0000-0000-000000000000"]),DeletionConflict);
  assert.deepEqual(await remove([member,channel,buyer]), { clients:1, tasks:1, orders:1, submissions:1 });
  assert.deepEqual((await db.query("SELECT id FROM accounts")).rows,[{id:admin}]);
  assert.equal((await db.query("SELECT * FROM pending_file_deletions")).rows.length,2);
  assert.equal((await db.query("SELECT * FROM payouts")).rows.length,2);
  assert.equal((await db.query("SELECT * FROM channel_point_issues")).rows.length,1);
});

for (const migrate of [false,true]) test('deletion retains financial records and removes operations '+(migrate?'after migration':'on new installs'),async t=>{
  const db=new PGlite();
  t.after(()=>db.close());
  await db.exec(migrate?schema.split("-- Settlement references")[0]:schema);
  await db.exec(fixture);
  await db.exec(schema);
  const count=async table=>(await db.query('SELECT count(*)::int AS n FROM '+table)).rows[0].n;
  const one=async kind=>(await deletionCandidates(db,kind,'',1)).rows[0].id;
  const del=async (kind,ids)=>db.transaction(tx=>permanentlyDelete(tx,kind,ids));
  const [worker,partner,customer,order,task]=await Promise.all(['worker','partner','customer','customer-order','task'].map(one));
  const admin=(await db.query("SELECT id FROM accounts WHERE role='admin'")).rows[0].id;
  await assert.rejects(del('worker',[worker,admin]),DeletionConflict);
  assert.equal(await count('accounts'),4);
  await db.exec('UPDATE tasks SET active=false,deleted_at=now()');
  await assert.rejects(db.exec("UPDATE tasks SET active=true"),{code:"23514"});
  await db.exec("UPDATE tasks SET deleted_at=NULL");
  assert.equal(await count("tasks WHERE active"),0);
  if (migrate) {
    await del("customer",[customer]);
    for(const table of ['customer_orders','tasks','orders','submissions','review_screenshots']) assert.equal(await count(table),0);
    await del('partner',[partner]);
    assert.equal(await one('worker'),worker);
    await del('worker',[worker]);
  } else {
    await del("worker",[worker]);
    assert.equal(await count("orders"),0);
    assert.equal(await count("tasks"),1);
    await del("partner",[partner]);
    await del("task",[task]);
    await del("customer-order",[order]);
    await del("customer",[customer]);
  }
  await db.exec(schema);
  assert.equal(await count('accounts'),1);
  assert.equal(await count('pending_file_deletions'),2);
  for (const table of ['orders','submissions','review_screenshots','tasks','customer_orders','recruiting_channels','recruiting_links','recruiting_referrals']) assert.equal(await count(table),0,table);
  assert.equal(await count('ledger_referrals WHERE rate_cents=120'),1);
  assert.equal(await count("payouts WHERE reference='receipt'"),1);
  assert.equal(await count("payouts p JOIN ledger_orders o ON o.id=p.order_id JOIN ledger_members a ON a.id=p.account_id WHERE p.status='unpaid' AND o.net_point_hundredths=1000"),1);
  assert.equal(await count("channel_point_entries e JOIN ledger_channels c USING(owner_id) JOIN ledger_orders o ON o.id=e.order_id WHERE e.issued_at IS NOT NULL AND e.point_tenths=10"),1);
});
