import type { TenantStatus } from '@forge/shared';
import { jsonOk, parseJsonBody, withApiHandler } from '@/lib/http/handler';
import { updateTenantStatusSchema } from '@/lib/validation/schemas';
import { updateTenantStatus } from '@/modules/admin/service';
import { requireAdminAuth } from '@/modules/auth/service';

export const runtime = 'nodejs';

export const PATCH = withApiHandler<{ tenantId: string }>(
  async (req, { requestId }, { tenantId }) => {
    const admin = await requireAdminAuth(req);
    const dto = await parseJsonBody(req, updateTenantStatusSchema);
    return jsonOk(
      await updateTenantStatus(admin.sub, tenantId, dto.status as TenantStatus, requestId),
      requestId,
    );
  },
);
