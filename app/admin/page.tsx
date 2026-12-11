import { redirect } from "next/navigation";
import Link from "next/link";
import { accountHome, currentAccount } from "@/lib/auth";
import { adminAllowed, adminTitles, type AdminView } from "@/lib/admin-navigation";
import { isStaff } from "@/lib/platform-access";
import { uuid } from "@/lib/input";
import { reviewRoute } from "@/lib/review";
import { recoverExpiredOrders } from "@/lib/workbench";
import { PayoutDesk } from "@/components/AdminViews";
import { ChannelAdmin } from "@/components/ChannelAdmin";
import { ChannelPayoutDesk } from "@/components/ChannelPayoutDesk";
import { referralPage } from "@/components/ReferralList";
import { MaterialReviewDesk } from "@/components/MaterialReviewDesk";
import { TrainingReviewDesk } from "@/components/TrainingReviewDesk";
import { ChannelPointIssueDesk } from "@/components/ChannelPointIssueDesk";
import { SupportTicketDesk } from "@/components/SupportTicketDesk";
import { Empty } from "@/components/Records";
import { AdminShell } from "@/components/admin/AdminShell";
import { type AdminArgs } from "@/components/admin/AdminPrimitives";
import { AdminSearch, OperationsDesk, ReviewQueueDesk } from "@/components/admin/OperationsDesk";
import { TaskDesk } from "@/components/admin/TaskDesk";
import { CourseDesk } from "@/components/admin/CourseDesk";
import { PeopleDesk } from "@/components/admin/PeopleDesk";
import { PointsDesk } from "@/components/admin/PointsDesk";
import { PlatformSettings } from "@/components/admin/PlatformSettings";

export const metadata = { title: "平台总管理台" };

const messages: Record<string,string> = {
  "draft-deleted":"任务草稿已删除。",
  reviewed:"处理结果已记录。", saved:"已保存。", published:"课程版本已发布。", "settings-saved":"客服与新人奖励已保存。",
  created:"渠道已开通，主链接已生成。", started:"已认领付款批次。", paid:"已登记微信付款，批次明细已结清。", "points-issued":"渠道积分已登记兑换。",
};

export default async function Admin({ searchParams }: { searchParams: Promise<Record<string,string|string[]|undefined>> }) {
  const [account, raw] = await Promise.all([currentAccount(), searchParams]);
  if (!account) redirect("/login");
  if (!isStaff(account)) redirect(accountHome(account.role));
  const args: AdminArgs = Object.fromEntries(Object.entries(raw).map(([key,value]) => [key,typeof value === "string" ? value : undefined]));
  const view = args.view && Object.hasOwn(adminTitles,args.view) ? args.view as AdminView : account.role === "payer" ? "points" : "home";
  if (!adminAllowed(account,view)) return <AdminShell account={account} view={view}><Empty>此模块未向当前账号开放。</Empty></AdminShell>;
  if (view === "review" && uuid(args.item)) redirect(reviewRoute(args.item));
  if (view === "tasks" && args.item === "settings") redirect("/admin?view=training");
  if (view === "home" || view === "review" || view === "tasks" || view === "people") await recoverExpiredOrders();
  const page = referralPage(args.page);
  const canReview = adminAllowed(account,"review");
  const message = args.done && Object.hasOwn(messages,args.done) ? messages[args.done] : null;
  const recruiting = args.ledger === "channels";
  const channelPoints = args.ledger === "points";
  return <AdminShell account={account} view={view} message={message}>
    {view === "home" ? <OperationsDesk account={account} />
      : view === "search" ? <AdminSearch account={account} query={args.q} />
      : view === "tasks" ? <TaskDesk args={args} page={page} canReview={canReview} canBrowseWorker={account.role === "admin"} />
      : view === "review" ? <ReviewQueueDesk args={args} page={page} />
      : view === "people" ? <PeopleDesk account={account} args={args} page={page} canReview={canReview} />
      : view === "channels" ? <ChannelAdmin item={args.item} />
      : view === "points" ? <PointsDesk account={account} args={args} page={page} />
      : view === "training" ? <CourseDesk account={account} item={args.item} page={page} />
      : view === "settings" ? <PlatformSettings args={args} page={page} />
      : view === "training-review" ? <TrainingReviewDesk args={args} page={page} />
      : view === "support" ? <SupportTicketDesk item={args.item} status={args.status} page={page} />
      : view === "materials" ? <MaterialReviewDesk item={args.item} />
      : <><nav className="actions ledger-nav" aria-label="台账类型">
          <Link className={!recruiting && !channelPoints ? "button" : "button secondary"} aria-current={!recruiting && !channelPoints ? "page" : undefined} href="/admin?view=payouts">用户积分兑换</Link>
          <Link className={recruiting ? "button" : "button secondary"} aria-current={recruiting ? "page" : undefined} href="/admin?view=payouts&ledger=channels">渠道结算</Link>
          <Link className={channelPoints ? "button" : "button secondary"} aria-current={channelPoints ? "page" : undefined} href="/admin?view=payouts&ledger=points">渠道积分兑换</Link>
        </nav>
        {recruiting ? <ChannelPayoutDesk actor={account} batchId={args.batch} owner={args.owner} page={page} />
          : channelPoints ? <ChannelPointIssueDesk args={args} page={page} /> : <PayoutDesk actor={account} query={args.q} />}</>}
  </AdminShell>;
}
