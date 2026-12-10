import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import { claimTask } from "@/app/actions";
import type { Account } from "@/lib/auth";
import { uuid } from "@/lib/input";
import { dateTime, money, taskList, type Task } from "@/lib/records";
import { orderNumber, pointLabel, pointRate, workerOrders } from "@/lib/workbench";
import { ActionForm } from "@/components/ActionForm";
import { Empty, External, Status } from "@/components/Records";
import { BackLink, Facts, FilterLinks, isVideoUrl, PageHeading, TaskPreview } from "./Primitives";
import { LevelCard, type Progress } from "./LevelCard";
import { WorkspaceDialog } from "./WorkspaceDialog";
import { DeliveryRules } from "./Delivery";

const hall = "/?view=tasks";
const detailUrl = (id: string) => `${hall}&item=${id}`;
const orderUrl = (id: string) => `/?view=orders&item=${id}`;
const sizes = [12, 20, 40, 60];
const taskPrice = (task: Task, account?: Account) => account?.tier === "pro" ? task.pro_cents : account?.tier === "basic" ? task.basic_cents : null;

export async function TaskMarket({ account, progress, item, page, size }: {
  account?: Account; progress?: Progress; item?: string; page?: string; size?: string;
}) {
  if (item !== undefined) {
    const task = uuid(item) ? (await taskList(account?.id ?? null, false, item))[0] : undefined;
    return task ? <TaskDetail task={task} account={account} progress={progress} /> :
      <><BackLink href={hall}>任务大厅</BackLink><Empty>该任务已下架或超过领取时间。</Empty></>;
  }
  const [tasks, orders] = await Promise.all([taskList(account?.id ?? null), account ? workerOrders(account.id) : []]);
  const available = tasks.filter(task => task.remaining > 0 && (!account?.tier || taskPrice(task, account)));
  const current = orders.find(order => ["rework", "inspection", "claimed"].includes(order.status));
  const activeTitle = current?.status === "rework" ? "一份作品等你补交" : current?.status === "inspection" ? "先检查新领的任务素材" : "继续制作你的白模";
  const perPage = sizes.find(value => String(value) === size) ?? 20;
  const pageCount = Math.max(1, Math.ceil(available.length / perPage));
  const index = /^\d{1,8}$/.test(page ?? "") ? Math.min(pageCount, Math.max(1, Number(page))) : 1;
  const pageUrl = (value: number) => `${hall}&size=${perPage}&page=${value}#tasks`;
  return <>
    <PageHeading title="任务大厅" description="查看可领取的镜头任务、交付要求和报价。"
      aside={<Status value={account?.tier ? "approved" : "info"} label={account?.tier ? "接单资格已开通" : "试做通过后可接单"} />} />
    <div className="wb-dashboard">
      <section className="wb-feature">
        <Image src="/workbench/frame-model.jpg" fill priority sizes="(max-width: 780px) 100vw, 60vw" alt="" />
        <div><small>我的工作台</small><h2>{current ? activeTitle : "选择下一段白模镜头"}</h2>
          <p>{current ? current.title : "按可用时长选择任务，领取时锁定本单报价。"}</p>
          <Link className="button wb-soft" href={current ? orderUrl(current.id) : account?.tier ? "/?view=orders" : "/?view=training"}>
            {current ? "打开当前订单" : account?.tier ? "查看我的订单" : "进入新人培训"} <ArrowRight size={16} />
          </Link>
        </div>
      </section>
      <LevelCard progress={progress} />
    </div>
    <section id="tasks" className="wb-section">
      <div className="wb-section-head"><div><h2>可领取的镜头任务</h2><p>{available.length} 个开放任务</p></div>
        {available.length > Math.min(...sizes) && <div className="wb-page-size"><span>每页显示</span>
          <FilterLinks label="每页显示" items={sizes.map(value => ({ title: String(value), href: `${hall}&size=${value}#tasks`, active: perPage === value }))} />
        </div>}
      </div>
      {!available.length ? <Empty>当前暂无可领取的任务。</Empty> : <div key={`${perPage}:${index}`} className="wb-task-grid wb-enter">
        {available.slice((index - 1) * perPage, index * perPage).map(task => {
          const price = taskPrice(task, account);
          const points = task.duration_seconds && progress && price !== null ? task.duration_seconds * progress.level.rate : null;
          return <article className="wb-task-card" key={task.id}>
            <Link href={detailUrl(task.id)} className="wb-task-image" aria-label={`查看任务 · ${task.title}`}>
              <TaskPreview url={task.preview_url} compact />
              {task.duration_seconds && <span className="wb-timecode">{task.duration_seconds} 秒</span>}
            </Link>
            <div className="wb-task-body"><small className="mono">WM–{orderNumber(task.id)}</small>
              <h3><Link href={detailUrl(task.id)}>{task.title}</Link></h3><p>{task.requirements}</p>
            </div>
            <div className="wb-task-foot">
              <div className="wb-task-quote">
                <strong>{points ? pointLabel(points) : price !== null ? money(price) : "培训后可领"}</strong>
                {points && price !== null && <small>{money(price)}</small>}
              </div>
              <Link className="wb-text-link" href={task.my_order ? orderUrl(task.my_order) : detailUrl(task.id)}>{task.my_order ? "查看订单" : "查看任务"} <ArrowRight size={14} /></Link>
            </div>
          </article>;
        })}
      </div>}
      {pageCount > 1 && <nav className="wb-pagination" aria-label="任务分页">
        {index > 1 ? <Link className="button secondary" href={pageUrl(index - 1)}><ChevronLeft size={16} />上一页</Link> : <button className="button secondary" disabled><ChevronLeft size={16} />上一页</button>}
        <span>第 {index} / {pageCount} 页</span>
        {index < pageCount ? <Link className="button secondary" href={pageUrl(index + 1)}>下一页<ChevronRight size={16} /></Link> : <button className="button secondary" disabled>下一页<ChevronRight size={16} /></button>}
      </nav>}
    </section>
  </>;
}

