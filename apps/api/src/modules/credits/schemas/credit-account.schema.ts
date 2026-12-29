import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types, type HydratedDocument } from 'mongoose';

export type CreditAccountDocument = HydratedDocument<CreditAccount>;

@Schema({ collection: 'credit_accounts', timestamps: true })
export class CreditAccount {
  @Prop({ type: Types.ObjectId, ref: 'Tenant', required: true, unique: true })
  tenantId: Types.ObjectId;

  @Prop({ default: 0, min: 0 })
  available: number;

  @Prop({ default: 0, min: 0 })
  reserved: number;

  @Prop({ default: 0, min: 0 })
  lifetimeGranted: number;

  @Prop({ default: 0, min: 0 })
  lifetimeConsumed: number;

  @Prop({ default: 0 })
  version: number;
}

export const CreditAccountSchema = SchemaFactory.createForClass(CreditAccount);
