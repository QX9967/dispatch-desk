import test from "node:test";
import assert from "node:assert/strict";
import { auditDisplay, isDemoTask } from "../lib/demo-records.ts";

test("only imported task numbers carry the demo badge", () => {
  assert.equal(isDemoTask("WM–SIM-012"), true);
  assert.equal(isDemoTask("WM–001234"), false);
  assert.equal(isDemoTask("WM–SIM-0123"), false);
});

test("audit labels are separate from actions and preserve the original review text", () => {
  const opinion = "修改意见（参考 2022 年外部抽审）\n二审  请调整布料模拟效果。";
  for (const [action, raw, note] of [
    ["发布任务", "【模拟】SIM-001 片段", "SIM-001 片段"],
    ["发布任务", "【模拟复用】SIM-036 片段", "同一素材 · SIM-036 片段"],
    ["处理订单审核", "模拟" + opinion, opinion],
    ["处理订单审核", "审核通过", "审核通过"],
    ["暂停接单", "模拟场景，48 小时", "48 小时"],
  ]) {
    const entry = Object.freeze({ username: "SIM_ADMIN", action: "模拟·" + action, note: raw });
    assert.deepEqual(auditDisplay(entry), { demo: true, action, note });
    assert.deepEqual(auditDisplay({ ...entry, username: "admin" }), { demo: false, action: entry.action, note: raw });
  }
});
