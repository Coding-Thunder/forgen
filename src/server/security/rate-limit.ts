import { ERROR_CODES } from '@forge/shared';
import { getEnv } from '@/config/env';
import { AppError } from './app-error';

interface Bucket {
  count: number;
  resetAt: number;
}

const globalRateMap = globalThis as typeof globalThis & {
  __forgeRateLimitMap?: Map<string, Bucket>;
};

function getMap(): Map<string, Bucket> {
  if (!globalRateMap.__forgeRateLimitMap) {
    globalRateMap.__forgeRateLimitMap = new Map();
  }
  return globalRateMap.__forgeRateLimitMap;
}

/**
 * Single-instance sliding/fixed-window in-memory rate limiter.
 * NOTE: Resets on process restart and does not coordinate across multiple
 * horizontally scaled instances. Replace with a shared store when scaling.
 */
export function enforceRateLimit(key: string): void {
  const env = getEnv();
  const now = Date.now();
  const map = getMap();

  if (map.size > 10_000) {
    for (const [k, b] of map.entries()) {
      if (b.resetAt <= now) map.delete(k);
    }
  }

  const current = map.get(key);
  if (!current || current.resetAt <= now) {
    map.set(key, { count: 1, resetAt: now + env.RATE_LIMIT_TTL_MS });
    return;
  }

  current.count += 1;
  if (current.count > env.RATE_LIMIT_MAX) {
    throw new AppError(
      ERROR_CODES.RATE_LIMITED,
      'Too many requests. Please wait a moment and try again.',
      429,
    );
  }
}

export function getClientKey(request: Request): string {
  const env = getEnv();
  if (env.TRUST_PROXY) {
    const forwarded = request.headers.get('x-forwarded-for');
    if (forwarded) {
      return forwarded.split(',')[0]?.trim() || 'unknown';
    }
    const realIp = request.headers.get('x-real-ip')?.trim();
    if (realIp) return realIp;
  }
  return 'direct';
}
