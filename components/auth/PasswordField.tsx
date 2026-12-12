"use client";

import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";
import { registrationPasswordHint, registrationPasswordIssue, registrationPasswordMinLength, registrationPasswordPattern } from "@/lib/registration-password";

export function PasswordField({ mode, label = "密码" }: { mode: "login" | "register" | "recovery"; label?: string }) {
  const [visible, setVisible] = useState(false);
  const [issue, setIssue] = useState("");
  const Icon = visible ? EyeOff : Eye;
  const register = mode === "register";

  return <div className="auth-field">
    <label htmlFor="auth-password">{label}</label>
    <div className="auth-password">
      <input id="auth-password" type={visible ? "text" : "password"} name="password"
        autoComplete={mode === "login" ? "current-password" : "new-password"} autoCapitalize="none" spellCheck={false}
        minLength={mode === "login" ? 1 : registrationPasswordMinLength} maxLength={128}
        pattern={register ? registrationPasswordPattern : undefined}
        aria-describedby={register ? "password-help" : undefined}
        aria-invalid={issue ? true : undefined}
        onChange={event => {
          if (issue) setIssue(registrationPasswordIssue(event.currentTarget.value));
        }}
        onBlur={event => {
          if (register && event.currentTarget.value) setIssue(registrationPasswordIssue(event.currentTarget.value));
        }}
        onInvalid={event => {
          if (!register) return;
          event.preventDefault();
          const input = event.currentTarget;
          setIssue(registrationPasswordIssue(input.value));
          if (input.form?.querySelector("input:invalid") === input) input.focus();
        }}
        required />
      <button type="button" onClick={() => setVisible(!visible)} aria-label={visible ? "隐藏密码" : "显示密码"}>
        <Icon size={19} aria-hidden="true" />
      </button>
    </div>
    {register && <small id="password-help" aria-live="polite" className={issue ? "auth-field-error" : undefined}>
      {issue || registrationPasswordHint}
    </small>}
  </div>;
}
