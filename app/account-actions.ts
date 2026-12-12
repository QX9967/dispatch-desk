"use server";

import { randomBytes } from "node:crypto";
import { run, type Result } from "@/lib/action-result";
import { authHash, createManagedAccount, encodePassword, passwordMatches, replaceAccountPassword, requireAccount, requireAdmin, type Account } from "@/lib/auth";
import { db, first, type Sql } from "@/lib/db";
import { field, id, InputError, passwordField, usernameField } from "@/lib/input";
import { accountRoles, managedAccountPath } from "@/lib/managed-accounts";
import { auditPlatform } from "@/lib/platform-audit";

const partnerSettings = "/partner?view=account";
const accountDetail = (actor: Account, target: string) => actor.role === "admin"
  ? managedAccountPath(target) : "/partner?view=members&member=" + target;

type LockedAccount = Pick<Account, "id" | "role" | "username"> & { enabled: boolean };

async function lockManagedAccount(tx: Sql, actor: Account, target: string) {
  const { rows } = await tx.query<LockedAccount>(`SELECT a.id,a.username,a.role,a.enabled FROM accounts a
    WHERE a.id=$1 OR (a.id=$2 AND ($3::boolean OR (a.role='worker' AND EXISTS (
      SELECT 1 FROM recruiting_referrals r JOIN recruiting_links l ON l.id=r.link_id
      WHERE r.account_id=a.id AND l.owner_id=$1
    )))) ORDER BY a.id FOR UPDATE`, [actor.id, target, actor.role === "admin"]);
  const account = rows.find(row => row.id === target);
  if (!account || !rows.some(row => row.id === actor.id && row.enabled)) throw new InputError("找不到可管理的账号");
  return account;
}

export async function openManagedAccount(_: Result, data: FormData) {
  return run(async () => {
    const actor = await requireAdmin();
    const role = data.get("role");
    if (role !== "admin" && role !== "customer" && role !== "worker") throw new InputError("请选择可开通的账号角色");
    const username = usernameField(data);
    const name = field(data, "display_name", role === "customer" ? "委托方名称" : "显示名称", 60, role !== "customer") || null;
    const password = passwordField(data, role === "worker" ? "register" : "managed");
    const account = await (await db()).transaction(async tx => {
      const target = await createManagedAccount(tx, username, password, role, name);
      await auditPlatform(tx, actor.id, "开通" + accountRoles[role] + "账号", target, username);
      return target;
    });
    return managedAccountPath(account) + "&done=saved";
  });
}

export async function savePartnerProfile(_: Result, data: FormData) {
  return run(async () => {
    const actor = await requireAccount(["partner"]);
    const name = field(data, "display_name", "显示名称", 60);
    await (await db()).transaction(async tx => {
      if (!await first(tx, "UPDATE accounts SET display_name=$2 WHERE id=$1 AND enabled RETURNING id", [actor.id, name])) {
        throw new InputError("此账号已停用");
      }
      await auditPlatform(tx, actor.id, "修改渠道商显示名称", actor.id);
    });
    return partnerSettings + "&done=saved";
  });
}

export async function saveManagedProfile(_: Result, data: FormData) {
  return run(async () => {
    const actor = await requireAccount(["admin", "partner"]);
    const target = id(data);
    const name = field(data, "display_name", "显示名称", 60, true) || null;
    await (await db()).transaction(async tx => {
      const account = await lockManagedAccount(tx, actor, target);
      if (account.role === "customer" && !name) throw new InputError("请填写委托方名称");
      await tx.query("UPDATE accounts SET display_name=$2 WHERE id=$1", [target, name]);
      await auditPlatform(tx, actor.id, "修改账号显示名称", target, account.username);
    });
    return accountDetail(actor, target) + "&done=saved";
  });
}

