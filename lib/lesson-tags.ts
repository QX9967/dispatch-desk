import { auditPlatform } from "./audit-write.ts";
import type { Sql } from "./db";
import { InputError } from "./input.ts";
import { lessonCode, tagName, topics } from "./mistakes.ts";

// Apply only the changed links, leaving other administrators' selections intact.
export async function updateLessonTag(tx: Sql, actor: string, visible: Set<number>, name: string, add: number[], remove: number[]) {
  const tag = typeof name === "string" ? tagName(name) : "";
  if (!tag || tag.length > 16 || /[\p{Cc}\p{Cf}]/u.test(tag)) throw new InputError("请输入 1 至 16 个字的标签。");
  if (["全部", ...topics].includes(tag)) throw new InputError("标签不能与已有分类同名。");
  if (!Array.isArray(add) || !Array.isArray(remove)) throw new InputError("请选择问题。");
  const changed = [...add, ...remove];
  if (!changed.length || new Set(changed).size !== changed.length || changed.some(n => !visible.has(n))) {
    throw new InputError("问题列表已变化，请刷新后重试。");
  }
  if (add.length) await tx.query(
    "INSERT INTO lesson_tags(n,tag) SELECT unnest($1::int[]),$2 ON CONFLICT DO NOTHING", [add, tag]);
  if (remove.length) await tx.query("DELETE FROM lesson_tags WHERE n=ANY($1::int[]) AND tag=$2", [remove, tag]);
  const note = [...add.map(n => "+" + lessonCode(n)), ...remove.map(n => "-" + lessonCode(n))].join(" ");
  await auditPlatform(tx, actor, "调整常见错误标签", tag, note);
}
