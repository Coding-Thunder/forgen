import { Types, type ClientSession } from 'mongoose';
import { CREDIT_TX_TYPES, ERROR_CODES } from '@forge/shared';
import { connectMongo, runInTransaction } from '@/server/database/mongo';
import type { TenantContext } from '@/server/repositories/base';
import { AppError } from '@/server/security/app-error';
import {
  getCreditAccountModel,
  getCreditTransactionModel,
  type CreditTransactionDocument,
} from './model';

async function getOrCreateAccount(tenantId: string, session?: ClientSession) {
  const tenantObjectId = new Types.ObjectId(tenantId);
  return getCreditAccountModel()
    .findOneAndUpdate(
      { tenantId: tenantObjectId },
      {
        $setOnInsert: {
          tenantId: tenantObjectId,
          available: 0,
          reserved: 0,
          lifetimeGranted: 0,
          lifetimeConsumed: 0,
          version: 0,
        },
      },
      { upsert: true, returnDocument: 'after', session },
    )
    .exec();
}

async function findExistingTx(
  tenantId: string,
  idempotencyKey: string,
  session?: ClientSession,
): Promise<CreditTransactionDocument | null> {
  return getCreditTransactionModel()
    .findOne({ tenantId: new Types.ObjectId(tenantId), idempotencyKey })
    .session(session ?? null)
    .exec();
}

export async function getCreditSummary(ctx: TenantContext) {
  await connectMongo();
  const account = await getOrCreateAccount(ctx.tenantId);
  const txs = await getCreditTransactionModel()
    .find({ tenantId: new Types.ObjectId(ctx.tenantId) })
    .sort({ createdAt: -1 })
    .limit(50)
    .lean()
    .exec();

  return {
    account: {
      available: account.available,
      reserved: account.reserved,
      lifetimeGranted: account.lifetimeGranted,
      lifetimeConsumed: account.lifetimeConsumed,
    },
    transactions: txs.map((t) => ({
      id: t._id.toString(),
      type: t.type,
      amount: t.amount,
      balanceAfter: t.balanceAfter,
      reservedAfter: t.reservedAfter,
      reason: t.reason,
      jobId: t.jobId ? t.jobId.toString() : null,
      createdAt: t.createdAt,
    })),
  };
}

export async function grantCredits(input: {
  tenantId: string;
  amount: number;
  idempotencyKey: string;
  reason: string;
  actorUserId?: string | null;
}): Promise<CreditTransactionDocument> {
  if (input.amount <= 0 || !Number.isInteger(input.amount)) {
    throw new AppError(ERROR_CODES.VALIDATION_ERROR, 'Credit grant amount must be a positive integer', 400);
  }
  return runInTransaction(async (session) => {
    const existing = await findExistingTx(input.tenantId, input.idempotencyKey, session);
    if (existing) return existing;

    await getOrCreateAccount(input.tenantId, session);
    const account = await getCreditAccountModel()
      .findOneAndUpdate(
        { tenantId: new Types.ObjectId(input.tenantId) },
        { $inc: { available: input.amount, lifetimeGranted: input.amount, version: 1 } },
        { returnDocument: 'after', session },
      )
      .exec();
    if (!account) throw new Error('Credit account missing during grant');

    const [tx] = await getCreditTransactionModel().create(
      [
        {
          tenantId: account.tenantId,
          accountId: account._id,
          type: CREDIT_TX_TYPES.GRANT,
          amount: input.amount,
          balanceAfter: account.available,
          reservedAfter: account.reserved,
          idempotencyKey: input.idempotencyKey,
          jobId: null,
          reason: input.reason,
          actorUserId: input.actorUserId ? new Types.ObjectId(input.actorUserId) : null,
        },
      ],
      { session },
    );
    return tx!;
  });
}

