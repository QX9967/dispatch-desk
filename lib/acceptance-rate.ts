const percent = new Intl.NumberFormat("zh-CN", { style: "percent", maximumFractionDigits: 1 });

export function acceptanceRate(row: { acceptance_ratio: number | null }) {
  return row.acceptance_ratio === null ? "暂无样本" : percent.format(row.acceptance_ratio);
}
