import { binaryResponse, withApiHandler } from '@/lib/http/handler';
import { readAssetBytes } from '@/modules/catalogue/service';
import { resolveTenantContext } from '@/server/security/tenant-context';

export const runtime = 'nodejs';

export const GET = withApiHandler<{ assetId: string }>(
  async (req, { requestId }, { assetId }) => {
    const ctx = await resolveTenantContext(req, { requiredPermissions: ['assets:read'], allowApiKey: true });
    const res = await readAssetBytes(ctx, assetId);
    return binaryResponse(res.bytes, res.meta.mimeType, 'private, max-age=300', requestId);
  },
);
