import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types, type ClientSession, type Model } from 'mongoose';
import { AUDIT_SCOPES } from '@forge/shared';
import { redactValue } from '../../common/logger.service';
import type { TenantContext } from '../../common/tenant/tenant-context';
import { AuditLog, type AuditLogDocument } from './schemas/audit-log.schema';

export interface RecordAuditInput {
  action: string;
  resourceType: string;
  resourceId?: string | null;
  metadata?: Record<string, unknown>;
  ip?: string | null;
  requestId?: string | null;
  session?: ClientSession;
}

@Injectable()
export class AuditLogsService {
  constructor(
    @InjectModel(AuditLog.name) private readonly auditModel: Model<AuditLogDocument>,
  ) {}

  async recordTenantAction(ctx: TenantContext, input: RecordAuditInput): Promise<void> {
    const safeMetadata = (redactValue(input.metadata ?? {}) ?? {}) as Record<
      string,
      unknown
    >;
    await this.auditModel.create(
      [
        {
          scope: AUDIT_SCOPES.TENANT,
          tenantId: new Types.ObjectId(ctx.tenantId),
          actorUserId: ctx.userId ? new Types.ObjectId(ctx.userId) : null,
          actorRole: ctx.roleName,
          action: input.action,
          resourceType: input.resourceType,
          resourceId: input.resourceId ?? null,
          metadata: safeMetadata,
          ip: input.ip ?? null,
          requestId: input.requestId ?? null,
        },
      ],
      { session: input.session },
    );
  }

  async recordPlatformAction(
    actorUserId: string | null,
    actorRole: string,
    input: RecordAuditInput,
  ): Promise<void> {
    const safeMetadata = (redactValue(input.metadata ?? {}) ?? {}) as Record<
      string,
      unknown
    >;
    await this.auditModel.create(
      [
        {
          scope: AUDIT_SCOPES.PLATFORM,
          tenantId: null,
          actorUserId: actorUserId ? new Types.ObjectId(actorUserId) : null,
          actorRole,
          action: input.action,
          resourceType: input.resourceType,
          resourceId: input.resourceId ?? null,
          metadata: safeMetadata,
          ip: input.ip ?? null,
          requestId: input.requestId ?? null,
        },
      ],
      { session: input.session },
    );
  }

  async listForTenant(ctx: TenantContext, limit = 50, skip = 0) {
    const boundedLimit = Math.min(Math.max(limit, 1), 100);
    const boundedSkip = Math.max(skip, 0);
    const tenantObjectId = new Types.ObjectId(ctx.tenantId);

    const [items, total] = await Promise.all([
      this.auditModel
        .find({ scope: AUDIT_SCOPES.TENANT, tenantId: tenantObjectId })
        .sort({ createdAt: -1 })
        .skip(boundedSkip)
        .limit(boundedLimit)
        .lean()
        .exec(),
      this.auditModel
        .countDocuments({ scope: AUDIT_SCOPES.TENANT, tenantId: tenantObjectId })
        .exec(),
    ]);

    return { items, total, limit: boundedLimit, skip: boundedSkip };
  }
}
