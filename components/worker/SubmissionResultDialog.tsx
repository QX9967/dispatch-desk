"use client";

import { RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition, type ReactNode } from "react";
import { WorkspaceDialog } from "./WorkspaceDialog";

export function SubmissionResultDialog({ title, autoOpenKey, children }: { title: string; autoOpenKey?: string; children: ReactNode }) {
  const router = useRouter();
  const [refreshing, startTransition] = useTransition();
  const refresh = () => startTransition(() => router.refresh());

  return <WorkspaceDialog title={title} label="查看处理结果" triggerClassName="button wb-result-trigger"
    autoOpenKey={autoOpenKey} onOpen={refresh}>
    <div className="actions">
      <button type="button" className="button secondary" onClick={refresh} disabled={refreshing}>
        <RefreshCw size={15} aria-hidden="true" />{refreshing ? "刷新中…" : "刷新结果"}
      </button>
    </div>
    {children}
  </WorkspaceDialog>;
}
