import { RowNumber } from "@/components/RowNumber";
import { LinkImportMember } from "./LinkImportMember";
import { db } from "@/lib/db";
import { RowAction } from "@/components/RowAction";
import { NumberField } from "@/components/NumberSearch";
import { TaskNumbers } from "@/components/TaskNumbers";
import Link from "next/link";
import { handlePayout } from "@/app/actions";
import { confirmChannelPointIssue } from "@/app/channel-actions";
import { ActionForm } from "@/components/ActionForm";
import { Empty, Status } from "@/components/Records";
import { FilterSelect, FilterTheme } from "@/components/partner/PartnerFilters";
import type { Account } from "@/lib/auth";
import { uuid } from "@/lib/input";
import { platformCalculation, platformPoints, pointsTypes, type PlatformPoint } from "@/lib/platform-points";
import { dateTime } from "@/lib/records";
import { orderNumber, pointLabel, pointRate } from "@/lib/workbench";
import { adminHref } from "./AdminShell";
import { AdminFilters, AdminHeading, AdminTable, AdminTabs, Back, type AdminArgs } from "./AdminPrimitives";

const pointPath = (params: Record<string,string | undefined> = {}) => adminHref("points",params);
const stateLabel = (state: string) => state === "linked" ? "已关联" : state === "unassigned" ? "未关联" : state === "paid" ? "已兑换" : state === "processing" ? "处理中" : "待兑换";
const typeLabel = (row: PlatformPoint) => pointsTypes[row.kind] + (row.milestone ? ` · ${row.milestone} 秒` : "");

async function PointReceipt({ row, account }: { row: PlatformPoint; account: Account }) {
  if (row.status === "unassigned" || row.status === "linked") {
    const sql = await db();
    const { rows: members } = await sql.query<{id:string; username:string; display_name:string|null}>(
      "SELECT id,username,display_name FROM accounts WHERE role='worker' AND enabled ORDER BY username");
    const linked = row.status === "linked" ? (await sql.query<{id:string}>(
      "SELECT id FROM accounts WHERE username=$1",[row.recipient])).rows[0]?.id : "";
    return <>
      <p className="meta">关联后同步显示在订单、审核记录和成员详情中。历史积分仅供核对，不计入个人余额，暂不可兑换。</p>
      <Link className="external" href={"/admin/review/"+row.order_id}>查看订单审核记录</Link>
      {linked !== undefined && <LinkImportMember key={row.id+linked} order={row.order_id} code={row.code} current={linked}
        members={members.filter(m => m.id !== linked)} />}
    </>;
  }
  if (row.status === "paid") return <p className="meta">兑换时间 {row.issued_at && dateTime(row.issued_at)} · 流水 {row.reference ?? "未记录"}</p>;
  if (row.frozen_until) return <p className="notice danger">账户已冻结，暂停兑换。{dateTime(row.frozen_until)}（北京时间）自动解冻。</p>;
  if (row.kind === "member" && row.status !== "unpaid" && row.handled_by !== account.id) return <p className="meta">正在由 {row.handler ?? "其他经办人"} 办理。</p>;
  return <ActionForm className="work-form" action={row.kind === "member" ? handlePayout : confirmChannelPointIssue}>
    <input name="source" type="hidden" value="calculation" />
    <input name="id" type="hidden" value={row.id} />
    <input name="order" type="hidden" value={row.order_id} />
    <input name="milestone" type="hidden" value={row.milestone} />
    {row.kind === "member" && row.status === "unpaid" ? <button className="button secondary">开始办理</button> : <>
      <input name="phase" type="hidden" value="paid" />
      <label>兑换流水<input name="reference" maxLength={120} required /></label>
      <button className="button">确认兑换</button>
    </>}
  </ActionForm>;
}

