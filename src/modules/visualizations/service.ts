import { Types } from 'mongoose';
import {
  ERROR_CODES,
  JOB_STATUSES,
  PIPELINE_TYPES,
  PRODUCT_STATUSES,
  type AllowedImageMimeType,
} from '@forge/shared';
import { getAiGateway } from '@/modules/ai/service';
import { getCategoryModel } from '@/modules/catalogue/model';
import {
  productAssetsRepo,
  productsRepo,
  roomsRepo,
} from '@/modules/catalogue/service';
import {
  refundReservedCredits,
  reserveCredits,
  settleReservedCredits,
} from '@/modules/credits/service';
import { getAiJobModel, type AiJobDocument } from '@/modules/jobs/model';
import { getTenantModel } from '@/modules/tenants/model';
import { connectMongo } from '@/server/database/mongo';
import { compositeSurfaceSharp } from '@/server/providers/surface-composite';
import type { TenantContext } from '@/server/repositories/base';
import { AppError } from '@/server/security/app-error';
import { generateOpaqueToken, sha256Hex } from '@/server/security/crypto';
import { getStorageProvider } from '@/server/storage';
import { getVisualizationModel } from './model';

const DEFAULT_LOCK_MS = 60_000;
const WALL_CATEGORY_SLUGS = new Set(['paint', 'wallpaper', 'wall-panels']);

function makeEngineCtx(tenantId: string): TenantContext {
  return {
    tenantId,
    userId: null,
    membershipId: null,
    roleId: null,
    roleName: 'visualization_engine',
    permissions: new Set(['rooms:read', 'catalogue:read', 'assets:read']),
    authSource: 'session',
  };
}

function mapJob(job: AiJobDocument) {
  return {
    id: job._id.toString(),
    status: job.status,
    pipelineType: job.pipelineType,
    visualizationId: job.visualizationId ? job.visualizationId.toString() : null,
    attempts: job.attempts,
    errorCode: job.errorCode,
    errorMessage: job.errorMessageSafe,
    completedAt: job.completedAt,
  };
}

/**
 * Enqueues and deterministically executes non-AI surface-compositing jobs
 * BEFORE returning the HTTP response — eliminating fire-and-forget promises
 * that serverless/managed runtimes can kill after sending a response.
 */
