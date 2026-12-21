import { queryPage } from "./pagination";
import { db, first } from "./db";
import { uuid } from "./input";

export type Channel = { owner_id: string; username: string; name: string; rate_cents: number; wechat: string; active: boolean; main_link: string; cash_enabled: boolean };
type Totals = { registered: number; approved: number; due_cents: string; paid_cents: string; overdue: number };
export type RecruitingLink = Totals & { id: string; name: string; cost_cap_cents: number | null };
export type Referral = {
  label: string; link_name: string; joined_at: Date; training_status: string | null; rate_cents: number;
  approved_at: Date | null; due_at: Date | null; overdue: boolean; batch_id: string | null; paid_at: Date | null;
};
export type Batch = { id: string; owner_id: string; name: string; wechat: string; handled_by: string; handler: string; paid_at: Date | null;
  reference: string | null; count: number; total_cents: string; earliest_due: Date; overdue: number };
type Unbatched = { owner_id: string; name: string; count: number; total_cents: string; earliest_due: Date; overdue: number;
  open_batch: string | null };

export const referralLabel = (id: string) => "R-" + id.slice(0, 12).replace("-", "").toUpperCase();
export const registrationPath = (id: string) => `/register?ref=${encodeURIComponent(id)}`;
export const learningPath = (id: string) => `/learn/${encodeURIComponent(id)}`;
export const batchLabel = (id: string) => "WX-" + id.slice(0, 12).replace("-", "").toUpperCase();

export async function activeReferral(value: unknown) {
  if (!uuid(value)) return;
  return first<{ name: string }>(await db(), `SELECT c.name FROM recruiting_links l
    JOIN recruiting_channels c USING(owner_id) WHERE l.id=$1 AND c.active`, [value]);
}

export async function workerReferral(accountId: string) {
  return first<{ link_name: string; learning_started_at: Date | null }>(await db(), `SELECT l.name AS link_name,r.learning_started_at FROM recruiting_referrals r
    JOIN recruiting_links l ON l.id=r.link_id WHERE r.account_id=$1`, [accountId]);
}

export async function channels(page: number, item?: string) {
  return queryPage<Channel & {count:number;total_seconds:number}>(await db(), page, `SELECT c.*,a.username,l.id AS main_link,
    (SELECT count(*)::int FROM recruiting_referrals r JOIN recruiting_links k ON k.id=r.link_id WHERE k.owner_id=c.owner_id) AS count,
    (SELECT coalesce(max(ch.seconds_before+ch.seconds),0)::double precision FROM channel_acceptances ch WHERE ch.owner_id=c.owner_id) AS total_seconds
    FROM recruiting_channels c JOIN accounts a ON a.id=c.owner_id
    JOIN recruiting_links l ON l.owner_id=c.owner_id AND l.cost_cap_cents IS NULL
    WHERE ($1::uuid IS NULL OR c.owner_id=$1) ORDER BY c.name,a.username`, [uuid(item) ? item : null]);
}

export async function partnerChannel(owner: string) {
  return first<Omit<Channel,"username" | "main_link">>(await db(), "SELECT * FROM recruiting_channels WHERE owner_id=$1", [owner]);
}

const linkDisplayName = "CASE WHEN l.cost_cap_cents IS NULL AND l.name='主链接' THEN '招募链接' ELSE l.name END";

const linkQuery = `SELECT l.id,${linkDisplayName} AS name,l.cost_cap_cents,count(r.account_id)::int AS registered,
    count(r.approved_at)::int AS approved,
    coalesce(sum(r.rate_cents) FILTER (WHERE r.approved_at IS NOT NULL AND b.paid_at IS NULL),0)::text AS due_cents,
    coalesce(sum(r.rate_cents) FILTER (WHERE b.paid_at IS NOT NULL),0)::text AS paid_cents,
    count(*) FILTER (WHERE r.rate_cents>0 AND r.approved_at+interval '72 hours'<=now() AND b.paid_at IS NULL)::int AS overdue
    FROM recruiting_links l LEFT JOIN ledger_referrals r ON r.link_id=l.id
    LEFT JOIN recruiting_batches b ON b.id=r.batch_id WHERE l.owner_id=$1
    GROUP BY l.id`;

export async function channelLinks(owner: string, page: number) {
  return queryPage<RecruitingLink>(await db(),page,linkQuery+" ORDER BY l.created_at,l.id",[owner]);
}

