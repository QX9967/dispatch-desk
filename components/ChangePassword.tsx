"use client";

import { useState } from "react";
import { changeOwnPassword } from "@/app/account-actions";
import { registrationPasswordHint, registrationPasswordMinLength } from "@/lib/registration-password";
import { ActionForm } from "./ActionForm";
import { WorkspaceDialog } from "./worker/WorkspaceDialog";

export function ChangePassword({ role = "admin" }: { role?: "worker" | "partner" | "admin" }) {
  const [open, setOpen] = useState(false);
  const min = role === "worker" ? registrationPasswordMinLength : role === "partner" ? 8 : 12;
  return <div><WorkspaceDialog title="修改密码" label="修改密码" secondary onOpen={() => setOpen(true)} onClose={() => setOpen(false)}>
    {open && <ActionForm action={changeOwnPassword} className="work-form">
      <label>当前密码<input name="current_password" type="password" autoComplete="current-password" required maxLength={128} /></label>
      <label>新密码<input name="password" type="password" autoComplete="new-password" required minLength={min} maxLength={128} /></label>
      {role === "worker" && <p className="form-note">{registrationPasswordHint}</p>}
      <label>确认新密码<input name="confirmation" type="password" autoComplete="new-password" required minLength={min} maxLength={128} /></label>
      <button className="button">保存新密码</button>
    </ActionForm>}
  </WorkspaceDialog></div>;
}
