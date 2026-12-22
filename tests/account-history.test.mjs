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
