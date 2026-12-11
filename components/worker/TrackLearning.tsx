"use client";

import { useEffect, useRef } from "react";
import { startTraining } from "@/app/actions";

export function TrackLearning() {
  const requested = useRef(false);
  useEffect(() => {
    if (requested.current) return;
    requested.current = true;
    void startTraining().catch(() => { requested.current = false; });
  }, []);
  return null;
}
