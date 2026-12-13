import { numberKey } from "./number-search";
import { taskCodeSql } from "./records";
import { db, first, type Sql } from "./db";
import { InputError, uuid } from "./input";
import { queryValue, queryWindow, type QueryArgs } from "./partner-members";
import { referralsPageSize } from "./recruiting";

export type ChannelBand = { level: number; start_seconds: number; end_seconds: number | null; rate_tenths: number; reward_tenths: number };
export type ChannelPoint = {
  code: string; order_id: string; owner_id: string; milestone: number; accepted_at: Date; issued_at: Date | null;
  seconds: number; seconds_before: string; point_tenths: number; title: string; account_id: string;
  username: string; channel_name: string; issuer: string | null; issue_reference: string | null;
};

const pointSelect = `SELECT p.*,${taskCodeSql} AS code,o.title,o.account_id,a.username,c.name AS channel_name,i.username AS issuer,receipt.reference AS issue_reference
  FROM channel_point_entries p JOIN orders o ON o.id=p.order_id JOIN tasks t ON t.id=o.task_id JOIN accounts a ON a.id=o.account_id
  JOIN recruiting_channels c ON c.owner_id=p.owner_id LEFT JOIN accounts i ON i.id=p.issued_by
  LEFT JOIN channel_point_issues receipt ON receipt.order_id=p.order_id AND receipt.milestone=p.milestone`;

export const channelPointPath = (id: string, milestone: number) =>
  "/partner?view=points&order=" + id + (milestone ? "&milestone=" + milestone : "");

export function channelMilestone(raw: unknown) {
  return raw === undefined || raw === null || raw === "" ? 0 :
    typeof raw === "string" && /^(0|500|1000|2000)$/.test(raw) ? Number(raw) : null;
}

export async function channelBands() {
  return (await (await db()).query<ChannelBand>("SELECT * FROM channel_point_bands ORDER BY level")).rows;
}

export async function channelPointSummary(owner: string, period: "week" | "month" | "all" = "all") {
  return (await first<{ seconds: number; total: number; pending: number; issued: number; commission: number; reward: number; period_seconds: number; period_points: number }>(
    await db(), `WITH entries AS (
      SELECT *, $2='all' OR accepted_at >= CASE $2
        WHEN 'month' THEN date_trunc('month',now() AT TIME ZONE 'Asia/Shanghai') AT TIME ZONE 'Asia/Shanghai'
        ELSE (date_trunc('day',now() AT TIME ZONE 'Asia/Shanghai')-interval '6 days') AT TIME ZONE 'Asia/Shanghai'
      END AS in_period FROM channel_point_entries WHERE owner_id=$1
    )
    SELECT coalesce(max(seconds_before+seconds),0)::double precision AS seconds,
      coalesce(sum(point_tenths),0)::double precision AS total,
      coalesce(sum(point_tenths) FILTER (WHERE issued_at IS NULL),0)::double precision AS pending,
      coalesce(sum(point_tenths) FILTER (WHERE issued_at IS NOT NULL),0)::double precision AS issued,
      coalesce(sum(point_tenths) FILTER (WHERE milestone=0),0)::double precision AS commission,
      coalesce(sum(point_tenths) FILTER (WHERE milestone<>0),0)::double precision AS reward,
      coalesce(sum(seconds) FILTER (WHERE milestone=0 AND in_period),0)::double precision AS period_seconds,
      coalesce(sum(point_tenths) FILTER (WHERE in_period),0)::double precision AS period_points FROM entries`, [owner, period]))!;
}

export async function channelPoints(owner: string | null, args: QueryArgs, page: number, limit = referralsPageSize) {
  const type = queryValue(args.type);
  const state = queryValue(args.state);
  const window = queryWindow(args);
  const status = state === "issued" || state === "pending" || state === "all" ? state : owner ? "all" : "pending";
  const kind = type === "commission" || type === "reward" ? type : "";
  const result = window.reversed ? { rows: [] } : await (await db()).query<ChannelPoint>(`${pointSelect}
    WHERE ($1::uuid IS NULL OR p.owner_id=$1)
    AND CASE $2 WHEN 'issued' THEN p.issued_at IS NOT NULL WHEN 'pending' THEN p.issued_at IS NULL ELSE true END
    AND CASE $3 WHEN 'commission' THEN p.milestone=0 WHEN 'reward' THEN p.milestone>0 ELSE true END
    AND ($4::timestamptz IS NULL OR p.accepted_at >= $4) AND ($5::timestamptz IS NULL OR p.accepted_at < $5+interval '1 minute')
    AND ($8='' OR position($8 IN (${taskCodeSql}))>0 OR position($8 IN upper(left(p.order_id::text,8)))>0)
    ORDER BY p.accepted_at DESC,p.seconds_before DESC,p.order_id,p.milestone LIMIT $6 OFFSET $7`,
    [owner, status, kind, window.fromAt, window.toAt, limit + 1, (page - 1) * limit, numberKey(args.q)]);
  return { rows: result.rows.slice(0, limit), more: result.rows.length > limit, kind, status, window };
}

export async function channelPointDetail(owner: string, order: string, milestone: number) {
  if (!uuid(order)) return;
  const sql = await db();
  const entries = (await sql.query<ChannelPoint>(`${pointSelect} WHERE p.owner_id=$1 AND p.order_id=$2 ORDER BY p.milestone`, [owner, order])).rows;
  const entry = entries.find(line => line.milestone === milestone);
  if (!entry) return;
  const segments = (await sql.query<{ level: number; rate_tenths: number; seconds: number }>(
    "SELECT level,rate_tenths,seconds FROM channel_point_segments WHERE order_id=$1 ORDER BY level", [order])).rows;
  return { entry, segments, related: entries.filter(line => line.milestone !== milestone) };
}

export async function issueChannelPoints(order: string, milestone: number, actor: string, reference: string, sql: Sql) {
  const issued = await first(sql, `INSERT INTO channel_point_issues(order_id,milestone,issued_by,reference)
    SELECT order_id,milestone,$3,$4 FROM channel_point_entries
    WHERE order_id=$1 AND milestone=$2 AND issued_at IS NULL
    ON CONFLICT DO NOTHING RETURNING issued_at`, [order, milestone, actor, reference]);
  if (!issued) throw new InputError("此笔积分不存在或已兑换");
}
