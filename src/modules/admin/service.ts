import { Types } from 'mongoose';
import { ERROR_CODES, type TenantStatus } from '@forge/shared';
import { getAiGateway } from '@/modules/ai/service';
import { getAuditLogModel } from '@/modules/audit/model';
import { recordPlatformAction } from '@/modules/audit/service';
import { getUserModel } from '@/modules/auth/user.model';
import { grantCredits } from '@/modules/credits/service';
import { getAiJobModel } from '@/modules/jobs/model';
import { getLeadModel } from '@/modules/leads/model';
import { getProductModel } from '@/modules/products/model';
import { getTenantModel } from '@/modules/tenants/model';
import { checkMongoHealth, connectMongo } from '@/server/database/mongo';
import { AppError } from '@/server/security/app-error';
import { getStorageProvider } from '@/server/storage';
import {
  getCmsEntryModel,
  getPlanModel,
  getPlatformSettingModel,
} from './model';

export async function getReadinessHealth() {
  const [database, storage] = await Promise.all([
    checkMongoHealth(),
    getStorageProvider().checkHealth(),
  ]);
  const aiProvider = getAiGateway().checkHealth();
  const coreReady = database.ok && storage.ok && aiProvider.ok;
  return {
    status: coreReady ? ('ready' as const) : ('not_ready' as const),
    checks: {
      database,
      storage,
      aiProvider,
      imageProcessor: { ok: true, reachable: true, mode: 'in_process_sharp' },
    },
  };
}

export async function getAdminOverview() {
  await connectMongo();
  const [tenantsTotal, tenantsActive, users, products, leads, jobStats] = await Promise.all([
    getTenantModel().countDocuments({}).exec(),
    getTenantModel().countDocuments({ status: 'ACTIVE' }).exec(),
    getUserModel().countDocuments({}).exec(),
    getProductModel().countDocuments({}).exec(),
    getLeadModel().countDocuments({}).exec(),
    getAiJobModel()
      .aggregate<{ _id: string; count: number }>([{ $group: { _id: '$status', count: { $sum: 1 } } }])
      .exec(),
  ]);
  const jobsByStatus: Record<string, number> = {};
  for (const row of jobStats) jobsByStatus[row._id] = row.count;
  return { tenants: { total: tenantsTotal, active: tenantsActive }, users, products, leads, jobsByStatus };
}

export async function listAllTenants() {
  await connectMongo();
  const tenants = await getTenantModel().find({}).sort({ createdAt: -1 }).limit(100).lean().exec();
  return tenants.map((t) => ({
    id: t._id.toString(),
    slug: t.slug,
    name: t.name,
    status: t.status,
    concurrencyLimit: t.settings?.concurrencyLimit ?? 2,
  }));
}

export async function updateTenantStatus(
  adminUserId: string,
  tenantId: string,
  status: TenantStatus,
  requestId?: string,
) {
  await connectMongo();
  if (!Types.ObjectId.isValid(tenantId)) {
    throw new AppError(ERROR_CODES.BAD_REQUEST, 'Invalid tenantId', 400);
  }
  const updated = await getTenantModel()
    .findByIdAndUpdate(tenantId, { $set: { status } }, { returnDocument: 'after' })
    .lean()
    .exec();
  if (!updated) throw new AppError(ERROR_CODES.NOT_FOUND, 'Tenant not found', 404);
  await recordPlatformAction(adminUserId, 'platform_admin', {
    action: 'admin.tenant_status_updated',
    resourceType: 'tenant',
    resourceId: tenantId,
    metadata: { status, slug: updated.slug },
    requestId,
  });
  return { id: updated._id.toString(), slug: updated.slug, status: updated.status };
}

