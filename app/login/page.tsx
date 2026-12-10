import { redirect } from "next/navigation";
import { AuthScreen } from "@/components/auth/AuthScreen";
import { registrationPath } from "@/lib/recruiting";

export const metadata = { title: "登录" };

export default async function Login({ searchParams }: {
  searchParams: Promise<{ mode?: string | string[]; ref?: string | string[]; task?: string | string[] }>;
}) {
  const { mode, ref, task } = await searchParams;
  if (mode === "register") {
    redirect(ref === undefined ? "/register" : registrationPath(typeof ref === "string" ? ref : ""));
  }
  return <AuthScreen task={task} />;
}
