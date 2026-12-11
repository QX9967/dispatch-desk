"use client";

import { useState } from "react";

const templates = [
  ["交付文件缺失", "请核对交付清单，补齐缺少的文件后重新提交。缺少的文件："],
  ["动作与原片不一致", "请逐帧对照原片并修正有偏差的动作。需修改的时间点和动作："],
  ["工程文件无法打开", "请检查工程文件能否在指定软件中打开，补齐依赖并重新打包。问题说明："],
  ["链接权限受限", "请开放成果链接的查看和下载权限，验证链接后重新提交。"],
] as const;
const limit = 1000;

export function ReviewFeedback({ scored }: { scored: boolean }) {
  const [note, setNote] = useState("");
  const prefix = note.trimEnd() ? note.trimEnd() + "\n" : "";
  return <>
    <label>退回原因模板
      <select value="" onChange={event => {
        if (event.target.value) setNote(prefix + event.target.value);
      }}>
        <option value="">选择模板并填写具体问题</option>
        {templates.map(([label, text]) => <option key={label} value={text} disabled={prefix.length + text.length > limit}>{label}</option>)}
      </select>
    </label>
    <label>{scored ? "给成员的反馈" : "处理说明"}
      <textarea name="note" maxLength={limit} rows={3} required={scored} value={note} onChange={event => setNote(event.target.value)}
        placeholder={scored ? "填写通过依据、重做要求或修改意见" : "填写打回重做、修改、不通过或关闭的原因"} />
    </label>
  </>;
}
