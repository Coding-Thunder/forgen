import { AUTH_SCOPES } from '@forge/shared';
import { jsonOk, withApiHandler } from '@/lib/http/handler';
import {
  attachAuthCookies,
  readCookie,
  refreshSession,
  TENANT_REFRESH_COOKIE,
} from '@/modules/auth/service';

export const runtime = 'nodejs';

export const POST = withApiHandler(async (req, { requestId }) => {
  const tokens = await refreshSession(
    readCookie(req, TENANT_REFRESH_COOKIE),
    AUTH_SCOPES.TENANT,
    req.headers.get('user-agent'),
  );
  const res = jsonOk({ user: tokens.user }, requestId);
  attachAuthCookies(res, AUTH_SCOPES.TENANT, tokens);
  return res;
});
