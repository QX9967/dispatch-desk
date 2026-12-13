import Link from "next/link";
import { ArrowRight, ClipboardCheck } from "lucide-react";
import { redirect } from "next/navigation";
import { accountHome, currentAccount } from "@/lib/auth";
import { activeReferral, learningPath } from "@/lib/recruiting";
import { uuid } from "@/lib/input";
import { accountRoles } from "@/lib/managed-accounts";
import { registrationPasswordMinLength } from "@/lib/registration-password";
import { signIn, switchForRegistration } from "@/app/actions";
import { ActionForm } from "@/components/ActionForm";
import { PasswordField } from "./PasswordField";
import { LoginForm } from "./LoginForm";
import { ContinueWork } from "./ContinueWork";
import { AuthLayout } from "./AuthLayout";

export async function AuthScreen({ register = false, referral, task, learn, passwordReset }: {
  register?: boolean; referral?: unknown; task?: unknown; learn?: unknown; passwordReset?: boolean;
}) {
  const account = await currentAccount();
  const learning = !register && uuid(learn) ? learn.toLowerCase() : null;
  const referred = register && referral !== undefined;
  if (account && !referred) redirect(account.role === "worker" && learning === account.id ? learningPath(account.id) : accountHome(account.role));
  const channel = referred ? await activeReferral(referral) : undefined;
  const validReferral = channel && uuid(referral);
  const validTask = !register && uuid(task) ? task : null;
  const identity = account && accountRoles[account.role];
  const resume = account && <ContinueWork accountId={account.id} role={account.role} home={accountHome(account.role)} />;
  const fields = <>
    {register && <input type="hidden" name="mode" value="register" />}
    {validTask && <input type="hidden" name="task" value={validTask} />}
    {learning && <input type="hidden" name="learn" value={learning} />}
    {validReferral && <><input type="hidden" name="referral" value={referral} />
      <p className="auth-referral"><ClipboardCheck size={16} aria-hidden="true" />通过「{channel.name}」的招募链接注册</p></>}
    <div className="auth-field">
      <label htmlFor="auth-username">账号</label>
      <input id="auth-username" name="username" autoComplete="username" autoCapitalize="none" spellCheck={false}
        minLength={3} maxLength={40} aria-describedby={register ? "username-help" : undefined} required />
      {register && <small id="username-help">3–40 位字母、数字、下划线或短横线</small>}
    </div>
    <PasswordField mode={register ? "register" : "login"} />
    {register && <label className="auth-field">确认密码<input name="confirmation" type="password" autoComplete="new-password"
      minLength={registrationPasswordMinLength} maxLength={128} required /></label>}
    <button className="button auth-submit">{register ? "注册并进入培训" : "登录"} <ArrowRight size={17} aria-hidden="true" /></button>
  </>;

  const title = account ? "渠道注册邀请" : register ? "创建接单账号" : "登录数渡";
  const description = account ? undefined : register ? "注册后即可进入新人培训并提交试做。"
    : learning ? "请使用你的接单账号登录并继续学习。" : "使用你的账号进入对应的工作台。";
  return <AuthLayout title={title} description={description}>
    {passwordReset && <p className="notice success" role="status">密码已更新，请使用新密码登录。</p>}
    {referred && !validReferral ? <div className="auth-unavailable">
      <p className="notice warning">这条招募链接已停用或无效，请向邀请人索取有效链接。</p>
      {resume || <Link className="button secondary" href="/register">通过普通入口注册</Link>}
    </div> : account && validReferral ? <div className="auth-unavailable">
      <dl className="wb-facts auth-invite-facts">
        <div><dt>当前身份</dt><dd>{account.username} · {identity}</dd></div>
        <div><dt>邀请渠道</dt><dd>{channel.name}</dd></div>
      </dl>
      <p className="form-note">切换会退出当前账号，并继续使用这条渠道邀请注册。</p>
      <div className="actions">
        {resume}
        <ActionForm action={switchForRegistration}>
          <input type="hidden" name="referral" value={referral} />
          <button className="button">切换账号注册</button>
        </ActionForm>
      </div>
    </div> : register ?
      <ActionForm key={validReferral ? referral : "register"} action={signIn} className="auth-form">{fields}</ActionForm> :
      <LoginForm key={validTask ?? learning ?? "login"}>{fields}</LoginForm>}
    {!account && <div className="auth-switch">
      <span>{register ? "已有接单账号？" : "第一次来接单？"}</span>
      <Link href={register ? "/login" : "/register"}>{register ? "去登录" : "立即注册"}</Link>
      {!register && <Link href="/reset-password">忘记密码</Link>}
    </div>}
  </AuthLayout>;
}
