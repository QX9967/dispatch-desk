import { RowAction } from "@/components/RowAction";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FileDown } from "lucide-react";
import { resolveSupportTicket } from "@/app/support-actions";
import { uuid } from "@/lib/input";
import { dateTime } from "@/lib/records";
import { supportQueue, supportReference, supportTicket, ticketCategories } from "@/lib/support-tickets";
import { ActionForm } from "./ActionForm";
import { Status } from "./Records";
import { PartnerPagination, PartnerTable } from "./partner/PartnerPrimitives";

const desk = "/admin?view=support";
const filters = [["open", "待处理"], ["resolved", "已处理"], ["all", "全部"]] as const;

function TicketStatus({ resolved }: { resolved: boolean }) {
  return <Status value={resolved ? "approved" : "pending"} label={resolved ? "已处理" : "待处理"} />;
}

export async function SupportTicketDesk({ item, status, page }: { item?: string; status?: string; page: number }) {
  const active = filters.find(([key]) => key === status)?.[0] ?? "open";
  if (item !== undefined) {
    if (!uuid(item)) notFound();
    const ticket = await supportTicket(item);
    if (!ticket) notFound();
    const attachment = "/files/" + ticket.id + "?support=1";
    return <>
      <Link className="button secondary review-back" href={desk + "&status=" + active}>返回工单列表</Link>
      <div className="page-heading">
        <div><h1>{supportReference(ticket.id)}</h1><p>{dateTime(ticket.created_at)} · {ticket.username ?? "游客"}</p></div>
        <TicketStatus resolved={Boolean(ticket.resolved_at)} />
      </div>
      <div className="review-layout">
        <section className="surface body-section">
          <h2>{ticketCategories[ticket.category]}</h2>
          <p className="meta">联系方式 <strong>{ticket.contact}</strong></p>
          <p className="verbatim">{ticket.description}</p>
          {ticket.attachment_name && <>
            <a className="button secondary" href={attachment + "&preview=1"} target="_blank" rel="noreferrer">打开问题图片</a>
            <a className="button secondary" href={attachment}><FileDown size={16} aria-hidden="true" />{ticket.attachment_name}</a>
          </>}
        </section>
        <section className="surface body-section">
          <h2>工单处理</h2>
          {ticket.resolved_at ? <>
            <p className="meta">{dateTime(ticket.resolved_at)} · {ticket.operator}</p>
            <p className="verbatim">{ticket.resolution}</p>
          </> : <ActionForm action={resolveSupportTicket} className="work-form">
            <input type="hidden" name="id" value={ticket.id} />
            <label>处理说明<textarea name="resolution" maxLength={4000} rows={5} required /></label>
            <button className="button">标记为已处理</button>
          </ActionForm>}
        </section>
      </div>
    </>;
  }

  const { rows, more } = await supportQueue(active, page);
  return <>
    <div className="page-heading"><div><h1>工单管理</h1><p>处理用户求助和功能建议。</p></div></div>
    <nav className="actions ledger-nav" aria-label="工单状态">
      {filters.map(([key, title]) => <Link key={key} href={desk + "&status=" + key} className={key === active ? "button" : "button secondary"}
        aria-current={key === active ? "page" : undefined}>{title}</Link>)}
    </nav>
    <PartnerTable label="帮助工单" columns={["工单编号", "类型", "问题", "提交人", "提交时间", "状态", "操作"]}
      rows={rows.map(row => ({ id: row.id, cells: [
        supportReference(row.id), ticketCategories[row.category],
        row.description.length > 76 ? row.description.slice(0, 76) + "…" : row.description, row.username ?? "游客",
        dateTime(row.created_at), <TicketStatus resolved={Boolean(row.resolved_at)} />,
        <RowAction action={row.resolved_at ? "view" : "review"} href={desk + "&status=" + active + "&item=" + row.id} label={(row.resolved_at ? "查看工单 " : "处理工单 ")+supportReference(row.id)} />,
      ] }))} empty="当前没有符合条件的工单。" />
    <PartnerPagination href="/admin" args={{ view: "support", status: active }} page={page} more={more} />
  </>;
}
