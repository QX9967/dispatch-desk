import { ChangesView } from "@/components/worker/ChangesView";
import { pageNumber } from "@/lib/pagination";
import { numberQuery } from "@/lib/number-search";
import { redirect } from "next/navigation";
import { accountHome, currentAccount } from "@/lib/auth";
import { recoverExpiredOrders, workerLevel } from "@/lib/workbench";
import { Workspace, workspaceTitles } from "@/components/worker/Workspace";
import { PageHeading } from "@/components/worker/Primitives";
import { LevelCard } from "@/components/worker/LevelCard";
import { TaskMarket } from "@/components/worker/TaskMarket";
import { TrainingView } from "@/components/worker/TrainingView";
import { ClaimRestriction } from "@/components/worker/RevisionNotice";
import { OrdersView } from "@/components/worker/OrdersView";
import { AccountView, EarningsView } from "@/components/worker/AccountViews";
import { ManualView } from "@/components/worker/ManualView";
import { MistakesView } from "@/components/worker/MistakesView";
import { HelpView } from "@/components/worker/HelpView";

export const dynamic = "force-dynamic";

const messages = {
  claimed: "领取成功，可在「我的任务」查看。",
  submitted: "已提交，可在此查看处理结果。",
  "material-ok": "素材已确认，可以开始制作。",
  "material-reported": "素材打回申请已提交，交付计时已暂停。",
};

export default async function Home({ searchParams }: {
  searchParams: Promise<{ view?: string; item?: string; done?: string; page?: string; reportsPage?:string; size?: string; filter?: string; q?: string }>;
}) {
  const [account, args] = await Promise.all([currentAccount(), searchParams]);
  const query = numberQuery(args.q);
  const view = args.view && Object.hasOwn(workspaceTitles, args.view) ? args.view as keyof typeof workspaceTitles : "tasks";
  const admin = account?.role === "admin";
  if (account && account.role !== "worker" && !admin) redirect(accountHome(account.role));
  if (!account && ["orders", "changes", "earnings", "levels", "account"].includes(view)) redirect("/login");
  if (account || view === "tasks") await recoverExpiredOrders();
  const progress = account ? await workerLevel(account.id) : undefined;
  const title = args.item && view === "tasks" ? "任务详情" : args.item && view === "orders" ? "交付详情" : workspaceTitles[view];
  const pageKey = view === "tasks" || view === "orders" ? `${view}:${args.item ?? ""}` : view;
  const message = account?.role === "worker" && args.done && Object.hasOwn(messages, args.done) ? messages[args.done as keyof typeof messages] : null;
  const views = {
    training: () => <TrainingView page={pageNumber(args.page)} account={account} justSubmitted={args.done === "submitted"} />,
    tasks: () => <TaskMarket account={account} progress={progress} item={args.item} page={args.page} size={args.size} query={query} filter={args.filter} />,
    changes: () => <ChangesView accountId={account!.id} item={args.item} page={pageNumber(args.page)} filter={args.filter} />,
    orders: () => <OrdersView reportsPage={pageNumber(args.reportsPage)} page={pageNumber(args.page)} accountId={account!.id} item={args.item} query={query} filter={args.filter} justSubmitted={args.done === "submitted"} />,
    earnings: () => <EarningsView page={pageNumber(args.page)} accountId={account!.id} query={query} filter={args.filter} />,
    account: () => <AccountView account={account!} progress={progress} />,
    levels: () => <><PageHeading title="等级与额度" description="通过试做即可接单。净经验决定接单等级、在手时长上限和每秒积分。" /><LevelCard progress={progress} full /></>,
    mistakes: () => <MistakesView accountId={account?.id} admin={admin} />,
    manual: () => <ManualView />,
    help: () => <HelpView />,
  };
  return <Workspace account={account} level={admin ? undefined : progress?.level.title} active={view} title={title} pageKey={pageKey}>
    {message && <p key={args.done} className="notice success wb-notification wb-enter" role="status">{message}</p>}
    {account?.role === "worker" && account.claim_blocked_until && <ClaimRestriction until={account.claim_blocked_until} />}
    {views[view]()}
  </Workspace>;
}
