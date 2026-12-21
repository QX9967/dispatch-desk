import { pageNumber } from "@/lib/pagination";
import { notFound, redirect } from "next/navigation";
import { currentAccount } from "@/lib/auth";
import { uuid } from "@/lib/input";
import { workerReferral } from "@/lib/recruiting";
import { TrainingView } from "@/components/worker/TrainingView";
import { Workspace } from "@/components/worker/Workspace";

export const metadata = { title: "成员学习" };

export default async function LearningPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ page?:string; done?: string }>;
}) {
  const [{ id }, account, { done,page }] = await Promise.all([params, currentAccount(), searchParams]);
  if (!uuid(id)) notFound();
  if (!account) redirect("/login?learn=" + id);
  if (account.role !== "worker" || account.id !== id.toLowerCase() || !await workerReferral(account.id)) notFound();
  return <Workspace account={account} active="training" title="成员学习" pageKey={id}>
    {done === "submitted" && <p className="notice success wb-notification" role="status">试做已提交，可在此查看审核结果。</p>}
    <TrainingView page={pageNumber(page)} account={account} learning justSubmitted={done === "submitted"} />
  </Workspace>;
}
