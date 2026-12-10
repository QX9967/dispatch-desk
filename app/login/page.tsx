import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, ClipboardCheck, ListChecks } from "lucide-react";
import { accountHome, currentAccount } from "@/lib/auth";
import { activeReferral } from "@/lib/recruiting";
import { ActionForm } from "@/components/ActionForm";
import { Shell } from "@/components/Shell";
import { signIn } from "../actions";

export default async function Login({ searchParams }: { searchParams: Promise<{ mode?: string; ref?: string }> }) {
  const [account, args] = await Promise.all([currentAccount(), searchParams]);
  if (account) redirect(accountHome(account.role));
  const register = args.mode === "register";
  const referred = register && args.ref !== undefined;
  const validReferral = referred && await activeReferral(args.ref);
  return <Shell><div className="auth-layout">
    <section className="auth-panel">
      <Link className="external back" href="/"><ArrowLeft size={16} />返回任务大厅</Link>
      <h1>{register ? "注册接单账号" : "登录接单平台"}</h1>
      {referred && !validReferral ? <>
        <p className="notice warning">这条招募链接已停用或无效，请向邀请人索取有效链接。</p>
        <Link className="external" href="/login?mode=register">通过普通入口注册</Link>
      </> : <ActionForm key={String(register) + (args.ref ?? "")} action={signIn}>
        <input type="hidden" name="mode" value={register ? "register" : "login"} />
        {validReferral && <input type="hidden" name="referral" value={args.ref} />}
        {validReferral && <p className="notice info">本次注册会记录当前招募链接。</p>}
        <label>账号<input name="username" autoComplete="username" autoCapitalize="none" minLength={3} maxLength={40} required /></label>
        <label>密码<input type="password" name="password" autoComplete={register ? "new-password" : "current-password"} minLength={register ? 12 : 1} maxLength={128} required /></label>
        {register && <p className="form-note">账号使用字母、数字、短横线或下划线。密码至少 12 个字符。</p>}
        <button className="button">{register ? "注册并进入培训" : "登录"}</button>
      </ActionForm>}
      <Link className="external" href={register ? "/login" : "/login?mode=register"}>{register ? "已有账号，去登录" : "首次接单，注册账号"}</Link>
    </section>
    <aside className="auth-aside" aria-label="接单须知">
      <ClipboardCheck size={24} /><h2>试做审核</h2><p>完成一次试做，审核通过后可领取正式任务。</p>
      <ListChecks size={24} /><h2>订单记录</h2><p>用同一账号在手机和电脑查看交付、审核和领款进度。</p>
    </aside>
  </div></Shell>;
}
