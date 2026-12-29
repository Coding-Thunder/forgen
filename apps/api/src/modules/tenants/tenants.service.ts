import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types, type Model } from 'mongoose';
import {
  ERROR_CODES,
  MEMBERSHIP_STATUSES,
  TENANT_STATUSES,
  type TenantPermission,
} from '@forge/shared';
import { AppError } from '../../common/app.error';
import type { TenantContext } from '../../common/tenant/tenant-context';
import { DatabaseService } from '../../database/database.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import {
  Membership,
  type MembershipDocument,
} from '../memberships/schemas/membership.schema';
import { RbacService } from '../rbac/rbac.service';
import type { CreateTenantDto, UpdateTenantDto } from '../tenancy/dto/tenancy.dto';
import { Tenant, type TenantDocument } from './schemas/tenant.schema';

@Injectable()
export class TenantsService {
  constructor(
    @InjectModel(Tenant.name) private readonly tenantModel: Model<TenantDocument>,
    @InjectModel(Membership.name)
    private readonly membershipModel: Model<MembershipDocument>,
    private readonly rbacService: RbacService,
    private readonly auditLogs: AuditLogsService,
    private readonly database: DatabaseService,
  ) {}

  async createTenantWithOwner(userId: string, dto: CreateTenantDto, requestId?: string) {
    const slug = dto.slug.trim().toLowerCase();
    const existing = await this.tenantModel.findOne({ slug }).lean();
    if (existing) {
      throw new AppError(
        ERROR_CODES.CONFLICT,
        'A workspace with this slug already exists',
        HttpStatus.CONFLICT,
      );
    }

    return this.database.runInTransaction(async (session) => {
      const createdTenants = await this.tenantModel.create(
        [
          {
            slug,
            name: dto.name.trim(),
            status: TENANT_STATUSES.TRIAL,
            createdByUserId: new Types.ObjectId(userId),
          },
        ],
        { session },
      );
      const tenant = createdTenants[0];
      if (!tenant) {
        throw new Error('Failed to create tenant');
      }

      const { ownerRole } = await this.rbacService.seedDefaultTenantRoles(
        tenant._id.toString(),
        session,
      );

      const memberships = await this.membershipModel.create(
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
      const membership = memberships[0];
      if (!membership) {
        throw new Error('Failed to create owner membership');
      }

      const ownerCtx: TenantContext = {
        tenantId: tenant._id.toString(),
        userId,
        membershipId: membership._id.toString(),
        roleId: ownerRole._id.toString(),
        roleName: ownerRole.name,
        permissions: new Set(ownerRole.permissions as TenantPermission[]),
        authSource: 'session',
      };

      await this.auditLogs.recordTenantAction(ownerCtx, {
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

  async listMyTenants(userId: string) {
    const memberships = await this.membershipModel
      .find({
        userId: new Types.ObjectId(userId),
        status: MEMBERSHIP_STATUSES.ACTIVE,
      })
      .lean()
      .exec();

    if (memberships.length === 0) {
      return [];
    }

    const tenantIds = memberships.map((m) => m.tenantId);
    const tenants = await this.tenantModel
      .find({ _id: { $in: tenantIds } })
      .lean()
      .exec();

    const tenantById = new Map(tenants.map((t) => [t._id.toString(), t]));
    return memberships
      .map((m) => {
        const tenant = tenantById.get(m.tenantId.toString());
        if (!tenant) return null;
        return {
          id: tenant._id.toString(),
          slug: tenant.slug,
          name: tenant.name,
          status: tenant.status,
          branding: tenant.branding,
          membershipId: m._id.toString(),
        };
      })
      .filter((entry): entry is NonNullable<typeof entry> => entry !== null);
  }

  async getCurrentTenant(ctx: TenantContext) {
    const tenant = await this.tenantModel.findById(ctx.tenantId).lean().exec();
    if (!tenant) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Tenant not found', HttpStatus.NOT_FOUND);
    }
    return {
      id: tenant._id.toString(),
      slug: tenant.slug,
      name: tenant.name,
      status: tenant.status,
      branding: tenant.branding,
      settings: tenant.settings,
    };
  }

  async updateCurrentTenant(
    ctx: TenantContext,
    dto: UpdateTenantDto,
    requestId?: string,
  ) {
    const updates: Record<string, unknown> = {};
    if (dto.name !== undefined) updates.name = dto.name.trim();
    if (dto.primaryColor !== undefined) updates['branding.primaryColor'] = dto.primaryColor;
    if (dto.accentColor !== undefined) updates['branding.accentColor'] = dto.accentColor;

    const updated = await this.tenantModel
      .findByIdAndUpdate(ctx.tenantId, { $set: updates }, { returnDocument: 'after', runValidators: true })
      .lean()
      .exec();

    if (!updated) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Tenant not found', HttpStatus.NOT_FOUND);
    }

    await this.auditLogs.recordTenantAction(ctx, {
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

  /**
   * Public visualizer tenant lookup — exposes only non-sensitive branding/config.
   */
  async getPublicTenantBySlug(slug: string) {
    const normalized = slug.trim().toLowerCase();
    const tenant = await this.tenantModel
      .findOne({ slug: normalized, status: { $ne: TENANT_STATUSES.SUSPENDED } })
      .lean()
      .exec();

    if (!tenant) {
      throw new AppError(
        ERROR_CODES.NOT_FOUND,
        'Visualizer workspace not found',
        HttpStatus.NOT_FOUND,
      );
    }

    return {
      slug: tenant.slug,
      name: tenant.name,
      branding: tenant.branding,
      defaultLocale: tenant.settings.defaultLocale,
      enabledCategories: tenant.settings.enabledCategories,
    };
  }
}
