import { LessonDesk } from "@/components/admin/LessonDesk";
import { DeletionDesk } from "@/components/admin/DeletionDesk";
import { redirect } from "next/navigation";
import Link from "next/link";
import { accountHome, currentAccount } from "@/lib/auth";
import { adminTitles, type AdminView } from "@/lib/admin-navigation";
import { uuid } from "@/lib/input";
import { reviewRoute } from "@/lib/review";
import { recoverExpiredOrders } from "@/lib/workbench";
import { PayoutDesk } from "@/components/AdminViews";
import { ChannelAdmin } from "@/components/ChannelAdmin";
import { ChannelPayoutDesk } from "@/components/ChannelPayoutDesk";
import { pageNumber } from "@/lib/pagination";
import { MaterialReviewDesk } from "@/components/MaterialReviewDesk";
import { TrainingReviewDesk } from "@/components/TrainingReviewDesk";
import { ChannelPointIssueDesk } from "@/components/ChannelPointIssueDesk";
import { SupportTicketDesk } from "@/components/SupportTicketDesk";
import { adminHref, AdminShell } from "@/components/admin/AdminShell";
import { type AdminArgs } from "@/components/admin/AdminPrimitives";
import { OperationsDesk, ReviewQueueDesk } from "@/components/admin/OperationsDesk";
import { TaskDesk } from "@/components/admin/TaskDesk";
import { CustomerOrderDesk } from "@/components/admin/CustomerOrderDesk";
import { CourseDesk } from "@/components/admin/CourseDesk";
import { PeopleDesk } from "@/components/admin/PeopleDesk";
import { PointsDesk } from "@/components/admin/PointsDesk";
import { PlatformSettings } from "@/components/admin/PlatformSettings";
import { AllAccounts } from "@/components/admin/AllAccounts";

export const metadata = { title: "管理后台" };

const messages: Record<string,string> = {
  purged:"所选数据已永久删除，相关财务记录已保留。",
  "tasks-deleted":"任务已移至「已删除」，可随时恢复。已有订单不受影响。",
  "tasks-restored":"已恢复到任务列表。草稿仍为草稿，已发布任务需手动恢复领取。",
  reviewed:"处理结果已记录。", saved:"已保存。", published:"课程版本已发布。", "settings-saved":"客服与新人奖励已保存。",
  created:"渠道已开通，招募链接已生成。", started:"已认领付款批次。", paid:"已登记微信付款，批次明细已结清。", "points-issued":"渠道积分已登记兑换。",
};

export default async function Admin({ searchParams }: { searchParams: Promise<Record<string,string|string[]|undefined>> }) {
  const [account, raw] = await Promise.all([currentAccount(), searchParams]);
  if (!account) redirect("/login");
  if (account.role !== "admin") redirect(accountHome(account.role));
  const args: AdminArgs = Object.fromEntries(Object.entries(raw).map(([key,value]) => [key,typeof value === "string" ? value : undefined]));
  const view = args.view && Object.hasOwn(adminTitles,args.view) ? args.view as AdminView : "home";
  if (view === "people" && args.tab === "teams") {
    if (!uuid(args.team)) redirect(adminHref("channels"));
    redirect(adminHref("people", { team: args.team, level: args.level, rate: args.rate, from: args.from, to: args.to, page: args.page }));
  }
  if (view === "settings" && args.tab === "users") {
    redirect(adminHref("accounts", { item: args.item, role: args.role, status: args.status, page: args.page, done: args.done }));
  }
  if (view === "review" && uuid(args.item)) redirect(reviewRoute(args.item));
  if (view === "tasks" && args.item === "settings") redirect("/admin?view=training");
  if (view === "home" || view === "review" || view === "tasks" || view === "people") await recoverExpiredOrders();
  const page = pageNumber(args.page);
  const message = args.done && Object.hasOwn(messages,args.done) ? messages[args.done] : null;
  const recruiting = args.ledger === "channels";
  const channelPoints = args.ledger === "points";
  return <AdminShell account={account} view={view} message={message}>
    {view === "home" ? <OperationsDesk page={page} />
      : view === "deletion" ? <DeletionDesk args={args} page={page} />
      : view === "tasks" ? <TaskDesk args={args} page={page} />
      : view === "customer-orders" ? <CustomerOrderDesk args={args} page={page} />
      : view === "review" ? <ReviewQueueDesk actor={account.id} args={args} page={page} />
      : view === "lessons" ? <LessonDesk args={args} page={page} />
      : view === "people" ? <PeopleDesk args={args} page={page} />
      : view === "channels" ? <ChannelAdmin item={args.item} page={page} />
      : view === "accounts" ? <AllAccounts actor={account} args={args} page={page} />
      : view === "points" ? <PointsDesk account={account} args={args} page={page} />
      : view === "training" ? <CourseDesk item={args.item} page={page} />
      : view === "settings" ? <PlatformSettings args={args} page={page} />
      : view === "training-review" ? <TrainingReviewDesk args={args} page={page} />
      : view === "support" ? <SupportTicketDesk item={args.item} status={args.status} page={page} />
      : view === "materials" ? <MaterialReviewDesk item={args.item} page={page} />
      : <><nav className="actions ledger-nav" aria-label="台账类型">
          <Link className={!recruiting && !channelPoints ? "button" : "button secondary"} aria-current={!recruiting && !channelPoints ? "page" : undefined} href="/admin?view=payouts">用户积分兑换</Link>
          <Link className={recruiting ? "button" : "button secondary"} aria-current={recruiting ? "page" : undefined} href="/admin?view=payouts&ledger=channels">渠道结算</Link>
          <Link className={channelPoints ? "button" : "button secondary"} aria-current={channelPoints ? "page" : undefined} href="/admin?view=payouts&ledger=points">渠道积分兑换</Link>
        </nav>
        {recruiting ? <ChannelPayoutDesk batchesPage={pageNumber(args.batchesPage)} actor={account} batchId={args.batch} owner={args.owner} page={page} />
          : channelPoints ? <ChannelPointIssueDesk args={args} page={page} /> : <PayoutDesk actor={account} page={page} />}</>}
  </AdminShell>;
}
