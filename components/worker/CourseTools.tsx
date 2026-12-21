"use client";

import { RowNumber } from "@/components/RowNumber";
import { ArrowUpRight, Box, Clapperboard, ScanLine } from "lucide-react";
import { useState } from "react";
import { WorkspaceDialog } from "./WorkspaceDialog";

import { defaultTools, operatingSystems, toolDownloads, type CourseTool, type ToolSystem } from "@/lib/course-content";

const icons = [Box, ScanLine, Clapperboard];

export function CourseTools({ tools = defaultTools }: { tools?: CourseTool[] }) {
  const [system,setSystem] = useState<ToolSystem>("windows");
  return <WorkspaceDialog title="制作工具" label="查看制作工具" secondary>
    <label className="wb-tools-system">操作系统
      <select value={system} onChange={event => setSystem(event.target.value as ToolSystem)}>
        {Object.entries(operatingSystems).map(([key,label]) => <option value={key} key={key}>{label}</option>)}
      </select>
    </label>
    <ul className="wb-tools" aria-label={operatingSystems[system]+" 工具下载"}>
      {tools.map((tool, index) => {
        const { name, description } = tool;
        const url = toolDownloads(tool)[system];
        const Icon = icons[index] ?? Box;
        return <li className="wb-tool-row" key={index}>
          <span className="wb-tool-icon"><Icon size={20} aria-hidden="true" /></span>
          <span className="wb-tool-copy"><strong><RowNumber index={index} />{name}</strong><span>{description}</span></span>
          {url ? <a className="wb-tool-action" href={url} target="_blank" rel="noreferrer" aria-label={`${name} ${operatingSystems[system]} 官方获取页`}>
            官方获取<ArrowUpRight size={16} aria-hidden="true" /></a> : <span className="meta">暂无官方版本</span>}
        </li>;
      })}
    </ul>
  </WorkspaceDialog>;
}
