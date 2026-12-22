import type { Sql } from "./db";

type Finding = { id: string; position: number; subject: string; detail: string };
type ReviewRound = { round: number; reviewedAt: Date; findings: Finding[] };
type HistoryRow = Finding & {
  work: string; source_number: number; claimed_at: Date; round_no: number; reviewed_at: Date;
};

export async function assetReview(sql: Sql, previewUrl: string) {
  // Do not fetch image data with the page. Only the authenticated image route needs it.
  const { rows } = await sql.query<HistoryRow>(`
    SELECT h.work,h.source_number,h.claimed_at,r.round_no,r.reviewed_at,f.id,f.position,f.subject,f.detail
    FROM asset_review_history h
    JOIN asset_review_rounds r USING (asset_id)
    JOIN asset_review_findings f USING (asset_id,round_no)
    WHERE '/media/' || h.asset_id || '/file.mp4' = $1
    ORDER BY r.round_no,f.position`, [previewUrl]);
  if (!rows.length) return;
  const rounds: ReviewRound[] = [];
  for (const row of rows) {
    let round = rounds.at(-1);
    if (round?.round !== row.round_no) {
      round = { round: row.round_no, reviewedAt: row.reviewed_at, findings: [] };
      rounds.push(round);
    }
    const { id, position, subject, detail } = row;
    round.findings.push({ id, position, subject, detail });
  }
  const { work, source_number, claimed_at } = rows[0];
  return { work, sourceNumber: source_number, claimedAt: claimed_at, rounds, count: rows.length };
}
