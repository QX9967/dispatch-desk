import { queryPage } from "./pagination";
import type { Account } from "./auth";
import { db, first } from "./db";

export const accountRoles: Record<Account["role"], string> = {
  admin: "管理员", customer: "委托方", partner: "渠道商", worker: "用户",
};

export type ManagedAccount = Pick<Account, "id" | "username" | "customer_name" | "role"> & {
  enabled: boolean; created_at: Date;
};

export async function managedAccount(id: string) {
  return first<ManagedAccount>(await db(), "SELECT id,username,customer_name,role,created_at,enabled FROM accounts WHERE id=$1", [id]);
}

export async function managedAccounts(role: string, state: string, page: number, query = "") {
  return queryPage<ManagedAccount & { channel_name: string | null }>(await db(), page, `SELECT a.id,a.username,a.customer_name,c.name AS channel_name,a.role,a.created_at,a.enabled
    FROM accounts a LEFT JOIN recruiting_channels c ON c.owner_id=a.id
    WHERE ($1='' OR a.role=$1)
      AND CASE $2 WHEN 'enabled' THEN a.enabled WHEN 'disabled' THEN NOT a.enabled ELSE true END
      AND ($3='' OR position(lower($3) IN lower(concat_ws(' ',a.username,a.customer_name,c.name)))>0)
    ORDER BY a.created_at DESC,a.id`,
  [role, state, query]);
}

export const managedAccountPath = (id?: string) => "/admin?view=accounts" + (id ? "&item=" + id : "");
