"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { ChevronDown, LayoutDashboard, LayoutGrid, LogOut, MessageSquarePlus, UserRound } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { signOut } from "@/app/actions";
import "./avatar-menu.css";

export function AvatarMenu({ accountId, name, profile, adminLocation }: {
  accountId: string; name: string; profile?: string; adminLocation?: "tasks" | "admin" | "other";
}) {
  const pathname = usePathname();
  const search = useSearchParams();
  useEffect(() => {
    try {
      sessionStorage.setItem("workspace:" + accountId, window.location.href);
    } catch {
      // The invitation page can still use a same-origin referrer.
    }
  }, [accountId, pathname, search]);
  const [hovered, setHovered] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useId();
  const open = hovered || expanded;

  function close() {
    setHovered(false);
    setExpanded(false);
  }

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) close();
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);

  return <div ref={root} className="avatar-menu" onPointerEnter={event => {
    if (event.pointerType === "mouse") setHovered(true);
  }} onPointerLeave={event => {
    if (event.pointerType === "mouse") {
      setHovered(false);
      if (root.current?.contains(document.activeElement) && document.activeElement !== trigger.current) setExpanded(true);
    }
  }} onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget)) close();
  }} onKeyDown={event => {
    if (event.key === "Escape" && open) {
      event.stopPropagation();
      trigger.current?.focus();
      close();
    }
  }}>
    <button type="button" ref={trigger} className="avatar-trigger" aria-label={name + "的账号菜单"}
      aria-expanded={open} aria-controls={panel} onClick={() => {
        if (expanded) close();
        else setExpanded(true);
      }}>
      <span className="wb-avatar" aria-hidden="true">{name.slice(0, 1).toUpperCase()}</span>
      <span className="avatar-name">{name}</span><ChevronDown size={15} aria-hidden="true" />
    </button>
    <div className="avatar-popover" id={panel} hidden={!open}>
      <nav className="avatar-panel" aria-label="账号菜单">
        {profile && <Link href={profile} onClick={close}><UserRound size={17} aria-hidden="true" />个人中心</Link>}
        {adminLocation && adminLocation !== "tasks" && <Link href="/" onClick={close}><LayoutGrid size={17} aria-hidden="true" />任务大厅</Link>}
        {adminLocation && adminLocation !== "admin" && <Link href="/admin" onClick={close}><LayoutDashboard size={17} aria-hidden="true" />管理后台</Link>}
        {profile && <Link href="/support?type=feedback" onClick={close}><MessageSquarePlus size={17} aria-hidden="true" />功能反馈</Link>}
        <form action={signOut}><button><LogOut size={17} aria-hidden="true" />退出登录</button></form>
      </nav>
    </div>
  </div>;
}
