import { db, first } from "./db";
import { channelPointDetail } from "./channel-points";

export const pointsTypes = { member:"成员任务积分", commission:"渠道任务提成", reward:"里程碑奖励" } as const;
export type PointKind = keyof typeof pointsTypes;
export type PlatformPoint = { id:string; order_id:string; kind:PointKind; milestone:number; recipient:string; point_tenths:number; reference:string|null;
  status:string; issued_at:Date|null; handled_by:string|null; handler:string|null; date:Date; code:string };

const ledger = `
  SELECT p.id,o.id AS order_id,'member'::text AS kind,0 AS milestone,a.username AS recipient,o.point_tenths,p.reference,p.status,
    p.paid_at AS issued_at,p.handled_by,h.username AS handler,p.created_at AS date,coalesce(t.display_number,upper(left(o.id::text,8))) AS code
  FROM payouts p JOIN orders o ON o.id=p.order_id JOIN tasks t ON t.id=o.task_id JOIN accounts a ON a.id=p.account_id
  LEFT JOIN accounts h ON h.id=p.handled_by
  WHERE o.point_tenths IS NOT NULL
  UNION ALL
  SELECT e.order_id,e.order_id,CASE WHEN e.milestone=0 THEN 'commission' ELSE 'reward' END,e.milestone,c.name,e.point_tenths,
    i.reference, CASE WHEN e.issued_at IS NULL THEN 'unpaid' ELSE 'paid' END,e.issued_at,NULL,NULL,e.accepted_at,
    coalesce(t.display_number,upper(left(e.order_id::text,8)))
  FROM channel_point_entries e JOIN recruiting_channels c ON c.owner_id=e.owner_id
  JOIN orders o ON o.id=e.order_id JOIN tasks t ON t.id=o.task_id
  LEFT JOIN channel_point_issues i ON i.order_id=e.order_id AND i.milestone=e.milestone
`;

export async function platformPoints(q:string, kind:string, state:string, today:boolean, page:number) {
  const { rows } = await (await db()).query<PlatformPoint>(`SELECT * FROM (${ledger}) lines
    WHERE ($1='' OR position(lower($1::text) IN lower(concat_ws(' ',id::text,order_id::text,code,recipient,reference)))>0)
      AND ($2='' OR kind=$2)
      AND CASE $3 WHEN 'pending' THEN status<>'paid' WHEN 'issued' THEN status='paid' ELSE true END
      AND (NOT $4::boolean OR date>=date_trunc('day',now() AT TIME ZONE 'Asia/Shanghai') AT TIME ZONE 'Asia/Shanghai')
    ORDER BY date DESC,id,kind,milestone LIMIT 41 OFFSET $5`,[q,kind,state,today,(page-1)*40]);
  return {rows:rows.slice(0,40),more:rows.length>40};
}

export async function platformCalculation(id: string) {
  const sql = await db();
  const order = await first<{ id:string; title:string; username:string; duration_seconds:number|null; point_tenths:number|null;
    resolved_at:Date|null; code:string; owner_id:string|null }>(sql,`SELECT o.id,o.title,o.duration_seconds,o.point_tenths,o.resolved_at,a.username,
    coalesce(t.display_number,upper(left(o.id::text,8))) AS code,ch.owner_id
    FROM orders o JOIN accounts a ON a.id=o.account_id JOIN tasks t ON t.id=o.task_id
    LEFT JOIN channel_acceptances ch ON ch.order_id=o.id WHERE o.id=$1 AND o.status='approved'`,[id]);
  if (!order) return;
  const [entries,channel] = await Promise.all([
    sql.query<PlatformPoint>(`SELECT * FROM (${ledger}) lines WHERE order_id=$1 ORDER BY kind,milestone`,[id]),
    order.owner_id ? channelPointDetail(order.owner_id,id,0) : undefined,
  ]);
  return { order, channels:channel, entries:entries.rows };
}
