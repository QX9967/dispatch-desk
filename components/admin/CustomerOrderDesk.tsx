import Link from "next/link";
import { saveCustomerOrder } from "@/app/customer-order-actions";
import { ActionForm } from "@/components/ActionForm";
import { CustomerOrderStatus } from "@/components/CustomerOrderStatus";
import { Empty } from "@/components/Records";
import { FilterSelect, FilterTheme } from "@/components/partner/PartnerFilters";
import { customerOptions, customerOrderStatuses, platformCustomerOrder, platformCustomerOrders } from "@/lib/customer-orders";
import { uuid } from "@/lib/input";
import { managedAccountPath } from "@/lib/managed-accounts";
import { dateTime } from "@/lib/records";
import { orderNumber } from "@/lib/workbench";
import { adminHref } from "./AdminShell";
import { AdminFilters, AdminHeading, AdminPages, AdminTable, Back, type AdminArgs } from "./AdminPrimitives";

const desk = "customer-orders";

const openCustomer = managedAccountPath("new") + "&role=customer";

async function CustomerOrderEditor({ args }: { args: AdminArgs }) {
  const [options, order] = await Promise.all([customerOptions(), uuid(args.item) ? platformCustomerOrder(args.item) : undefined]);
  const customer = order?.customer_id ?? (options.some(option => option.id === args.customer) ? args.customer : "");
  return <>
    <Back href={adminHref(desk)} />
    <AdminHeading title={order ? "编辑委托方订单" : "发布委托方订单"} />
    {uuid(args.item) && !order ? <Empty>找不到该订单。</Empty> : !options.length ? <>
      <Empty>还没有委托方账号。请由平台管理员先开通账号。</Empty>
      <Link className="button" href={openCustomer}>开通委托方账号</Link>
    </> : <section className="surface adm-card">
      <ActionForm action={saveCustomerOrder} className="work-form">
        {order && <>
          <input type="hidden" name="id" value={order.id} />
          <input type="hidden" name="previous_status" value={order.status} />
        </>}
        <div className="form-grid">
          <label>委托方账号<select name="customer_id" defaultValue={customer} required>
            <option value="" disabled>请选择委托方</option>
            {options.map(option => <option key={option.id} value={option.id}>{option.name} · {option.username}</option>)}
          </select></label>
          <label>订单名称<input name="title" maxLength={120} defaultValue={order?.title} required /></label>
          <label>委托方订单编号（选填）<input name="reference" maxLength={60} defaultValue={order?.reference ?? ""} /></label>
          {order && <label>完成状态<select name="status" defaultValue={order.status}>
            {Object.entries(customerOrderStatuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select></label>}
        </div>
        <button className="button">{order ? "保存订单" : "发布订单"}</button>
      </ActionForm>
    </section>}
  </>;
}

export async function CustomerOrderDesk({ args, page }: { args: AdminArgs; page: number }) {
  if (args.item === "new" || uuid(args.item)) return <CustomerOrderEditor args={args} />;
  const status = args.status && Object.hasOwn(customerOrderStatuses, args.status) ? args.status : "";
  const { rows, more } = await platformCustomerOrders(status, page);
  return <>
    <AdminHeading title="委托方订单" summary="发布委托方发来的订单，并更新完成状态。">
      <Link className="button secondary" href={openCustomer}>开通委托方账号</Link>
      <Link className="button" href={adminHref(desk, { item: "new" })}>发布委托方订单</Link>
    </AdminHeading>
    <FilterTheme><AdminFilters view={desk}>
      <FilterSelect name="status" label="完成状态" initial={status} options={{ "": "全部状态", ...customerOrderStatuses }} />
    </AdminFilters></FilterTheme>
    <AdminTable label="委托方订单" empty="没有找到匹配的委托方订单。" columns={["订单", "委托方", "完成状态", "最近更新", "操作"]}
      rows={rows.map(order => ({ id: order.id, cells: [
        <div><strong>{order.title}</strong><p className="meta">{order.reference ?? orderNumber(order.id)}</p></div>,
        order.customer_name, <CustomerOrderStatus status={order.status} />, dateTime(order.updated_at),
        <Link className="adm-link" href={adminHref(desk, { item: order.id })}>编辑订单</Link>,
      ] }))} />
    <AdminPages view={desk} params={{ status }} page={page} more={more} />
  </>;
}
