import { ArrowUpRight, Box, Clapperboard, ScanLine } from "lucide-react";
import { WorkspaceDialog } from "./WorkspaceDialog";

import { defaultTools } from "@/lib/course-content";

const icons = [Box, ScanLine, Clapperboard];

export function CourseTools({ tools = defaultTools }: { tools?: typeof defaultTools }) {
  return <WorkspaceDialog title="制作工具" label="查看制作工具" secondary>
    <ul className="wb-tools" aria-label="工具下载">
      {tools.map(({ name, description, url }, index) => {
        const Icon = icons[index] ?? Box;
        return <li key={index}>
        <a href={url} target="_blank" rel="noreferrer" aria-label={`${name}，打开下载页`}>
          <span className="wb-tool-icon"><Icon size={20} aria-hidden="true" /></span>
          <span className="wb-tool-copy"><strong>{name}</strong><span>{description}</span></span>
          <span className="wb-tool-action" aria-hidden="true"><span>去下载</span><ArrowUpRight size={16} /></span>
        </a>
      </li>;
      })}
    </ul>
  </WorkspaceDialog>;
}
