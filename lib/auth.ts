import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db, first, type Sql } from "./db";
import { InputError, passwordField, usernameField, uuid } from "./input";
import { learningPath } from "./recruiting";
export type Account = { id: string; username: string; customer_name: string | null; role: "worker" | "admin" | "partner" | "customer"; tier: "basic" | "pro" | null; bonus_cents: number; bonus_until: Date | null; frozen_until: Date | null; claim_blocked_until: Date | null };
const derive = promisify(scrypt);
const sessionKey = "dispatch_session";
export const authHash = (value: string) => createHash("sha256").update(value).digest("hex");
const dev = process.env.NODE_ENV !== "production";
const adminName = process.env.ADMIN_USERNAME || "operator";
const dummy = "00000000000000000000000000000000:" + "00".repeat(64);

export async function encodePassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  return salt + ":" + (await derive(password, salt, 64) as Buffer).toString("hex");
}

export function checkReservedName(username: string) {
  if (username === adminName) throw new InputError("此账号名称不可用");
}

export async function createManagedAccount(sql: Sql, username: string, password: string, role: Account["role"], customerName: string | null = null) {
  checkReservedName(username);
  const account = await first<{ id: string }>(sql, `INSERT INTO accounts(username,password_hash,role,customer_name)
    VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING id`, [username, await encodePassword(password), role, customerName]);
  if (!account) throw new InputError("此账号名称不可用");
  return account.id;
}

export function accountHome(role: Account["role"]) {
  if (role === "worker" || role === "admin") return "/";
  if (role === "partner") return "/partner";
  return "/customer";
}

export async function loginDestination(data: FormData) {
  const { id, role } = await authenticate(usernameField(data), passwordField(data, "login"), false);
  if (role === "worker") {
    if (data.get("learn") === id) return learningPath(id);
    const task = data.get("task");
    if (uuid(task)) return `/?view=tasks&item=${task}`;
  }
  return accountHome(role);
}

export async function passwordMatches(password: string, encoded: string) {
  const [salt, expected] = encoded.split(":");
  return timingSafeEqual(await derive(password, salt, 64) as Buffer, Buffer.from(expected, "hex"));
}

export async function replaceAccountPassword(tx: Sql, account: Pick<Account, "id" | "username">, hash: string) {
  await tx.query("UPDATE accounts SET password_hash=$2 WHERE id=$1", [account.id, hash]);
  await tx.query("DELETE FROM sessions WHERE account_id=$1", [account.id]);
  await tx.query("DELETE FROM password_resets WHERE account_id=$1", [account.id]);
  await tx.query("DELETE FROM login_attempts WHERE bucket=$1", [authHash(account.username)]);
}

export async function currentAccount() {
  const token = (await cookies()).get(sessionKey)?.value;
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return undefined;
  return first<Account>(await db(), `SELECT a.id,a.username,a.customer_name,a.role,a.tier,a.bonus_cents,a.bonus_until,
      CASE WHEN a.frozen_until>clock_timestamp() THEN a.frozen_until END AS frozen_until,
      CASE WHEN a.claim_blocked_until>clock_timestamp() THEN a.claim_blocked_until END AS claim_blocked_until
    FROM sessions s JOIN accounts a ON a.id=s.account_id
    WHERE s.token_hash=$1 AND s.expires_at>now() AND a.enabled`, [authHash(token)]);
}

export async function requireAccount(roles: Account["role"][]) {
  const account = await currentAccount();
  if (!account) redirect("/login");
  if (!roles.includes(account.role)) throw new InputError("当前账号没有此操作权限");
  return account;
}

export const requireAdmin = () => requireAccount(["admin"]);

