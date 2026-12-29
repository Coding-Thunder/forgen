import { SignJWT, jwtVerify } from 'jose';
import { Types } from 'mongoose';
import { NextResponse } from 'next/server';
import {
  AUTH_SCOPES,
  ERROR_CODES,
  USER_STATUSES,
  type AuthScope,
  type AuthUserSummary,
} from '@forge/shared';
import { getDictionary } from '@forge/content';
import { getEnv } from '@/config/env';
import { connectMongo } from '@/server/database/mongo';
import { AppError } from '@/server/security/app-error';
import {
  generateOpaqueToken,
  hashPassword,
  sha256Hex,
  verifyPassword,
} from '@/server/security/crypto';
import { getSessionModel } from './session.model';
import { getUserModel, type UserDocument } from './user.model';

export const TENANT_ACCESS_COOKIE = 'forge_access';
export const TENANT_REFRESH_COOKIE = 'forge_refresh';
export const ADMIN_ACCESS_COOKIE = 'forge_admin_access';
export const ADMIN_REFRESH_COOKIE = 'forge_admin_refresh';

const TENANT_JWT_AUD = 'forge:tenant';
const ADMIN_JWT_AUD = 'forge:admin';

export interface AccessTokenPayload {
  sub: string;
  email: string;
  scope: AuthScope;
  isPlatformAdmin: boolean;
  tokenVersion: number;
  tenantId: string | null;
}

export interface IssuedAuthTokens {
  accessToken: string;
  refreshToken: string;
  accessTtlSeconds: number;
  refreshTtlSeconds: number;
  user: AuthUserSummary;
}

function getScopeConfig(scope: AuthScope) {
  const env = getEnv();
  if (scope === AUTH_SCOPES.ADMIN) {
    return {
      secret: new TextEncoder().encode(env.JWT_ADMIN_ACCESS_SECRET),
      accessTtlSeconds: env.ADMIN_ACCESS_TTL_SECONDS,
      refreshTtlSeconds: env.ADMIN_REFRESH_TTL_SECONDS,
      audience: ADMIN_JWT_AUD,
      accessCookie: ADMIN_ACCESS_COOKIE,
      refreshCookie: ADMIN_REFRESH_COOKIE,
    };
  }
  return {
    secret: new TextEncoder().encode(env.JWT_ACCESS_SECRET),
    accessTtlSeconds: env.JWT_ACCESS_TTL_SECONDS,
    refreshTtlSeconds: env.JWT_REFRESH_TTL_SECONDS,
    audience: TENANT_JWT_AUD,
    accessCookie: TENANT_ACCESS_COOKIE,
    refreshCookie: TENANT_REFRESH_COOKIE,
  };
}

export function readCookie(request: Request, name: string): string | null {
  const raw = request.headers.get('cookie');
  if (!raw) return null;
  for (const part of raw.split(';')) {
    const eq = part.indexOf('=');
    if (eq < 0) continue;
    if (part.slice(0, eq).trim() === name) {
      return decodeURIComponent(part.slice(eq + 1).trim());
    }
  }
  return null;
}

export function extractBearerOrCookie(request: Request, cookieName: string): string | null {
  const fromCookie = readCookie(request, cookieName);
  if (fromCookie) return fromCookie;
  const authHeader = request.headers.get('authorization');
  if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
    return authHeader.slice(7).trim();
  }
  return null;
}

export function attachAuthCookies(res: NextResponse, scope: AuthScope, tokens: IssuedAuthTokens): void {
  const env = getEnv();
  const cfg = getScopeConfig(scope);
  const base = {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: 'lax' as const,
    path: '/',
    ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
  };
  res.cookies.set(cfg.accessCookie, tokens.accessToken, { ...base, maxAge: tokens.accessTtlSeconds });
  res.cookies.set(cfg.refreshCookie, tokens.refreshToken, { ...base, maxAge: tokens.refreshTtlSeconds });
}