async function Calculation({ id, account }: { id:string; account:Account }) {
  const data = await platformCalculation(id);
  if (!data) return <><Back href={pointPath()} /><Empty>没有找到这笔积分记录。</Empty></>;
  const {order,channels,entries} = data;
  return <>
    <Back href={pointPath()} />
    <AdminHeading title="积分计算详情" summary={order.title} />
    <div className="adm-grid"><div className="adm-column">
      <section className="surface adm-card"><h2>验收与积分</h2><TaskNumbers code={order.code} orderId={id} copy /><dl className="wb-facts">
        <div><dt>领取成员</dt><dd>{order.username}</dd></div>
        <div><dt>合格时长</dt><dd>{order.duration_seconds === null ? "—" : order.duration_seconds + " 秒"}</dd></div>
        <div><dt>验收日期</dt><dd>{order.resolved_at ? dateTime(order.resolved_at) : "—"}</dd></div>
        {order.point_tenths !== null && order.duration_seconds && <>
          <div><dt>领取时锁定单价</dt><dd>{pointRate(order.point_tenths / order.duration_seconds)}</dd></div>
          {order.net_point_hundredths !== order.point_tenths * 10 && <>
            <div><dt>原任务积分</dt><dd>{pointLabel(order.point_tenths)}</dd></div>
            <div><dt>第三次打回扣分（10%）</dt><dd>−{pointLabel(order.point_tenths / 10)}</dd></div>
          </>}
          <div><dt>成员任务积分</dt><dd>{pointLabel(order.net_point_hundredths! / 10)}</dd></div>
        </>}
      </dl></section>
      {channels && <section className="adm-section">
        <div className="adm-section-title"><h2>渠道分段计算</h2></div>
        <p className="meta">{channels.entry.channel_name} · 累计合格时长 {channels.entry.seconds_before} → {Number(channels.entry.seconds_before) + channels.entry.seconds} 秒</p>
        <AdminTable label="渠道分段计算" empty="没有分段提成。" columns={["等级","时长","单价","积分"]}
          rows={channels.segments.map(segment => ({id:String(segment.level),cells:[
            segment.level+" 级",segment.seconds+" 秒",pointRate(segment.rate_tenths),pointLabel(segment.rate_tenths*segment.seconds),
          ]}))} />
      </section>}
    </div><div className="adm-column">
      {entries.length ? entries.map((row, index) => <section className="surface adm-card" key={row.id+row.kind+row.milestone}>
        <div className="adm-section-title"><h2><RowNumber index={index} />{typeLabel(row)}</h2><Status value={row.status} label={stateLabel(row.status)} /></div>
        <p><strong>{pointLabel(row.point_tenths)}</strong> · {row.recipient}</p>
        {row.kind === "member" && ["processing","unpaid","paid"].includes(row.status) && <p className="meta">内部编号 {orderNumber(row.id)}</p>}
        <PointReceipt row={row} account={account} />
      </section>) : <Empty>当前没有可兑换的积分。</Empty>}
    </div></div>
  </>;
}

export async function PointsDesk({ args, account, page }: { args:AdminArgs; account:Account; page:number }) {
  if (uuid(args.item)) return <Calculation id={args.item} account={account} />;
  const type = typeof args.type === "string" && Object.hasOwn(pointsTypes,args.type) ? args.type : "";
  const state = args.state === "pending" || args.state === "issued" || args.state === "unassigned" || args.state === "linked" ? args.state : "";
  const today = args.period === "today";
  const {rows,pagination} = await platformPoints(type,state,today,page, args.q);
  return <>
    <AdminHeading title="积分台账" summary="历史导入订单可在明细中关联成员，积分不计入个人余额。">
      <Link className="button secondary" href={adminHref("payouts")}>微信结算与新人奖励</Link>
    </AdminHeading>
    <AdminTabs label="积分时间范围" active={today ? "today" : "all"} tabs={[
      {id:"all",label:"全部记录",href:pointPath({q:args.q,type,state})},{id:"today",label:"今日记录",href:pointPath({q:args.q,type,state,period:"today"})},
    ]} />
    <FilterTheme><AdminFilters view="points" params={today ? {period:"today"} : {}}>
      <NumberField value={args.q} ledger />
      <FilterSelect name="type" label="积分类型" initial={type} options={{"":"全部积分",...pointsTypes}} />
      <FilterSelect name="state" label="兑换状态" initial={state} options={{"":"全部状态",unassigned:"未关联",linked:"已关联",pending:"待兑换",issued:"已兑换"}} />
    </AdminFilters></FilterTheme>
    <AdminTable pagination={pagination} label="积分记录" empty="没有符合条件的积分记录。" columns={["任务 / 领取编号","类型","对象","积分","状态","记录时间","流水","操作"]}
      rows={rows.map(row => ({id:row.id+row.kind+row.milestone,cells:[<TaskNumbers code={row.code} orderId={row.order_id} />,typeLabel(row),row.recipient,pointLabel(row.point_tenths),
        <Status value={row.status} label={stateLabel(row.status)} />,dateTime(row.date),row.reference ?? "—",
        row.status === "unassigned" ? <Link className="external" href={pointPath({item:row.order_id})}>关联成员</Link> :
          <RowAction href={pointPath({item:row.order_id})} label={"查看积分明细 "+row.code} />]}))} />
  </>;
}
