import type { NextConfig } from "next";

const config: NextConfig = {
  // genai: बंडल में क्लास के नाम छोटे हो जाते हैं, और run.ts त्रुटि को नाम से पहचानता है।
  serverExternalPackages: ["@libsql/client", "@google/genai"],
  devIndicators: false,
  turbopack: { root: import.meta.dirname },
  experimental: { serverActions: { bodySizeLimit: "1mb" } },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "Permissions-Policy", value: "geolocation=(self), camera=(self), microphone=()" },
        ],
      },
    ];
  },
};

export default config;
