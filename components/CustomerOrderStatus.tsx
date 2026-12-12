import { customerOrderStatuses, type CustomerOrderStatus as OrderStatus } from "@/lib/customer-orders";
import { Status } from "./Records";

export function CustomerOrderStatus({ status }: { status: OrderStatus }) {
  const color = status === "completed" ? "approved" : "pending";
  return <Status value={color} label={customerOrderStatuses[status]} />;
}
