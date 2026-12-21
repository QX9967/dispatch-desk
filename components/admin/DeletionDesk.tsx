import { retryFileDeletion } from "@/app/permanent-deletion-actions";
import { ActionForm } from "@/components/ActionForm";
import { db, first } from "@/lib/db";
import { deletionCandidates, deletionKinds, isDeletionKind } from "@/lib/permanent-deletion";
import { dateTime } from "@/lib/records";
import { AdminFilters, AdminHeading, AdminPages, AdminTable, AdminTabs, type AdminArgs } from "./AdminPrimitives";
import { adminHref } from "./AdminShell";
import { BatchSelection, RowCheck } from "./BatchSelection";

export async function DeletionDesk({ args,page }: { args: AdminArgs; page: number }) {
  const kind = isDeletionKind(args.kind) ? args.kind : "customer";
  const q = args.q?.trim().slice(0,100) ?? "";
  const sql = await db();
  const {rows,more} = await deletionCandidates(sql,kind,q,page);
  const queued = await first(sql,"SELECT 1 FROM pending_file_deletions LIMIT 1");
  const ids = rows.map(row => row.id);
  const labels = Object.fromEntries(rows.map(row => [row.id,row.label+" · "+row.detail]));
  return <>
    <AdminHeading title="永久删除" summary="选择数据类型，勾选本页记录，再核对删除范围。" />
    <p className="notice danger"><strong>删除后无法恢复。</strong> 关联订单、交付及附件将一并删除，财务记录保留。仅需隐藏任务时，请在任务管理中软删除。</p>
    {queued && <ActionForm action={retryFileDeletion}>
      <p className="notice warning">部分附件仍待清理，相关记录已删除。</p>
      <button className="button secondary">重试清理附件</button>
    </ActionForm>}
    <AdminTabs label="数据类型" active={kind} tabs={Object.entries(deletionKinds).map(([id,label]) =>
      ({id,label,href:adminHref("deletion",{kind:id})}))} />
    <AdminFilters view="deletion" params={{kind}}>
      <label className="adm-member-search">搜索{deletionKinds[kind]}<input name="q" key={kind+q} defaultValue={q} maxLength={100} placeholder="名称、账号或编号" /></label>
    </AdminFilters>
    <BatchSelection key={[kind,q,page,...ids].join(":")} ids={ids} purge={{kind,labels}}>
      <AdminTable label={deletionKinds[kind]+"列表"} empty="没有符合条件的记录。"
        columns={["选择",deletionKinds[kind],"账号或编号","创建时间"]}
        rows={rows.map(row => ({id:row.id,cells:[<RowCheck id={row.id} label={labels[row.id]} />,
          <strong>{row.label}</strong>,row.detail,dateTime(row.created_at)]}))} />
    </BatchSelection>
    <AdminPages view="deletion" params={{kind,q}} page={page} more={more} />
  </>;
}
