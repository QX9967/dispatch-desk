"use client";

import { Select } from "antd";
import { useState } from "react";
import type { taskOrderOptions } from "@/lib/customer-orders";

export function TaskOrderSelect({ orders, initial }: {
  orders: Awaited<ReturnType<typeof taskOrderOptions>>; initial: string;
}) {
  const [selected, setSelected] = useState(initial);
  const order = orders.find(item => item.id === selected);
  return <>
    <input type="hidden" name="previous_order_id" value={initial} />
    <input type="hidden" name="customer_id" value={order?.customer_id ?? ""} />
    <div className="partner-filter-field">
      <label htmlFor="task-order">关联委托方订单（选填）</label>
      <Select id="task-order" value={selected} onChange={setSelected} virtual={false} options={[
        { value: "", label: "不关联订单" },
        ...orders.map(item => ({ value: item.id, label:
          `${item.status === "completed" ? "【已完成】" : ""}${item.customer_name} · ${item.reference ?? item.id.slice(0, 8).toUpperCase()} · ${item.title}` })),
      ]} />
      <input type="hidden" name="customer_order_id" value={selected} />
    </div>
    {order && <a className="button secondary" href={"/admin?view=customer-orders&item=" + order.id} target="_blank" rel="noreferrer">查看委托要求与素材 ↗</a>}
  </>;
}
