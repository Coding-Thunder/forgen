import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types, type HydratedDocument } from 'mongoose';
import { PIPELINE_TYPES, type PipelineType } from '@forge/shared';

export type CategoryDocument = HydratedDocument<Category>;

@Schema({ collection: 'categories', timestamps: true })
export class Category {
  /** null = global platform category available to all tenants */
  @Prop({ type: Types.ObjectId, default: null, index: true })
  tenantId: Types.ObjectId | null;

  @Prop({ required: true, trim: true, lowercase: true })
  slug: string;

  @Prop({ required: true, trim: true })
  name: string;

  @Prop({
    type: String,
    enum: Object.values(PIPELINE_TYPES),
    default: PIPELINE_TYPES.SURFACE_COMPOSITE,
  })
  pipelineType: PipelineType;

  @Prop({ type: Object, default: {} })
  attributeSchema: Record<string, unknown>;

  @Prop({ default: 100 })
  sortOrder: number;

  @Prop({ default: true, index: true })
  active: boolean;
}

export const CategorySchema = SchemaFactory.createForClass(Category);
CategorySchema.index({ tenantId: 1, slug: 1 }, { unique: true });
