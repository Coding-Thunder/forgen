import { Types } from 'mongoose';
import { ERROR_CODES, TENANT_PERMISSIONS, type TenantPermission } from '@forge/shared';
import { recordTenantAction } from '@/modules/audit/service';
import { connectMongo } from '@/server/database/mongo';
import {
  BaseTenantScopedRepository,
  type TenantContext,
} from '@/server/repositories/base';
import { AppError } from '@/server/security/app-error';
import { generateOpaqueToken, sha256Hex } from '@/server/security/crypto';
import { getApiKeyModel, type IApiKey } from './model';

const ALLOWED_PERMISSION_SET = new Set<string>(TENANT_PERMISSIONS);
const apiKeysRepo = new BaseTenantScopedRepository<IApiKey>(getApiKeyModel);

export async function createApiKey(
  ctx: TenantContext,
  input: { name: string; scopes: string[] },
  requestId?: string,
) {
  await connectMongo();
  if (!ctx.userId) {
    throw new AppError(ERROR_CODES.FORBIDDEN, 'User session is required to create API keys', 403);
  }
  const validScopes = input.scopes.filter((s) => ALLOWED_PERMISSION_SET.has(s));
  if (validScopes.length === 0 || validScopes.length !== input.scopes.length) {
    throw new AppError(ERROR_CODES.VALIDATION_ERROR, 'One or more API key scopes are invalid', 400);
  }
  const rawSecret = generateOpaqueToken(32);
  const keyPrefix = `fg_${rawSecret.slice(0, 8)}`;
  const plaintextKey = `${keyPrefix}.${rawSecret}`;

  const created = await apiKeysRepo.create(ctx, {
    name: input.name.trim(),
    keyPrefix,
    keyHash: sha256Hex(plaintextKey),
    scopes: validScopes,
    lastUsedAt: null,
    expiresAt: null,
    revokedAt: null,
    createdByUserId: new Types.ObjectId(ctx.userId),
  });

  await recordTenantAction(ctx, {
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
    key: plaintextKey,
  };
}

export async function listApiKeys(ctx: TenantContext) {
  await connectMongo();
  const keys = await apiKeysRepo.findMany(ctx, {}, { sort: { createdAt: -1 } });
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

export async function revokeApiKey(ctx: TenantContext, keyId: string, requestId?: string) {
  await connectMongo();
  const updated = await apiKeysRepo.updateById(ctx, keyId, { $set: { revokedAt: new Date() } });
  if (!updated) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 'API key not found', 404);
  }
  await recordTenantAction(ctx, {
    action: 'api_key.revoked',
    resourceType: 'api_key',
    resourceId: keyId,
    metadata: { keyPrefix: updated.keyPrefix },
    requestId,
  });
  return { revoked: true, id: keyId };
}

export async function resolveContextByApiKey(rawKey: string): Promise<TenantContext | null> {
  if (!rawKey || !rawKey.startsWith('fg_')) return null;
  await connectMongo();
  const record = await getApiKeyModel()
    .findOne({ keyHash: sha256Hex(rawKey), revokedAt: null })
    .exec();
  if (!record) return null;
  if (record.expiresAt && record.expiresAt.getTime() < Date.now()) return null;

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
