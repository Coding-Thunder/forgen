import { jsonOk, parseJsonBody, withApiHandler } from '@/lib/http/handler';
import { createPublicLeadSchema } from '@/lib/validation/schemas';
import { submitPublicLead } from '@/modules/catalogue/service';
import { resolveActiveTenantIdBySlug } from '@/modules/tenants/service';

export const runtime = 'nodejs';

export const POST = withApiHandler<{ tenantSlug: string }>(
  async (req, { requestId }, { tenantSlug }) => {
    const tenantId = await resolveActiveTenantIdBySlug(tenantSlug);
    const dto = await parseJsonBody(req, createPublicLeadSchema);
    const sessionToken = req.headers.get('x-customer-session')?.trim();
    return jsonOk(await submitPublicLead(tenantId, dto, sessionToken), requestId, 201);
  },
);
