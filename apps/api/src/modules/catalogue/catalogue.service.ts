import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types, type Model } from 'mongoose';
import {
  ASSET_KINDS,
  ERROR_CODES,
  INITIAL_CATEGORY_DEFINITIONS,
  PRODUCT_STATUSES,
  type AssetKind,
  type ProductStatus,
  type StorageProvider,
} from '@forge/shared';
import { AppError } from '../../common/app.error';
import { validateUploadedImage } from '../../common/image-validation.util';
import type { TenantContext } from '../../common/tenant/tenant-context';
import { EnvService } from '../../config/env.service';
import { STORAGE_PROVIDER } from '../../storage/storage.tokens';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import {
  ProductAssetsRepository,
  ProductsRepository,
} from './catalogue.repositories';
import type {
  CreateCategoryDto,
  CreateProductDto,
  UpdateProductDto,
} from './dto/catalogue.dto';
import { Category, type CategoryDocument } from './schemas/category.schema';

export interface UploadedImageInput {
  buffer: Buffer;
  originalname: string;
}

@Injectable()
export class CatalogueService {
  constructor(
    @InjectModel(Category.name) private readonly categoryModel: Model<CategoryDocument>,
    private readonly productsRepo: ProductsRepository,
    private readonly assetsRepo: ProductAssetsRepository,
    @Inject(STORAGE_PROVIDER) private readonly storage: StorageProvider,
    private readonly env: EnvService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  async ensureGlobalCategories(): Promise<void> {
    const ops = INITIAL_CATEGORY_DEFINITIONS.map((def) => ({
      updateOne: {
        filter: { tenantId: null, slug: def.slug },
        update: {
          $setOnInsert: {
            tenantId: null,
            slug: def.slug,
            name: def.name,
            pipelineType: def.pipelineType,
            sortOrder: def.sortOrder,
            active: true,
          },
        },
        upsert: true,
      },
    }));
    await this.categoryModel.bulkWrite(ops);
  }

  async listCategoriesForTenantId(tenantId: string) {
    await this.ensureGlobalCategories();
    const tenantObjectId = new Types.ObjectId(tenantId);
    const items = await this.categoryModel
      .find({
        active: true,
        $or: [{ tenantId: null }, { tenantId: tenantObjectId }],
      })
      .sort({ sortOrder: 1, name: 1 })
      .lean()
      .exec();

    return items.map((c) => ({
      id: c._id.toString(),
      slug: c.slug,
      name: c.name,
      pipelineType: c.pipelineType,
      isGlobal: c.tenantId === null,
      sortOrder: c.sortOrder,
    }));
  }

  async createTenantCategory(ctx: TenantContext, dto: CreateCategoryDto, requestId?: string) {
    const slug = dto.slug.trim().toLowerCase();
    const tenantObjectId = new Types.ObjectId(ctx.tenantId);
    const existing = await this.categoryModel
      .findOne({ tenantId: tenantObjectId, slug })
      .lean()
      .exec();
    if (existing) {
      throw new AppError(
        ERROR_CODES.CONFLICT,
        'Category slug already exists in this workspace',
        HttpStatus.CONFLICT,
      );
    }

    const created = await this.categoryModel.create({
      tenantId: tenantObjectId,
      slug,
      name: dto.name.trim(),
      pipelineType: dto.pipelineType,
      sortOrder: 100,
      active: true,
    });

    await this.auditLogs.recordTenantAction(ctx, {
      action: 'category.created',
      resourceType: 'category',
      resourceId: created._id.toString(),
      metadata: { slug: created.slug, pipelineType: created.pipelineType },
      requestId,
    });

    return {
      id: created._id.toString(),
      slug: created.slug,
      name: created.name,
      pipelineType: created.pipelineType,
      isGlobal: false,
    };
  }

  private async assertCategoryAccessible(tenantId: string, categoryId: string) {
    if (!Types.ObjectId.isValid(categoryId)) {
      throw new AppError(ERROR_CODES.BAD_REQUEST, 'Invalid categoryId', HttpStatus.BAD_REQUEST);
    }
    const category = await this.categoryModel
      .findOne({
        _id: new Types.ObjectId(categoryId),
        active: true,
        $or: [{ tenantId: null }, { tenantId: new Types.ObjectId(tenantId) }],
      })
      .lean()
      .exec();
    if (!category) {
      throw new AppError(
        ERROR_CODES.FORBIDDEN,
        'Category is not available to this tenant',
        HttpStatus.FORBIDDEN,
      );
    }
    return category;
  }

  async createProduct(ctx: TenantContext, dto: CreateProductDto, requestId?: string) {
    await this.assertCategoryAccessible(ctx.tenantId, dto.categoryId);
    const sku = dto.sku.trim().toUpperCase();
    const duplicate = await this.productsRepo.findOne(ctx, { sku });
    if (duplicate) {
      throw new AppError(
        ERROR_CODES.CONFLICT,
        'A product with this SKU already exists in this workspace',
        HttpStatus.CONFLICT,
      );
    }

    const created = await this.productsRepo.create(ctx, {
      categoryId: new Types.ObjectId(dto.categoryId),
      sku,
      name: dto.name.trim(),
      description: dto.description?.trim() ?? '',
      attributes: dto.attributes ?? {},
      primaryAssetId: null,
      status: dto.status ?? PRODUCT_STATUSES.DRAFT,
      tags: (dto.tags ?? []).map((t) => t.trim().toLowerCase()).filter(Boolean),
    });

    await this.auditLogs.recordTenantAction(ctx, {
      action: 'product.created',
      resourceType: 'product',
      resourceId: created._id.toString(),
      metadata: { sku: created.sku, status: created.status },
      requestId,
    });

    return this.mapProduct(created);
  }

  async listProducts(
    ctx: TenantContext,
    filter: { status?: ProductStatus; categoryId?: string; limit?: number; skip?: number } = {},
  ) {
    const query: Record<string, unknown> = {};
    if (filter.status) query.status = filter.status;
    if (filter.categoryId && Types.ObjectId.isValid(filter.categoryId)) {
      query.categoryId = new Types.ObjectId(filter.categoryId);
    }
    const limit = Math.min(Math.max(filter.limit ?? 50, 1), 100);
    const skip = Math.max(filter.skip ?? 0, 0);

    const [items, total] = await Promise.all([
      this.productsRepo.findMany(ctx, query, { sort: { createdAt: -1 }, limit, skip }),
      this.productsRepo.count(ctx, query),
    ]);

    return {
      items: items.map((p) => this.mapProduct(p)),
      total,
      limit,
      skip,
    };
  }

  async getProduct(ctx: TenantContext, productId: string) {
    const product = await this.productsRepo.findById(ctx, productId);
    if (!product) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Product not found', HttpStatus.NOT_FOUND);
    }
    return this.mapProduct(product);
  }

