import Link from "next/link";
import { savePlatformRole, savePlatformStaff, setPlatformStaffState } from "@/app/platform-staff-actions";
import { updateSettings } from "@/app/actions";
import { ActionForm } from "@/components/ActionForm";
import { Empty, Status } from "@/components/Records";
import { FilterSelect, FilterTheme } from "@/components/partner/PartnerFilters";
import { channelBands } from "@/lib/channel-points";
import { db } from "@/lib/db";
import { uuid } from "@/lib/input";
import { platformAudit } from "@/lib/platform-audit";
import { staffRights, type StaffRight } from "@/lib/platform-access";
import { amount, dateTime, settings } from "@/lib/records";
import { levels, pointLabel, pointRate } from "@/lib/workbench";
import { adminHref } from "./AdminShell";
import { AdminFilters, AdminHeading, AdminPages, AdminTable, AdminTabs, Back, param, type AdminArgs } from "./AdminPrimitives";

type Role = { id: string; name: string; rights: StaffRight[]; account_count: number };
type Staff = { id: string; username: string; display_name: string | null; role: string; role_name: string; role_id: string | null; enabled: boolean; created_at: Date };
const path = (tab: string, item?: string) => adminHref("settings", { tab, item });
const tabs = [{id:"accounts",label:"后台账号"},{id:"roles",label:"角色与权限"},{id:"rules",label:"平台规则"},{id:"audit",label:"操作记录"}];

async function staffRoles() {
  return (await (await db()).query<Role>(`SELECT r.*,(SELECT count(*)::int FROM platform_staff s WHERE s.role_id=r.id) AS account_count
    FROM platform_roles r ORDER BY name,id`)).rows;
}

async function Accounts({ args }: { args: AdminArgs }) {
  const item = args.item;
  const q = param(args.q).toLowerCase();
  const status = args.status === "enabled" || args.status === "disabled" ? args.status : "";
  const [roles, accounts] = await Promise.all([staffRoles(), (await db()).query<Staff>(`
    SELECT a.id,a.username,s.display_name,a.role,coalesce(r.name,CASE a.role WHEN 'admin' THEN '总管理员' ELSE '结算人员' END) AS role_name,
      s.role_id,coalesce(s.enabled,true) AS enabled,a.created_at
    FROM accounts a LEFT JOIN platform_staff s ON s.account_id=a.id LEFT JOIN platform_roles r ON r.id=s.role_id
    WHERE a.role IN ('admin','payer') OR (a.role='staff' AND s.account_id IS NOT NULL)
    ORDER BY a.role,a.created_at DESC`)]);
  const selected = uuid(item) ? accounts.rows.find(row => row.id === item && row.role === "staff") : undefined;
  if (selected || item === "new") {
    if (!roles.length) return <Empty>请先配置后台角色。</Empty>;
    return <section className="surface adm-card">
      <Back href={path("accounts")} />
      <h2>{selected ? "编辑后台账号" : "开通后台账号"}</h2>
      <ActionForm action={savePlatformStaff} className="work-form">
        {selected && <input type="hidden" name="id" value={selected.id} />}
        <div className="form-grid">
          <label>登录账号<input name="username" required maxLength={40} autoComplete="off" defaultValue={selected?.username} readOnly={Boolean(selected)} /></label>
          <label>显示名称<input name="display_name" maxLength={45} required defaultValue={selected?.display_name ?? ""} /></label>
          <label>{selected ? "新密码（留空则保留）" : "登录密码"}<input type="password" name="password" autoComplete="new-password" minLength={12} maxLength={128} required={!selected} /></label>
          <FilterTheme><FilterSelect name="role_id" label="后台角色" initial={selected?.role_id ?? roles[0].id}
            options={Object.fromEntries(roles.map(role => [role.id,role.name]))} /></FilterTheme>
        </div>
        <button className="button">{selected ? "保存账号" : "开通账号"}</button>
      </ActionForm>
    </section>;
  }
  const visible = accounts.rows.filter(row => (!status || row.enabled === (status === "enabled")) &&
    [row.username,row.display_name,row.role_name].some(value => value?.toLowerCase().includes(q)));
  return <section><div className="adm-section-title"><h2>后台账号</h2><Link className="button" href={path("accounts","new")}>开通账号</Link></div>
    <FilterTheme><AdminFilters view="settings" q={q} placeholder="账号、显示名称或角色" params={{tab:"accounts"}}>
      <FilterSelect name="status" label="账号状态" initial={status} options={{"":"全部状态",enabled:"已启用",disabled:"已停用"}} />
    </AdminFilters></FilterTheme>
    <AdminTable label="后台账号" empty="没有后台账号。" columns={["账号","显示名称","角色","状态","开通时间","操作"]}
      rows={visible.map(row => ({id:row.id,cells:[row.username,row.display_name ?? row.username,row.role_name,
        <Status value={row.enabled ? "approved" : "cancelled"} label={row.enabled ? "已启用" : "已停用"} />,dateTime(row.created_at),
        row.role !== "staff" ? <span className="meta">系统账号</span> : <div className="actions">
          <Link className="adm-link" href={path("accounts",row.id)}>编辑</Link>
          <ActionForm action={setPlatformStaffState}>
            <input type="hidden" name="id" value={row.id} /><input type="hidden" name="enabled" value={row.enabled ? "no" : "yes"} />
            <button className="button secondary">{row.enabled ? "停用" : "启用"}</button>
          </ActionForm>
        </div>]}))} />
  </section>;
}

