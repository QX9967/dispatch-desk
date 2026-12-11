import { redirect } from "next/navigation";
import Link from "next/link";
import { accountHome, currentAccount } from "@/lib/auth";
import { adminNavigation, adminTabs } from "@/lib/admin-navigation";
import { uuid } from "@/lib/input";
import { reviewRoute } from "@/lib/review";
import { Shell } from "@/components/Shell";
import { PayoutDesk, TaskDesk } from "@/components/AdminViews";
import { ReviewDesk } from "@/components/ReviewDesk";
import { TrainingSettings } from "@/components/TrainingSettings";
import { ChannelAdmin } from "@/components/ChannelAdmin";
import { ChannelPayoutDesk } from "@/components/ChannelPayoutDesk";
import { referralPage } from "@/components/ReferralList";
import { MaterialReviewDesk } from "@/components/MaterialReviewDesk";
import { recoverExpiredOrders } from "@/lib/workbench";
import { TrainingReviewDesk } from "@/components/TrainingReviewDesk";
import { ChannelPointIssueDesk } from "@/components/ChannelPointIssueDesk";
import { SupportTicketDesk } from "@/components/SupportTicketDesk";

export const metadata = { title: "运营工作台" };

export default async function Admin({ searchParams }: {
  searchParams: Promise<{ view?: string; done?: string; item?: string; q?: string; ledger?: string; batch?: string; owner?: string;
    page?: string; status?: string; type?: string; state?: string; from?: string; to?: string }>;
}) {
  const [account, args] = await Promise.all([currentAccount(), searchParams]);
  if (!account) redirect("/login");
  if (account.role !== "admin" && account.role !== "payer") redirect(accountHome(account.role));
  const tabs = account.role === "payer" ? adminTabs.filter(t => t.id === "payouts") : adminTabs;
  const navigation = account.role === "admin" ? adminNavigation : tabs;
  const view = tabs.find(t => t.id === args.view)?.id ?? tabs[0].id;
  if (view === "review" && uuid(args.item)) redirect(reviewRoute(args.item));
  if (view === "tasks" && args.item === "settings") redirect("/admin?view=training");
  if (view === "review" || view === "tasks") await recoverExpiredOrders();
  const messages = { reviewed: "处理结果已记录。", saved: "已保存。", "settings-saved": "培训与客服设置已保存。", created: "渠道已开通，主链接已生成。", started: "已认领付款批次。", paid: "已登记微信付款，批次明细已结清。", "points-issued": "渠道积分已登记兑换。" };
  const message = args.done && Object.hasOwn(messages, args.done) ? messages[args.done as keyof typeof messages] : null;
  const recruiting = args.ledger === "channels";
  const channelPoints = args.ledger === "points";
  return <Shell account={account} tabs={navigation} active={view} staff>
    {message && <p className="notice success" role="status">{message}</p>}
    {view === "tasks" ? <TaskDesk item={args.item} /> : view === "channels" ? <ChannelAdmin item={args.item} />
      : view === "training" ? <TrainingSettings />
      : view === "training-review" ? <TrainingReviewDesk args={args} page={referralPage(args.page)} />
      : view === "support" ? <SupportTicketDesk item={args.item} status={args.status} page={referralPage(args.page)} />
      : view === "materials" ? <MaterialReviewDesk />
      : view === "payouts" ? <>
        <nav className="actions ledger-nav" aria-label="台账类型">
          <Link className={recruiting || channelPoints ? "button secondary" : "button"} aria-current={!recruiting && !channelPoints ? "page" : undefined} href="/admin?view=payouts">用户积分兑换</Link>
          <Link className={recruiting ? "button" : "button secondary"} aria-current={recruiting ? "page" : undefined} href="/admin?view=payouts&ledger=channels">渠道结算</Link>
          <Link className={channelPoints ? "button" : "button secondary"} aria-current={channelPoints ? "page" : undefined} href="/admin?view=payouts&ledger=points">渠道积分兑换</Link>
        </nav>
        {recruiting ? <ChannelPayoutDesk actor={account} batchId={args.batch} owner={args.owner} page={referralPage(args.page)} />
          : channelPoints ? <ChannelPointIssueDesk args={args} page={referralPage(args.page)} /> : <PayoutDesk actor={account} query={args.q} />}
      </> : <ReviewDesk />}
  </Shell>;
}
