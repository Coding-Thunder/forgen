import { jsonOk, withApiHandler } from '@/lib/http/handler';
import { resolveActiveTenantIdBySlug } from '@/modules/tenants/service';
import { getJobStatus } from '@/modules/visualizations/service';

export const runtime = 'nodejs';

export const GET = withApiHandler<{ tenantSlug: string; jobId: string }>(
  async (req, { requestId }, { tenantSlug, jobId }) => {
    const tenantId = await resolveActiveTenantIdBySlug(tenantSlug);
    const sessionToken = req.headers.get('x-customer-session')?.trim();
    return jsonOk(await getJobStatus(tenantId, jobId, sessionToken), requestId);
  },
);
