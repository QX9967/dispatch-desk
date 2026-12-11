export const trainingScoreFields = [
  { name: "alignment", label: "动作对齐", max: 40 },
  { name: "project", label: "工程完整", max: 30 },
  { name: "export", label: "导出质量", max: 20 },
  { name: "package", label: "打包规范", max: 10 },
];
export const trainingPassMark = 80;

export const trainingDecisionLabels: Record<string, string> = {
  basic: "已通过 · 基础", pro: "已通过 · 进阶", rework: "打回修改", redo: "打回重做", revise: "打回修改", invalid: "无效提交",
};
