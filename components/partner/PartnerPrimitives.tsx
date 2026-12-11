import Link from "next/link";
import type { ReactNode } from "react";
import { Empty, Status } from "@/components/Records";
import { dateTime } from "@/lib/records";
import { queryPath, trainingStates, type QueryArgs, type TrainingState } from "@/lib/partner-members";
import "./partner.css";

export const briefDate = (date: Date | null) => date ? dateTime(date) : "—";

export function TrainingStatus({ value }: { value: TrainingState }) {
  return <Status value={value} label={trainingStates[value]} />;
}

export function PartnerTable({ label, columns, rows, empty }: {
  label: string; columns: string[]; rows: { id: string; cells: ReactNode[] }[]; empty: string;
}) {
  if (!rows.length) return <Empty>{empty}</Empty>;
  return <div className="surface partner-table-wrap" tabIndex={0} role="region" aria-label={label}>
    <table className="partner-table" role="table">
      <thead role="rowgroup"><tr role="row">{columns.map(title => <th key={title} scope="col" role="columnheader">{title}</th>)}</tr></thead>
      <tbody role="rowgroup">{rows.map(row => <tr role="row" key={row.id}>
        {row.cells.map((cell, index) => <td role="cell" key={columns[index]} data-label={columns[index]}>{cell}</td>)}
      </tr>)}</tbody>
    </table>
  </div>;
}

export function PartnerPagination({ href = "/partner", args, page, more }: { href?: string; args: QueryArgs; page: number; more: boolean }) {
  if (page === 1 && !more) return null;
  const path = (target: number) => queryPath(href, { ...args, page: target > 1 ? String(target) : undefined });
  return <nav className="wb-pagination partner-pagination" aria-label="分页">
    {page > 1 && <Link className="button secondary" href={path(page - 1)}>上一页</Link>}
    <span className="meta">第 {page} 页</span>
    {more && <Link className="button secondary" href={path(page + 1)}>下一页</Link>}
  </nav>;
}

export function WindowError({ reversed }: { reversed: boolean }) {
  return reversed && <p className="notice warning" role="alert">结束时间应晚于或等于起始时间。</p>;
}
