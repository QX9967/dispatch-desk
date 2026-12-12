"use server";

import { run, type Result } from "@/lib/action-result";
import { authHash, encodePassword, replaceAccountPassword, type Account } from "@/lib/auth";
import { db, first } from "@/lib/db";
import { field, InputError, passwordField, usernameField } from "@/lib/input";
import { auditPlatform } from "@/lib/platform-audit";

export async function resetBusinessPassword(_: Result, data: FormData) {
  return run(async () => {
    const invalid = "重置码无效、已过期或已使用。请联系平台运营重新获取。";
    const username = usernameField(data);
    const code = field(data,"code","重置码",32);
    if (!/^[\w-]{32}$/.test(code)) throw new InputError(invalid);
    const sql = await db();
    const token = authHash(code);
    const target = await first<Pick<Account, "id" | "role">>(sql, `SELECT a.id,a.role FROM password_resets r
      JOIN accounts a ON a.id=r.account_id WHERE r.token_hash=$1 AND r.expires_at>clock_timestamp()
      AND a.username=$2 AND a.enabled`, [token,username]);
    if (!target) throw new InputError(invalid);
    const password = passwordField(data, target.role === "worker" ? "register" : target.role === "partner" ? "partner" : "managed");
    if (data.get("confirmation") !== password) throw new InputError("两次输入的密码不一致");
    const hash = await encodePassword(password);
    await sql.transaction(async tx => {
      if (!await first(tx, "SELECT id FROM accounts WHERE id=$1 AND enabled FOR UPDATE", [target.id])) throw new InputError(invalid);
      const consumed = await first<{ issued_by: string }>(tx, `DELETE FROM password_resets
        WHERE account_id=$1 AND token_hash=$2 AND expires_at>clock_timestamp() RETURNING issued_by`,[target.id,token]);
      if (!consumed) throw new InputError(invalid);
      await replaceAccountPassword(tx, { id: target.id, username }, hash);
      await auditPlatform(tx,consumed.issued_by,"业务账号完成密码重置",target.id,username);
    });
    return "/login?reset=done";
  });
}