export async function channelLink(owner: string, id?: string) {
  if (id !== undefined && !uuid(id)) return;
  return first<RecruitingLink>(await db(),linkQuery+(id ? " HAVING l.id=$2" : " HAVING l.cost_cap_cents IS NULL"),
    id ? [owner,id] : [owner]);
}

export async function recruitingTotals(owner: string) {
  return (await first<{registered:number;approved:number;due:number;paid:number;overdue:number}>(await db(),`
    SELECT count(*)::int AS registered,count(r.approved_at)::int AS approved,
      coalesce(sum(r.rate_cents) FILTER (WHERE r.approved_at IS NOT NULL AND b.paid_at IS NULL),0)::double precision AS due,
      coalesce(sum(r.rate_cents) FILTER (WHERE b.paid_at IS NOT NULL),0)::double precision AS paid,
      count(*) FILTER (WHERE r.rate_cents>0 AND r.approved_at+interval '72 hours'<=now() AND b.paid_at IS NULL)::int AS overdue
    FROM ledger_referrals r LEFT JOIN recruiting_batches b ON b.id=r.batch_id WHERE r.owner_id=$1`,[owner]))!;
}


export async function channelReferrals(owner: string, link: string | null, page: number, batch?: string) {
  const { rows, pagination } = await queryPage<Omit<Referral, "label"> & { account_id: string }>(await db(), page, `SELECT r.account_id,
    r.link_name,r.joined_at,t.status AS training_status,r.rate_cents,r.approved_at,
    CASE WHEN r.rate_cents>0 THEN r.approved_at+interval '72 hours' END AS due_at,
    coalesce(r.rate_cents>0 AND r.approved_at+interval '72 hours'<=now() AND b.paid_at IS NULL,false) AS overdue,r.batch_id,b.paid_at
    FROM ledger_referrals r LEFT JOIN training t ON t.account_id=r.account_id
    LEFT JOIN recruiting_batches b ON b.id=r.batch_id
    WHERE r.owner_id=$1 AND ($2::uuid IS NULL OR r.link_id=$2) AND ($3::uuid IS NULL OR r.batch_id=$3)
      AND (NOT $4 OR (r.rate_cents>0 AND r.approved_at IS NOT NULL AND r.batch_id IS NULL))
    ORDER BY r.joined_at DESC,r.account_id`,
    [owner, link, batch && batch !== "unbatched" ? batch : null, batch === "unbatched"]);
  return {
    pagination,
    records: rows.map(({ account_id, ...row }) => ({ ...row, label: referralLabel(account_id) })),
  };
}

export async function channelLedger(page:number, batchesPage:number, owner?:string, batch?:string) {
  const sql = await db();
  const [pending, batches] = await Promise.all([
    queryPage<Unbatched>(sql,page,`SELECT c.owner_id,c.name,count(*)::int AS count,sum(r.rate_cents)::text AS total_cents,
      min(r.approved_at)+interval '72 hours' AS earliest_due,
      count(*) FILTER (WHERE r.approved_at+interval '72 hours'<=now())::int AS overdue,
      (SELECT id FROM recruiting_batches b WHERE b.owner_id=c.owner_id AND b.paid_at IS NULL) AS open_batch
      FROM ledger_channels c JOIN ledger_referrals r USING(owner_id)
      WHERE r.rate_cents>0 AND r.approved_at IS NOT NULL AND r.batch_id IS NULL AND ($1::uuid IS NULL OR c.owner_id=$1)
      GROUP BY c.owner_id ORDER BY earliest_due,c.owner_id`, [uuid(owner) ? owner : null]),
    queryPage<Batch>(sql,batchesPage,`SELECT b.*,c.name,a.username AS handler,count(*)::int AS count,sum(r.rate_cents)::text AS total_cents,
      min(r.approved_at)+interval '72 hours' AS earliest_due,
      count(*) FILTER (WHERE b.paid_at IS NULL AND r.approved_at+interval '72 hours'<=now())::int AS overdue
      FROM recruiting_batches b JOIN ledger_channels c USING(owner_id)
      JOIN accounts a ON a.id=b.handled_by JOIN ledger_referrals r ON r.batch_id=b.id
      WHERE ($1::uuid IS NULL OR b.id=$1) GROUP BY b.id,c.name,a.username ORDER BY b.paid_at IS NOT NULL,b.created_at DESC,b.id`,[uuid(batch) ? batch : null]),
  ]);
  return { pending: pending.rows, batches: batches.rows, pendingPages:pending.pagination, batchPages:batches.pagination };
}
