import mongoose, { Schema, Types, type HydratedDocument, type Model } from 'mongoose';
import {
  JOB_STATUSES,
  PIPELINE_TYPES,
  type JobStatus,
  type PipelineType,
} from '@forge/shared';

export interface IAiJob {
  tenantId: Types.ObjectId;
  roomId: Types.ObjectId;
  productId: Types.ObjectId;
  categoryId: Types.ObjectId;
  pipelineType: PipelineType;
  status: JobStatus;
  idempotencyKey: string;
  customerSessionHash: string | null;
  requestedByUserId: Types.ObjectId | null;
  targetSurface: string;
  creditCost: number;
  creditReserveTxId: Types.ObjectId | null;
  visualizationId: Types.ObjectId | null;
  attempts: number;
  maxAttempts: number;
  lockedBy: string | null;
  lockedAt: Date | null;
  lockExpiresAt: Date | null;
  nextRunAt: Date;
  timeoutMs: number;
  errorCode: string | null;
  errorMessageSafe: string | null;
  usage: Record<string, unknown>;
  completedAt: Date | null;
}

export type AiJobDocument = HydratedDocument<IAiJob>;

const aiJobSchema = new Schema<IAiJob>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
    roomId: { type: Schema.Types.ObjectId, ref: 'Room', required: true },
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    categoryId: { type: Schema.Types.ObjectId, ref: 'Category', required: true },
    pipelineType: { type: String, enum: Object.values(PIPELINE_TYPES), required: true },
    status: {
      type: String,
      enum: Object.values(JOB_STATUSES),
      default: JOB_STATUSES.PENDING,
      index: true,
    },
    idempotencyKey: { type: String, required: true },
    customerSessionHash: { type: String, default: null, index: true },
    requestedByUserId: { type: Schema.Types.ObjectId, default: null },
    targetSurface: { type: String, default: 'floor' },
    creditCost: { type: Number, default: 1, min: 0 },
    creditReserveTxId: { type: Schema.Types.ObjectId, default: null },
    visualizationId: { type: Schema.Types.ObjectId, default: null },
    attempts: { type: Number, default: 0 },
    maxAttempts: { type: Number, default: 3 },
    lockedBy: { type: String, default: null },
    lockedAt: { type: Date, default: null },
    lockExpiresAt: { type: Date, default: null, index: true },
    nextRunAt: { type: Date, default: () => new Date(), index: true },
    timeoutMs: { type: Number, default: 60000 },
    errorCode: { type: String, default: null },
    errorMessageSafe: { type: String, default: null },
    usage: { type: Object, default: {} },
    completedAt: { type: Date, default: null },
  },
  { collection: 'ai_jobs', timestamps: true },
);
aiJobSchema.index({ tenantId: 1, idempotencyKey: 1 }, { unique: true });
aiJobSchema.index({ status: 1, nextRunAt: 1, lockExpiresAt: 1 });
aiJobSchema.index({ tenantId: 1, status: 1 });

export const getAiJobModel = (): Model<IAiJob> =>
  (mongoose.models.AiJob as Model<IAiJob>) ?? mongoose.model<IAiJob>('AiJob', aiJobSchema);
