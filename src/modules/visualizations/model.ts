import mongoose, { Schema, Types, type HydratedDocument, type Model } from 'mongoose';

export interface IVisualization {
  tenantId: Types.ObjectId;
  roomId: Types.ObjectId;
  productId: Types.ObjectId;
  categoryId: Types.ObjectId;
  jobId: Types.ObjectId;
  customerSessionHash: string | null;
  resultStorageKey: string;
  mimeType: string;
  pipelineUsed: string;
  provider: string;
  model: string;
  disclaimerKey: string;
  shareTokenHash: string | null;
  shareExpiresAt: Date | null;
  metadata: Record<string, unknown>;
}

export type VisualizationDocument = HydratedDocument<IVisualization>;

const visualizationSchema = new Schema<IVisualization>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
    roomId: { type: Schema.Types.ObjectId, ref: 'Room', required: true },
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    categoryId: { type: Schema.Types.ObjectId, ref: 'Category', required: true },
    jobId: { type: Schema.Types.ObjectId, ref: 'AiJob', required: true, unique: true },
    customerSessionHash: { type: String, default: null, index: true },
    resultStorageKey: { type: String, required: true, unique: true },
    mimeType: { type: String, required: true },
    pipelineUsed: { type: String, required: true },
    provider: { type: String, required: true },
    model: { type: String, required: true },
    disclaimerKey: { type: String, default: 'common.disclaimers.aiApproximate' },
    shareTokenHash: { type: String, default: null, index: true },
    shareExpiresAt: { type: Date, default: null },
    metadata: { type: Object, default: {} },
  },
  { collection: 'visualizations', timestamps: true },
);
visualizationSchema.index({ tenantId: 1, createdAt: -1 });

export const getVisualizationModel = (): Model<IVisualization> =>
  (mongoose.models.Visualization as Model<IVisualization>) ??
  mongoose.model<IVisualization>('Visualization', visualizationSchema);
