import mongoose, { Schema, Types, type HydratedDocument, type Model } from 'mongoose';

export interface IApiKey {
  tenantId: Types.ObjectId;
  name: string;
  keyPrefix: string;
  keyHash: string;
  scopes: string[];
  lastUsedAt: Date | null;
  expiresAt: Date | null;
  revokedAt: Date | null;
  createdByUserId: Types.ObjectId;
}

export type ApiKeyDocument = HydratedDocument<IApiKey>;

const apiKeySchema = new Schema<IApiKey>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
    name: { type: String, required: true, trim: true },
    keyPrefix: { type: String, required: true, index: true },
    keyHash: { type: String, required: true, unique: true },
    scopes: { type: [String], default: [] },
    lastUsedAt: { type: Date, default: null },
    expiresAt: { type: Date, default: null },
    revokedAt: { type: Date, default: null, index: true },
    createdByUserId: { type: Schema.Types.ObjectId, required: true },
  },
  { collection: 'api_keys', timestamps: true },
);
apiKeySchema.index({ tenantId: 1, revokedAt: 1 });

export const getApiKeyModel = (): Model<IApiKey> =>
  (mongoose.models.ApiKey as Model<IApiKey>) ??
  mongoose.model<IApiKey>('ApiKey', apiKeySchema);
