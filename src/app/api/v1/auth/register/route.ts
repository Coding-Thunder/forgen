import { AUTH_SCOPES } from '@forge/shared';
import { jsonOk, parseJsonBody, withApiHandler } from '@/lib/http/handler';
import { registerSchema } from '@/lib/validation/schemas';
import { attachAuthCookies, registerTenantUser } from '@/modules/auth/service';

export const runtime = 'nodejs';

export const POST = withApiHandler(async (req, { requestId }) => {
  const dto = await parseJsonBody(req, registerSchema);
  const tokens = await registerTenantUser(dto, req.headers.get('user-agent'));
  const res = jsonOk({ user: tokens.user }, requestId, 201);
  attachAuthCookies(res, AUTH_SCOPES.TENANT, tokens);
  return res;
});
