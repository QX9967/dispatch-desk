"use client";

import { ReviewUpload } from "./ReviewUpload";
import { Select } from "antd";
import { ReviewContext } from "./ReviewContext";
import { useContext, useState } from "react";

const templates = [
  ["交付文件缺失", "请核对交付清单，补齐缺少的文件后重新提交。缺少的文件："],
  ["动作与原片不一致", "请逐帧对照原片并修正有偏差的动作。需修改的时间点和动作："],
  ["工程文件无法打开", "请检查工程文件能否在指定软件中打开，补齐依赖并重新打包。问题说明："],
] as const;
const limit = 1000;

export function ReviewFeedback({ revisionImpact, scored, training, overdue, disputed, points, remaining }: {
  revisionImpact: string; scored: boolean; training: boolean; overdue: boolean; disputed: boolean; points: boolean; remaining: number;
}) {
  const studio=useContext(ReviewContext);
  const [localDecision, changeDecision] = useState(overdue ? "cancelled" : "approved");
  const [localNotes, setNotes] = useState<Record<string,string>>({});
  const decision=studio?.sheet.decision??localDecision;
  const suffix=studio?.suffix??"";
  const notes=studio?.sheet.notes??localNotes;
  const setDecision=(value:string)=>studio?studio.update({decision:value}):changeDecision(value);
  const note = notes[decision] ?? "";
  const setNote = (text: string) => studio?studio.update({notes:{...notes,[decision]:text}}):setNotes({...notes,[decision]:text});
  const prefix = note.trimEnd() ? note.trimEnd() + "\n" : "";
  const approve = decision === "approved";
  const modify = decision === "revise";
  const markText=studio?.sheet.marks.map(m=>
    [`第 ${m.frame} 帧（${m.time.toFixed(3)} 秒）`,m.issue,m.text].filter(Boolean).join(" · ")).join("\n");
  const choices = [
    ["approved", disputed ? "改判通过" : "通过"],
    ...(!disputed ? [["revise","需要修改"]] : []),
    ...(!training ? [["rejected",disputed ? "维持不通过" : "不通过"]] : []),
  ];
  const clock = [Math.floor(remaining / 3600), Math.floor(remaining / 60) % 60, remaining % 60]
    .map(value => String(value).padStart(2, "0")).join(":");
  return <div className="adm-stack">
    {studio && <input type="hidden" name="filters" value={studio.filters}/>}
    {studio?.batch && <input type="hidden" name="batch" value={studio.batch}/>}
    {studio && <input type="hidden" name="sheet" value={JSON.stringify(studio.sheet)}/>}
    {!overdue && <div className="review-choices" role="group" aria-label="审核结果">
      {choices.map(([value,label]) => <button type="button" key={value} aria-pressed={decision === value}
        onClick={() => setDecision(value)}>{label}</button>)}
    </div>}
    {modify && <>
      {revisionImpact && <p className="notice warning" role="status">{revisionImpact}</p>}
      <p className="notice info">{training ? "打回后，新人奖励的重新提交时限为 48 小时。" :
        <>可用修改时间 <strong className="mono">{clock}</strong><br />从打回时恢复计时，审核用时不计入交付时限。</>}</p>
      {markText&&<button type="button" className="button secondary" disabled={prefix.length+markText.length>limit||note.includes(markText)}
        onClick={()=>setNote(prefix+markText)}>将帧号和标注写入修改要求</button>}
      <Select aria-label="修改原因模板" placeholder="选择常用修改意见" value={null} virtual={false}
        onChange={(text: string) => setNote(prefix + text)}
        options={templates.map(([label,value]) => ({label,value,disabled:prefix.length + value.length > limit}))} />
    </>}
    <label>{approve ? scored ? "通过依据" : "审核意见（选填）" : modify ? "修改要求" : overdue ? "关闭说明" : "不通过原因"}
      <textarea name="note" maxLength={limit} rows={3} required={!approve || scored}
        value={note} onChange={event => setNote(event.target.value)}
        placeholder={modify ? "指出需要修改的时间点、问题和验收要求" : approve ? "填写审核反馈" : "请说明原因"} />
    </label>
    <ReviewUpload enabled={modify} />
    {studio&&modify&&<small>附件随审核结果提交，草稿仅保存文字、评分和画面标注。</small>}
    <div className="actions">{training && approve ? <>
      <button className="button" disabled={studio?.blocked} name="decision" value="basic">通过并定为基础{suffix}</button>
      <button className="button secondary" disabled={studio?.blocked} name="decision" value="pro">通过并定为进阶{suffix}</button>
    </> : <button className="button" disabled={studio?.blocked} name="decision" value={decision}>
      {overdue ? "关闭逾期订单" : modify ? "打回修改" : approve ? disputed ? "改判通过" : points ? "通过并计入积分" : "通过验收" :
        disputed ? "维持不通过" : "确认不通过"}{suffix}
    </button>}</div>
  </div>;
}
