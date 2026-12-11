export const adminTabs = [
  { id: "review", title: "审核工作台" },
  { id: "training-review", title: "培训审核" },
  { id: "support", title: "工单管理" },
  { id: "tasks", title: "任务管理" },
  { id: "training", title: "培训资源" },
  { id: "payouts", title: "兑换台账" },
  { id: "channels", title: "渠道管理" },
  { id: "materials", title: "素材复核" },
];

export const adminNavigation = [...adminTabs, { id: "hall", title: "任务大厅", href: "/?view=tasks" }];
