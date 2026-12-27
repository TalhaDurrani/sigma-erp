import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  distDir: process.env.POS_DIST_DIR || ".next",
  /* config options here */
};

export default nextConfig;
