import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  devIndicators: false,
  serverExternalPackages: ["kuromoji"],
  outputFileTracingIncludes: {
    "/api/furigana": ["./node_modules/kuromoji/dict/**/*"],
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
