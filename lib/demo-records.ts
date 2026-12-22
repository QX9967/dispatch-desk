export function isDemoTask(code: string) {
  return /^WM–SIM-\d{3}$/.test(code);
}

type AuditEntry = { username: string; action: string; note: string | null };

// Keep the import's original audit trail intact. Only format its known templates.
export function auditDisplay({ username, action, note }: AuditEntry) {
  if (username !== "SIM_ADMIN" || !/^模拟·(发布任务|处理订单审核|暂停接单)$/.test(action)) {
    return { demo: false, action, note };
  }
  if (action === "模拟·发布任务") {
    note = note?.replace(/^【模拟】/, "").replace(/^【模拟复用】/, "同一素材 · ") ?? null;
  } else if (action === "模拟·处理订单审核") {
    note = note?.replace(/^模拟(?=修改意见（参考 2022 年外部抽审）)/, "") ?? null;
  } else if (note === "模拟场景，48 小时") {
    note = "48 小时";
  }
  return { demo: true, action: action.slice("模拟·".length), note };
}
