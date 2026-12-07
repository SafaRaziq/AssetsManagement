import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // NOTE: create-next-app 16.5 enables the new "cacheComponents" rendering mode.
  // It is switched off on purpose: in this app every page depends on the
  // logged-in user, and with it on the client router replayed stale auth
  // redirects (e.g. back to /onboarding right after creating an organization).
  // The classic model (pages rendered per request) is simpler and correct here.
  // Server Actions accept 1 MB by default; asset photos may be up to 5 MB
  // (plus the other form fields), so the limit is raised a little above that.
  experimental: {
    serverActions: {
      bodySizeLimit: "6mb",
    },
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
