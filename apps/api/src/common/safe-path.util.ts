import * as path from 'path';
import { HttpStatus } from '@nestjs/common';
import { ERROR_CODES } from '@forge/shared';
import { AppError } from './app.error';

const SAFE_SEGMENT_RE = /^[a-zA-Z0-9._-]+$/;

export function sanitizeStorageSegment(segment: string): string {
  if (
    !segment ||
    segment === '.' ||
    segment === '..' ||
    segment.includes('/') ||
    segment.includes('\\') ||
    segment.includes('\0') ||
    !SAFE_SEGMENT_RE.test(segment)
  ) {
    throw new AppError(
      ERROR_CODES.STORAGE_INVALID_PATH,
      'Invalid storage path segment',
      HttpStatus.BAD_REQUEST,
    );
  }
  return segment;
}

export function resolveSafeStoragePath(rootDir: string, relativeKey: string): string {
  if (!relativeKey || relativeKey.includes('\0') || path.isAbsolute(relativeKey)) {
    throw new AppError(
      ERROR_CODES.STORAGE_INVALID_PATH,
      'Invalid storage key',
      HttpStatus.BAD_REQUEST,
    );
  }

  const normalizedRoot = path.resolve(rootDir);
  const candidate = path.resolve(normalizedRoot, relativeKey);
  const rootPrefix = normalizedRoot.endsWith(path.sep)
    ? normalizedRoot
    : `${normalizedRoot}${path.sep}`;

  if (!candidate.startsWith(rootPrefix)) {
    throw new AppError(
      ERROR_CODES.STORAGE_INVALID_PATH,
      'Storage path escapes allowed root',
      HttpStatus.FORBIDDEN,
    );
  }

  return candidate;
}

export function assertTenantStorageKey(tenantId: string, key: string): void {
  const safeTenant = sanitizeStorageSegment(tenantId);
  if (!key.startsWith(`${safeTenant}/`)) {
    throw new AppError(
      ERROR_CODES.TENANT_ISOLATION_VIOLATION,
      'Access to requested asset is denied',
      HttpStatus.FORBIDDEN,
    );
  }
}
