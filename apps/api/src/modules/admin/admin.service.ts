import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types, type Model } from 'mongoose';
import { ERROR_CODES, type TenantStatus } from '@forge/shared';
import { AppError } from '../../common/app.error';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { AuditLog, type AuditLogDocument } from '../audit-logs/schemas/audit-log.schema';
import { User, type UserDocument } from '../auth/schemas/user.schema';
import { Lead, type LeadDocument } from '../catalogue/schemas/lead.schema';
import { Product, type ProductDocument } from '../catalogue/schemas/product.schema';
import { CreditsService } from '../credits/credits.service';
import { Tenant, type TenantDocument } from '../tenants/schemas/tenant.schema';
import { AiJob, type AiJobDocument } from '../visualizations/schemas/ai-job.schema';
import type {
  AdminGrantCreditsDto,
  CreatePlanDto,
  UpsertCmsEntryDto,
  UpsertPlatformSettingDto,
} from './dto/admin.dto';
import { CmsEntry, type CmsEntryDocument } from './schemas/cms-entry.schema';
import { Plan, type PlanDocument } from './schemas/plan.schema';
import {
  PlatformSetting,
  type PlatformSettingDocument,
} from './schemas/platform-setting.schema';

@Injectable()
export class AdminService {
  constructor(
    @InjectModel(Tenant.name) private readonly tenantModel: Model<TenantDocument>,
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    @InjectModel(Product.name) private readonly productModel: Model<ProductDocument>,
    @InjectModel(Lead.name) private readonly leadModel: Model<LeadDocument>,
    @InjectModel(AiJob.name) private readonly jobModel: Model<AiJobDocument>,
    @InjectModel(Plan.name) private readonly planModel: Model<PlanDocument>,
    @InjectModel(CmsEntry.name) private readonly cmsModel: Model<CmsEntryDocument>,
    @InjectModel(PlatformSetting.name)
    private readonly settingsModel: Model<PlatformSettingDocument>,
    @InjectModel(AuditLog.name) private readonly auditModel: Model<AuditLogDocument>,
    private readonly credits: CreditsService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  async getOverview() {
    const [tenantCount, activeTenantCount, userCount, productCount, leadCount, jobStats] =
      await Promise.all([
        this.tenantModel.countDocuments({}).exec(),
        this.tenantModel.countDocuments({ status: 'ACTIVE' }).exec(),
        this.userModel.countDocuments({}).exec(),
        this.productModel.countDocuments({}).exec(),
        this.leadModel.countDocuments({}).exec(),
        this.jobModel
          .aggregate<{ _id: string; count: number }>([
            { $group: { _id: '$status', count: { $sum: 1 } } },
          ])
          .exec(),
      ]);

    const jobsByStatus: Record<string, number> = {};
    for (const row of jobStats) {
      jobsByStatus[row._id] = row.count;
    }

    return {
      tenants: { total: tenantCount, active: activeTenantCount },
      users: userCount,
      products: productCount,
      leads: leadCount,
      jobsByStatus,
    };
  }

  async listTenants() {
    const tenants = await this.tenantModel
      .find({})
      .sort({ createdAt: -1 })
      .limit(100)
      .lean()
      .exec();

    return tenants.map((t) => ({
      id: t._id.toString(),
      slug: t.slug,
      name: t.name,
      status: t.status,
      concurrencyLimit: t.settings?.concurrencyLimit ?? 2,
    }));
  }

  async updateTenantStatus(
    adminUserId: string,
    tenantId: string,
    status: TenantStatus,
    requestId?: string,
  ) {
    if (!Types.ObjectId.isValid(tenantId)) {
      throw new AppError(ERROR_CODES.BAD_REQUEST, 'Invalid tenantId', HttpStatus.BAD_REQUEST);
    }
    const updated = await this.tenantModel
      .findByIdAndUpdate(tenantId, { $set: { status } }, { returnDocument: 'after' })
      .lean()
      .exec();
    if (!updated) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Tenant not found', HttpStatus.NOT_FOUND);
    }

    await this.auditLogs.recordPlatformAction(adminUserId, 'platform_admin', {
      action: 'admin.tenant_status_updated',
      resourceType: 'tenant',
      resourceId: tenantId,
      metadata: { status, slug: updated.slug },
      requestId,
    });

    return { id: updated._id.toString(), slug: updated.slug, status: updated.status };
  }

  async listUsers() {
    // Explicit safe projection: never return passwordHash or token secrets.
    const users = await this.userModel
      .find({}, { passwordHash: 0 })
      .sort({ createdAt: -1 })
      .limit(100)
      .lean()
      .exec();

    return users.map((u) => ({
      id: u._id.toString(),
      email: u.email,
      name: u.name,
      status: u.status,
      isPlatformAdmin: u.isPlatformAdmin,
      lastLoginAt: u.lastLoginAt,
    }));
  }

  async grantTenantCredits(
    adminUserId: string,
    tenantId: string,
    dto: AdminGrantCreditsDto,
    requestId?: string,
  ) {
    if (!Types.ObjectId.isValid(tenantId)) {
      throw new AppError(ERROR_CODES.BAD_REQUEST, 'Invalid tenantId', HttpStatus.BAD_REQUEST);
    }
    const tenant = await this.tenantModel.findById(tenantId).lean().exec();
    if (!tenant) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Tenant not found', HttpStatus.NOT_FOUND);
    }

