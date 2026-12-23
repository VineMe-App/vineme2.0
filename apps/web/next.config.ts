import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs/config";

import { webPreview } from "../../scripts/events-preview.cjs";

const nextConfig: NextConfig = {
  env: webPreview(process.env),
  allowedDevOrigins: ["192.168.0.9", "10.179.52.137", "10.22.47.137"],
  async headers() {
    return [
      {
        source: "/events/:id",
        headers: [
          { key: "Cache-Control", value: "private, no-store" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
    ];
  },
  async redirects() {
    return [
      // Reports was renamed Insights (INS-1). Query strings carry over.
      {
        source: "/dashboard/reports",
        destination: "/dashboard/insights",
        permanent: false,
      },
      // Preserve in-flight email verification links targeting legacy paths.
      {
        source: "/verify-email",
        destination: "/auth/verify-email",
        permanent: false,
      },
      {
        source: "/auth/verify-email.html",
        destination: "/auth/verify-email",
        permanent: false,
      },
    ];
  },
  async rewrites() {
    return [
      {
        source: "/.well-known/assetlinks.json",
        destination: "/api/well-known/assetlinks",
      },
    ];
  },
  images: {
    formats: ["image/avif", "image/webp"],
    dangerouslyAllowSVG: true,
    contentDispositionType: "attachment",
    contentSecurityPolicy: "default-src 'self'; script-src 'none'; sandbox;",
  },
};

export default withSentryConfig(nextConfig, {
  org: "vineme",
  project: "vineme-web",
  sentryUrl: "https://de.sentry.io/",
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: !process.env.CI,
  widenClientFileUpload: true,
  tunnelRoute: "/monitoring",
});
