import Link from "next/link";
import { LogOut } from "lucide-react";
import { signOut } from "@/app/actions";
import { Empty, Status } from "@/components/Records";
import type { Account } from "@/lib/auth";
import { dateTime, money, payoutList, settings } from "@/lib/records";
import { orderNumber, pointLabel } from "@/lib/workbench";
import { LevelCard, type Progress } from "./LevelCard";
import { Facts, FilterLinks, PageHeading } from "./Primitives";
import { CopyNumber } from "./CopyNumber";

const ledger = "/?view=earnings";

export async function EarningsView({ accountId, filter }: { accountId: string; filter?: string }) {
  const [payouts, config] = await Promise.all([payoutList(accountId), settings()]);
  const points = payouts.filter(payout => payout.point_tenths !== null);
  const pendingPoints = points.filter(row => row.status !== "paid").reduce((sum, row) => sum + (row.point_tenths ?? 0), 0);
  const convertedPoints = points.filter(row => row.status === "paid").reduce((sum, row) => sum + (row.point_tenths ?? 0), 0);
  const cash = payouts.filter(row => row.amount_cents > 0);
  const hasPending = cash.some(row => row.status !== "paid");
  const showMoney = filter === "money";
  const visible = showMoney ? cash : points;
  return <>
    <PageHeading title="我的积分" description="查看任务验收积分和兑换记录。" />
    <div className="wb-metrics">
      <div><span>累计任务积分</span><strong>{pointLabel(pendingPoints + convertedPoints)}</strong></div>
      <div><span>待兑换积分</span><strong>{pointLabel(pendingPoints)}</strong></div>
      <div><span>已兑换积分</span><strong>{pointLabel(convertedPoints)}</strong></div>
    </div>
    <FilterLinks label="账目类型" items={[
      { title: "任务积分", href: ledger, active: !showMoney },
      { title: "兑换记录", href: `${ledger}&filter=money`, active: showMoney },
    ]} />
    {showMoney && hasPending && <p className="notice info">{config.support_wechat ? <>带上兑换编号，联系运营微信 <strong>{config.support_wechat}</strong> 查询。</> : "带上兑换编号联系平台运营查询。"}</p>}
    {visible.length ? <section key={showMoney ? "money" : "points"} className="wb-list wb-enter" aria-label={showMoney ? "兑换明细" : "积分明细"}>{visible.map(row =>
      <article key={row.id} className="wb-ledger-row">
        <div><h2>{row.title ?? "新人奖励"}</h2><p className="meta">
          {showMoney ? <>兑换编号 <CopyNumber value={row.id} display={orderNumber(row.id)} label="兑换编号" /></> : <>本单 <span className="mono">{orderNumber(row.order_id!)}</span></>}
          <time>{dateTime(showMoney && row.paid_at ? row.paid_at : row.created_at)}</time>
        </p></div>
        <div>{row.point_tenths !== null && <strong>{pointLabel(row.point_tenths)}</strong>}
          {showMoney && <p className="meta">兑换金额 {money(row.amount_cents)}</p>}</div>
        <Status value={row.status} />
      </article>)}</section> : <Empty>{showMoney ? "尚无兑换记录。" : "有视频时长的任务验收通过后，积分会在这里显示。"}</Empty>}
  </>;
}

export function AccountView({ account, progress }: { account?: Account; progress?: Progress }) {
  return <>
    <PageHeading title="账号设置" description="查看接单资格、等级和账号状态。" />
    {account ? <div className="wb-dashboard">
      <section className="wb-panel"><h2>{account.username}</h2>
        <Facts rows={account.role === "admin" ? [["账号角色", "管理员"]] :
          [["接单资格", account.tier ? "已开通" : "待通过培训"], ["资格类型", account.tier ? <Status value={account.tier} /> : "待审核"]]} />
        <div className="actions"><Link className="button secondary" href="/?view=help">使用帮助</Link>
          <form action={signOut}><button className="button secondary"><LogOut size={15} />退出登录</button></form></div>
      </section>
      <LevelCard progress={progress} />
    </div> : <section className="wb-panel"><h2>登录接单工作台</h2>
      <div className="actions"><Link className="button" href="/login">登录</Link><Link className="wb-text-link" href="/?view=help">使用帮助</Link></div>
    </section>}
  </>;
}
