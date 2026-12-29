import * as crypto from 'crypto';
import { Readable } from 'stream';
import { HttpStatus, Injectable } from '@nestjs/common';
import type { Connection } from 'mongoose';
import {
  ERROR_CODES,
  type StorageObjectMeta,
  type StorageProvider,
  type StoragePutInput,
  type StorageReadResult,
} from '@forge/shared';
import { AppError } from '../common/app.error';
import { sha256Hex } from '../common/crypto.util';
import { assertTenantStorageKey, sanitizeStorageSegment } from '../common/safe-path.util';

const MIME_TO_EXT: Record<StoragePutInput['mimeType'], string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

/**
 * MongoDB GridFS storage adapter.
 * WARNING: Check Atlas storage tier quotas before storing large volumes of room images.
 * Shared Atlas clusters (e.g., M0 = 512 MB total across all DBs) will fill rapidly.
 */
@Injectable()
export class GridFsStorageProvider implements StorageProvider {
  readonly driver = 'gridfs' as const;

  constructor(
    private readonly connection: Connection,
    private readonly bucketName: string,
  ) {}

  private getBucket() {
    if (!this.connection.db) {
      throw new AppError(
        ERROR_CODES.SERVICE_UNAVAILABLE,
        'Storage database is unavailable',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
    const { GridFSBucket } = this.connection.base.mongo;
    return new GridFSBucket(this.connection.db, { bucketName: this.bucketName });
  }

  async putObject(input: StoragePutInput): Promise<StorageObjectMeta> {
    const safeTenant = sanitizeStorageSegment(input.tenantId);
    const safeCategory = sanitizeStorageSegment(input.category);
    const ext = MIME_TO_EXT[input.mimeType];
    if (!ext) {
      throw new AppError(
        ERROR_CODES.UPLOAD_INVALID_TYPE,
        'Unsupported image MIME type',
        HttpStatus.BAD_REQUEST,
      );
    }

    const key = `${safeTenant}/${safeCategory}/${crypto.randomUUID()}.${ext}`;
    const checksumSha256 = sha256Hex(input.bytes);
    const bucket = this.getBucket();

    await new Promise<void>((resolve, reject) => {
      const upload = bucket.openUploadStream(key, {
        metadata: {
          tenantId: safeTenant,
          category: safeCategory,
          mimeType: input.mimeType,
          checksumSha256,
        },
      });
      upload.on('error', reject);
      upload.on('finish', () => resolve());
      Readable.from(Buffer.from(input.bytes)).pipe(upload);
    });

    return {
      key,
      tenantId: safeTenant,
      mimeType: input.mimeType,
      bytes: input.bytes.byteLength,
      checksumSha256,
    };
  }

  async getObject(tenantId: string, key: string): Promise<StorageReadResult> {
    assertTenantStorageKey(tenantId, key);
    const bucket = this.getBucket();
    const files = await bucket
      .find({ filename: key, 'metadata.tenantId': tenantId })
      .limit(1)
      .toArray();
    const file = files[0];
    if (!file) {
      throw new AppError(
        ERROR_CODES.STORAGE_NOT_FOUND,
        'Asset not found',
        HttpStatus.NOT_FOUND,
      );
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
        checksumSha256:
          typeof meta.checksumSha256 === 'string' ? meta.checksumSha256 : sha256Hex(buffer),
      },
      bytes: new Uint8Array(buffer),
    };
  }

  async deleteObject(tenantId: string, key: string): Promise<void> {
    assertTenantStorageKey(tenantId, key);
    const bucket = this.getBucket();
    const files = await bucket
      .find({ filename: key, 'metadata.tenantId': tenantId })
      .toArray();
    for (const file of files) {
      await bucket.delete(file._id);
    }
  }

  async checkHealth(): Promise<{ ok: boolean; driver: string; details?: string }> {
    if (this.connection.readyState !== 1) {
      return { ok: false, driver: this.driver, details: 'database_not_connected' };
    }
    return {
      ok: true,
      driver: this.driver,
      details: 'atlas_quota_review_required_for_high_volume',
    };
  }
}
