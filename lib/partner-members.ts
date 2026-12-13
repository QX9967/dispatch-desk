import { taskCodeSql } from "./records";
import { db, first } from "./db";
import { uuid } from "./input";
import { referralsPageSize } from "./recruiting";
import { levels } from "./workbench";

export const trainingStates = {
  new: "待学习",
  learning: "学习中",
  pending: "待审核",
  rework: "待重做或修改",
  approved: "已通过",
} as const;
export type TrainingState = keyof typeof trainingStates;
export const memberStages = { training: "待学员提交", review: "待平台审核", first: "已通过待首单", active: "近 7 天有交付" } as const;
const needsSubmission = "training_status IN ('new','learning','rework')";
export const rateFilters = { full: "100%", high: "80% 至不足 100%", low: "低于 80%", none: "暂无样本" } as const;
export const memberDateFields = { registered: "注册时间", approved: "培训通过时间", accepted: "最近正式验收" } as const;

export type QueryArgs = Record<string, string | string[] | undefined>;

export const queryValue = (value: QueryArgs[string]) => typeof value === "string" ? value : "";

export function queryWindow(args: QueryArgs) {
  const parse = (raw: QueryArgs[string]) => {
    const value = queryValue(raw).replace("T", " ");
    if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(value)) return "";
    const date = new Date(value.replace(" ", "T") + ":00+08:00");
    return Number.isNaN(+date) || new Date(+date + 28_800_000).toISOString().slice(0, 16).replace("T", " ") !== value ? "" : value;
  };
  const from = parse(args.from);
  const to = parse(args.to);
  return {
    from, to,
    fromAt: from ? from.replace(" ", "T") + ":00+08:00" : null,
    toAt: to ? to.replace(" ", "T") + ":00+08:00" : null,
    reversed: Boolean(from && to && from > to),
  };
}

export function queryPath(path: string, query: QueryArgs) {
  const args = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) if (typeof value === "string" && value) args.set(key, value);
  return args.size ? path + "?" + args : path;
}

export function memberFilters(args: QueryArgs) {
  const q = queryValue(args.q).trim().slice(0, 60);
  const status = queryValue(args.status);
  const stage = queryValue(args.stage);
  const rate = queryValue(args.rate);
  const level = queryValue(args.level);
  const firstOrder = queryValue(args.first);
  const date = queryValue(args.date);
  const window = queryWindow(args);
  return {
    q,
    status: Object.hasOwn(trainingStates, status) ? status : "",
    stage: Object.hasOwn(memberStages, stage) ? stage : "",
    rate: Object.hasOwn(rateFilters, rate) ? rate : "",
    level: /^[0-5]$/.test(level) ? level : "",
    first: ["yes", "no"].includes(firstOrder) ? firstOrder : "",
    date: Object.hasOwn(memberDateFields, date) ? date : "registered",
    window,
  };
}

export type ChannelMember = {
  id: string; username: string; display_name: string | null; enabled: boolean; link_name: string; joined_at: Date; learning_started_at: Date | null;
  approved_at: Date | null; training_status: TrainingState; submitted_at: Date | null; reviewed_at: Date | null;
  accepted_at: Date | null; first_accepted_at: Date | null; has_recent_delivery: boolean;
  passed_seconds: number; final_seconds: number; experience: number; commission_tenths: number;
};

const referrals = `SELECT a.id, a.username, a.display_name, a.enabled, l.name AS link_name, a.created_at AS joined_at,
    r.learning_started_at, r.approved_at, coalesce(t.status, CASE WHEN r.learning_started_at IS NULL THEN 'new' ELSE 'learning' END) AS training_status
  FROM recruiting_referrals r JOIN recruiting_links l ON l.id=r.link_id
  JOIN accounts a ON a.id=r.account_id LEFT JOIN training t ON t.account_id=a.id
  WHERE l.owner_id=$1`;

