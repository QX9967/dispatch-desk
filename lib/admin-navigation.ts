export type AdminView = "home" | "lessons" | "deletion" | "tasks" | "customer-orders" | "review" | "training-review" | "materials" | "people" | "channels" | "accounts" | "points" | "payouts" | "training" | "settings" | "support";
export const adminTitles: Record<AdminView, string> = {
  home: "运营工作台", deletion: "永久删除", tasks: "任务管理", "customer-orders": "委托方订单", review: "审核中心", lessons: "错题管理", "training-review": "培训审核",
  materials: "素材复核", people: "成员列表", channels: "渠道管理", accounts: "账号管理", points: "积分台账", payouts: "兑换台账",
  training: "培训资源", settings: "平台设置", support: "工单管理",
};
export function adminSection(view: AdminView) {
  if (view === "materials" || view === "training-review") return "review";
  if (view === "payouts") return "points";
  return view;
}
