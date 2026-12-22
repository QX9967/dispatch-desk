import { queryPage } from "@/lib/pagination";
import { RowAction } from "@/components/RowAction";
import { DemoBadge } from "@/components/TaskNumbers";
import { NumberField } from "@/components/NumberSearch";
import Link from "next/link";
import { Film, Plus, Trash2 } from "lucide-react";
import { manageTaskDeletion, saveTask, setTaskAvailability } from "@/app/actions";
import { BatchSelection, RowCheck } from "./BatchSelection";
import { ActionForm } from "@/components/ActionForm";
import { Empty, External, Status } from "@/components/Records";
import { TaskScheduleFields } from "@/components/TaskDeadlineFields";
import { FilterSelect, FilterTheme } from "@/components/partner/PartnerFilters";
import { durationLabel, taskPreviewUrl } from "@/lib/task-video";
import { AssetReviewHistory } from "./AssetReviewHistory";
import { db } from "@/lib/db";
import { platformCustomerOrder, taskOrderOptions } from "@/lib/customer-orders";
import { uuid } from "@/lib/input";
import { dateTime, money, platformTaskPage, taskById, type Task } from "@/lib/records";
import { levels, orderNumber } from "@/lib/workbench";
import { taskEligibleTiers, taskSettlement, taskTiers } from "@/lib/task-terms";
import { TaskEditorPreview } from "./TaskEditorPreview";
import { TaskOrderSelect } from "./TaskOrderSelect";
import { TaskSettlementFields } from "./TaskSettlementFields";
import { adminHref } from "./AdminShell";
import { AdminFilters, AdminHeading, AdminTable, Back, type AdminArgs } from "./AdminPrimitives";

const states = { draft:"草稿", live:"开放领取", claimed:"交付中", paused:"已下架", closed:"已结束", deleted:"已删除" } as const;
function taskState(task: Task) {
  if (task.deleted_at) return "deleted";
  if (task.is_draft) return "draft";
  if (task.in_progress && (!task.active || task.remaining <= 0 || new Date(task.claim_until) <= new Date())) return "claimed";
  if (!task.active) return "paused";
  if (task.remaining <= 0 || new Date(task.claim_until) <= new Date()) return "closed";
  return "live";
}

