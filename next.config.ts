import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Lets a production build run beside `next dev` (NEXT_DIST_DIR=.next-prod).
  distDir: process.env.NEXT_DIST_DIR || ".next",
  poweredByHeader: false,
  images: {
    formats: ["image/avif", "image/webp"],
    // Every optimized image comes from Supabase Storage (checked on the live site, 2026-12-17).
    // An open "**" pattern let anyone use the optimizer as a free image proxy.
    remotePatterns: [{ protocol: "https", hostname: "*.supabase.co", pathname: "/storage/v1/object/public/**" }],
    // Screenshots rarely change; don't re-optimize them every minute.
    minimumCacheTTL: 86400,
  },
  async headers() {
    return [
      {
        // Versioned filenames (sheet-v1.webp) — bump the name when the art changes.
        source: "/mini-shaan/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      {
        source: "/:file(shaan-avatar.jpg|shaan-portrait.jpg)",
        headers: [{ key: "Cache-Control", value: "public, max-age=604800, stale-while-revalidate=86400" }],
      },
    ];
  },
};

export default nextConfig;
