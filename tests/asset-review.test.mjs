import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { assetReview } from "../lib/asset-review.ts";

test("historical timeline groups findings per clip and preserves cross-midnight reviews", async t => {
  const db = new PGlite();
  t.after(() => db.close());
  const schema = await readFile(new URL("../lib/schema.sql",import.meta.url),"utf8");
  await db.exec(schema);
  const asset = randomUUID(), url = "/media/" + asset + "/file.mp4";
  await db.query(`INSERT INTO platform_assets(id,attachment_key,name,content_type,size_bytes,purpose)
    VALUES ($1,gen_random_uuid(),'clip.mp4','video/mp4',500,'task')`, [asset]);
  assert.equal(await assetReview(db,url),undefined);
  await db.query("INSERT INTO asset_review_history VALUES ($1,1,'片段 001','2022-12-14 16:58+08')",[asset]);
  await db.query(`INSERT INTO asset_review_rounds VALUES
    ($1,1,'2022-12-14 21:44+08'),($1,2,'2022-12-14 23:25+08'),($1,3,'2022-12-15 01:23+08')`,[asset]);
  for (const [round, position] of [[3,1],[2,2],[1,1],[2,1]]) {
    await db.query(`INSERT INTO asset_review_findings(asset_id,round_no,position,subject,detail,image_jpeg)
      VALUES ($1,$2,$3,'动作','核对帧位',$4)`,[asset,round,position,new Uint8Array([1,2,3])]);
  }
  await db.exec(schema);
  const result = await assetReview(db,url);
  assert.equal(result.claimedAt.toISOString(),"2022-12-14T08:58:00.000Z");
  assert.equal(result.count,4);
  assert.deepEqual(result.rounds.map(r => r.findings.map(f => f.position)),[[1],[1,2],[1]]);
  assert.equal(result.rounds[2].reviewedAt.toISOString(),"2022-12-14T17:23:00.000Z");
  assert.equal("image_jpeg" in result.rounds[0].findings[0],false);
  assert.equal(await assetReview(db,url.replace(asset,randomUUID())),undefined);
  assert.equal((await db.query("SELECT count(*)::int AS n FROM submissions")).rows[0].n,0);
  await db.query("DELETE FROM platform_assets WHERE id=$1",[asset]);
  assert.deepEqual((await db.query("SELECT id FROM asset_review_findings")).rows,[]);
});
