import 'dotenv/config';
import mongoose from 'mongoose';
import { getCmsEntryModel, getPlanModel, getPlatformSettingModel } from '../src/modules/admin/model';
import { getApiKeyModel } from '../src/modules/api-keys/model';
import { getAuditLogModel } from '../src/modules/audit/model';
import { getSessionModel } from '../src/modules/auth/session.model';
import { getUserModel } from '../src/modules/auth/user.model';
import { getCategoryModel } from '../src/modules/catalogue/model';
import { getCreditAccountModel, getCreditTransactionModel } from '../src/modules/credits/model';
import { getAiJobModel } from '../src/modules/jobs/model';
import { getLeadModel } from '../src/modules/leads/model';
import { getMembershipModel } from '../src/modules/memberships/model';
import { getNotificationModel } from '../src/modules/notifications/model';
import { getProductAssetModel, getProductModel } from '../src/modules/products/model';
import { getRoleModel } from '../src/modules/rbac/model';
import { getProjectModel, getRoomModel } from '../src/modules/rooms/model';
import { getTenantModel } from '../src/modules/tenants/model';
import { getVisualizationModel } from '../src/modules/visualizations/model';
import { connectMongo } from '../src/server/database/mongo';

const MODEL_GETTERS = [
  getUserModel,
  getSessionModel,
  getTenantModel,
  getRoleModel,
  getMembershipModel,
  getApiKeyModel,
  getCategoryModel,
  getProductModel,
  getProductAssetModel,
  getRoomModel,
  getProjectModel,
  getLeadModel,
  getNotificationModel,
  getCreditAccountModel,
  getCreditTransactionModel,
  getAiJobModel,
  getVisualizationModel,
  getPlanModel,
  getCmsEntryModel,
  getPlatformSettingModel,
  getAuditLogModel,
];

async function main() {
  await connectMongo();
  try {
    const synced: Array<{ model: string; indexCount: number }> = [];
    for (const getter of MODEL_GETTERS) {
      const model = getter();
      await model.syncIndexes();
      const indexes = await model.collection.indexes();
      synced.push({ model: model.modelName, indexCount: indexes.length });
    }
    process.stdout.write(
      JSON.stringify({ ok: true, action: 'sync_indexes', collections: synced.length, synced }) + '\n',
    );
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((err: unknown) => {
  process.stderr.write(`${JSON.stringify({ ok: false, error: err instanceof Error ? err.message : 'sync-indexes failed' })}\n`);
  process.exit(1);
});
