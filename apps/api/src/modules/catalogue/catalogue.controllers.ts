import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Request, Response } from 'express';
import type { Model } from 'mongoose';
import {
  ASSET_KINDS,
  ERROR_CODES,
  TENANT_STATUSES,
  type LeadStatus,
  type ProductStatus,
} from '@forge/shared';
import { AppError } from '../../common/app.error';
import type { TenantContext } from '../../common/tenant/tenant-context';
import {
  CurrentTenant,
  RequirePermissions,
} from '../../common/tenant/tenant.decorators';
import { TenantAuthGuard } from '../auth/guards/auth.guards';
import { PermissionsGuard } from '../rbac/guards/permissions.guard';
import { TenantContextGuard } from '../tenancy/guards/tenant-context.guard';
import { Tenant, type TenantDocument } from '../tenants/schemas/tenant.schema';
import { CatalogueService, type UploadedImageInput } from './catalogue.service';
import { CustomerFlowService } from './customer-flow.service';
import {
  CreateCategoryDto,
  CreateProductDto,
  CreateProjectDto,
  CreatePublicLeadDto,
  UpdateLeadStatusDto,
  UpdateProductDto,
  UpdateProjectDto,
  UploadAssetMetaDto,
} from './dto/catalogue.dto';

const MAX_MULTER_BYTES = 15 * 1024 * 1024;
const CUSTOMER_SESSION_HEADER = 'x-customer-session';

@Controller('categories')
@UseGuards(TenantContextGuard, PermissionsGuard)
export class CategoriesController {
  constructor(private readonly catalogue: CatalogueService) {}

  @Get()
  @RequirePermissions('catalogue:read')
  list(@CurrentTenant() ctx: TenantContext) {
    return this.catalogue.listCategoriesForTenantId(ctx.tenantId);
  }

  @Post()
  @RequirePermissions('catalogue:write')
  create(
    @CurrentTenant() ctx: TenantContext,
    @Body() dto: CreateCategoryDto,
    @Req() req: Request,
  ) {
    return this.catalogue.createTenantCategory(ctx, dto, req.requestId);
  }
}

@Controller('products')
@UseGuards(TenantContextGuard, PermissionsGuard)
export class ProductsController {
  constructor(private readonly catalogue: CatalogueService) {}

  @Get()
  @RequirePermissions('catalogue:read')
  list(
    @CurrentTenant() ctx: TenantContext,
    @Query('status') status?: ProductStatus,
    @Query('categoryId') categoryId?: string,
    @Query('limit') limit?: string,
    @Query('skip') skip?: string,
  ) {
    return this.catalogue.listProducts(ctx, {
      status,
      categoryId,
      limit: limit ? Number(limit) : undefined,
      skip: skip ? Number(skip) : undefined,
    });
  }

  @Get(':productId')
  @RequirePermissions('catalogue:read')
  get(@CurrentTenant() ctx: TenantContext, @Param('productId') productId: string) {
    return this.catalogue.getProduct(ctx, productId);
  }

  @Post()
  @RequirePermissions('catalogue:write')
  create(
    @CurrentTenant() ctx: TenantContext,
    @Body() dto: CreateProductDto,
    @Req() req: Request,
  ) {
    return this.catalogue.createProduct(ctx, dto, req.requestId);
  }

  @Patch(':productId')
  @RequirePermissions('catalogue:write')
  update(
    @CurrentTenant() ctx: TenantContext,
    @Param('productId') productId: string,
    @Body() dto: UpdateProductDto,
    @Req() req: Request,
  ) {
    return this.catalogue.updateProduct(ctx, productId, dto, req.requestId);
  }

  @Delete(':productId')
  @RequirePermissions('catalogue:write')
  remove(
    @CurrentTenant() ctx: TenantContext,
    @Param('productId') productId: string,
    @Req() req: Request,
  ) {
    return this.catalogue.deleteProduct(ctx, productId, req.requestId);
  }

  @Post(':productId/assets')
  @RequirePermissions('assets:write')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_MULTER_BYTES } }))
  uploadAsset(
    @CurrentTenant() ctx: TenantContext,
    @Param('productId') productId: string,
    @UploadedFile() file: UploadedImageInput | undefined,
    @Body() meta: UploadAssetMetaDto,
    @Req() req: Request,
  ) {
    return this.catalogue.uploadProductAsset(
      ctx,
      productId,
      file,
      meta.kind ?? ASSET_KINDS.HERO,
      req.requestId,
    );
  }
}

@Controller('assets')
@UseGuards(TenantContextGuard, PermissionsGuard)
export class AssetsController {
  constructor(private readonly catalogue: CatalogueService) {}

  @Get(':assetId/content')
  @RequirePermissions('assets:read')
  async download(
    @CurrentTenant() ctx: TenantContext,
    @Param('assetId') assetId: string,
    @Res() res: Response,
  ) {
    const result = await this.catalogue.readAssetBytes(ctx, assetId);
    res.setHeader('Content-Type', result.meta.mimeType);
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.status(HttpStatus.OK).send(Buffer.from(result.bytes));
  }
}

@Controller('rooms')
@UseGuards(TenantContextGuard, PermissionsGuard)
export class RoomsController {
  constructor(private readonly customerFlow: CustomerFlowService) {}

  @Get()
  @RequirePermissions('rooms:read')
  list(@CurrentTenant() ctx: TenantContext) {
    return this.customerFlow.listRooms(ctx);
  }

