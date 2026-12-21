import { NumberSearch } from "@/components/NumberSearch";
import { matchesNumber, numberKey } from "@/lib/number-search";
import { TaskNumbers } from "@/components/TaskNumbers";
import type { ReactNode } from "react";
import { Empty, Status } from "@/components/Records";
import { ChangePassword } from "@/components/ChangePassword";
import type { Account } from "@/lib/auth";
import { dateTime, money, payoutList, settings } from "@/lib/records";
import { orderNumber, pointLabel } from "@/lib/workbench";
import { LevelCard, type Progress } from "./LevelCard";
import { Facts, FilterLinks, PageHeading } from "./Primitives";
import { CopyNumber } from "./CopyNumber";

const ledger = "/?view=earnings";

export async function EarningsView({ accountId, filter, query }: { query: string; accountId: string; filter?: string }) {
  const [payouts, config] = await Promise.all([payoutList(accountId), settings()]);
  const points = payouts.filter(payout => payout.point_tenths !== null);
  const pendingPoints = points.filter(row => row.status !== "paid").reduce((sum, row) => sum + (row.point_tenths ?? 0), 0);
  const convertedPoints = points.filter(row => row.status === "paid").reduce((sum, row) => sum + (row.point_tenths ?? 0), 0);
  const exchanges = payouts.filter(row => row.amount_cents > 0 || row.status !== "unpaid");
  const hasPending = exchanges.some(row => row.status !== "paid");
  const showMoney = filter === "money";
  const key = numberKey(query);
  const visible = (showMoney ? exchanges : points).filter(row => matchesNumber(key, row.code, row.order_id) || orderNumber(row.id).includes(key));
  const search = "&q=" + encodeURIComponent(query);
  return <>
    <PageHeading title="我的积分" description="查看任务验收积分和兑换记录。" />
    <div className="wb-metrics">
      <div><span>累计任务积分</span><strong>{pointLabel(pendingPoints + convertedPoints)}</strong></div>
      <div><span>待兑换积分</span><strong>{pointLabel(pendingPoints)}</strong></div>
      <div><span>已兑换积分</span><strong>{pointLabel(convertedPoints)}</strong></div>
    </div>
    <FilterLinks label="账目类型" items={[
      { title: "任务积分", href: ledger + search, active: !showMoney },
      { title: "兑换记录", href: `${ledger}&filter=money` + search, active: showMoney },
    ]} />
    <NumberSearch view="earnings" query={query} filter={showMoney ? "money" : undefined} />
    {showMoney && hasPending && <p className="notice info">{config.support_wechat ? <>带上内部编号，联系运营微信 <strong>{config.support_wechat}</strong> 查询。</> : "带上内部编号联系平台运营查询。"}</p>}
    {visible.length ? <section key={showMoney ? "money" : "points"} className="wb-list wb-enter" aria-label={showMoney ? "兑换明细" : "积分明细"}>{visible.map(row =>
      <article key={row.id} className="wb-ledger-row">
        <div><h2>{row.title ?? "新人奖励"}</h2><p className="meta">
          {row.order_id && row.code && <TaskNumbers code={row.code} orderId={row.order_id} copy />}
          <time>入账 {dateTime(row.created_at)}</time>
          {!!row.deduction_hundredths && <span className="wb-deduction">第 3 次打回已扣 {pointLabel(row.deduction_hundredths / 10)}（10%）</span>}
        </p><p className="meta">
          <span>内部编号 <CopyNumber value={orderNumber(row.id)} label="内部编号" /></span>
          <span>兑换流水 {row.status === "paid" && row.reference
            ? <CopyNumber value={row.reference} label="兑换流水" /> : "—"}</span>
          {row.status === "paid" && row.paid_at && <time>兑换时间 {dateTime(row.paid_at)}</time>}
        </p></div>
        <div>{row.point_tenths !== null && <strong>{pointLabel(row.point_tenths)}</strong>}
          {showMoney && row.amount_cents > 0 && <p className="meta">兑换金额 {money(row.amount_cents)}</p>}</div>
        <Status value={row.status} />
      </article>)}</section> : <Empty>{query ? "没有找到匹配的记录。" : showMoney ? "尚无兑换记录。" : "有视频时长的任务验收通过后，积分会在这里显示。"}</Empty>}
  </>;
}

export function AccountView({ account, progress }: { account: Account; progress?: Progress }) {
  const admin = account.role === "admin";
  const facts: [string, ReactNode][] = [
    ["登录账号", account.username], ["显示名称", account.display_name ?? account.username], ["角色", admin ? "管理员" : "用户"],
  ];
  if (!admin) facts.push(["接单资格", account.frozen_until ? <Status value="cancelled" label="账户已冻结" /> : account.claim_blocked_until ? <Status value="warning" label="暂停接单" /> : account.tier ? <Status value={account.tier} /> : "待通过培训"]);
  return <>
    <PageHeading title="个人中心" />
    <div className="wb-dashboard">
      <section className="wb-panel"><h2>账号信息</h2>
        <Facts rows={facts} />
      </section>
      {!admin && <LevelCard progress={progress} />}
      <section className="wb-panel"><ChangePassword role={admin ? "admin" : "worker"} /></section>
    </div>
  </>;
}
