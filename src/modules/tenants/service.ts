import { Types } from 'mongoose';
import {
  ERROR_CODES,
  MEMBERSHIP_STATUSES,
  TENANT_STATUSES,
  type TenantPermission,
} from '@forge/shared';
import { recordTenantAction } from '@/modules/audit/service';
import { getMembershipModel } from '@/modules/memberships/model';
import { seedDefaultTenantRoles } from '@/modules/rbac/service';
import { connectMongo, runInTransaction } from '@/server/database/mongo';
import type { TenantContext } from '@/server/repositories/base';
import { AppError } from '@/server/security/app-error';
import { getTenantModel } from './model';

export async function createTenantWithOwner(
  userId: string,
  input: { name: string; slug: string },
  requestId?: string,
) {
  await connectMongo();
  const slug = input.slug.trim().toLowerCase();
  const existing = await getTenantModel().findOne({ slug }).lean().exec();
  if (existing) {
    throw new AppError(ERROR_CODES.CONFLICT, 'A workspace with this slug already exists', 409);
  }

  return runInTransaction(async (session) => {
    const [tenant] = await getTenantModel().create(
      [
        {
          slug,
          name: input.name.trim(),
          status: TENANT_STATUSES.TRIAL,
          createdByUserId: new Types.ObjectId(userId),
        },
      ],
      { session },
    );
    if (!tenant) throw new Error('Failed to create tenant');

    const { ownerRole } = await seedDefaultTenantRoles(tenant._id.toString(), session);
    const [membership] = await getMembershipModel().create(
      [
        {
          tenantId: tenant._id,
          userId: new Types.ObjectId(userId),
          roleId: ownerRole._id,
          status: MEMBERSHIP_STATUSES.ACTIVE,
          invitedByUserId: new Types.ObjectId(userId),
        },
      ],
      { session },
    );
    if (!membership) throw new Error('Failed to create owner membership');

    const ownerCtx: TenantContext = {
      tenantId: tenant._id.toString(),
      userId,
      membershipId: membership._id.toString(),
      roleId: ownerRole._id.toString(),
      roleName: ownerRole.name,
      permissions: new Set(ownerRole.permissions as TenantPermission[]),
      authSource: 'session',
    };

    await recordTenantAction(ownerCtx, {
      action: 'tenant.created',
      resourceType: 'tenant',
      resourceId: tenant._id.toString(),
      metadata: { slug: tenant.slug, name: tenant.name },
      requestId,
      session,
    });

    return {
      id: tenant._id.toString(),
      slug: tenant.slug,
      name: tenant.name,
      status: tenant.status,
      branding: tenant.branding,
    };
  });
}

export async function listMyTenants(userId: string) {
  await connectMongo();
  const memberships = await getMembershipModel()
    .find({ userId: new Types.ObjectId(userId), status: MEMBERSHIP_STATUSES.ACTIVE })
    .lean()
    .exec();
  if (memberships.length === 0) return [];

  const tenants = await getTenantModel()
    .find({ _id: { $in: memberships.map((m) => m.tenantId) } })
    .lean()
    .exec();
  const byId = new Map(tenants.map((t) => [t._id.toString(), t]));

  return memberships
    .map((m) => {
      const t = byId.get(m.tenantId.toString());
      if (!t) return null;
      return {
        id: t._id.toString(),
        slug: t.slug,
        name: t.name,
        status: t.status,
        branding: t.branding,
        membershipId: m._id.toString(),
      };
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null);
}

export async function getCurrentTenant(ctx: TenantContext) {
  await connectMongo();
  const tenant = await getTenantModel().findById(ctx.tenantId).lean().exec();
  if (!tenant) throw new AppError(ERROR_CODES.NOT_FOUND, 'Tenant not found', 404);
  return {
    id: tenant._id.toString(),
    slug: tenant.slug,
    name: tenant.name,
    status: tenant.status,
    branding: tenant.branding,
    settings: tenant.settings,
  };
}

export async function updateCurrentTenant(
  ctx: TenantContext,
  input: { name?: string; primaryColor?: string; accentColor?: string },
  requestId?: string,
) {
  await connectMongo();
  const updates: Record<string, unknown> = {};
  if (input.name !== undefined) updates.name = input.name.trim();
  if (input.primaryColor !== undefined) updates['branding.primaryColor'] = input.primaryColor;
  if (input.accentColor !== undefined) updates['branding.accentColor'] = input.accentColor;

  const updated = await getTenantModel()
    .findByIdAndUpdate(
      ctx.tenantId,
      { $set: updates },
      { returnDocument: 'after', runValidators: true },
    )
    .lean()
    .exec();
  if (!updated) throw new AppError(ERROR_CODES.NOT_FOUND, 'Tenant not found', 404);

  await recordTenantAction(ctx, {
    action: 'tenant.updated',
    resourceType: 'tenant',
    resourceId: ctx.tenantId,
    metadata: { fields: Object.keys(updates) },
    requestId,
  });

  return {
    id: updated._id.toString(),
    slug: updated.slug,
    name: updated.name,
    status: updated.status,
    branding: updated.branding,
    settings: updated.settings,
  };
}

export async function resolveActiveTenantIdBySlug(slug: string): Promise<string> {
  await connectMongo();
  const tenant = await getTenantModel()
    .findOne({ slug: slug.trim().toLowerCase(), status: { $ne: TENANT_STATUSES.SUSPENDED } })
    .select({ _id: 1 })
    .lean()
    .exec();
  if (!tenant) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 'Visualizer workspace not found', 404);
  }
  return tenant._id.toString();
}

export async function getPublicTenantBySlug(slug: string) {
  await connectMongo();
  const tenant = await getTenantModel()
    .findOne({ slug: slug.trim().toLowerCase(), status: { $ne: TENANT_STATUSES.SUSPENDED } })
    .lean()
    .exec();
  if (!tenant) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 'Visualizer workspace not found', 404);
  }
  return {
    slug: tenant.slug,
    name: tenant.name,
    branding: tenant.branding,
    defaultLocale: tenant.settings.defaultLocale,
    enabledCategories: tenant.settings.enabledCategories,
  };
}
