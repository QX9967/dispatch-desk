import { RowAction } from "@/components/RowAction";
import Link from "next/link";
import { saveCustomerOrder } from "@/app/customer-order-actions";
import { ActionForm } from "@/components/ActionForm";
import { CustomerOrderFields } from "@/components/CustomerOrderFields";
import { CustomerOrderStatus } from "@/components/CustomerOrderStatus";
import { Empty, External } from "@/components/Records";
import { FilterSelect, FilterTheme } from "@/components/partner/PartnerFilters";
import { customerOptions, customerOrderStatuses, linkedTasks, platformCustomerOrder, platformCustomerOrders } from "@/lib/customer-orders";
import { uuid } from "@/lib/input";
import { managedAccountPath } from "@/lib/managed-accounts";
import { dateTime } from "@/lib/records";
import { orderNumber } from "@/lib/workbench";
import { OrderStatusForm } from "./OrderStatusForm";
import { adminHref } from "./AdminShell";
import { AdminFilters, AdminHeading, AdminTable, Back, type AdminArgs } from "./AdminPrimitives";

const desk = "customer-orders";

const openCustomer = managedAccountPath("new") + "&role=customer";

async function OrderTasks({ order,page }: { order: string; page:number }) {
  const {rows:tasks,pagination} = await linkedTasks(order, null,page);
  return <section className="adm-section">
    <div className="adm-section-title"><h2>制作任务</h2></div>
    <AdminTable pagination={pagination} label="关联的制作任务" columns={["任务编号", "任务名称", "制作进度","操作"]} empty="尚未关联制作任务。可在新建或编辑任务时选择此订单。"
      rows={tasks.map(task => ({ id: task.id, cells: [
        task.code,
        task.title, task.progress, <RowAction href={adminHref("tasks", { item: task.id })} label={"查看任务 "+task.title} />,
      ] }))} />
  </section>;
}

async function CustomerOrderEditor({ args,page }: { args: AdminArgs; page:number }) {
  const [options, order] = await Promise.all([customerOptions(), uuid(args.item) ? platformCustomerOrder(args.item) : undefined]);
  const customer = order?.customer_id ?? (options.some(option => option.id === args.customer) ? args.customer : "");
  const fixedCustomer = order && (order.self_submitted || order.task_count > 0);
  return <>
    <Back href={adminHref(desk)} />
    <AdminHeading title={order ? "委托方订单详情" : "发布委托方订单"}
      summary={order ? `订单编号 ${order.reference ?? orderNumber(order.id)} · ${order.self_submitted ? "委托方发布" : "平台代发"}` : undefined} />
    {uuid(args.item) && !order ? <Empty>找不到该订单。</Empty> : !options.length ? <>
      <Empty>还没有委托方账号。请由平台管理员先开通账号。</Empty>
      <Link className="button" href={openCustomer}>开通委托方账号</Link>
    </> : <section className="surface adm-card">
      <ActionForm action={saveCustomerOrder} className="work-form">
        {order && <input type="hidden" name="id" value={order.id} />}
        <div className="form-grid">
          {fixedCustomer && <input type="hidden" name="customer_id" value={customer} />}
          <label>委托方账号<select name="customer_id" defaultValue={customer} required disabled={fixedCustomer}>
            <option value="" disabled>请选择委托方</option>
            {options.map(option => <option key={option.id} value={option.id}>
              {option.name === option.username ? option.name : option.name + " · " + option.username}
            </option>)}
          </select></label>
          {order && <div><CustomerOrderStatus status={order.status} /></div>}
        </div>
        <CustomerOrderFields order={order} />
        <div className="actions">
          <button className="button">{order ? "保存订单" : "发布订单"}</button>
          {order?.material_url && <External url={order.material_url}>查看原始素材</External>}
        </div>
      </ActionForm>
    </section>}
    {order && <OrderTasks order={order.id} page={page} />}
  </>;
}

export async function CustomerOrderDesk({ args, page }: { args: AdminArgs; page: number }) {
  if (args.item === "new" || uuid(args.item)) return <CustomerOrderEditor args={args} page={page} />;
  const status = args.status && Object.hasOwn(customerOrderStatuses, args.status) ? args.status : "";
  const { rows, pagination } = await platformCustomerOrders(status, page);
  return <>
    <AdminHeading title="委托方订单" summary="查看委托方需求、制作进度和订单完成状态。">
      <Link className="button secondary" href={openCustomer}>开通委托方账号</Link>
      <Link className="button" href={adminHref(desk, { item: "new" })}>发布委托方订单</Link>
    </AdminHeading>
    <FilterTheme><AdminFilters view={desk}>
      <FilterSelect name="status" label="完成状态" initial={status} options={{ "": "全部状态", ...customerOrderStatuses }} />
    </AdminFilters></FilterTheme>
    <AdminTable pagination={pagination} label="委托方订单" empty="没有找到匹配的委托方订单。" columns={["订单", "委托方", "制作任务", "完成状态", "最近更新", "操作", "修改状态"]}
      rows={rows.map(order => ({ id: order.id, cells: [
        <div><strong>{order.title}</strong><p className="meta">{order.reference ?? orderNumber(order.id)}</p></div>,
        order.customer_name, order.task_count + " 项", <CustomerOrderStatus status={order.status} />, dateTime(order.updated_at),
        <RowAction action="manage" href={adminHref(desk, { item: order.id })} label={"管理订单 "+order.title} />,
        <OrderStatusForm key={order.status} id={order.id} completed={order.status === "completed"} />,
      ] }))} />
  </>;
}