  async updateProduct(
    ctx: TenantContext,
    productId: string,
    dto: UpdateProductDto,
    requestId?: string,
  ) {
    const updates: Record<string, unknown> = {};
    if (dto.categoryId) {
      await this.assertCategoryAccessible(ctx.tenantId, dto.categoryId);
      updates.categoryId = new Types.ObjectId(dto.categoryId);
    }
    if (dto.name !== undefined) updates.name = dto.name.trim();
    if (dto.description !== undefined) updates.description = dto.description.trim();
    if (dto.attributes !== undefined) updates.attributes = dto.attributes;
    if (dto.tags !== undefined) {
      updates.tags = dto.tags.map((t) => t.trim().toLowerCase()).filter(Boolean);
    }
    if (dto.status !== undefined) updates.status = dto.status;

    const updated = await this.productsRepo.updateById(ctx, productId, { $set: updates });
    if (!updated) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Product not found', HttpStatus.NOT_FOUND);
    }

    await this.auditLogs.recordTenantAction(ctx, {
      action: 'product.updated',
      resourceType: 'product',
      resourceId: productId,
      metadata: { fields: Object.keys(updates) },
      requestId,
    });

    return this.mapProduct(updated);
  }

  async deleteProduct(ctx: TenantContext, productId: string, requestId?: string) {
    const existing = await this.productsRepo.findById(ctx, productId);
    if (!existing) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Product not found', HttpStatus.NOT_FOUND);
    }

    const assets = await this.assetsRepo.findMany(ctx, { productId: existing._id });
    for (const asset of assets) {
      await this.storage.deleteObject(ctx.tenantId, asset.storageKey);
      await this.assetsRepo.deleteById(ctx, asset._id.toString());
    }

    await this.productsRepo.deleteById(ctx, productId);
    await this.auditLogs.recordTenantAction(ctx, {
      action: 'product.deleted',
      resourceType: 'product',
      resourceId: productId,
      metadata: { sku: existing.sku, removedAssets: assets.length },
      requestId,
    });

    return { deleted: true, id: productId };
  }

  async uploadProductAsset(
    ctx: TenantContext,
    productId: string,
    file: UploadedImageInput | undefined,
    kind: AssetKind = ASSET_KINDS.HERO,
    requestId?: string,
  ) {
    if (!ctx.userId) {
      throw new AppError(ERROR_CODES.FORBIDDEN, 'User session required', HttpStatus.FORBIDDEN);
    }

    const product = await this.productsRepo.findById(ctx, productId);
    if (!product) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Product not found', HttpStatus.NOT_FOUND);
    }

    const validated = validateUploadedImage(file?.buffer, this.env.all.MAX_UPLOAD_BYTES);
    const stored = await this.storage.putObject({
      tenantId: ctx.tenantId,
      category: 'products',
      filenameHint: file?.originalname ?? 'asset',
      mimeType: validated.mimeType,
      bytes: validated.bytes,
    });

    const asset = await this.assetsRepo.create(ctx, {
      productId: product._id,
      kind,
      storageKey: stored.key,
      mimeType: stored.mimeType,
      bytes: stored.bytes,
      checksumSha256: stored.checksumSha256,
      uploadedByUserId: new Types.ObjectId(ctx.userId),
    });

    if (!product.primaryAssetId) {
      await this.productsRepo.updateById(ctx, productId, {
        $set: { primaryAssetId: asset._id },
      });
    }

    await this.auditLogs.recordTenantAction(ctx, {
      action: 'product_asset.uploaded',
      resourceType: 'product_asset',
      resourceId: asset._id.toString(),
      metadata: { productId, kind, mimeType: stored.mimeType, bytes: stored.bytes },
      requestId,
    });

    return {
      id: asset._id.toString(),
      productId,
      kind: asset.kind,
      mimeType: asset.mimeType,
      bytes: asset.bytes,
    };
  }

  async readAssetBytes(ctx: TenantContext, assetId: string) {
    const asset = await this.assetsRepo.findById(ctx, assetId);
    if (!asset) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Asset not found', HttpStatus.NOT_FOUND);
    }
    return this.storage.getObject(ctx.tenantId, asset.storageKey);
  }

  /**
   * Public storefront list: returns ONLY ACTIVE products for an active tenant.
   */
  async listPublicProducts(tenantId: string, categoryId?: string) {
    const publicCtx = this.makePublicReadContext(tenantId);
    const query: Record<string, unknown> = { status: PRODUCT_STATUSES.ACTIVE };
    if (categoryId && Types.ObjectId.isValid(categoryId)) {
      query.categoryId = new Types.ObjectId(categoryId);
    }
    const items = await this.productsRepo.findMany(publicCtx, query, {
      sort: { createdAt: -1 },
      limit: 100,
    });
    return items.map((p) => ({
      id: p._id.toString(),
      categoryId: p.categoryId.toString(),
      sku: p.sku,
      name: p.name,
      description: p.description,
      attributes: p.attributes,
      primaryAssetId: p.primaryAssetId ? p.primaryAssetId.toString() : null,
      tags: p.tags,
    }));
  }

  /**
   * Public storefront asset stream: allowed ONLY if the asset belongs to this
   * tenant AND its parent product is currently ACTIVE.
   */
  async readPublicAssetBytes(tenantId: string, assetId: string) {
    const publicCtx = this.makePublicReadContext(tenantId);
    const asset = await this.assetsRepo.findById(publicCtx, assetId);
    if (!asset) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Asset not found', HttpStatus.NOT_FOUND);
    }
    const product = await this.productsRepo.findById(publicCtx, asset.productId.toString());
    if (!product || product.status !== PRODUCT_STATUSES.ACTIVE) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Asset not found', HttpStatus.NOT_FOUND);
    }
    return this.storage.getObject(tenantId, asset.storageKey);
  }

  private makePublicReadContext(tenantId: string): TenantContext {
    return {
      tenantId,
      userId: null,
      membershipId: null,
      roleId: null,
      roleName: 'public_visualizer',
      permissions: new Set(['catalogue:read', 'assets:read']),
      authSource: 'session',
    };
  }

  private mapProduct(p: {
    _id: Types.ObjectId;
    categoryId: Types.ObjectId;
    sku: string;
    name: string;
    description: string;
    attributes: Record<string, unknown>;
    primaryAssetId: Types.ObjectId | null;
    status: ProductStatus;
    tags: string[];
  }) {
    return {
      id: p._id.toString(),
      categoryId: p.categoryId.toString(),
      sku: p.sku,
      name: p.name,
      description: p.description,
      attributes: p.attributes,
      primaryAssetId: p.primaryAssetId ? p.primaryAssetId.toString() : null,
      status: p.status,
      tags: p.tags,
    };
  }
}
