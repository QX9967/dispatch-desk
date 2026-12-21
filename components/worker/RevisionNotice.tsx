import Link from "next/link";
import { CircleAlert, ShieldAlert } from "lucide-react";
import { dateTime, type Order } from "@/lib/records";
import { pointLabel } from "@/lib/workbench";
import { Countdown } from "./Countdown";

type Revision = Pick<Order, "title" | "revision_count" | "third_return_at" | "point_tenths" | "net_point_hundredths">;

export function revisionSummary(order: Revision) {
  if (order.third_return_at && order.point_tenths !== null) {
    return `第 3 次打回已扣 ${pointLabel(order.point_tenths / 10)}（10%）`;
  }
  if (order.revision_count >= 3) return `本单已打回 ${order.revision_count} 次，本次不扣分`;
  return `第 ${order.revision_count} 次打回 · 警告，未扣分`;
}

export function RevisionNotice({ order, points, link }: { order?: Revision; points?: number | null; link?: string }) {
  const gross = order ? order.point_tenths : points;
  const deducted = order?.third_return_at && gross != null;
  return <aside className={`notice wb-revision-notice ${deducted ? "danger" : "warning"}`} role={deducted ? "alert" : "status"}>
    <CircleAlert size={19} aria-hidden="true" />
    <div>
      <strong>{link && order && <>「{order.title}」 · </>}{order?.revision_count ? revisionSummary(order) : "交付打回规则"}</strong>
      {deducted ? <p>本单原有 {pointLabel(gross)}，扣后剩余 <b>{pointLabel(order.net_point_hundredths! / 10)}</b>。后续打回不再扣分。</p> :
        gross !== null && (order?.revision_count ?? 0) < 3 && <p>{order?.revision_count === 2 ? "再被打回一次，" : "同一任务前 2 次打回只警告，第 3 次打回"}将扣除本单积分的 <b>10%</b>{gross != null && <>（{pointLabel(gross / 10)}）</>}，每单只扣一次。</p>}
      <p>按领取顺序，连续 3 个任务各被打回至少 3 次，<b>暂停接单 2 天（48 小时）</b>。</p>
      {link && <Link className="wb-text-link" href={link}>查看修改要求与剩余时间</Link>}
    </div>
  </aside>;
}

export function ClaimRestriction({ until }: { until: Date }) {
  const deadline = +new Date(until);
  return <aside className="notice danger wb-revision-notice" role="alert">
    <ShieldAlert size={19} aria-hidden="true" />
    <div>
      <strong>已暂停接单 2 天（48 小时）</strong>
      <p>连续 3 个任务均被打回至少 3 次。暂停期间仍可修改和提交已领取的任务。</p>
      <div className="actions"><b>恢复接单时间 {dateTime(until)}（北京时间）</b>
        <Countdown key={deadline} deadline={deadline} initial={Math.max(0,deadline-Date.now())} />
      </div>
    </div>
  </aside>;
}
