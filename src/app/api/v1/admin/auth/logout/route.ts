import { AUTH_SCOPES } from '@forge/shared';
import { jsonOk, withApiHandler } from '@/lib/http/handler';
import {
  ADMIN_REFRESH_COOKIE,
  clearAuthCookies,
  logoutSession,
  readCookie,
} from '@/modules/auth/service';

export const runtime = 'nodejs';

export const POST = withApiHandler(async (req, { requestId }) => {
  await logoutSession(readCookie(req, ADMIN_REFRESH_COOKIE), AUTH_SCOPES.ADMIN);
  const res = jsonOk({ signedOut: true }, requestId);
  clearAuthCookies(res, AUTH_SCOPES.ADMIN);
  return res;
});
