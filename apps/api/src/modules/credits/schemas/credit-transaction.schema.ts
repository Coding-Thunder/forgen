import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types, type HydratedDocument } from 'mongoose';
import { CREDIT_TX_TYPES, type CreditTxType } from '@forge/shared';

export type CreditTransactionDocument = HydratedDocument<CreditTransaction>;

/**
 * Immutable append-only credit ledger. Never update or delete rows.
 */
@Schema({
  collection: 'credit_transactions',
  timestamps: { createdAt: true, updatedAt: false },
})
export class CreditTransaction {
  @Prop({ type: Types.ObjectId, ref: 'Tenant', required: true, index: true })
  tenantId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'CreditAccount', required: true, index: true })
  accountId: Types.ObjectId;

  @Prop({ type: String, enum: Object.values(CREDIT_TX_TYPES), required: true })
  type: CreditTxType;

  @Prop({ required: true, min: 1 })
  amount: number;

  @Prop({ required: true, min: 0 })
  balanceAfter: number;

  @Prop({ required: true, min: 0 })
  reservedAfter: number;

  @Prop({ required: true })
  idempotencyKey: string;

  @Prop({ type: Types.ObjectId, default: null, index: true })
  jobId: Types.ObjectId | null;

  @Prop({ required: true })
  reason: string;

  @Prop({ type: Types.ObjectId, default: null })
  actorUserId: Types.ObjectId | null;

  createdAt: Date;
}

export const CreditTransactionSchema = SchemaFactory.createForClass(CreditTransaction);
CreditTransactionSchema.index({ tenantId: 1, idempotencyKey: 1 }, { unique: true });
CreditTransactionSchema.index({ tenantId: 1, createdAt: -1 });