  @Get(':roomId/content')
  @RequirePermissions('rooms:read')
  async download(
    @CurrentTenant() ctx: TenantContext,
    @Param('roomId') roomId: string,
    @Res() res: Response,
  ) {
    const result = await this.customerFlow.readTenantRoomBytes(ctx, roomId);
    res.setHeader('Content-Type', result.meta.mimeType);
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.status(HttpStatus.OK).send(Buffer.from(result.bytes));
  }
}

@Controller('projects')
@UseGuards(TenantContextGuard, PermissionsGuard)
export class ProjectsController {
  constructor(private readonly customerFlow: CustomerFlowService) {}

  @Get()
  @RequirePermissions('projects:read')
  list(@CurrentTenant() ctx: TenantContext) {
    return this.customerFlow.listProjects(ctx);
  }

  @Post()
  @RequirePermissions('projects:write')
  create(
    @CurrentTenant() ctx: TenantContext,
    @Body() dto: CreateProjectDto,
    @Req() req: Request,
  ) {
    return this.customerFlow.createProject(ctx, dto, req.requestId);
  }

  @Patch(':projectId')
  @RequirePermissions('projects:write')
  update(
    @CurrentTenant() ctx: TenantContext,
    @Param('projectId') projectId: string,
    @Body() dto: UpdateProjectDto,
  ) {
    return this.customerFlow.updateProject(ctx, projectId, dto);
  }

  @Delete(':projectId')
  @RequirePermissions('projects:write')
  remove(
    @CurrentTenant() ctx: TenantContext,
    @Param('projectId') projectId: string,
    @Req() req: Request,
  ) {
    return this.customerFlow.deleteProject(ctx, projectId, req.requestId);
  }
}

@Controller('leads')
@UseGuards(TenantContextGuard, PermissionsGuard)
export class LeadsController {
  constructor(private readonly customerFlow: CustomerFlowService) {}

  @Get()
  @RequirePermissions('leads:read')
  list(@CurrentTenant() ctx: TenantContext, @Query('status') status?: LeadStatus) {
    return this.customerFlow.listLeads(ctx, status);
  }

  @Patch(':leadId/status')
  @RequirePermissions('leads:manage')
  updateStatus(
    @CurrentTenant() ctx: TenantContext,
    @Param('leadId') leadId: string,
    @Body() dto: UpdateLeadStatusDto,
    @Req() req: Request,
  ) {
    return this.customerFlow.updateLeadStatus(ctx, leadId, dto.status, req.requestId);
  }
}

@Controller('public/tenants/:tenantSlug')
export class PublicVisualizerController {
  constructor(
    @InjectModel(Tenant.name) private readonly tenantModel: Model<TenantDocument>,
    private readonly catalogue: CatalogueService,
    private readonly customerFlow: CustomerFlowService,
  ) {}

  private async resolveActiveTenantId(slug: string): Promise<string> {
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

  @Get('categories')
  async listCategories(@Param('tenantSlug') tenantSlug: string) {
    const tenantId = await this.resolveActiveTenantId(tenantSlug);
    return this.catalogue.listCategoriesForTenantId(tenantId);
  }

  @Get('products')
  async listProducts(
    @Param('tenantSlug') tenantSlug: string,
    @Query('categoryId') categoryId?: string,
  ) {
    const tenantId = await this.resolveActiveTenantId(tenantSlug);
    return this.catalogue.listPublicProducts(tenantId, categoryId);
  }

  @Get('assets/:assetId/content')
  async downloadAsset(
    @Param('tenantSlug') tenantSlug: string,
    @Param('assetId') assetId: string,
    @Res() res: Response,
  ) {
    const tenantId = await this.resolveActiveTenantId(tenantSlug);
    const result = await this.catalogue.readPublicAssetBytes(tenantId, assetId);
    res.setHeader('Content-Type', result.meta.mimeType);
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.status(HttpStatus.OK).send(Buffer.from(result.bytes));
  }

  @Post('rooms')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_MULTER_BYTES } }))
  async uploadRoom(
    @Param('tenantSlug') tenantSlug: string,
    @UploadedFile() file: UploadedImageInput | undefined,
    @Req() req: Request,
  ) {
    const tenantId = await this.resolveActiveTenantId(tenantSlug);
    const sessionToken = req.header(CUSTOMER_SESSION_HEADER)?.trim() ?? '';
    return this.customerFlow.uploadPublicRoom(tenantId, sessionToken, file);
  }

  @Get('rooms/:roomId/content')
  async downloadRoom(
    @Param('tenantSlug') tenantSlug: string,
    @Param('roomId') roomId: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const tenantId = await this.resolveActiveTenantId(tenantSlug);
    const sessionToken = req.header(CUSTOMER_SESSION_HEADER)?.trim() ?? '';
    const result = await this.customerFlow.readPublicRoomBytes(
      tenantId,
      roomId,
      sessionToken,
    );
    res.setHeader('Content-Type', result.meta.mimeType);
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.status(HttpStatus.OK).send(Buffer.from(result.bytes));
  }

  @Post('leads')
  @HttpCode(HttpStatus.CREATED)
  async submitLead(
    @Param('tenantSlug') tenantSlug: string,
    @Body() dto: CreatePublicLeadDto,
    @Req() req: Request,
  ) {
    const tenantId = await this.resolveActiveTenantId(tenantSlug);
    const sessionToken = req.header(CUSTOMER_SESSION_HEADER)?.trim();
    return this.customerFlow.submitPublicLead(tenantId, dto, sessionToken);
  }
}
