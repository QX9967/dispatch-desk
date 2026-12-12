"use server";

import { randomBytes } from "node:crypto";
import { run, type Result } from "@/lib/action-result";
import { authHash, encodePassword, requireAccount } from "@/lib/auth";
import { db, first } from "@/lib/db";
import { field, id, InputError, passwordField, usernameField } from "@/lib/input";
import { auditPlatform } from "@/lib/platform-audit";

type IssueResult = { code?: string; error?: string } | null;

export async function issuePasswordReset(_: IssueResult, data: FormData): Promise<IssueResult> {
  try {
    const actor = await requireAccount(["admin"]);
    const target = id(data);
    const role = data.get("role");
    if (role !== "worker" && role !== "partner") throw new InputError("请选择成员或渠道商账号");
    const username = usernameField(data);
    const code = randomBytes(24).toString("base64url");
    await (await db()).transaction(async tx => {
      const account = await first<{ owner_id: string | null; channel: string }>(tx, `
        SELECT c.owner_id,coalesce(c.name,'直属成员') AS channel FROM accounts a
        LEFT JOIN recruiting_referrals r ON r.account_id=a.id
        LEFT JOIN recruiting_links l ON l.id=r.link_id
        LEFT JOIN recruiting_channels c ON c.owner_id=CASE WHEN a.role='partner' THEN a.id ELSE l.owner_id END
        WHERE a.id=$1 AND a.role=$2 AND a.username=$3 FOR UPDATE OF a`, [target,role,username]);
      if (!account || (role === "partner" && !account.owner_id) || (data.get("channel") || null) !== account.owner_id) {
        throw new InputError("账号或所属渠道不匹配，请核对后重试");
      }
      await tx.query(`INSERT INTO password_resets(account_id,token_hash,issued_by,expires_at)
        VALUES($1,$2,$3,clock_timestamp()+interval '30 minutes')
        ON CONFLICT(account_id) DO UPDATE SET token_hash=excluded.token_hash,
        issued_by=excluded.issued_by,expires_at=excluded.expires_at`, [target,authHash(code),actor.id]);
      await auditPlatform(tx,actor.id,"签发业务账号重置码",target,username+" · "+account.channel);
    });
    return { code };
  } catch (error) {
    if (error instanceof InputError) return { error: error.message };
    throw error;
  }
}

export async function resetBusinessPassword(_: Result, data: FormData) {
  return run(async () => {
    const invalid = "重置码无效、已过期或已使用。请联系平台运营重新获取。";
    const username = usernameField(data);
    const code = field(data,"code","重置码",32);
    if (!/^[\w-]{32}$/.test(code)) throw new InputError(invalid);
    const password = passwordField(data,"register");
    if (data.get("confirmation") !== password) throw new InputError("两次输入的密码不一致");
    const sql = await db();
    const token = authHash(code);
    const target = await first<{ id: string; role: string }>(sql, `SELECT a.id,a.role FROM password_resets r
      JOIN accounts a ON a.id=r.account_id WHERE r.token_hash=$1 AND r.expires_at>clock_timestamp()
      AND a.username=$2 AND a.role IN ('worker','partner')`, [token,username]);
    if (!target) throw new InputError(invalid);
    if (target.role === "partner" && password.length < 12) throw new InputError("渠道商新密码至少需要 12 位");
    const hash = await encodePassword(password);
    await sql.transaction(async tx => {
      await tx.query("SELECT id FROM accounts WHERE id=$1 FOR UPDATE",[target.id]);
      const consumed = await first<{ issued_by: string }>(tx, `DELETE FROM password_resets
        WHERE account_id=$1 AND token_hash=$2 AND expires_at>clock_timestamp() RETURNING issued_by`,[target.id,token]);
      if (!consumed) throw new InputError(invalid);
      await tx.query("UPDATE accounts SET password_hash=$1 WHERE id=$2",[hash,target.id]);
      await tx.query("DELETE FROM sessions WHERE account_id=$1",[target.id]);
      await tx.query("DELETE FROM login_attempts WHERE bucket=$1",[authHash(username)]);
      await auditPlatform(tx,consumed.issued_by,"业务账号完成密码重置",target.id,username);
    });
    return "/login?reset=done";
  });
}
