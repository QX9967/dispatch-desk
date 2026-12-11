"use client";

import { Menu } from "lucide-react";
import { useRef, type ReactNode } from "react";

export function MobileAdminMenu({ children }: { children: ReactNode }) {
  const menu = useRef<HTMLDetailsElement>(null);
  return <details className="adm-mobile-menu" ref={menu} onKeyDown={event => {
    if (event.key !== "Escape" || !menu.current?.open) return;
    menu.current.open = false;
    menu.current.querySelector("summary")?.focus();
  }}>
    <summary><Menu size={19} aria-hidden="true" /><span>菜单</span></summary>
    <div onClick={event => {
      if (menu.current && event.target instanceof Element && event.target.closest("a")) menu.current.open = false;
    }}>{children}</div>
  </details>;
}
