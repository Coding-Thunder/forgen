import { AUTH_SCOPES } from '@forge/shared';
import { jsonOk, withApiHandler } from '@/lib/http/handler';
import {
  clearAuthCookies,
  logoutSession,
  readCookie,
  TENANT_REFRESH_COOKIE,
} from '@/modules/auth/service';

export const runtime = 'nodejs';

export const POST = withApiHandler(async (req, { requestId }) => {
  await logoutSession(readCookie(req, TENANT_REFRESH_COOKIE), AUTH_SCOPES.TENANT);
  const res = jsonOk({ signedOut: true }, requestId);
  clearAuthCookies(res, AUTH_SCOPES.TENANT);
  return res;
});
