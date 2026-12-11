import type { Account } from "./auth";

export const staffRights = {
  tasks: "任务发布与管理", review: "平台审核", people: "成员与渠道查询",
  points: "积分与兑换", course: "课程查看与预览", edit: "编辑课程草稿", release: "发布课程版本", support: "工单处理",
} as const;

export type StaffRight = keyof typeof staffRights;

export const isStaff = (account?: Account) => Boolean(account && ["admin", "payer", "staff"].includes(account.role));

export function canStaff(account: Account | undefined, right: StaffRight) {
  return account?.role === "admin" || (account?.role === "payer" && right === "points") ||
    (account?.role === "staff" && Boolean(account.staff_rights?.includes(right) ||
      (right === "course" && (account.staff_rights?.includes("edit") || account.staff_rights?.includes("release")))));
}
