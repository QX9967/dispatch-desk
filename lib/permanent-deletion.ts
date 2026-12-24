import { queryPage } from "./pagination.ts";
import type { Sql } from "./db";

export const deletionKinds = { customer:"委托方", "customer-order":"委托方订单", task:"任务", partner:"渠道", worker:"普通用户" } as const;
export type DeletionKind = keyof typeof deletionKinds;
export function isDeletionKind(value: unknown): value is DeletionKind {
  return typeof value === "string" && Object.hasOwn(deletionKinds, value);
}

type Candidate = { id: string; label: string; detail: string; created_at: Date };
export async function deletionCandidates(sql: Sql, kind: DeletionKind, query: string, page: number) {
  const source = kind === "task" ? `SELECT id, title AS label, 'WM–'||coalesce(display_number,upper(left(id::text,8)))||
    CASE WHEN deleted_at IS NOT NULL THEN ' · 已软删除' WHEN is_draft THEN ' · 草稿' ELSE '' END AS detail,created_at FROM tasks`
    : kind === "customer-order" ? `SELECT o.id,o.title AS label,a.username||' · '||coalesce(o.reference,upper(left(o.id::text,8))) AS detail,
        o.created_at FROM customer_orders o JOIN accounts a ON a.id=o.customer_id`
    : `SELECT a.id,coalesce(c.name,a.customer_name,a.username) AS label,
       CASE WHEN a.role='worker' THEN 'R-'||upper(replace(left(a.id::text,12),'-','')) ELSE a.username END AS detail,a.created_at
       FROM accounts a LEFT JOIN recruiting_channels c ON a.id=c.owner_id WHERE a.role=$2`;
  const params = [query];
  if (kind !== "task" && kind !== "customer-order") params.push(kind);
  return queryPage<Candidate>(sql, page, `SELECT * FROM (${source}) data
    WHERE position(lower($1) IN lower(label||' '||detail||' '||id::text))>0
    ORDER BY created_at DESC,id`,params);
}

export class DeletionConflict extends Error {}

