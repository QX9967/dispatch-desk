import Link from "next/link";
import { TaskThumbnail } from "./TaskThumbnail";
import { taskPreviewUrl } from "@/lib/task-video";
import { ArrowLeft, ChevronRight, Film } from "lucide-react";
import type { ReactNode } from "react";

export function PageHeading({ title, description, aside }: { title: string; description?: ReactNode; aside?: ReactNode }) {
  return <div className="wb-heading"><div><h1>{title}</h1>{description && <p>{description}</p>}</div>{aside}</div>;
}

export function Facts({ rows }: { rows: [string, ReactNode][] }) {
  return <dl className="wb-facts">{rows.map(([label, value]) =>
    <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;
}

export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return <Link className="wb-back" href={href}><ArrowLeft size={15} aria-hidden="true" />{children}</Link>;
}

export function FilterLinks({ label, items }: { label: string; items: { title: string; href: string; active: boolean }[] }) {
  return <nav className="wb-filters" aria-label={label}>{items.map(item =>
    <Link key={item.title} href={item.href} aria-current={item.active ? "page" : undefined}>{item.title}</Link>)}</nav>;
}

export function OrderLink({ href, children }: { href: string; children: ReactNode }) {
  return <Link className="wb-row-link" href={href}>{children}<ChevronRight size={17} aria-hidden="true" /></Link>;
}

export function isVideoUrl(url: string) {
  return /\.(mp4|webm|ogv)(?:[?#]|$)/i.test(url);
}

export function TaskPreview({ url, compact = false }: { url: string | null; compact?: boolean }) {
  return <div className="wb-task-preview">
    {url && isVideoUrl(url) ? compact ? <TaskThumbnail url={taskPreviewUrl(url)} /> :
      <video src={taskPreviewUrl(url)} controls preload="metadata" playsInline aria-label="任务视频预览" />
      : url ? <img src={url} alt="任务视频预览" loading="lazy" referrerPolicy="no-referrer" />
        : <Film size={compact ? 28 : 44} aria-hidden="true" />}
  </div>;
}
