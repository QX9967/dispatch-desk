"use client";

import { useState } from "react";
import { linkImportMember } from "@/app/import-member-actions";
import { ActionForm } from "@/components/ActionForm";

export function LinkImportMember({ order, code, current, members }: {
  order: string; code: string; current: string;
  members: { id: string; username: string; display_name: string | null }[];
}) {
  const [query,setQuery] = useState("");
  const [choice,setChoice] = useState("");
  const matches = members.filter(m => (m.username+" "+(m.display_name ?? "")).toLowerCase().includes(query.trim().toLowerCase()));
  const selected = matches.find(m => m.id === choice);
  const unlink = choice === "unlink" && !!current;
  const action = unlink ? "解除关联" : current ? "更换成员" : "关联成员";
  return <ActionForm action={linkImportMember} className="work-form"
    confirm={unlink ? "确认解除 "+code+" 的成员关联？" : "确认将 "+code+" 关联到 "+selected?.username+"？仅登记历史归属，不发放积分。"}>
    <input type="hidden" name="id" value={order} />
    <input type="hidden" name="current" value={current} />
    <input type="hidden" name="member" value={selected?.id ?? ""} />
    <label>查找成员<input type="search" placeholder="登录账号或显示名称" value={query}
      onChange={event => {setQuery(event.target.value); setChoice("");}} /></label>
    <label>选择成员<select value={choice} required onChange={event => setChoice(event.target.value)}>
      <option value="">{matches.length ? "请选择实际交付人" : "未找到匹配成员"}</option>
      {matches.map(m => <option key={m.id} value={m.id}>{m.username}{m.display_name ? " · "+m.display_name : ""}</option>)}
      {current && <option value="unlink">解除当前关联</option>}
    </select></label>
    <button className="button" disabled={!selected && !unlink}>{action}</button>
  </ActionForm>;
}
