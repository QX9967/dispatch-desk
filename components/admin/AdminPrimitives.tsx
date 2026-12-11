import Link from "next/link";
import { ArrowLeft, Search } from "lucide-react";
import type { ReactNode } from "react";
import { PartnerPagination, PartnerTable } from "@/components/partner/PartnerPrimitives";
import { adminHref } from "./AdminShell";
import type { AdminView } from "@/lib/admin-navigation";

export { PartnerTable as AdminTable };

export function AdminHeading({ title, summary, children }: { title: string; summary?: string; children?: ReactNode }) {
  return <div className="adm-heading"><div><h1>{title}</h1>{summary && <p>{summary}</p>}</div>{children && <div className="actions">{children}</div>}</div>;
}

export function AdminTabs({ label, active, tabs }: { label: string; active: string; tabs: { id: string; label: string; href: string }[] }) {
  return <nav className="adm-tabs" aria-label={label}>{tabs.map(tab => <Link key={tab.id} href={tab.href} aria-current={tab.id === active ? "page" : undefined}>{tab.label}</Link>)}</nav>;
}

export function Back({ href, children = "返回列表" }: { href: string; children?: ReactNode }) {
  return <Link className="adm-back" href={href}><ArrowLeft size={16} aria-hidden="true" />{children}</Link>;
}

export function AdminFilters({ view, q, placeholder, params = {}, children }: {
  view: AdminView; q: string; placeholder: string; params?: Record<string,string>; children?: ReactNode;
}) {
  return <form action="/admin" className="surface adm-filters">
    <input type="hidden" name="view" value={view} />
    {Object.entries(params).map(([key, value]) => <input key={key} type="hidden" name={key} value={value} />)}
    <label className="adm-query">搜索<input type="search" name="q" maxLength={120} defaultValue={q} placeholder={placeholder} /></label>
    {children}
    <button className="button"><Search size={16} aria-hidden="true" /> 查询</button>
    <Link className="button secondary" href={adminHref(view, params)}>重置</Link>
  </form>;
}

export function AdminPages({ view, params, page, more }: {
  view: AdminView; params: Record<string, string | undefined>; page: number; more: boolean;
}) {
  return <PartnerPagination href="/admin" args={{ view, ...params }} page={page} more={more} />;
}

export type AdminArgs = Record<string, string | undefined>;
export const param = (value?: string) => typeof value === "string" ? value.trim().slice(0, 120) : "";
