import { jsonOk, withApiHandler } from '@/lib/http/handler';
import { listNotificationsForTenant } from '@/modules/notifications/service';
import { resolveTenantContext } from '@/server/security/tenant-context';

export const runtime = 'nodejs';

export const GET = withApiHandler(async (req, { requestId }) => {
  const ctx = await resolveTenantContext(req, { requiredPermissions: ['tenant:read'] });
  const limit = new URL(req.url).searchParams.get('limit');
  return jsonOk(await listNotificationsForTenant(ctx, limit ? Number(limit) : 50), requestId);
});
