import type { Account } from "./auth";
import { canStaff, isStaff, type StaffRight } from "./platform-access";

export type AdminView = "home" | "tasks" | "review" | "training-review" | "materials" | "people" | "channels" | "points" | "payouts" | "training" | "settings" | "support" | "search";
export const adminTitles: Record<AdminView, string> = {
  home: "运营工作台", tasks: "任务管理", review: "审核中心", "training-review": "培训审核",
  materials: "素材复核", people: "成员·渠道", channels: "渠道管理", points: "积分台账", payouts: "兑换台账",
  training: "培训资源", settings: "平台设置", support: "工单管理", search: "全局搜索",
};
const rights: Partial<Record<AdminView, StaffRight>> = {
  tasks: "tasks", review: "review", "training-review": "review", materials: "review",
  people: "people", points: "points", payouts: "points", training: "course", support: "support",
};

export function adminAllowed(account: Account, view: AdminView) {
  if (view === "settings" || view === "channels") return account.role === "admin";
  const right = rights[view];
  return right ? canStaff(account, right) : isStaff(account);
}

export function adminSection(view: AdminView) {
  if (view === "materials" || view === "training-review") return "review";
  if (view === "channels") return "people";
  if (view === "payouts") return "points";
  return view;
}
