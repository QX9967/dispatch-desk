"use client";

import { useEffect, useRef } from "react";

export function TaskThumbnail({ url }: { url: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(item => item.isIntersecting)) return;
      video.src = url.split("#")[0] + "#t=0.1";
      observer.disconnect();
    }, {rootMargin:"200px"});
    observer.observe(video);
    return () => observer.disconnect();
  }, [url]);
  return <video ref={ref} muted preload="metadata" playsInline aria-hidden="true" />;
}
