import { taskTiers, type TaskTier } from "@/lib/task-terms";

export function TaskSettlementFields({ initialTiers }: { initialTiers: TaskTier[] }) {
  return <>
    <fieldset className="task-qualifications">
      <legend>允许领取的资格（发布时至少勾选一项）</legend>
      <div className="actions">{(Object.keys(taskTiers) as TaskTier[]).map(tier =>
        <label key={tier}><input className="adm-check" name="eligible_tiers" type="checkbox" value={tier}
          defaultChecked={initialTiers.includes(tier)} />{taskTiers[tier]}</label>)}</div>
    </fieldset>
    <p className="form-note">纯积分结算，领取时按成员等级锁定积分单价。</p>
  </>;
}
