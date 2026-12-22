import { updateSettings } from "@/app/actions";
import { ActionForm } from "@/components/ActionForm";
import { channelBands } from "@/lib/channel-points";
import { platformAudit } from "@/lib/platform-audit";
import { auditDisplay } from "@/lib/demo-records";
import { amount, dateTime, settings } from "@/lib/records";
import { levels, pointLabel, pointRate } from "@/lib/workbench";
import { adminHref } from "./AdminShell";
import { AdminHeading, AdminTable, AdminTabs, type AdminArgs } from "./AdminPrimitives";

const path = (tab: string) => adminHref("settings", { tab });
const tabs = [{id:"rules",label:"平台规则"},{id:"audit",label:"操作记录"}];

async function Rules() {
  const [config,bands] = await Promise.all([settings(),channelBands()]);
  return <>
    <div className="adm-grid">
      <section className="surface adm-card"><h2>任务规则</h2>
        <ul><li>新人须通过试做才可领取任务，初始在手额度为 20 秒。</li>
          <li>任务默认开放领取 6 小时，名额 1 人。领取后默认有 12 小时交付，素材复核与交付审核期间暂停计时。</li>
          <li>首次交付逾期时回收任务，并按任务时长扣除经验。</li>
          <li>验收通过后释放额度并计入积分。打回后按审核意见修改，再提交新版本。</li>
          <li>同一任务前两次打回只警告，第 3 次打回扣除本单积分的 10%，每单只扣一次。</li>
          <li>首单第 3 次打回时若待兑换积分为零，本单免扣，账户冻结 24 小时。期间暂停接单和兑换，仍可修改交付，到期自动解冻。</li>
          <li>按领取顺序，连续 3 个任务各被打回至少 3 次，暂停接单 48 小时。已有任务仍可提交。</li></ul>
      </section>
      <section className="surface adm-card"><h2>客服与新人奖励</h2>
        <ActionForm action={updateSettings} className="work-form">
          <label>客服微信<input name="support_wechat" maxLength={100} defaultValue={config.support_wechat ?? ""} /></label>
          <div className="form-grid"><label>新人奖励金额（元）<input name="bonus" inputMode="decimal" defaultValue={amount(config.bonus_cents)} /></label>
            <label>奖励时限（小时）<input name="hours" type="number" min={1} max={720} required defaultValue={config.bonus_hours} /></label></div>
          <button className="button">保存设置</button>
        </ActionForm>
      </section>
    </div>
    <section className="adm-section"><div className="adm-section-title"><h2>成员等级与单价</h2></div>
      <AdminTable label="成员等级" empty="暂无规则。" columns={["等级","经验门槛","在手额度","积分单价"]}
        rows={levels.map(row => ({id:row.title,cells:[row.title,row.min,row.cap+" 秒",pointRate(row.rate)]}))} />
    </section>
    <section className="adm-section"><div className="adm-section-title"><h2>渠道提成与里程碑</h2></div>
      <AdminTable label="渠道等级" empty="暂无规则。" columns={["等级","合格时长起点","积分单价","里程碑奖励"]}
        rows={bands.map(row => ({id:String(row.level),cells:[row.level+" 级",row.start_seconds+" 秒",pointRate(row.rate_tenths),row.reward_tenths ? pointLabel(row.reward_tenths) : "—"]}))} />
    </section>
  </>;
}

async function AuditDesk({ page }: { page: number }) {
  const { rows, pagination } = await platformAudit(page);
  return <>
    <AdminTable pagination={pagination} label="平台操作记录" empty="目前没有后台操作记录。" columns={["时间","操作人","操作","对象","说明"]}
      rows={rows.map(row => {
        const { demo, action, note } = auditDisplay(row);
        const actor = demo ? <>{row.username} <span className="status info">演示数据</span></> : row.username;
        return {id:row.id,cells:[dateTime(row.created_at),actor,action,row.target,note ?? "—"]};
      })} />
  </>;
}

export function PlatformSettings({ args, page }: { args: AdminArgs; page: number }) {
  const tab = args.tab === "audit" ? "audit" : "rules";
  return <>
    <AdminHeading title="平台设置" />
    <AdminTabs label="平台设置" active={tab} tabs={tabs.map(row => ({...row,href:path(row.id)}))} />
    {tab === "rules" ? <Rules /> : <AuditDesk page={page} />}
  </>;
}
