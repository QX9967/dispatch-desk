import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { acceptanceRate } from "../lib/acceptance-rate.ts";

test("initial percentages apply only until a member has final results", async t => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(await readFile(new URL("../lib/schema.sql", import.meta.url), "utf8"));
  const { rows } = await db.query(`SELECT acceptance_ratio(passed,total,initial::smallint) AS acceptance_ratio
    FROM (VALUES (0,0,NULL),(0,0,850),(0,0,987),(0,0,1000),(0,10,850),(8,10,990)) v(passed,total,initial)`);
  assert.deepEqual(rows.map(acceptanceRate), ["暂无样本","85%","98.7%","100%","0%","80%"]);
});