export async function createAndExecuteVisualization(input: {
  tenantId: string;
  roomId: string;
  productId: string;
  idempotencyKey: string;
  targetSurface?: 'floor' | 'wall';
  customerSessionToken?: string;
  requestedByUserId?: string | null;
  creditCost?: number;
}) {
  await connectMongo();
  const tenantObjectId = new Types.ObjectId(input.tenantId);

  const existing = await getAiJobModel()
    .findOne({ tenantId: tenantObjectId, idempotencyKey: input.idempotencyKey })
    .exec();
  if (existing) {
    return mapJob(existing);
  }

  const ctx = makeEngineCtx(input.tenantId);
  const room = await roomsRepo.findById(ctx, input.roomId);
  if (!room) throw new AppError(ERROR_CODES.NOT_FOUND, 'Room photo not found', 404);

  const sessionHash = input.customerSessionToken
    ? sha256Hex(input.customerSessionToken)
    : null;
  if (sessionHash && room.customerSessionHash && room.customerSessionHash !== sessionHash) {
    throw new AppError(ERROR_CODES.FORBIDDEN, 'Room photo access denied', 403);
  }

  const product = await productsRepo.findById(ctx, input.productId);
  if (!product || product.status !== PRODUCT_STATUSES.ACTIVE) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 'Active product not found for this tenant', 404);
  }

  const category = await getCategoryModel().findById(product.categoryId).lean().exec();
  if (!category) throw new AppError(ERROR_CODES.NOT_FOUND, 'Product category not found', 404);

  const aiGateway = getAiGateway();
  const requiresAi =
    category.pipelineType !== PIPELINE_TYPES.SURFACE_COMPOSITE || !product.primaryAssetId;
  if (requiresAi && !aiGateway.isAiEnabled()) {
    throw new AppError(
      ERROR_CODES.AI_FEATURE_DISABLED,
      'AI visualization is currently disabled. Surface products with an uploaded image remain available via local compositing.',
      503,
    );
  }

  const tenant = await getTenantModel().findById(tenantObjectId).lean().exec();
  const maxConcurrent = tenant?.settings?.concurrencyLimit ?? 2;
  const activeCount = await getAiJobModel()
    .countDocuments({
      tenantId: tenantObjectId,
      status: { $in: [JOB_STATUSES.QUEUED, JOB_STATUSES.PROCESSING] },
    })
    .exec();
  if (activeCount >= maxConcurrent) {
    throw new AppError(
      ERROR_CODES.CONCURRENCY_LIMIT_REACHED,
      'Workspace visualization concurrency limit reached. Please retry shortly.',
      429,
    );
  }

  const creditCost = input.creditCost ?? 0;
  let reserveTxId: Types.ObjectId | null = null;
  if (creditCost > 0) {
    const tx = await reserveCredits({
      tenantId: input.tenantId,
      amount: creditCost,
      idempotencyKey: `reserve:${input.idempotencyKey}`,
      reason: `Visualization job (${category.slug})`,
      actorUserId: input.requestedByUserId ?? null,
    });
    reserveTxId = tx._id;
  }

  const targetSurface =
    input.targetSurface ?? (WALL_CATEGORY_SLUGS.has(category.slug) ? 'wall' : 'floor');

  const job = await getAiJobModel().create({
    tenantId: tenantObjectId,
    roomId: room._id,
    productId: product._id,
    categoryId: category._id,
    pipelineType: category.pipelineType,
    status: JOB_STATUSES.QUEUED,
    idempotencyKey: input.idempotencyKey,
    customerSessionHash: sessionHash,
    requestedByUserId: input.requestedByUserId
      ? new Types.ObjectId(input.requestedByUserId)
      : null,
    targetSurface,
    creditCost,
    creditReserveTxId: reserveTxId,
    attempts: 0,
    maxAttempts: 3,
    nextRunAt: new Date(),
  });

  // Deterministic atomic claim & awaited execution — safe on serverless & persistent hosts.
  const locked = await getAiJobModel()
    .findOneAndUpdate(
      { _id: job._id, status: JOB_STATUSES.QUEUED },
      {
        $set: {
          status: JOB_STATUSES.PROCESSING,
          lockedBy: `nextjs_${process.pid}`,
          lockedAt: new Date(),
          lockExpiresAt: new Date(Date.now() + DEFAULT_LOCK_MS),
        },
        $inc: { attempts: 1 },
      },
      { returnDocument: 'after' },
    )
    .exec();

  if (!locked) {
    return mapJob(job);
  }

  const completed = await executeLockedJob(locked);
  return mapJob(completed);
}

