import { jsonOk, parseJsonBody, withApiHandler } from '@/lib/http/handler';
import { upsertSettingSchema } from '@/lib/validation/schemas';
import { listPlatformSettings, upsertPlatformSetting } from '@/modules/admin/service';
import { requireAdminAuth } from '@/modules/auth/service';

export const runtime = 'nodejs';

export const GET = withApiHandler(async (req, { requestId }) => {
  await requireAdminAuth(req);
  return jsonOk(await listPlatformSettings(), requestId);
});

export const PUT = withApiHandler(async (req, { requestId }) => {
  const admin = await requireAdminAuth(req);
  const dto = await parseJsonBody(req, upsertSettingSchema);
  return jsonOk(await upsertPlatformSetting(admin.sub, dto, requestId), requestId);
});
