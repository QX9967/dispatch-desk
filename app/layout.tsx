import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "接单平台", template: "%s | 接单平台" },
  description: "任务领取、成果交付与报酬查询",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="zh-CN"><body>{children}</body></html>;
}
