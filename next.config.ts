import type { NextConfig } from "next";
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";

initOpenNextCloudflareForDev();

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    // Allow camera, microphone, screen-share & autoplay for QR Scanner + High-Signal Video Calls
    value:
      'camera=(self "https://sfu.mirotalk.com" "https://p2p.mirotalk.com" "https://vdo.ninja"), microphone=(self "https://sfu.mirotalk.com" "https://p2p.mirotalk.com" "https://vdo.ninja"), display-capture=(self "https://sfu.mirotalk.com" "https://vdo.ninja"), autoplay=(self "https://sfu.mirotalk.com" "https://vdo.ninja"), fullscreen=*, geolocation=()',
  },
];

const nextConfig: NextConfig = {
  serverExternalPackages: ["@prisma/client", ".prisma/client"],
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
