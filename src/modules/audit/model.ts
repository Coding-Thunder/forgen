import mongoose, { Schema, Types, type HydratedDocument, type Model } from 'mongoose';
import { AUDIT_SCOPES, type AuditScope } from '@forge/shared';

export interface IAuditLog {
  scope: AuditScope;
  tenantId: Types.ObjectId | null;
  actorUserId: Types.ObjectId | null;
  actorRole: string;
  action: string;
  resourceType: string;
  resourceId: string | null;
  metadata: Record<string, unknown>;
  ip: string | null;
  requestId: string | null;
  createdAt: Date;
}

export type AuditLogDocument = HydratedDocument<IAuditLog>;

const auditLogSchema = new Schema<IAuditLog>(
  {
    scope: { type: String, enum: Object.values(AUDIT_SCOPES), required: true, index: true },
    tenantId: { type: Schema.Types.ObjectId, default: null, index: true },
    actorUserId: { type: Schema.Types.ObjectId, default: null, index: true },
    actorRole: { type: String, required: true },
    action: { type: String, required: true, index: true },
    resourceType: { type: String, required: true },
    resourceId: { type: String, default: null },
    metadata: { type: Object, default: {} },
    ip: { type: String, default: null },
    requestId: { type: String, default: null },
  },
  { collection: 'audit_logs', timestamps: { createdAt: true, updatedAt: false } },
);
auditLogSchema.index({ tenantId: 1, createdAt: -1 });
auditLogSchema.index({ scope: 1, createdAt: -1 });

export const getAuditLogModel = (): Model<IAuditLog> =>
  (mongoose.models.AuditLog as Model<IAuditLog>) ??
  mongoose.model<IAuditLog>('AuditLog', auditLogSchema);
