import { db, first, type Sql } from "./db";
import type { CourseContent } from "./course-content";

export type CourseVersion = { version: number; content: CourseContent; note: string; published_at: Date; publisher: string | null };
export type CourseDraft = { revision: string; content: CourseContent; edited_at: Date; editor: string };

export async function liveCourse(sql?: Sql) {
  return first<CourseVersion>(sql ?? await db(),
    "SELECT v.*,a.username AS publisher FROM course_versions v LEFT JOIN accounts a ON a.id=v.published_by ORDER BY v.version DESC LIMIT 1");
}

export async function courseDraft(sql?: Sql) {
  return first<CourseDraft>(sql ?? await db(), `SELECT d.*,a.username AS editor FROM course_draft d
    JOIN accounts a ON a.id=d.edited_by WHERE d.id=1`);
}

export async function courseVersions(page: number) {
  const { rows } = await (await db()).query<CourseVersion>(`SELECT v.*,a.username AS publisher FROM course_versions v
    LEFT JOIN accounts a ON a.id=v.published_by ORDER BY v.version DESC LIMIT 41 OFFSET $1`, [(page-1)*40]);
  return { rows: rows.slice(0,40), more: rows.length > 40 };
}

export async function courseVersion(version: number) {
  return first<CourseVersion>(await db(), `SELECT v.*,a.username AS publisher
    FROM course_versions v LEFT JOIN accounts a ON a.id=v.published_by WHERE version=$1`, [version]);
}
