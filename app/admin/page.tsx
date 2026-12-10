import { redirect } from "next/navigation";
import Link from "next/link";
import { accountHome, currentAccount } from "@/lib/auth";
import { Shell } from "@/components/Shell";
import { adminTabs, PayoutDesk, ReviewDesk, TaskDesk } from "@/components/AdminViews";
import { ChannelAdmin } from "@/components/ChannelAdmin";
import { ChannelPayoutDesk } from "@/components/ChannelPayoutDesk";
import { referralPage } from "@/components/ReferralList";
import { MaterialReviewDesk } from "@/components/MaterialReviewDesk";
import { recoverExpiredOrders } from "@/lib/workbench";

export const metadata = { title: "运营工作台" };

export default async function Admin({ searchParams }: {
  searchParams: Promise<{ view?: string; done?: string; item?: string; q?: string; ledger?: string; batch?: string; owner?: string; page?: string }>;
}) {
  const [account, args] = await Promise.all([currentAccount(), searchParams]);
  if (!account) redirect("/login");
  if (account.role !== "admin" && account.role !== "payer") redirect(accountHome(account.role));
  const tabs = account.role === "payer" ? adminTabs.filter(t => t.id === "payouts") : adminTabs;
  const view = tabs.find(t => t.id === args.view)?.id ?? tabs[0].id;
  if (view === "review" || view === "tasks") await recoverExpiredOrders();
  const messages = { reviewed: "处理结果已记录。", saved: "已保存。", created: "渠道已开通，主链接已生成。", started: "已认领付款批次。", paid: "已登记微信付款，批次明细已结清。" };
  const message = args.done && Object.hasOwn(messages, args.done) ? messages[args.done as keyof typeof messages] : null;
  const recruiting = args.ledger === "channels";
  return <Shell account={account} tabs={tabs} active={view} staff>
    {message && <p className="notice success" role="status">{message}</p>}
    {view === "tasks" ? <TaskDesk item={args.item} /> : view === "channels" ? <ChannelAdmin item={args.item} />
      : view === "materials" ? <MaterialReviewDesk />
      : view === "payouts" ? <>
        <nav className="actions ledger-nav" aria-label="发放类型">
          <Link className={recruiting ? "button secondary" : "button"} aria-current={!recruiting ? "page" : undefined} href="/admin?view=payouts">用户报酬与奖励</Link>
          <Link className={recruiting ? "button" : "button secondary"} aria-current={recruiting ? "page" : undefined} href="/admin?view=payouts&ledger=channels">渠道结算</Link>
        </nav>
        {recruiting ? <ChannelPayoutDesk actor={account} batchId={args.batch} owner={args.owner} page={referralPage(args.page)} />
          : <PayoutDesk actor={account} query={args.q} />}
      </> : <ReviewDesk item={args.item} />}
  </Shell>;
}
