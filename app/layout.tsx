import type { Metadata } from "next";
import Script from "next/script";
import "./globals.css";

const tagManagerId = "GTM-T8LBC55D";

export const metadata: Metadata = {
  title: { default: "接单平台", template: "%s | 接单平台" },
  description: "任务领取、成果交付与积分兑换",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN">
      <body>
        <noscript>
          <iframe
            src={`https://www.googletagmanager.com/ns.html?id=${tagManagerId}`}
            title="Google Tag Manager"
            height="0"
            width="0"
            style={{ display: "none", visibility: "hidden" }}
          />
        </noscript>
        {children}
        <Script id="google-tag-manager" strategy="afterInteractive">
          {`
            window.dataLayer = window.dataLayer || [];
            window.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
            const tagManagerScript = document.createElement("script");
            tagManagerScript.async = true;
            tagManagerScript.src = "https://www.googletagmanager.com/gtm.js?id=${tagManagerId}";
            document.head.appendChild(tagManagerScript);
          `}
        </Script>
      </body>
    </html>
  );
}
