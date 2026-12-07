import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // drei <Html> mounts its own React root; StrictMode's dev double-mount
  // unmounts it mid-render and leaves the laptop screen empty.
  reactStrictMode: false,
  poweredByHeader: false,
  experimental: {
    optimizePackageImports: ["lucide-react", "@react-three/drei"],
  },
};

export default nextConfig;
