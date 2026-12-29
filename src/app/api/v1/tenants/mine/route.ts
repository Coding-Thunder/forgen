import { jsonOk, withApiHandler } from '@/lib/http/handler';
import { requireTenantAuth } from '@/modules/auth/service';
import { listMyTenants } from '@/modules/tenants/service';

export const runtime = 'nodejs';

export const GET = withApiHandler(async (req, { requestId }) => {
  const user = await requireTenantAuth(req);
  return jsonOk(await listMyTenants(user.sub), requestId);
});
