import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types, type Model } from 'mongoose';
import {
  ERROR_CODES,
  JOB_STATUSES,
  PIPELINE_TYPES,
  PRODUCT_STATUSES,
  type AllowedImageMimeType,
  type StorageProvider,
} from '@forge/shared';
import { AppError } from '../../common/app.error';
import { generateOpaqueToken, sha256Hex } from '../../common/crypto.util';
import type { TenantContext } from '../../common/tenant/tenant-context';
import { STORAGE_PROVIDER } from '../../storage/storage.tokens';
import { AiGatewayService } from '../ai-gateway/ai-gateway.service';
import {
  ProductAssetsRepository,
  ProductsRepository,
  RoomsRepository,
} from '../catalogue/catalogue.repositories';
import { Category, type CategoryDocument } from '../catalogue/schemas/category.schema';
import { CreditsService } from '../credits/credits.service';
import { Tenant, type TenantDocument } from '../tenants/schemas/tenant.schema';
import { ImageProcessorClient } from './image-processor.client';
import { AiJob, type AiJobDocument } from './schemas/ai-job.schema';
import {
  Visualization,
  type VisualizationDocument,
} from './schemas/visualization.schema';

export interface EnqueueVisualizationInput {
  tenantId: string;
  roomId: string;
  productId: string;
  idempotencyKey: string;
  targetSurface?: 'floor' | 'wall';
  customerSessionToken?: string;
  requestedByUserId?: string | null;
  creditCost?: number;
}

const DEFAULT_LOCK_MS = 60_000;
const WALL_CATEGORY_SLUGS = new Set(['paint', 'wallpaper', 'wall-panels']);

@Injectable()
export class VisualizationEngineService {
  private readonly workerId = `worker_${process.pid}_${Math.random().toString(36).slice(2, 8)}`;

  constructor(
    @InjectModel(AiJob.name) private readonly jobModel: Model<AiJobDocument>,
    @InjectModel(Visualization.name)
    private readonly vizModel: Model<VisualizationDocument>,
    @InjectModel(Category.name) private readonly categoryModel: Model<CategoryDocument>,
    @InjectModel(Tenant.name) private readonly tenantModel: Model<TenantDocument>,
    private readonly roomsRepo: RoomsRepository,
    private readonly productsRepo: ProductsRepository,
    private readonly assetsRepo: ProductAssetsRepository,
    private readonly credits: CreditsService,
    private readonly aiGateway: AiGatewayService,
    private readonly imageProcessor: ImageProcessorClient,
    @Inject(STORAGE_PROVIDER) private readonly storage: StorageProvider,
  ) {}

  private makeCtx(tenantId: string): TenantContext {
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

  async enqueueVisualization(input: EnqueueVisualizationInput) {
    const tenantObjectId = new Types.ObjectId(input.tenantId);

    // Idempotency check before reserving credits or creating duplicate jobs.
    const existing = await this.jobModel
      .findOne({ tenantId: tenantObjectId, idempotencyKey: input.idempotencyKey })
      .exec();
    if (existing) {
      return this.mapJob(existing);
    }

    const ctx = this.makeCtx(input.tenantId);
    const room = await this.roomsRepo.findById(ctx, input.roomId);
    if (!room) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Room photo not found', HttpStatus.NOT_FOUND);
    }

    const sessionHash = input.customerSessionToken
      ? sha256Hex(input.customerSessionToken)
      : null;
    if (
      sessionHash &&
      room.customerSessionHash &&
      room.customerSessionHash !== sessionHash
    ) {
      throw new AppError(ERROR_CODES.FORBIDDEN, 'Room photo access denied', HttpStatus.FORBIDDEN);
    }

    const product = await this.productsRepo.findById(ctx, input.productId);
    if (!product || product.status !== PRODUCT_STATUSES.ACTIVE) {
      throw new AppError(
        ERROR_CODES.NOT_FOUND,
        'Active product not found for this tenant',
        HttpStatus.NOT_FOUND,
      );
    }

    const category = await this.categoryModel.findById(product.categoryId).lean().exec();
    if (!category) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Product category not found', HttpStatus.NOT_FOUND);
    }

