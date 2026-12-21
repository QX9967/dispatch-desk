import { rowNumber, type PageInfo } from "@/lib/pagination";

export function RowNumber({ index, pagination }: { index: number; pagination?: PageInfo }) {
  const number = rowNumber(index, pagination);
  return <span className="row-number" title={`序号 ${number}`}>{number}</span>;
}
