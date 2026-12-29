import { jsonOk, parseJsonBody, withApiHandler } from '@/lib/http/handler';
import { updateTenantSchema } from '@/lib/validation/schemas';
import { getCurrentTenant, updateCurrentTenant } from '@/modules/tenants/service';
import { resolveTenantContext } from '@/server/security/tenant-context';

export const runtime = 'nodejs';

export const GET = withApiHandler(async (req, { requestId }) => {
  const ctx = await resolveTenantContext(req, { requiredPermissions: ['tenant:read'] });
  return jsonOk(await getCurrentTenant(ctx), requestId);
});

export const PATCH = withApiHandler(async (req, { requestId }) => {
  const ctx = await resolveTenantContext(req, { requiredPermissions: ['tenant:update'] });
  const dto = await parseJsonBody(req, updateTenantSchema);
  return jsonOk(await updateCurrentTenant(ctx, dto, requestId), requestId);
});
