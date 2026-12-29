import { AUTH_SCOPES } from '@forge/shared';
import { jsonOk, withApiHandler } from '@/lib/http/handler';
import {
  ADMIN_REFRESH_COOKIE,
  attachAuthCookies,
  readCookie,
  refreshSession,
} from '@/modules/auth/service';

export const runtime = 'nodejs';

export const POST = withApiHandler(async (req, { requestId }) => {
  const tokens = await refreshSession(
    readCookie(req, ADMIN_REFRESH_COOKIE),
    AUTH_SCOPES.ADMIN,
    req.headers.get('user-agent'),
  );
  const res = jsonOk({ user: tokens.user }, requestId);
  attachAuthCookies(res, AUTH_SCOPES.ADMIN, tokens);
  return res;
});
