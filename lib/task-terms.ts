export const taskTiers = { basic: "基础资格", pro: "进阶资格" } as const;
export type TaskTier = keyof typeof taskTiers;
export type SettlementMode = "points" | "cash" | "legacy";

export type TaskTerms = {
  settlement_mode: SettlementMode | null;
  eligible_tiers: TaskTier[] | null;
  basic_cents: number | null;
  pro_cents: number | null;
  duration_seconds: number | null;
};

export function taskSettlement(task: TaskTerms): SettlementMode {
  return task.settlement_mode ?? (task.duration_seconds === null ? "cash" : "legacy");
}

export function taskEligibleTiers(task: TaskTerms): TaskTier[] {
  return task.eligible_tiers ?? (["basic", "pro"] as const).filter(tier => taskPrice(task,tier) !== null);
}

export function taskPrice(task: TaskTerms, tier: TaskTier) {
  return tier === "basic" ? task.basic_cents : task.pro_cents;
}
