import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import {
  ERROR_CODES,
  type StorageObjectMeta,
  type StorageProvider,
  type StoragePutInput,
  type StorageReadResult,
} from '@forge/shared';
import { getEnv } from '@/config/env';
import { connectMongo } from '@/server/database/mongo';
import { AppError } from '@/server/security/app-error';
import { sha256Hex } from '@/server/security/crypto';
import {
  assertTenantStorageKey,
  resolveSafeStoragePath,
  sanitizeStorageSegment,
} from '@/server/security/safe-path';

const MIME_TO_EXT: Record<StoragePutInput['mimeType'], string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

const EXT_TO_MIME: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

export class LocalFsStorageProvider implements StorageProvider {
  readonly driver = 'local' as const;

  constructor(private readonly rootDir: string) {}

  async putObject(input: StoragePutInput): Promise<StorageObjectMeta> {
    const safeTenant = sanitizeStorageSegment(input.tenantId);
    const safeCategory = sanitizeStorageSegment(input.category);
    const ext = MIME_TO_EXT[input.mimeType];
    if (!ext) {
      throw new AppError(ERROR_CODES.UPLOAD_INVALID_TYPE, 'Unsupported image MIME type', 400);
    }

    const key = `${safeTenant}/${safeCategory}/${crypto.randomUUID()}.${ext}`;
    const targetPath = resolveSafeStoragePath(this.rootDir, key);
    await fs.mkdir(path.dirname(targetPath), { recursive: true });
    await fs.writeFile(targetPath, input.bytes, { flag: 'wx' });

    return {
      key,
      tenantId: safeTenant,
      mimeType: input.mimeType,
      bytes: input.bytes.byteLength,
      checksumSha256: sha256Hex(input.bytes),
    };
  }

  async getObject(tenantId: string, key: string): Promise<StorageReadResult> {
    assertTenantStorageKey(tenantId, key);
    const targetPath = resolveSafeStoragePath(this.rootDir, key);
    try {
      const data = await fs.readFile(targetPath);
      const ext = path.extname(targetPath).toLowerCase();
      return {
        meta: {
          key,
          tenantId,
          mimeType: EXT_TO_MIME[ext] ?? 'application/octet-stream',
          bytes: data.byteLength,
          checksumSha256: sha256Hex(data),
        },
        bytes: new Uint8Array(data),
      };
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
        throw new AppError(ERROR_CODES.STORAGE_NOT_FOUND, 'Asset not found', 404);
      }
      throw err;
    }
  }

  async deleteObject(tenantId: string, key: string): Promise<void> {
    assertTenantStorageKey(tenantId, key);
    const targetPath = resolveSafeStoragePath(this.rootDir, key);
    try {
      await fs.unlink(targetPath);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
    }
  }

  async checkHealth(): Promise<{ ok: boolean; driver: string; details?: string }> {
    try {
      const normalizedRoot = path.resolve(this.rootDir);
      await fs.mkdir(normalizedRoot, { recursive: true });
      await fs.access(normalizedRoot, fs.constants.R_OK | fs.constants.W_OK);
      return { ok: true, driver: this.driver };
    } catch {
      return { ok: false, driver: this.driver, details: 'root_not_writable' };
    }
  }
}

export class GridFsStorageProvider implements StorageProvider {
  readonly driver = 'gridfs' as const;

  constructor(private readonly bucketName: string) {}

  private async getBucket() {
    const conn = await connectMongo();
    if (!conn.db) {
      throw new AppError(ERROR_CODES.SERVICE_UNAVAILABLE, 'Storage database unavailable', 503);
    }
    const { GridFSBucket } = conn.base.mongo;
    return new GridFSBucket(conn.db, { bucketName: this.bucketName });
  }

  async putObject(input: StoragePutInput): Promise<StorageObjectMeta> {
    const safeTenant = sanitizeStorageSegment(input.tenantId);
    const safeCategory = sanitizeStorageSegment(input.category);
    const ext = MIME_TO_EXT[input.mimeType];
    if (!ext) {
      throw new AppError(ERROR_CODES.UPLOAD_INVALID_TYPE, 'Unsupported image MIME type', 400);
    }

    const key = `${safeTenant}/${safeCategory}/${crypto.randomUUID()}.${ext}`;
    const checksumSha256 = sha256Hex(input.bytes);
    const bucket = await this.getBucket();

    await new Promise<void>((resolve, reject) => {
      const upload = bucket.openUploadStream(key, {
        metadata: { tenantId: safeTenant, category: safeCategory, mimeType: input.mimeType, checksumSha256 },
      });
      upload.on('error', reject);
      upload.on('finish', () => resolve());
      Readable.from(Buffer.from(input.bytes)).pipe(upload);
    });

    return { key, tenantId: safeTenant, mimeType: input.mimeType, bytes: input.bytes.byteLength, checksumSha256 };
  }

  async getObject(tenantId: string, key: string): Promise<StorageReadResult> {
    assertTenantStorageKey(tenantId, key);
    const bucket = await this.getBucket();
    const files = await bucket.find({ filename: key, 'metadata.tenantId': tenantId }).limit(1).toArray();
    const file = files[0];
    if (!file) {
      throw new AppError(ERROR_CODES.STORAGE_NOT_FOUND, 'Asset not found', 404);
    }

    const chunks: Buffer[] = [];
    await new Promise<void>((resolve, reject) => {
      const stream = bucket.openDownloadStream(file._id);
      stream.on('data', (chunk: Buffer) => chunks.push(chunk));
      stream.on('error', reject);
      stream.on('end', () => resolve());
    });

    const buffer = Buffer.concat(chunks);
    const meta = (file.metadata ?? {}) as Record<string, unknown>;
    return {
      meta: {
        key,
        tenantId,
        mimeType: typeof meta.mimeType === 'string' ? meta.mimeType : 'application/octet-stream',
        bytes: buffer.byteLength,
        checksumSha256: typeof meta.checksumSha256 === 'string' ? meta.checksumSha256 : sha256Hex(buffer),
      },
      bytes: new Uint8Array(buffer),
    };
  }

  async deleteObject(tenantId: string, key: string): Promise<void> {
    assertTenantStorageKey(tenantId, key);
    const bucket = await this.getBucket();
    const files = await bucket.find({ filename: key, 'metadata.tenantId': tenantId }).toArray();
    for (const file of files) {
      await bucket.delete(file._id);
    }
  }

  async checkHealth(): Promise<{ ok: boolean; driver: string; details?: string }> {
    try {
      await this.getBucket();
      return { ok: true, driver: this.driver, details: 'atlas_quota_review_required_for_high_volume' };
    } catch {
      return { ok: false, driver: this.driver, details: 'database_not_connected' };
    }
  }
}

export function getStorageProvider(): StorageProvider {
  const env = getEnv();
  if (env.STORAGE_DRIVER === 'gridfs') {
    return new GridFsStorageProvider(env.STORAGE_GRIDFS_BUCKET);
  }
  return new LocalFsStorageProvider(env.STORAGE_LOCAL_ROOT);
}
