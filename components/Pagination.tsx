"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import type { PageInfo } from "@/lib/pagination";
import "./pagination.css";

type Pager = { resetItem?:boolean; pagination: PageInfo; label?: string; param?: string; anchor?: string };

// Keep query filters and the independent cursor of any second list on this page.
function Controls({ pagination, label = "分页", param = "page", resetItem, anchor }: Pager) {
  const pathname = usePathname();
  const search = useSearchParams();
  const {page, size, total, pages} = pagination;
  function href(target: number) {
    const params = new URLSearchParams(search);
    params.delete("done");
    if (resetItem) params.delete("item");
    if (target === 1) params.delete(param);
    else params.set(param, String(target));
    return pathname + (params.size ? "?" + params : "") + (anchor ? "#" + anchor : "");
  }
  const numbers = new Set([1,pages]);
  const start = Math.max(1,Math.min(page-2,pages-4));
  for (let i=start;i<=Math.min(pages,start+4);i++) numbers.add(i);
  const ordered = [...numbers].sort((a,b)=>a-b);
  return <nav aria-label={label} className="list-pager">
    <span className="list-total">{label !== "分页" && <strong>{label} · </strong>}共 {total} 条<span>，每页 {size} 条</span></span>
    <div className="list-steps">
      {page > 1 ? <Link aria-label="上一页" href={href(page-1)}><ChevronLeft size={17}/><span>上一页</span></Link> :
        <button aria-label="上一页" disabled><ChevronLeft size={17}/><span>上一页</span></button>}
      <div className="list-numbers">
        {ordered.map((n,i) => <span key={n}>
          {n-ordered[i-1]>1 && <span className="list-gap">…</span>}
          {page === n ? <strong aria-current="page">{n}</strong> :
            <Link href={href(n)} aria-label={`第 ${n} 页`} prefetch={false}>{n}</Link>}
        </span>)}
      </div>
      <span className="list-current">{page} / {pages}</span>
      {page < pages ? <Link aria-label="下一页" href={href(page+1)}><span>下一页</span><ChevronRight size={17}/></Link> :
        <button aria-label="下一页" disabled><span>下一页</span><ChevronRight size={17}/></button>}
    </div>
  </nav>;
}

export function Pagination({ secondary, ...primary }: Pager & { secondary?: Pager }) {
  return <div className="list-pager-space"><div className="list-pager-dock">
    <Controls {...primary} />
    {secondary && <Controls {...secondary} />}
  </div></div>;
}
