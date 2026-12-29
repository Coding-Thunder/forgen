import { Types } from 'mongoose';
import {
  ERROR_CODES,
  MEMBERSHIP_STATUSES,
  TENANT_STATUSES,
  type TenantPermission,
} from '@forge/shared';
import { resolveContextByApiKey } from '@/modules/api-keys/service';
import { requireTenantAuth } from '@/modules/auth/service';
import { getMembershipModel } from '@/modules/memberships/model';
import { findTenantRoleById } from '@/modules/rbac/service';
import { getTenantModel } from '@/modules/tenants/model';
import { connectMongo } from '@/server/database/mongo';
import { hasAllPermissions, type TenantContext } from '@/server/repositories/base';
import { AppError } from '@/server/security/app-error';

export async function resolveTenantContext(
  request: Request,
  options: { requiredPermissions?: readonly TenantPermission[]; allowApiKey?: boolean } = {},
): Promise<TenantContext> {
  await connectMongo();

  const rawApiKey = request.headers.get('x-api-key')?.trim();
  let ctx: TenantContext;

  if (rawApiKey) {
    if (!options.allowApiKey) {
      throw new AppError(ERROR_CODES.FORBIDDEN, 'User session required for this endpoint', 403);
    }
    const apiCtx = await resolveContextByApiKey(rawApiKey);
    if (!apiCtx) {
      throw new AppError(ERROR_CODES.API_KEY_INVALID, 'Invalid or revoked API key', 401);
    }
    const tenant = await getTenantModel().findById(apiCtx.tenantId).lean().exec();
    if (!tenant || tenant.status === TENANT_STATUSES.SUSPENDED) {
      throw new AppError(ERROR_CODES.TENANT_SUSPENDED, 'Tenant workspace is not active', 403);
    }
    ctx = apiCtx;
  } else {
    const authUser = await requireTenantAuth(request);
    const headerTenantId = request.headers.get('x-tenant-id')?.trim();
    const requestedTenantId = headerTenantId || authUser.tenantId || null;

    if (!requestedTenantId || !Types.ObjectId.isValid(requestedTenantId)) {
      throw new AppError(ERROR_CODES.TENANT_CONTEXT_REQUIRED, 'A valid active tenant must be selected', 400);
    }

    const tenant = await getTenantModel().findById(requestedTenantId).lean().exec();
    if (!tenant) {
      throw new AppError(ERROR_CODES.FORBIDDEN, 'Access to requested tenant is denied', 403);
    }
    if (tenant.status === TENANT_STATUSES.SUSPENDED) {
      throw new AppError(ERROR_CODES.TENANT_SUSPENDED, 'Tenant workspace is suspended', 403);
    }

    const membership = await getMembershipModel()
      .findOne({
        tenantId: new Types.ObjectId(requestedTenantId),
        userId: new Types.ObjectId(authUser.sub),
        status: MEMBERSHIP_STATUSES.ACTIVE,
      })
      .lean()
      .exec();

    if (!membership) {
      throw new AppError(
        ERROR_CODES.TENANT_ISOLATION_VIOLATION,
        'Access to requested tenant is denied',
        403,
      );
    }

    const role = await findTenantRoleById(requestedTenantId, membership.roleId.toString());
    if (!role) {
      throw new AppError(ERROR_CODES.FORBIDDEN, 'Assigned role is invalid for this tenant', 403);
    }

    ctx = {
      tenantId: requestedTenantId,
      userId: authUser.sub,
      membershipId: membership._id.toString(),
      roleId: role._id.toString(),
      roleName: role.name,
      permissions: new Set(role.permissions as TenantPermission[]),
      authSource: 'session',
    };
  }

  if (options.requiredPermissions && options.requiredPermissions.length > 0) {
    if (!hasAllPermissions(ctx, options.requiredPermissions)) {
      throw new AppError(ERROR_CODES.FORBIDDEN, 'Insufficient permissions for this action', 403);
    }
  }

  return ctx;
}
