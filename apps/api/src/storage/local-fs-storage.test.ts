import assert from 'node:assert/strict';
import * as fs from 'fs/promises';
import * as os from 'os';
import * as path from 'path';
import test from 'node:test';
import { LocalFsStorageProvider } from './local-fs-storage.provider';

test('LocalFsStorageProvider isolates tenants and supports put/get/delete', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'forge-storage-'));
  try {
    const storage = new LocalFsStorageProvider(tmpDir);
    const bytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);

    const meta = await storage.putObject({
      tenantId: 'tenant-a',
      category: 'rooms',
      filenameHint: '../../evil.png',
      mimeType: 'image/png',
      bytes,
    });

    assert.ok(meta.key.startsWith('tenant-a/rooms/'));
    assert.ok(!meta.key.includes('..'));
    assert.equal(meta.bytes, bytes.byteLength);

    const read = await storage.getObject('tenant-a', meta.key);
    assert.equal(read.meta.checksumSha256, meta.checksumSha256);

    await assert.rejects(
      () => storage.getObject('tenant-b', meta.key),
      /denied/,
    );
    await assert.rejects(
      () => storage.deleteObject('tenant-b', meta.key),
      /denied/,
    );

    await storage.deleteObject('tenant-a', meta.key);
    await assert.rejects(() => storage.getObject('tenant-a', meta.key), /not found/i);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});
