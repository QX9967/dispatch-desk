import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { enqueueNotice, finishNotices, recipients, scheduleUnclaimed } from "../lib/operations-mail.ts";
import { compose, deliverOne, mailSettings } from "../scripts/operations-mail.mjs";

const to = "one@example.com; two@example.com，One@example.com";
const settings = mailSettings({
  SMTP_HOST: "smtp.example.com", SMTP_USER: "test@example.com",
  SMTP_PASS: "fake-password", APP_PUBLIC_URL: "https://example.com",
});

test("private delivery, UTF-8 subjects and restricted admin links", () => {
  assert.equal(settings.transport.secure, true);
  assert.equal(settings.transport.port, 465);
  assert.deepEqual(recipients(to), ["one@example.com","two@example.com"]);
  const target = randomUUID();
  for (const kind of ["delivery","training","materials","appeal","support","feedback"]) {
    const message = compose({kind, id: randomUUID(), target_id: target, created_at: new Date(), recipient: "one@example.com"}, settings);
    assert.match(message.subject, /【数渡】/);
    assert.ok(message.text.includes("https://example.com/admin"));
    assert.ok(message.text.includes(target));
    assert.equal(message.to, "one@example.com");
    assert.ok(!JSON.stringify(message).includes("fake-password"));
  }
});

test("send only committed events, deduplicate, retry one recipient and allow resubmission", async t => {
  const db = new PGlite();
  t.after(() => db.close());
  const schema = await readFile(new URL("../lib/schema.sql",import.meta.url),"utf8");
  await db.exec(schema);
  await db.exec(schema);
  const notice = { kind: "delivery", submissionId: randomUUID(), targetId: randomUUID() };
  const pending = async () => (await db.query("SELECT * FROM operations_mail WHERE sent_at IS NULL")).rows;
  await assert.rejects(db.transaction(async tx => {
    await enqueueNotice(tx, notice, to);
    throw new Error("rollback");
  }), /rollback/);
  await enqueueNotice(db, notice, "");
  assert.equal((await pending()).length,0);
  await enqueueNotice(db, notice, to);
  await enqueueNotice(db, notice, to);
  assert.equal((await pending()).length,2);
  const sent = [];
  let reject = true;
  const smtp = { async sendMail(mail) {
    if (mail.to === "two@example.com" && reject) throw Object.assign(new Error("private"),{code:"ETIMEDOUT"});
    sent.push(mail.to);
    return { accepted: [mail.to] };
  }};
  const drain = async () => {
    for (let i=0; i<6; i++) if (!await deliverOne(db, smtp, settings)) return;
    assert.fail("unexpected resend");
  };
  await drain();
  assert.deepEqual(sent, ["one@example.com"]);
  assert.equal((await pending())[0].last_error,"ETIMEDOUT");
  reject = false;
  await db.exec("UPDATE operations_mail SET next_attempt_at=now()");
  await drain();
  assert.deepEqual(sent, ["one@example.com","two@example.com"]);
  await enqueueNotice(db, {...notice, submissionId: randomUUID()}, to);
  await drain();
  assert.equal(sent.length,4);
  await enqueueNotice(db, {kind: "appeal",targetId: notice.targetId}, to);
  await finishNotices(db, notice.targetId, "delivery", "appeal");
  await drain();
  assert.equal(sent.length,4);
  assert.equal((await pending()).length,0);
});

test("unclaimed reminders wait for the deadline and skip drafts, paused and claimed tasks", async t => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(await readFile(new URL("../lib/schema.sql",import.meta.url),"utf8"));
  const {rows:[task]} = await db.query(`INSERT INTO tasks(title,requirements,capacity,claim_until,due_at,basic_cents,is_draft)
    VALUES('task','-',1,now()+interval '6 hours',now()+interval '18 hours',100,true) RETURNING *`);
  const schedule = () => scheduleUnclaimed(db,task.id,to);
  const count = async () => (await db.query("SELECT count(*)::int AS n FROM operations_mail WHERE sent_at IS NULL")).rows[0].n;
  const sent = [];
  const smtp = {async sendMail(mail) {sent.push(mail); return {accepted:[mail.to]};}};
  await schedule();
  assert.equal(await count(),0);
  await db.exec("UPDATE tasks SET is_draft=false");
  await schedule();
  await schedule();
  assert.equal(await count(),2);
  assert.equal(await deliverOne(db,smtp,settings),false);
  await db.exec("UPDATE tasks SET active=false");
  await schedule();
  assert.equal(await count(),0);
  await db.exec("UPDATE tasks SET active=true");
  await schedule();
  await db.exec("UPDATE tasks SET claim_until=now()-interval '1 minute'; UPDATE operations_mail SET next_attempt_at=now()");
  assert.equal(await deliverOne(db,smtp,settings),true);
  assert.equal(sent.length,1);
  assert.ok(sent[0].text.includes("/admin?view=tasks&item="+task.id));
  assert.ok(sent[0].subject.includes(task.display_number));
  await db.exec(`INSERT INTO accounts(username,password_hash) VALUES ('worker','-');
    INSERT INTO orders(task_id,account_id,title,requirements,amount_cents,due_at)
    SELECT t.id,a.id,t.title,t.requirements,100,t.due_at FROM tasks t CROSS JOIN accounts a`);
  await deliverOne(db,smtp,settings);
  assert.equal(sent.length,1);
  assert.equal(await count(),0);
});
