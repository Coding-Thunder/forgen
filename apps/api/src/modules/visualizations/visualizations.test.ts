import assert from 'node:assert/strict';
import test from 'node:test';
import { Types } from 'mongoose';
import {
  CREDIT_TX_TYPES,
  ERROR_CODES,
  JOB_STATUSES,
  PIPELINE_TYPES,
} from '@forge/shared';
import { AppError } from '../../common/app.error';
import { CreditsService } from '../credits/credits.service';
import { VisualizationEngineService } from './visualization-engine.service';

function makeInMemoryCreditsHarness() {
  let account = {
    _id: new Types.ObjectId(),
    tenantId: new Types.ObjectId(),
    available: 0,
    reserved: 0,
    lifetimeGranted: 0,
    lifetimeConsumed: 0,
    version: 0,
  };
  const txs: Array<Record<string, unknown>> = [];

  const accountModel = {
    findOneAndUpdate: (
      filter: { tenantId: Types.ObjectId; available?: { $gte: number }; reserved?: { $gte: number } },
      update: { $setOnInsert?: Record<string, unknown>; $inc?: Record<string, number> },
    ) => ({
      exec: async () => {
        if (update.$setOnInsert) {
          account.tenantId = filter.tenantId;
          return account;
        }
        if (filter.available && account.available < filter.available.$gte) return null;
        if (filter.reserved && account.reserved < filter.reserved.$gte) return null;
        if (update.$inc) {
          account.available += update.$inc.available ?? 0;
          account.reserved += update.$inc.reserved ?? 0;
          account.lifetimeGranted += update.$inc.lifetimeGranted ?? 0;
          account.lifetimeConsumed += update.$inc.lifetimeConsumed ?? 0;
          account.version += update.$inc.version ?? 0;
        }
        return account;
      },
    }),
  };

  const txModel = {
    findOne: (filter: { tenantId: Types.ObjectId; idempotencyKey: string }) => ({
      session() {
        return this;
      },
      exec: async () =>
        txs.find((t) => t.idempotencyKey === filter.idempotencyKey) ?? null,
    }),
    create: async (docs: Array<Record<string, unknown>>) => {
      const created = docs.map((d) => {
        const doc = { _id: new Types.ObjectId(), ...d };
        txs.push(doc);
        return doc;
      });
      return created;
    },
  };

  const database = {
    runInTransaction: async <T>(fn: (session: never) => Promise<T>) => fn({} as never),
  };

  const service = new CreditsService(
    accountModel as never,
    txModel as never,
    database as never,
  );
  return { service, getAccount: () => account, txs };
}

test('CreditsService enforces atomic reserve/settle/refund and idempotency', async () => {
  const { service, getAccount, txs } = makeInMemoryCreditsHarness();
  const tenantId = new Types.ObjectId().toString();

  // Reserve fails when balance is zero.
  await assert.rejects(
    () =>
      service.reserveCredits({
        tenantId,
        amount: 2,
        idempotencyKey: 'res-empty',
        reason: 'test',
      }),
    (err: unknown) => err instanceof AppError && err.code === ERROR_CODES.INSUFFICIENT_CREDITS,
  );

  // Grant 5 credits idempotently.
  await service.grantCredits({
    tenantId,
    amount: 5,
    idempotencyKey: 'grant-1',
    reason: 'Trial grant',
  });
  await service.grantCredits({
    tenantId,
    amount: 5,
    idempotencyKey: 'grant-1',
    reason: 'Trial grant duplicate retry',
  });
  assert.equal(getAccount().available, 5, 'Duplicate grant idempotencyKey must not double-grant');

  // Reserve 2 credits idempotently.
  const r1 = await service.reserveCredits({
    tenantId,
    amount: 2,
    idempotencyKey: 'res-job-1',
    reason: 'Viz job 1',
  });
  const r2 = await service.reserveCredits({
    tenantId,
    amount: 2,
    idempotencyKey: 'res-job-1',
    reason: 'Viz job 1 retry',
  });
  assert.equal(String(r1._id), String(r2._id));
  assert.equal(getAccount().available, 3);
  assert.equal(getAccount().reserved, 2);

  // Settle job 1 -> consumed = 2, reserved = 0.
  const job1Id = new Types.ObjectId().toString();
  await service.settleReserved({
    tenantId,
    amount: 2,
    idempotencyKey: 'settle-job-1',
    jobId: job1Id,
    reason: 'Completed',
  });
  assert.equal(getAccount().reserved, 0);
  assert.equal(getAccount().lifetimeConsumed, 2);

  // Reserve & refund failed job 2 -> available returns to 3.
  const job2Id = new Types.ObjectId().toString();
  await service.reserveCredits({
    tenantId,
    amount: 1,
    idempotencyKey: 'res-job-2',
    jobId: job2Id,
    reason: 'Viz job 2',
  });
  await service.refundReserved({
    tenantId,
    amount: 1,
    idempotencyKey: 'refund-job-2',
    jobId: job2Id,
    reason: 'Failed job refund',
  });
  assert.equal(getAccount().available, 3);
  assert.equal(getAccount().reserved, 0);
  assert.equal(txs.length, 5);
  assert.equal(txs[4]?.type, CREDIT_TX_TYPES.REFUND);
});