async function session(sql: Awaited<ReturnType<typeof db>>, account: Pick<Account, "id">, expectedPassword?: string) {
  const token = randomBytes(32).toString("hex");
  const jar = await cookies();
  const old = jar.get(sessionKey)?.value;
  await sql.transaction(async tx => {
    if (expectedPassword && !await first(tx,
      "SELECT id FROM accounts WHERE id=$1 AND password_hash=$2 AND enabled FOR UPDATE", [account.id,expectedPassword])) {
      throw new InputError("账号或密码不正确");
    }
    if (old) await tx.query("DELETE FROM sessions WHERE token_hash=$1", [authHash(old)]);
    await tx.query("INSERT INTO sessions VALUES ($1,$2,now()+interval '7 days')", [authHash(token), account.id]);
  });
  jar.set(sessionKey, token, { httpOnly: true, sameSite: "lax", secure: !dev && process.env.APP_LOCAL_MODE !== "1", path: "/", maxAge: 604800 });
}

export async function authenticate(username: string, password: string, register: boolean, referral: unknown = null) {
  const sql = await db();
  if (register) {
    checkReservedName(username);
    if (referral !== null && !uuid(referral)) throw new InputError("此招募链接无效");
    const hash = await encodePassword(password);
    const account = await sql.transaction(async (tx) => {
      const created = await first<Pick<Account, "id" | "role">>(tx, `INSERT INTO accounts(username,password_hash,bonus_cents,bonus_until)
        SELECT $1,$2,bonus_cents,CASE WHEN bonus_cents>0 THEN now()+bonus_hours*interval '1 hour' END FROM settings
        ON CONFLICT DO NOTHING RETURNING id,role`, [username, hash]);
      if (!created) throw new InputError("此账号名称不可用");
      if (referral) {
        const attributed = await first(tx, `INSERT INTO recruiting_referrals(account_id,link_id,rate_cents)
          SELECT $1,l.id,CASE WHEN c.cash_enabled THEN c.rate_cents ELSE 0 END FROM recruiting_links l JOIN recruiting_channels c USING(owner_id)
          WHERE l.id=$2 AND c.active FOR SHARE OF c RETURNING account_id`, [created.id, referral]);
        if (!attributed) throw new InputError("此招募链接已停用或无效");
      }
      return created;
    });
    await session(sql, account);
    return account;
  }

  const bucket = authHash(username);
  const limit = await first<{ attempts: number }>(sql, `INSERT INTO login_attempts VALUES($1,1,now()+interval '10 minutes')
    ON CONFLICT(bucket) DO UPDATE SET attempts=CASE WHEN login_attempts.expires_at<=now() THEN 1 ELSE LEAST(login_attempts.attempts+1,13) END,
    expires_at=CASE WHEN login_attempts.expires_at<=now() THEN excluded.expires_at ELSE login_attempts.expires_at END RETURNING attempts`, [bucket]);
  if (limit && limit.attempts > 12) throw new InputError("尝试次数过多，10 分钟后再试");

  type LoginAccount = Pick<Account, "id" | "role"> & { password_hash: string; enabled: boolean };
  const loginAccount = "SELECT id,role,password_hash,enabled FROM accounts WHERE username=$1";
  let account = await first<LoginAccount>(sql, loginAccount, [username]);
  const adminPassword = username === adminName ? process.env.ADMIN_PASSWORD || (dev ? "Local-operator-2026" : undefined) : undefined;
  if (!account && adminPassword && adminPassword.length >= 12 && password === adminPassword) {
    await sql.query("INSERT INTO accounts(username,password_hash,role) VALUES ($1,$2,'admin') ON CONFLICT DO NOTHING", [username, await encodePassword(password)]);
    account = await first<LoginAccount>(sql, loginAccount, [username]);
  }
  if (!(await passwordMatches(password, account?.password_hash ?? dummy)) || !account) throw new InputError("账号或密码不正确");
  if (!account.enabled) throw new InputError("此账号已停用");
  await sql.query("DELETE FROM login_attempts WHERE bucket=$1", [bucket]);
  await session(sql, account, account.password_hash);
  return { id: account.id, role: account.role };
}

export async function clearSession() {
  const jar = await cookies();
  const token = jar.get(sessionKey)?.value;
  if (token) await (await db()).query("DELETE FROM sessions WHERE token_hash=$1", [authHash(token)]);
  jar.delete(sessionKey);
}
