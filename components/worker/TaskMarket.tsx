import { NumberSearch } from "@/components/NumberSearch";
import { matchesNumber, numberKey } from "@/lib/number-search";
import { CopyNumber } from "@/components/worker/CopyNumber";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import { claimTask } from "@/app/actions";
import type { Account } from "@/lib/auth";
import { uuid } from "@/lib/input";
import { dateTime, money, taskList, type Task } from "@/lib/records";
import { taskEligibleTiers, taskPrice, taskSettlement, taskTiers } from "@/lib/task-terms";
import { claimDurationIssue, pointLabel, pointRate, workerOrders } from "@/lib/workbench";
import { ActionForm } from "@/components/ActionForm";
import { Empty, External, Status } from "@/components/Records";
import { BackLink, Facts, FilterLinks, isVideoUrl, PageHeading, TaskPreview } from "./Primitives";
import { LevelCard, type Progress } from "./LevelCard";
import { WorkspaceDialog } from "./WorkspaceDialog";
import { RevisionNotice } from "./RevisionNotice";
import { DeliveryRules } from "./Delivery";

const hall = "/?view=tasks";
const detailUrl = (id: string) => `${hall}&item=${id}`;
const orderUrl = (id: string) => `/?view=orders&item=${id}`;
const sizes = [12, 20, 40, 60];
const eligible = (task: Task, account?: Account) =>
  account?.role === "worker" && account.tier !== null && taskEligibleTiers(task).includes(account.tier);
const memberPrice = (task: Task, account?: Account) => account?.tier && eligible(task,account) ? taskPrice(task,account.tier) : null;

