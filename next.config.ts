import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // Hostinger blokkeert lokale netwerkverbindingen tijdens de build.
    // Met worker threads draaien Tailwind/PostCSS binnen het Next.js-proces zelf.
    turbopackPluginRuntimeStrategy: "workerThreads",
  },
  cacheComponents: true,
  partialPrefetching: true,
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
