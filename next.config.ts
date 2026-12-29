import type { NextConfig } from 'next';

const workspaceDistPattern = /packages[\\/](content|shared)[\\/]dist[\\/]/;

function excludeWorkspaceDistFromReactRefresh(rules: unknown[] | undefined): void {
  if (!Array.isArray(rules)) return;
  for (const raw of rules) {
    if (!raw || typeof raw !== 'object') continue;
    const rule = raw as {
      oneOf?: unknown[];
      rules?: unknown[];
      loader?: unknown;
      use?: unknown;
      exclude?: unknown;
    };
    if (Array.isArray(rule.oneOf)) excludeWorkspaceDistFromReactRefresh(rule.oneOf);
    if (Array.isArray(rule.rules)) excludeWorkspaceDistFromReactRefresh(rule.rules);

    const usesRefresh =
      (typeof rule.loader === 'string' && rule.loader.includes('react-refresh-utils')) ||
      (Array.isArray(rule.use) &&
        rule.use.some((u) => {
          if (typeof u === 'string') return u.includes('react-refresh-utils');
          if (u && typeof u === 'object' && 'loader' in u && typeof u.loader === 'string') {
            return u.loader.includes('react-refresh-utils');
          }
          return false;
        }));

    if (usesRefresh) {
      const existing = rule.exclude;
      if (!existing) {
        rule.exclude = [workspaceDistPattern];
      } else if (Array.isArray(existing)) {
        rule.exclude = [...existing, workspaceDistPattern];
      } else {
        rule.exclude = [existing, workspaceDistPattern];
      }
    }
  }
}

const nextConfig: NextConfig = {
  distDir: process.env.NEXT_DIST_DIR || '.next',
  reactStrictMode: true,
  poweredByHeader: false,
  serverExternalPackages: ['mongoose', 'sharp'],
  experimental: {
    webpackMemoryOptimizations: true,
    cpus: 1,
  },
  webpack(config, { dev }) {
    if (dev) {
      // Pre-compiled CommonJS workspace packages live outside node_modules via pnpm symlinks.
      // Exclude them from Next.js ReactRefreshLoader, which injects ESM-only import.meta.webpackHot.
      excludeWorkspaceDistFromReactRefresh(config.module?.rules);
    }
    return config;
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=()',
          },
        ],
      },
    ];
  },
};

export default nextConfig;
