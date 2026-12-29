import { jsonOk, parseJsonBody, withApiHandler } from '@/lib/http/handler';
import { upsertCmsSchema } from '@/lib/validation/schemas';
import { listCmsEntries, upsertCmsEntry } from '@/modules/admin/service';
import { requireAdminAuth } from '@/modules/auth/service';

export const runtime = 'nodejs';

export const GET = withApiHandler(async (req, { requestId }) => {
  await requireAdminAuth(req);
  return jsonOk(await listCmsEntries(), requestId);
});

export const PUT = withApiHandler(async (req, { requestId }) => {
  const admin = await requireAdminAuth(req);
  const dto = await parseJsonBody(req, upsertCmsSchema);
  return jsonOk(await upsertCmsEntry(admin.sub, dto, requestId), requestId);
});
