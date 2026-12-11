import Link from "next/link";
import Image from "next/image";
import { BookOpen, ChevronRight, CircleHelp, ClipboardCheck, House, ListTodo, Search, Settings2, UsersRound, WalletCards } from "lucide-react";
import type { ReactNode } from "react";
import { MobileAdminMenu } from "./MobileAdminMenu";
import { signOut } from "@/app/actions";
import { adminAllowed, adminSection, adminTitles, type AdminView } from "@/lib/admin-navigation";
import type { Account } from "@/lib/auth";
import "../worker/theme.css";
import "../worker/workspace.css";
import "./admin.css";

const navigation = [
  { heading: "日常运营", items: [{ view: "home", icon: House }, { view: "tasks", icon: ListTodo }, { view: "review", icon: ClipboardCheck }] },
  { heading: "平台运营", items: [{ view: "people", icon: UsersRound }, { view: "points", icon: WalletCards }, { view: "training", icon: BookOpen }] },
  { heading: "平台管理", items: [{ view: "support", icon: CircleHelp }, { view: "settings", icon: Settings2 }] },
] as const;

export function adminHref(view: AdminView, params: Record<string, string | undefined> = {}) {
  const query = new URLSearchParams(view === "home" ? {} : { view });
  for (const [key, value] of Object.entries(params)) if (value) query.set(key, value);
  return query.size ? "/admin?" + query.toString() : "/admin";
}

function Nav({ account, active }: { account: Account; active: AdminView }) {
  return <nav aria-label="后台导航">{navigation.map(group => {
    const items = group.items.filter(({ view }) => adminAllowed(account, view));
    return items.length > 0 && <div className="adm-nav-group" key={group.heading}>
      <span>{group.heading}</span>
      {items.map(({ view, icon: Icon }) => <Link key={view} href={adminHref(view)} aria-current={active === view ? "page" : undefined}>
        <Icon size={18} aria-hidden="true" />{adminTitles[view]}
      </Link>)}
    </div>;
  })}{account.role === "admin" && <div className="adm-nav-group"><Link href="/?view=tasks">任务大厅 <ChevronRight size={14} aria-hidden="true" /></Link></div>}</nav>;
}

export function AdminShell({ account, view, children, message }: { account: Account; view: AdminView; children: ReactNode; message?: string | null }) {
  const active = adminSection(view);
  const name = account.staff_name || account.username;
  return <div className="workbench adm-app">
    <aside className="adm-rail">
      <Link className="adm-brand" href="/admin">
        <span><Image src="/workbench/mark.png" alt="" width={34} height={33} priority />shudu.it.com</span>
        <small>平台总管理台</small>
      </Link>
      <Nav account={account} active={active} />
      <form action={signOut} className="adm-logout"><button>退出登录</button></form>
    </aside>
    <div className="adm-stage">
      <header className="adm-top">
        <div className="adm-crumb"><span>平台总管理台</span><ChevronRight size={14} aria-hidden="true" /><strong>{adminTitles[view]}</strong></div>
        <MobileAdminMenu>
          <Nav account={account} active={active} />
          <form action={signOut} className="adm-logout"><button>退出登录</button></form>
        </MobileAdminMenu>
        <form action="/admin" className="adm-global-search" role="search">
          <input type="hidden" name="view" value="search" />
          <label><Search size={16} aria-hidden="true" /><span className="sr-only">全局搜索</span><input name="q" maxLength={120} placeholder="搜索任务、成员、审核" /></label>
        </form>
        <Link className="adm-mobile-search" href={adminHref("search")} aria-label="全局搜索"><Search size={18} /></Link>
        <div className="adm-identity"><span aria-hidden="true">{name.slice(0, 1).toUpperCase()}</span><strong>{name}</strong></div>
      </header>
      <main className="adm-main" id="admin-content">
        {message && <p className="notice success" role="status">{message}</p>}
        {children}
      </main>
    </div>
  </div>;
}
