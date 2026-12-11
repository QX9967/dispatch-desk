"use client";

import { X } from "lucide-react";
import { useId, useRef, type ReactNode } from "react";

export function WorkspaceDialog({ title, label, children, secondary = false, triggerClassName }: {
  title: string; label: string; children: ReactNode; secondary?: boolean; triggerClassName?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();
  return <>
    <button type="button" className={triggerClassName ?? `button${secondary ? " secondary" : ""}`} onClick={() => dialog.current?.showModal()}>{label}</button>
    <dialog ref={dialog} className="wb-dialog" aria-labelledby={heading} onClose={event => event.currentTarget.querySelector("video")?.pause()} onClick={event => {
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
