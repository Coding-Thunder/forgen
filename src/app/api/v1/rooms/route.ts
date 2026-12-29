import { jsonOk, withApiHandler } from '@/lib/http/handler';
import { listRooms } from '@/modules/catalogue/service';
import { resolveTenantContext } from '@/server/security/tenant-context';

export const runtime = 'nodejs';

export const GET = withApiHandler(async (req, { requestId }) => {
  const ctx = await resolveTenantContext(req, { requiredPermissions: ['rooms:read'], allowApiKey: true });
  return jsonOk(await listRooms(ctx), requestId);
});