export async function executeLockedJob(job: AiJobDocument): Promise<AiJobDocument> {
  const tenantId = job.tenantId.toString();
  const ctx = makeEngineCtx(tenantId);
  const storage = getStorageProvider();

  try {
    const [room, product, category] = await Promise.all([
      roomsRepo.findById(ctx, job.roomId.toString()),
      productsRepo.findById(ctx, job.productId.toString()),
      getCategoryModel().findById(job.categoryId).lean().exec(),
    ]);
    if (!room || !product || !category) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Required room, product, or category missing', 404);
    }

    const roomFile = await storage.getObject(tenantId, room.storageKey);
    let resultBytes: Uint8Array;
    let resultMime: AllowedImageMimeType = 'image/png';
    let providerUsed = 'sharp-local';
    let modelUsed = 'surface_composite_sharp_v1';
    let pipelineUsed = String(job.pipelineType);
    let usageMeta: Record<string, unknown> = {};

    if (job.pipelineType === PIPELINE_TYPES.SURFACE_COMPOSITE && product.primaryAssetId) {
      const asset = await productAssetsRepo.findById(ctx, product.primaryAssetId.toString());
      if (!asset) {
        throw new AppError(ERROR_CODES.NOT_FOUND, 'Product asset not found', 404);
      }
      const productFile = await storage.getObject(tenantId, asset.storageKey);
      const composited = await compositeSurfaceSharp({
        roomBytes: roomFile.bytes,
        productBytes: productFile.bytes,
        targetSurface: job.targetSurface === 'wall' ? 'wall' : 'floor',
        repeatScale: Number((product.attributes as Record<string, unknown>)?.repeatScale) || 4,
      });
      resultBytes = composited.imageBytes;
      resultMime = composited.mimeType;
      usageMeta = composited.metadata;
    } else {
      const generated = await getAiGateway().editImage({
        baseImage: {
          bytes: roomFile.bytes,
          mimeType: roomFile.meta.mimeType as AllowedImageMimeType,
        },
        prompt: `Visualize "${product.name}" (${category.slug}) naturally inside this room.`,
        pipelineType: job.pipelineType,
        categorySlug: category.slug,
        idempotencyKey: job.idempotencyKey,
      });
      resultBytes = generated.imageBytes;
      resultMime = generated.mimeType;
      providerUsed = generated.provider;
      modelUsed = generated.model;
      usageMeta = generated.usage as unknown as Record<string, unknown>;
    }

    const stored = await storage.putObject({
      tenantId,
      category: 'visualizations',
      filenameHint: `viz-${job._id.toString()}`,
      mimeType: resultMime,
      bytes: resultBytes,
    });

    const viz = await getVisualizationModel().create({
      tenantId: job.tenantId,
      roomId: job.roomId,
      productId: job.productId,
      categoryId: job.categoryId,
      jobId: job._id,
      customerSessionHash: job.customerSessionHash,
      resultStorageKey: stored.key,
      mimeType: stored.mimeType,
      pipelineUsed,
      provider: providerUsed,
      model: modelUsed,
      disclaimerKey: 'common.disclaimers.aiApproximate',
      metadata: usageMeta,
    } as never);

    if (job.creditCost > 0) {
      await settleReservedCredits({
        tenantId,
        amount: job.creditCost,
        idempotencyKey: `settle:${job._id.toString()}`,
        jobId: job._id.toString(),
        reason: `Completed visualization (${category.slug})`,
      });
    }

    job.status = JOB_STATUSES.COMPLETED;
    job.visualizationId = (viz as unknown as { _id: Types.ObjectId })._id;
    job.usage = usageMeta;
    job.lockedBy = null;
    job.lockExpiresAt = null;
    job.completedAt = new Date();
    await job.save();
    return job;
  } catch (err) {
    const errorCode = err instanceof AppError ? err.code : ERROR_CODES.INTERNAL_ERROR;
    const safeMessage =
      err instanceof AppError ? err.message : 'Visualization processing failed';

    if (job.creditCost > 0) {
      await refundReservedCredits({
        tenantId,
        amount: job.creditCost,
        idempotencyKey: `refund:${job._id.toString()}`,
        jobId: job._id.toString(),
        reason: `Refund for failed job (${errorCode})`,
      });
    }

    job.status = JOB_STATUSES.FAILED;
    job.lockedBy = null;
    job.lockExpiresAt = null;
    job.errorCode = errorCode;
    job.errorMessageSafe = safeMessage;
    job.completedAt = new Date();
    await job.save();
    return job;
  }
}

export async function getJobStatus(
  tenantId: string,
  jobId: string,
  customerSessionToken?: string,
) {
  await connectMongo();
  if (!Types.ObjectId.isValid(jobId)) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 'Job not found', 404);
  }
  const job = await getAiJobModel()
    .findOne({ _id: new Types.ObjectId(jobId), tenantId: new Types.ObjectId(tenantId) })
    .exec();
  if (!job) throw new AppError(ERROR_CODES.NOT_FOUND, 'Job not found', 404);
  if (
    customerSessionToken &&
    job.customerSessionHash &&
    job.customerSessionHash !== sha256Hex(customerSessionToken)
  ) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 'Job not found', 404);
  }
  return mapJob(job);
}

