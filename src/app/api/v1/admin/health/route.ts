import { jsonOk, withApiHandler } from '@/lib/http/handler';
import { getReadinessHealth } from '@/modules/admin/service';
import { requireAdminAuth } from '@/modules/auth/service';

export const runtime = 'nodejs';

export const GET = withApiHandler(async (req, { requestId }) => {
  await requireAdminAuth(req);
  return jsonOk(await getReadinessHealth(), requestId);
});
