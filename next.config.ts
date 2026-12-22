import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  // The agents and playbooks are read from disk, so they must be shipped with the server.
  outputFileTracingIncludes: { "/*": ["./team/**/*.md"] },
  turbopack: {
    root: import.meta.dirname,
    rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } },
  },
};

export default nextConfig;
