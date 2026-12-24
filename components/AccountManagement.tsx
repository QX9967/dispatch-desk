import type { ReactNode } from "react";
import Link from "next/link";
import { setManagedAccountState } from "@/app/account-actions";
import { ActionForm } from "./ActionForm";
import { PasswordReset } from "./PasswordReset";

export function AccountManagement({ id, username, enabled, self, canIssueCode = false, children }: {
  id: string; username: string; enabled: boolean; self?: boolean; canIssueCode?: boolean; children?: ReactNode;
}) {
  return <div className="account-actions" role="group" aria-label={username + " 的账号操作"}>
    {children}
    {self ? <Link className="button secondary" href="/?view=account">修改密码</Link>
      : <PasswordReset id={id} username={username} />}
    {canIssueCode && enabled && <PasswordReset id={id} username={username} code />}
    {!self && <ActionForm action={setManagedAccountState} confirm={enabled ? `确认禁用「${username}」？账号将退出登录。` : undefined}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="enabled" value={enabled ? "no" : "yes"} />
      <button className={"button secondary" + (enabled ? " account-disable" : "")}>{enabled ? "禁用" : "启用"}</button>
    </ActionForm>}
  </div>;
}
