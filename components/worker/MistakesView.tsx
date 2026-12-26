import { db } from "@/lib/db";
import type { Mark } from "@/lib/mistakes";
import { publicLessons } from "@/lib/lesson-catalog";
import { MistakeLibrary } from "./MistakeLibrary";

export async function MistakesView({ accountId, admin }: { accountId?: string; admin: boolean }) {
  const marks = accountId ? (await (await db()).query<Mark>(
    "SELECT question, mark FROM lesson_marks WHERE account_id=$1", [accountId])).rows : null;
  const lessons = await publicLessons();
  return <MistakeLibrary key={accountId ?? "guest"} lessons={lessons} initialMarks={marks} admin={admin} />;
}
