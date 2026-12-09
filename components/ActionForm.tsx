"use client";

import { useActionState, startTransition, type FormEvent, type ReactNode } from "react";
import type { Result } from "@/app/actions";

export function ActionForm({ action, children, className }: {
  action: (state: Result, data: FormData) => Promise<Result>;
  children: ReactNode;
  className?: string;
}) {
  const [result, dispatch, pending] = useActionState(action, null);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const data = new FormData(event.currentTarget);
    const sender = (event.nativeEvent as SubmitEvent).submitter;
    if (sender instanceof HTMLButtonElement && sender.name) data.set(sender.name, sender.value);
    startTransition(() => dispatch(data));
  }

  return <form action={dispatch} onSubmit={submit} className={className} aria-busy={pending}>
    <fieldset disabled={pending}>
      {children}
    </fieldset>
    {pending && <p role="status" className="form-note">正在处理…</p>}
    {result?.error && <p role="alert" className="notice danger">{result.error}</p>}
  </form>;
}
