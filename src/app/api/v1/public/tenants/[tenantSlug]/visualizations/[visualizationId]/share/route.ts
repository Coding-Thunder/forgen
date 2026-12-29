import { jsonOk, withApiHandler } from '@/lib/http/handler';
import { resolveActiveTenantIdBySlug } from '@/modules/tenants/service';
import { createShareLink } from '@/modules/visualizations/service';

export const runtime = 'nodejs';

export const POST = withApiHandler<{ tenantSlug: string; visualizationId: string }>(
  async (req, { requestId }, { tenantSlug, visualizationId }) => {
    const tenantId = await resolveActiveTenantIdBySlug(tenantSlug);
    const sessionToken = req.headers.get('x-customer-session')?.trim();
    return jsonOk(await createShareLink(tenantId, visualizationId, sessionToken), requestId, 201);
  },
);
