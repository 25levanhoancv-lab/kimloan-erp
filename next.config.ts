import type { NextConfig } from 'next';

const localBuilds = ['.next-integration', '.next-business-preview', '.next-finance', '.next-period', '.next-valuation', '.next-sales', '.next-count-report', '.next-business-ui'];
const requestedBuild = process.env.KIMLOAN_DIST_DIR ?? '';
const config: NextConfig = {
  distDir: localBuilds.includes(requestedBuild) ? requestedBuild : '.next-phase2',
  cleanDistDir: false,
  poweredByHeader: false,
  devIndicators: false,
  serverExternalPackages: ['read-excel-file', 'write-excel-file', 'yauzl'],
  experimental: { authInterrupts: true, webpackBuildWorker: false, cpus: 1 },
  webpack(config) {
    config.cache = false;
    return config;
  },
};

export default config;
