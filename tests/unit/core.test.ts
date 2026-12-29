import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import sharp from 'sharp';
import { ERROR_CODES, PIPELINE_TYPES } from '@forge/shared';
import { resetEnvCache, validateEnv } from '@/config/env';
import { AiGateway, GeminiAIProvider, MockAIProvider } from '@/modules/ai/service';
import { compositeSurfaceSharp } from '@/server/providers/surface-composite';
import { AppError } from '@/server/security/app-error';
import { hashPassword, sha256Hex, verifyPassword } from '@/server/security/crypto';
import { detectImageMimeType, validateUploadedImage } from '@/server/security/image-validation';
import { redactValue } from '@/server/security/logger';
import {
  assertTenantStorageKey,
  resolveSafeStoragePath,
  sanitizeStorageSegment,
} from '@/server/security/safe-path';
import { LocalFsStorageProvider } from '@/server/storage';

const BASE_ENV: Record<string, string> = {
  NODE_ENV: 'development',
  MONGODB_URI: 'mongodb+srv://user:pass@cluster.example.net/forge',
  JWT_ACCESS_SECRET: 'a'.repeat(32),
  JWT_REFRESH_SECRET: 'b'.repeat(32),
  JWT_ADMIN_ACCESS_SECRET: 'c'.repeat(32),
  JWT_ADMIN_REFRESH_SECRET: 'd'.repeat(32),
};

test('env validation defaults AI_ENABLED=false, mock provider, and enforces prod rules', () => {
  const cfg = validateEnv(BASE_ENV);
  assert.equal(cfg.AI_ENABLED, false);
  assert.equal(cfg.AI_DEFAULT_PROVIDER, 'mock');
  assert.equal(cfg.STORAGE_DRIVER, 'local');

  assert.throws(
    () => validateEnv({ ...BASE_ENV, AI_ENABLED: 'true', AI_DEFAULT_PROVIDER: 'gemini' }),
    /GEMINI_API_KEY is required/,
  );
  assert.throws(
    () => validateEnv({ ...BASE_ENV, NODE_ENV: 'production', COOKIE_SECURE: 'false' }),
    /COOKIE_SECURE must be true/,
  );
  assert.throws(
    () => validateEnv({ ...BASE_ENV, JWT_ADMIN_ACCESS_SECRET: BASE_ENV.JWT_ACCESS_SECRET }),
    /must differ/,
  );

  try {
    validateEnv({ ...BASE_ENV, JWT_ACCESS_SECRET: 'super-secret-short-value' });
    assert.fail('should throw');
  } catch (err) {
    assert.ok(!(err instanceof Error ? err.message : '').includes('super-secret-short-value'));
  }
});

test('crypto, redaction, and safe path utilities enforce security invariants', async () => {
  const hash = await hashPassword('CorrectHorseBatteryStaple!');
  assert.equal(await verifyPassword('CorrectHorseBatteryStaple!', hash), true);
  assert.equal(await verifyPassword('Wrong!', hash), false);
  assert.equal(sha256Hex('forge').length, 64);

  const redacted = redactValue({
    apiKey: 'secret',
    GEMINI_KEY: 'secret-2',
    uri: 'mongodb+srv://alice:s3cr3t@cluster.example.net/db',
  }) as Record<string, unknown>;
  assert.equal(redacted.apiKey, '[REDACTED]');
  assert.equal(redacted.GEMINI_KEY, '[REDACTED]');
  assert.equal(redacted.uri, 'mongodb+srv://[REDACTED]@cluster.example.net/db');

  const root = path.resolve('/tmp/forge-root');
  assert.ok(resolveSafeStoragePath(root, 'tenantA/rooms/a.png').startsWith(root));
  assert.throws(() => resolveSafeStoragePath(root, '../escape.png'));
  assert.throws(() => sanitizeStorageSegment('a/../b'));
  assert.throws(() => assertTenantStorageKey('tenantA', 'tenantB/rooms/a.png'));
});