const taskPath = (item?: string, edit?: string) => adminHref("tasks",{item,edit});
const video = (url: string) => /\.mp4(?:[?#]|$)/i.test(url);

function DeleteDraft({ task }: { task: Task }) {
  return <ActionForm action={manageTaskDeletion} confirm={`确认将草稿「${task.title}」移至「已删除」？可随时恢复。`}>
    <input type="hidden" name="operation" value="delete-draft" />
    <input type="hidden" name="id" value={task.id} />
    <button className="button secondary">删除草稿</button>
  </ActionForm>;
}

function TaskMedia({ url, title }: { url: string | null; title: string }) {
  if (!url) return <div className="wb-task-preview"><Film size={28} aria-hidden="true" /><span>暂无预览</span></div>;
  if (video(url)) return <>
    <video className="adm-asset" controls playsInline preload="metadata" src={taskPreviewUrl(url)} aria-label={title} />
    {taskPreviewUrl(url) !== url && <External url={url}>查看原片</External>}
  </>;
  if (/\.(png|jpe?g|webp|gif|avif)(?:[?#]|$)/i.test(url)) return <img className="adm-asset" src={url} alt={title} />;
  return <External url={url}>打开原片预览</External>;
}

async function TaskEditor({ task }: { task?: Task }) {
  const orders = await taskOrderOptions();
  return <>
    <Back href={taskPath(task?.id)}>{task ? "返回任务详情" : "返回任务列表"}</Back>
    <AdminHeading title={task ? "编辑任务" : "新建任务"}>{task?.is_draft && <DeleteDraft task={task} />}</AdminHeading>
    <TaskEditorPreview key={task?.id ?? "new"} initial={{
      claimed: task ? task.capacity - task.remaining : 0,
      claimUntil: task && !task.is_draft ? dateTime(task.claim_until) : undefined,
      title:task?.title ?? "",videoMs:task?.video_duration_ms ?? (task?.duration_seconds ? task.duration_seconds * 1000 : null),
      video:task?.preview_url ?? null,archive:task?.material_url ?? null}}>
        <ActionForm key={task?.id ?? "new"} action={saveTask} className="work-form adm-task-form">
          {task && <input type="hidden" name="id" value={task.id} />}
          <h2>任务基本信息</h2>
          <label>任务标题<input name="title" required maxLength={100} defaultValue={task?.title} /></label>
          <TaskOrderSelect orders={orders} initial={task?.customer_order_id ?? ""} />
          <label>执行要求与验收标准<textarea name="requirements" required maxLength={3000} rows={4} defaultValue={task?.requirements} /></label>
          <TaskSettlementFields initialTiers={task ? taskEligibleTiers(task) : ["basic"]} />
          {task && taskSettlement(task) !== "points" && <p className="notice warning">保存后，新领取的订单将按纯积分结算，已领取订单不变。</p>}
          <TaskScheduleFields capacity={task?.capacity ?? 1} claimHours={task?.claim_hours ?? 6}
            claimUntil={task && !task.is_draft ? dateTime(task.claim_until) : undefined} deliveryHours={task?.delivery_hours ?? 12} />
          <h2>任务素材</h2>
          <div className="form-grid">
            <label>原片视频（MP4）<input name="task_video" type="file" accept=".mp4" /></label>
            <label>任务素材（ZIP）<input name="task_archive" type="file" accept=".zip" /></label>
          </div>
          <p className="form-note">原片时长自动读取，计分时四舍五入到整秒，最少 1 秒。新人可领 {levels[0].cap} 秒以内的任务。文件合计不超过 100 MB。</p>
          <div className="actions">
            {(!task || task.is_draft) && <button className="button secondary" name="intent" value="draft">保存草稿</button>}
            <button className="button" name="intent" value="publish">{task && !task.is_draft ? "保存更改" : "发布任务"}</button>
          </div>
        </ActionForm>
    </TaskEditorPreview>
  </>;
}

async function TaskDetail({ task, page }: { task: Task; page:number }) {
  const state = taskState(task);
  const order = task.customer_order_id ? await platformCustomerOrder(task.customer_order_id) : null;
  const {rows:orders,pagination} = await queryPage<{ id:string; username:string; status:string; created_at:Date }>(await db(), page,
    "SELECT o.id,a.username,o.status,o.created_at FROM orders o JOIN accounts a ON a.id=o.account_id WHERE o.task_id=$1 ORDER BY o.created_at DESC,o.id",
    [task.id]);
  return <>
    <Back href={task.deleted_at ? adminHref("tasks",{status:"deleted"}) : taskPath()} />
    <AdminHeading title={task.title} summary={"任务编号 " + task.code}>
      <DemoBadge code={task.code} />
      <Status value={state === "live" ? "approved" : "pending"} label={states[state]} />
      {task.deleted_at ? <ActionForm action={manageTaskDeletion} confirm="确认恢复此任务？恢复后不会自动开放领取。">
        <input type="hidden" name="operation" value="restore" />
        <input type="hidden" name="id" value={task.id} />
        <button className="button">恢复任务</button>
      </ActionForm> : <Link className="button" href={taskPath(task.id,"yes")}>{task.is_draft ? "编辑与发布" : "编辑任务"}</Link>}
      {!task.deleted_at && task.is_draft && <DeleteDraft task={task} />}
      {state === "live" && <Link className="button secondary" href={"/?view=tasks&item="+task.id}>在接单端查看</Link>}
      {!task.deleted_at && !task.is_draft && (task.active || new Date(task.claim_until) > new Date()) && <ActionForm action={setTaskAvailability}>
        <input type="hidden" name="id" value={task.id} /><input type="hidden" name="enable" value={task.active ? "no" : "yes"} />
        <button className="button secondary">{task.active ? "下架任务" : "恢复领取"}</button>
      </ActionForm>}
    </AdminHeading>
    <div className="adm-grid"><div className="adm-column">
      {order && <article className="surface adm-card">
        <h2>关联委托方订单</h2>
        <Link className="button secondary" href={adminHref("customer-orders", { item: order.id })}>
          {order.customer_name} · {order.reference ?? orderNumber(order.id)} · {order.title}
        </Link>
      </article>}
      <article className="surface adm-card"><h2>任务要求</h2><p className="verbatim">{task.requirements}</p></article>
      <section className="adm-section"><div className="adm-section-title"><h2>领取记录</h2></div>
        <AdminTable pagination={pagination} label="领取记录" empty="当前无人领取。" columns={["领取编号","成员","状态","领取时间","操作"]}
          rows={orders.map(order => ({id:order.id,cells:[orderNumber(order.id),order.username,<Status value={order.status} />,dateTime(order.created_at),<RowAction href={"/admin/review/"+order.id} label={"查看领取记录 "+orderNumber(order.id)} />]}))} />
      </section>
    </div><div className="adm-column">
      <section className="surface adm-card"><h2>任务素材</h2><TaskMedia url={task.preview_url} title={task.title} />{task.material_url && <External url={task.material_url}>获取任务素材</External>}</section>
      <section className="surface adm-card"><h2>发布信息</h2><dl className="wb-facts">
        <div><dt>原视频时长</dt><dd>{task.video_duration_ms ? durationLabel(task.video_duration_ms) : task.duration_seconds ? task.duration_seconds + " 秒" : "—"}</dd></div>
        <div><dt>剩余名额</dt><dd>{task.remaining} / {task.capacity}</dd></div>
        <div><dt>领取截止</dt><dd>{dateTime(task.claim_until)}</dd></div>
        <div><dt>交付截止</dt><dd>{task.duration_seconds ? `领取后 ${task.delivery_hours} 小时` : dateTime(task.due_at)}</dd></div>
        <div><dt>允许领取的资格</dt><dd>{taskEligibleTiers(task).map(tier => taskTiers[tier]).join("、") || "未设置"}</dd></div>
        <div><dt>结算方式</dt><dd>{{points:"纯积分",cash:"现金",legacy:"积分与现金"}[taskSettlement(task)]}</dd></div>
        {taskSettlement(task) !== "points" && <div><dt>基础 / 进阶现金金额</dt><dd>{task.basic_cents ? money(task.basic_cents) : "—"} / {task.pro_cents ? money(task.pro_cents) : "—"}</dd></div>}
      </dl></section>
    </div></div>
    <AssetReviewHistory url={task.preview_url} />
  </>;
}

export async function TaskDesk({ args, page }: { args: AdminArgs; page: number }) {
  if (args.item === "new") return <TaskEditor />;
  if (uuid(args.item)) {
    const task = await taskById(args.item,null,true);
    if (!task) return <><Back href={taskPath()} /><Empty>任务不存在。</Empty></>;
    return args.edit === "yes" && !task.deleted_at ? <TaskEditor task={task} /> : <TaskDetail task={task} page={page} />;
  }
  const status = typeof args.status === "string" && Object.hasOwn(states,args.status) ? args.status : "";
  const { rows:tasks, pagination } = await platformTaskPage(status,page, args.q);
  return <>
    <AdminHeading title={status === "deleted" ? "已删除任务" : "任务管理"}
      summary={status === "deleted" ? "恢复后不会自动开放领取，已有订单不受影响。" : "创建草稿、发布任务并查看交付进度。"}>
      {status === "deleted" ? <Link className="button secondary" href={taskPath()}>返回任务列表</Link> :
        <Link className="button secondary" href={adminHref("tasks",{status:"deleted"})}><Trash2 size={16} aria-hidden="true" />已删除</Link>}
      <Link className="button" href={taskPath("new")}><Plus size={17} aria-hidden="true" />新建任务</Link>
    </AdminHeading>
    <FilterTheme><AdminFilters view="tasks">
      <NumberField value={args.q} />
      <FilterSelect name="status" label="任务状态" initial={status} options={{"":"全部状态",...states}} />
    </AdminFilters></FilterTheme>
    <BatchSelection key={[status,page,args.q,...tasks.map(task => task.id)].join(":")} ids={tasks.map(task => task.id)} deleted={status === "deleted"}>
      <AdminTable pagination={pagination} label="任务列表" empty="没有符合条件的任务。" columns={["任务编号", "任务名称", "状态", "时长", "剩余名额", status === "deleted" ? "删除时间" : "领取截止", "操作"]}
      rows={tasks.map(task => ({id:task.id,selection:<RowCheck id={task.id} label={"任务 " + task.code + " " + task.title} />,cells:[<>{task.code} <DemoBadge code={task.code} /></>,<strong>{task.title}</strong>,
        <Status value={task.state === "live" ? "approved" : "pending"} label={states[task.state]} />,
        task.duration_seconds ? task.duration_seconds + " 秒" : "—", task.is_draft ? "—" : task.remaining + " / " + task.capacity,
        dateTime(task.deleted_at ?? task.claim_until),
        <RowAction href={taskPath(task.id)} label={"查看任务 " + task.title} />]}))} />
    </BatchSelection>
  </>;
}
