import { jsonOk, parseJsonBody, withApiHandler } from '@/lib/http/handler';
import { createApiKeySchema } from '@/lib/validation/schemas';
import { createApiKey, listApiKeys } from '@/modules/api-keys/service';
import { resolveTenantContext } from '@/server/security/tenant-context';

export const runtime = 'nodejs';

export const GET = withApiHandler(async (req, { requestId }) => {
  const ctx = await resolveTenantContext(req, { requiredPermissions: ['api-keys:manage'] });
  return jsonOk(await listApiKeys(ctx), requestId);
});

export const POST = withApiHandler(async (req, { requestId }) => {
  const ctx = await resolveTenantContext(req, { requiredPermissions: ['api-keys:manage'] });
  const dto = await parseJsonBody(req, createApiKeySchema);
  return jsonOk(await createApiKey(ctx, dto, requestId), requestId, 201);
});
