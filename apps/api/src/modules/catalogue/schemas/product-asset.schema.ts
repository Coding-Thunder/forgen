import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types, type HydratedDocument } from 'mongoose';
import { ASSET_KINDS, type AssetKind } from '@forge/shared';

export type ProductAssetDocument = HydratedDocument<ProductAsset>;

@Schema({ collection: 'product_assets', timestamps: true })
export class ProductAsset {
  @Prop({ type: Types.ObjectId, ref: 'Tenant', required: true, index: true })
  tenantId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Product', required: true, index: true })
  productId: Types.ObjectId;

  @Prop({
    type: String,
    enum: Object.values(ASSET_KINDS),
    default: ASSET_KINDS.HERO,
  })
  kind: AssetKind;

  @Prop({ required: true, unique: true })
  storageKey: string;

  @Prop({ required: true })
  mimeType: string;

  @Prop({ required: true })
  bytes: number;

  @Prop({ required: true })
  checksumSha256: string;

  @Prop({ type: Types.ObjectId, required: true })
  uploadedByUserId: Types.ObjectId;
}

export const ProductAssetSchema = SchemaFactory.createForClass(ProductAsset);
ProductAssetSchema.index({ tenantId: 1, productId: 1 });
