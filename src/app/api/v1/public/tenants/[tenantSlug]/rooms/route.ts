import { extractUploadedFile, jsonOk, withApiHandler } from '@/lib/http/handler';
import { uploadPublicRoom } from '@/modules/catalogue/service';
import { resolveActiveTenantIdBySlug } from '@/modules/tenants/service';

export const runtime = 'nodejs';

export const POST = withApiHandler<{ tenantSlug: string }>(
  async (req, { requestId }, { tenantSlug }) => {
    const tenantId = await resolveActiveTenantIdBySlug(tenantSlug);
    const sessionToken = req.headers.get('x-customer-session')?.trim() ?? '';
    const file = await extractUploadedFile(req, 'file');
    return jsonOk(await uploadPublicRoom(tenantId, sessionToken, file), requestId, 201);
  },
);