export async function getVisualizationMeta(
  tenantId: string,
  visualizationId: string,
  customerSessionToken?: string,
) {
  await connectMongo();
  if (!Types.ObjectId.isValid(visualizationId)) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 'Visualization not found', 404);
  }
  const viz = await getVisualizationModel()
    .findOne({ _id: new Types.ObjectId(visualizationId), tenantId: new Types.ObjectId(tenantId) })
    .lean()
    .exec();
  if (!viz) throw new AppError(ERROR_CODES.NOT_FOUND, 'Visualization not found', 404);
  if (
    customerSessionToken &&
    viz.customerSessionHash &&
    viz.customerSessionHash !== sha256Hex(customerSessionToken)
  ) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 'Visualization not found', 404);
  }
  return {
    id: viz._id.toString(),
    roomId: viz.roomId.toString(),
    productId: viz.productId.toString(),
    pipelineUsed: viz.pipelineUsed,
    provider: viz.provider,
    model: viz.model,
    disclaimerKey: viz.disclaimerKey,
    mimeType: viz.mimeType,
  };
}

export async function readVisualizationBytes(
  tenantId: string,
  visualizationId: string,
  customerSessionToken?: string,
) {
  await connectMongo();
  if (!Types.ObjectId.isValid(visualizationId)) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 'Visualization not found', 404);
  }
  const viz = await getVisualizationModel()
    .findOne({ _id: new Types.ObjectId(visualizationId), tenantId: new Types.ObjectId(tenantId) })
    .lean()
    .exec();
  if (!viz) throw new AppError(ERROR_CODES.NOT_FOUND, 'Visualization not found', 404);
  if (
    customerSessionToken &&
    viz.customerSessionHash &&
    viz.customerSessionHash !== sha256Hex(customerSessionToken)
  ) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 'Visualization not found', 404);
  }
  return getStorageProvider().getObject(tenantId, viz.resultStorageKey);
}

export async function createShareLink(
  tenantId: string,
  visualizationId: string,
  customerSessionToken?: string,
  ttlHours = 72,
) {
  await connectMongo();
  if (!Types.ObjectId.isValid(visualizationId)) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 'Visualization not found', 404);
  }
  const viz = await getVisualizationModel()
    .findOne({ _id: new Types.ObjectId(visualizationId), tenantId: new Types.ObjectId(tenantId) })
    .exec();
  if (!viz) throw new AppError(ERROR_CODES.NOT_FOUND, 'Visualization not found', 404);
  if (
    customerSessionToken &&
    viz.customerSessionHash &&
    viz.customerSessionHash !== sha256Hex(customerSessionToken)
  ) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 'Visualization not found', 404);
  }
  const token = generateOpaqueToken(24);
  const expiresAt = new Date(Date.now() + Math.min(Math.max(ttlHours, 1), 720) * 3600_000);
  viz.shareTokenHash = sha256Hex(token);
  viz.shareExpiresAt = expiresAt;
  await viz.save();
  return { token, expiresAt };
}

export async function getSharedVisualization(rawToken: string) {
  await connectMongo();
  if (!rawToken || rawToken.length < 16) {
    throw new AppError(ERROR_CODES.SHARE_LINK_INVALID, 'Share link is invalid or expired', 404);
  }
  const viz = await getVisualizationModel()
    .findOne({ shareTokenHash: sha256Hex(rawToken) })
    .lean()
    .exec();
  if (!viz || (viz.shareExpiresAt && viz.shareExpiresAt.getTime() < Date.now())) {
    throw new AppError(ERROR_CODES.SHARE_LINK_INVALID, 'Share link is invalid or expired', 404);
  }
  return {
    id: viz._id.toString(),
    pipelineUsed: viz.pipelineUsed,
    provider: viz.provider,
    model: viz.model,
    disclaimerKey: viz.disclaimerKey,
    expiresAt: viz.shareExpiresAt,
    tenantId: viz.tenantId.toString(),
    storageKey: viz.resultStorageKey,
  };
}
