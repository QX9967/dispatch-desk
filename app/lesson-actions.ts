"use server";

import { requireAccount } from "@/lib/auth";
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
