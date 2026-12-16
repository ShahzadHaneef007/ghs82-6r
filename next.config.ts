import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    agentFeedback: true,
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // Cloudflare Workers/Pages compatibility: avoid experimental features
  // that are not yet supported on the Cloudflare edge runtime.
  // cacheComponents and partialPrefetching are disabled for Cloudflare deployment.
  // Enable them only for Vercel deployments.

  // Note: middleware.ts is retained for Supabase SSR auth (cookie-based session
  // management, login redirects). The `proxy` option in next.config.ts is for
  // forwarding requests to backend servers and cannot replace auth middleware.
};

export default nextConfig;