test('magic-byte validation accepts real image headers and blocks disguised SVG', () => {
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
  const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1]);
  const webp = Buffer.from([0x52, 0x49, 0x46, 0x46, 0x24, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
  assert.equal(detectImageMimeType(png), 'image/png');
  assert.equal(detectImageMimeType(jpg), 'image/jpeg');
  assert.equal(detectImageMimeType(webp), 'image/webp');

  const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script/></svg>');
  assert.throws(
    () => validateUploadedImage(svg, 1024 * 1024),
    (err: unknown) => err instanceof AppError && err.code === ERROR_CODES.UPLOAD_INVALID_TYPE,
  );
  assert.throws(
    () => validateUploadedImage(png, 4),
    (err: unknown) => err instanceof AppError && err.code === ERROR_CODES.UPLOAD_TOO_LARGE,
  );
});

test('AiGateway hard gate returns AI_FEATURE_DISABLED and Gemini remains disabled', async () => {
  const disabledGateway = new AiGateway([new MockAIProvider()], 'mock', false);
  assert.equal(disabledGateway.isAiEnabled(), false);
  assert.throws(
    () => disabledGateway.getProvider(),
    (err: unknown) => err instanceof AppError && err.code === ERROR_CODES.AI_FEATURE_DISABLED,
  );
  assert.throws(
    () =>
      disabledGateway.generateImage({
        prompt: 'test',
        pipelineType: PIPELINE_TYPES.FULL_REDESIGN,
        categorySlug: 'complete-interior-redesign',
        idempotencyKey: 'idem-1',
      }),
    /AI features are currently disabled/,
  );

  const gemini = new GeminiAIProvider({ enabled: false });
  await assert.rejects(
    () =>
      gemini.generateImage({
        prompt: 'test',
        pipelineType: PIPELINE_TYPES.FULL_REDESIGN,
        categorySlug: 'complete-interior-redesign',
        idempotencyKey: 'idem-2',
      }),
    (err: unknown) => err instanceof AppError && err.code === ERROR_CODES.AI_PROVIDER_DISABLED,
  );
});

test('LocalFsStorageProvider isolates tenants on put/get/delete', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'forge-next-storage-'));
  try {
    const storage = new LocalFsStorageProvider(tmpDir);
    const meta = await storage.putObject({
      tenantId: 'tenant-a',
      category: 'rooms',
      filenameHint: '../../evil.png',
      mimeType: 'image/png',
      bytes: new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    });
    assert.ok(meta.key.startsWith('tenant-a/rooms/'));
    await assert.rejects(() => storage.getObject('tenant-b', meta.key), /denied/);
    await assert.rejects(() => storage.deleteObject('tenant-b', meta.key), /denied/);
    await storage.deleteObject('tenant-a', meta.key);
    await assert.rejects(() => storage.getObject('tenant-a', meta.key), /not found/i);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test('compositeSurfaceSharp produces pixel-accurate floor and wall homography PNGs', async () => {
  // 320x240 neutral gray-beige room
  const roomBytes = await sharp({
    create: { width: 320, height: 240, channels: 3, background: { r: 210, g: 210, b: 200 } },
  })
    .png()
    .toBuffer();

  // 64x64 warm terracotta product tile
  const productBytes = await sharp({
    create: { width: 64, height: 64, channels: 3, background: { r: 160, g: 75, b: 40 } },
  })
    .png()
    .toBuffer();

  // Floor composite
  const floor = await compositeSurfaceSharp({
    roomBytes,
    productBytes,
    targetSurface: 'floor',
    repeatScale: 4,
    blendStrength: 0.9,
  });
  assert.equal(floor.mimeType, 'image/png');
  assert.equal(floor.metadata.pipeline, 'surface_composite_sharp_v1');

  const floorRaw = await sharp(floor.imageBytes).raw().toBuffer({ resolveWithObject: true });
  assert.equal(floorRaw.info.width, 320);
  assert.equal(floorRaw.info.height, 240);

  // Center floor pixel (160, 200) must shift strongly toward warm terracotta (R > B).
  const floorIdx = (200 * 320 + 160) * floorRaw.info.channels;
  assert.ok(
    floorRaw.data[floorIdx]! > floorRaw.data[floorIdx + 2]! + 50,
    `Expected floor pixel to shift warm, got R=${floorRaw.data[floorIdx]} B=${floorRaw.data[floorIdx + 2]}`,
  );

  // Ceiling pixel (160, 20) must remain untouched room color.
  const ceilIdx = (20 * 320 + 160) * floorRaw.info.channels;
  assert.ok(Math.abs(floorRaw.data[ceilIdx]! - 210) <= 2);
  assert.ok(Math.abs(floorRaw.data[ceilIdx + 2]! - 200) <= 2);

  // Wall composite shifts upper-middle pixel (160, 80) warm while leaving bottom floor untouched.
  const wall = await compositeSurfaceSharp({
    roomBytes,
    productBytes,
    targetSurface: 'wall',
    repeatScale: 3,
  });
  const wallRaw = await sharp(wall.imageBytes).raw().toBuffer({ resolveWithObject: true });
  const wallIdx = (80 * 320 + 160) * wallRaw.info.channels;
  const bottomIdx = (220 * 320 + 160) * wallRaw.info.channels;
  assert.ok(wallRaw.data[wallIdx]! > wallRaw.data[wallIdx + 2]! + 50);
  assert.ok(Math.abs(wallRaw.data[bottomIdx]! - 210) <= 2);

  // Tiny 1x1 PNG uploads must upscale cleanly instead of throwing a degenerate homography error.
  const tinyPng = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=',
    'base64',
  );
  const tinyOut = await compositeSurfaceSharp({ roomBytes: tinyPng, productBytes: tinyPng, targetSurface: 'floor' });
  assert.equal(tinyOut.mimeType, 'image/png');
  const tinyMeta = await sharp(tinyOut.imageBytes).metadata();
  assert.ok((tinyMeta.width ?? 0) >= 64 && (tinyMeta.height ?? 0) >= 64);
});

