import type { NextConfig } from 'next';

const config: NextConfig = {
  distDir: process.env.KIMLOAN_DIST_DIR === '.next-integration' ? '.next-integration' : '.next-phase2',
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
