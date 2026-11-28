import type { NextConfig } from "next";

const estatico = process.env.STATIC_EXPORT === "1";

const nextConfig: NextConfig = {
  devIndicators: false,
  ...(estatico
    ? {
        output: "export" as const,
        trailingSlash: true,
        images: { unoptimized: true },
        // GitHub Pages del repo: https://milasur.github.io/seguro-bares-solana/
        basePath: "/seguro-bares-solana",
        assetPrefix: "/seguro-bares-solana",
      }
    : {}),
};

export default nextConfig;
