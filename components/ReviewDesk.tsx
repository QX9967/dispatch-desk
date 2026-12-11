import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { dateTime } from "@/lib/records";
import { pointLabel } from "@/lib/workbench";
import { reviewQueue, reviewRoute, reviewStatusLabel } from "@/lib/review";
import { Empty, Status } from "./Records";
import "./review.css";

export async function ReviewDesk() {
  const queue = await reviewQueue();
  return <>
    <div className="page-heading">
      <div><h1>审核工作台</h1><p>处理新人试做、订单验收和超时交付。</p></div>
      <span className="count">{queue.length} 项待处理</span>
    </div>
    {queue.length === 0 ? <Empty>当前没有待处理的试做或订单。</Empty> :
      <section className="surface review-queue" aria-label="待审核列表">
        <div className="review-row review-row-header" aria-hidden="true">
          <span>审核事项</span><span>类型</span><span>创建时间</span><span>积分</span><span>状态</span><span />
        </div>
        <ul>{queue.map(item => <li key={item.id}>
          <Link className="review-row" href={reviewRoute(item.id)}>
            <div className="review-row-subject"><strong>{item.title}</strong><small>{item.username}</small></div>
            <span className="review-row-kind">{item.kind === "training" ? "试做" : "订单"}</span>
            <time className="review-row-date" dateTime={new Date(item.date).toISOString()}>{dateTime(item.date)}</time>
            <span className="review-row-amount">{item.point_tenths === null ? "—" : pointLabel(item.point_tenths)}</span>
            <Status value={item.status} label={reviewStatusLabel(item)} />
            <ChevronRight size={17} aria-hidden="true" />
          </Link>
        </li>)}</ul>
      </section>}
  </>;
}
