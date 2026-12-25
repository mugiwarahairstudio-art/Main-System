import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Visitors get the home and studio pages straight from Vercel's nearest server, refreshed about once a minute.
  // The POS address is left out: its pages depend on who is signed in.
  headers: async () =>
    ["/", "/studios/:slug"].map((source) => ({
      source,
      missing: [{ type: "host" as const, value: "pos\\..*" }],
      headers: [{ key: "Vercel-CDN-Cache-Control", value: "s-maxage=60, stale-while-revalidate=600" }],
    })),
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
