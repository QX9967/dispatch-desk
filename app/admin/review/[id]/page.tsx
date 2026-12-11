import { notFound, redirect } from "next/navigation";
import { accountHome, currentAccount } from "@/lib/auth";
import { orderReview } from "@/lib/admin-review";
import { canStaff, isStaff } from "@/lib/platform-access";
import { uuid } from "@/lib/input";
import { trainingApplications } from "@/lib/review";
import { recoverExpiredOrders } from "@/lib/workbench";
import { Empty } from "@/components/Records";
import { ReviewBackLink, ReviewDetail } from "@/components/ReviewDetail";
import { AdminShell } from "@/components/admin/AdminShell";

export const metadata = { title: "审核详情" };

export default async function ReviewPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ source?: string; done?: string }>;
}) {
  const [account, { id }, { source, done }] = await Promise.all([currentAccount(), params, searchParams]);
  if (!account) redirect("/login");
  if (!isStaff(account)) redirect(accountHome(account.role));
  if (!uuid(id)) notFound();
  if (!canStaff(account,"review")) return <AdminShell account={account} view="review"><Empty>审核中心未向当前账号开放。</Empty></AdminShell>;
  const training = source === "training";
  if (!training) await recoverExpiredOrders();
  const order = training ? undefined : await orderReview(id,source);
  const [application] = !order && (!source || training) ? (await trainingApplications(id)).rows : [];
  const item = order ?? application;
  const kind = application ? "training" : source;
  return <AdminShell account={account} view="review" message={done === "reviewed" ? "处理结果已记录。" : null}>
    {item ? <ReviewDetail item={item} order={order} source={kind} channel={application?.channel_name} /> :
      <><ReviewBackLink source={kind} /><Empty>未找到审核记录。</Empty></>}
  </AdminShell>;
}
