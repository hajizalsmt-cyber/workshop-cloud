import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    serverActions: {
      // يسمح برفع عدة صور للموقع/قبل/بعد ضمن نموذج واحد
      bodySizeLimit: "32mb",
    },
  },
  eslint: {
    ignoreDuringBuilds: false,
  },
};

export default nextConfig;
