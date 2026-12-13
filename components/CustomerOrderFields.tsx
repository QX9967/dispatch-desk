import type { CustomerOrder } from "@/lib/customer-orders";

export function CustomerOrderFields({ order }: { order?: CustomerOrder }) {
  return <>
    <div className="form-grid">
      <label>订单名称<input name="title" maxLength={120} defaultValue={order?.title} required /></label>
      <label>委托方订单编号（选填）<input name="reference" maxLength={60} defaultValue={order?.reference ?? ""} /></label>
    </div>
    <label>制作要求（选填）<textarea name="instructions" rows={5} maxLength={3000}
      defaultValue={order?.instructions ?? ""} placeholder="请说明交付内容、验收标准和期望交付时间" /></label>
    <label>素材链接（选填）<input name="material_url" type="url" maxLength={2000}
      defaultValue={order?.material_url ?? ""} placeholder="https://" /></label>
  </>;
}
