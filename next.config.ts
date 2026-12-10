import type { NextConfig } from "next";

// Cache Components is intentionally disabled: almost every route in this app is
// per-request (sessions, carts, admin data, live promotions), so we rely on the
// classic dynamic-rendering model instead of 'use cache' boundaries.
const nextConfig: NextConfig = {
  serverExternalPackages: ["mongoose", "exceljs", "nodemailer", "bcryptjs"],
  images: {
    remotePatterns: [{ protocol: "https", hostname: "res.cloudinary.com" }],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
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
