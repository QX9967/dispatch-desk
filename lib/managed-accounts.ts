import type { Account } from "./auth";
import { db, first } from "./db";
import { referralsPageSize } from "./recruiting";

export const accountRoles: Record<Account["role"], string> = {
  admin: "管理员", customer: "上游／客户", partner: "渠道商", worker: "用户",
};

export type ManagedAccount = Pick<Account, "id" | "username" | "display_name" | "role"> & {
  enabled: boolean; created_at: Date;
};

export async function managedAccount(id: string) {
  return first<ManagedAccount>(await db(), "SELECT id,username,display_name,role,created_at,enabled FROM accounts WHERE id=$1", [id]);
}

export async function managedAccounts(role: string, state: string, page: number) {
  const { rows } = await (await db()).query<ManagedAccount>(`SELECT id,username,display_name,role,created_at,enabled FROM accounts
    WHERE ($1='' OR role=$1)
      AND CASE $2 WHEN 'enabled' THEN enabled WHEN 'disabled' THEN NOT enabled ELSE true END
    ORDER BY created_at DESC,id LIMIT $3 OFFSET $4`,
  [role, state, referralsPageSize + 1, (page - 1) * referralsPageSize]);
  return { rows: rows.slice(0, referralsPageSize), more: rows.length > referralsPageSize };
}

export const managedAccountPath = (id?: string) => "/admin?view=accounts" + (id ? "&item=" + id : "");
