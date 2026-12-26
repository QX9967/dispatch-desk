import { pageNumber } from "@/lib/pagination";
import { notFound, redirect } from "next/navigation";
import { accountHome, currentAccount } from "@/lib/auth";
import { orderReview } from "@/lib/admin-review";
import { uuid } from "@/lib/input";
import { trainingApplications } from "@/lib/review";
import { recoverExpiredOrders } from "@/lib/workbench";
import { Empty } from "@/components/Records";
import { ReviewBackLink, ReviewDetail } from "@/components/ReviewDetail";
import { AdminShell } from "@/components/admin/AdminShell";

export const metadata = { title: "审核详情" };

export default async function ReviewPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ page?: string; source?: string; done?: string; batch?:string; version?:string; round?:string; filters?:string }>;
}) {
  const [account, { id }, { source, done, page, batch, version, round, filters }] = await Promise.all([currentAccount(), params, searchParams]);
  if (!account) redirect("/login");
  if (account.role !== "admin") redirect(accountHome(account.role));
  if (!uuid(id)) notFound();
  const training = source === "training";
  if (!training) await recoverExpiredOrders();
  const order = training ? undefined : await orderReview(id,source);
  const [application] = !order && (!source || training) ? (await trainingApplications(id)).rows : [];
  const item = order ?? application;
  const kind = application ? "training" : source;
  return <AdminShell account={account} view="review" message={done==="reopened"?"已恢复待审，原意见和标注已存入草稿。":done === "reviewed" ? "处理结果已记录。" : null}>
    {item ? <ReviewDetail actor={account.id} batchId={batch} version={version} round={round} filters={filters} page={pageNumber(page)} item={item} order={order} source={kind} channel={application?.channel_name} /> :
      <><ReviewBackLink source={kind} /><Empty>未找到审核记录。</Empty></>}
  </AdminShell>;
}
