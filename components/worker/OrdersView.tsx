import { RowNumber } from "@/components/RowNumber";
import { ReviewScreenshots } from "@/components/ReviewScreenshots";
import { NumberSearch } from "@/components/NumberSearch";
import { Pagination } from "@/components/Pagination";
import { uuid } from "@/lib/input";
import { TaskNumbers } from "@/components/TaskNumbers";
import Link from "next/link";
import { disputeOrder, submitOrder } from "@/app/actions";
import { ActionForm } from "@/components/ActionForm";
import { Empty, External, Status } from "@/components/Records";
import { dateTime, history, money, settings, type Order } from "@/lib/records";
import { deliveryDeadline, orderNumber, orderReports, pointLabel, pointRate, workerOrder, workerOrders } from "@/lib/workbench";
import { BackLink, Facts, FilterLinks, OrderLink, PageHeading } from "./Primitives";
import { DeliveryForm, DeliveryHistory, DeliveryRules, SubmissionResult } from "./Delivery";
import { MaterialHistory, MaterialPanel } from "./MaterialPanel";
import { RevisionNotice, revisionSummary } from "./RevisionNotice";
import { Countdown } from "./Countdown";
import { CopyNumber } from "./CopyNumber";

const home = "/?view=orders";
const filters = [
  { id: "", title: "全部" },
  { id: "active", title: "待交付", statuses: ["inspection", "claimed", "rework"] },
  { id: "review", title: "待审核", statuses: ["pending", "disputed", "material_review"] },
  { id: "approved", title: "已通过", statuses: ["approved"] },
  { id: "closed", title: "其他", statuses: ["rejected", "cancelled", "material_void", "expired"] },
];
const working = (order: Order) => order.status === "rework" ? "待修改"
  : order.duration_seconds && order.status === "claimed" ? "制作中" : undefined;

export async function OrdersView({ page, reportsPage, accountId, item, filter, query, justSubmitted }: { page: number; reportsPage:number; query: string; accountId: string; item?: string; filter?: string; justSubmitted?: boolean }) {
  if (item !== undefined) {
    const selected = uuid(item) ? await workerOrder(accountId,item) : undefined;
    return selected ? <OrderDetail page={page} reportsPage={reportsPage} order={selected} accountId={accountId} justSubmitted={justSubmitted} /> :
      <><BackLink href={home}>我的任务</BackLink><Empty>找不到该任务。</Empty></>;
  }
  const active = filters.find(group => group.id === filter) ?? filters[0];
  const { rows: visible, pagination } = await workerOrders(accountId,page,active.statuses,query);
  return <>
    <PageHeading title="我的任务" description="查看素材状态、交付截止和审核结果。"
      aside={<Link className="button secondary" href="/?view=tasks">去任务大厅</Link>} />
    <NumberSearch view="orders" query={query} filter={active.id} />
    <FilterLinks label="筛选任务" items={filters.map(group => ({
      title: group.title, href: `${home}&filter=${group.id}&q=${encodeURIComponent(query)}`, active: active.id === group.id,
    }))} />
    {visible.length ? <section key={active.id} className="wb-list wb-enter" aria-label="任务列表">{visible.map((order, index) =>
      <OrderLink key={order.id} href={`${home}&item=${order.id}`}>
        <div><RowNumber index={index} pagination={pagination} /><small className="mono"><TaskNumbers code={order.code} orderId={order.id} /></small><h2>{order.title}</h2>
          {(order.status === "rework" || order.third_return_at || order.first_freeze_at) && <p className={order.third_return_at ? "wb-deduction" : "wb-warning"}>{revisionSummary(order)}</p>}
          <p className="meta">{["material_review", "pending"].includes(order.status) ? "审核中 · 交付计时已暂停" :
            `${order.status === "rework" ? "修改" : "交付"}截止 ${dateTime(deliveryDeadline(order))}`}</p>
        </div>
        <Status value={order.status} label={working(order)} />
      </OrderLink>)}</section> : <Empty>{query || active.id ? "当前没有符合条件的任务。" : "还没有领取任务。"}</Empty>}
    <Pagination pagination={pagination} />
  </>;
}

