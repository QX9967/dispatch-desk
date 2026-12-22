import assert from "node:assert/strict";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { rowNumber, pageNumber, queryHistory, queryPage } from "../lib/pagination.ts";

test("invalid page parameters start at page one", () => {
  for (const value of [undefined, ["5"], "-1", "0", "1.2", "3e3", "99999999999"]) {
    assert.equal(pageNumber(value), 1);
  }
  assert.equal(pageNumber("23"),23);
});

test("number newest-first pages from the filtered total, keeping older rows stable", () => {
  assert.equal(rowNumber(0,{page:1,size:20,total:55}),55);
  assert.equal(rowNumber(19,{page:1,size:20,total:55}),36);
  assert.equal(rowNumber(0,{page:2,size:20,total:55}),35);
  assert.equal(rowNumber(1,{page:2,size:20,total:56}),35);
  assert.equal(rowNumber(14,{page:3,size:20,total:55}),1);
  assert.equal(rowNumber(0,{page:3,size:12,total:25}),1);
});

test("static lists and oldest-first queues count up across pages", () => {
  assert.equal(rowNumber(0),1);
  assert.equal(rowNumber(3),4);
  assert.equal(rowNumber(0,{page:2,size:20,total:55},true),21);
});

test("SQL pages filter before counting, keep tied rows distinct and clamp stale links", async t => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(`CREATE TABLE events AS SELECT id,id%2 AS owner,now() AS stamp FROM generate_series(1,92) id`);
  const query = "SELECT id,stamp FROM events WHERE owner=$1 ORDER BY stamp DESC,id DESC";
  const all = [];
  for (const page of [1,2,3]) {
    const {rows,pagination} = await queryPage(db,page,query,[0]);
    assert.deepEqual(pagination,{total:46,page,size:20,pages:3});
    assert.equal(rows.length,page === 3 ? 6 : 20);
    all.push(...rows.map(row=>row.id));
  }
  assert.deepEqual(all,Array.from({length:46},(_,i)=>92-i*2));
  const empty = await queryPage(db,2,query,[2]);
  assert.deepEqual(empty,{rows:[],pagination:{total:0,page:1,size:20,pages:1}});
  const history = await queryHistory(db,999,query,[0]);
  assert.equal(history.pagination.page,3);
  assert.equal(history.latest.id,92);
  assert.equal(history.firstVersion,6);
  assert.equal(rowNumber(0,history.pagination),history.firstVersion);
  assert.equal(rowNumber(5,history.pagination),1);
  assert.equal(history.rows[0].id,12);
  assert.ok(history.latest.stamp instanceof Date);
  assert.equal((await queryPage(db,2,query,[0],12)).rows.length,12);
});
