import { Types } from 'mongoose';
import {
  ASSET_KINDS,
  ERROR_CODES,
  INITIAL_CATEGORY_DEFINITIONS,
  LEAD_STATUSES,
  PRODUCT_STATUSES,
  PROJECT_STATUSES,
  type AssetKind,
  type LeadStatus,
  type PipelineType,
  type ProductStatus,
  type ProjectStatus,
} from '@forge/shared';
import { getEnv } from '@/config/env';
import { recordTenantAction } from '@/modules/audit/service';
import { getLeadModel, type ILead } from '@/modules/leads/model';
import { createTenantNotification } from '@/modules/notifications/service';
import {
  getProductAssetModel,
  getProductModel,
  type IProduct,
  type IProductAsset,
} from '@/modules/products/model';
import {
  getProjectModel,
  getRoomModel,
  type IProject,
  type IRoom,
} from '@/modules/rooms/model';
import { connectMongo } from '@/server/database/mongo';
import {
  BaseTenantScopedRepository,
  type TenantContext,
} from '@/server/repositories/base';
import { AppError } from '@/server/security/app-error';
import { sha256Hex } from '@/server/security/crypto';
import { validateUploadedImage } from '@/server/security/image-validation';
import { getStorageProvider } from '@/server/storage';
import { getCategoryModel } from './model';

export const productsRepo = new BaseTenantScopedRepository<IProduct>(getProductModel);
export const productAssetsRepo = new BaseTenantScopedRepository<IProductAsset>(getProductAssetModel);
export const roomsRepo = new BaseTenantScopedRepository<IRoom>(getRoomModel);
export const projectsRepo = new BaseTenantScopedRepository<IProject>(getProjectModel);
export const leadsRepo = new BaseTenantScopedRepository<ILead>(getLeadModel);

function makePublicReadCtx(tenantId: string): TenantContext {
  return {
    tenantId,
    userId: null,
    membershipId: null,
    roleId: null,
    roleName: 'public_visualizer',
    permissions: new Set(['catalogue:read', 'assets:read', 'rooms:write']),
    authSource: 'session',
  };
}

