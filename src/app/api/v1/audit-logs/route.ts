import { jsonOk, withApiHandler } from '@/lib/http/handler';
import { listTenantAuditLogs } from '@/modules/audit/service';
import { resolveTenantContext } from '@/server/security/tenant-context';

export const runtime = 'nodejs';

export const GET = withApiHandler(async (req, { requestId }) => {
  const ctx = await resolveTenantContext(req, { requiredPermissions: ['audit:read'] });
  const url = new URL(req.url);
  const limit = url.searchParams.get('limit') ? Number(url.searchParams.get('limit')) : 50;
  const skip = url.searchParams.get('skip') ? Number(url.searchParams.get('skip')) : 0;
  return jsonOk(await listTenantAuditLogs(ctx, limit, skip), requestId);
});
