import path from "node:path";
import { fileURLToPath } from "node:url";
import { productionSecurityHeaders } from "@kubo-maker/shared";
import type { NextConfig } from "next";

const appDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.join(appDir, "../..");

const securityHeaders = productionSecurityHeaders(process.env.NODE_ENV);

const nextConfig: NextConfig = {
  agentRules: false,
  allowedDevOrigins: ["127.0.0.1", "localhost"],
  outputFileTracingRoot: repoRoot,
  turbopack: {
    root: repoRoot,
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: Object.entries(securityHeaders)
          .filter((entry): entry is [string, string] => Boolean(entry[1]))
          .map(([key, value]) => ({ key, value })),
      },
    ];
  },
  async rewrites() {
    const apiUrl = process.env.API_URL ?? "http://127.0.0.1:4000";
    return [
      {
        source: "/api/v1/:path*",
        destination: `${apiUrl}/api/v1/:path*`,
      },
    ];
  },
};

export default nextConfig;
