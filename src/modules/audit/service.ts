import { Types, type ClientSession } from 'mongoose';
import { AUDIT_SCOPES } from '@forge/shared';
import { connectMongo } from '@/server/database/mongo';
import type { TenantContext } from '@/server/repositories/base';
import { redactValue } from '@/server/security/logger';
import { getAuditLogModel } from './model';

export interface RecordAuditInput {
  action: string;
  resourceType: string;
  resourceId?: string | null;
  metadata?: Record<string, unknown>;
  ip?: string | null;
  requestId?: string | null;
  session?: ClientSession;
}

export async function recordTenantAction(ctx: TenantContext, input: RecordAuditInput): Promise<void> {
  await connectMongo();
  await getAuditLogModel().create(
    [
      {
        scope: AUDIT_SCOPES.TENANT,
        tenantId: new Types.ObjectId(ctx.tenantId),
        actorUserId: ctx.userId ? new Types.ObjectId(ctx.userId) : null,
        actorRole: ctx.roleName,
        action: input.action,
        resourceType: input.resourceType,
        resourceId: input.resourceId ?? null,
        metadata: (redactValue(input.metadata ?? {}) ?? {}) as Record<string, unknown>,
        ip: input.ip ?? null,
        requestId: input.requestId ?? null,
      },
    ],
    { session: input.session },
  );
}

export async function recordPlatformAction(
  actorUserId: string | null,
  actorRole: string,
  input: RecordAuditInput,
): Promise<void> {
  await connectMongo();
  await getAuditLogModel().create(
    [
      {
        scope: AUDIT_SCOPES.PLATFORM,
        tenantId: null,
        actorUserId: actorUserId ? new Types.ObjectId(actorUserId) : null,
        actorRole,
        action: input.action,
        resourceType: input.resourceType,
        resourceId: input.resourceId ?? null,
        metadata: (redactValue(input.metadata ?? {}) ?? {}) as Record<string, unknown>,
        ip: input.ip ?? null,
        requestId: input.requestId ?? null,
      },
    ],
    { session: input.session },
  );
}

export async function listTenantAuditLogs(ctx: TenantContext, limit = 50, skip = 0) {
  await connectMongo();
  const boundedLimit = Math.min(Math.max(limit, 1), 100);
  const boundedSkip = Math.max(skip, 0);
  const tenantObjectId = new Types.ObjectId(ctx.tenantId);

  const [items, total] = await Promise.all([
    getAuditLogModel()
      .find({ scope: AUDIT_SCOPES.TENANT, tenantId: tenantObjectId })
      .sort({ createdAt: -1 })
      .skip(boundedSkip)
      .limit(boundedLimit)
      .lean()
      .exec(),
    getAuditLogModel()
      .countDocuments({ scope: AUDIT_SCOPES.TENANT, tenantId: tenantObjectId })
      .exec(),
  ]);

  return { items, total, limit: boundedLimit, skip: boundedSkip };
}
