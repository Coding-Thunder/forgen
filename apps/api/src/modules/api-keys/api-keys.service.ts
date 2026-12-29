import { HttpStatus, Injectable } from '@nestjs/common';
import { Types } from 'mongoose';
import {
  ERROR_CODES,
  TENANT_PERMISSIONS,
  type TenantPermission,
} from '@forge/shared';
import { AppError } from '../../common/app.error';
import { generateOpaqueToken, sha256Hex } from '../../common/crypto.util';
import type { TenantContext } from '../../common/tenant/tenant-context';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import type { CreateApiKeyDto } from '../tenancy/dto/tenancy.dto';
import { ApiKeysRepository } from './api-keys.repository';

const ALLOWED_PERMISSION_SET = new Set<string>(TENANT_PERMISSIONS);

@Injectable()
export class ApiKeysService {
  constructor(
    private readonly apiKeysRepo: ApiKeysRepository,
    private readonly auditLogs: AuditLogsService,
  ) {}

  async createKey(ctx: TenantContext, dto: CreateApiKeyDto, requestId?: string) {
    if (!ctx.userId) {
      throw new AppError(
        ERROR_CODES.FORBIDDEN,
        'User session is required to create API keys',
        HttpStatus.FORBIDDEN,
      );
    }

    const validScopes = dto.scopes.filter((s) => ALLOWED_PERMISSION_SET.has(s));
    if (validScopes.length === 0 || validScopes.length !== dto.scopes.length) {
      throw new AppError(
        ERROR_CODES.VALIDATION_ERROR,
        'One or more API key scopes are invalid',
        HttpStatus.BAD_REQUEST,
      );
    }

    const rawSecret = generateOpaqueToken(32);
    const keyPrefix = `fg_${rawSecret.slice(0, 8)}`;
    const plaintextKey = `${keyPrefix}.${rawSecret}`;
    const keyHash = sha256Hex(plaintextKey);

    const created = await this.apiKeysRepo.create(ctx, {
      name: dto.name.trim(),
      keyPrefix,
      keyHash,
      scopes: validScopes,
      lastUsedAt: null,
      expiresAt: null,
      revokedAt: null,
      createdByUserId: new Types.ObjectId(ctx.userId),
    });

    await this.auditLogs.recordTenantAction(ctx, {
      action: 'api_key.created',
      resourceType: 'api_key',
      resourceId: created._id.toString(),
      metadata: { keyPrefix, scopes: validScopes },
      requestId,
    });

    return {
      id: created._id.toString(),
      name: created.name,
      keyPrefix: created.keyPrefix,
      scopes: created.scopes,
      // Returned once at creation time only — never retrievable again.
      key: plaintextKey,
    };
  }

  async listKeys(ctx: TenantContext) {
    const keys = await this.apiKeysRepo.findMany(ctx, {}, { sort: { createdAt: -1 } });
    return keys.map((k) => ({
      id: k._id.toString(),
      name: k.name,
      keyPrefix: k.keyPrefix,
      scopes: k.scopes,
      lastUsedAt: k.lastUsedAt,
      expiresAt: k.expiresAt,
      revokedAt: k.revokedAt,
    }));
  }

  async revokeKey(ctx: TenantContext, keyId: string, requestId?: string) {
    const updated = await this.apiKeysRepo.updateById(ctx, keyId, {
      $set: { revokedAt: new Date() },
    });
    if (!updated) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'API key not found', HttpStatus.NOT_FOUND);
    }

    await this.auditLogs.recordTenantAction(ctx, {
      action: 'api_key.revoked',
      resourceType: 'api_key',
      resourceId: keyId,
      metadata: { keyPrefix: updated.keyPrefix },
      requestId,
    });

    return { revoked: true, id: keyId };
  }

  async resolveContextByKey(rawKey: string): Promise<TenantContext | null> {
    if (!rawKey || !rawKey.startsWith('fg_')) {
      return null;
    }
    const keyHash = sha256Hex(rawKey);
    const record = await this.apiKeysRepo.findActiveByHash(keyHash);
    if (!record) {
      return null;
    }
    if (record.expiresAt && record.expiresAt.getTime() < Date.now()) {
      return null;
    }

    return {
      tenantId: record.tenantId.toString(),
      userId: null,
      membershipId: null,
      roleId: null,
      roleName: 'api_key',
      permissions: new Set(record.scopes as TenantPermission[]),
      authSource: 'api_key',
      apiKeyId: record._id.toString(),
    };
  }
}