function TaskDetail({ task, account, progress }: { task: Task; account?: Account; progress?: Progress }) {
  const price = taskPrice(task, account);
  const seconds = task.duration_seconds;
  const points = seconds && progress ? seconds * progress.level.rate : null;
  const problem = task.remaining < 1 ? "名额已领完。" : price === null ? "当前资格无法领取此任务。"
    : seconds && progress && seconds > progress.remaining ? `在手额度不足，当前还可领取 ${progress.remaining} 秒。` : null;
  const deadline = seconds ? "领取后 24 小时" : dateTime(task.due_at);
  return <>
    <BackLink href={hall}>任务大厅</BackLink>
    <PageHeading title={task.title} description={`任务编号 WM–${orderNumber(task.id)}`} />
    <div className="wb-columns">
      <div className="wb-stack">
        <section className="wb-panel"><TaskPreview url={task.preview_url} />
          <h2>镜头要求</h2><p className="verbatim">{task.requirements}</p>
          {!task.preview_url && <p className="meta">领取后可在订单内查看任务素材。</p>}
        </section>
        {seconds && <section className="wb-panel"><h2>交付内容</h2><DeliveryRules /></section>}
      </div>
      <section className="wb-panel">
        <h2>领取前确认</h2>
        <Facts rows={[
          ...(seconds ? [["视频时长", `${seconds} 秒`], ["在手剩余额度", progress ? `${progress.remaining} 秒` : "登录后查看"]] as [string, string][] : []),
          ["可领名额", `${Math.max(0, task.remaining)} / ${task.capacity}`],
          ["本单报酬", price === null ? "通过培训后可见" : money(price)],
          ...(points && price !== null && progress ? [["积分单价", pointRate(progress.level.rate)], ["验收积分", pointLabel(points)]] as [string, string][] : []),
          ["领取截止", dateTime(task.claim_until)], ["首次交付", deadline],
        ]} />
        {task.my_order ? <Link className="button" href={orderUrl(task.my_order)}>打开我的订单 <ArrowRight size={16} /></Link>
          : !account ? <Link className="button" href={`/login?task=${task.id}`}>登录查看资格</Link>
            : !account.tier ? <Link className="button" href="/?view=training">前往新人培训</Link>
              : problem ? <p className="notice warning">{problem}</p>
                : <WorkspaceDialog title="确认领取任务" label="领取任务">
                  <p>{task.title}</p>
                  <Facts rows={[
                    ["锁定报酬", money(price!)], ["首次交付", deadline],
                    ...(seconds && progress && points ? [["领取后在手", `${progress.held + seconds} / ${progress.level.cap} 秒`], ["锁定单价", pointRate(progress.level.rate)], ["验收积分", pointLabel(points)]] as [string, string][] : []),
                  ]} />
                  {seconds && <p>确认后开始计时。首次交付超时将回收任务并扣除 {seconds} 经验。</p>}
                  <ActionForm action={claimTask}><input type="hidden" name="id" value={task.id} /><button className="button">确认领取</button></ActionForm>
                </WorkspaceDialog>}
        {task.preview_url && !isVideoUrl(task.preview_url) && <External url={task.preview_url}>打开原片预览</External>}
      </section>
    </div>
  </>;
}
