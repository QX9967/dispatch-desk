export const registrationPasswordMinLength = 8;
export const registrationPasswordPattern = String.raw`(?=.*[A-Za-z])(?=.*[0-9])(?=.*[^A-Za-z0-9])[\x21-\x7E]{${registrationPasswordMinLength},128}`;
export const registrationPasswordHint = `至少 ${registrationPasswordMinLength} 位，包含字母、数字和英文符号。`;

const registrationPassword = new RegExp(`^${registrationPasswordPattern}$`, "v");

export function registrationPasswordIssue(password: string) {
  if (!password) return "请输入密码。";
  if ([...password].length < registrationPasswordMinLength) {
    return `密码长度至少${registrationPasswordMinLength}位`;
  }
  return registrationPassword.test(password) ? "" : "密码强度过低。";
}
