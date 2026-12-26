"use server";

import { refresh } from "next/cache";
import { requireAccount, requireAdmin } from "@/lib/auth";
import { InputError } from "@/lib/input";
import { updateLessonTag } from "@/lib/lesson-tags";
import { db } from "@/lib/db";
import { validMark } from "@/lib/mistakes";
import { topicList } from "@/lib/lesson-catalog";

export async function saveLessonMark(question: number, mark: number, enabled: boolean) {
  const account = await requireAccount(["worker", "admin"]);
  if (!validMark((await topicList(await db())).filter(t=>t.visible), { question, mark }) || typeof enabled !== "boolean") throw new Error("无效的学习标记");
  await (await db()).query(enabled
    ? "INSERT INTO lesson_marks (account_id, question, mark) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING"
    : "DELETE FROM lesson_marks WHERE account_id=$1 AND question=$2 AND mark=$3",
  [account.id, question, mark]);
}

export async function saveLessonTag(name: string, add: number[], remove: number[]) {
  try {
    const admin = await requireAdmin();
    await (await db()).transaction(async tx => {
      await tx.query("SELECT pg_advisory_xact_lock(7623092)");
      const visible = (await topicList(tx)).filter(t => t.visible).map(t => t.n);
      await updateLessonTag(tx, admin.id, new Set(visible), name, add, remove);
    });
  } catch (error) {
    if (error instanceof InputError) return { error: error.message };
    throw error;
  }
  refresh();
  return { error: "" };
}
