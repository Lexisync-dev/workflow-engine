import type { NextConfig } from "next";

const config: NextConfig = {
  devIndicators: false,
  transpilePackages: [
    "@workflow/expression-editor",
    "@workflow/data-viewer",
    "@workflow/ui",
  ],
};
export default config;
