import { NumberField } from "@/components/NumberSearch";
import Link from "next/link";
import { Film, Plus } from "lucide-react";
import { deleteTaskDraft, saveTask, setTaskAvailability } from "@/app/actions";
import { ActionForm } from "@/components/ActionForm";
import { Empty, External, Status } from "@/components/Records";
import { TaskScheduleFields } from "@/components/TaskDeadlineFields";
import { FilterSelect, FilterTheme } from "@/components/partner/PartnerFilters";
import { db } from "@/lib/db";
import { platformCustomerOrder, taskOrderOptions } from "@/lib/customer-orders";
import { uuid } from "@/lib/input";
import { liveCourse } from "@/lib/platform-course";
import { amount, dateTime, money, platformTaskPage, taskList, type Task } from "@/lib/records";
import { levels, orderNumber } from "@/lib/workbench";
import { taskEligibleTiers, taskSettlement, taskTiers } from "@/lib/task-terms";
import { TaskEditorPreview } from "./TaskEditorPreview";
import { TaskOrderSelect } from "./TaskOrderSelect";
import { TaskSettlementFields } from "./TaskSettlementFields";
import { adminHref } from "./AdminShell";
import { AdminFilters, AdminHeading, AdminPages, AdminTable, Back, type AdminArgs } from "./AdminPrimitives";

const states = { draft:"草稿", live:"开放领取", claimed:"交付中", paused:"已下架", closed:"已结束" } as const;
function taskState(task: Task) {
  if (task.is_draft) return "draft";
  if (task.in_progress && (!task.active || task.remaining <= 0 || new Date(task.claim_until) <= new Date())) return "claimed";
  if (!task.active) return "paused";
  if (task.remaining <= 0 || new Date(task.claim_until) <= new Date()) return "closed";
  return "live";
}

