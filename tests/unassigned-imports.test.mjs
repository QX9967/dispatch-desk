import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

test("detach only completed imports and keep reviewed versions tied to the same source", async t => {
  const db = new PGlite();
  t.after(() => db.close());
  const schema = await readFile(new URL("../lib/schema.sql", import.meta.url), "utf8");
  await db.exec(schema.split("-- Completed imports")[0]);
  await db.exec(`
    INSERT INTO accounts(username,password_hash) VALUES ('archive','unused');
    INSERT INTO tasks(title,requirements,basic_cents,capacity,claim_until,due_at)
      VALUES ('clip','test',10,1,now(),now()+interval '1 day');
    INSERT INTO orders(task_id,account_id,title,requirements,amount_cents,due_at)
      SELECT t.id,a.id,t.title,t.requirements,10,t.due_at FROM tasks t CROSS JOIN accounts a;
    INSERT INTO submissions(account_id,order_id,url) SELECT account_id,id,'/video' FROM orders;
  `);
  await db.exec(schema);
  const detach = "UPDATE orders SET import_member_id=account_id,account_id=NULL";
  const version = "UPDATE submissions SET import_member_id=account_id,account_id=NULL";
  await assert.rejects(db.exec(detach), { code: "23514" });
  await db.exec("UPDATE orders SET status='approved',resolved_at=now()");
  await assert.rejects(db.exec("UPDATE orders SET account_id=NULL"), { code: "23514" });
  await db.exec(detach);
  await assert.rejects(db.exec(version), { code: "23514" });
  await db.exec("UPDATE submissions SET reviewed_at=now()");
  await assert.rejects(db.exec("UPDATE submissions SET import_member_id=gen_random_uuid(),account_id=NULL"), { code: "23503" });
  await db.exec(version);
  await assert.rejects(db.exec("UPDATE submissions SET order_id=NULL"), { code: "23514" });
  await db.exec("DELETE FROM accounts WHERE username='archive'");
  await db.exec(schema);
  await db.exec(`
    INSERT INTO accounts(username,password_hash) VALUES ('verified','unused');
    UPDATE orders SET linked_member_id=(SELECT id FROM accounts WHERE username='verified');
  `);
  assert.equal((await db.query("SELECT * FROM orders WHERE linked_member_id IS NOT NULL AND account_id IS NULL")).rows.length,1);
  assert.equal((await db.query("SELECT * FROM payouts")).rows.length,0);
  await db.exec("DELETE FROM accounts WHERE username='verified'");
  assert.equal((await db.query("SELECT * FROM orders WHERE linked_member_id IS NULL")).rows.length,1);
  const { rows } = await db.query(`SELECT s.url FROM orders o JOIN submissions s ON s.order_id=o.id
    WHERE o.account_id IS NULL AND s.account_id IS NULL AND o.import_member_id=s.import_member_id`);
  assert.deepEqual(rows, [{ url: "/video" }]);
});
