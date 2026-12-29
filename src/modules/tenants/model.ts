import mongoose, { Schema, Types, type HydratedDocument, type Model } from 'mongoose';
import {
  INITIAL_CATEGORY_SLUGS,
  TENANT_STATUSES,
  type TenantStatus,
} from '@forge/shared';

export interface ITenant {
  slug: string;
  name: string;
  status: TenantStatus;
  branding: {
    logoKey: string | null;
    primaryColor: string;
    accentColor: string;
  };
  settings: {
    concurrencyLimit: number;
    maxUploadBytes: number;
    enabledCategories: string[];
    defaultLocale: string;
  };
  createdByUserId: Types.ObjectId;
}

export type TenantDocument = HydratedDocument<ITenant>;

const tenantSchema = new Schema<ITenant>(
  {
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    status: {
      type: String,
      enum: Object.values(TENANT_STATUSES),
      default: TENANT_STATUSES.TRIAL,
      index: true,
    },
    branding: {
      logoKey: { type: String, default: null },
      primaryColor: { type: String, default: '#1E293B' },
      accentColor: { type: String, default: '#D97706' },
    },
    settings: {
      concurrencyLimit: { type: Number, default: 2 },
      maxUploadBytes: { type: Number, default: 10485760 },
      enabledCategories: { type: [String], default: [...INITIAL_CATEGORY_SLUGS] },
      defaultLocale: { type: String, default: 'en' },
    },
    createdByUserId: { type: Schema.Types.ObjectId, required: true, index: true },
  },
  { collection: 'tenants', timestamps: true },
);

export const getTenantModel = (): Model<ITenant> =>
  (mongoose.models.Tenant as Model<ITenant>) ??
  mongoose.model<ITenant>('Tenant', tenantSchema);
