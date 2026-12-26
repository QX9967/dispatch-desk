import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, BookOpenText, FileWarning, ChevronRight, CircleHelp, Clapperboard, FilePenLine, MessageSquarePlus, Coins, LayoutGrid, ListOrdered, LockKeyhole, LogIn } from "lucide-react";
import type { ReactNode } from "react";
import type { Account } from "@/lib/auth";
import { SupportQr } from "./SupportQr";
import { FreezeNotice } from "./RevisionNotice";
import { AvatarMenu } from "@/components/AvatarMenu";
import "./theme.css";
import "./workspace.css";

const navigation = [
  { id: "tasks", title: "任务大厅", icon: LayoutGrid, requiresAccount: false },
  { id: "training", title: "新人培训", icon: Clapperboard, requiresAccount: false },
  { id: "orders", title: "我的任务", icon: ListOrdered, requiresAccount: true },
  { id: "changes", title: "修改中心", icon: FilePenLine, requiresAccount: true },
  { id: "earnings", title: "我的积分", icon: Coins, requiresAccount: true },
] as const;

export const workspaceTitles = {
  tasks: "任务大厅", training: "新人培训", orders: "我的任务", changes: "修改中心", earnings: "我的积分",
  account: "个人中心", levels: "等级与额度", help: "使用帮助", mistakes: "常见错误", manual: "规章手册",
};

export function Workspace({ account, active, title, level, pageKey, children }: {
  account?: Account; active?: string; title: string; level?: string; pageKey: string; children: ReactNode;
}) {
  const admin = account?.role === "admin";
  const items = account ? navigation : navigation.filter(item => !item.requiresAccount);
  const guides = (["mistakes", "manual"] as const).map(id => {
    const Icon = id === "manual" ? BookOpenText : FileWarning;
    return <Link key={id} className="wb-manual-link" href={`/?view=${id}`} aria-current={active === id ? "page" : undefined}>
      <Icon size={18} aria-hidden="true" /><span>{workspaceTitles[id]}</span><ArrowUpRight size={14} aria-hidden="true" />
    </Link>;
  });
  return <div className="workbench">
    <a className="skip" href="#content">跳到正文</a>
    <aside className="wb-rail">
      <Link className="wb-wordmark wb-worker-brand" href="/" aria-label="数渡接单工作台">
        <Image src="/workbench/mark.png" width={44} height={42} alt="" priority /><span>数渡</span>
      </Link>
      <nav className={account ? "wb-nav" : "wb-nav wb-nav-guest"} aria-label="接单工作台">{items.map(({ id, title, icon: Icon }) =>
        <Link key={id} href={`/?view=${id}`} aria-current={active === id ? "page" : undefined}>
          <Icon size={18} aria-hidden="true" /><span>{title}</span>
        </Link>)}
        {guides}
      </nav>
      <nav className="wb-rail-end" aria-label="帮助">
        {guides}
        <Link href="/support?type=feedback"><MessageSquarePlus size={16} />功能反馈 <ArrowUpRight size={14} /></Link>
        <Link href="/?view=help"><CircleHelp size={16} />使用帮助 <ArrowUpRight size={14} /></Link>
      </nav>
    </aside>
    <div className="wb-stage">
      <header className="wb-top">
        <div className="wb-crumb"><Link href="/" aria-label="数渡接单工作台">
          <span>创作者工作台</span><Image src="/workbench/mark.png" alt="" width={28} height={27} />
        </Link><ChevronRight size={14} aria-hidden="true" /><strong>{title}</strong></div>
        <div className="wb-identity">
          <SupportQr key={pageKey} />
          {level && <Link href="/?view=levels" className="wb-level-tag">{level}</Link>}
          {account?.frozen_until && <a className="wb-freeze-badge" href="#freeze-notice">
            <LockKeyhole size={14} aria-hidden="true" />账户已冻结
          </a>}
          {account ? <AvatarMenu accountId={account.id} name={account.username} profile="/?view=account" adminLocation={admin ? active === "tasks" ? "tasks" : "other" : undefined} />
            : <Link className="button" href="/login"><LogIn size={16} aria-hidden="true" />登录</Link>}
        </div>
      </header>
      <main key={pageKey} id="content" className="wb-content wb-enter">
        {account?.frozen_until && <FreezeNotice until={account.frozen_until} />}
        {children}
      </main>
    </div>
  </div>;
}
