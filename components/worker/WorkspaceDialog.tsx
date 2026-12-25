"use client";

import { X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";

export function WorkspaceDialog({ title, label, children, secondary = false, triggerClassName, autoOpenKey, onOpen, onClose }: {
  title: string; label: ReactNode; children: ReactNode; secondary?: boolean; triggerClassName?: string;
  autoOpenKey?: string; onOpen?: () => void; onClose?: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const heading = useId();
  useEffect(() => {
    if (autoOpenKey && !dialog.current?.open) dialog.current?.showModal();
  }, [autoOpenKey]);
  return <>
    <button type="button" ref={trigger} className={triggerClassName ?? `button${secondary ? " secondary" : ""}`} onClick={() => {
      dialog.current?.showModal();
      onOpen?.();
    }}>{label}</button>
    <dialog ref={dialog} className="wb-dialog" aria-labelledby={heading} onClose={event => {
      event.currentTarget.querySelector("video")?.pause();
      onClose?.();
      if (autoOpenKey) trigger.current?.focus({ preventScroll: true });
    }} onClick={event => {
      if (event.target === event.currentTarget) dialog.current?.close();
    }}>
      <div className="wb-dialog-content">
        <div className="row-head"><h2 id={heading}>{title}</h2>
          <button type="button" className="wb-icon" aria-label="关闭" onClick={() => dialog.current?.close()}><X size={18} /></button>
        </div>
        {children}
      </div>
    </dialog>
  </>;
}
