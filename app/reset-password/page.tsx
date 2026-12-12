import Link from "next/link";
import { redirect } from "next/navigation";
import { resetBusinessPassword } from "@/app/recovery-actions";
import { accountHome, currentAccount } from "@/lib/auth";
import { ActionForm } from "@/components/ActionForm";
import { AuthLayout } from "@/components/auth/AuthLayout";
import { PasswordField } from "@/components/auth/PasswordField";

export const metadata = { title: "找回密码" };

export default async function ResetPasswordPage() {
  const account = await currentAccount();
  if (account) redirect(accountHome(account.role));
  return <AuthLayout title="找回密码" description="向平台管理员获取一次性重置码，填写后设置新密码。">
    <ActionForm action={resetBusinessPassword} className="auth-form">
      <label className="auth-field">账号<input name="username" autoComplete="username" autoCapitalize="none" required minLength={3} maxLength={40} /></label>
      <label className="auth-field">一次性重置码<input name="code" autoComplete="one-time-code" autoCapitalize="none" spellCheck={false} required minLength={32} maxLength={32} /></label>
      <PasswordField mode="recovery" label="新密码" />
      <label className="auth-field">确认新密码<input name="confirmation" type="password" autoComplete="new-password" required minLength={8} maxLength={128} /></label>
      <button className="button auth-submit">重置密码</button>
    </ActionForm>
    <div className="auth-switch"><Link href="/login">返回登录</Link><Link href="/support">联系平台客服</Link></div>
  </AuthLayout>;
}