// Lock parents first. Foreign keys prevent a concurrent claim or submission escaping the deletion.
export async function permanentlyDelete(tx: Sql, kind: DeletionKind | "accounts", ids: string[]) {
  if ((kind !== "accounts" && !isDeletionKind(kind)) || !ids.length || ids.length > 40) throw new DeletionConflict();
  const lock = async (query: string, params: unknown[]) =>
    (await tx.query<{id:string}>(query+" ORDER BY id FOR UPDATE",params)).rows.map(row => row.id);
  // Resolve mixed selections under one lock. Never trust a role supplied by the browser.
  const targets = kind === "task" || kind === "customer-order" ? [] :
    (await tx.query<{ id:string; role:string }>(`SELECT id,role FROM accounts
      WHERE id=ANY($1::uuid[]) AND role IN ('customer','worker','partner')
      AND ($2='accounts' OR role=$2) ORDER BY id FOR UPDATE`,[ids,kind])).rows;
  const accounts = targets.map(row => row.id);
  const byRole = (role: string) => targets.filter(row => row.role === role).map(row => row.id);
  const customers = byRole("customer");
  const workers = byRole("worker");
  const channels = byRole("partner");
  const clients = await lock("SELECT id FROM customer_orders WHERE customer_id=ANY($1::uuid[]) OR id=ANY($2::uuid[])",
    [customers,kind === "customer-order" ? ids : []]);
  const tasks = await lock("SELECT id FROM tasks WHERE customer_order_id=ANY($1::uuid[]) OR id=ANY($2::uuid[])",
    [clients,kind === "task" ? ids : []]);
  const selected = kind === "task" ? tasks : kind === "customer-order" ? clients : accounts;
  if (selected.length !== ids.length) throw new DeletionConflict();
  const orders = await lock("SELECT id FROM orders WHERE task_id=ANY($1::uuid[]) OR account_id=ANY($2::uuid[])",[tasks,workers]);
  const submissions = await lock("SELECT id FROM submissions WHERE order_id=ANY($1::uuid[]) OR account_id=ANY($2::uuid[])",[orders,workers]);
  const reports = await lock("SELECT id FROM material_reports WHERE order_id=ANY($1::uuid[])",[orders]);

  await tx.query(`DELETE FROM operations_mail WHERE kind IN ('unclaimed','delivery','appeal','training','materials')
    AND target_id=ANY($1::uuid[])`,[[...tasks,...orders,...workers,...reports]]);
  const queue = async (statement: string, values: string[]) => {
    await tx.query(`WITH removed AS (${statement} RETURNING attachment_key)
      INSERT INTO pending_file_deletions SELECT attachment_key::uuid FROM removed
      WHERE attachment_key::text ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' ON CONFLICT DO NOTHING`,[values]);
  };
  await queue("DELETE FROM review_screenshots WHERE submission_id=ANY($1::uuid[])",submissions);
  await queue("DELETE FROM submissions WHERE id=ANY($1::uuid[])",submissions);
  await queue("DELETE FROM material_reports WHERE id=ANY($1::uuid[])",reports);
  const media: string[] = [];
  for (const [table,keys] of [["orders",orders],["tasks",tasks]] as const) {
    const {rows} = await tx.query<{preview_url:string;material_url:string}>(
      `DELETE FROM ${table} WHERE id=ANY($1::uuid[]) RETURNING preview_url,material_url`,[keys]);
    for (const row of rows) for (const url of [row.preview_url,row.material_url]) {
      const match = /^\/media\/([a-f0-9-]{36})\/file\./i.exec(url);
      if (match) media.push(match[1]);
    }
  }
  if (media.length) await queue(`DELETE FROM platform_assets a WHERE purpose='task' AND a.id::text=ANY($1::text[])
    AND NOT EXISTS (SELECT 1 FROM tasks WHERE a.id::text IN (split_part(preview_url,'/',3),split_part(material_url,'/',3)))
    AND NOT EXISTS (SELECT 1 FROM orders WHERE a.id::text IN (split_part(preview_url,'/',3),split_part(material_url,'/',3)))`,media);
  await tx.query("DELETE FROM customer_orders WHERE id=ANY($1::uuid[])",[clients]);

  if (accounts.length) {
    // A channel owns attribution and links, never the independent workers who registered through it.
    await tx.query("SELECT owner_id FROM recruiting_channels WHERE owner_id=ANY($1::uuid[]) FOR UPDATE",[channels]);
    await tx.query("SELECT id FROM recruiting_links WHERE owner_id=ANY($1::uuid[]) FOR UPDATE",[channels]);
    await tx.query(`SELECT account_id FROM recruiting_referrals WHERE account_id=ANY($1::uuid[])
      OR link_id IN (SELECT id FROM recruiting_links WHERE owner_id=ANY($2::uuid[])) FOR UPDATE`,[workers,channels]);
    await tx.query(`INSERT INTO retired_referrals SELECT * FROM ledger_referrals
      WHERE (account_id=ANY($1::uuid[]) OR owner_id=ANY($2::uuid[])) AND approved_at IS NOT NULL AND rate_cents>0
      ON CONFLICT DO NOTHING`,[workers,channels]);
    await tx.query(`DELETE FROM recruiting_referrals WHERE account_id=ANY($1::uuid[])
      OR link_id IN (SELECT id FROM recruiting_links WHERE owner_id=ANY($2::uuid[]))`,[workers,channels]);
    await tx.query("DELETE FROM recruiting_links WHERE owner_id=ANY($1::uuid[])",[channels]);
    await tx.query("DELETE FROM recruiting_channels WHERE owner_id=ANY($1::uuid[])",[channels]);
    await tx.query("DELETE FROM training WHERE account_id=ANY($1::uuid[])",[workers]);
    await tx.query("UPDATE support_tickets SET account_id=NULL WHERE account_id=ANY($1::uuid[])",[accounts]);
    await tx.query("DELETE FROM accounts WHERE id=ANY($1::uuid[])",[accounts]);
    await tx.query(`DELETE FROM ledger_members m WHERE id=ANY($1::uuid[])
      AND NOT EXISTS (SELECT 1 FROM payouts WHERE account_id=m.id)
      AND NOT EXISTS (SELECT 1 FROM platform_audit WHERE actor_id=m.id)
      AND NOT EXISTS (SELECT 1 FROM orders WHERE resolved_by=m.id)
      AND NOT EXISTS (SELECT 1 FROM submissions WHERE reviewed_by=m.id)
      AND NOT EXISTS (SELECT 1 FROM ledger_orders WHERE account_id=m.id)`,[accounts]);
    await tx.query(`DELETE FROM ledger_channels c WHERE owner_id=ANY($1::uuid[])
      AND NOT EXISTS (SELECT 1 FROM channel_acceptances WHERE owner_id=c.owner_id)
      AND NOT EXISTS (SELECT 1 FROM recruiting_batches WHERE owner_id=c.owner_id)
      AND NOT EXISTS (SELECT 1 FROM retired_referrals WHERE owner_id=c.owner_id)`,[channels]);
  }
  return { clients:clients.length,tasks:tasks.length,orders:orders.length,submissions:submissions.length };
}
