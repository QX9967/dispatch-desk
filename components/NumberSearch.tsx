import Link from "next/link";
import { numberQuery } from "@/lib/number-search";

export function NumberField({ value, taskOnly, ledger }: { value: unknown; taskOnly?: boolean; ledger?: boolean }) {
  return <label className="adm-member-search">编号搜索
    <input type="search" name="q" defaultValue={numberQuery(value)} maxLength={40}
      placeholder={ledger ? "任务编号、领取编号或内部编号" : taskOnly ? "任务编号" : "任务编号或领取编号"} />
  </label>;
}

export function NumberSearch({ view, query, filter, size }: {
  view: "tasks" | "orders" | "earnings"; query: string; filter?: string; size?: number;
}) {
  const params = new URLSearchParams({ view });
  if (filter) params.set("filter", filter);
  if (size) params.set("size", String(size));
  const anchor = view === "tasks" ? "#tasks" : "";
  return <form key={query} className="wb-number-search" action={"/" + anchor}>
    {Array.from(params, ([key, value]) => <input key={key} type="hidden" name={key} value={value} />)}
    <NumberField value={query} taskOnly={view === "tasks"} ledger={view === "earnings"} />
    <button className="button">搜索</button>
    {query && <Link className="button secondary" href={"/?" + params + anchor}>清空</Link>}
  </form>;
}
