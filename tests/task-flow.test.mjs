import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { ZipWriter, Uint8ArrayWriter, TextReader } from "@zip.js/zip.js";
import { archiveIssue } from "../lib/delivery-archive.ts";
import { videoDurationMs, taskSeconds, durationLabel } from "../lib/task-video.ts";
import { applyOrderDecision, isOrderDecision } from "../lib/order-decision.ts";

const schema = await readFile(new URL("../lib/schema.sql",import.meta.url),"utf8");

function box(name, ...content) {
  const bytes = Buffer.concat([Buffer.alloc(4),Buffer.from(name),...content]);
  bytes.writeUInt32BE(bytes.length);
  return bytes;
}

test("read both versions of the movie clock, preserve milliseconds, reject audio and invalid durations", async () => {
  function movie(version, ticks, handler = "vide") {
    const clock = Buffer.alloc(32);
    clock[0] = version;
    clock.writeUInt32BE(1000, version ? 20 : 12);
    if (version) clock.writeBigUInt64BE(BigInt(ticks),24);
    else clock.writeUInt32BE(ticks,16);
    const track = box("trak",box("mdia",box("hdlr",Buffer.alloc(8),Buffer.from(handler))));
    return new Blob([box("ftyp",Buffer.from("isom")),box("mdat"),box("moov",box("mvhd",clock),track)]);
  }
  assert.equal(await videoDurationMs(movie(0,15000)),15000);
  assert.equal(await videoDurationMs(movie(1,15001)),15001);
  assert.equal(taskSeconds(15001),15);
  assert.equal(taskSeconds(15500),16);
  assert.equal(taskSeconds(300),1);
  assert.equal(durationLabel(15001),"15.001 秒 · 按 15 秒计分");
  await assert.rejects(videoDurationMs(movie(0,15000,"soun")));
  await assert.rejects(videoDurationMs(movie(1,0)));
  await assert.rejects(videoDurationMs(movie(0,1000001)), /1000/);
  await assert.rejects(videoDurationMs(new Blob(["broken"])));
});

test("delivery requires a genuine archive with a project and three nonempty video entries", async () => {
  async function pack(names) {
    const writer = new ZipWriter(new Uint8ArrayWriter(),{useWebWorkers:false});
    for (const name of names) await writer.add(name,new TextReader(name.startsWith("empty") ? "" : "data"));
    return new File([await writer.close()],"delivery.ZIP");
  }
  const videos = ["作业/原片.MP4","作业/白模.mov","作业/对比.mp4"];
  assert.equal(await archiveIssue(await pack([...videos,"作业/工程.BLEND","__MACOSX/._原片.mp4"])),null);
  assert.match(await archiveIssue(await pack(videos)),/blend/);
  assert.match(await archiveIssue(await pack(["file.blend",...videos.slice(1),"__MACOSX/._other.mp4","empty.mp4"])),/4 个文件/);
  for (const name of ["bad.zip","bad.rar","file.blend"]) assert.ok(await archiveIssue(new File(["bad"],name)));
});

test("generated numbers skip existing numbers, review pauses across multiple returns", async t => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(schema);
  await db.exec(`INSERT INTO tasks(title,requirements,capacity,claim_until,due_at,display_number,basic_cents)
    VALUES ('old','-',1,now()+interval '1 hour',now()+interval '2 hours','10000001',100)`);
  const {rows:[task]} = await db.query(`INSERT INTO tasks(title,requirements,capacity,claim_until,due_at,settlement_mode,
    duration_seconds,eligible_tiers,material_url,preview_url) VALUES ('video','-',2,now()+interval '6 hours',
    now()+interval '18 hours','points',15,ARRAY['basic'],'zip','mp4') RETURNING *`);
  assert.equal(task.display_number,'10000002');
  assert.equal(task.claim_hours,6);
  assert.equal(task.delivery_hours,12);
  await db.exec(schema);
  assert.equal((await db.query("SELECT capacity FROM tasks WHERE id=$1",[task.id])).rows[0].capacity,2);
  const actor=randomUUID(), worker=randomUUID(), order=randomUUID();
  await db.query(`INSERT INTO accounts(id,username,password_hash,role) VALUES ($1,'admin','-','admin'),($2,'worker','-','worker')`,[actor,worker]);
  await db.query(`INSERT INTO orders(id,task_id,account_id,title,requirements,status,amount_cents,point_tenths,created_at,due_at)
    VALUES($1,$2,$3,'-','-','pending',0,150,now()-interval '1 day',now()-interval '12 hours')`,[order,task.id,worker]);
  const returnAfter = async (hours,expected) => {
    const { rows:[version] } = await db.query(`INSERT INTO submissions(order_id,account_id,attachment_key,created_at)
      SELECT id,account_id,gen_random_uuid()::text,coalesce(resolved_at,created_at)+$2*interval '1 hour'
      FROM orders WHERE id=$1 RETURNING id`,[order,hours]);
    await applyOrderDecision(db,order,actor,"revise","修改",version.id);
    const {rows:[row]} = await db.query(`SELECT status,extract(epoch FROM rework_until-resolved_at)::int AS seconds FROM orders WHERE id=$1`,[order]);
    assert.equal(row.status,"rework");
    assert.equal(row.seconds,expected);
  };
  assert.equal(isOrderDecision("redo"),false);
  await returnAfter(2,36000);
  await db.exec("UPDATE orders SET status='pending',resolved_at=resolved_at-interval '1 day',rework_until=rework_until-interval '1 day'");
  await returnAfter(1.5,30600);
});
