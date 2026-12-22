"use client";

import { RotateCcw, Trash2 } from "lucide-react";
import { createContext, useContext, useRef, useState, type ReactNode } from "react";
import { manageTaskDeletion } from "@/app/actions";
import { ActionForm } from "@/components/ActionForm";

import { deletePermanently } from "@/app/permanent-deletion-actions";
import { deletionKinds, type DeletionKind } from "@/lib/permanent-deletion";

const Selection = createContext<{ selected: string[]; toggle: (id: string) => void } | null>(null);

export function RowCheck({ id, label }: { id: string; label: string }) {
  const selection = useContext(Selection);
  if (!selection) return null;
  return <input type="checkbox" className="adm-check" name="id" value={id} aria-label={"选择" + label}
    checked={selection.selected.includes(id)} onChange={() => selection.toggle(id)} />;
}

const impact = {
  customer:"同时删除该委托方的所有订单、关联任务、领取记录、交付和附件。",
  "customer-order":"同时删除关联任务、领取记录、交付和附件。保留委托方账号。",
  task:"同时删除任务素材、所有领取记录、交付和审核截图，包括进行中的订单。",
  worker:"同时删除账号、试做、接单记录、交付和附件。原任务保留，名额可能重新开放。",
  partner:"同时删除渠道账号、招募链接并解除成员关联。成员账号及其订单保留。",
};

type Purge = { labels: Record<string,string> } & (
  { kind: DeletionKind } | { kind: "accounts"; roles: Record<string,"worker" | "partner" | "customer"> }
);

export function BatchSelection({ ids, deleted, purge, children }: {
  ids: string[]; deleted?: boolean; purge?: Purge; children: ReactNode;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const [confirmation,setConfirmation] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  if (!ids.length) return children;
  const count = selected.length;
  const toggle = (id: string) => setSelected(items => items.includes(id) ? items.filter(item => item !== id) : [...items,id]);
  const content = <>
    <div className="adm-batch-bar">
      <label><input type="checkbox" className="adm-check" checked={count === ids.length}
        ref={node => { if (node) node.indeterminate = count > 0 && count < ids.length; }}
        onChange={event => setSelected(event.target.checked ? ids : [])} />全选本页</label>
      <span aria-live="polite">已选 {count} 项</span>
      <button className={deleted ? "button" : "button adm-delete"} disabled={!count}
        type={purge ? "button" : "submit"} onClick={purge ? () => dialog.current?.showModal() : undefined}>
        {deleted ? <RotateCcw size={16} /> : <Trash2 size={16} />}{deleted ? "恢复所选" : purge ? "永久删除所选" : "删除所选"}
      </button>
    </div>
    <Selection.Provider value={{ selected, toggle }}>{children}</Selection.Provider>
  </>;
  if (purge) return <div className="adm-batch">
    {content}
    <dialog className="adm-purge" ref={dialog} aria-labelledby="purge-title" onClose={() => setConfirmation("")}>
      <h2 id="purge-title">永久删除 {count} {purge.kind === "accounts" ? "个账号" : "项"+deletionKinds[purge.kind]}？</h2>
      <div className="notice danger"><strong>此操作不可逆，删除后无法恢复。</strong>
        {purge.kind === "accounts" ? <>
          {selected.some(id => purge.roles[id] === "worker") && <p>用户的试做、接单、交付和附件将同时删除。</p>}
          {selected.some(id => purge.roles[id] === "partner") && <p>渠道招募链接将删除，未勾选的成员会解除渠道关联。</p>}
          {selected.some(id => purge.roles[id] === "customer") && <p>委托方的全部订单、关联任务、领取记录、交付和附件将同时删除。</p>}
        </> : impact[purge.kind]}
      </div>
      <ol>{selected.map(id => <li key={id}>{purge.labels[id]}</li>)}</ol>
      <p>保留积分、兑换、渠道结算等财务记录和操作日志。</p>
      <ActionForm action={deletePermanently}>
        <input type="hidden" name="kind" value={purge.kind} />
        {selected.map(id => <input key={id} type="hidden" name="id" value={id} />)}
        <label>请输入「永久删除」确认<input required name="confirmation" autoComplete="off" value={confirmation}
          onChange={event => setConfirmation(event.target.value)} /></label>
        <div className="actions">
          <button type="button" className="button secondary" onClick={() => dialog.current?.close()}>取消</button>
          <button className="button adm-delete" disabled={!count || confirmation !== "永久删除"}>确认永久删除</button>
        </div>
      </ActionForm>
    </dialog>
  </div>;
  const message = deleted
    ? `确认恢复所选的 ${count} 个任务？草稿仍为草稿，已发布任务保持下架。`
    : `确认将所选的 ${count} 个任务移至「已删除」？任务将停止领取，已有订单可以继续交付和结算。可在「已删除」中恢复。`;
  return <ActionForm action={manageTaskDeletion} className="adm-batch" confirm={message}>
    <input type="hidden" name="operation" value={deleted ? "restore" : "delete"} />
    {content}
  </ActionForm>;
}
