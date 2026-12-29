import type { LeadStatus } from '@forge/shared';
import { jsonOk, withApiHandler } from '@/lib/http/handler';
import { listLeads } from '@/modules/catalogue/service';
import { resolveTenantContext } from '@/server/security/tenant-context';

export const runtime = 'nodejs';

export const GET = withApiHandler(async (req, { requestId }) => {
  const ctx = await resolveTenantContext(req, { requiredPermissions: ['leads:read'], allowApiKey: true });
  const status = new URL(req.url).searchParams.get('status') as LeadStatus | null;
  return jsonOk(await listLeads(ctx, status || undefined), requestId);
});
