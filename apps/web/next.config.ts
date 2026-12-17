import type { NextConfig } from "next";

// Keep the canvas controls accessible in the lower corners during development.
const config: NextConfig = {
  devIndicators: false,
  transpilePackages: ["@workflow/ui"],
};
export default config;
