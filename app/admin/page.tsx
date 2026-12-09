import { redirect } from "next/navigation";
import { currentAccount } from "@/lib/auth";
import { Shell } from "@/components/Shell";
import { adminTabs, PayoutDesk, ReviewDesk, TaskDesk } from "@/components/AdminViews";

export const metadata = { title: "运营工作台" };

export default async function Admin({ searchParams }: { searchParams: Promise<{ view?: string; done?: string; item?: string; q?: string }> }) {
  const [account, args] = await Promise.all([currentAccount(), searchParams]);
  if (!account) redirect("/login");
  if (account.role === "worker") redirect("/");
  const tabs = account.role === "payer" ? adminTabs.filter(t => t.id === "payouts") : adminTabs;
  const view = tabs.find(t => t.id === args.view)?.id ?? tabs[0].id;
  return <Shell account={account} tabs={tabs} active={view} staff>
    {(args.done === "reviewed" || args.done === "saved") && <p className="notice success" role="status">{args.done === "reviewed" ? "处理结果已记录。" : "已保存。"}</p>}
    {view === "tasks" ? <TaskDesk item={args.item} /> : view === "payouts" ? <PayoutDesk actor={account} query={args.q} /> : <ReviewDesk item={args.item} />}
  </Shell>;
}
