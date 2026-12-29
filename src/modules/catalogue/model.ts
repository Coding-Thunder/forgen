import mongoose, { Schema, Types, type HydratedDocument, type Model } from 'mongoose';
import { PIPELINE_TYPES, type PipelineType } from '@forge/shared';

export interface ICategory {
  tenantId: Types.ObjectId | null;
  slug: string;
  name: string;
  pipelineType: PipelineType;
  attributeSchema: Record<string, unknown>;
  sortOrder: number;
  active: boolean;
}

export type CategoryDocument = HydratedDocument<ICategory>;

const categorySchema = new Schema<ICategory>(
  {
    tenantId: { type: Schema.Types.ObjectId, default: null, index: true },
    slug: { type: String, required: true, trim: true, lowercase: true },
    name: { type: String, required: true, trim: true },
    pipelineType: {
      type: String,
      enum: Object.values(PIPELINE_TYPES),
      default: PIPELINE_TYPES.SURFACE_COMPOSITE,
    },
    attributeSchema: { type: Object, default: {} },
    sortOrder: { type: Number, default: 100 },
    active: { type: Boolean, default: true, index: true },
  },
  { collection: 'categories', timestamps: true },
);
categorySchema.index({ tenantId: 1, slug: 1 }, { unique: true });

export const getCategoryModel = (): Model<ICategory> =>
  (mongoose.models.Category as Model<ICategory>) ??
  mongoose.model<ICategory>('Category', categorySchema);