const members = `WITH referrals AS (${referrals} AND ($2::uuid IS NULL OR a.id=$2)), members AS (
  SELECT r.*, submission.submitted_at, submission.reviewed_at, activity.has_recent_delivery,
    summary.passed_seconds, summary.final_seconds, summary.passed_seconds-summary.penalty AS experience,
    summary.accepted_at, summary.first_accepted_at, contribution.commission_tenths
  FROM referrals r
  CROSS JOIN LATERAL (
    SELECT coalesce(sum(o.duration_seconds) FILTER (WHERE o.status='approved'),0)::double precision AS passed_seconds,
      coalesce(sum(o.duration_seconds) FILTER (WHERE o.status IN ('approved','rejected')),0)::double precision AS final_seconds,
      coalesce(sum(o.duration_seconds) FILTER (WHERE o.status='expired'),0)::double precision AS penalty,
      max(coalesce(o.resolved_at,o.created_at)) FILTER (WHERE o.status IN ('approved','rejected') AND o.duration_seconds>0) AS accepted_at,
      min(coalesce(o.resolved_at,o.created_at)) FILTER (WHERE o.status='approved') AS first_accepted_at
    FROM orders o WHERE o.account_id=r.id
  ) summary
  CROSS JOIN LATERAL (
    SELECT max(created_at) AS submitted_at, max(reviewed_at) AS reviewed_at
    FROM submissions WHERE account_id=r.id AND order_id IS NULL
  ) submission
  CROSS JOIN LATERAL (
    SELECT EXISTS (SELECT 1 FROM submissions WHERE account_id=r.id AND order_id IS NOT NULL
      AND created_at>=now()-interval '7 days') AS has_recent_delivery
  ) activity
  CROSS JOIN LATERAL (
    SELECT coalesce(sum(s.seconds*s.rate_tenths),0)::double precision AS commission_tenths
    FROM orders o JOIN channel_point_segments s ON s.order_id=o.id WHERE o.account_id=r.id
  ) contribution
)`;

const memberSearch = `position(lower($3::text) IN lower(username || ' ' || coalesce(display_name,'') || ' R-' || replace(left(id::text,12),'-',''))) > 0 OR $3=''`;

export async function partnerMembers(owner: string, args: QueryArgs, page: number) {
  const f = memberFilters(args);
  const minimums = [null, ...levels.slice(1).map(level => level.min), null];
  const level = f.level ? Number(f.level) : null;
  const result = f.window.reversed ? { rows: [] } : await (await db()).query<ChannelMember>(`${members}
    SELECT * FROM members WHERE (${memberSearch}) AND ($4='' OR training_status=$4)
    AND CASE $5 WHEN 'training' THEN ${needsSubmission} WHEN 'review' THEN training_status='pending'
      WHEN 'first' THEN training_status='approved' AND first_accepted_at IS NULL WHEN 'active' THEN has_recent_delivery ELSE true END
    AND CASE $6 WHEN 'yes' THEN first_accepted_at IS NOT NULL WHEN 'no' THEN first_accepted_at IS NULL ELSE true END
    AND CASE $7 WHEN 'full' THEN final_seconds>0 AND passed_seconds=final_seconds
      WHEN 'high' THEN passed_seconds<final_seconds AND passed_seconds*100>=final_seconds*80
      WHEN 'low' THEN passed_seconds*100<final_seconds*80 WHEN 'none' THEN final_seconds=0 ELSE true END
    AND ($8::int IS NULL OR experience >= $8) AND ($9::int IS NULL OR experience < $9)
    AND ($10::timestamptz IS NULL OR CASE $12 WHEN 'approved' THEN approved_at WHEN 'accepted' THEN accepted_at ELSE joined_at END >= $10)
    AND ($11::timestamptz IS NULL OR CASE $12 WHEN 'approved' THEN approved_at WHEN 'accepted' THEN accepted_at ELSE joined_at END < $11+interval '1 minute')
    ORDER BY joined_at DESC, id LIMIT $13 OFFSET $14`,
  [owner, null, f.q, f.status, f.stage, f.first, f.rate, level === null ? null : minimums[level],
    level === null ? null : minimums[level + 1], f.window.fromAt, f.window.toAt, f.date, referralsPageSize + 1, (page - 1) * referralsPageSize]);
  return { rows: result.rows.slice(0, referralsPageSize), more: result.rows.length > referralsPageSize, filters: f };
}

