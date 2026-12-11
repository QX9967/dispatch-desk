import { notFound, redirect } from "next/navigation";
import { accountHome, currentAccount } from "@/lib/auth";
import { adminNavigation } from "@/lib/admin-navigation";
import { uuid } from "@/lib/input";
import { reviewQueue } from "@/lib/review";
import { recoverExpiredOrders } from "@/lib/workbench";
import { Empty } from "@/components/Records";
import { ReviewBackLink, ReviewDetail } from "@/components/ReviewDetail";
import { Shell } from "@/components/Shell";

export const metadata = { title: "审核详情" };

export default async function ReviewPage({ params }: { params: Promise<{ id: string }> }) {
  const [account, { id }] = await Promise.all([currentAccount(), params]);
  if (!account) redirect("/login");
  if (account.role !== "admin") redirect(accountHome(account.role));
  if (!uuid(id)) notFound();
  await recoverExpiredOrders();
  const [item] = await reviewQueue(id);
  return <Shell account={account} tabs={adminNavigation} active="review" staff>
    {item ? <ReviewDetail item={item} /> : <><ReviewBackLink /><Empty>这条记录已离开待处理列表。</Empty></>}
  </Shell>;
}
