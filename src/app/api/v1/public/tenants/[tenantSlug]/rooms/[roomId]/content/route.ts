import { binaryResponse, withApiHandler } from '@/lib/http/handler';
import { readPublicRoomBytes } from '@/modules/catalogue/service';
import { resolveActiveTenantIdBySlug } from '@/modules/tenants/service';

export const runtime = 'nodejs';

export const GET = withApiHandler<{ tenantSlug: string; roomId: string }>(
  async (req, { requestId }, { tenantSlug, roomId }) => {
    const tenantId = await resolveActiveTenantIdBySlug(tenantSlug);
    const sessionToken = req.headers.get('x-customer-session')?.trim() ?? '';
    const res = await readPublicRoomBytes(tenantId, roomId, sessionToken);
    return binaryResponse(res.bytes, res.meta.mimeType, 'private, max-age=300', requestId);
  },
);
