import { redirect } from "next/navigation";
import { WorkspaceDialog } from "@/components/worker/WorkspaceDialog";
import Link from "next/link";
import { openManagedAccount, saveCustomerName } from "@/app/account-actions";
import { AccountManagement } from "@/components/AccountManagement";
import { ActionForm } from "@/components/ActionForm";
import { Empty, Status } from "@/components/Records";
import type { Account } from "@/lib/auth";
import { uuid } from "@/lib/input";
import { accountRoles, managedAccount, managedAccountPath, managedAccounts } from "@/lib/managed-accounts";
import { dateTime } from "@/lib/records";
import { registrationPasswordHint, registrationPasswordMinLength } from "@/lib/registration-password";
import { FilterSelect, FilterTheme } from "@/components/partner/PartnerFilters";
import { adminHref } from "./AdminShell";
import { BatchSelection, RowCheck } from "./BatchSelection";
import { AdminFilters, AdminHeading, AdminTable, AdminTabs, Back, type AdminArgs } from "./AdminPrimitives";

export async function AllAccounts({ actor, args, page }: { actor: Account; args: AdminArgs; page: number }) {
  if (args.item === "new") {
    const role = args.role === "admin" || args.role === "worker" || args.role === "partner" ? args.role : "customer";
    const customer = role === "customer";
    const heading = customer ? "开通委托方账号" : "开通" + accountRoles[role] + "账号";
    return <section className="surface adm-card">
      <Back href={managedAccountPath()} />
      <h2>{heading}</h2>
      <AdminTabs label="选择账号角色" active={role} tabs={Object.entries(accountRoles).map(([id,label]) => ({
        id, label, href: managedAccountPath("new") + "&role=" + id,
      }))} />
      {role === "partner" ? <div><Link className="button" href={adminHref("channels", { item: "new" })}>开通渠道并创建渠道商账号</Link></div> :
        <ActionForm action={openManagedAccount} className="work-form" key={role}>
          <input type="hidden" name="role" value={role} />
          <div className="form-grid">
            {customer && <label>委托方名称<input name="customer_name" maxLength={60} required /></label>}
            <label>登录账号<input name="username" autoComplete="off" minLength={3} maxLength={40} required /></label>
            <label>初始密码<input name="password" type="password" autoComplete="new-password"
              minLength={role === "worker" ? registrationPasswordMinLength : 12} maxLength={128} required />
              {role === "worker" && <small className="meta">{registrationPasswordHint}</small>}</label>
          </div>
          <button className="button">开通账号</button>
        </ActionForm>}
    </section>;
  }

  if (uuid(args.item)) {
    const account = await managedAccount(args.item);
    if (!account) return <><Back href={managedAccountPath()} /><Empty>找不到该账号。</Empty></>;
    redirect(adminHref("accounts", { q: account.username, role: account.role, done: args.done }));
  }

  const role = args.role && Object.hasOwn(accountRoles, args.role) ? args.role : "";
  const state = args.status === "enabled" || args.status === "disabled" ? args.status : "";
  const q = args.q?.trim().slice(0,100) ?? "";
  const { rows, pagination } = await managedAccounts(role, state, page, q);
  const roles: Record<string, "worker" | "partner" | "customer"> = {};
  const labels: Record<string, string> = {};
  for (const row of rows) {
    if (row.role === "admin") continue;
    roles[row.id] = row.role;
    labels[row.id] = [row.username, row.customer_name ?? row.channel_name, accountRoles[row.role]].filter(Boolean).join(" · ");
  }
  const ids = Object.keys(roles);
  return <section>
    <AdminHeading title="账号管理" summary="可勾选多个账号批量删除。管理员账号受保护。"><Link className="button" href={managedAccountPath("new")}>开通账号</Link></AdminHeading>
    <FilterTheme>
      <AdminFilters view="accounts">
        <label className="adm-member-search">搜索账号<input name="q" key={q} defaultValue={q} maxLength={100} placeholder="登录账号、委托方或渠道名称" /></label>
        <FilterSelect name="role" label="账号类型" initial={role} options={{ "": "全部类型", ...accountRoles }} />
        <FilterSelect name="status" label="账号状态" initial={state} options={{ "": "全部状态", enabled: "已启用", disabled: "已禁用" }} />
      </AdminFilters>
    </FilterTheme>
    <BatchSelection key={[role,state,q,page,...ids].join(":")} ids={ids} purge={{kind:"accounts",labels,roles}}>
      <AdminTable pagination={pagination} label="全平台账号" empty="没有找到匹配的账号。" columns={["登录账号", "类型", "状态", "开通时间", "操作"]}
        rows={rows.map(row => ({ id: row.id, selection: row.role === "admin" ? null : <RowCheck id={row.id} label={labels[row.id]} />, cells: [
          <div>{row.username}{(row.customer_name || row.channel_name) && <p className="meta">{row.customer_name ?? row.channel_name}</p>}</div>, accountRoles[row.role],
          <Status value={row.enabled ? "approved" : "cancelled"} label={row.enabled ? "已启用" : "已禁用"} />, dateTime(row.created_at),
          <AccountManagement id={row.id} username={row.username} enabled={row.enabled} self={row.id === actor.id} canIssueCode>
            {row.role === "customer" && <>
              <Link className="button secondary" href={adminHref("customer-orders", { item: "new", customer: row.id })}>发布订单</Link>
              <WorkspaceDialog key={row.customer_name} title={"修改委托方名称 · " + row.username} label="修改名称" secondary>
                <ActionForm action={saveCustomerName} className="work-form">
                  <input type="hidden" name="id" value={row.id} />
                  <label>委托方名称<input name="customer_name" maxLength={60} defaultValue={row.customer_name ?? ""} required /></label>
                  <button className="button">保存名称</button>
                </ActionForm>
              </WorkspaceDialog>
            </>}
          </AccountManagement>,
        ] }))} />
    </BatchSelection>
  </section>;
}