export function clearAuthCookies(res: NextResponse, scope: AuthScope): void {
  const env = getEnv();
  const cfg = getScopeConfig(scope);
  const base = {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: 'lax' as const,
    path: '/',
    maxAge: 0,
    ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
  };
  res.cookies.set(cfg.accessCookie, '', base);
  res.cookies.set(cfg.refreshCookie, '', base);
}

async function issueTokens(
  user: UserDocument,
  scope: AuthScope,
  userAgent: string | null,
  tenantId: string | null = null,
): Promise<IssuedAuthTokens> {
  const cfg = getScopeConfig(scope);
  const payload: AccessTokenPayload = {
    sub: user._id.toString(),
    email: user.email,
    scope,
    isPlatformAdmin: user.isPlatformAdmin,
    tokenVersion: user.tokenVersion,
    tenantId,
  };

  const accessToken = await new SignJWT(payload as unknown as Record<string, unknown>)
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setIssuer('forge-api')
    .setAudience(cfg.audience)
    .setExpirationTime(`${cfg.accessTtlSeconds}s`)
    .sign(cfg.secret);

  const refreshToken = generateOpaqueToken(48);
  const expiresAt = new Date(Date.now() + cfg.refreshTtlSeconds * 1000);
  await getSessionModel().create({
    userId: user._id,
    scope,
    tenantId: tenantId ? new Types.ObjectId(tenantId) : null,
    refreshTokenHash: sha256Hex(refreshToken),
    expiresAt,
    revokedAt: null,
    userAgent,
  });

  return {
    accessToken,
    refreshToken,
    accessTtlSeconds: cfg.accessTtlSeconds,
    refreshTtlSeconds: cfg.refreshTtlSeconds,
    user: {
      id: user._id.toString(),
      email: user.email,
      name: user.name,
      isPlatformAdmin: user.isPlatformAdmin,
      scope,
      tenantId,
    },
  };
}

export async function registerTenantUser(
  input: { name: string; email: string; password: string },
  userAgent: string | null,
): Promise<IssuedAuthTokens> {
  await connectMongo();
  const UserModel = getUserModel();
  const email = input.email.trim().toLowerCase();
  const existing = await UserModel.findOne({ email }).lean().exec();
  if (existing) {
    throw new AppError(ERROR_CODES.CONFLICT, 'An account with this email already exists', 409);
  }
  const passwordHash = await hashPassword(input.password);
  const user = await UserModel.create({
    email,
    name: input.name.trim(),
    passwordHash,
    status: USER_STATUSES.ACTIVE,
    isPlatformAdmin: false,
    tokenVersion: 0,
    lastLoginAt: new Date(),
  });
  return issueTokens(user, AUTH_SCOPES.TENANT, userAgent, null);
}

export async function loginUser(
  input: { email: string; password: string },
  scope: AuthScope,
  userAgent: string | null,
): Promise<IssuedAuthTokens> {
  await connectMongo();
  const errorsCopy = getDictionary('en').errors;
  const user = await getUserModel().findOne({ email: input.email.trim().toLowerCase() }).exec();

  if (!user || user.status !== USER_STATUSES.ACTIVE) {
    throw new AppError(ERROR_CODES.INVALID_CREDENTIALS, errorsCopy.invalidCredentials, 401);
  }
  const valid = await verifyPassword(input.password, user.passwordHash);
  if (!valid) {
    throw new AppError(ERROR_CODES.INVALID_CREDENTIALS, errorsCopy.invalidCredentials, 401);
  }
  if (scope === AUTH_SCOPES.ADMIN && !user.isPlatformAdmin) {
    throw new AppError(ERROR_CODES.ADMIN_ACCESS_REQUIRED, errorsCopy.adminRequired, 403);
  }
  user.lastLoginAt = new Date();
  await user.save();
  return issueTokens(user, scope, userAgent, null);
}

