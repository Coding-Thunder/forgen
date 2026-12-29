import mongoose, { Schema, Types, type HydratedDocument, type Model } from 'mongoose';
import { CREDIT_TX_TYPES, type CreditTxType } from '@forge/shared';

export interface ICreditAccount {
  tenantId: Types.ObjectId;
  available: number;
  reserved: number;
  lifetimeGranted: number;
  lifetimeConsumed: number;
  version: number;
}

export type CreditAccountDocument = HydratedDocument<ICreditAccount>;

const creditAccountSchema = new Schema<ICreditAccount>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, unique: true },
    available: { type: Number, default: 0, min: 0 },
    reserved: { type: Number, default: 0, min: 0 },
    lifetimeGranted: { type: Number, default: 0, min: 0 },
    lifetimeConsumed: { type: Number, default: 0, min: 0 },
    version: { type: Number, default: 0 },
  },
  { collection: 'credit_accounts', timestamps: true },
);

export const getCreditAccountModel = (): Model<ICreditAccount> =>
  (mongoose.models.CreditAccount as Model<ICreditAccount>) ??
  mongoose.model<ICreditAccount>('CreditAccount', creditAccountSchema);

export interface ICreditTransaction {
  tenantId: Types.ObjectId;
  accountId: Types.ObjectId;
  type: CreditTxType;
  amount: number;
  balanceAfter: number;
  reservedAfter: number;
  idempotencyKey: string;
  jobId: Types.ObjectId | null;
  reason: string;
  actorUserId: Types.ObjectId | null;
  createdAt: Date;
}

export type CreditTransactionDocument = HydratedDocument<ICreditTransaction>;

const creditTransactionSchema = new Schema<ICreditTransaction>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
    accountId: { type: Schema.Types.ObjectId, ref: 'CreditAccount', required: true, index: true },
    type: { type: String, enum: Object.values(CREDIT_TX_TYPES), required: true },
    amount: { type: Number, required: true, min: 1 },
    balanceAfter: { type: Number, required: true, min: 0 },
    reservedAfter: { type: Number, required: true, min: 0 },
    idempotencyKey: { type: String, required: true },
    jobId: { type: Schema.Types.ObjectId, default: null, index: true },
    reason: { type: String, required: true },
    actorUserId: { type: Schema.Types.ObjectId, default: null },
  },
  { collection: 'credit_transactions', timestamps: { createdAt: true, updatedAt: false } },
);
creditTransactionSchema.index({ tenantId: 1, idempotencyKey: 1 }, { unique: true });
creditTransactionSchema.index({ tenantId: 1, createdAt: -1 });

export const getCreditTransactionModel = (): Model<ICreditTransaction> =>
  (mongoose.models.CreditTransaction as Model<ICreditTransaction>) ??
  mongoose.model<ICreditTransaction>('CreditTransaction', creditTransactionSchema);