export async function listAllUsers() {
  await connectMongo();
  const users = await getUserModel()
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

export async function adminGrantTenantCredits(
  adminUserId: string,
  tenantId: string,
  input: { amount: number; reason: string; idempotencyKey: string },
  requestId?: string,
) {
  await connectMongo();
  if (!Types.ObjectId.isValid(tenantId)) {
    throw new AppError(ERROR_CODES.BAD_REQUEST, 'Invalid tenantId', 400);
  }
  const tenant = await getTenantModel().findById(tenantId).lean().exec();
  if (!tenant) throw new AppError(ERROR_CODES.NOT_FOUND, 'Tenant not found', 404);

  const tx = await grantCredits({
    tenantId,
    amount: input.amount,
    idempotencyKey: input.idempotencyKey,
    reason: input.reason,
    actorUserId: adminUserId,
  });
  await recordPlatformAction(adminUserId, 'platform_admin', {
    action: 'admin.credits_granted',
    resourceType: 'credit_account',
    resourceId: tenantId,
    metadata: { amount: input.amount, idempotencyKey: input.idempotencyKey, balanceAfter: tx.balanceAfter },
    requestId,
  });
  return { transactionId: tx._id.toString(), tenantId, amount: tx.amount, balanceAfter: tx.balanceAfter };
}

export async function listPlans() {
  await connectMongo();
  return getPlanModel().find({}).sort({ priceCents: 1 }).lean().exec();
}

export async function createPlan(
  adminUserId: string,
  input: {
    code: string;
    name: string;
    monthlyCredits: number;
    maxUsers: number;
    maxProducts: number;
    maxConcurrentJobs: number;
    priceCents: number;
    active?: boolean;
  },
  requestId?: string,
) {
  await connectMongo();
  const code = input.code.trim().toLowerCase();
  if (await getPlanModel().findOne({ code }).lean().exec()) {
    throw new AppError(ERROR_CODES.CONFLICT, 'Plan code already exists', 409);
  }
  const plan = await getPlanModel().create({ ...input, code, active: input.active ?? true });
  await recordPlatformAction(adminUserId, 'platform_admin', {
    action: 'admin.plan_created',
    resourceType: 'plan',
    resourceId: plan._id.toString(),
    metadata: { code, monthlyCredits: plan.monthlyCredits },
    requestId,
  });
  return plan;
}

export async function getAiUsage() {
  await connectMongo();
  return getAiJobModel()
    .aggregate<{ _id: { pipelineType: string; status: string }; count: number }>([
      { $group: { _id: { pipelineType: '$pipelineType', status: '$status' }, count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ])
    .exec();
}

export async function listCmsEntries() {
  await connectMongo();
  const items = await getCmsEntryModel().find({ tenantId: null }).sort({ namespace: 1, key: 1 }).lean().exec();
  return items.map((e) => ({
    id: e._id.toString(),
    namespace: e.namespace,
    key: e.key,
    locale: e.locale,
    value: e.value,
  }));
}

export async function upsertCmsEntry(
  adminUserId: string,
  input: { namespace: string; key: string; locale?: string; value: string },
  requestId?: string,
) {
  await connectMongo();
  const locale = input.locale ?? 'en';
  const entry = await getCmsEntryModel()
    .findOneAndUpdate(
      { tenantId: null, namespace: input.namespace, key: input.key, locale },
      { $set: { value: input.value, updatedByUserId: new Types.ObjectId(adminUserId) } },
      { upsert: true, returnDocument: 'after' },
    )
    .lean()
    .exec();
  await recordPlatformAction(adminUserId, 'platform_admin', {
    action: 'admin.cms_updated',
    resourceType: 'cms_entry',
    resourceId: entry._id.toString(),
    metadata: { namespace: input.namespace, key: input.key, locale },
    requestId,
  });
  return { id: entry._id.toString(), namespace: entry.namespace, key: entry.key, locale: entry.locale, value: entry.value };
}

export async function listPlatformSettings() {
  await connectMongo();
  const items = await getPlatformSettingModel().find({}).sort({ key: 1 }).lean().exec();
  return items.map((s) => ({
    id: s._id.toString(),
    key: s.key,
    value: s.value,
    description: s.description,
  }));
}

export async function upsertPlatformSetting(
  adminUserId: string,
  input: { key: string; value: string; description?: string },
  requestId?: string,
) {
  await connectMongo();
  const updated = await getPlatformSettingModel()
    .findOneAndUpdate(
      { key: input.key },
      {
        $set: {
          value: input.value,
          description: input.description ?? '',
          updatedByUserId: new Types.ObjectId(adminUserId),
        },
      },
      { upsert: true, returnDocument: 'after' },
    )
    .lean()
    .exec();
  await recordPlatformAction(adminUserId, 'platform_admin', {
    action: 'admin.setting_updated',
    resourceType: 'platform_setting',
    resourceId: updated._id.toString(),
    metadata: { key: input.key },
    requestId,
  });
  return { id: updated._id.toString(), key: updated.key, value: updated.value, description: updated.description };
}

export async function listPlatformAuditLogs(limit = 100) {
  await connectMongo();
  const bounded = Math.min(Math.max(limit, 1), 200);
  const items = await getAuditLogModel().find({}).sort({ createdAt: -1 }).limit(bounded).lean().exec();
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
