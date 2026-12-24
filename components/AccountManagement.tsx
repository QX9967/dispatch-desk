import { setManagedAccountState } from "@/app/account-actions";
import { ActionForm } from "./ActionForm";
import { Status } from "./Records";
import { PasswordReset } from "./PasswordReset";

export function AccountManagement({ id, username, enabled, self, canIssueCode = false }: {
  id: string; username: string; enabled: boolean; self?: boolean; canIssueCode?: boolean;
}) {
  return <>
    <div className="row-head"><h2>账号管理</h2><Status value={enabled ? "approved" : "cancelled"} label={enabled ? "已启用" : "已禁用"} /></div>
    <p className="meta">登录账号 <strong>{username}</strong></p>
    <div className="actions">
      {!self && <>
        <ActionForm action={setManagedAccountState} confirm={enabled ? `确认禁用「${username}」？账号将退出登录。` : undefined}>
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="enabled" value={enabled ? "no" : "yes"} />
          <button className="button secondary">{enabled ? "禁用账号" : "启用账号"}</button>
        </ActionForm>
        <PasswordReset id={id} username={username} />
      </>}
      {canIssueCode && enabled && <PasswordReset id={id} username={username} code />}
    </div>
  </>;
}
