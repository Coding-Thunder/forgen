import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types, type HydratedDocument } from 'mongoose';
import {
  JOB_STATUSES,
  PIPELINE_TYPES,
  type JobStatus,
  type PipelineType,
} from '@forge/shared';

export type AiJobDocument = HydratedDocument<AiJob>;

@Schema({ collection: 'ai_jobs', timestamps: true })
export class AiJob {
  @Prop({ type: Types.ObjectId, ref: 'Tenant', required: true, index: true })
  tenantId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Room', required: true })
  roomId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Product', required: true })
  productId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Category', required: true })
  categoryId: Types.ObjectId;

  @Prop({ type: String, enum: Object.values(PIPELINE_TYPES), required: true })
  pipelineType: PipelineType;

  @Prop({
    type: String,
    enum: Object.values(JOB_STATUSES),
    default: JOB_STATUSES.PENDING,
    index: true,
  })
  status: JobStatus;

  @Prop({ required: true })
  idempotencyKey: string;

  @Prop({ type: String, default: null, index: true })
  customerSessionHash: string | null;

  @Prop({ type: Types.ObjectId, default: null })
  requestedByUserId: Types.ObjectId | null;

  @Prop({ type: String, default: 'floor' })
  targetSurface: string;

  @Prop({ default: 1, min: 0 })
  creditCost: number;

  @Prop({ type: Types.ObjectId, default: null })
  creditReserveTxId: Types.ObjectId | null;

  @Prop({ type: Types.ObjectId, default: null })
  visualizationId: Types.ObjectId | null;

  @Prop({ default: 0 })
  attempts: number;

  @Prop({ default: 3 })
  maxAttempts: number;

  @Prop({ type: String, default: null })
  lockedBy: string | null;

  @Prop({ type: Date, default: null })
  lockedAt: Date | null;

  @Prop({ type: Date, default: null, index: true })
  lockExpiresAt: Date | null;

  @Prop({ type: Date, default: () => new Date(), index: true })
  nextRunAt: Date;

  @Prop({ default: 60000 })
  timeoutMs: number;

  @Prop({ type: String, default: null })
  errorCode: string | null;

  @Prop({ type: String, default: null })
  errorMessageSafe: string | null;

  @Prop({ type: Object, default: {} })
  usage: Record<string, unknown>;

  @Prop({ type: Date, default: null })
  completedAt: Date | null;
}

export const AiJobSchema = SchemaFactory.createForClass(AiJob);
AiJobSchema.index({ tenantId: 1, idempotencyKey: 1 }, { unique: true });
AiJobSchema.index({ status: 1, nextRunAt: 1, lockExpiresAt: 1 });
AiJobSchema.index({ tenantId: 1, status: 1 });