export async function verifyAccessToken(
  token: string,
  expectedScope: AuthScope,
): Promise<AccessTokenPayload> {
  await connectMongo();
  const errorsCopy = getDictionary('en').errors;
  const cfg = getScopeConfig(expectedScope);

  let payload: AccessTokenPayload;
  try {
    const verified = await jwtVerify(token, cfg.secret, {
      audience: cfg.audience,
      issuer: 'forge-api',
    });
    payload = verified.payload as unknown as AccessTokenPayload;
  } catch {
    throw new AppError(ERROR_CODES.UNAUTHORIZED, errorsCopy.unauthorized, 401);
  }

  if (payload.scope !== expectedScope) {
    throw new AppError(ERROR_CODES.FORBIDDEN, errorsCopy.forbidden, 403);
  }
  if (expectedScope === AUTH_SCOPES.ADMIN && !payload.isPlatformAdmin) {
    throw new AppError(ERROR_CODES.ADMIN_ACCESS_REQUIRED, errorsCopy.adminRequired, 403);
  }

  const user = await getUserModel().findById(payload.sub).lean().exec();
  if (!user || user.status !== USER_STATUSES.ACTIVE || user.tokenVersion !== payload.tokenVersion) {
    throw new AppError(ERROR_CODES.UNAUTHORIZED, errorsCopy.unauthorized, 401);
  }
  if (expectedScope === AUTH_SCOPES.ADMIN && !user.isPlatformAdmin) {
    throw new AppError(ERROR_CODES.ADMIN_ACCESS_REQUIRED, errorsCopy.adminRequired, 403);
  }
  return payload;
}

export async function requireTenantAuth(request: Request): Promise<AccessTokenPayload> {
  const token = extractBearerOrCookie(request, TENANT_ACCESS_COOKIE);
  if (!token) {
    throw new AppError(ERROR_CODES.UNAUTHORIZED, 'Authentication required', 401);
  }
  return verifyAccessToken(token, AUTH_SCOPES.TENANT);
}

export async function requireAdminAuth(request: Request): Promise<AccessTokenPayload> {
  const token = extractBearerOrCookie(request, ADMIN_ACCESS_COOKIE);
  if (!token) {
    throw new AppError(ERROR_CODES.ADMIN_ACCESS_REQUIRED, 'Super-admin authentication required', 401);
  }
  return verifyAccessToken(token, AUTH_SCOPES.ADMIN);
}

export async function refreshSession(
  refreshToken: string | null,
  expectedScope: AuthScope,
  userAgent: string | null,
): Promise<IssuedAuthTokens> {
  await connectMongo();
  const errorsCopy = getDictionary('en').errors;
  if (!refreshToken) {
    throw new AppError(ERROR_CODES.UNAUTHORIZED, 'Refresh token missing', 401);
  }
  const session = await getSessionModel()
    .findOne({
      refreshTokenHash: sha256Hex(refreshToken),
      scope: expectedScope,
      revokedAt: null,
    })
    .exec();

  if (!session || session.expiresAt.getTime() < Date.now()) {
    throw new AppError(ERROR_CODES.UNAUTHORIZED, errorsCopy.unauthorized, 401);
  }

  const user = await getUserModel().findById(session.userId).exec();
  if (!user || user.status !== USER_STATUSES.ACTIVE) {
    throw new AppError(ERROR_CODES.UNAUTHORIZED, errorsCopy.unauthorized, 401);
  }
  if (expectedScope === AUTH_SCOPES.ADMIN && !user.isPlatformAdmin) {
    throw new AppError(ERROR_CODES.ADMIN_ACCESS_REQUIRED, errorsCopy.adminRequired, 403);
  }

  session.revokedAt = new Date();
  await session.save();
  return issueTokens(
    user,
    expectedScope,
    userAgent,
    session.tenantId ? session.tenantId.toString() : null,
  );
}

export async function logoutSession(
  refreshToken: string | null,
  scope: AuthScope,
): Promise<void> {
  if (!refreshToken) return;
  await connectMongo();
  await getSessionModel().updateOne(
    { refreshTokenHash: sha256Hex(refreshToken), scope, revokedAt: null },
    { $set: { revokedAt: new Date() } },
  );
}
