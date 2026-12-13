"use client";

import { useState } from "react";
import { changeCustomerOrderStatus } from "@/app/customer-order-actions";
import { ActionForm } from "@/components/ActionForm";

export function OrderStatusForm({ id, completed }: { id: string; completed: boolean }) {
  const [checked, setChecked] = useState(completed);
  return <ActionForm action={changeCustomerOrderStatus} className="adm-order-status">
    <input type="hidden" name="id" value={id} />
    <input type="hidden" name="previous_status" value={completed ? "completed" : "incomplete"} />
    <label><input type="checkbox" name="completed" value="yes" checked={checked}
      onChange={event => setChecked(event.target.checked)} />已完成</label>
    <button className="button secondary" disabled={completed === checked}>修改状态</button>
  </ActionForm>;
}