test('MockAIProvider supports deterministic success and simulated failure modes', async () => {
  const sample = { bytes: new Uint8Array([1, 2, 3]), mimeType: 'image/png' as const };
  const okGw = new AiGateway([new MockAIProvider()], 'mock', true);
  const analysis = await okGw.analyzeImage(sample);
  assert.equal(analysis.provider, 'mock');
  assert.equal(analysis.usage.mocked, true);
  const generated = await okGw.generateImage({
    prompt: 'test',
    pipelineType: PIPELINE_TYPES.OBJECT_EDIT,
    categorySlug: 'furniture',
    idempotencyKey: 'mock_ok_1',
  });
  assert.equal(generated.provider, 'mock');
  assert.equal(generated.usage.mocked, true);

  const failGw = new AiGateway([new MockAIProvider({ simulateFailure: true })], 'mock', true);
  await assert.rejects(
    () =>
      failGw.editImage({
        prompt: 'fail',
        baseImage: sample,
        pipelineType: PIPELINE_TYPES.OBJECT_EDIT,
        categorySlug: 'furniture',
        idempotencyKey: 'mock_fail_1',
      }),
    (err: unknown) => err instanceof AppError && err.code === ERROR_CODES.SERVICE_UNAVAILABLE,
  );
});

test('getClientKey ignores X-Forwarded-For unless TRUST_PROXY=true', async () => {
  const { getClientKey } = await import('@/server/security/rate-limit');
  const req = new Request('https://telosforge.in/api/v1/health/live', {
    headers: { 'x-forwarded-for': '203.0.113.9' },
  });
  const saved = { ...process.env };
  try {
    process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/forge_test';
    process.env.JWT_ACCESS_SECRET = 'a'.repeat(40);
    process.env.JWT_REFRESH_SECRET = 'b'.repeat(40);
    process.env.JWT_ADMIN_ACCESS_SECRET = 'c'.repeat(40);
    process.env.JWT_ADMIN_REFRESH_SECRET = 'd'.repeat(40);
    process.env.TRUST_PROXY = 'false';
    resetEnvCache();
    assert.equal(getClientKey(req), 'direct');

    process.env.TRUST_PROXY = 'true';
    resetEnvCache();
    assert.equal(getClientKey(req), '203.0.113.9');
  } finally {
    process.env = saved;
    resetEnvCache();
  }
});
