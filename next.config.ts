import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The game is fully client-side, so it ships as plain static files (out/) to any static host.
  output: "export",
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
