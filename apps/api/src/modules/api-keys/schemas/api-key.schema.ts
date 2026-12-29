import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types, type HydratedDocument } from 'mongoose';

export type ApiKeyDocument = HydratedDocument<ApiKey>;

@Schema({ collection: 'api_keys', timestamps: true })
export class ApiKey {
  @Prop({ type: Types.ObjectId, ref: 'Tenant', required: true, index: true })
  tenantId: Types.ObjectId;

  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ required: true, index: true })
  keyPrefix: string;

  @Prop({ required: true, unique: true })
  keyHash: string;

  @Prop({ type: [String], default: [] })
  scopes: string[];

  @Prop({ type: Date, default: null })
  lastUsedAt: Date | null;

  @Prop({ type: Date, default: null })
  expiresAt: Date | null;

  @Prop({ type: Date, default: null, index: true })
  revokedAt: Date | null;

  @Prop({ type: Types.ObjectId, required: true })
  createdByUserId: Types.ObjectId;
}

export const ApiKeySchema = SchemaFactory.createForClass(ApiKey);
ApiKeySchema.index({ tenantId: 1, revokedAt: 1 });
