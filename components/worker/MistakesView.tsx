import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { dataDir, db } from "@/lib/db";
import type { Lesson, Mark } from "@/lib/mistakes";
import catalog from "@/lib/mistakes.json";
import { MistakeLibrary } from "./MistakeLibrary";

export async function MistakesView({ accountId }: { accountId?: string }) {
  const marks = accountId ? (await (await db()).query<Mark>(
    "SELECT question, mark FROM lesson_marks WHERE account_id=$1", [accountId])).rows : null;
  const files = new Set(await readdir(join(dataDir, "lessons")).catch(error => {
    if (error.code !== "ENOENT") throw error;
    return [];
  }));
  const lessons = (catalog as Lesson[]).map(item => ({
    ...item, cover: item.cover && files.has(item.cover) ? item.cover : null,
    cases: item.cases.filter(c => files.has(c.video)).map(c => ({
      ...c, shots: c.shots.filter(s => files.has(s.file)),
      revision: c.revision && files.has(c.revision) ? c.revision : undefined,
    })),
  }));
  return <MistakeLibrary key={accountId ?? "guest"} lessons={lessons} initialMarks={marks} />;
}