export async function reserveCredits(input: {
  tenantId: string;
  amount: number;
  idempotencyKey: string;
  jobId?: string | null;
  reason: string;
  actorUserId?: string | null;
}): Promise<CreditTransactionDocument> {
  return runInTransaction(async (session) => {
    const existing = await findExistingTx(input.tenantId, input.idempotencyKey, session);
    if (existing) return existing;

    await getOrCreateAccount(input.tenantId, session);
    const account = await getCreditAccountModel()
      .findOneAndUpdate(
        { tenantId: new Types.ObjectId(input.tenantId), available: { $gte: input.amount } },
        { $inc: { available: -input.amount, reserved: input.amount, version: 1 } },
        { returnDocument: 'after', session },
      )
      .exec();
    if (!account) {
      throw new AppError(
        ERROR_CODES.INSUFFICIENT_CREDITS,
        'Insufficient credits available for this visualization',
        402,
      );
    }

    const [tx] = await getCreditTransactionModel().create(
      [
        {
          tenantId: account.tenantId,
          accountId: account._id,
          type: CREDIT_TX_TYPES.RESERVE,
          amount: input.amount,
          balanceAfter: account.available,
          reservedAfter: account.reserved,
          idempotencyKey: input.idempotencyKey,
          jobId: input.jobId ? new Types.ObjectId(input.jobId) : null,
          reason: input.reason,
          actorUserId: input.actorUserId ? new Types.ObjectId(input.actorUserId) : null,
        },
      ],
      { session },
    );
    return tx!;
  });
}

export async function settleReservedCredits(input: {
  tenantId: string;
  amount: number;
  idempotencyKey: string;
  jobId: string;
  reason: string;
}): Promise<CreditTransactionDocument> {
  return runInTransaction(async (session) => {
    const existing = await findExistingTx(input.tenantId, input.idempotencyKey, session);
    if (existing) return existing;

    const account = await getCreditAccountModel()
      .findOneAndUpdate(
        { tenantId: new Types.ObjectId(input.tenantId), reserved: { $gte: input.amount } },
        { $inc: { reserved: -input.amount, lifetimeConsumed: input.amount, version: 1 } },
        { returnDocument: 'after', session },
      )
      .exec();
    if (!account) {
      throw new AppError(ERROR_CODES.CONFLICT, 'Reserved credit balance could not be settled', 409);
    }

    const [tx] = await getCreditTransactionModel().create(
      [
        {
          tenantId: account.tenantId,
          accountId: account._id,
          type: CREDIT_TX_TYPES.SETTLE,
          amount: input.amount,
          balanceAfter: account.available,
          reservedAfter: account.reserved,
          idempotencyKey: input.idempotencyKey,
          jobId: new Types.ObjectId(input.jobId),
          reason: input.reason,
          actorUserId: null,
        },
      ],
      { session },
    );
    return tx!;
  });
}

export async function refundReservedCredits(input: {
  tenantId: string;
  amount: number;
  idempotencyKey: string;
  jobId: string;
  reason: string;
}): Promise<CreditTransactionDocument> {
  return runInTransaction(async (session) => {
    const existing = await findExistingTx(input.tenantId, input.idempotencyKey, session);
    if (existing) return existing;

    const account = await getCreditAccountModel()
      .findOneAndUpdate(
        { tenantId: new Types.ObjectId(input.tenantId), reserved: { $gte: input.amount } },
        { $inc: { reserved: -input.amount, available: input.amount, version: 1 } },
        { returnDocument: 'after', session },
      )
      .exec();
    if (!account) {
      throw new AppError(ERROR_CODES.CONFLICT, 'Reserved credit balance could not be refunded', 409);
    }

    const [tx] = await getCreditTransactionModel().create(
      [
        {
          tenantId: account.tenantId,
          accountId: account._id,
          type: CREDIT_TX_TYPES.REFUND,
          amount: input.amount,
          balanceAfter: account.available,
          reservedAfter: account.reserved,
          idempotencyKey: input.idempotencyKey,
          jobId: new Types.ObjectId(input.jobId),
          reason: input.reason,
          actorUserId: null,
        },
      ],
      { session },
    );
    return tx!;
  });
}
