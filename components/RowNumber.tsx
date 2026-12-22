import { rowNumber, type PageInfo } from "@/lib/pagination";

export function RowNumber({ index, pagination, ascending }: { index: number; pagination?: PageInfo; ascending?: boolean }) {
  const number = rowNumber(index, pagination, ascending);
  return <span className="row-number" title={`序号 ${number}`}>{number}</span>;
}
