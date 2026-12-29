import mongoose, { Schema, Types, type HydratedDocument, type Model } from 'mongoose';

export interface IPlan {
  code: string;
  name: string;
  monthlyCredits: number;
  maxUsers: number;
  maxProducts: number;
  maxConcurrentJobs: number;
  priceCents: number;
  currency: string;
  active: boolean;
}

export type PlanDocument = HydratedDocument<IPlan>;

const planSchema = new Schema<IPlan>(
  {
    code: { type: String, required: true, unique: true, lowercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    monthlyCredits: { type: Number, required: true, min: 0 },
    maxUsers: { type: Number, required: true, min: 1 },
    maxProducts: { type: Number, required: true, min: 1 },
    maxConcurrentJobs: { type: Number, required: true, min: 1 },
    priceCents: { type: Number, default: 0, min: 0 },
    currency: { type: String, default: 'INR' },
    active: { type: Boolean, default: true },
  },
  { collection: 'plans', timestamps: true },
);

export const getPlanModel = (): Model<IPlan> =>
  (mongoose.models.Plan as Model<IPlan>) ?? mongoose.model<IPlan>('Plan', planSchema);

export interface ICmsEntry {
  tenantId: Types.ObjectId | null;
  namespace: string;
  key: string;
  locale: string;
  value: string;
  updatedByUserId: Types.ObjectId | null;
}

export type CmsEntryDocument = HydratedDocument<ICmsEntry>;

const cmsEntrySchema = new Schema<ICmsEntry>(
  {
    tenantId: { type: Schema.Types.ObjectId, default: null, index: true },
    namespace: { type: String, required: true, trim: true },
    key: { type: String, required: true, trim: true },
    locale: { type: String, default: 'en', trim: true },
    value: { type: String, required: true },
    updatedByUserId: { type: Schema.Types.ObjectId, default: null },
  },
  { collection: 'cms_entries', timestamps: true },
);
cmsEntrySchema.index({ tenantId: 1, namespace: 1, key: 1, locale: 1 }, { unique: true });

export const getCmsEntryModel = (): Model<ICmsEntry> =>
  (mongoose.models.CmsEntry as Model<ICmsEntry>) ??
  mongoose.model<ICmsEntry>('CmsEntry', cmsEntrySchema);

export interface IPlatformSetting {
  key: string;
  value: string;
  description: string;
  updatedByUserId: Types.ObjectId | null;
}

export type PlatformSettingDocument = HydratedDocument<IPlatformSetting>;

const platformSettingSchema = new Schema<IPlatformSetting>(
  {
    key: { type: String, required: true, unique: true, trim: true },
    value: { type: String, required: true },
    description: { type: String, default: '' },
    updatedByUserId: { type: Schema.Types.ObjectId, default: null },
  },
  { collection: 'platform_settings', timestamps: true },
);

export const getPlatformSettingModel = (): Model<IPlatformSetting> =>
  (mongoose.models.PlatformSetting as Model<IPlatformSetting>) ??
  mongoose.model<IPlatformSetting>('PlatformSetting', platformSettingSchema);
