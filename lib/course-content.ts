export const defaultSlides = [
  ["用简单形体搭出人物", "白模把角色、道具或场景搭成基础 3D 结构。用球体和方块就能检查前后位置、身体比例和抱臂姿态。", "由几何体搭成的两个人物"],
  ["白模在 AI 视频里做什么？", "先确定角色轮廓、比例和位置，再检查人物动起来是否符合参考。结构清晰的白模可作为视频和动画制作的参考。", "由方块身体和球形头部组成的人物"],
  ["为什么还要在 Blender 里手调？", "用 Blender 检查破面、重叠和多余的面，再修正角色的比例和姿态。", "原片与简化场景对照"],
  ["新人从哪里开始练？", "先练习切换视角、选择物体、移动和缩放。做完一段动作后，将白模和原片放到同一时间轴，检查朝向、四肢位置和节奏。", "用于练习人物姿态和站位的多个模型"],
  ["从练习到交稿", "按任务要求制作白模，提交原片、白模视频、对比视频和可编辑工程。收到反馈后按指出的位置重做或修改后重新提交。", "领取任务、制作、交付到审核的流程图"],
].map(([title, text, alt], position) => ({ title, text, alt, image: `/workbench/concept-${position + 1}.jpg` }));

export const operatingSystems = { windows: "Windows", mac: "macOS", linux: "Linux" } as const;
export type ToolSystem = keyof typeof operatingSystems;
export type CourseTool = { name: string; description: string; downloads?: Partial<Record<ToolSystem,string | null>> };
export const defaultTools: CourseTool[] = [
  { name: "Blender", description: "编辑白模工程、校正角色动作", downloads: {
    windows: "https://apps.microsoft.com/detail/9pp3c07gtvrh",
    mac: "https://www.blender.org/download/",
    linux: "https://snapcraft.io/blender",
  } },
  { name: "PotPlayer", description: "逐帧查看原视频和白模预览", downloads: { windows: "https://potplayer.tv/?lang=en" } },
  { name: "剪映专业版", description: "对齐时间线并导出对比视频", downloads: {
    windows: "https://www.jianying.com/web/professional",
    mac: "https://apps.apple.com/cn/app/%E5%89%AA%E6%98%A0%E4%B8%93%E4%B8%9A%E7%89%88/id1529999940?platform=mac",
  } },
];

export function toolDownloads(tool: CourseTool) {
  return tool.downloads ?? defaultTools.find(item => item.name.toLowerCase() === tool.name.trim().toLowerCase())?.downloads ?? {};
}

export type CourseContent = {
  title: string; intro: string; tutorial: string; tutorial_url: string | null;
  practice_url: string | null; rubric_url: string | null; model_url?: string | null;
  slides?: typeof defaultSlides; tools?: typeof defaultTools; agreement?: string;
};

export function practiceFiles(content: Pick<CourseContent, "practice_url" | "model_url" | "rubric_url">) {
  return [
    { url: content.practice_url, label: "下载练习素材（ZIP）" },
    { url: content.model_url, label: "下载通用模型（BLEND）" },
    { url: content.rubric_url, label: "下载验收原则（PDF）" },
  ];
}

export function missingCourseRequirements(content: CourseContent) {
  return [
    ["全流程教程视频", content.tutorial_url],
    ["练习 ZIP", content.practice_url],
    ["通用模型（BLEND）", content.model_url],
    ["验收原则（PDF）", content.rubric_url],
    ["试做要求", content.tutorial],
  ].filter(([, value]) => !value?.trim()).map(([label]) => label);
}
