import { jsonOk, withApiHandler } from '@/lib/http/handler';
import { listTenantRoles } from '@/modules/rbac/service';
import { resolveTenantContext } from '@/server/security/tenant-context';

export const runtime = 'nodejs';

export const GET = withApiHandler(async (req, { requestId }) => {
  const ctx = await resolveTenantContext(req, { requiredPermissions: ['members:read'] });
  return jsonOk(await listTenantRoles(ctx), requestId);
});
