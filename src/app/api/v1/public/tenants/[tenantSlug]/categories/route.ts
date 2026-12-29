import { jsonOk, withApiHandler } from '@/lib/http/handler';
import { listCategoriesForTenantId } from '@/modules/catalogue/service';
import { resolveActiveTenantIdBySlug } from '@/modules/tenants/service';

export const runtime = 'nodejs';

export const GET = withApiHandler<{ tenantSlug: string }>(
  async (_req, { requestId }, { tenantSlug }) => {
    const tenantId = await resolveActiveTenantIdBySlug(tenantSlug);
    return jsonOk(await listCategoriesForTenantId(tenantId), requestId);
  },
);
