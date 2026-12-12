import Link from "next/link";
import { redirect } from "next/navigation";
import { resetBusinessPassword } from "@/app/recovery-actions";
import { accountHome, currentAccount } from "@/lib/auth";
import { ActionForm } from "@/components/ActionForm";
import { PasswordField } from "@/components/auth/PasswordField";
import "@/components/worker/theme.css";
import "@/components/auth/auth.css";

export const metadata = { title: "找回密码" };

export default async function ResetPasswordPage() {
  const account = await currentAccount();
  if (account) redirect(accountHome(account.role));
  return <main className="auth-recovery" aria-labelledby="auth-title">
    <section className="auth-content">
      <div className="auth-content-head">
        <h1 id="auth-title">找回密码</h1>
        <p>成员和渠道商可通过原联系方式联系平台运营，提供账号和所属渠道，核对身份后获取一次性重置码。</p>
      </div>
      <ActionForm action={resetBusinessPassword} className="auth-form">
        <label>账号<input name="username" autoComplete="username" required minLength={3} maxLength={40} /></label>
        <label>一次性重置码<input name="code" autoComplete="one-time-code" spellCheck={false} required maxLength={32} /></label>
        <PasswordField register label="新密码" />
        <label>确认新密码<input name="confirmation" type="password" autoComplete="new-password" required maxLength={128} /></label>
        <p className="form-note">渠道商的新密码至少需要 12 位。</p>
        <button className="button auth-submit">重置密码</button>
      </ActionForm>
      <div className="auth-switch"><Link href="/login">返回登录</Link><Link href="/support">联系平台客服</Link></div>
    </section>
  </main>;
}