    // Hard AI feature gate: block AI-dependent pipelines before reserving credits
    // or queuing a job. Non-AI local OpenCV surface compositing continues working.
    const requiresAi =
      category.pipelineType !== PIPELINE_TYPES.SURFACE_COMPOSITE ||
      !product.primaryAssetId;
    if (requiresAi && !this.aiGateway.isAiEnabled()) {
      throw new AppError(
        ERROR_CODES.AI_FEATURE_DISABLED,
        'AI visualization is currently disabled. Surface products with an uploaded image remain available via local compositing.',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }

    const tenant = await this.tenantModel.findById(tenantObjectId).lean().exec();
    const maxConcurrent = tenant?.settings?.concurrencyLimit ?? 2;
    const activeCount = await this.jobModel
      .countDocuments({
        tenantId: tenantObjectId,
        status: { $in: [JOB_STATUSES.QUEUED, JOB_STATUSES.PROCESSING] },
      })
      .exec();
    if (activeCount >= maxConcurrent) {
      throw new AppError(
        ERROR_CODES.CONCURRENCY_LIMIT_REACHED,
        'Workspace visualization concurrency limit reached. Please retry shortly.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const creditCost = input.creditCost ?? 1;
    let reserveTxId: Types.ObjectId | null = null;
    if (creditCost > 0) {
      const tx = await this.credits.reserveCredits({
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

    const job = await this.jobModel.create({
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

    return this.mapJob(job);
  }

  async cancelJob(tenantId: string, jobId: string) {
    if (!Types.ObjectId.isValid(jobId)) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Job not found', HttpStatus.NOT_FOUND);
    }

    const job = await this.jobModel
      .findOneAndUpdate(
        {
          _id: new Types.ObjectId(jobId),
          tenantId: new Types.ObjectId(tenantId),
          status: { $in: [JOB_STATUSES.PENDING, JOB_STATUSES.QUEUED] },
        },
        { $set: { status: JOB_STATUSES.CANCELLED, completedAt: new Date() } },
        { returnDocument: 'after' },
      )
      .exec();

    if (!job) {
      throw new AppError(
        ERROR_CODES.JOB_INVALID_STATE,
        'Job cannot be cancelled in its current state',
        HttpStatus.CONFLICT,
      );
    }

    if (job.creditCost > 0) {
      await this.credits.refundReserved({
        tenantId,
        amount: job.creditCost,
        idempotencyKey: `refund:${job._id.toString()}`,
        jobId: job._id.toString(),
        reason: 'Job cancelled before processing',
      });
    }

    return this.mapJob(job);
  }

  /**
   * Atomically acquires the next eligible queued job (or recovers an expired lock).
   */
  async claimNextJob(): Promise<AiJobDocument | null> {
    const now = new Date();
    const lockUntil = new Date(now.getTime() + DEFAULT_LOCK_MS);

    return this.jobModel
      .findOneAndUpdate(
        {
          $or: [
            { status: JOB_STATUSES.QUEUED, nextRunAt: { $lte: now } },
            { status: JOB_STATUSES.PROCESSING, lockExpiresAt: { $lt: now } },
          ],
        },
        {
          $set: {
            status: JOB_STATUSES.PROCESSING,
            lockedBy: this.workerId,
            lockedAt: now,
            lockExpiresAt: lockUntil,
          },
          $inc: { attempts: 1 },
        },
        { sort: { nextRunAt: 1 }, returnDocument: 'after' },
      )
      .exec();
  }

  async processJobById(jobId: string): Promise<AiJobDocument | null> {
    const now = new Date();
    const job = await this.jobModel
      .findOneAndUpdate(
        {
          _id: new Types.ObjectId(jobId),
          status: JOB_STATUSES.QUEUED,
        },
        {
          $set: {
            status: JOB_STATUSES.PROCESSING,
            lockedBy: this.workerId,
            lockedAt: now,
            lockExpiresAt: new Date(now.getTime() + DEFAULT_LOCK_MS),
          },
          $inc: { attempts: 1 },
        },
        { returnDocument: 'after' },
      )
      .exec();

    if (!job) {
      return null;
    }
    return this.executeLockedJob(job);
  }

  async executeLockedJob(job: AiJobDocument): Promise<AiJobDocument> {
    const tenantId = job.tenantId.toString();
    const ctx = this.makeCtx(tenantId);

    try {
      const [room, product, category] = await Promise.all([
        this.roomsRepo.findById(ctx, job.roomId.toString()),
        this.productsRepo.findById(ctx, job.productId.toString()),
        this.categoryModel.findById(job.categoryId).lean().exec(),
      ]);

      if (!room || !product || !category) {
        throw new AppError(
          ERROR_CODES.NOT_FOUND,
          'Required room, product, or category no longer exists',
          HttpStatus.NOT_FOUND,
        );
      }

      const roomFile = await this.storage.getObject(tenantId, room.storageKey);

      let resultBytes: Uint8Array;
      let resultMime: AllowedImageMimeType = 'image/png';
      let providerUsed = 'mock';
      let modelUsed = 'mock';
      let pipelineUsed = String(job.pipelineType);
      let usageMeta: Record<string, unknown> = {};

      if (job.pipelineType === PIPELINE_TYPES.SURFACE_COMPOSITE && product.primaryAssetId) {
        const asset = await this.assetsRepo.findById(ctx, product.primaryAssetId.toString());
        if (asset) {
          const productFile = await this.storage.getObject(tenantId, asset.storageKey);
          const composited = await this.imageProcessor.compositeSurface({
            roomBytes: roomFile.bytes,
            productBytes: productFile.bytes,
            targetSurface: job.targetSurface === 'wall' ? 'wall' : 'floor',
            repeatScale: Number((product.attributes as Record<string, unknown>)?.repeatScale) || 4,
          });
          resultBytes = composited.imageBytes;
          resultMime = composited.mimeType;
          providerUsed = 'opencv-local';
          modelUsed = 'surface_composite_opencv_v1';
          pipelineUsed = PIPELINE_TYPES.SURFACE_COMPOSITE;
          usageMeta = composited.metadata;
        } else {
          const fallback = await this.runAiGateway(job, roomFile.bytes, roomFile.meta.mimeType as AllowedImageMimeType, category.slug, product.name);
          resultBytes = fallback.imageBytes;
          resultMime = fallback.mimeType;
          providerUsed = fallback.provider;
          modelUsed = fallback.model;
          usageMeta = fallback.usage as unknown as Record<string, unknown>;
        }
      } else {
        const generated = await this.runAiGateway(
          job,
          roomFile.bytes,
          roomFile.meta.mimeType as AllowedImageMimeType,
          category.slug,
          product.name,
        );
        resultBytes = generated.imageBytes;
        resultMime = generated.mimeType;
        providerUsed = generated.provider;
        modelUsed = generated.model;
        usageMeta = generated.usage as unknown as Record<string, unknown>;
      }

      const stored = await this.storage.putObject({
        tenantId,
        category: 'visualizations',
        filenameHint: `viz-${job._id.toString()}`,
        mimeType: resultMime,
        bytes: resultBytes,
      });

      const viz = await this.vizModel.create({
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
      const vizId = (viz as unknown as { _id: Types.ObjectId })._id;

      if (job.creditCost > 0) {
        await this.credits.settleReserved({
          tenantId,
          amount: job.creditCost,
          idempotencyKey: `settle:${job._id.toString()}`,
          jobId: job._id.toString(),
          reason: `Completed visualization (${category.slug})`,
        });
      }

      job.status = JOB_STATUSES.COMPLETED;
      job.visualizationId = vizId;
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

      if (job.attempts < job.maxAttempts) {
        const backoffMs = Math.min(60_000, 2_000 * 2 ** (job.attempts - 1));
        job.status = JOB_STATUSES.QUEUED;
        job.nextRunAt = new Date(Date.now() + backoffMs);
        job.lockedBy = null;
        job.lockExpiresAt = null;
        job.errorCode = errorCode;
        job.errorMessageSafe = safeMessage;
        await job.save();
        return job;
      }

      // Terminal failure: refund reserved credits atomically.
      if (job.creditCost > 0) {
        await this.credits.refundReserved({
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

  private runAiGateway(
    job: AiJobDocument,
    roomBytes: Uint8Array,
    roomMime: AllowedImageMimeType,
    categorySlug: string,
    productName: string,
  ) {
    return this.aiGateway.editImage({
      baseImage: { bytes: roomBytes, mimeType: roomMime },
      prompt: `Visualize "${productName}" (${categorySlug}) naturally inside this room.`,
      pipelineType: job.pipelineType,
      categorySlug,
      idempotencyKey: job.idempotencyKey,
    });
  }

  async getJobStatus(tenantId: string, jobId: string, customerSessionToken?: string) {
    if (!Types.ObjectId.isValid(jobId)) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Job not found', HttpStatus.NOT_FOUND);
    }
    const job = await this.jobModel
      .findOne({
        _id: new Types.ObjectId(jobId),
        tenantId: new Types.ObjectId(tenantId),
      })
      .exec();

    if (!job) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Job not found', HttpStatus.NOT_FOUND);
    }

    if (
      customerSessionToken &&
      job.customerSessionHash &&
      job.customerSessionHash !== sha256Hex(customerSessionToken)
    ) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Job not found', HttpStatus.NOT_FOUND);
    }

    return this.mapJob(job);
  }

  async getVisualizationMeta(
    tenantId: string,
    visualizationId: string,
    customerSessionToken?: string,
  ) {
    if (!Types.ObjectId.isValid(visualizationId)) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Visualization not found', HttpStatus.NOT_FOUND);
    }
    const viz = await this.vizModel
      .findOne({
        _id: new Types.ObjectId(visualizationId),
        tenantId: new Types.ObjectId(tenantId),
      })
      .lean()
      .exec();
    if (!viz) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Visualization not found', HttpStatus.NOT_FOUND);
    }
    if (
      customerSessionToken &&
      viz.customerSessionHash &&
      viz.customerSessionHash !== sha256Hex(customerSessionToken)
    ) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Visualization not found', HttpStatus.NOT_FOUND);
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

  async readVisualizationBytes(
    tenantId: string,
    visualizationId: string,
    customerSessionToken?: string,
  ) {
    const viz = await this.vizModel
      .findOne({
        _id: new Types.ObjectId(visualizationId),
        tenantId: new Types.ObjectId(tenantId),
      })
      .lean()
      .exec();
    if (!viz) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Visualization not found', HttpStatus.NOT_FOUND);
    }
    if (
      customerSessionToken &&
      viz.customerSessionHash &&
      viz.customerSessionHash !== sha256Hex(customerSessionToken)
    ) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Visualization not found', HttpStatus.NOT_FOUND);
    }
    return this.storage.getObject(tenantId, viz.resultStorageKey);
  }

  async createShareLink(
    tenantId: string,
    visualizationId: string,
    customerSessionToken?: string,
    ttlHours = 72,
  ) {
    const viz = await this.vizModel
      .findOne({
        _id: new Types.ObjectId(visualizationId),
        tenantId: new Types.ObjectId(tenantId),
      })
      .exec();
    if (!viz) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Visualization not found', HttpStatus.NOT_FOUND);
    }
    if (
      customerSessionToken &&
      viz.customerSessionHash &&
      viz.customerSessionHash !== sha256Hex(customerSessionToken)
    ) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Visualization not found', HttpStatus.NOT_FOUND);
    }

    const token = generateOpaqueToken(24);
    const expiresAt = new Date(Date.now() + Math.min(Math.max(ttlHours, 1), 720) * 3600_000);
    viz.shareTokenHash = sha256Hex(token);
    viz.shareExpiresAt = expiresAt;
    await viz.save();

    return { token, expiresAt };
  }

  async getSharedVisualization(rawToken: string) {
    if (!rawToken || rawToken.length < 16) {
      throw new AppError(
        ERROR_CODES.SHARE_LINK_INVALID,
        'Share link is invalid or expired',
        HttpStatus.NOT_FOUND,
      );
    }
    const viz = await this.vizModel
      .findOne({ shareTokenHash: sha256Hex(rawToken) })
      .lean()
      .exec();
    if (!viz || (viz.shareExpiresAt && viz.shareExpiresAt.getTime() < Date.now())) {
      throw new AppError(
        ERROR_CODES.SHARE_LINK_INVALID,
        'Share link is invalid or expired',
        HttpStatus.NOT_FOUND,
      );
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

  private mapJob(job: AiJobDocument) {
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
}
