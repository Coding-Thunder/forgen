import { jsonOk, withApiHandler } from '@/lib/http/handler';
import { requireAdminAuth } from '@/modules/auth/service';

export const runtime = 'nodejs';

export const GET = withApiHandler(async (req, { requestId }) => {
  const user = await requireAdminAuth(req);
  return jsonOk({ user }, requestId);
});
