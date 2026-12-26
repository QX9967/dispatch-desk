import { registrationPasswordIssue } from "./registration-password.ts";

export class InputError extends Error {}

export function usernameField(data: FormData) {
  const username = field(data, "username", "账号", 40).toLowerCase();
  if (!/^[a-z0-9_-]{3,40}$/.test(username)) throw new InputError("账号须为 3–40 位字母、数字、下划线或短横线");
  return username;
}

export function passwordField(data: FormData, mode: "login" | "register" | "partner" | "managed") {
  const password = data.get("password");
  if (mode === "register") {
    const candidate = typeof password === "string" ? password : "";
    const issue = registrationPasswordIssue(candidate);
    if (issue) throw new InputError(issue);
    return candidate;
  }
  const minimum = mode === "login" ? 1 : mode === "partner" ? 8 : 12;
  if (typeof password !== "string" || password.length > 128 || password.length < minimum) {
    throw new InputError(mode === "login" ? "请输入密码" : `密码需要 ${minimum}–128 个字符`);
  }
  return password;
}

export function field(data: FormData, key: string, label: string, max: number, optional = false) {
  const item = data.get(key);
  const value = typeof item === "string" ? item.trim() : "";
  if ((!optional && !value) || value.length > max) {
    throw new InputError(value ? `${label}不能超过 ${max} 字` : `请填写${label}`);
  }
  return value;
}

export function optionalUrl(data: FormData, key: string, label: string) {
  const value = field(data, key, label, 2000, true);
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol === "https:" || url.protocol === "http:") return url.href;
  } catch {}
  throw new InputError(`${label}需要以 https:// 或 http:// 开头`);
}

export function uuid(value: unknown): value is string {
  return typeof value === "string" && /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(value);
}

export function id(data: FormData) {
  const value = data.get("id");
  if (!uuid(value)) throw new InputError("记录编号无效");
  return value;
}

export function integer(data: FormData, key: string, label: string, min: number, max: number) {
  const raw = field(data, key, label, 8);
  const value = Number(raw);
  if (!/^\d+$/.test(raw) || value < min || value > max) throw new InputError(`${label}须为 ${min} 至 ${max} 的整数`);
  return value;
}

export function cents(data: FormData, key: string, label: string) {
  const raw = field(data, key, label, 12, true);
  if (!raw) return null;
  if (!/^\d{1,5}(\.\d{1,2})?$/.test(raw)) throw new InputError(`${label}须为人民币金额，最多两位小数`);
  return Math.round(Number(raw) * 100);
}

export function shanghaiDate(data: FormData, key: string, label: string) {
  const value = field(data, key, label, 16);
  const date = new Date(value.replace(" ", "T") + ":00+08:00");
  if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(value) || Number.isNaN(date.valueOf())
      || new Date(date.valueOf() + 8 * 60 * 60 * 1000).toISOString().slice(0, 16).replace("T", " ") !== value) {
    throw new InputError(`${label}格式为 YYYY-MM-DD HH:mm（北京时间）`);
  }
  return date.toISOString();
}
