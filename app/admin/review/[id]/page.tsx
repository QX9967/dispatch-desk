import { notFound, redirect } from "next/navigation";
import { accountHome, currentAccount } from "@/lib/auth";
import { adminNavigation } from "@/lib/admin-navigation";
import { uuid } from "@/lib/input";
import { reviewQueue, trainingApplications } from "@/lib/review";
import { recoverExpiredOrders } from "@/lib/workbench";
import { Empty } from "@/components/Records";
import { ReviewBackLink, ReviewDetail } from "@/components/ReviewDetail";
import { Shell } from "@/components/Shell";

export const metadata = { title: "审核详情" };

export default async function ReviewPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ source?: string }>;
}) {
  const [account, { id }, { source }] = await Promise.all([currentAccount(), params, searchParams]);
  if (!account) redirect("/login");
  if (account.role !== "admin") redirect(accountHome(account.role));
  if (!uuid(id)) notFound();
  const training = source === "training";
  if (!training) await recoverExpiredOrders();
  const [item] = training ? (await trainingApplications(id)).rows : await reviewQueue(id);
  return <Shell account={account} tabs={adminNavigation} active={training ? "training-review" : "review"} staff>
    {item ? <ReviewDetail item={item} trainingSource={training} /> : <><ReviewBackLink training={training} /><Empty>未找到审核记录。</Empty></>}
  </Shell>;
}
