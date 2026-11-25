import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // Catalog pages perform several backend reads while being prerendered.
    // Keep static generation deliberately sequential so a production build
    // cannot overwhelm the API and cache fallback/empty responses.
    staticGenerationMaxConcurrency: 1,
    staticGenerationMinPagesPerWorker: 1_000,
  },
  async headers() {
    const privateNoStoreHeaders = [
      { key: "Cache-Control", value: "private, no-store, max-age=0" },
      { key: "Pragma", value: "no-cache" },
      { key: "Expires", value: "0" },
    ];
    return [
      { source: "/admin/:path*", headers: privateNoStoreHeaders },
      { source: "/api/admin/:path*", headers: privateNoStoreHeaders },
    ];
  },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "static.tvmaze.com" },
      { protocol: "https", hostname: "image.tmdb.org" },
    ],
  },
};

export default nextConfig;
