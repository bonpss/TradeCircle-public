import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Old URLs from before the route rename — keep bookmarks working (308).
  async redirects() {
    return [
      {
        source: "/dashboard/contacts/:id",
        destination: "/contacts/:id",
        permanent: true,
      },
      {
        source: "/dashboard",
        destination: "/portefeuille",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