const taskPath = (item?: string, edit?: string) => adminHref("tasks",{item,edit});
const video = (url: string) => /\.mp4(?:[?#]|$)/i.test(url);

function DeleteDraft({ task }: { task: Task }) {
  return <ActionForm action={deleteTaskDraft} confirm={`确认删除草稿「${task.title}」？删除后无法恢复。`}>
    <input type="hidden" name="id" value={task.id} />
    <button className="button secondary">删除草稿</button>
  </ActionForm>;
}

function TaskMedia({ url, title }: { url: string | null; title: string }) {
  if (!url) return <div className="wb-task-preview"><Film size={28} aria-hidden="true" /><span>暂无预览</span></div>;
  if (video(url)) return <video className="adm-asset" controls preload="metadata" src={url} aria-label={title} />;
  if (/\.(png|jpe?g|webp|gif|avif)(?:[?#]|$)/i.test(url)) return <img className="adm-asset" src={url} alt={title} />;
  return <External url={url}>打开原片预览</External>;
}

async function TaskEditor({ task }: { task?: Task }) {
  const [published, orders] = await Promise.all([liveCourse(), taskOrderOptions()]);
  const course = published?.content.tutorial_url && published.content.practice_url;
  const fromNow = (hours: number) => dateTime(new Date(Date.now() + hours * 3600000));
  const storedVideo = task?.preview_url?.startsWith("/media/");
  const storedMaterial = task?.material_url?.startsWith("/media/");
  return <>
    <Back href={taskPath(task?.id)}>{task ? "返回任务详情" : "返回任务列表"}</Back>
    <AdminHeading title={task ? "编辑任务" : "新建任务"}>{task?.is_draft && <DeleteDraft task={task} />}</AdminHeading>
    <TaskEditorPreview initial={{title:task?.title ?? "",reference:task?.display_number ?? "",seconds:task?.duration_seconds?.toString() ?? "",
      video:task?.preview_url ?? null,archive:task?.material_url ?? null}} courseVideo={published?.content.tutorial_url} courseArchive={published?.content.practice_url}>
        <ActionForm key={task?.id ?? "new"} action={saveTask} className="work-form">
          {task && <input type="hidden" name="id" value={task.id} />}
          <h2>任务基本信息</h2>
          <div className="form-grid">
            <label>任务标题<input name="title" required maxLength={100} defaultValue={task?.title} /></label>
            <label>任务编号<input name="display_number" inputMode="numeric" pattern="[0-9]{3,12}" maxLength={12} placeholder="3 至 12 位数字，可留空" defaultValue={task?.display_number ?? ""} /></label>
          </div>
          <TaskOrderSelect orders={orders} initial={task?.customer_order_id ?? ""} />
          <label>执行要求与验收标准<textarea name="requirements" required maxLength={3000} rows={5} defaultValue={task?.requirements} /></label>
          <TaskSettlementFields initial={task ? taskSettlement(task) : "points"} initialTiers={task ? taskEligibleTiers(task) : []}
            prices={{ basic: amount(task?.basic_cents ?? null), pro: amount(task?.pro_cents ?? null) }}>
            <TaskScheduleFields initialDuration={task?.duration_seconds?.toString() ?? ""} initialCapacity={task?.capacity ?? 5}
              claimUntil={task ? dateTime(task.claim_until) : fromNow(24)} dueAt={task ? dateTime(task.due_at) : fromNow(72)}
              newcomerLimit={levels[0].cap} />
          </TaskSettlementFields>
          <h2>任务素材</h2>
          {course && <FilterTheme><FilterSelect name="material_source" label="素材来源" initial="upload" options={{upload:"上传文件或填写链接",course:"使用已发布课程资源"}} /></FilterTheme>}
          <div className="form-grid">
            <label>原片视频（MP4）<input name="task_video" type="file" accept=".mp4" /></label>
            <label>任务素材（ZIP）<input name="task_archive" type="file" accept=".zip" /></label>
            <label>原片或封面链接<input name="preview_url" type="url" maxLength={2000} defaultValue={storedVideo ? "" : task?.preview_url ?? ""} /></label>
            <label>任务素材链接<input name="material_url" type="url" maxLength={2000} defaultValue={storedMaterial ? "" : task?.material_url ?? ""} /></label>
          </div>
          {storedVideo && <input type="hidden" name="keep_preview" value="yes" />}
          {storedMaterial && <input type="hidden" name="keep_material" value="yes" />}
          <p className="form-note">新上传文件优先使用。此表单的文件总大小上限为 100 MB。</p>
          <div className="actions">
            {(!task || task.is_draft) && <button className="button secondary" name="intent" value="draft">保存草稿</button>}
            <button className="button" name="intent" value="publish">{task && !task.is_draft ? "保存更改" : "发布任务"}</button>
          </div>
        </ActionForm>
    </TaskEditorPreview>
  </>;
}

async function TaskDetail({ task }: { task: Task }) {
  const state = taskState(task);
  const order = task.customer_order_id ? await platformCustomerOrder(task.customer_order_id) : null;
  const orders = (await (await db()).query<{ id:string; username:string; status:string; created_at:Date }>(
    "SELECT o.id,a.username,o.status,o.created_at FROM orders o JOIN accounts a ON a.id=o.account_id WHERE o.task_id=$1 ORDER BY o.created_at DESC LIMIT 100",
    [task.id])).rows;
  return <>
    <Back href={taskPath()} />
    <AdminHeading title={task.title} summary={"任务编号 " + task.code}>
      <Status value={state === "live" ? "approved" : "pending"} label={states[state]} />
      <Link className="button" href={taskPath(task.id,"yes")}>{task.is_draft ? "编辑与发布" : "编辑任务"}</Link>
      {task.is_draft && <DeleteDraft task={task} />}
      {state === "live" && <Link className="button secondary" href={"/?view=tasks&item="+task.id}>在接单端查看</Link>}
      {!task.is_draft && (task.active || new Date(task.claim_until) > new Date()) && <ActionForm action={setTaskAvailability}>
        <input type="hidden" name="id" value={task.id} /><input type="hidden" name="enable" value={task.active ? "no" : "yes"} />
        <button className="button secondary">{task.active ? "下架任务" : "恢复领取"}</button>
      </ActionForm>}
    </AdminHeading>
    <div className="adm-grid"><div className="adm-column">
      {order && <article className="surface adm-card">
        <h2>关联委托方订单</h2>
        <Link className="adm-link" href={adminHref("customer-orders", { item: order.id })}>
          {order.customer_name} · {order.reference ?? orderNumber(order.id)} · {order.title}
        </Link>
      </article>}
      <article className="surface adm-card"><h2>任务要求</h2><p className="verbatim">{task.requirements}</p></article>
      <section className="adm-section"><div className="adm-section-title"><h2>领取记录</h2></div>
        <AdminTable label="领取记录" empty="当前无人领取。" columns={["领取编号","成员","状态","领取时间"]}
          rows={orders.map(order => ({id:order.id,cells:[<Link className="adm-link" href={"/admin/review/"+order.id}>{orderNumber(order.id)}</Link>,order.username,<Status value={order.status} />,dateTime(order.created_at)]}))} />
      </section>
    </div><div className="adm-column">
      <section className="surface adm-card"><h2>任务素材</h2><TaskMedia url={task.preview_url} title={task.title} />{task.material_url && <External url={task.material_url}>获取任务素材</External>}</section>
      <section className="surface adm-card"><h2>发布信息</h2><dl className="wb-facts">
        <div><dt>原视频时长</dt><dd>{task.duration_seconds ? task.duration_seconds + " 秒" : "—"}</dd></div>
        <div><dt>剩余名额</dt><dd>{task.remaining} / {task.capacity}</dd></div>
        <div><dt>领取截止</dt><dd>{dateTime(task.claim_until)}</dd></div>
        <div><dt>交付截止</dt><dd>{task.duration_seconds ? "领取后 24 小时" : dateTime(task.due_at)}</dd></div>
        <div><dt>允许领取的资格</dt><dd>{taskEligibleTiers(task).map(tier => taskTiers[tier]).join("、") || "未设置"}</dd></div>
        <div><dt>结算方式</dt><dd>{{points:"纯积分",cash:"现金",legacy:"积分与现金"}[taskSettlement(task)]}</dd></div>
        {taskSettlement(task) !== "points" && <div><dt>基础 / 进阶现金金额</dt><dd>{task.basic_cents ? money(task.basic_cents) : "—"} / {task.pro_cents ? money(task.pro_cents) : "—"}</dd></div>}
      </dl></section>
    </div></div>
  </>;
}

export async function TaskDesk({ args, page }: { args: AdminArgs; page: number }) {
  if (args.item === "new") return <TaskEditor />;
  if (uuid(args.item)) {
    const [task] = await taskList(null,true,args.item);
    if (!task) return <><Back href={taskPath()} /><Empty>任务不存在。</Empty></>;
    return args.edit === "yes" ? <TaskEditor task={task} /> : <TaskDetail task={task} />;
  }
  const status = typeof args.status === "string" && Object.hasOwn(states,args.status) ? args.status : "";
  const { rows:tasks, more } = await platformTaskPage(status,page, args.q);
  return <>
    <AdminHeading title="任务管理" summary="创建草稿、发布任务并查看交付进度。"><Link className="button" href={taskPath("new")}><Plus size={17} aria-hidden="true" />新建任务</Link></AdminHeading>
    <FilterTheme><AdminFilters view="tasks">
      <NumberField value={args.q} />
      <FilterSelect name="status" label="任务状态" initial={status} options={{"":"全部状态",...states}} />
    </AdminFilters></FilterTheme>
    <AdminTable label="任务列表" empty="没有符合条件的任务。" columns={["任务编号", "任务名称", "状态", "时长", "剩余名额", "领取截止", "操作"]}
      rows={tasks.map(task => ({id:task.id,cells:[task.code,<strong>{task.title}</strong>,
        <Status value={task.state === "live" ? "approved" : "pending"} label={states[task.state]} />,
        task.duration_seconds ? task.duration_seconds + " 秒" : "—", task.is_draft ? "—" : task.remaining + " / " + task.capacity,
        dateTime(task.claim_until),<div className="actions">
          <Link className="adm-link" href={taskPath(task.id)}>{task.is_draft ? "查看草稿" : "查看"}</Link>
          {task.is_draft && <DeleteDraft task={task} />}
        </div>]}))} />
    <AdminPages view="tasks" params={{q:args.q,status}} page={page} more={more} />
  </>;
}
