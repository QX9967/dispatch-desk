"use client";

import { useActionState } from "react";
import { issuePasswordReset } from "@/app/recovery-actions";
import { CopyNumber } from "@/components/worker/CopyNumber";
import { WorkspaceDialog } from "@/components/worker/WorkspaceDialog";

export function BusinessAccountRecovery({ id, role, username, channel, channelId }: {
  id: string; role: "worker" | "partner"; username: string; channel: string; channelId: string | null;
}) {
  const [result, issue, pending] = useActionState(issuePasswordReset,null);
  return <WorkspaceDialog title="账号恢复" label="账号恢复" secondary>
    <p>核对申请人身份后，将一次性重置码私下交给本人。重新签发会使旧码失效。</p>
    <dl className="wb-facts">
      <div><dt>业务账号</dt><dd>{username}</dd></div>
      <div><dt>账号 ID</dt><dd className="mono">{id}</dd></div>
      <div><dt>所属渠道</dt><dd>{channel}</dd></div>
    </dl>
    <form action={issue} className="work-form">
      <fieldset disabled={pending}>
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="role" value={role} />
        <input type="hidden" name="channel" value={channelId ?? ""} />
        <label>输入账号以确认<input name="username" autoComplete="off" required minLength={3} maxLength={40} /></label>
        <button className="button">{pending ? "正在签发…" : "签发一次性重置码"}</button>
      </fieldset>
    </form>
    {result?.error && <p className="notice danger" role="alert">{result.error}</p>}
    {result?.code && !pending && <div className="notice success">
      <p role="status">重置码有效期为 30 分钟，仅可使用一次。</p>
      <CopyNumber key={result.code} value={result.code} label="重置码" />
    </div>}
  </WorkspaceDialog>;
}
