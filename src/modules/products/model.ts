import mongoose, { Schema, Types, type HydratedDocument, type Model } from 'mongoose';
import {
  ASSET_KINDS,
  PRODUCT_STATUSES,
  type AssetKind,
  type ProductStatus,
} from '@forge/shared';

export interface IProduct {
  tenantId: Types.ObjectId;
  categoryId: Types.ObjectId;
  sku: string;
  name: string;
  description: string;
  attributes: Record<string, unknown>;
  primaryAssetId: Types.ObjectId | null;
  status: ProductStatus;
  tags: string[];
}

export type ProductDocument = HydratedDocument<IProduct>;

const productSchema = new Schema<IProduct>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
    categoryId: { type: Schema.Types.ObjectId, ref: 'Category', required: true, index: true },
    sku: { type: String, required: true, trim: true, uppercase: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    attributes: { type: Object, default: {} },
    primaryAssetId: { type: Schema.Types.ObjectId, default: null },
    status: {
      type: String,
      enum: Object.values(PRODUCT_STATUSES),
      default: PRODUCT_STATUSES.DRAFT,
      index: true,
    },
    tags: { type: [String], default: [] },
  },
  { collection: 'products', timestamps: true },
);
productSchema.index({ tenantId: 1, sku: 1 }, { unique: true });
productSchema.index({ tenantId: 1, status: 1, categoryId: 1, createdAt: -1 });

export const getProductModel = (): Model<IProduct> =>
  (mongoose.models.Product as Model<IProduct>) ??
  mongoose.model<IProduct>('Product', productSchema);

export interface IProductAsset {
  tenantId: Types.ObjectId;
  productId: Types.ObjectId;
  kind: AssetKind;
  storageKey: string;
  mimeType: string;
  bytes: number;
  checksumSha256: string;
  uploadedByUserId: Types.ObjectId;
}

export type ProductAssetDocument = HydratedDocument<IProductAsset>;

const productAssetSchema = new Schema<IProductAsset>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
    kind: { type: String, enum: Object.values(ASSET_KINDS), default: ASSET_KINDS.HERO },
    storageKey: { type: String, required: true, unique: true },
    mimeType: { type: String, required: true },
    bytes: { type: Number, required: true },
    checksumSha256: { type: String, required: true },
    uploadedByUserId: { type: Schema.Types.ObjectId, required: true },
  },
  { collection: 'product_assets', timestamps: true },
);
productAssetSchema.index({ tenantId: 1, productId: 1 });

export const getProductAssetModel = (): Model<IProductAsset> =>
  (mongoose.models.ProductAsset as Model<IProductAsset>) ??
  mongoose.model<IProductAsset>('ProductAsset', productAssetSchema);
