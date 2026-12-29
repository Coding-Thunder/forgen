import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types, type HydratedDocument } from 'mongoose';
import { AUDIT_SCOPES, type AuditScope } from '@forge/shared';

export type AuditLogDocument = HydratedDocument<AuditLog>;

@Schema({
  collection: 'audit_logs',
  timestamps: { createdAt: true, updatedAt: false },
})
export class AuditLog {
  @Prop({ type: String, enum: Object.values(AUDIT_SCOPES), required: true, index: true })
  scope: AuditScope;

  @Prop({ type: Types.ObjectId, default: null, index: true })
  tenantId: Types.ObjectId | null;

  @Prop({ type: Types.ObjectId, default: null, index: true })
  actorUserId: Types.ObjectId | null;

  @Prop({ required: true })
  actorRole: string;

  @Prop({ required: true, index: true })
  action: string;

  @Prop({ required: true })
  resourceType: string;

  @Prop({ type: String, default: null })
  resourceId: string | null;

  @Prop({ type: Object, default: {} })
  metadata: Record<string, unknown>;

  @Prop({ type: String, default: null })
  ip: string | null;

  @Prop({ type: String, default: null })
  requestId: string | null;

  createdAt: Date;
}

export const AuditLogSchema = SchemaFactory.createForClass(AuditLog);
AuditLogSchema.index({ tenantId: 1, createdAt: -1 });
AuditLogSchema.index({ scope: 1, createdAt: -1 });
