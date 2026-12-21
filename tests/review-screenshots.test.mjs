import test from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import { screenshotIssue } from "../lib/screenshot-rules.ts";

test("screenshots are optional, accept up to nine images and enforce per-image limits", () => {
  const png = { type: "image/png", size: 10 * 1024 * 1024 };
  assert.equal(screenshotIssue([]), "");
  assert.equal(screenshotIssue([...Array(7).fill(png), {...png,type:"image/jpeg"}, {...png,type:"image/webp"}]), "");
  assert.match(screenshotIssue(Array(10).fill(png)), /9 张/);
  assert.match(screenshotIssue([png, {...png, size: png.size + 1}]), /10 MB/);
  assert.match(screenshotIssue([{...png, size: 0}]), /空截图/);
  assert.match(screenshotIssue([{...png, type: "image/svg+xml"}]), /PNG/);
});

test("the database enforces nine unique positions per submission and preserves earlier versions", async t => {
  const db = new PGlite();
  t.after(() => db.close());
  const schema = await readFile(new URL("../lib/schema.sql", import.meta.url), "utf8");
  await db.exec(schema);
  const {rows:[worker]} = await db.query("INSERT INTO accounts(username,password_hash) VALUES('worker','-') RETURNING id");
  const {rows:[first,second]} = await db.query(`INSERT INTO submissions(account_id,url)
    VALUES($1,'one'),($1,'two') RETURNING id`,[worker.id]);
  const add = (id,position) => db.query(`INSERT INTO review_screenshots(submission_id,position,attachment_key,image_type)
    VALUES($1,$2,gen_random_uuid(),'image/png')`,[id,position]);
  for (let n=1;n<=9;n++) await add(first.id,n);
  await assert.rejects(add(first.id,10),{code:"23514"});
  await assert.rejects(add(first.id,0),{code:"23514"});
  await assert.rejects(add(first.id,1),{code:"23505"});
  await add(second.id,1);
  await db.exec(schema);
  const {rows} = await db.query(`SELECT s.url, count(r.id)::int AS images FROM submissions s
    JOIN review_screenshots r ON r.submission_id=s.id GROUP BY s.url ORDER BY s.url`);
  assert.deepEqual(rows,[{url:"one",images:9},{url:"two",images:1}]);
});
