import { Types, type ClientSession } from 'mongoose';
import {
  DEFAULT_TENANT_ROLE_PERMISSIONS,
  ROLE_SCOPES,
  type TenantPermission,
} from '@forge/shared';
import { connectMongo } from '@/server/database/mongo';
import type { TenantContext } from '@/server/repositories/base';
import { getRoleModel, type RoleDocument } from './model';

export async function seedDefaultTenantRoles(
  tenantId: string,
  session?: ClientSession,
): Promise<{ ownerRole: RoleDocument; roles: RoleDocument[] }> {
  await connectMongo();
  const tenantObjectId = new Types.ObjectId(tenantId);
  const entries = Object.entries(DEFAULT_TENANT_ROLE_PERMISSIONS) as Array<
    [keyof typeof DEFAULT_TENANT_ROLE_PERMISSIONS, readonly TenantPermission[]]
  >;
  const docs = entries.map(([name, permissions]) => ({
    scope: ROLE_SCOPES.TENANT,
    tenantId: tenantObjectId,
    name,
    permissions: [...permissions],
    isSystem: true,
  }));
  const created = await getRoleModel().insertMany(docs, { session });
  const ownerRole = created.find((role) => role.name === 'owner');
  if (!ownerRole) throw new Error('Failed to create default owner role');
  return { ownerRole: ownerRole as RoleDocument, roles: created as RoleDocument[] };
}

export async function findTenantRoleById(
  tenantId: string,
  roleId: string,
  session?: ClientSession,
): Promise<RoleDocument | null> {
  if (!Types.ObjectId.isValid(tenantId) || !Types.ObjectId.isValid(roleId)) return null;
  await connectMongo();
  return getRoleModel()
    .findOne({
      _id: new Types.ObjectId(roleId),
      scope: ROLE_SCOPES.TENANT,
      tenantId: new Types.ObjectId(tenantId),
    })
    .session(session ?? null)
    .exec();
}

export async function listTenantRoles(ctx: TenantContext) {
  await connectMongo();
  return getRoleModel()
    .find({ scope: ROLE_SCOPES.TENANT, tenantId: new Types.ObjectId(ctx.tenantId) })
    .sort({ isSystem: -1, name: 1 })
    .exec();
}
