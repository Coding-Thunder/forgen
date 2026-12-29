import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types, type ClientSession, type Model } from 'mongoose';
import { CREDIT_TX_TYPES, ERROR_CODES } from '@forge/shared';
import { AppError } from '../../common/app.error';
import type { TenantContext } from '../../common/tenant/tenant-context';
import { DatabaseService } from '../../database/database.service';
import {
  CreditAccount,
  type CreditAccountDocument,
} from './schemas/credit-account.schema';
import {
  CreditTransaction,
  type CreditTransactionDocument,
} from './schemas/credit-transaction.schema';

@Injectable()
export class CreditsService {
  constructor(
    @InjectModel(CreditAccount.name)
    private readonly accountModel: Model<CreditAccountDocument>,
    @InjectModel(CreditTransaction.name)
    private readonly txModel: Model<CreditTransactionDocument>,
    private readonly database: DatabaseService,
  ) {}

  async getOrCreateAccount(
    tenantId: string,
    session?: ClientSession,
  ): Promise<CreditAccountDocument> {
    const tenantObjectId = new Types.ObjectId(tenantId);
    const updated = await this.accountModel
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
    return updated;
  }

  async getSummary(ctx: TenantContext) {
    const account = await this.getOrCreateAccount(ctx.tenantId);
    const txs = await this.txModel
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

  private async findExistingTx(
    tenantId: string,
    idempotencyKey: string,
    session?: ClientSession,
  ): Promise<CreditTransactionDocument | null> {
    return this.txModel
      .findOne({ tenantId: new Types.ObjectId(tenantId), idempotencyKey })
      .session(session ?? null)
      .exec();
  }

  async grantCredits(input: {
    tenantId: string;
    amount: number;
    idempotencyKey: string;
    reason: string;
    actorUserId?: string | null;
  }): Promise<CreditTransactionDocument> {
    if (input.amount <= 0 || !Number.isInteger(input.amount)) {
      throw new AppError(
        ERROR_CODES.VALIDATION_ERROR,
        'Credit grant amount must be a positive integer',
        HttpStatus.BAD_REQUEST,
      );
    }

    return this.database.runInTransaction(async (session) => {
      const existing = await this.findExistingTx(
        input.tenantId,
        input.idempotencyKey,
        session,
      );
      if (existing) {
        return existing;
      }

      await this.getOrCreateAccount(input.tenantId, session);
      const account = await this.accountModel
        .findOneAndUpdate(
          { tenantId: new Types.ObjectId(input.tenantId) },
          {
            $inc: {
              available: input.amount,
              lifetimeGranted: input.amount,
              version: 1,
            },
          },
          { returnDocument: 'after', session },
        )
        .exec();

      if (!account) {
        throw new Error('Credit account missing during grant');
      }

      const [tx] = await this.txModel.create(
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

  async reserveCredits(input: {
    tenantId: string;
    amount: number;
    idempotencyKey: string;
    jobId?: string | null;
    reason: string;
    actorUserId?: string | null;
  }): Promise<CreditTransactionDocument> {
    return this.database.runInTransaction(async (session) => {
      const existing = await this.findExistingTx(
        input.tenantId,
        input.idempotencyKey,
        session,
      );
      if (existing) {
        return existing;
      }

      await this.getOrCreateAccount(input.tenantId, session);
      const account = await this.accountModel
        .findOneAndUpdate(
          {
            tenantId: new Types.ObjectId(input.tenantId),
            available: { $gte: input.amount },
          },
          {
            $inc: {
              available: -input.amount,
              reserved: input.amount,
              version: 1,
            },
          },
          { returnDocument: 'after', session },
        )
        .exec();

      if (!account) {
        throw new AppError(
          ERROR_CODES.INSUFFICIENT_CREDITS,
          'Insufficient credits available for this visualization',
          HttpStatus.PAYMENT_REQUIRED,
        );
      }

      const [tx] = await this.txModel.create(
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

  async settleReserved(input: {
    tenantId: string;
    amount: number;
    idempotencyKey: string;
    jobId: string;
    reason: string;
  }): Promise<CreditTransactionDocument> {
    return this.database.runInTransaction(async (session) => {
      const existing = await this.findExistingTx(
        input.tenantId,
        input.idempotencyKey,
        session,
      );
      if (existing) {
        return existing;
      }

      const account = await this.accountModel
        .findOneAndUpdate(
          {
            tenantId: new Types.ObjectId(input.tenantId),
            reserved: { $gte: input.amount },
          },
          {
            $inc: {
              reserved: -input.amount,
              lifetimeConsumed: input.amount,
              version: 1,
            },
          },
          { returnDocument: 'after', session },
        )
        .exec();

      if (!account) {
        throw new AppError(
          ERROR_CODES.CONFLICT,
          'Reserved credit balance could not be settled',
          HttpStatus.CONFLICT,
        );
      }

      const [tx] = await this.txModel.create(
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

  async refundReserved(input: {
    tenantId: string;
    amount: number;
    idempotencyKey: string;
    jobId: string;
    reason: string;
  }): Promise<CreditTransactionDocument> {
    return this.database.runInTransaction(async (session) => {
      const existing = await this.findExistingTx(
        input.tenantId,
        input.idempotencyKey,
        session,
      );
      if (existing) {
        return existing;
      }

      const account = await this.accountModel
        .findOneAndUpdate(
          {
            tenantId: new Types.ObjectId(input.tenantId),
            reserved: { $gte: input.amount },
          },
          {
            $inc: {
              reserved: -input.amount,
              available: input.amount,
              version: 1,
            },
          },
          { returnDocument: 'after', session },
        )
        .exec();

      if (!account) {
        throw new AppError(
          ERROR_CODES.CONFLICT,
          'Reserved credit balance could not be refunded',
          HttpStatus.CONFLICT,
        );
      }

      const [tx] = await this.txModel.create(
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
}
