"use client";

import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";

export function PasswordField({ register }: { register: boolean }) {
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;

  return <div className="auth-field">
    <label htmlFor="auth-password">密码</label>
    <div className="auth-password">
      <input id="auth-password" type={visible ? "text" : "password"} name="password"
        autoComplete={register ? "new-password" : "current-password"}
        minLength={register ? 12 : 1} maxLength={128} aria-describedby={register ? "password-help" : undefined} required />
      <button type="button" onClick={() => setVisible(!visible)} aria-label={visible ? "隐藏密码" : "显示密码"}>
        <Icon size={19} aria-hidden="true" />
      </button>
    </div>
    {register && <small id="password-help">至少 12 个字符</small>}
  </div>;
}
