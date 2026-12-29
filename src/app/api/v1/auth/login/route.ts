import { AUTH_SCOPES } from '@forge/shared';
import { jsonOk, parseJsonBody, withApiHandler } from '@/lib/http/handler';
import { loginSchema } from '@/lib/validation/schemas';
import { attachAuthCookies, loginUser } from '@/modules/auth/service';

export const runtime = 'nodejs';

export const POST = withApiHandler(async (req, { requestId }) => {
  const dto = await parseJsonBody(req, loginSchema);
  const tokens = await loginUser(dto, AUTH_SCOPES.TENANT, req.headers.get('user-agent'));
  const res = jsonOk({ user: tokens.user }, requestId);
  attachAuthCookies(res, AUTH_SCOPES.TENANT, tokens);
  return res;
});
