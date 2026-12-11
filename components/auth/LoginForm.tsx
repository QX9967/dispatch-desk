"use client";

import { useActionState, useRef, useState, type FormEvent, type ReactNode } from "react";
import { signIn } from "@/app/actions";

export function LoginForm({ children }: { children: ReactNode }) {
  const [fallback, dispatch, submitting] = useActionState(signIn, null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current || submitting) return;
    const data = new FormData(event.currentTarget);
    busy.current = true;
    setPending(true);
    setError("");
    const controller = new AbortController();
    const { signal } = controller;
    const timeout = window.setTimeout(() => controller.abort(), 12000);
    try {
      const response = await fetch("/api/login", { method: "POST", headers: { "X-Shudu-Login": "1" }, body: data, signal, redirect: "error" });
      if (response.status === 522 || response.status === 504 || response.status === 524) {
        setError("连接服务器超时，请稍后点击登录重试。");
        return;
      }
      const result = response.headers.get("content-type")?.includes("application/json") ? await response.json() : null;
      if (response.ok && typeof result?.destination === "string") {
        window.location.assign(result.destination);
        return;
      }
      setError(typeof result?.error === "string" ? result.error : "登录服务暂时不可用，请稍后点击登录重试。");
    } catch {
      setError(signal.aborted ? "连接服务器超时，请稍后点击登录重试。" : "暂时无法连接登录服务，请检查网络后点击登录重试。");
    } finally {
      window.clearTimeout(timeout);
      busy.current = false;
      setPending(false);
    }
  }

  const message = error ?? fallback?.error;
  return <form className="auth-form" action={dispatch} onSubmit={login} aria-busy={pending || submitting}>
    <fieldset disabled={pending || submitting}>{children}</fieldset>
    {(pending || submitting) && <p role="status" className="form-note">正在登录…</p>}
    {message && <p role="alert" className="notice danger">{message}</p>}
  </form>;
}
