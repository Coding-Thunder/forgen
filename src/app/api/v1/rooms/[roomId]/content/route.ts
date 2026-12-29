import { binaryResponse, withApiHandler } from '@/lib/http/handler';
import { readTenantRoomBytes } from '@/modules/catalogue/service';
import { resolveTenantContext } from '@/server/security/tenant-context';

export const runtime = 'nodejs';

export const GET = withApiHandler<{ roomId: string }>(
  async (req, { requestId }, { roomId }) => {
    const ctx = await resolveTenantContext(req, { requiredPermissions: ['rooms:read'], allowApiKey: true });
    const res = await readTenantRoomBytes(ctx, roomId);
    return binaryResponse(res.bytes, res.meta.mimeType, 'private, max-age=300', requestId);
  },
);
