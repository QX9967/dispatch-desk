"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Account } from "@/lib/auth";

function workspace(url: string, role: Account["role"]) {
  if (!url) return;
  let source: URL;
  try {
    source = new URL(url);
  } catch {
    return;
  }
  if (source.origin !== window.location.origin) return;
  const path = source.pathname;
  const allowed = (role === "admin" && (path === "/admin" || path.startsWith("/admin/review/"))) ||
    (role === "partner" && path === "/partner") ||
    (role === "customer" && path === "/customer") ||
    (role === "worker" && path.startsWith("/learn/")) ||
    ((role === "worker" || role === "admin") && path === "/") ||
    (role !== "customer" && path === "/support");
  if (allowed) return path + source.search + source.hash;
}

export function ContinueWork({ accountId, role, home }: { accountId: string; role: Account["role"]; home: string }) {
  const [target, setTarget] = useState(role === "admin" ? "/admin" : home);
  useEffect(() => {
    let last = "";
    try {
      last = sessionStorage.getItem("workspace:" + accountId) ?? "";
    } catch {
      // Private browsing may disable session storage.
    }
    const source = workspace(last, role) ?? workspace(document.referrer, role);
    if (source) setTarget(source);
  }, [accountId, role]);
  return <Link className="button secondary" href={target}>继续当前工作</Link>;
}
