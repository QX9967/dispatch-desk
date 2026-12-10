"use client";

import { Clock3 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

export function Countdown({ deadline, initial }: { deadline: number; initial: number }) {
  const [remaining, setRemaining] = useState(initial);
  const router = useRouter();
  useEffect(() => {
    const timer = window.setInterval(() => {
      const time = Math.max(0, deadline - Date.now());
      setRemaining(time);
      if (!time) {
        window.clearInterval(timer);
        router.refresh();
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [deadline, router]);
  const seconds = Math.ceil(remaining / 1000);
  const clock = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map(value => String(value).padStart(2, "0")).join(":");
  return <span className="wb-level-tag mono" role="timer" aria-label={`剩余 ${clock}`}><Clock3 size={14} aria-hidden="true" />{clock}</span>;
}
