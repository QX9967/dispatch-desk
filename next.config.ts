import type { NextConfig } from "next";
import { attachmentLimitBytes } from "./lib/attachment-limits";

const config: NextConfig = {
  serverExternalPackages: ["pg", "@electric-sql/pglite", "node-unrar-js"],
  experimental: { serverActions: { bodySizeLimit: attachmentLimitBytes + 1024 * 1024 } },
  poweredByHeader: false,
};

export default config;
