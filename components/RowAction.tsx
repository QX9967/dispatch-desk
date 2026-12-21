import Link from "next/link";
import { ClipboardCheck, SquarePen } from "lucide-react";

export function RowAction({ href, label, action = "view" }: {
  href: string; label: string; action?: "view" | "manage" | "review";
}) {
  const Icon = action === "manage" ? SquarePen : action === "review" ? ClipboardCheck : null;
  return <Link href={href} className={Icon ? "button secondary row-action" : "button secondary row-view"} aria-label={label} title={label}>
    {Icon ? <Icon size={18} aria-hidden="true" /> : "查看"}
  </Link>;
}
