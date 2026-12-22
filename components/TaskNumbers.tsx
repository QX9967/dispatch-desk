import { orderNumber } from "@/lib/workbench";
import { isDemoTask } from "@/lib/demo-records";
import { CopyNumber } from "./worker/CopyNumber";

export function DemoBadge({ code }: { code: string }) {
  return isDemoTask(code) ? <span className="status info">演示数据</span> : null;
}

export function TaskNumbers({ code, orderId, copy = false }: { code: string; orderId: string; copy?: boolean }) {
  const claim = orderNumber(orderId);
  return <span className="wb-task-numbers">
    <DemoBadge code={code} />
    <span>任务编号 {copy ? <CopyNumber label="任务编号" value={code} /> : code}</span>
    <span>领取编号 {copy ? <CopyNumber label="领取编号" value={claim} /> : claim}</span>
  </span>;
}
