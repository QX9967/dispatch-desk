import Link from "next/link";
import { randomUUID } from "node:crypto";
import { Plus } from "lucide-react";
import { redirect } from "next/navigation";
import { submitCustomerOrder } from "@/app/customer-order-actions";
import { ActionForm } from "@/components/ActionForm";
import { AvatarMenu } from "@/components/AvatarMenu";
import { CustomerOrderFields } from "@/components/CustomerOrderFields";
import { CustomerOrderStatus } from "@/components/CustomerOrderStatus";
import { Empty, External } from "@/components/Records";
import { PartnerTable } from "@/components/partner/PartnerPrimitives";
import { pageNumber } from "@/lib/pagination";
import { BackLink, PageHeading } from "@/components/worker/Primitives";
import { accountHome, currentAccount } from "@/lib/auth";
import { customerOrder, customerOrders, linkedTasks } from "@/lib/customer-orders";
import { uuid } from "@/lib/input";
import { dateTime } from "@/lib/records";
import { orderNumber } from "@/lib/workbench";
import "@/components/worker/theme.css";
import "@/components/worker/workspace.css";
import "./customer.css";

export const metadata = { title: "委托方订单" };

async function OrderList({ customer, page }: { customer: string; page: number }) {
  const { rows, pagination } = await customerOrders(customer, page);
  return <>
    <PageHeading title="我的订单" aside={<Link className="button" href="/customer?item=new">
      <Plus size={16} aria-hidden="true" />发布订单
    </Link>} />
    <PartnerTable pagination={pagination} label="我的订单" columns={["订单", "发布时间（北京时间）", "制作任务", "完成状态", "操作"]} empty="暂无订单。"
      rows={rows.map(order => ({ id: order.id, cells: [
        <div><strong>{order.title}</strong><p className="meta">{order.reference ?? orderNumber(order.id)}</p></div>,
        dateTime(order.created_at), order.task_count ? order.task_count + " 项" : "—",
        <CustomerOrderStatus status={order.status} />,
        <Link className="button secondary row-view" href={`/customer?item=${order.id}&page=${page}`}>查看</Link>,
      ] }))} />
  </>;
}

async function OrderDetail({ customer, item, published, page }: { page:number; customer: string; item: string; published: boolean }) {
  const order = uuid(item) ? await customerOrder(customer, item) : undefined;
  if (!order) return <Empty>找不到该订单。</Empty>;
  const {rows:tasks, pagination} = await linkedTasks(order.id, customer, page);
  return <>
    {published && <p className="notice success" role="status">订单已发布，平台可安排制作任务。</p>}
    <PageHeading title={order.title} description={`订单编号 ${order.reference ?? orderNumber(order.id)} · ${dateTime(order.created_at)} 发布`}
      aside={<CustomerOrderStatus status={order.status} />} />
    {(order.instructions || order.material_url) && <section className="wb-panel">
      <h2>委托内容</h2>
      {order.instructions && <p className="verbatim">{order.instructions}</p>}
      {order.material_url && <External url={order.material_url}>查看素材</External>}
    </section>}
    <section className="wb-section">
      <div className="wb-section-head"><h2>制作任务</h2></div>
      <PartnerTable pagination={pagination} pageParam="tasksPage" label="制作任务" columns={["任务编号", "任务名称", "制作进度"]} empty="暂无已发布的制作任务。"
        rows={tasks.map(task => ({ id: task.id, cells: [task.code, task.title, task.progress] }))} />
    </section>
  </>;
}

export default async function CustomerPage({ searchParams }: {
  searchParams: Promise<{ tasksPage?:string; page?: string | string[]; view?: string; item?: string; done?: string }>;
}) {
  const [account, args] = await Promise.all([currentAccount(), searchParams]);
  if (!account) redirect("/login");
  if (account.role !== "customer") redirect(accountHome(account.role));
  if (args.view === "account") redirect("/customer");

  const page = pageNumber(args.page);
  const back = page > 1 ? "/customer?page=" + page : "/customer";
  const name = account.customer_name ?? account.username;
  return <div className="workbench customer-workbench">
    <a className="skip" href="#content">跳到正文</a>
    <header className="wb-top">
      <Link href="/customer"><strong>数渡 · 委托方工作台</strong></Link>
      <AvatarMenu accountId={account.id} name={name} />
    </header>
    <main id="content" className="wb-content">
      {args.item && <BackLink href={back}>返回我的订单</BackLink>}
      {args.item === "new" ? <>
        <PageHeading title="发布订单" description="平台收到订单后会安排制作，你可以在订单详情中查看进度。" />
        <section className="wb-panel customer-order-form">
          <ActionForm action={submitCustomerOrder} className="work-form">
            <input type="hidden" name="id" value={randomUUID()} />
            <CustomerOrderFields />
            <div className="actions">
              <button className="button">发布订单</button>
              <Link className="button secondary" href={back}>取消</Link>
            </div>
          </ActionForm>
        </section>
      </> : args.item ? <OrderDetail page={pageNumber(args.tasksPage)} customer={account.id} item={args.item} published={args.done === "published"} />
        : <OrderList customer={account.id} page={page} />}
    </main>
  </div>;
}
