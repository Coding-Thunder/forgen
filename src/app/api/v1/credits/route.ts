import { jsonOk, withApiHandler } from '@/lib/http/handler';
import { getCreditSummary } from '@/modules/credits/service';
import { resolveTenantContext } from '@/server/security/tenant-context';

export const runtime = 'nodejs';

export const GET = withApiHandler(async (req, { requestId }) => {
  const ctx = await resolveTenantContext(req, { requiredPermissions: ['credits:read'] });
  return jsonOk(await getCreditSummary(ctx), requestId);
});
