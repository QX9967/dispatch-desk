export function isDemoTask(reference: string) {
  return /^(?:WM–)?SIM-\d{3}$/.test(reference);
}

type AuditEntry = { username: string; action: string; note: string | null; import_number?: string | null; code?: string | null };

export function importedReviewNote(note: string | null) {
  return note?.replace(/^(?:模拟)?修改意见（参考 2022 年外部抽审）/, "修改意见（参考外部抽审）") ?? null;
}

// Keep the import's original audit trail intact. Only format its known templates.
export function auditDisplay({ username, action, note, import_number, code }: AuditEntry) {
  if (username !== "SIM_ADMIN" || !/^模拟·(发布任务|处理订单审核|暂停接单)$/.test(action)) {
    return { action, note };
  }
  if (action === "模拟·发布任务") {
    const shared = note?.startsWith("【模拟复用】");
    note = note?.replace(/^【模拟(?:复用)?】/, "") ?? null;
    if (import_number && code && note?.startsWith(import_number + " ")) {
      note = code + note.slice(import_number.length);
    }
    if (shared) note = "同一素材 · " + note;
  } else if (action === "模拟·处理订单审核") {
    note = importedReviewNote(note);
  } else if (note === "模拟场景，48 小时") {
    note = "48 小时";
  }
  return { action: action.slice("模拟·".length), note };
}
