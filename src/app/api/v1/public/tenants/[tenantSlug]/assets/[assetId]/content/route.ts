import { binaryResponse, withApiHandler } from '@/lib/http/handler';
import { readPublicAssetBytes } from '@/modules/catalogue/service';
import { resolveActiveTenantIdBySlug } from '@/modules/tenants/service';

export const runtime = 'nodejs';

export const GET = withApiHandler<{ tenantSlug: string; assetId: string }>(
  async (_req, { requestId }, { tenantSlug, assetId }) => {
    const tenantId = await resolveActiveTenantIdBySlug(tenantSlug);
    const res = await readPublicAssetBytes(tenantId, assetId);
    return binaryResponse(res.bytes, res.meta.mimeType, 'public, max-age=300', requestId);
  },
);
