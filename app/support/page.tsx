import { RowNumber } from "@/components/RowNumber";
import { Pagination } from "@/components/Pagination";
import { pageNumber } from "@/lib/pagination";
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
import { recentSupportTickets, supportReceipt, supportReference, ticketCategories } from "@/lib/support-tickets";
import "./support.css";

export const metadata = { title: "帮助工单" };

export default async function SupportPage({ searchParams }: { searchParams: Promise<{ page?:string; ticket?: string; type?: string }> }) {
  const [account, { ticket, type, page }] = await Promise.all([currentAccount(), searchParams]);
  if (account?.role === "customer") redirect("/customer");
  if (ticket !== undefined && !uuid(ticket)) notFound();
  const receipt = ticket && await supportReceipt(ticket, account?.id ?? null);
  if (ticket && !receipt) notFound();
  const feedback = type === "feedback";
  const recent = !ticket && account ? await recentSupportTickets(account.id,pageNumber(page)) : null;
  return <Workspace account={account} active="help" title="帮助工单" pageKey={ticket ?? (feedback ? "feedback" : "support")}>
    <BackLink href="/?view=help">返回使用帮助</BackLink>
    {receipt ? <>
      <PageHeading title="工单已提交" description={ticketCategories[receipt.category] + " · " + supportReference(receipt.id)} />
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
      <PageHeading title="提交工单" description="遇到问题或想提功能建议，都可以在这里告诉我们。" />
      <section className="wb-panel wb-support-panel">
        <ActionForm action={submitSupportTicket} className="work-form">
          <input type="hidden" name="id" value={randomUUID()} />
          <label>工单类型<select name="category" defaultValue={feedback ? "feedback" : "support"}>
            {Object.entries(ticketCategories).map(([value,label]) => <option key={value} value={value}>{label}</option>)}
          </select></label>
          <label>详细描述（必填）<textarea name="description" maxLength={4000} rows={5} required placeholder="请描述使用场景、遇到的问题或希望增加的功能" /></label>
          <AttachmentInput label="问题图片（选填）" accept="image/png,image/jpeg,image/webp,image/gif" dropzone />
          <label>联系方式（邮箱或手机号）<input type="text" name="contact" maxLength={160} required /></label>
          <button className="button">提交工单 <Send size={16} aria-hidden="true" /></button>
        </ActionForm>
      </section>
      {recent && recent.rows.length > 0 && <section className="wb-section wb-support-panel">
        <div className="wb-section-head"><h2>我的工单</h2></div>
        <div className="wb-list">
          {recent.rows.map((row, index) => <Link key={row.id} className="wb-row-link" href={"/support?ticket=" + row.id}>
            <div><h3><RowNumber index={index} pagination={recent.pagination} />{row.description}</h3><p className="meta">{ticketCategories[row.category]} · {supportReference(row.id)} · {dateTime(row.created_at)}</p></div>
            <Status value={row.resolved_at ? "approved" : "pending"} label={row.resolved_at ? "已处理" : "待处理"} />
          </Link>)}
        </div>
        <Pagination pagination={recent.pagination} />
      </section>}
    </>}
  </Workspace>;
}
