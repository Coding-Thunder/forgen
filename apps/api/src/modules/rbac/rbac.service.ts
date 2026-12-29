import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types, type ClientSession, type Model } from 'mongoose';
import {
  DEFAULT_TENANT_ROLE_PERMISSIONS,
  ROLE_SCOPES,
  type TenantPermission,
} from '@forge/shared';
import type { TenantContext } from '../../common/tenant/tenant-context';
import { Role, type RoleDocument } from './schemas/role.schema';

@Injectable()
export class RbacService {
  constructor(@InjectModel(Role.name) private readonly roleModel: Model<RoleDocument>) {}

  async seedDefaultTenantRoles(
    tenantId: string,
    session?: ClientSession,
  ): Promise<{ ownerRole: RoleDocument; roles: RoleDocument[] }> {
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

    const created = await this.roleModel.insertMany(docs, { session });
    const ownerRole = created.find((role) => role.name === 'owner');
    if (!ownerRole) {
      throw new Error('Failed to create default owner role');
    }
    return { ownerRole: ownerRole as RoleDocument, roles: created as RoleDocument[] };
  }

  async findTenantRoleById(
    tenantId: string,
    roleId: string,
    session?: ClientSession,
  ): Promise<RoleDocument | null> {
    if (!Types.ObjectId.isValid(tenantId) || !Types.ObjectId.isValid(roleId)) {
      return null;
    }
    return this.roleModel
      .findOne({
        _id: new Types.ObjectId(roleId),
        scope: ROLE_SCOPES.TENANT,
        tenantId: new Types.ObjectId(tenantId),
      })
      .session(session ?? null)
      .exec();
  }

  async listTenantRoles(ctx: TenantContext): Promise<RoleDocument[]> {
    return this.roleModel
      .find({
        scope: ROLE_SCOPES.TENANT,
        tenantId: new Types.ObjectId(ctx.tenantId),
      })
      .sort({ isSystem: -1, name: 1 })
      .exec();
  }
}