export async function TaskMarket({ account, progress, item, page, size, filter, query }: {
  query: string; account?: Account; progress?: Progress; item?: string; page?: string; size?: string; filter?: string;
}) {
  const admin = account?.role === "admin";
  const workerId = account?.role === "worker" ? account.id : null;
  if (item !== undefined) {
    const task = uuid(item) ? (await taskList(workerId, false, item))[0] : undefined;
    return task ? <TaskDetail task={task} account={account} progress={progress} /> :
      <><BackLink href={hall}>任务大厅</BackLink><Empty>该任务已下架或超过领取时间。</Empty></>;
  }
  const [tasks, orders] = await Promise.all([taskList(workerId), workerId ? workerOrders(workerId) : []]);
  const listed = tasks.filter(task => !workerId || !account?.tier || eligible(task, account));
  const key = numberKey(query);
  const available = listed.filter(task => task.remaining > 0 && matchesNumber(key, task.code));
  const blocked = Boolean(account?.claim_blocked_until || account?.frozen_until);
  const quota = workerId && account?.tier && !blocked ? progress : undefined;
  const scope = quota ? filter === "all" ? "all" : "claimable" : null;
  const claimable = quota ? available.filter(task => !task.my_order && !claimDurationIssue(task.duration_seconds, quota.remaining)) : available;
  const visible = scope === "claimable" ? claimable : available;
  const blockedByQuota = quota && available.some(task => !task.my_order && claimDurationIssue(task.duration_seconds, quota.remaining));
  const emptyMessage = query && !available.length ? "未找到符合编号的开放任务。" : scope === "claimable" && quota && blockedByQuota
    ? quota.held > 0
      ? `当前剩余 ${quota.remaining} 秒，现有任务超出了剩余额度。手上的任务处理完后，可释放额度。`
      : `当前开放的任务都超过了你的 ${quota.remaining} 秒额度，请等待运营发布更短的任务。`
    : "当前暂无可领取的任务。";
  const revision = orders.find(order => order.status === "rework" && (order.third_return_at || order.first_freeze_at))
    ?? orders.find(order => order.status === "rework");
  const current = revision ?? orders.find(order => ["inspection", "claimed"].includes(order.status));
  const activeTitle = current?.status === "rework" ? "有任务需要修改" : current?.status === "inspection" ? "先检查新领的任务素材" : "继续制作你的白模";
  const perPage = sizes.find(value => String(value) === size) ?? 20;
  const pageCount = Math.max(1, Math.ceil(visible.length / perPage));
  const index = /^\d{1,8}$/.test(page ?? "") ? Math.min(pageCount, Math.max(1, Number(page))) : 1;
  const listUrl = (nextPage: number, nextSize = perPage, nextScope = scope) =>
    `${hall}${nextScope ? `&filter=${nextScope}` : ""}&size=${nextSize}&page=${nextPage}${query ? "&q=" + encodeURIComponent(query) : ""}#tasks`;
  return <>
    <PageHeading title="任务大厅" description="查看可领取的任务、交付要求和预计积分。"
      aside={<Status value={blocked ? "warning" : account?.tier ? "approved" : "info"} label={blocked ? "暂停接单" : admin ? "管理员浏览" : account?.tier ? "接单资格已开通" : "试做通过后可接单"} />} />
    {!admin && !revision && !blocked && <RevisionNotice firstClaim={progress?.firstClaim ?? true} />}
    {revision && <RevisionNotice order={revision} link={orderUrl(revision.id)} />}
    {!admin && <div className="wb-dashboard">
      <section className="wb-feature">
        <Image src="/workbench/frame-model.jpg" fill priority sizes="(max-width: 780px) 100vw, 60vw" alt="" />
        <div><small>我的工作台</small><h2>{current ? activeTitle : blocked ? "查看我的任务" : "选择下一个白模任务"}</h2>
          <p>{current ? current.title : blocked ? "已领取任务的交付时限不变。" : "按可用时长选择任务，领取时锁定本单积分单价。"}</p>
          <Link className="button wb-soft" href={current ? orderUrl(current.id) : account?.tier ? "/?view=orders" : "/?view=training"}>
            {current ? "打开当前任务" : account?.tier ? "查看我的任务" : "进入新人培训"} <ArrowRight size={16} />
          </Link>
        </div>
      </section>
      <LevelCard progress={progress} />
    </div>}
    <section id="tasks" className="wb-section">
      <div className="wb-section-head"><div><h2>任务列表</h2><p>
        {scope === "claimable" ? `${claimable.length} 个当前可领 · 还可领取 ${quota?.remaining} 秒` : `${available.length} 个开放任务`}
      </p></div>
        {visible.length > Math.min(...sizes) && <div className="wb-page-size"><span>每页显示</span>
          <FilterLinks label="每页显示" items={sizes.map(value => ({ title: String(value), href: listUrl(1, value), active: perPage === value }))} />
        </div>}
      </div>
      <NumberSearch view="tasks" query={query} size={perPage} filter={scope ?? undefined} />
      {quota && <FilterLinks label="筛选任务" items={[
        { title: "当前可领", href: listUrl(1, perPage, "claimable"), active: scope === "claimable" },
        { title: "全部开放任务", href: listUrl(1, perPage, "all"), active: scope === "all" },
      ]} />}
      {!visible.length ? <Empty>{emptyMessage}</Empty> : <div key={`${scope}:${perPage}:${index}`} className="wb-task-grid wb-enter">
        {visible.slice((index - 1) * perPage, index * perPage).map(task => {
          const price = memberPrice(task, account);
          const points = task.duration_seconds && progress && eligible(task,account) && taskSettlement(task) !== "cash" ? task.duration_seconds * progress.level.rate : null;
          return <article className="wb-task-card" key={task.id}>
            <Link href={detailUrl(task.id)} className="wb-task-image" aria-label={`查看任务 · ${task.title}`}>
              <TaskPreview url={task.preview_url} compact />
              {task.duration_seconds && <span className="wb-timecode">{task.duration_seconds} 秒</span>}
            </Link>
            <div className="wb-task-body"><small><CopyNumber label="任务编号" value={task.code} /></small>
              <h3><Link href={detailUrl(task.id)}>{task.title}</Link></h3><p>{task.requirements}</p>
            </div>
            <div className="wb-task-foot">
              <div className="wb-task-quote">
                <strong>{admin ? `剩余 ${task.remaining} 个名额` : points ? pointLabel(points) : price !== null ? `可兑换 ${money(price)}` : "培训后可领"}</strong>
                {!admin && task.duration_seconds && <small>剩余 {task.remaining} / {task.capacity} 个名额</small>}
                {quota && !task.my_order && claimDurationIssue(task.duration_seconds, quota.remaining) && <small>超出当前额度</small>}
              </div>
              <Link className="wb-text-link" href={task.my_order ? orderUrl(task.my_order) : detailUrl(task.id)}>{task.my_order ? "查看任务" : "查看任务"} <ArrowRight size={14} /></Link>
            </div>
          </article>;
        })}
      </div>}
      {pageCount > 1 && <nav className="wb-pagination" aria-label="任务分页">
        {index > 1 ? <Link className="button secondary" href={listUrl(index - 1)}><ChevronLeft size={16} />上一页</Link> : <button className="button secondary" disabled><ChevronLeft size={16} />上一页</button>}
        <span>第 {index} / {pageCount} 页</span>
        {index < pageCount ? <Link className="button secondary" href={listUrl(index + 1)}>下一页<ChevronRight size={16} /></Link> : <button className="button secondary" disabled>下一页<ChevronRight size={16} /></button>}
      </nav>}
    </section>
  </>;
}

