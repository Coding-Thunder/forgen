import { jsonOk, withApiHandler } from '@/lib/http/handler';
import { getPublicTenantBySlug } from '@/modules/tenants/service';

export const runtime = 'nodejs';

export const GET = withApiHandler<{ tenantSlug: string }>(
  async (_req, { requestId }, { tenantSlug }) =>
    jsonOk(await getPublicTenantBySlug(tenantSlug), requestId),
);
