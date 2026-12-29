import { jsonOk, withApiHandler } from '@/lib/http/handler';
import { revokeApiKey } from '@/modules/api-keys/service';
import { resolveTenantContext } from '@/server/security/tenant-context';

export const runtime = 'nodejs';

export const DELETE = withApiHandler<{ keyId: string }>(
  async (req, { requestId }, { keyId }) => {
    const ctx = await resolveTenantContext(req, { requiredPermissions: ['api-keys:manage'] });
    return jsonOk(await revokeApiKey(ctx, keyId, requestId), requestId);
  },
);
