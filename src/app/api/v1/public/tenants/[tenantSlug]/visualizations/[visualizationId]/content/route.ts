import { binaryResponse, withApiHandler } from '@/lib/http/handler';
import { resolveActiveTenantIdBySlug } from '@/modules/tenants/service';
import { readVisualizationBytes } from '@/modules/visualizations/service';

export const runtime = 'nodejs';

export const GET = withApiHandler<{ tenantSlug: string; visualizationId: string }>(
  async (req, { requestId }, { tenantSlug, visualizationId }) => {
    const tenantId = await resolveActiveTenantIdBySlug(tenantSlug);
    const sessionToken = req.headers.get('x-customer-session')?.trim();
    const res = await readVisualizationBytes(tenantId, visualizationId, sessionToken);
    return binaryResponse(res.bytes, res.meta.mimeType, 'private, max-age=300', requestId);
  },
);
