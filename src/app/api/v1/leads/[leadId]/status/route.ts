import type { LeadStatus } from '@forge/shared';
import { jsonOk, parseJsonBody, withApiHandler } from '@/lib/http/handler';
import { updateLeadStatusSchema } from '@/lib/validation/schemas';
import { updateLeadStatus } from '@/modules/catalogue/service';
import { resolveTenantContext } from '@/server/security/tenant-context';

export const runtime = 'nodejs';

export const PATCH = withApiHandler<{ leadId: string }>(
  async (req, { requestId }, { leadId }) => {
    const ctx = await resolveTenantContext(req, { requiredPermissions: ['leads:manage'], allowApiKey: true });
    const dto = await parseJsonBody(req, updateLeadStatusSchema);
    return jsonOk(await updateLeadStatus(ctx, leadId, dto.status as LeadStatus, requestId), requestId);
  },
);
