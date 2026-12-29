import assert from 'node:assert/strict';
import * as path from 'path';
import test from 'node:test';
import { hashPassword, sha256Hex, verifyPassword } from './crypto.util';
import { redactValue } from './logger.service';
import {
  assertTenantStorageKey,
  resolveSafeStoragePath,
  sanitizeStorageSegment,
} from './safe-path.util';

test('redacts sensitive keys and MongoDB URI credentials', () => {
  const redacted = redactValue({
    apiKey: 'secret-1',
    GEMINI_API_KEY: 'secret-2',
    nested: {
      password: 'pw',
      uri: 'mongodb+srv://alice:s3cr3t@cluster.example.net/db',
    },
    safe: 'hello',
  }) as Record<string, unknown>;

  assert.equal(redacted.apiKey, '[REDACTED]');
  assert.equal(redacted.GEMINI_API_KEY, '[REDACTED]');
  const nested = redacted.nested as Record<string, unknown>;
  assert.equal(nested.password, '[REDACTED]');
  assert.equal(nested.uri, 'mongodb+srv://[REDACTED]@cluster.example.net/db');
  assert.equal(redacted.safe, 'hello');
});

test('hashes and verifies passwords with scrypt and timing-safe check', async () => {
  const hash = await hashPassword('CorrectHorseBatteryStaple!');
  assert.ok(hash.startsWith('scrypt$'));
  assert.equal(await verifyPassword('CorrectHorseBatteryStaple!', hash), true);
  assert.equal(await verifyPassword('WrongPassword!', hash), false);
  assert.equal(await verifyPassword('CorrectHorseBatteryStaple!', 'invalid'), false);
});

test('sha256Hex returns deterministic 64-char hex digest', () => {
  const digest = sha256Hex('forge');
  assert.equal(digest.length, 64);
  assert.equal(digest, sha256Hex('forge'));
});

test('blocks path traversal and cross-tenant storage keys', () => {
  const root = path.resolve('/tmp/forge-storage-test');
  const valid = resolveSafeStoragePath(root, 'tenantA/rooms/photo.png');
  assert.ok(valid.startsWith(root));

  assert.throws(() => resolveSafeStoragePath(root, '../escape.png'));
  assert.throws(() => resolveSafeStoragePath(root, '/etc/passwd'));
  assert.throws(() => sanitizeStorageSegment('tenant/../other'));
  assert.doesNotThrow(() => assertTenantStorageKey('tenantA', 'tenantA/rooms/photo.png'));
  assert.throws(() => assertTenantStorageKey('tenantA', 'tenantB/rooms/photo.png'));
});
