import type { NextConfig } from "next";

const config: NextConfig = {
  serverExternalPackages: ["pg", "@electric-sql/pglite"],
  experimental: { serverActions: { bodySizeLimit: "6mb" } },
  poweredByHeader: false,
};

export default config;
