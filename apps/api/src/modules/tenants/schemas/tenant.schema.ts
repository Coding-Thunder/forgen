import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types, type HydratedDocument } from 'mongoose';
import {
  INITIAL_CATEGORY_SLUGS,
  TENANT_STATUSES,
  type TenantStatus,
} from '@forge/shared';

export type TenantDocument = HydratedDocument<Tenant>;

@Schema({ _id: false })
export class TenantBranding {
  @Prop({ type: String, default: null })
  logoKey: string | null;

  @Prop({ type: String, default: '#1E293B' })
  primaryColor: string;

  @Prop({ type: String, default: '#D97706' })
  accentColor: string;
}

@Schema({ _id: false })
export class TenantSettings {
  @Prop({ default: 2 })
  concurrencyLimit: number;

  @Prop({ default: 10485760 })
  maxUploadBytes: number;

  @Prop({ type: [String], default: [...INITIAL_CATEGORY_SLUGS] })
  enabledCategories: string[];

  @Prop({ default: 'en' })
  defaultLocale: string;
}

@Schema({ collection: 'tenants', timestamps: true })
export class Tenant {
  @Prop({ required: true, unique: true, lowercase: true, trim: true })
  slug: string;

  @Prop({ required: true, trim: true })
  name: string;

  @Prop({
    type: String,
    enum: Object.values(TENANT_STATUSES),
    default: TENANT_STATUSES.TRIAL,
    index: true,
  })
  status: TenantStatus;

  @Prop({ type: TenantBranding, default: () => ({}) })
  branding: TenantBranding;

  @Prop({ type: TenantSettings, default: () => ({}) })
  settings: TenantSettings;

  @Prop({ type: Types.ObjectId, required: true, index: true })
  createdByUserId: Types.ObjectId;
}

export const TenantSchema = SchemaFactory.createForClass(Tenant);
