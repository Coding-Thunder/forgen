import 'reflect-metadata';
import * as dotenv from 'dotenv';
import * as path from 'path';
import mongoose from 'mongoose';
import { CmsEntry, CmsEntrySchema } from '../modules/admin/schemas/cms-entry.schema';
import { Plan, PlanSchema } from '../modules/admin/schemas/plan.schema';
import {
  PlatformSetting,
  PlatformSettingSchema,
} from '../modules/admin/schemas/platform-setting.schema';
import { ApiKey, ApiKeySchema } from '../modules/api-keys/schemas/api-key.schema';
import { AuditLog, AuditLogSchema } from '../modules/audit-logs/schemas/audit-log.schema';
import { Session, SessionSchema } from '../modules/auth/schemas/session.schema';
import { User, UserSchema } from '../modules/auth/schemas/user.schema';
import { Category, CategorySchema } from '../modules/catalogue/schemas/category.schema';
import { Lead, LeadSchema } from '../modules/catalogue/schemas/lead.schema';
import {
  ProductAsset,
  ProductAssetSchema,
} from '../modules/catalogue/schemas/product-asset.schema';
import { Product, ProductSchema } from '../modules/catalogue/schemas/product.schema';
import { Project, ProjectSchema } from '../modules/catalogue/schemas/project.schema';
import { Room, RoomSchema } from '../modules/catalogue/schemas/room.schema';
import {
  CreditAccount,
  CreditAccountSchema,
} from '../modules/credits/schemas/credit-account.schema';
import {
  CreditTransaction,
  CreditTransactionSchema,
} from '../modules/credits/schemas/credit-transaction.schema';
import {
  Membership,
  MembershipSchema,
} from '../modules/memberships/schemas/membership.schema';
import {
  Notification,
  NotificationSchema,
} from '../modules/notifications/schemas/notification.schema';
import { Role, RoleSchema } from '../modules/rbac/schemas/role.schema';
import { Tenant, TenantSchema } from '../modules/tenants/schemas/tenant.schema';
import { AiJob, AiJobSchema } from '../modules/visualizations/schemas/ai-job.schema';
import {
  Visualization,
  VisualizationSchema,
} from '../modules/visualizations/schemas/visualization.schema';

dotenv.config({ path: path.resolve(process.cwd(), '../../.env'), override: false });
dotenv.config({ path: path.resolve(process.cwd(), '.env'), override: false });

const MODELS: ReadonlyArray<[string, mongoose.Schema]> = [
  [User.name, UserSchema],
  [Session.name, SessionSchema],
  [Tenant.name, TenantSchema],
  [Role.name, RoleSchema],
  [Membership.name, MembershipSchema],
  [ApiKey.name, ApiKeySchema],
  [Category.name, CategorySchema],
  [Product.name, ProductSchema],
  [ProductAsset.name, ProductAssetSchema],
  [Room.name, RoomSchema],
  [Project.name, ProjectSchema],
  [Lead.name, LeadSchema],
  [Notification.name, NotificationSchema],
  [CreditAccount.name, CreditAccountSchema],
  [CreditTransaction.name, CreditTransactionSchema],
  [AiJob.name, AiJobSchema],
  [Visualization.name, VisualizationSchema],
  [Plan.name, PlanSchema],
  [CmsEntry.name, CmsEntrySchema],
  [PlatformSetting.name, PlatformSettingSchema],
  [AuditLog.name, AuditLogSchema],
];

async function main() {
  const mongoUri = process.env.MONGODB_URI?.trim();
  if (!mongoUri) {
    throw new Error('MONGODB_URI is required.');
  }

  await mongoose.connect(mongoUri, { autoIndex: false });
  try {
    const synced: Array<{ model: string; indexCount: number }> = [];
    for (const [name, schema] of MODELS) {
      const model = mongoose.models[name] ?? mongoose.model(name, schema);
      await model.syncIndexes();
      const indexes = await model.collection.indexes();
      synced.push({ model: name, indexCount: indexes.length });
    }
    process.stdout.write(
      JSON.stringify({ ok: true, action: 'sync_indexes', collections: synced.length, synced }) + '\n',
    );
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((err: unknown) => {
  const msg = err instanceof Error ? err.message : 'sync-indexes failed';
  process.stderr.write(`${JSON.stringify({ ok: false, error: msg })}\n`);
  process.exit(1);
});
