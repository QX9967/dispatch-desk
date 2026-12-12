import Link from "next/link";
import { redirect } from "next/navigation";
import { AvatarMenu } from "@/components/AvatarMenu";
import { CustomerOrderStatus } from "@/components/CustomerOrderStatus";
import { PartnerPagination, PartnerTable } from "@/components/partner/PartnerPrimitives";
import { referralPage } from "@/components/ReferralList";
import { PageHeading } from "@/components/worker/Primitives";
import { accountHome, currentAccount } from "@/lib/auth";
import { customerOrders } from "@/lib/customer-orders";
import { orderNumber } from "@/lib/workbench";
import "@/components/worker/theme.css";
import "@/components/worker/workspace.css";
import "./customer.css";

export const metadata = { title: "委托方订单" };

export default async function CustomerPage({ searchParams }: { searchParams: Promise<{ page?: string | string[]; view?: string }> }) {
  const [account, args] = await Promise.all([currentAccount(), searchParams]);
  if (!account) redirect("/login");
  if (account.role !== "customer") redirect(accountHome(account.role));
  if (args.view === "account") redirect("/customer");

  const page = referralPage(args.page);
  const { rows, more } = await customerOrders(account.id, page);
  const name = account.display_name ?? account.username;
  return <div className="workbench customer-workbench">
    <a className="skip" href="#content">跳到正文</a>
    <header className="wb-top">
      <Link href="/customer"><strong>数渡 · 委托方工作台</strong></Link>
      <AvatarMenu name={name} />
    </header>
    <main id="content" className="wb-content">
      <PageHeading title="我的订单" />
      <PartnerTable label="我的订单" columns={["订单", "完成状态"]} empty="平台发布订单后，订单会显示在这里。"
        rows={rows.map(order => ({ id: order.id, cells: [
          <div><strong>{order.title}</strong><p className="meta">{order.reference ?? orderNumber(order.id)}</p></div>,
          <CustomerOrderStatus status={order.status} />,
        ] }))} />
      <PartnerPagination href="/customer" args={{}} page={page} more={more} />
    </main>
  </div>;
}
