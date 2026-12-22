import { orderNumber } from "@/lib/workbench";
import { CopyNumber } from "./worker/CopyNumber";

export function TaskNumbers({ code, orderId, copy = false }: { code: string; orderId: string; copy?: boolean }) {
  const claim = orderNumber(orderId);
  return <span className="wb-task-numbers">
    <span>任务编号 {copy ? <CopyNumber label="任务编号" value={code} /> : code}</span>
    <span>领取编号 {copy ? <CopyNumber label="领取编号" value={claim} /> : claim}</span>
  </span>;
}
