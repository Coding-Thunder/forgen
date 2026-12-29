import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import type { Request, Response } from 'express';
import type { Model } from 'mongoose';
import { ERROR_CODES, TENANT_STATUSES, type StorageProvider } from '@forge/shared';
import { Inject } from '@nestjs/common';
import { AppError } from '../../common/app.error';
import { STORAGE_PROVIDER } from '../../storage/storage.tokens';
import { Tenant, type TenantDocument } from '../tenants/schemas/tenant.schema';
import { VisualizationEngineService } from './visualization-engine.service';

const CUSTOMER_SESSION_HEADER = 'x-customer-session';

class CreateVisualizationDto {
  @IsString()
  @MinLength(24)
  @MaxLength(24)
  roomId: string;

  @IsString()
  @MinLength(24)
  @MaxLength(24)
  productId: string;

  @IsString()
  @MinLength(8)
  @MaxLength(128)
  idempotencyKey: string;

  @IsOptional()
  @IsIn(['floor', 'wall'])
  targetSurface?: 'floor' | 'wall';
}

@Controller('public/tenants/:tenantSlug/visualizations')
export class PublicVisualizationsController {
  constructor(
    @InjectModel(Tenant.name) private readonly tenantModel: Model<TenantDocument>,
    private readonly engine: VisualizationEngineService,
  ) {}

  private async resolveTenantId(slug: string): Promise<string> {
    const tenant = await this.tenantModel
      .findOne({
        slug: slug.trim().toLowerCase(),
        status: { $ne: TENANT_STATUSES.SUSPENDED },
      })
      .select({ _id: 1 })
      .lean()
      .exec();
    if (!tenant) {
      throw new AppError(
        ERROR_CODES.NOT_FOUND,
        'Visualizer workspace not found',
        HttpStatus.NOT_FOUND,
      );
    }
    return tenant._id.toString();
  }

  @Post()
  @HttpCode(HttpStatus.ACCEPTED)
  async enqueue(
    @Param('tenantSlug') tenantSlug: string,
    @Body() dto: CreateVisualizationDto,
    @Req() req: Request,
  ) {
    const tenantId = await this.resolveTenantId(tenantSlug);
    const sessionToken = req.header(CUSTOMER_SESSION_HEADER)?.trim();
    const job = await this.engine.enqueueVisualization({
      tenantId,
      roomId: dto.roomId,
      productId: dto.productId,
      idempotencyKey: dto.idempotencyKey,
      targetSurface: dto.targetSurface,
      customerSessionToken: sessionToken,
      // Keep public preview free in dev until billing plans are configured in Phase 6.
      creditCost: 0,
    });
    // Trigger inline execution asynchronously so local dev works without a separate worker daemon.
    void this.engine.processJobById(job.id);
    return job;
  }

  @Get('jobs/:jobId')
  async getJob(
    @Param('tenantSlug') tenantSlug: string,
    @Param('jobId') jobId: string,
    @Req() req: Request,
  ) {
    const tenantId = await this.resolveTenantId(tenantSlug);
    return this.engine.getJobStatus(
      tenantId,
      jobId,
      req.header(CUSTOMER_SESSION_HEADER)?.trim(),
    );
  }

  @Get(':visualizationId')
  async getMeta(
    @Param('tenantSlug') tenantSlug: string,
    @Param('visualizationId') visualizationId: string,
    @Req() req: Request,
  ) {
    const tenantId = await this.resolveTenantId(tenantSlug);
    return this.engine.getVisualizationMeta(
      tenantId,
      visualizationId,
      req.header(CUSTOMER_SESSION_HEADER)?.trim(),
    );
  }

  @Get(':visualizationId/content')
  async getImage(
    @Param('tenantSlug') tenantSlug: string,
    @Param('visualizationId') visualizationId: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const tenantId = await this.resolveTenantId(tenantSlug);
    const result = await this.engine.readVisualizationBytes(
      tenantId,
      visualizationId,
      req.header(CUSTOMER_SESSION_HEADER)?.trim(),
    );
    res.setHeader('Content-Type', result.meta.mimeType);
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.status(HttpStatus.OK).send(Buffer.from(result.bytes));
  }

  @Post(':visualizationId/share')
  async share(
    @Param('tenantSlug') tenantSlug: string,
    @Param('visualizationId') visualizationId: string,
    @Req() req: Request,
  ) {
    const tenantId = await this.resolveTenantId(tenantSlug);
    return this.engine.createShareLink(
      tenantId,
      visualizationId,
      req.header(CUSTOMER_SESSION_HEADER)?.trim(),
    );
  }
}

@Controller('public/share')
export class PublicShareController {
  constructor(
    private readonly engine: VisualizationEngineService,
    @Inject(STORAGE_PROVIDER) private readonly storage: StorageProvider,
  ) {}

  @Get(':token')
  async getShared(@Param('token') token: string) {
    const shared = await this.engine.getSharedVisualization(token);
    return {
      id: shared.id,
      pipelineUsed: shared.pipelineUsed,
      provider: shared.provider,
      model: shared.model,
      disclaimerKey: shared.disclaimerKey,
      expiresAt: shared.expiresAt,
    };
  }

  @Get(':token/content')
  async getSharedImage(@Param('token') token: string, @Res() res: Response) {
    const shared = await this.engine.getSharedVisualization(token);
    const result = await this.storage.getObject(shared.tenantId, shared.storageKey);
    res.setHeader('Content-Type', result.meta.mimeType);
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.status(HttpStatus.OK).send(Buffer.from(result.bytes));
  }
}
