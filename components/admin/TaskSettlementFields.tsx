"use client";

import { useState, type ReactNode } from "react";
import { taskTiers, type SettlementMode, type TaskTier } from "@/lib/task-terms";

export function TaskSettlementFields({ initial, initialTiers, prices, children }: {
  initial: SettlementMode; initialTiers: TaskTier[]; prices: Record<TaskTier,string>; children: ReactNode;
}) {
  const [mode, setMode] = useState(initial);
  const [tiers, setTiers] = useState(initialTiers);
  return <>
    <label>结算方式<select name="settlement_mode" value={mode} onChange={event => setMode(event.target.value as SettlementMode)}>
      <option value="points">纯积分</option>
      <option value="cash">现金</option>
      {initial === "legacy" && <option value="legacy">积分与现金（历史任务）</option>}
    </select></label>
    <fieldset className="task-qualifications">
      <legend>允许领取的资格</legend>
      <div className="actions">{(Object.keys(taskTiers) as TaskTier[]).map(tier =>
        <label key={tier}><input name="eligible_tiers" type="checkbox" value={tier} checked={tiers.includes(tier)}
          onChange={event => setTiers(event.target.checked ? [...tiers,tier] : tiers.filter(value => value !== tier))} />{taskTiers[tier]}</label>)}</div>
    </fieldset>
    <div className={mode !== "points" ? "form-grid" : undefined} hidden={mode === "points"}>
      {Object.entries(taskTiers).map(([key,label]) => {
        const tier = key as TaskTier;
        return <label key={tier}>{label}现金金额（元）
          <input name={tier+"_price"} inputMode="decimal" defaultValue={prices[tier]} disabled={mode === "points" || !tiers.includes(tier)} />
        </label>;
      })}
    </div>
    {mode === "points" && <p className="form-note">发布前请填写视频时长，提供原片和任务素材。领取时按成员等级锁定积分单价。</p>}
    {children}
  </>;
}
