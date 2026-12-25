import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { frameAt, frameTime, lastFrame, clipRate } from "../lib/review-frames.ts";
import { blankSheet, validSheet, nextItem, listFilters } from "../lib/review-sheet.ts";

test("frame positions use a shared time across unequal frame rates", async () => {
  for (const fps of [24,25,30,30000/1001,60]) {
    for (let i=1;i<=615;i++) assert.equal(frameAt(frameTime(i,fps),fps),i);
  }
  assert.equal(lastFrame(20.5,30),615);
  assert.equal(frameAt(frameTime(16,25),30),19);
  assert.equal(frameTime(11,30),1/3);
  assert.equal(await clipRate(new Blob(["broken"])),undefined);
  function box(name,...parts) {
    const data=Buffer.concat([Buffer.alloc(4),Buffer.from(name),...parts]);
    data.writeUInt32BE(data.length);
    return data;
  }
  const mdhd=Buffer.alloc(24),stts=Buffer.alloc(16);
  mdhd.writeUInt32BE(30000,12);
  stts.writeUInt32BE(1,4);
  stts.writeUInt32BE(1001,12);
  const video=()=>new Blob([box("moov",box("trak",box("mdia",box("mdhd",mdhd),
    box("hdlr",Buffer.alloc(8),Buffer.from("vide")),box("minf",box("stbl",box("stts",stts))))))]);
  assert.equal(await clipRate(video()),30000/1001);
  stts.writeUInt32BE(2,4);
  assert.equal(await clipRate(video()),undefined);
});

test("reject inconsistent marks, invalid checks and out-of-bounds drawings",()=>{
  const drawing={x:.2,y:.1,u:.4,v:.3,tool:"圈",pair:true};
  const mark={clip:"对比.mp4",issue:"手臂姿态",text:"调整手腕",time:1/3,frame:11,fps:30,drawing};
  const sheet={...blankSheet,marks:[mark],checks:{0:"仍有问题"},calibrated:{0:12}};
  assert(validSheet(sheet));
  for(const change of [{issue:"?"},{frame:10},{fps:0},{drawing:{...drawing,v:1.2}},{clip:""}]){
    assert(!validSheet({...sheet,marks:[{...mark,...change}]}));
  }
  assert(!validSheet({...sheet,checks:{0:"passed"}}));
  assert(!validSheet({...sheet,calibrated:{0:0}}));
  assert(!validSheet({...sheet,marks:Array(101).fill(mark)}));
});

test("a frozen batch skips held, processed and superseded versions and wraps once",()=>{
  const items=["pending","held","revise","changed","pending","approved"].map((state,i)=>({state,submission:String(i)}));
  assert.equal(nextItem({items},"0").submission,"4");
  assert.equal(nextItem({items},"4").submission,"0");
  items[0].state="held";
  assert.equal(nextItem({items},"4"),undefined);
  assert.equal(listFilters("status=held&page=2&view=deletion&done=reviewed&item=x"),"status=held&page=2");
});

test("review data is isolated by reviewer and version and removed with its submission",async t=>{
  const db=new PGlite();
  t.after(()=>db.close());
  const schema=await readFile(new URL("../lib/schema.sql",import.meta.url),"utf8");
  await db.exec(schema);
  const a=randomUUID(),b=randomUUID(),s=randomUUID(),v=randomUUID(),batch=randomUUID();
  await db.query("INSERT INTO accounts(id,username,password_hash,role) VALUES ($1,'a','-','admin'),($2,'b','-','admin')",[a,b]);
  await db.query("INSERT INTO submissions(id,account_id,url) VALUES ($1,$3,'a.mp4'),($2,$3,'b.mp4')",[s,v,b]);
  await db.query("INSERT INTO review_drafts VALUES ($1,$3,'{}',true),($1,$4,'{}',false),($2,$3,'{}',false)",[s,v,a,b]);
  await db.query("INSERT INTO review_batches VALUES ($1,$2,'',$3)",[batch,a,s]);
  await db.query("INSERT INTO review_batch_items VALUES ($1,1,$2)",[batch,s]);
  await db.query("INSERT INTO review_sheets VALUES ($1,'approved','{}')",[s]);
  await assert.rejects(db.query("INSERT INTO review_sheets VALUES ($1,'revise','{}')",[s]));
  await db.exec(schema);
  await db.query("DELETE FROM submissions WHERE id=$1",[s]);
  assert.deepEqual((await db.query("SELECT submission_id FROM review_drafts")).rows,[{submission_id:v}]);
  assert.equal((await db.query("SELECT * FROM review_batch_items")).rows.length,0);
  assert.equal((await db.query("SELECT * FROM review_sheets")).rows.length,0);
  assert.equal((await db.query("SELECT cursor_id FROM review_batches")).rows[0].cursor_id,null);
});
