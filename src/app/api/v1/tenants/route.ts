import { jsonOk, parseJsonBody, withApiHandler } from '@/lib/http/handler';
import { createTenantSchema } from '@/lib/validation/schemas';
import { requireTenantAuth } from '@/modules/auth/service';
import { createTenantWithOwner } from '@/modules/tenants/service';

export const runtime = 'nodejs';

export const POST = withApiHandler(async (req, { requestId }) => {
  const user = await requireTenantAuth(req);
  const dto = await parseJsonBody(req, createTenantSchema);
  return jsonOk(await createTenantWithOwner(user.sub, dto, requestId), requestId, 201);
});
