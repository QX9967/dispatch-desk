import Link from "next/link";
import { BookOpen, Trash2, ChevronRight, CircleHelp, ClipboardCheck, Files, House, ListTodo, Network, Settings2, UserRoundCog, UsersRound, WalletCards } from "lucide-react";
import type { ReactNode } from "react";
import { MobileAdminMenu } from "./MobileAdminMenu";
import { AvatarMenu } from "@/components/AvatarMenu";
import { adminSection, adminTitles, type AdminView } from "@/lib/admin-navigation";
import type { Account } from "@/lib/auth";
import "../worker/theme.css";
import "../worker/workspace.css";
import "./admin.css";

const navigation = [
  { heading: "日常运营", items: [{ view: "home", icon: House }, { view: "tasks", icon: ListTodo }, { view: "customer-orders", icon: Files }, { view: "review", icon: ClipboardCheck }] },
  { heading: "平台运营", items: [
    { view: "people", icon: UsersRound }, { view: "channels", icon: Network },
    { view: "points", icon: WalletCards }, { view: "training", icon: BookOpen },
  ] },
  { heading: "平台管理", items: [
    { view: "accounts", icon: UserRoundCog }, { view: "support", icon: CircleHelp }, { view: "settings", icon: Settings2 }, { view: "deletion", icon: Trash2 },
  ] },
] as const;

export function adminHref(view: AdminView, params: Record<string, string | undefined> = {}) {
  const query = new URLSearchParams(view === "home" ? {} : { view });
  for (const [key, value] of Object.entries(params)) if (value) query.set(key, value);
  return query.size ? "/admin?" + query.toString() : "/admin";
}

function Nav({ active }: { active: AdminView }) {
  return <nav aria-label="后台导航">{navigation.map(group =>
    <div className="adm-nav-group" key={group.heading}>
      <span>{group.heading}</span>
      {group.items.map(({ view, icon: Icon }) => <Link key={view} href={adminHref(view)} aria-current={active === view ? "page" : undefined}>
        <Icon size={18} aria-hidden="true" />{adminTitles[view]}
      </Link>)}
    </div>
  )}</nav>;
}

export function AdminShell({ account, view, children, message }: { account: Account; view: AdminView; children: ReactNode; message?: string | null }) {
  const active = adminSection(view);
  const name = account.display_name ?? account.username;
  return <div className="workbench adm-app">
    <aside className="adm-rail">
      <Link className="adm-brand" href="/admin">管理后台</Link>
      <Nav active={active} />
    </aside>
    <div className="adm-stage">
      <header className="adm-top">
        <div className="adm-crumb"><span>管理后台</span><ChevronRight size={14} aria-hidden="true" /><strong>{adminTitles[view]}</strong></div>
        <MobileAdminMenu>
          <Nav active={active} />
        </MobileAdminMenu>
        <AvatarMenu accountId={account.id} name={name} profile="/?view=account" adminLocation="admin" />
      </header>
      <main className="adm-main" id="admin-content">
        {message && <p className="notice success" role="status">{message}</p>}
        {children}
      </main>
    </div>
  </div>;
}