    const tx = await this.credits.grantCredits({
      tenantId,
      amount: dto.amount,
      idempotencyKey: dto.idempotencyKey,
      reason: dto.reason,
      actorUserId: adminUserId,
    });

    await this.auditLogs.recordPlatformAction(adminUserId, 'platform_admin', {
      action: 'admin.credits_granted',
      resourceType: 'credit_account',
      resourceId: tenantId,
      metadata: {
        amount: dto.amount,
        idempotencyKey: dto.idempotencyKey,
        balanceAfter: tx.balanceAfter,
      },
      requestId,
    });

    return {
      transactionId: tx._id.toString(),
      tenantId,
      amount: tx.amount,
      balanceAfter: tx.balanceAfter,
    };
  }

  async listPlans() {
    return this.planModel.find({}).sort({ priceCents: 1 }).lean().exec();
  }

  async createPlan(adminUserId: string, dto: CreatePlanDto, requestId?: string) {
    const code = dto.code.trim().toLowerCase();
    const existing = await this.planModel.findOne({ code }).lean().exec();
    if (existing) {
      throw new AppError(ERROR_CODES.CONFLICT, 'Plan code already exists', HttpStatus.CONFLICT);
    }

    const plan = await this.planModel.create({
      ...dto,
      code,
      active: dto.active ?? true,
    });

    await this.auditLogs.recordPlatformAction(adminUserId, 'platform_admin', {
      action: 'admin.plan_created',
      resourceType: 'plan',
      resourceId: plan._id.toString(),
      metadata: { code, monthlyCredits: plan.monthlyCredits },
      requestId,
    });

    return plan;
  }

  async getAiUsage() {
    return this.jobModel
      .aggregate<{
        _id: { pipelineType: string; status: string };
        count: number;
      }>([
        {
          $group: {
            _id: { pipelineType: '$pipelineType', status: '$status' },
            count: { $sum: 1 },
          },
        },
        { $sort: { count: -1 } },
      ])
      .exec();
  }

  async listCmsEntries() {
    const items = await this.cmsModel
      .find({ tenantId: null })
      .sort({ namespace: 1, key: 1 })
      .lean()
      .exec();
    return items.map((e) => ({
      id: e._id.toString(),
      namespace: e.namespace,
      key: e.key,
      locale: e.locale,
      value: e.value,
    }));
  }

  async upsertCmsEntry(
    adminUserId: string,
    dto: UpsertCmsEntryDto,
    requestId?: string,
  ) {
    const locale = dto.locale ?? 'en';
    const entry = await this.cmsModel
      .findOneAndUpdate(
        { tenantId: null, namespace: dto.namespace, key: dto.key, locale },
        {
          $set: {
            value: dto.value,
            updatedByUserId: new Types.ObjectId(adminUserId),
          },
        },
        { upsert: true, returnDocument: 'after' },
      )
      .lean()
      .exec();

    await this.auditLogs.recordPlatformAction(adminUserId, 'platform_admin', {
      action: 'admin.cms_updated',
      resourceType: 'cms_entry',
      resourceId: entry._id.toString(),
      metadata: { namespace: dto.namespace, key: dto.key, locale },
      requestId,
    });

    return {
      id: entry._id.toString(),
      namespace: entry.namespace,
      key: entry.key,
      locale: entry.locale,
      value: entry.value,
    };
  }

  async listSettings() {
    const items = await this.settingsModel.find({}).sort({ key: 1 }).lean().exec();
    return items.map((s) => ({
      id: s._id.toString(),
      key: s.key,
      value: s.value,
      description: s.description,
    }));
  }

  async upsertSetting(
    adminUserId: string,
    dto: UpsertPlatformSettingDto,
    requestId?: string,
  ) {
    const updated = await this.settingsModel
      .findOneAndUpdate(
        { key: dto.key },
        {
          $set: {
            value: dto.value,
            description: dto.description ?? '',
            updatedByUserId: new Types.ObjectId(adminUserId),
          },
        },
        { upsert: true, returnDocument: 'after' },
      )
      .lean()
      .exec();

    await this.auditLogs.recordPlatformAction(adminUserId, 'platform_admin', {
      action: 'admin.setting_updated',
      resourceType: 'platform_setting',
      resourceId: updated._id.toString(),
      metadata: { key: dto.key },
      requestId,
    });

    return {
      id: updated._id.toString(),
      key: updated.key,
      value: updated.value,
      description: updated.description,
    };
  }

  async listAuditLogs(limit = 100) {
    const bounded = Math.min(Math.max(limit, 1), 200);
    const items = await this.auditModel
      .find({})
      .sort({ createdAt: -1 })
      .limit(bounded)
      .lean()
      .exec();
    return items.map((log) => ({
      id: log._id.toString(),
      scope: log.scope,
      tenantId: log.tenantId ? log.tenantId.toString() : null,
      actorRole: log.actorRole,
      action: log.action,
      resourceType: log.resourceType,
      resourceId: log.resourceId,
      metadata: log.metadata,
      createdAt: log.createdAt,
    }));
  }
}
