import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types, type HydratedDocument } from 'mongoose';
import { PRODUCT_STATUSES, type ProductStatus } from '@forge/shared';

export type ProductDocument = HydratedDocument<Product>;

@Schema({ collection: 'products', timestamps: true })
export class Product {
  @Prop({ type: Types.ObjectId, ref: 'Tenant', required: true, index: true })
  tenantId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Category', required: true, index: true })
  categoryId: Types.ObjectId;

  @Prop({ required: true, trim: true, uppercase: true })
  sku: string;

  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ type: String, default: '' })
  description: string;

  /** Category-extensible specifications (dimensions, finish, colorHex, repeatScale, etc.). */
  @Prop({ type: Object, default: {} })
  attributes: Record<string, unknown>;

  @Prop({ type: Types.ObjectId, default: null })
  primaryAssetId: Types.ObjectId | null;

  @Prop({
    type: String,
    enum: Object.values(PRODUCT_STATUSES),
    default: PRODUCT_STATUSES.DRAFT,
    index: true,
  })
  status: ProductStatus;

  @Prop({ type: [String], default: [] })
  tags: string[];
}

export const ProductSchema = SchemaFactory.createForClass(Product);
ProductSchema.index({ tenantId: 1, sku: 1 }, { unique: true });
ProductSchema.index({ tenantId: 1, status: 1, categoryId: 1, createdAt: -1 });
