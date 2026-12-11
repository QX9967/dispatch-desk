import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Clapperboard, ClipboardCheck, LayoutGrid } from "lucide-react";
import { redirect } from "next/navigation";
import { accountHome, currentAccount } from "@/lib/auth";
import { activeReferral, learningPath } from "@/lib/recruiting";
import { uuid } from "@/lib/input";
import { signIn } from "@/app/actions";
import { ActionForm } from "@/components/ActionForm";
import { PasswordField } from "./PasswordField";
import { LoginForm } from "./LoginForm";
import "@/components/worker/theme.css";
import "./auth.css";

function AuthArtwork() {
  return <aside className="auth-studio" aria-labelledby="auth-studio-title">
    <div className="auth-studio-copy">
      <span>AI 视频白模实训</span>
      <h2 id="auth-studio-title">从试做到第一单</h2>
    </div>
    <div className="auth-studio-frame">
      <Image src="/workbench/frame-model.jpg" alt="白模训练画面中的人物与道具" fill sizes="(max-width: 780px) 1px, 42vw" loading="eager" />
    </div>
    <ol className="auth-steps" aria-label="开始接单的步骤">
      <li><Clapperboard size={17} aria-hidden="true" />新人培训</li>
      <li><ClipboardCheck size={17} aria-hidden="true" />试做审核</li>
      <li><LayoutGrid size={17} aria-hidden="true" />领取任务</li>
    </ol>
  </aside>;
}

export async function AuthScreen({ register = false, referral, task, learn }: {
  register?: boolean; referral?: unknown; task?: unknown; learn?: unknown;
}) {
  const account = await currentAccount();
  const learning = !register && uuid(learn) ? learn.toLowerCase() : null;
  if (account) redirect(account.role === "worker" && learning === account.id ? learningPath(account.id) : accountHome(account.role));
  const referred = register && referral !== undefined;
  const channel = referred ? await activeReferral(referral) : undefined;
  const validReferral = channel && uuid(referral);
  const validTask = !register && uuid(task) ? task : null;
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
    <PasswordField register={register} />
    <button className="button auth-submit">{register ? "注册并进入培训" : "登录"} <ArrowRight size={17} aria-hidden="true" /></button>
  </>;

  return <div className="auth-page">
    <header className="auth-header">
      <Link href="/" className="auth-brand"><Image src="/workbench/mark.png" width={44} height={42} alt="" />数渡</Link>
      <Link href="/?view=tasks" className="auth-back"><ArrowLeft size={16} aria-hidden="true" />返回任务大厅</Link>
    </header>
    <main className="auth-main">
      <AuthArtwork />
      <section key={register ? "register" : "login"} className="auth-content wb-enter" aria-labelledby="auth-title">
        <div className="auth-content-head">
          <h1 id="auth-title">{register ? "创建接单账号" : "登录接单工作台"}</h1>
          <p>{register ? "注册后即可进入新人培训并提交试做。" : learning ? "请使用你的接单账号登录并继续学习。" : "登录后继续交付，查看订单和积分。"}</p>
        </div>
        {referred && !validReferral ? <div className="auth-unavailable">
          <p className="notice warning">这条招募链接已停用或无效，请向邀请人索取有效链接。</p>
          <Link className="button secondary" href="/register">通过普通入口注册</Link>
        </div> : register ?
          <ActionForm key={validReferral ? referral : "register"} action={signIn} className="auth-form">{fields}</ActionForm> :
          <LoginForm key={validTask ?? learning ?? "login"}>{fields}</LoginForm>}
        <div className="auth-switch">
          <span>{register ? "已有接单账号？" : "第一次来接单？"}</span>
          <Link href={register ? "/login" : "/register"}>{register ? "去登录" : "立即注册"}</Link>
        </div>
      </section>
    </main>
  </div>;
}
