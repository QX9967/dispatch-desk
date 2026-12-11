import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, ChevronRight, CircleHelp, Clapperboard, Coins, LayoutGrid, ListOrdered, LogIn, UserRound } from "lucide-react";
import type { ReactNode } from "react";
import type { Account } from "@/lib/auth";
import "./theme.css";
import "./workspace.css";

const navigation = [
  { id: "tasks", title: "任务大厅", icon: LayoutGrid },
  { id: "training", title: "新人培训", icon: Clapperboard },
  { id: "orders", title: "我的订单", icon: ListOrdered },
  { id: "earnings", title: "我的积分", icon: Coins },
] as const;

export const workspaceTitles = {
  tasks: "任务大厅", training: "新人培训", orders: "我的订单", earnings: "我的积分",
  account: "账号", levels: "等级与额度", help: "使用帮助",
};

export function Workspace({ account, active, title, level, pageKey, children }: {
  account?: Account; active?: string; title: string; level?: string; pageKey: string; children: ReactNode;
}) {
  const admin = account?.role === "admin";
  return <div className="workbench">
    <a className="skip" href="#content">跳到正文</a>
    <aside className="wb-rail">
      <Link className="wb-wordmark" href="/"><Image src="/workbench/mark.png" width={44} height={42} alt="数渡" priority /><span>接单工作台</span></Link>
      <nav className="wb-nav" aria-label="接单工作台">{navigation.map(({ id, title, icon: Icon }) =>
        <Link key={id} href={`/?view=${id}`} aria-current={active === id ? "page" : undefined}>
          <Icon size={18} aria-hidden="true" /><span>{title}</span>
        </Link>)}</nav>
      <nav className="wb-rail-end" aria-label="帮助和设置">
        <Link href="/?view=help"><CircleHelp size={16} />使用帮助 <ArrowUpRight size={14} /></Link>
        <Link href="/?view=account"><UserRound size={16} />账号设置 <ChevronRight size={14} /></Link>
      </nav>
    </aside>
    <div className="wb-stage">
      <header className="wb-top">
        <div className="wb-crumb"><Link href="/" aria-label="数渡接单工作台">
          <span>创作者工作台</span><Image src="/workbench/mark.png" alt="" width={28} height={27} />
        </Link><ChevronRight size={14} aria-hidden="true" /><strong>{title}</strong></div>
        <div className="wb-identity">
          {level && <Link href="/?view=levels" className="wb-level-tag">等级 {level}</Link>}
          {admin && <Link className="wb-person" href="/admin">返回运营后台</Link>}
          {account ? <Link className="wb-person" href="/?view=account" aria-label={`账号设置 · ${account.username}`}>
            <span className="wb-avatar" aria-hidden="true">{account.username.slice(0, 1).toUpperCase()}</span><span>{account.username}</span><ChevronRight size={14} />
          </Link> : <Link className="button" href="/login"><LogIn size={16} aria-hidden="true" />登录</Link>}
        </div>
      </header>
      <main key={pageKey} id="content" className="wb-content wb-enter">{children}</main>
    </div>
  </div>;
}
