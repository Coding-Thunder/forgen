import { jsonOk, parseJsonBody, withApiHandler } from '@/lib/http/handler';
import { adminGrantCreditsSchema } from '@/lib/validation/schemas';
import { adminGrantTenantCredits } from '@/modules/admin/service';
import { requireAdminAuth } from '@/modules/auth/service';

export const runtime = 'nodejs';

export const POST = withApiHandler<{ tenantId: string }>(
  async (req, { requestId }, { tenantId }) => {
    const admin = await requireAdminAuth(req);
    const dto = await parseJsonBody(req, adminGrantCreditsSchema);
    return jsonOk(await adminGrantTenantCredits(admin.sub, tenantId, dto, requestId), requestId, 201);
  },
);
