import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // PGlite is a local-development fallback only; it is loaded at runtime, never bundled.
  serverExternalPackages: ["@electric-sql/pglite", "postgres"],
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
