import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { permanentlyDelete } from "../lib/permanent-deletion.ts";

test("migration preserves audit identity after account deletion and defaults experience to zero", async t => {
  const db = new PGlite();
  t.after(() => db.close());
  const schema = await readFile(new URL("../lib/schema.sql", import.meta.url), "utf8");
  await db.exec(schema.split("ALTER TABLE accounts ADD COLUMN IF NOT EXISTS experience_adjustment")[0]);
  await db.exec(`
    INSERT INTO accounts(username,password_hash) VALUES ('former','x'),('active','x');
    INSERT INTO platform_audit(actor_id,action,target) SELECT id,'change','self' FROM accounts WHERE username='former';
  `);
  await db.exec(schema);
  const { rows: [actor] } = await db.query("SELECT actor_id FROM platform_audit");
  await db.transaction(tx => permanentlyDelete(tx, "worker", [actor.actor_id]));
  await db.exec(schema);
  assert.deepEqual((await db.query("SELECT username,experience_adjustment FROM accounts")).rows,
    [{ username:"active", experience_adjustment:0 }]);
  assert.deepEqual((await db.query("SELECT username FROM platform_audit JOIN ledger_members ON actor_id=ledger_members.id")).rows,
    [{ username:"former" }]);
});

test("retiring display names keeps customer and channel names separate from login accounts", async t => {
  const db = new PGlite();
  t.after(() => db.close());
  const schema = await readFile(new URL("../lib/schema.sql", import.meta.url), "utf8");
  await db.exec(schema);
  await db.exec(`
    ALTER TABLE accounts DROP COLUMN customer_name;
    ALTER TABLE accounts ADD COLUMN display_name text;
    INSERT INTO accounts(username,password_hash,role,display_name) VALUES
      ('buyer','x','customer','委托公司'),('member','x','worker','旧昵称'),('partner','x','partner','旧别名');
    INSERT INTO recruiting_channels(owner_id,name,rate_cents,wechat)
      SELECT id,'渠道团队',0,'' FROM accounts WHERE role='partner';
    INSERT INTO training(account_id,status) SELECT id,'approved' FROM accounts WHERE role='worker';
  `);
  await db.exec(schema);
  await db.exec(schema);
  const { rows } = await db.query(`SELECT username,customer_name,c.name AS channel,t.status
    FROM accounts a LEFT JOIN recruiting_channels c ON c.owner_id=a.id
    LEFT JOIN training t ON t.account_id=a.id ORDER BY username`);
  assert.deepEqual(rows, [
    { username:"buyer", customer_name:"委托公司", channel:null, status:null },
    { username:"member", customer_name:null, channel:null, status:"approved" },
    { username:"partner", customer_name:null, channel:"渠道团队", status:null },
  ]);
  await assert.rejects(db.query("SELECT display_name FROM accounts"), { code:"42703" });
  await assert.rejects(db.query("UPDATE accounts SET customer_name='alias' WHERE role='worker'"), { code:"23514" });
});
