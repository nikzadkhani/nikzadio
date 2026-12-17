/** @type {import('next').NextConfig} */
const nextConfig = {
  // Empty Turbopack config to silence migration warning
  // Next.js excludes test files by default, no custom config needed
  turbopack: {},
  // The Playground is a section of the home page now. Old links to the hub
  // land there; each game keeps its own page under /playground.
  async redirects() {
    return [
      { source: "/playground", destination: "/#playground", permanent: false },
    ];
  },
};

module.exports = nextConfig;
