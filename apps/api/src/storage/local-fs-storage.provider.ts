import * as crypto from 'crypto';
import * as fs from 'fs/promises';
import * as path from 'path';
import { HttpStatus, Injectable } from '@nestjs/common';
import {
  ERROR_CODES,
  type StorageObjectMeta,
  type StorageProvider,
  type StoragePutInput,
  type StorageReadResult,
} from '@forge/shared';
import { AppError } from '../common/app.error';
import { sha256Hex } from '../common/crypto.util';
import {
  assertTenantStorageKey,
  resolveSafeStoragePath,
  sanitizeStorageSegment,
} from '../common/safe-path.util';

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

@Injectable()
export class LocalFsStorageProvider implements StorageProvider {
  readonly driver = 'local' as const;

  constructor(private readonly rootDir: string) {}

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

    const objectId = crypto.randomUUID();
    const key = `${safeTenant}/${safeCategory}/${objectId}.${ext}`;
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
        throw new AppError(
          ERROR_CODES.STORAGE_NOT_FOUND,
          'Asset not found',
          HttpStatus.NOT_FOUND,
        );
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
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') {
        throw err;
      }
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
