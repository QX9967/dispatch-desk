import Link from "next/link";
import { ClipboardList, LogOut } from "lucide-react";
import type { ReactNode } from "react";
import type { Account } from "@/lib/auth";
import { signOut } from "@/app/actions";

export function Shell({ account, tabs = [], active, staff = false, children }: {
  account?: Account; tabs?: { id: string; title: string; href?: string }[]; active?: string; staff?: boolean; children: ReactNode;
}) {
  const partner = account?.role === "partner";
  const root = staff ? "/admin" : partner ? "/partner" : "/";
  return <>
    <a className="skip" href="#content">跳到正文</a>
    <header className={staff ? "topbar staff" : "topbar"}>
      <div className="top-inner">
        <Link className="brand" href={root}><span className="brand-mark"><ClipboardList size={19} /></span>{staff ? "运营工作台" : partner ? "链主工作台" : "接单平台"}</Link>
        {tabs.length > 0 && <nav aria-label={staff ? "管理导航" : "接单导航"}>{tabs.map((tab) =>
          <Link key={tab.id} aria-current={active === tab.id ? "page" : undefined} href={tab.href ?? `${root}?view=${tab.id}`}>{tab.title}</Link>)}</nav>}
        <div className="identity">
          {account ? <><span>{account.username}</span><form action={signOut}><button className="plain icon-button" title="退出登录" aria-label="退出登录"><LogOut size={17} /></button></form></>
            : <Link className="button secondary" href="/login">登录</Link>}
        </div>
      </div>
    </header>
    <main className="main" id="content">{children}</main>
  </>;
}