async function OrderDetail({ accountId, order, justSubmitted,page,reportsPage }: { page:number; reportsPage:number; accountId: string; order: Order; justSubmitted?: boolean }) {
  const [records, config, reports] = await Promise.all([
    history(accountId, order.id,page), settings(), orderReports(order.id,reportsPage),
  ]);
  const now = Date.now();
  const deadline = deliveryDeadline(order);
  const open = now < +new Date(deadline);
  const submit = ["claimed", "rework"].includes(order.status);
  const showRules = submit || order.status === "inspection" || Boolean(order.third_return_at || order.first_freeze_at);
  const deadlineLabel = order.status === "rework" ? "修改截止" : "交付截止";
  return <>
    <BackLink href={home}>我的任务</BackLink>
    <PageHeading title={order.title} description={`领取编号 ${orderNumber(order.id)} · 交付详情`}
      aside={<Status value={order.status} label={working(order)} />} />
    <div className="wb-columns">
      <div className="wb-stack">
        {showRules && <RevisionNotice order={order} />}
        {(order.resolution || order.status === "rework") && <div className="notice warning">
          {order.status === "rework" && <div className="row-head wb-revision">
            <strong>修改要求</strong>
            {open && <span>剩余时间 <Countdown key={String(deadline)} deadline={+new Date(deadline)} initial={+new Date(deadline) - now} /></span>}
          </div>}
          <p className="verbatim">{order.resolution}</p>
          {order.status === "rework" && <><ReviewScreenshots ids={records.latest?.screenshots} /><Link className="wb-text-link" href={"/?view=changes&item="+order.id}>到修改中心查看标注和修改方法</Link></>}
          {order.status === "rework" && <small>{deadlineLabel} {dateTime(deadline)}（北京时间）</small>}
        </div>}
        {order.appeal_note && <div className="notice info"><strong>申诉说明</strong><p className="verbatim">{order.appeal_note}</p></div>}
        <MaterialPanel order={order} latestReport={reports.latest} now={now} />
        {submit && (open ? <DeliveryForm action={submitOrder} orderId={order.id} label={order.status === "rework" ? "修改后重新提交" : "提交任务成果"} />
          : <p className="notice warning">{deadlineLabel}时间已过。</p>)}
        {order.status === "pending" && <p className="notice info">成果已提交。审核要求修改时，这里会显示具体意见和重新提交入口。</p>}
        {order.status === "rejected" && <section className="wb-panel"><h2>申请交付复核</h2>
          <ActionForm action={disputeOrder} className="work-form">
            <input type="hidden" name="id" value={order.id} />
            <label>复核说明<textarea name="note" rows={3} required maxLength={1000} /></label>
            <button className="button secondary">提交复核申请</button>
          </ActionForm>
        </section>}
        <DeliveryHistory records={records} withPager={!reports.pagination.total} />
        <MaterialHistory reports={reports.rows} pagination={reports.pagination} />
        {reports.pagination.total > 0 && <Pagination pagination={reports.pagination} param="reportsPage" label="素材复核"
          secondary={records.pagination.total ? {pagination:records.pagination,label:"提交记录",anchor:"submission-history"} : undefined} />}
      </div>
      <aside className="wb-stack">
        <section className="wb-panel">
          <h2>本单约定</h2>
          <Facts rows={[
            ["任务编号", <CopyNumber value={order.code} label="任务编号" />],
            ["领取编号", <CopyNumber value={orderNumber(order.id)} label="领取编号" />],
            ["领取时间", dateTime(order.created_at)],
            ...(order.duration_seconds && order.point_tenths !== null ? [
              ["视频时长", `${order.duration_seconds} 秒`],
              ["积分单价", pointRate(order.point_tenths / order.duration_seconds)],
              ...(order.third_return_at ? [
                ["原任务积分", pointLabel(order.point_tenths)],
                ["打回扣分（10%）", "−" + pointLabel(order.point_tenths / 10)],
              ] : []),
              ["本单积分", pointLabel(order.net_point_hundredths! / 10)],
            ] as [string, string][] : []),
            ...(order.point_tenths === null ? [["兑换金额", money(order.amount_cents)] as [string, string]] : []),
            [deadlineLabel, ["material_review", "pending"].includes(order.status) ? "计时已暂停" : dateTime(deadline)],
          ]} />
          <p className="verbatim">{order.requirements}</p>
          {order.material_url && <External url={order.material_url}>打开项目素材</External>}
          {order.status === "approved" && <Link className="wb-text-link" href={order.point_tenths === null ? "/?view=earnings&filter=money" : "/?view=earnings"}>查看积分与兑换</Link>}
        </section>
        {order.duration_seconds && <section className="wb-panel"><h2>交付要求</h2><DeliveryRules rubric={config.rubric_url} /></section>}
      </aside>
    </div>
    <SubmissionResult kind="order" status={order.status} statusLabel={working(order)} records={records}
      revision={order.revision_count > 0 && <RevisionNotice order={order} />}
      justSubmitted={justSubmitted} resolution={order.status !== "pending" ? order.resolution : null} deadline={deadline} />
  </>;
}
