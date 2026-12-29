import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types, type HydratedDocument } from 'mongoose';

export type VisualizationDocument = HydratedDocument<Visualization>;

@Schema({ collection: 'visualizations', timestamps: true })
export class Visualization {
  @Prop({ type: Types.ObjectId, ref: 'Tenant', required: true, index: true })
  tenantId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Room', required: true })
  roomId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Product', required: true })
  productId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Category', required: true })
  categoryId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'AiJob', required: true, unique: true })
  jobId: Types.ObjectId;

  @Prop({ type: String, default: null, index: true })
  customerSessionHash: string | null;

  @Prop({ required: true, unique: true })
  resultStorageKey: string;

  @Prop({ required: true })
  mimeType: string;

  @Prop({ required: true })
  pipelineUsed: string;

  @Prop({ required: true })
  provider: string;

  @Prop({ required: true })
  model: string;

  @Prop({ default: 'common.disclaimers.aiApproximate' })
  disclaimerKey: string;

  @Prop({ type: String, default: null, index: true })
  shareTokenHash: string | null;

  @Prop({ type: Date, default: null })
  shareExpiresAt: Date | null;

  @Prop({ type: Object, default: {} })
  metadata: Record<string, unknown>;
}

export const VisualizationSchema = SchemaFactory.createForClass(Visualization);
VisualizationSchema.index({ tenantId: 1, createdAt: -1 });
