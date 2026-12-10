import { AuthScreen } from "@/components/auth/AuthScreen";

export const metadata = { title: "注册" };

export default async function Register({ searchParams }: {
  searchParams: Promise<{ ref?: string | string[] }>;
}) {
  const { ref } = await searchParams;
  return <AuthScreen register referral={ref} />;
}
