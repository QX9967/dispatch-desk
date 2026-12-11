import { redirect } from "next/navigation";
import { AuthScreen } from "@/components/auth/AuthScreen";
import { registrationPath } from "@/lib/recruiting";

export const metadata = { title: "登录" };

export default async function Login({ searchParams }: {
  searchParams: Promise<{ mode?: string | string[]; ref?: string | string[]; task?: string | string[]; learn?: string | string[] }>;
}) {
  const { mode, ref, task, learn } = await searchParams;
  if (mode === "register") {
    redirect(ref === undefined ? "/register" : registrationPath(typeof ref === "string" ? ref : ""));
  }
  return <AuthScreen task={task} learn={learn} />;
}
