import type { ReactNode } from "react";
import type { PageInfo } from "@/lib/pagination";
import { Empty } from "./Records";
import { Pagination } from "./Pagination";
import "./partner/partner.css";

type ListTableProps = {
  label: string;
  columns: string[];
  rows: { id: string; cells: ReactNode[] }[];
  empty: string;
  pagination?: PageInfo;
  pageParam?: string;
};

export function ListTable({ label, columns, rows, empty, pagination, pageParam }: ListTableProps) {
  return <>
    {!rows.length ? <Empty>{empty}</Empty> :
      <div className="surface partner-table-wrap" tabIndex={0} role="region" aria-label={label}>
        <table className="partner-table" role="table">
          <thead role="rowgroup"><tr role="row">
            {columns.map(title => <th key={title} scope="col" role="columnheader">{title}</th>)}
          </tr></thead>
          <tbody role="rowgroup">{rows.map(row => <tr role="row" key={row.id}>
            {row.cells.map((cell, index) => <td role="cell" key={columns[index]} data-label={columns[index]}>{cell}</td>)}
          </tr>)}</tbody>
        </table>
      </div>}
    {pagination && <Pagination pagination={pagination} param={pageParam} />}
  </>;
}
