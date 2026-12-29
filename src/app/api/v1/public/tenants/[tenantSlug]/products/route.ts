import { jsonOk, withApiHandler } from '@/lib/http/handler';
import { listPublicProducts } from '@/modules/catalogue/service';
import { resolveActiveTenantIdBySlug } from '@/modules/tenants/service';

export const runtime = 'nodejs';

export const GET = withApiHandler<{ tenantSlug: string }>(
  async (req, { requestId }, { tenantSlug }) => {
    const tenantId = await resolveActiveTenantIdBySlug(tenantSlug);
    const categoryId = new URL(req.url).searchParams.get('categoryId') || undefined;
    return jsonOk(await listPublicProducts(tenantId, categoryId), requestId);
  },
);