function mapProduct(p: {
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

export async function ensureGlobalCategories(): Promise<void> {
  await connectMongo();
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
  await getCategoryModel().bulkWrite(ops);
}

export async function listCategoriesForTenantId(tenantId: string) {
  await ensureGlobalCategories();
  const items = await getCategoryModel()
    .find({ active: true, $or: [{ tenantId: null }, { tenantId: new Types.ObjectId(tenantId) }] })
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

export async function createTenantCategory(
  ctx: TenantContext,
  input: { name: string; slug: string; pipelineType: PipelineType },
  requestId?: string,
) {
  await connectMongo();
  const slug = input.slug.trim().toLowerCase();
  const tenantObjectId = new Types.ObjectId(ctx.tenantId);
  const existing = await getCategoryModel().findOne({ tenantId: tenantObjectId, slug }).lean().exec();
  if (existing) {
    throw new AppError(ERROR_CODES.CONFLICT, 'Category slug already exists in this workspace', 409);
  }
  const created = await getCategoryModel().create({
    tenantId: tenantObjectId,
    slug,
    name: input.name.trim(),
    pipelineType: input.pipelineType,
    sortOrder: 100,
    active: true,
  });
  await recordTenantAction(ctx, {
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

async function assertCategoryAccessible(tenantId: string, categoryId: string) {
  if (!Types.ObjectId.isValid(categoryId)) {
    throw new AppError(ERROR_CODES.BAD_REQUEST, 'Invalid categoryId', 400);
  }
  const category = await getCategoryModel()
    .findOne({
      _id: new Types.ObjectId(categoryId),
      active: true,
      $or: [{ tenantId: null }, { tenantId: new Types.ObjectId(tenantId) }],
    })
    .lean()
    .exec();
  if (!category) {
    throw new AppError(ERROR_CODES.FORBIDDEN, 'Category is not available to this tenant', 403);
  }
  return category;
}

export async function createProduct(
  ctx: TenantContext,
  input: {
    categoryId: string;
    sku: string;
    name: string;
    description?: string;
    attributes?: Record<string, unknown>;
    tags?: string[];
    status?: ProductStatus;
  },
  requestId?: string,
) {
  await connectMongo();
  await assertCategoryAccessible(ctx.tenantId, input.categoryId);
  const sku = input.sku.trim().toUpperCase();
  if (await productsRepo.findOne(ctx, { sku })) {
    throw new AppError(ERROR_CODES.CONFLICT, 'A product with this SKU already exists in this workspace', 409);
  }
  const created = await productsRepo.create(ctx, {
    categoryId: new Types.ObjectId(input.categoryId),
    sku,
    name: input.name.trim(),
    description: input.description?.trim() ?? '',
    attributes: input.attributes ?? {},
    primaryAssetId: null,
    status: input.status ?? PRODUCT_STATUSES.DRAFT,
    tags: (input.tags ?? []).map((t) => t.trim().toLowerCase()).filter(Boolean),
  });
  await recordTenantAction(ctx, {
    action: 'product.created',
    resourceType: 'product',
    resourceId: created._id.toString(),
    metadata: { sku: created.sku, status: created.status },
    requestId,
  });
  return mapProduct(created);
}

export async function listProducts(
  ctx: TenantContext,
  filter: { status?: ProductStatus; categoryId?: string; limit?: number; skip?: number } = {},
) {
  await connectMongo();
  const query: Record<string, unknown> = {};
  if (filter.status) query.status = filter.status;
  if (filter.categoryId && Types.ObjectId.isValid(filter.categoryId)) {
    query.categoryId = new Types.ObjectId(filter.categoryId);
  }
  const limit = Math.min(Math.max(filter.limit ?? 50, 1), 100);
  const skip = Math.max(filter.skip ?? 0, 0);
  const [items, total] = await Promise.all([
    productsRepo.findMany(ctx, query, { sort: { createdAt: -1 }, limit, skip }),
    productsRepo.count(ctx, query),
  ]);
  return { items: items.map(mapProduct), total, limit, skip };
}

export async function getProduct(ctx: TenantContext, productId: string) {
  await connectMongo();
  const product = await productsRepo.findById(ctx, productId);
  if (!product) throw new AppError(ERROR_CODES.NOT_FOUND, 'Product not found', 404);
  return mapProduct(product);
}

export async function updateProduct(
  ctx: TenantContext,
  productId: string,
  input: {
    categoryId?: string;
    name?: string;
    description?: string;
    attributes?: Record<string, unknown>;
    tags?: string[];
    status?: ProductStatus;
  },
  requestId?: string,
) {
  await connectMongo();
  const updates: Record<string, unknown> = {};
  if (input.categoryId) {
    await assertCategoryAccessible(ctx.tenantId, input.categoryId);
    updates.categoryId = new Types.ObjectId(input.categoryId);
  }
  if (input.name !== undefined) updates.name = input.name.trim();
  if (input.description !== undefined) updates.description = input.description.trim();
  if (input.attributes !== undefined) updates.attributes = input.attributes;
  if (input.tags !== undefined) {
    updates.tags = input.tags.map((t) => t.trim().toLowerCase()).filter(Boolean);
  }
  if (input.status !== undefined) updates.status = input.status;

  const updated = await productsRepo.updateById(ctx, productId, { $set: updates });
  if (!updated) throw new AppError(ERROR_CODES.NOT_FOUND, 'Product not found', 404);
  await recordTenantAction(ctx, {
    action: 'product.updated',
    resourceType: 'product',
    resourceId: productId,
    metadata: { fields: Object.keys(updates) },
    requestId,
  });
  return mapProduct(updated);
}

export async function deleteProduct(ctx: TenantContext, productId: string, requestId?: string) {
  await connectMongo();
  const existing = await productsRepo.findById(ctx, productId);
  if (!existing) throw new AppError(ERROR_CODES.NOT_FOUND, 'Product not found', 404);
  const storage = getStorageProvider();
  const assets = await productAssetsRepo.findMany(ctx, { productId: existing._id });
  for (const asset of assets) {
    await storage.deleteObject(ctx.tenantId, asset.storageKey);
    await productAssetsRepo.deleteById(ctx, asset._id.toString());
  }
  await productsRepo.deleteById(ctx, productId);
  await recordTenantAction(ctx, {
    action: 'product.deleted',
    resourceType: 'product',
    resourceId: productId,
    metadata: { sku: existing.sku, removedAssets: assets.length },
    requestId,
  });
  return { deleted: true, id: productId };
}

export async function uploadProductAsset(
  ctx: TenantContext,
  productId: string,
  file: { buffer: Uint8Array; originalname: string } | undefined,
  kind: AssetKind = ASSET_KINDS.HERO,
  requestId?: string,
) {
  await connectMongo();
  if (!ctx.userId) throw new AppError(ERROR_CODES.FORBIDDEN, 'User session required', 403);
  const product = await productsRepo.findById(ctx, productId);
  if (!product) throw new AppError(ERROR_CODES.NOT_FOUND, 'Product not found', 404);

  const validated = validateUploadedImage(file?.buffer, getEnv().MAX_UPLOAD_BYTES);
  const stored = await getStorageProvider().putObject({
    tenantId: ctx.tenantId,
    category: 'products',
    filenameHint: file?.originalname ?? 'asset',
    mimeType: validated.mimeType,
    bytes: validated.bytes,
  });

  const asset = await productAssetsRepo.create(ctx, {
    productId: product._id,
    kind,
    storageKey: stored.key,
    mimeType: stored.mimeType,
    bytes: stored.bytes,
    checksumSha256: stored.checksumSha256,
    uploadedByUserId: new Types.ObjectId(ctx.userId),
  });
  if (!product.primaryAssetId) {
    await productsRepo.updateById(ctx, productId, { $set: { primaryAssetId: asset._id } });
  }
  await recordTenantAction(ctx, {
    action: 'product_asset.uploaded',
    resourceType: 'product_asset',
    resourceId: asset._id.toString(),
    metadata: { productId, kind, mimeType: stored.mimeType, bytes: stored.bytes },
    requestId,
  });
  return { id: asset._id.toString(), productId, kind: asset.kind, mimeType: asset.mimeType, bytes: asset.bytes };
}

export async function readAssetBytes(ctx: TenantContext, assetId: string) {
  await connectMongo();
  const asset = await productAssetsRepo.findById(ctx, assetId);
  if (!asset) throw new AppError(ERROR_CODES.NOT_FOUND, 'Asset not found', 404);
  return getStorageProvider().getObject(ctx.tenantId, asset.storageKey);
}

export async function listPublicProducts(tenantId: string, categoryId?: string) {
  await connectMongo();
  const publicCtx = makePublicReadCtx(tenantId);
  const query: Record<string, unknown> = { status: PRODUCT_STATUSES.ACTIVE };
  if (categoryId && Types.ObjectId.isValid(categoryId)) {
    query.categoryId = new Types.ObjectId(categoryId);
  }
  const items = await productsRepo.findMany(publicCtx, query, { sort: { createdAt: -1 }, limit: 100 });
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

export async function readPublicAssetBytes(tenantId: string, assetId: string) {
  await connectMongo();
  const publicCtx = makePublicReadCtx(tenantId);
  const asset = await productAssetsRepo.findById(publicCtx, assetId);
  if (!asset) throw new AppError(ERROR_CODES.NOT_FOUND, 'Asset not found', 404);
  const product = await productsRepo.findById(publicCtx, asset.productId.toString());
  if (!product || product.status !== PRODUCT_STATUSES.ACTIVE) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 'Asset not found', 404);
  }
  return getStorageProvider().getObject(tenantId, asset.storageKey);
}

async function verifyTenantProductIds(
  ctx: TenantContext,
  rawIds: string[],
  requireActive: boolean,
): Promise<Types.ObjectId[]> {
  const unique = [...new Set(rawIds.filter(Boolean))];
  const verified: Types.ObjectId[] = [];
  for (const id of unique) {
    const product = await productsRepo.findById(ctx, id);
    if (!product || (requireActive && product.status !== PRODUCT_STATUSES.ACTIVE)) {
      throw new AppError(ERROR_CODES.FORBIDDEN, 'Referenced product is not available for this tenant', 403);
    }
    verified.push(product._id);
  }
  return verified;
}

export async function uploadPublicRoom(
  tenantId: string,
  customerSessionToken: string,
  file: { buffer: Uint8Array; originalname: string } | undefined,
) {
  await connectMongo();
  if (!customerSessionToken || customerSessionToken.length < 16) {
    throw new AppError(ERROR_CODES.BAD_REQUEST, 'A valid customer session token is required', 400);
  }
  const validated = validateUploadedImage(file?.buffer, getEnv().MAX_UPLOAD_BYTES);
  const stored = await getStorageProvider().putObject({
    tenantId,
    category: 'rooms',
    filenameHint: file?.originalname ?? 'room',
    mimeType: validated.mimeType,
    bytes: validated.bytes,
  });
  const room = await roomsRepo.create(makePublicReadCtx(tenantId), {
    customerSessionHash: sha256Hex(customerSessionToken),
    ownerUserId: null,
    storageKey: stored.key,
    mimeType: stored.mimeType,
    bytes: stored.bytes,
    checksumSha256: stored.checksumSha256,
    analysisCache: null,
  });
  return { id: room._id.toString(), mimeType: room.mimeType, bytes: room.bytes };
}

export async function readPublicRoomBytes(
  tenantId: string,
  roomId: string,
  customerSessionToken: string,
) {
  await connectMongo();
  const room = await roomsRepo.findById(makePublicReadCtx(tenantId), roomId);
  if (
    !room ||
    !room.customerSessionHash ||
    room.customerSessionHash !== sha256Hex(customerSessionToken)
  ) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 'Room photo not found', 404);
  }
  return getStorageProvider().getObject(tenantId, room.storageKey);
}

export async function listRooms(ctx: TenantContext) {
  await connectMongo();
  const rooms = await roomsRepo.findMany(ctx, {}, { sort: { createdAt: -1 } });
  return rooms.map((r) => ({
    id: r._id.toString(),
    mimeType: r.mimeType,
    bytes: r.bytes,
    createdAt: r.createdAt ?? null,
  }));
}

export async function readTenantRoomBytes(ctx: TenantContext, roomId: string) {
  await connectMongo();
  const room = await roomsRepo.findById(ctx, roomId);
  if (!room) throw new AppError(ERROR_CODES.NOT_FOUND, 'Room photo not found', 404);
  return getStorageProvider().getObject(ctx.tenantId, room.storageKey);
}

export async function createProject(
  ctx: TenantContext,
  input: { name: string; roomId?: string; productIds?: string[]; notes?: string },
  requestId?: string,
) {
  await connectMongo();
  let roomObjectId: Types.ObjectId | null = null;
  if (input.roomId) {
    const room = await roomsRepo.findById(ctx, input.roomId);
    if (!room) throw new AppError(ERROR_CODES.NOT_FOUND, 'Room not found in this tenant', 404);
    roomObjectId = room._id;
  }
  const productIds = await verifyTenantProductIds(ctx, input.productIds ?? [], false);
  const created = await projectsRepo.create(ctx, {
    name: input.name.trim(),
    roomId: roomObjectId,
    productIds,
    ownerUserId: ctx.userId ? new Types.ObjectId(ctx.userId) : null,
    status: PROJECT_STATUSES.ACTIVE,
    notes: input.notes?.trim() ?? '',
  });
  await recordTenantAction(ctx, {
    action: 'project.created',
    resourceType: 'project',
    resourceId: created._id.toString(),
    requestId,
  });
  return {
    id: created._id.toString(),
    name: created.name,
    roomId: created.roomId ? created.roomId.toString() : null,
    productIds: created.productIds.map((id) => id.toString()),
    status: created.status,
    notes: created.notes,
  };
}

export async function listProjects(ctx: TenantContext) {
  await connectMongo();
  const items = await projectsRepo.findMany(ctx, {}, { sort: { createdAt: -1 } });
  return items.map((p) => ({
    id: p._id.toString(),
    name: p.name,
    roomId: p.roomId ? p.roomId.toString() : null,
    productIds: p.productIds.map((id) => id.toString()),
    status: p.status,
    notes: p.notes,
  }));
}

export async function updateProject(
  ctx: TenantContext,
  projectId: string,
  input: { name?: string; status?: ProjectStatus; notes?: string },
) {
  await connectMongo();
  const updates: Record<string, unknown> = {};
  if (input.name !== undefined) updates.name = input.name.trim();
  if (input.status !== undefined) updates.status = input.status;
  if (input.notes !== undefined) updates.notes = input.notes.trim();
  const updated = await projectsRepo.updateById(ctx, projectId, { $set: updates });
  if (!updated) throw new AppError(ERROR_CODES.NOT_FOUND, 'Project not found', 404);
  return { id: updated._id.toString(), name: updated.name, status: updated.status, notes: updated.notes };
}

export async function deleteProject(ctx: TenantContext, projectId: string, requestId?: string) {
  await connectMongo();
  const deleted = await projectsRepo.deleteById(ctx, projectId);
  if (!deleted) throw new AppError(ERROR_CODES.NOT_FOUND, 'Project not found', 404);
  await recordTenantAction(ctx, {
    action: 'project.deleted',
    resourceType: 'project',
    resourceId: projectId,
    requestId,
  });
  return { deleted: true, id: projectId };
}

export async function submitPublicLead(
  tenantId: string,
  input: {
    customerName: string;
    customerEmail: string;
    customerPhone?: string;
    message?: string;
    roomId?: string;
    productIds?: string[];
  },
  customerSessionToken?: string,
) {
  await connectMongo();
  const ctx = makePublicReadCtx(tenantId);
  let roomObjectId: Types.ObjectId | null = null;
  if (input.roomId) {
    const room = await roomsRepo.findById(ctx, input.roomId);
    if (!room) throw new AppError(ERROR_CODES.FORBIDDEN, 'Referenced room is invalid', 403);
    if (
      customerSessionToken &&
      room.customerSessionHash &&
      room.customerSessionHash !== sha256Hex(customerSessionToken)
    ) {
      throw new AppError(ERROR_CODES.FORBIDDEN, 'Referenced room is invalid', 403);
    }
    roomObjectId = room._id;
  }
  const productIds = await verifyTenantProductIds(ctx, input.productIds ?? [], true);
  const created = await leadsRepo.create(ctx, {
    projectId: null,
    roomId: roomObjectId,
    productIds,
    customerName: input.customerName.trim(),
    customerEmail: input.customerEmail.trim().toLowerCase(),
    customerPhone: input.customerPhone?.trim() || null,
    message: input.message?.trim() ?? '',
    status: LEAD_STATUSES.NEW,
  });
  await createTenantNotification({
    tenantId,
    type: 'lead.created',
    title: `New enquiry from ${created.customerName}`,
    body: created.customerEmail,
    resourceType: 'lead',
    resourceId: created._id.toString(),
  });
  return { id: created._id.toString(), status: created.status };
}

export async function listLeads(ctx: TenantContext, status?: LeadStatus) {
  await connectMongo();
  const items = await leadsRepo.findMany(ctx, status ? { status } : {}, { sort: { createdAt: -1 } });
  return items.map((l) => ({
    id: l._id.toString(),
    customerName: l.customerName,
    customerEmail: l.customerEmail,
    customerPhone: l.customerPhone,
    message: l.message,
    roomId: l.roomId ? l.roomId.toString() : null,
    productIds: l.productIds.map((id) => id.toString()),
    status: l.status,
    createdAt: l.createdAt ?? null,
  }));
}

export async function updateLeadStatus(
  ctx: TenantContext,
  leadId: string,
  status: LeadStatus,
  requestId?: string,
) {
  await connectMongo();
  const updated = await leadsRepo.updateById(ctx, leadId, { $set: { status } });
  if (!updated) throw new AppError(ERROR_CODES.NOT_FOUND, 'Lead not found', 404);
  await recordTenantAction(ctx, {
    action: 'lead.status_updated',
    resourceType: 'lead',
    resourceId: leadId,
    metadata: { status },
    requestId,
  });
  return { id: updated._id.toString(), status: updated.status };
}
