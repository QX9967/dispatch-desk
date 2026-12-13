import { db, first } from "./db";
import { levels } from "./workbench";

export type PlatformPerson = { id: string; username: string; display_name: string | null; tier: string | null; team_id: string | null; team: string; registered: Date;
  training_status: string; experience: number; passed: number; final_seconds: number; first_approved: Date | null };

const personQuery = `SELECT a.id,a.username,a.display_name,a.tier,a.created_at AS registered,c.owner_id AS team_id,coalesce(c.name,'直属成员') AS team,
  coalesce(t.status,CASE WHEN r.learning_started_at IS NOT NULL THEN 'learning' ELSE 'new' END) AS training_status,
  r.approved_at AS first_approved,s.passed,s.final_seconds,s.passed-s.penalty AS experience
  FROM accounts a LEFT JOIN recruiting_referrals r ON r.account_id=a.id LEFT JOIN recruiting_links l ON l.id=r.link_id
  LEFT JOIN recruiting_channels c ON c.owner_id=l.owner_id LEFT JOIN training t ON t.account_id=a.id
  CROSS JOIN LATERAL (
    SELECT coalesce(sum(duration_seconds) FILTER (WHERE status='approved'),0)::double precision AS passed,
    coalesce(sum(duration_seconds) FILTER (WHERE status IN ('approved','rejected')),0)::double precision AS final_seconds,
    coalesce(sum(duration_seconds) FILTER (WHERE status='expired'),0)::double precision AS penalty
    FROM orders WHERE account_id=a.id
  ) s WHERE a.role='worker'`;

export async function platformMembers(args: { q:string; team:string; level:string; rate:string; from:string|null; to:string|null }, page: number) {
  const index = /^\d$/.test(args.level) ? Number(args.level) : -1;
  const lower = index > 0 ? levels[index]?.min ?? null : null;
  const upper = index >= 0 ? levels[index+1]?.min ?? null : null;
  const result = await (await db()).query<PlatformPerson>(`SELECT * FROM (${personQuery}) p
    WHERE ($1='' OR ($1='direct' AND team_id IS NULL) OR $1=team_id::text)
      AND ($2::int IS NULL OR experience >= $2) AND ($3::int IS NULL OR experience < $3)
      AND CASE $4 WHEN 'full' THEN passed=final_seconds AND final_seconds>0 WHEN 'low' THEN passed<final_seconds
        WHEN 'none' THEN final_seconds=0 ELSE true END
      AND ($5::timestamptz IS NULL OR registered >= $5) AND ($6::timestamptz IS NULL OR registered < $6 + interval '1 minute')
      AND ($7='' OR position(lower($7) IN lower(username))>0 OR position(lower($7) IN lower(display_name))>0)
    ORDER BY registered DESC,id LIMIT 41 OFFSET $8`,[args.team,lower,upper,args.rate,args.from,args.to,args.q,(page-1)*40]);
  return { rows:result.rows.slice(0,40), more:result.rows.length>40 };
}

export async function platformMember(id: string) {
  return first<PlatformPerson>(await db(), `${personQuery} AND a.id=$1`, [id]);
}

export type PlatformTeam = { owner_id: string; name: string; active: boolean; username: string; count: number; total_seconds: number };
export async function platformTeams(owner?: string) {
  return (await (await db()).query<PlatformTeam>(`
    SELECT c.owner_id,c.name,c.active,a.username,
      (SELECT count(*)::int FROM recruiting_referrals r JOIN recruiting_links l ON l.id=r.link_id WHERE l.owner_id=c.owner_id) AS count,
      coalesce((SELECT max(ch.seconds_before+ch.seconds) FROM channel_acceptances ch WHERE ch.owner_id=c.owner_id),0)::double precision AS total_seconds
    FROM recruiting_channels c JOIN accounts a ON a.id=c.owner_id WHERE ($1::uuid IS NULL OR c.owner_id=$1)
    ORDER BY c.name,c.owner_id`,[owner??null])).rows;
}

export function personRate(row: PlatformPerson) {
  return row.final_seconds ? new Intl.NumberFormat("zh-CN",{style:"percent",maximumFractionDigits:1}).format(row.passed / row.final_seconds) : "暂无样本";
}
