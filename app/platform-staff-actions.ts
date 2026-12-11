"use server";

import { run, type Result } from "@/lib/action-result";
import { checkReservedName, encodePassword, requireAccount } from "@/lib/auth";
import { db, first } from "@/lib/db";
import { field, id, InputError, passwordField, usernameField, uuid } from "@/lib/input";
import { staffRights } from "@/lib/platform-access";
import { auditPlatform } from "@/lib/platform-audit";

const accountsPage = "/admin?view=settings&tab=accounts";
const rolesPage = "/admin?view=settings&tab=roles";

export async function savePlatformRole(_: Result, data: FormData) {
  return run(async () => {
    const actor = await requireAccount(["admin"]);
    const name = field(data, "name", "角色名称", 45);
    if (name === "总管理员") throw new InputError("该角色名称已保留");
    const rights = [...new Set(data.getAll("rights"))];
    if (rights.some(right => typeof right !== "string" || !Object.hasOwn(staffRights, right))) throw new InputError("权限项无效");
    await (await db()).transaction(async tx => {
      const role = data.has("id") ? await first<{ id: string }>(tx,
        "UPDATE platform_roles SET name=$2,rights=$3 WHERE id=$1 RETURNING id", [id(data), name, rights])
        : await first<{ id: string }>(tx, "INSERT INTO platform_roles(name,rights) VALUES($1,$2) RETURNING id", [name, rights]);
      if (!role) throw new InputError("找不到该角色");
      await auditPlatform(tx, actor.id, "保存后台角色", name, rights.join("、"));
    }).catch(error => {
      if (error?.code === "23505") throw new InputError("已经存在同名角色");
      throw error;
    });
    return rolesPage + "&done=saved";
  });
}

export async function savePlatformStaff(_: Result, data: FormData) {
  return run(async () => {
    const actor = await requireAccount(["admin"]);
    const displayName = field(data, "display_name", "显示名称", 45);
    const roleId = data.get("role_id");
    if (!uuid(roleId)) throw new InputError("请选择有效的后台角色");
    const editing = data.has("id");
    const username = editing ? null : usernameField(data);
    if (username) checkReservedName(username);
    const password = !editing || data.get("password") ? await encodePassword(passwordField(data, "partner")) : null;
    await (await db()).transaction(async tx => {
      if (!await first(tx, "SELECT id FROM platform_roles WHERE id=$1", [roleId])) throw new InputError("请选择有效的后台角色");
      if (editing) {
        const staffId = id(data);
        if (!await first(tx, `UPDATE platform_staff SET display_name=$2,role_id=$3 WHERE account_id=$1 RETURNING account_id`, [staffId, displayName, roleId])) {
          throw new InputError("找不到可编辑的后台账号");
        }
        if (password) {
          await tx.query("UPDATE accounts SET password_hash=$2 WHERE id=$1 AND role='staff'", [staffId, password]);
          await tx.query("DELETE FROM sessions WHERE account_id=$1", [staffId]);
        }
      } else {
        const account = await first<{ id: string }>(tx, `INSERT INTO accounts(username,password_hash,role)
          VALUES($1,$2,'staff') ON CONFLICT DO NOTHING RETURNING id`, [username, password]);
        if (!account) throw new InputError("该账号已存在");
        await tx.query("INSERT INTO platform_staff(account_id,role_id,display_name) VALUES($1,$2,$3)", [account.id, roleId, displayName]);
      }
      await auditPlatform(tx, actor.id, editing ? "更新后台账号" : "开通后台账号", displayName);
    });
    return accountsPage + "&done=saved";
  });
}

export async function setPlatformStaffState(_: Result, data: FormData) {
  return run(async () => {
    const actor = await requireAccount(["admin"]);
    const staffId = id(data);
    const enabled = data.get("enabled") === "yes";
    await (await db()).transaction(async tx => {
      const staff = await first<{ display_name: string }>(tx, "UPDATE platform_staff SET enabled=$2 WHERE account_id=$1 RETURNING display_name", [staffId, enabled]);
      if (!staff) throw new InputError("找不到可操作的后台账号");
      if (!enabled) await tx.query("DELETE FROM sessions WHERE account_id=$1", [staffId]);
      await auditPlatform(tx, actor.id, enabled ? "启用后台账号" : "停用后台账号", staff.display_name);
    });
    return accountsPage + "&done=saved";
  });
}
