"use client";

import { useActionState, useState } from "react";
import { issueManagedResetCode, resetManagedPassword } from "@/app/account-actions";
import { CopyNumber } from "@/components/worker/CopyNumber";
import { WorkspaceDialog } from "@/components/worker/WorkspaceDialog";

function PasswordResetForm({ id, username, code }: { id: string; username: string; code: boolean }) {
  const [result, reset, pending] = useActionState(code ? issueManagedResetCode : resetManagedPassword, null);
  const label = code ? "重置码" : "新密码";
  return <>
    <p>{code ? `为「${username}」生成一次性重置码，30 分钟内有效。账号本人可在找回密码页设置新密码。`
      : `为「${username}」生成随机密码。重置后旧密码失效，账号会退出已有的登录会话。`}</p>
    <form action={reset} className="work-form">
      <fieldset disabled={pending}>
        <input type="hidden" name="id" value={id} />
        <label>输入登录账号以确认<input name="username" autoComplete="off" required minLength={3} maxLength={40} /></label>
        <button className="button">{pending ? "正在生成…" : "生成" + label}</button>
      </fieldset>
    </form>
    {result?.error && <p className="notice danger" role="alert">{result.error}</p>}
    {result?.value && !pending && <div className="notice success">
      <p role="status">{code ? "已生成一次性重置码" : "已重置密码"}，请复制后私下交给账号本人。</p>
      <CopyNumber key={result.value} value={result.value} label={label} />
    </div>}
  </>;
}

export function PasswordReset({ id, username, code = false }: { id: string; username: string; code?: boolean }) {
  const [open, setOpen] = useState(false);
  const title = code ? "生成一次性重置码" : "重置密码";
  return <WorkspaceDialog title={title} label={code ? "生成重置码" : title} secondary onOpen={() => setOpen(true)} onClose={() => setOpen(false)}>
    {open && <PasswordResetForm id={id} username={username} code={code} />}
  </WorkspaceDialog>;
}