function TaskDetail({ task, account, progress }: { task: Task; account?: Account; progress?: Progress }) {
  const admin = account?.role === "admin";
  const price = memberPrice(task, account);
  const seconds = task.duration_seconds;
  const mode = taskSettlement(task);
  const points = seconds && progress && mode !== "cash" ? seconds * progress.level.rate : null;
  const problem = task.remaining < 1 ? (seconds ? "任务已被领取。" : "名额已领完。") : !eligible(task,account) ? "当前资格无法领取此任务。"
    : progress ? claimDurationIssue(seconds, progress.remaining) : null;
  const deadline = seconds ? `领取后 ${task.delivery_hours} 小时` : dateTime(task.due_at);
  const terms: [string, string][] = mode === "points" ? [] : admin ? [
    ["基础兑换金额", task.basic_cents === null ? "未设置" : money(task.basic_cents)],
    ["进阶兑换金额", task.pro_cents === null ? "未设置" : money(task.pro_cents)],
  ] : mode === "legacy" ? [] : [["现金金额", price === null ? "通过培训后可见" : money(price)]];
  return <>
    <BackLink href={hall}>任务大厅</BackLink>
    <PageHeading title={task.title} description={<>任务编号 <CopyNumber label="任务编号" value={task.code} /></>} />
    <div className="wb-columns">
      <div className="wb-stack">
        <section className="wb-panel"><TaskPreview url={task.preview_url} />
          <h2>任务要求</h2><p className="verbatim">{task.requirements}</p>
          {!task.preview_url && <p className="meta">领取后可在任务内查看任务素材。</p>}
        </section>
        {seconds && <section className="wb-panel"><h2>交付内容</h2><DeliveryRules /></section>}
      </div>
      <section className="wb-panel">
        <h2>{admin ? "发布信息" : "领取前确认"}</h2>
        <Facts rows={[
          ...(seconds ? [["视频时长", `${seconds} 秒`]] as [string, string][] : []),
          ...(seconds && !admin ? [["在手剩余额度", progress ? `${progress.remaining} 秒` : "登录后查看"]] as [string, string][] : []),
          ["可领名额", `${Math.max(0, task.remaining)} / ${task.capacity}`],
          ["领取资格", taskEligibleTiers(task).map(tier => taskTiers[tier]).join("、")],
          ["结算方式", {points:"纯积分",cash:"现金",legacy:"积分与现金"}[mode]],
          ...terms,
          ...(points && eligible(task,account) && progress ? [["积分单价", pointRate(progress.level.rate)], ["验收积分", pointLabel(points)]] as [string, string][] : []),
          ["领取截止", dateTime(task.claim_until)], ["首次交付", deadline],
        ]} />
        {!admin && !task.my_order && !account?.claim_blocked_until && !account?.frozen_until && <RevisionNotice firstClaim={progress?.firstClaim ?? true} points={mode === "cash" ? null : points ?? undefined} />}
        {admin ? <Link className="button" href={`/admin?view=tasks&item=${task.id}`}>编辑任务</Link>
          : task.my_order ? <Link className="button" href={orderUrl(task.my_order)}>打开我的任务 <ArrowRight size={16} /></Link>
          : account?.claim_blocked_until || account?.frozen_until ? <Link className="button secondary" href="/?view=orders">接单已暂停，查看我的任务</Link>
          : !account ? <Link className="button" href={`/login?task=${task.id}`}>登录查看资格</Link>
            : !account.tier ? <Link className="button" href="/?view=training">前往新人培训</Link>
              : problem ? <div className="notice warning"><p>{problem}</p>
                <Link className="wb-text-link" href={`${hall}&filter=claimable#tasks`}>查看当前可领任务</Link></div>
                : <WorkspaceDialog title="确认领取任务" label="领取任务">
                  <p>{task.title}</p>
                  <Facts rows={[
                    ["首次交付", deadline],
                    ...(mode === "cash" && price !== null ? [["现金金额", money(price)] as [string, string]] : []),
                    ...(seconds && progress && points ? [["领取后在手", `${progress.held + seconds} / ${progress.level.cap} 秒`], ["锁定单价", pointRate(progress.level.rate)], ["验收积分", pointLabel(points)]] as [string, string][] : []),
                  ]} />
                  {seconds && <p>确认后开始计时。首次交付超时将回收任务并扣除 {seconds} 经验。</p>}
                  <RevisionNotice firstClaim={progress?.firstClaim} points={points} />
                  <ActionForm action={claimTask}><input type="hidden" name="id" value={task.id} /><button className="button">确认领取</button></ActionForm>
                </WorkspaceDialog>}
        {task.preview_url && !isVideoUrl(task.preview_url) && <External url={task.preview_url}>打开原片预览</External>}
      </section>
    </div>
  </>;
}
