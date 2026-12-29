import assert from 'node:assert/strict';
import test from 'node:test';
import type { ExecutionContext } from '@nestjs/common';
import { Types } from 'mongoose';
import { AUTH_SCOPES, ERROR_CODES, TENANT_STATUSES } from '@forge/shared';
import { AppError } from '../../common/app.error';
import { AdminAuthGuard } from '../auth/guards/auth.guards';
import { ADMIN_ACCESS_COOKIE, TENANT_ACCESS_COOKIE } from '../auth/auth.service';
import { AdminService } from './admin.service';

function makeExecCtx(req: Record<string, unknown>): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => req }),
  } as unknown as ExecutionContext;
}

test('AdminAuthGuard rejects missing cookie and ignores tenant cookies', async () => {
  const verifyCalls: Array<{ token: string; scope: string }> = [];
  const authService = {
    verifyAccessToken: async (token: string, scope: string) => {
      verifyCalls.push({ token, scope });
      if (scope === AUTH_SCOPES.ADMIN && token === 'tenant-jwt') {
        throw new AppError(ERROR_CODES.FORBIDDEN, 'Wrong scope', 403);
      }
      return { sub: 'admin-1', scope, isPlatformAdmin: true };
    },
  };

  const guard = new AdminAuthGuard(authService as never);

  // Tenant cookie alone must NEVER authenticate an admin route.
  await assert.rejects(
    () =>
      guard.canActivate(
        makeExecCtx({
          cookies: { [TENANT_ACCESS_COOKIE]: 'tenant-jwt' },
          header: () => undefined,
        }),
      ),
    (err: unknown) =>
      err instanceof AppError && err.code === ERROR_CODES.ADMIN_ACCESS_REQUIRED,
  );

  // Tenant JWT sent as bearer header must be rejected under ADMIN scope.
  await assert.rejects(
    () =>
      guard.canActivate(
        makeExecCtx({
          cookies: {},
          header: (name: string) =>
            name === 'authorization' ? 'Bearer tenant-jwt' : undefined,
        }),
      ),
    (err: unknown) => err instanceof AppError && err.code === ERROR_CODES.FORBIDDEN,
  );
  assert.equal(verifyCalls[0]?.scope, AUTH_SCOPES.ADMIN);

  // Valid admin cookie succeeds.
  assert.equal(
    await guard.canActivate(
      makeExecCtx({
        cookies: { [ADMIN_ACCESS_COOKIE]: 'valid-admin-jwt' },
        header: () => undefined,
      }),
    ),
    true,
  );
});

test('AdminService omits passwordHash from user listings and audit-logs sensitive actions', async () => {
  const tenantId = new Types.ObjectId().toString();
  const adminId = new Types.ObjectId().toString();
  const auditEvents: Array<{ action: string; resourceType: string }> = [];
  let projectedFields: Record<string, unknown> | undefined;

  const userModel = {
    find: (_filter: unknown, projection: Record<string, unknown>) => {
      projectedFields = projection;
      return {
        sort: () => ({
          limit: () => ({
            lean: () => ({
              exec: async () => [
                {
                  _id: new Types.ObjectId(),
                  email: 'owner@example.com',
                  name: 'Owner',
                  status: 'ACTIVE',
                  isPlatformAdmin: false,
                  lastLoginAt: null,
                },
              ],
            }),
          }),
        }),
      };
    },
  };

  const tenantModel = {
    findById: () => ({
      lean: () => ({
        exec: async () => ({ _id: new Types.ObjectId(tenantId), slug: 'demo' }),
      }),
    }),
    findByIdAndUpdate: () => ({
      lean: () => ({
        exec: async () => ({
          _id: new Types.ObjectId(tenantId),
          slug: 'demo',
          status: TENANT_STATUSES.SUSPENDED,
        }),
      }),
    }),
  };

  const credits = {
    grantCredits: async () => ({
      _id: new Types.ObjectId(),
      amount: 50,
      balanceAfter: 50,
    }),
  };

  const auditLogs = {
    recordPlatformAction: async (
      _actorId: string,
      _role: string,
      input: { action: string; resourceType: string },
    ) => {
      auditEvents.push(input);
    },
  };

  const service = new AdminService(
    tenantModel as never,
    userModel as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    credits as never,
    auditLogs as never,
  );

  const users = await service.listUsers();
  assert.equal(projectedFields?.passwordHash, 0, 'Users query must exclude passwordHash');
  assert.equal('passwordHash' in (users[0] ?? {}), false);

  await service.updateTenantStatus(adminId, tenantId, TENANT_STATUSES.SUSPENDED);
  await service.grantTenantCredits(adminId, tenantId, {
    amount: 50,
    reason: 'Pilot grant',
    idempotencyKey: 'admin-grant-1',
  });

  assert.equal(auditEvents.length, 2);
  assert.equal(auditEvents[0]?.action, 'admin.tenant_status_updated');
  assert.equal(auditEvents[1]?.action, 'admin.credits_granted');
});
