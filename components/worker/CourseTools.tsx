import { ArrowUpRight, Box, Clapperboard, ScanLine } from "lucide-react";
import { WorkspaceDialog } from "./WorkspaceDialog";

const tools = [
  { name: "Blender", description: "编辑白模工程、校正角色动作", platform: "Windows / macOS / Linux", url: "https://www.blender.org/download/", icon: Box },
  { name: "PotPlayer", description: "逐帧查看原视频和白模预览", platform: "Windows", url: "https://potplayer.tv/", icon: ScanLine },
  { name: "剪映专业版", description: "对齐时间线并导出对比视频", platform: "macOS", url: "https://apps.apple.com/cn/app/id1529999940", icon: Clapperboard },
];

export function CourseTools() {
  return <WorkspaceDialog title="制作工具" label="查看制作工具" secondary>
    <ul className="wb-tools" aria-label="工具下载">
      {tools.map(({ name, description, platform, url, icon: Icon }) => <li key={name}>
        <a href={url} target="_blank" rel="noreferrer" aria-label={`${name}，${platform}，打开下载页`}>
          <span className="wb-tool-icon"><Icon size={20} aria-hidden="true" /></span>
          <span className="wb-tool-copy"><strong>{name}</strong><span>{description}</span><small>{platform}</small></span>
          <span className="wb-tool-action" aria-hidden="true"><span>去下载</span><ArrowUpRight size={16} /></span>
        </a>
      </li>)}
    </ul>
  </WorkspaceDialog>;
}
