import type { ReactNode } from "react";
import { rowNumber, type PageInfo } from "@/lib/pagination";
import { Empty } from "./Records";
import { Pagination } from "./Pagination";
import "./partner/partner.css";

type ListTableProps = {
  label: string;
  columns: string[];
  rows: { id: string; selection?: ReactNode; cells: ReactNode[] }[];
  empty: string;
  pagination?: PageInfo;
  pageParam?: string;
  externalPager?: boolean;
  ascending?: boolean;
};

export function ListTable({ label, columns, rows, empty, pagination, pageParam, externalPager, ascending }: ListTableProps) {
  const selectable = rows.some(row => row.selection != null);
  return <>
    {!rows.length ? <Empty>{empty}</Empty> :
      <div className="surface partner-table-wrap" tabIndex={0} role="region" aria-label={label}>
        <table className="partner-table" role="table">
          <thead role="rowgroup"><tr role="row">
            {selectable && <th scope="col" role="columnheader">选择</th>}
            <th scope="col" role="columnheader" className="list-index">序号</th>
            {columns.map(title => <th key={title} scope="col" role="columnheader">{title}</th>)}
          </tr></thead>
          <tbody role="rowgroup">{rows.map((row, index) => <tr role="row" key={row.id}>
            {selectable && <td role="cell" data-label="选择">{row.selection}</td>}
            <td role="cell" data-label="序号" className="list-index">{rowNumber(index, pagination, ascending)}</td>
            {row.cells.map((cell, index) => <td role="cell" key={columns[index]} data-label={columns[index]}>{cell}</td>)}
          </tr>)}</tbody>
        </table>
      </div>}
    {pagination && !externalPager && <Pagination pagination={pagination} param={pageParam} />}
  </>;
}
