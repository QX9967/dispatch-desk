import { redirect } from "next/navigation";
import { accountHome, currentAccount } from "@/lib/auth";
import { Shell } from "@/components/Shell";
import { EarningsView, OrdersView, TaskMarket, TrainingView, workerTabs } from "@/components/WorkerViews";

export const dynamic = "force-dynamic";

export default async function Home({ searchParams }: { searchParams: Promise<{ view?: string; item?: string; done?: string }> }) {
  const [account, args] = await Promise.all([currentAccount(), searchParams]);
  if (account && account.role !== "worker") redirect(accountHome(account.role));
  const view = workerTabs.find(t => t.id === args.view)?.id ?? "tasks";
  if (!account && view !== "tasks") redirect("/login");
  return <Shell account={account} tabs={workerTabs} active={view}>
    {args.done === "claimed" && <p className="notice success" role="status">领取成功，订单已建立。</p>}
    {args.done === "submitted" && <p className="notice success" role="status">已提交，可在此查看处理结果。</p>}
    {view === "tasks" ? <TaskMarket account={account} /> : account && (view === "training" ? <TrainingView account={account} />
      : view === "orders" ? <OrdersView account={account} item={args.item} /> : <EarningsView account={account} />)}
  </Shell>;
}
