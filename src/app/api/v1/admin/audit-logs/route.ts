import { jsonOk, withApiHandler } from '@/lib/http/handler';
import { listPlatformAuditLogs } from '@/modules/admin/service';
import { requireAdminAuth } from '@/modules/auth/service';

export const runtime = 'nodejs';

export const GET = withApiHandler(async (req, { requestId }) => {
  await requireAdminAuth(req);
  const limit = new URL(req.url).searchParams.get('limit');
  return jsonOk(await listPlatformAuditLogs(limit ? Number(limit) : 100), requestId);
});
