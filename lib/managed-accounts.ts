import { queryPage } from "./pagination";
import type { Account } from "./auth";
import { db, first } from "./db";

export const accountRoles: Record<Account["role"], string> = {
  admin: "管理员", customer: "委托方", partner: "渠道商", worker: "用户",
};

export type ManagedAccount = Pick<Account, "id" | "username" | "display_name" | "role"> & {
  enabled: boolean; created_at: Date;
};

export async function managedAccount(id: string) {
  return first<ManagedAccount>(await db(), "SELECT id,username,display_name,role,created_at,enabled FROM accounts WHERE id=$1", [id]);
}

export async function managedAccounts(role: string, state: string, page: number) {
  return queryPage<ManagedAccount>(await db(), page, `SELECT id,username,display_name,role,created_at,enabled FROM accounts
    WHERE ($1='' OR role=$1)
      AND CASE $2 WHEN 'enabled' THEN enabled WHEN 'disabled' THEN NOT enabled ELSE true END
    ORDER BY created_at DESC,id`,
  [role, state]);
}

export const managedAccountPath = (id?: string) => "/admin?view=accounts" + (id ? "&item=" + id : "");
