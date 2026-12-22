import type { NextConfig } from 'next';

process.env.NEXT_TELEMETRY_DISABLED = '1';

const config: NextConfig = {
  agentRules: false,
  devIndicators: false,
  // Share proper-lockfile's process exit handlers across server routes.
  serverExternalPackages: [
    '@electric-sql/pglite',
    'date-holidays',
    'proper-lockfile',
  ],
  distDir: process.env.AZUSA_NEXT_DIST_DIR || '.next',
};

export default config;
