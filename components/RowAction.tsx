import Link from "next/link";
import { ClipboardCheck, Eye, SquarePen } from "lucide-react";

export function RowAction({ href, label, action = "view" }: {
  href: string; label: string; action?: "view" | "manage" | "review";
}) {
  const Icon = action === "manage" ? SquarePen : action === "review" ? ClipboardCheck : Eye;
  return <Link href={href} className="button secondary row-action" aria-label={label} title={label}>
    <Icon size={18} aria-hidden="true" />
  </Link>;
}