export async function partnerTraining(owner: string, args: QueryArgs, page: number) {
  const { q, status } = memberFilters(args);
  const sql = await db();
  const [totals, result] = await Promise.all([
    sql.query<{ training_status: TrainingState; count: number }>(
      `SELECT training_status,count(*)::int AS count FROM (${referrals}) r GROUP BY training_status`, [owner]),
    sql.query<Pick<ChannelMember, "id" | "username" | "display_name" | "training_status" | "submitted_at" | "reviewed_at">>(`
      SELECT r.id,r.username,r.display_name,r.training_status,submission.submitted_at,submission.reviewed_at FROM (${referrals}) r
      CROSS JOIN LATERAL (
        SELECT max(created_at) AS submitted_at, max(reviewed_at) AS reviewed_at
        FROM submissions WHERE account_id=r.id AND order_id IS NULL
      ) submission
      WHERE (${memberSearch}) AND ($2='' OR training_status=$2)
      ORDER BY joined_at DESC,id LIMIT $4 OFFSET $5`, [owner, status, q, referralsPageSize + 1, (page - 1) * referralsPageSize]),
  ]);
  return { totals: new Map(totals.rows.map(row => [row.training_status, row.count])),
    rows: result.rows.slice(0, referralsPageSize), more: result.rows.length > referralsPageSize, q, status };
}

export async function partnerMember(owner: string, member: string) {
  if (!uuid(member)) return;
  return first<ChannelMember>(await db(), `${members} SELECT * FROM members`, [owner, member]);
}

type MemberOrder = { code: string; id: string; title: string; status: string; seconds: number; date: Date; has_commission: boolean };
type MemberVersion = { id: string; created_at: Date; reviewed_at: Date | null; review_note: string | null; training_scores: number[] | null; training_decision: string | null };

export async function memberOrders(member: ChannelMember, page: number) {
  const result = await (await db()).query<MemberOrder>(`SELECT o.id,${taskCodeSql} AS code,o.title,o.status,o.duration_seconds AS seconds,
    coalesce(o.resolved_at,o.created_at) AS date,a.order_id IS NOT NULL AS has_commission
    FROM orders o JOIN tasks t ON t.id=o.task_id LEFT JOIN channel_acceptances a ON a.order_id=o.id
    WHERE o.account_id=$1 AND o.duration_seconds>0 AND o.status IN ('approved','rejected')
    ORDER BY date DESC,o.id LIMIT $2 OFFSET $3`, [member.id, referralsPageSize + 1, (page - 1) * referralsPageSize]);
  return { rows: result.rows.slice(0, referralsPageSize), more: result.rows.length > referralsPageSize };
}

export async function memberVersions(member: ChannelMember) {
  return (await (await db()).query<MemberVersion>(`SELECT id,created_at,reviewed_at,review_note,training_scores,training_decision
    FROM submissions WHERE account_id=$1 AND order_id IS NULL ORDER BY created_at DESC,id DESC`, [member.id])).rows;
}

export async function partnerActivity(owner: string, days: "week" | "month" | "all") {
  return (await first<{ registered: number; joined: number; training: number; review: number; first: number; recent: number }>(await db(), `
    ${members}
    SELECT count(*)::int AS registered,count(*) FILTER (WHERE $3='all' OR joined_at >= CASE $3
      WHEN 'month' THEN date_trunc('month',now() AT TIME ZONE 'Asia/Shanghai') AT TIME ZONE 'Asia/Shanghai'
      ELSE (date_trunc('day',now() AT TIME ZONE 'Asia/Shanghai')-interval '6 days') AT TIME ZONE 'Asia/Shanghai' END)::int AS joined,
      count(*) FILTER (WHERE ${needsSubmission})::int AS training,
      count(*) FILTER (WHERE training_status='pending')::int AS review,
      count(*) FILTER (WHERE training_status='approved' AND first_accepted_at IS NULL)::int AS first,
      count(*) FILTER (WHERE has_recent_delivery)::int AS recent FROM members`, [owner, null, days]))!;
}