export async function setManagedAccountState(_: Result, data: FormData) {
  return run(async () => {
    const actor = await requireAccount(["admin", "partner"]);
    const target = id(data);
    const state = data.get("enabled");
    if (state !== "yes" && state !== "no") throw new InputError("账号状态无效");
    const enabled = state === "yes";
    if (target === actor.id) throw new InputError("当前登录账号无法停用");
    await (await db()).transaction(async tx => {
      const account = await lockManagedAccount(tx, actor, target);
      await tx.query("UPDATE accounts SET enabled=$2 WHERE id=$1", [target, enabled]);
      if (!enabled) {
        await tx.query("DELETE FROM sessions WHERE account_id=$1", [target]);
        await tx.query("DELETE FROM password_resets WHERE account_id=$1", [target]);
      }
      await auditPlatform(tx, actor.id, enabled ? "启用账号" : "停用账号", target, account.username);
    });
    return accountDetail(actor, target) + "&done=saved";
  });
}

type ResetResult = { value?: string; error?: string } | null;

async function lockConfirmedAccount(tx: Sql, actor: Account, target: string, username: string) {
  const account = await lockManagedAccount(tx, actor, target);
  if (username !== account.username) throw new InputError("登录账号不匹配，请核对后重试");
  return account;
}

export async function resetManagedPassword(_: ResetResult, data: FormData): Promise<ResetResult> {
  try {
    const actor = await requireAccount(["admin", "partner"]);
    const target = id(data);
    if (target === actor.id) throw new InputError("请使用修改密码功能");
    const confirmedUsername = usernameField(data);
    const password = randomBytes(18).toString("base64url");
    const hash = await encodePassword(password);
    await (await db()).transaction(async tx => {
      const account = await lockConfirmedAccount(tx, actor, target, confirmedUsername);
      await replaceAccountPassword(tx, account, hash);
      await auditPlatform(tx, actor.id, "重置账号密码", target, account.username);
    });
    return { value: password };
  } catch (error) {
    if (error instanceof InputError) return { error: error.message };
    throw error;
  }
}

export async function issueManagedResetCode(_: ResetResult, data: FormData): Promise<ResetResult> {
  try {
    const actor = await requireAdmin();
    const target = id(data);
    const username = usernameField(data);
    const code = randomBytes(24).toString("base64url");
    await (await db()).transaction(async tx => {
      const account = await lockConfirmedAccount(tx, actor, target, username);
      if (!account.enabled) throw new InputError("请先启用该账号");
      await tx.query(`INSERT INTO password_resets(account_id,token_hash,issued_by,expires_at)
        VALUES($1,$2,$3,clock_timestamp()+interval '30 minutes')
        ON CONFLICT(account_id) DO UPDATE SET token_hash=excluded.token_hash,
          issued_by=excluded.issued_by,expires_at=excluded.expires_at`, [target, authHash(code), actor.id]);
      await auditPlatform(tx, actor.id, "生成一次性重置码", target, account.username);
    });
    return { value: code };
  } catch (error) {
    if (error instanceof InputError) return { error: error.message };
    throw error;
  }
}

export async function changeOwnPassword(_: Result, data: FormData) {
  return run(async () => {
    const actor = await requireAccount(["worker", "partner", "admin"]);
    const current = data.get("current_password");
    if (typeof current !== "string" || !current || current.length > 128) throw new InputError("请输入当前密码");
    const password = passwordField(data, actor.role === "worker" ? "register" : actor.role === "partner" ? "partner" : "managed");
    if (data.get("confirmation") !== password) throw new InputError("两次输入的新密码不一致");
    if (current === password) throw new InputError("新密码必须与当前密码不同");
    const hash = await encodePassword(password);
    await (await db()).transaction(async tx => {
      const account = await first<{ password_hash: string }>(tx,
        "SELECT password_hash FROM accounts WHERE id=$1 AND enabled FOR UPDATE", [actor.id]);
      if (!account || !await passwordMatches(current, account.password_hash)) throw new InputError("当前密码不正确");
      await replaceAccountPassword(tx, actor, hash);
      await auditPlatform(tx, actor.id, "修改自己的密码", actor.id);
    });
    return "/login?reset=done";
  });
}
