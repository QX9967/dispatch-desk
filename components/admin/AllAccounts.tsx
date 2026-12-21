import { RowAction } from "@/components/RowAction";
import Link from "next/link";
import { openManagedAccount } from "@/app/account-actions";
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
import { AdminFilters, AdminHeading, AdminPages, AdminTable, AdminTabs, Back, type AdminArgs } from "./AdminPrimitives";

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
            <label>{customer ? "委托方名称" : "显示名称（选填）"}<input name="display_name" maxLength={60} required={customer} /></label>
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
    const self = account.id === actor.id;
    return <>
      <Back href={managedAccountPath()} />
      <div className="adm-grid">
        <section className="surface adm-card">
          <p className="meta">{accountRoles[account.role]} · {dateTime(account.created_at)} 开通</p>
          <AccountManagement id={account.id} username={account.username} displayName={account.display_name}
            enabled={account.enabled} self={self} requiredName={account.role === "customer"} canIssueCode />
          {account.role === "customer" && <Link className="button secondary" href={adminHref("customer-orders", { item: "new", customer: account.id })}>为该委托方发布订单</Link>}
          {self && <Link className="button secondary" href="/?view=account">进入个人中心修改密码</Link>}
        </section>
      </div>
    </>;
  }

  const role = args.role && Object.hasOwn(accountRoles, args.role) ? args.role : "";
  const state = args.status === "enabled" || args.status === "disabled" ? args.status : "";
  const { rows, more } = await managedAccounts(role, state, page);
  return <section>
    <AdminHeading title="账号管理" summary="开通账号、管理登录状态和重置密码。"><Link className="button" href={managedAccountPath("new")}>开通账号</Link></AdminHeading>
    <FilterTheme>
      <AdminFilters view="accounts">
        <FilterSelect name="role" label="账号类型" initial={role} options={{ "": "全部类型", ...accountRoles }} />
        <FilterSelect name="status" label="账号状态" initial={state} options={{ "": "全部状态", enabled: "已启用", disabled: "已禁用" }} />
      </AdminFilters>
    </FilterTheme>
    <AdminTable label="全平台账号" empty="没有找到匹配的账号。" columns={["登录账号", "显示名称", "类型", "状态", "开通时间", "操作"]}
      rows={rows.map(row => ({ id: row.id, cells: [
        row.username, row.display_name ?? "—", accountRoles[row.role],
        <Status value={row.enabled ? "approved" : "cancelled"} label={row.enabled ? "已启用" : "已禁用"} />, dateTime(row.created_at),
        <RowAction action="manage" href={managedAccountPath(row.id)} label={"管理账号 "+row.username} />,
      ] }))} />
    <AdminPages view="accounts" params={{ role, status: state }} page={page} more={more} />
  </section>;
}
