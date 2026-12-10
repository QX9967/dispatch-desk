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
  const pending = payouts.filter(payout => payout.status !== "paid").reduce((sum, payout) => sum + payout.amount_cents, 0);
  const paid = payouts.filter(payout => payout.status === "paid").reduce((sum, payout) => sum + payout.amount_cents, 0);
  const showMoney = filter === "money";
  const visible = showMoney ? payouts : points;
  return <>
    <PageHeading title="我的积分与收益" description="查看镜头任务的验收积分、报酬和新人奖励。" />
    <div className="wb-metrics">
      <div><span>累计任务积分</span><strong>{pointLabel(points.reduce((sum, row) => sum + (row.point_tenths ?? 0), 0))}</strong></div>
      <div><span>待发放报酬</span><strong>{money(pending)}</strong></div>
      <div><span>已发放报酬</span><strong>{money(paid)}</strong></div>
    </div>
    <FilterLinks label="账目类型" items={[
      { title: "任务积分", href: ledger, active: !showMoney },
      { title: "报酬与奖励", href: `${ledger}&filter=money`, active: showMoney },
    ]} />
    {showMoney && pending > 0 && <p className="notice info">{config.support_wechat ? <>带上发放编号，联系运营微信 <strong>{config.support_wechat}</strong> 查询。</> : "带上发放编号联系平台运营查询。"}</p>}
    {visible.length ? <section key={showMoney ? "money" : "points"} className="wb-list wb-enter" aria-label={showMoney ? "收益明细" : "积分明细"}>{visible.map(row =>
      <article key={row.id} className="wb-ledger-row">
        <div><h2>{row.title ?? "新人奖励"}</h2><p className="meta">
          {showMoney ? <>发放编号 <CopyNumber value={row.id} display={orderNumber(row.id)} label="发放编号" /></> : <>本单 <span className="mono">{orderNumber(row.order_id!)}</span></>}
          <time>{dateTime(showMoney && row.paid_at ? row.paid_at : row.created_at)}</time>
        </p></div>
        <strong>{showMoney ? money(row.amount_cents) : pointLabel(row.point_tenths!)}</strong>
        {showMoney ? <Status value={row.status} /> : <Status value="approved" label="已计入" />}
      </article>)}</section> : <Empty>{showMoney ? "尚无收益记录。" : "带时长的镜头任务验收通过后，积分会在这里显示。"}</Empty>}
  </>;
}

export function AccountView({ account, progress }: { account?: Account; progress?: Progress }) {
  return <>
    <PageHeading title="账号设置" description="查看接单资格、等级和账号状态。" />
    {account ? <div className="wb-dashboard">
      <section className="wb-panel"><h2>{account.username}</h2>
        <Facts rows={[["接单资格", account.tier ? "已开通" : "待通过培训"], ["报价等级", account.tier ? <Status value={account.tier} /> : "待审核"]]} />
        <div className="actions"><Link className="button secondary" href="/?view=help">使用帮助</Link>
          <form action={signOut}><button className="button secondary"><LogOut size={15} />退出登录</button></form></div>
      </section>
      <LevelCard progress={progress} />
    </div> : <section className="wb-panel"><h2>登录接单工作台</h2>
      <div className="actions"><Link className="button" href="/login">登录</Link><Link className="button secondary" href="/register">注册账号</Link><Link className="wb-text-link" href="/?view=help">使用帮助</Link></div>
    </section>}
  </>;
}

export async function HelpView() {
  const config = await settings();
  return <>
    <PageHeading title="使用帮助" description="遇到素材、交付或发放问题时，先找到对应记录。" />
    <div className="wb-stack">
      <section className="wb-panel"><h2>素材有问题</h2><p>打开订单，选择「素材异常，申请打回」，填写文件名、问题时间点或上传截图。首次交付计时将在人工复核期间暂停。</p>
        <Link className="wb-text-link" href="/?view=orders">打开我的订单</Link></section>
      <section className="wb-panel"><h2>如何修改和补交</h2><p>打开待补交订单，按审核意见修正对应镜头，在补交截止前提交新版本。</p>
        <Link className="wb-text-link" href="/?view=orders&filter=active">查看待交付订单</Link></section>
      <section className="wb-panel"><h2>查询发放进度</h2><p>在报酬与奖励中找到发放编号，联系{config.support_wechat ? <>运营微信 <strong>{config.support_wechat}</strong></> : "平台运营"}查询。</p>
        <Link className="wb-text-link" href={`${ledger}&filter=money`}>查看报酬与奖励</Link></section>
    </div>
  </>;
}
