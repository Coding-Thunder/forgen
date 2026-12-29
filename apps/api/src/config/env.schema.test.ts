import assert from 'node:assert/strict';
import test from 'node:test';
import { validateEnv } from './env.schema';

const BASE_ENV: Record<string, string> = {
  NODE_ENV: 'development',
  MONGODB_URI: 'mongodb+srv://user:pass@cluster.example.net/forge',
  JWT_ACCESS_SECRET: 'a'.repeat(32),
  JWT_REFRESH_SECRET: 'b'.repeat(32),
  JWT_ADMIN_ACCESS_SECRET: 'c'.repeat(32),
  JWT_ADMIN_REFRESH_SECRET: 'd'.repeat(32),
};

test('defaults AI_ENABLED=false and AI provider to mock without GEMINI_API_KEY', () => {
  const cfg = validateEnv(BASE_ENV);
  assert.equal(cfg.AI_ENABLED, false);
  assert.equal(cfg.AI_DEFAULT_PROVIDER, 'mock');
  assert.equal(cfg.GEMINI_API_KEY, undefined);
  assert.equal(cfg.STORAGE_DRIVER, 'local');
  assert.equal(cfg.IMAGE_PROCESSOR_URL, 'http://127.0.0.1:8001');
});

test('fails safely when AI_DEFAULT_PROVIDER=gemini without GEMINI_API_KEY', () => {
  assert.throws(
    () => validateEnv({ ...BASE_ENV, AI_DEFAULT_PROVIDER: 'gemini' }),
    /GEMINI_API_KEY is required/,
  );
});

test('rejects non-loopback IMAGE_PROCESSOR_URL', () => {
  assert.throws(
    () => validateEnv({ ...BASE_ENV, IMAGE_PROCESSOR_URL: 'https://public.example.com:8001' }),
    /loopback host/,
  );
});

test('rejects reused tenant and admin JWT secrets', () => {
  assert.throws(
    () =>
      validateEnv({
        ...BASE_ENV,
        JWT_ADMIN_ACCESS_SECRET: BASE_ENV.JWT_ACCESS_SECRET,
      }),
    /JWT_ADMIN_ACCESS_SECRET must differ/,
  );
});

test('requires COOKIE_SECURE=true in production', () => {
  assert.throws(
    () => validateEnv({ ...BASE_ENV, NODE_ENV: 'production', COOKIE_SECURE: 'false' }),
    /COOKIE_SECURE must be true in production/,
  );
});

test('never echoes secret values in validation errors', () => {
  const fakeSecret = 'super-sensitive-short-secret';
  try {
    validateEnv({ ...BASE_ENV, JWT_ACCESS_SECRET: fakeSecret });
    assert.fail('Expected validateEnv to throw');
  } catch (err) {
    const message = err instanceof Error ? err.message : '';
    assert.ok(!message.includes(fakeSecret), 'Error leaked secret value');
  }
});