test('VisualizationEngineService routes surface jobs to OpenCV and retries/refunds terminal failures', async () => {
  const tenantId = new Types.ObjectId();
  const roomId = new Types.ObjectId();
  const productId = new Types.ObjectId();
  const assetId = new Types.ObjectId();
  const categoryId = new Types.ObjectId();

  let imageProcessorCalls = 0;
  let aiGatewayCalls = 0;
  let refunded = false;
  let settled = false;

  const jobDoc = {
    _id: new Types.ObjectId(),
    tenantId,
    roomId,
    productId,
    categoryId,
    pipelineType: PIPELINE_TYPES.SURFACE_COMPOSITE,
    status: JOB_STATUSES.PROCESSING,
    idempotencyKey: 'idem-viz-1',
    customerSessionHash: null,
    targetSurface: 'floor',
    creditCost: 1,
    attempts: 1,
    maxAttempts: 2,
    nextRunAt: new Date(),
    lockedBy: 'w1',
    lockExpiresAt: new Date(Date.now() + 60_000),
    visualizationId: null as Types.ObjectId | null,
    usage: {},
    errorCode: null as string | null,
    errorMessageSafe: null as string | null,
    completedAt: null as Date | null,
    save: async () => undefined,
  };

  const service = new VisualizationEngineService(
    {} as never,
    { create: async (d: Record<string, unknown>) => ({ _id: new Types.ObjectId(), ...d }) } as never,
    {
      findById: () => ({
        lean: () => ({ exec: async () => ({ _id: categoryId, slug: 'tiles', pipelineType: PIPELINE_TYPES.SURFACE_COMPOSITE }) }),
      }),
    } as never,
    {} as never,
    { findById: async () => ({ _id: roomId, storageKey: 't/rooms/r.png' }) } as never,
    { findById: async () => ({ _id: productId, name: 'Oak Tile', primaryAssetId: assetId, attributes: {} }) } as never,
    { findById: async () => ({ _id: assetId, storageKey: 't/products/p.png' }) } as never,
    {
      settleReserved: async () => {
        settled = true;
      },
      refundReserved: async () => {
        refunded = true;
      },
    } as never,
    {
      editImage: async () => {
        aiGatewayCalls += 1;
        return {
          imageBytes: new Uint8Array([1]),
          mimeType: 'image/png',
          provider: 'mock',
          model: 'mock-edit-v1',
          usage: { mocked: true },
        };
      },
    } as never,
    {
      compositeSurface: async () => {
        imageProcessorCalls += 1;
        return { imageBytes: new Uint8Array([1, 2, 3]), mimeType: 'image/png', metadata: { pipeline: 'opencv' } };
      },
    } as never,
    {
      getObject: async () => ({ bytes: new Uint8Array([1]), meta: { mimeType: 'image/png' } }),
      putObject: async () => ({ key: 't/visualizations/v.png', mimeType: 'image/png' }),
    } as never,
  );

  await service.executeLockedJob(jobDoc as never);
  assert.equal(imageProcessorCalls, 1, 'SURFACE_COMPOSITE must use OpenCV image processor');
  assert.equal(aiGatewayCalls, 0, 'SURFACE_COMPOSITE with asset must not call generative AI');
  assert.equal(settled, true);
  assert.equal(jobDoc.status, JOB_STATUSES.COMPLETED);

  // Terminal failure on final attempt refunds credits atomically.
  const failingService = new VisualizationEngineService(
    {} as never,
    {} as never,
    { findById: () => ({ lean: () => ({ exec: async () => null }) }) } as never,
    {} as never,
    { findById: async () => null } as never,
    { findById: async () => null } as never,
    { findById: async () => null } as never,
    {
      settleReserved: async () => undefined,
      refundReserved: async () => {
        refunded = true;
      },
    } as never,
    {} as never,
    {} as never,
    {} as never,
  );

  const failingJob = {
    ...jobDoc,
    attempts: 2,
    maxAttempts: 2,
    status: JOB_STATUSES.PROCESSING,
    save: async () => undefined,
  };
  await failingService.executeLockedJob(failingJob as never);
  assert.equal(failingJob.status, JOB_STATUSES.FAILED);
  assert.equal(refunded, true, 'Terminal job failure must refund reserved credits');
});

test('VisualizationEngineService rejects invalid or expired share tokens', async () => {
  const service = new VisualizationEngineService(
    {} as never,
    {
      findOne: () => ({
        lean: () => ({
          exec: async () => ({
            _id: new Types.ObjectId(),
            shareExpiresAt: new Date(Date.now() - 10_000),
          }),
        }),
      }),
    } as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
  );

  await assert.rejects(
    () => service.getSharedVisualization('expired-token-123456789'),
    (err: unknown) => err instanceof AppError && err.code === ERROR_CODES.SHARE_LINK_INVALID,
  );
});