async function Roles({ item }: { item?: string }) {
  const [rows,adminTotal] = await Promise.all([staffRoles(),(await db()).query<{total:number}>("SELECT count(*)::int AS total FROM accounts WHERE role='admin'")]);
  const selected = uuid(item) ? rows.find(row => row.id === item) : undefined;
  if (selected || item === "new") return <section className="surface adm-card">
    <Back href={path("roles")} /><h2>{selected ? "编辑角色" : "新建角色"}</h2>
    <ActionForm action={savePlatformRole} className="work-form">
      {selected && <input type="hidden" name="id" value={selected.id} />}
      <label>角色名称<input name="name" maxLength={45} required defaultValue={selected?.name} /></label>
      <fieldset className="adm-choices"><legend>允许访问的模块和操作</legend>
        {Object.entries(staffRights).map(([right,label]) => <label key={right}>
          <input type="checkbox" name="rights" value={right} defaultChecked={selected?.rights.includes(right as StaffRight)} />{label}
        </label>)}
      </fieldset>
      <button className="button">保存角色</button>
    </ActionForm>
  </section>;
  return <section><div className="adm-section-title"><h2>角色与权限</h2><Link className="button" href={path("roles","new")}>新建角色</Link></div>
    <AdminTable label="后台角色" empty="当前没有自定义角色。" columns={["角色","权限范围","账号数","操作"]}
      rows={[{id:"admin",cells:["总管理员","全部权限",adminTotal.rows[0].total,"系统角色"]},
        ...rows.map(row => ({id:row.id,cells:[row.name,row.rights.map(right => staffRights[right]).join("、") || "未分配权限",row.account_count,
          <Link href={path("roles",row.id)} className="adm-link">编辑</Link>]}))]} />
  </section>;
}

async function Rules() {
  const [config,bands] = await Promise.all([settings(),channelBands()]);
  return <>
    <div className="adm-grid">
      <section className="surface adm-card"><h2>任务规则</h2>
        <ul><li>新人须通过试做才可领取任务，初始在手额度为 20 秒。</li>
          <li>按时长发布的任务由一人领取，须在领取后 24 小时内首次交付。素材复核期间暂停计时。</li>
          <li>首次交付逾期时回收任务，并按任务时长扣除经验。</li>
          <li>验收通过后释放额度并计入积分。打回后按审核意见重做或修改，再提交新版本。</li></ul>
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
  const { rows, more } = await platformAudit(page);
  return <>
    <AdminTable label="平台操作记录" empty="目前没有后台操作记录。" columns={["时间","操作人","操作","对象","说明"]}
      rows={rows.map(row => ({id:row.id,cells:[dateTime(row.created_at),row.username,row.action,row.target,row.note ?? "—"]}))} />
    <AdminPages view="settings" params={{tab:"audit"}} page={page} more={more} />
  </>;
}

export function PlatformSettings({ args, page }: { args: AdminArgs; page: number }) {
  const tab = tabs.find(row => row.id === args.tab)?.id ?? "accounts";
  return <>
    <AdminHeading title="平台设置" />
    <AdminTabs label="平台设置" active={tab} tabs={tabs.map(row => ({...row,href:path(row.id)}))} />
    {tab === "accounts" ? <Accounts args={args} /> : tab === "roles" ? <Roles item={args.item} /> :
      tab === "rules" ? <Rules /> : <AuditDesk page={page} />}
  </>;
}
