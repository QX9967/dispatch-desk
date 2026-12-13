"use client";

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
    <label>关联委托方订单（选填）
      <select name="customer_order_id" value={selected} onChange={event => setSelected(event.target.value)}>
        <option value="">不关联订单</option>
        {orders.map(item => <option key={item.id} value={item.id}>
          {item.status === "completed" ? "【已完成】" : ""}{item.customer_name} · {item.reference ?? item.id.slice(0, 8).toUpperCase()} · {item.title}
        </option>)}
      </select>
    </label>
    {order && <a className="adm-link" href={"/admin?view=customer-orders&item=" + order.id} target="_blank" rel="noreferrer">查看委托要求与素材 ↗</a>}
  </>;
}
