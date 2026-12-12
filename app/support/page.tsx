import { randomUUID } from "node:crypto";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Send } from "lucide-react";
import { submitSupportTicket } from "@/app/support-actions";
import { ActionForm } from "@/components/ActionForm";
import { AttachmentInput } from "@/components/AttachmentInput";
import { Status } from "@/components/Records";
import { BackLink, PageHeading } from "@/components/worker/Primitives";
import { Workspace } from "@/components/worker/Workspace";
import { currentAccount } from "@/lib/auth";
import { uuid } from "@/lib/input";
import { dateTime } from "@/lib/records";
import { recentSupportTickets, supportReceipt, supportReference } from "@/lib/support-tickets";
import "./support.css";

export const metadata = { title: "帮助工单" };

export default async function SupportPage({ searchParams }: { searchParams: Promise<{ ticket?: string }> }) {
  const [account, { ticket }] = await Promise.all([currentAccount(), searchParams]);
  if (account?.role === "customer") redirect("/customer");
  if (ticket !== undefined && !uuid(ticket)) notFound();
  const receipt = ticket && await supportReceipt(ticket, account?.id ?? null);
  if (ticket && !receipt) notFound();
  const recent = !ticket && account ? await recentSupportTickets(account.id) : [];
  return <Workspace account={account} active="help" title="帮助工单" pageKey={ticket ?? "support"}>
    <BackLink href="/?view=help">返回使用帮助</BackLink>
    {receipt ? <>
      <PageHeading title="工单已提交" description={supportReference(receipt.id)} />
      <section className="wb-panel wb-support-panel">
        <div className="row-head"><h2>处理状态</h2>
          <Status value={receipt.resolved_at ? "approved" : "pending"} label={receipt.resolved_at ? "已处理" : "待处理"} />
        </div>
        <p>提交时间 {dateTime(receipt.created_at)}（北京时间）</p>
        {receipt.resolved_at ? <p>处理时间 {dateTime(receipt.resolved_at)}（北京时间）</p> : <p>客服可以使用你填写的邮箱或手机号联系你。</p>}
        {receipt.resolution && <div><h3>处理说明</h3><p className="verbatim">{receipt.resolution}</p></div>}
        <Link className="wb-text-link" href="/support">提交其他问题</Link>
      </section>
    </> : <>
      <PageHeading title="提交工单" description="描述遇到的问题。有截图时可以一并上传。" />
      <section className="wb-panel wb-support-panel">
        <ActionForm action={submitSupportTicket} className="work-form">
          <input type="hidden" name="id" value={randomUUID()} />
          <label>问题描述（必填）<textarea name="description" maxLength={4000} rows={5} required placeholder="写明在哪个页面、进行了什么操作、看到了什么结果" /></label>
          <AttachmentInput label="问题图片（选填）" accept="image/png,image/jpeg,image/webp,image/gif" dropzone />
          <label>联系方式（邮箱或手机号）<input type="text" name="contact" maxLength={160} required /></label>
          <button className="button">提交工单 <Send size={16} aria-hidden="true" /></button>
        </ActionForm>
      </section>
      {recent.length > 0 && <section className="wb-section wb-support-panel">
        <div className="wb-section-head"><h2>我的工单</h2></div>
        <div className="wb-list">
          {recent.map(row => <Link key={row.id} className="wb-row-link" href={"/support?ticket=" + row.id}>
            <div><h3>{row.description}</h3><p className="meta">{supportReference(row.id)} · {dateTime(row.created_at)}</p></div>
            <Status value={row.resolved_at ? "approved" : "pending"} label={row.resolved_at ? "已处理" : "待处理"} />
          </Link>)}
        </div>
      </section>}
    </>}
  </Workspace>;
}
