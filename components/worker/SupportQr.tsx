"use client";

import Image from "next/image";
import { Headset } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

export function SupportQr() {
  const root = useRef<HTMLDivElement>(null);
  const panel = useId();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    function outside(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  return <div className="wb-support-qr" ref={root}
    onPointerEnter={event => { if (event.pointerType === "mouse") setOpen(true); }}
    onPointerLeave={event => { if (event.pointerType === "mouse") setOpen(false); }}
    onBlur={() => setOpen(false)}>
    <button type="button" aria-label="客服二维码" aria-expanded={open} aria-controls={panel}
      onClick={() => setOpen(value => !value)}>
      <Headset size={18} aria-hidden="true" /><span>客服</span>
    </button>
    <div id={panel} className="wb-support-code" aria-hidden={!open}>
      <Image src="/workbench/support-qr.png" width={234} height={234} unoptimized alt="微信扫码联系客服" />
    </div>
  </div>;
}
