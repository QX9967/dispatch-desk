import test from "node:test";
import assert from "node:assert/strict";
import { auditDisplay, importedReviewNote, isDemoTask } from "../lib/demo-records.ts";

test("only imported task numbers use the shared archive review layout", () => {
  assert.equal(isDemoTask("SIM-012"), true);
  assert.equal(isDemoTask("WM–SIM-012"), true);
  assert.equal(isDemoTask("WM–001234"), false);
  assert.equal(isDemoTask("WM–SIM-0123"), false);
});

test("publication audit uses the assigned number only for the matching source reference", () => {
  const row = Object.freeze({ username: "SIM_ADMIN", action: "模拟·发布任务", note: "【模拟复用】SIM-036 片段 SIM-036",
    import_number: "SIM-036", code: "WM–10000037" });
  assert.equal(auditDisplay(row).note, "同一素材 · WM–10000037 片段 SIM-036");
  assert.equal(auditDisplay({ ...row, import_number: "SIM-035" }).note, "同一素材 · SIM-036 片段 SIM-036");
  assert.equal(row.note, "【模拟复用】SIM-036 片段 SIM-036");
});

test("audit display formats known import templates and preserves review text", () => {
  const opinion = "修改意见（参考 2022 年外部抽审）\n二审  请调整布料模拟效果。";
  for (const [action, raw, note] of [
    ["发布任务", "【模拟】SIM-001 片段", "SIM-001 片段"],
    ["发布任务", "【模拟复用】SIM-036 片段", "同一素材 · SIM-036 片段"],
    ["处理订单审核", "模拟" + opinion, "修改意见（参考外部抽审）\n二审  请调整布料模拟效果。"],
    ["处理订单审核", "审核通过", "审核通过"],
    ["暂停接单", "模拟场景，48 小时", "48 小时"],
  ]) {
    const entry = Object.freeze({ username: "SIM_ADMIN", action: "模拟·" + action, note: raw });
    assert.deepEqual(auditDisplay(entry), { action, note });
    assert.deepEqual(auditDisplay({ ...entry, username: "admin" }), { action: entry.action, note: raw });
  }
});

test("only the reference header loses its year, never the review body", () => {
  const body = "\n初审  对照第 2022 帧。";
  assert.equal(importedReviewNote("修改意见（参考 2022 年外部抽审）" + body), "修改意见（参考外部抽审）" + body);
  assert.equal(importedReviewNote(body), body);
  assert.equal(importedReviewNote(null), null);
});
