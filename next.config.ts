import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // NOTE: create-next-app 16.5 enables the new "cacheComponents" rendering mode.
  // It is switched off on purpose: in this app every page depends on the
  // logged-in user, and with it on the client router replayed stale auth
  // redirects (e.g. back to /onboarding right after creating an organization).
  // The classic model (pages rendered per request) is simpler and correct here.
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
