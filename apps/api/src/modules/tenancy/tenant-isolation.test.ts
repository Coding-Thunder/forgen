import assert from 'node:assert/strict';
import test from 'node:test';
import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Types } from 'mongoose';
import {
  DEFAULT_TENANT_ROLE_PERMISSIONS,
  ERROR_CODES,
  MEMBERSHIP_STATUSES,
  TENANT_STATUSES,
  type TenantPermission,
} from '@forge/shared';
import { AppError } from '../../common/app.error';
import type { TenantContext } from '../../common/tenant/tenant-context';
import { BaseTenantScopedRepository } from '../../database/tenant-scoped.repository';
import { ApiKeysService } from '../api-keys/api-keys.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { MembershipsService } from '../memberships/memberships.service';
import { PermissionsGuard } from '../rbac/guards/permissions.guard';
import { TenantContextGuard } from './guards/tenant-context.guard';

interface FakeDoc {
  _id: Types.ObjectId;
  tenantId: Types.ObjectId;
  name: string;
}

class InMemoryScopedModel {
  readonly rows: FakeDoc[] = [];

  private matches(row: FakeDoc, filter: Record<string, unknown>): boolean {
    for (const [k, v] of Object.entries(filter)) {
      const rv = (row as unknown as Record<string, unknown>)[k];
      if (v instanceof Types.ObjectId && rv instanceof Types.ObjectId) {
        if (!v.equals(rv)) return false;
      } else if (rv !== v) {
        return false;
      }
    }
    return true;
  }

  async create(docs: Array<Record<string, unknown>>) {
    const created = docs.map((d) => {
      const doc: FakeDoc = {
        _id: new Types.ObjectId(),
        tenantId: d.tenantId as Types.ObjectId,
        name: String(d.name ?? ''),
      };
      this.rows.push(doc);
      return doc;
    });
    return created;
  }

  findOne(filter: Record<string, unknown>) {
    const row = this.rows.find((r) => this.matches(r, filter)) ?? null;
    return {
      session() {
        return this;
      },
      async exec() {
        return row;
      },
    };
  }

  find(filter: Record<string, unknown>) {
    const list = this.rows.filter((r) => this.matches(r, filter));
    return {
      sort() {
        return this;
      },
      skip() {
        return this;
      },
      limit() {
        return this;
      },
      session() {
        return this;
      },
      async exec() {
        return list;
      },
    };
  }

  countDocuments(filter: Record<string, unknown>) {
    const n = this.rows.filter((r) => this.matches(r, filter)).length;
    return {
      session() {
        return this;
      },
      async exec() {
        return n;
      },
    };
  }

  findOneAndUpdate(
    filter: Record<string, unknown>,
    update: { $set?: Record<string, unknown> },
  ) {
    const row = this.rows.find((r) => this.matches(r, filter)) ?? null;
    if (row && update.$set) {
      Object.assign(row, update.$set);
    }
    return {
      async exec() {
        return row;
      },
    };
  }

  deleteOne(filter: Record<string, unknown>) {
    const idx = this.rows.findIndex((r) => this.matches(r, filter));
    let deletedCount = 0;
    if (idx >= 0) {
      this.rows.splice(idx, 1);
      deletedCount = 1;
    }
    return {
      async exec() {
        return { deletedCount };
      },
    };
  }
}

class FakeScopedRepository extends BaseTenantScopedRepository<FakeDoc> {
  constructor(model: InMemoryScopedModel) {
    super(model as never);
  }
}

function makeCtx(
  tenantId: string,
  userId: string,
  permissions: readonly TenantPermission[],
  roleName = 'owner',
): TenantContext {
  return {
    tenantId,
    userId,
    membershipId: new Types.ObjectId().toString(),
    roleId: new Types.ObjectId().toString(),
    roleName,
    permissions: new Set(permissions),
    authSource: 'session',
  };
}

function makeExecutionContext(req: Record<string, unknown>): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => req }),
    getHandler: () => ({}),
    getClass: () => ({}),
  } as unknown as ExecutionContext;
}

test('TenantScopedRepository blocks cross-tenant IDOR read, update, delete, and spoofed filters', async () => {
  const model = new InMemoryScopedModel();
  const repo = new FakeScopedRepository(model);

  const tenantAId = new Types.ObjectId().toString();
  const tenantBId = new Types.ObjectId().toString();
  const userA = new Types.ObjectId().toString();
  const userB = new Types.ObjectId().toString();
  const ctxA = makeCtx(tenantAId, userA, DEFAULT_TENANT_ROLE_PERMISSIONS.owner);
  const ctxB = makeCtx(tenantBId, userB, DEFAULT_TENANT_ROLE_PERMISSIONS.owner);

  // Attempt to inject Tenant B's tenantId on create under Tenant A context.
  const docA = await repo.create(ctxA, {
    name: 'Tenant A Marble',
    tenantId: new Types.ObjectId(tenantBId),
  } as never);
  assert.equal(docA.tenantId.toString(), tenantAId, 'Create must ignore spoofed tenantId');

  const docB = await repo.create(ctxB, { name: 'Tenant B Granite' } as never);

  // Cross-tenant IDOR read by exact _id must return null.
  assert.equal(await repo.findById(ctxA, docB._id.toString()), null);

  // Spoofed filter tenantId must be overwritten by ctx.tenantId.
  const spoofedFind = await repo.findOne(ctxA, {
    tenantId: new Types.ObjectId(tenantBId),
    name: 'Tenant B Granite',
  });
  assert.equal(spoofedFind, null);

  // Cross-tenant list/count must only include Tenant A docs.
  assert.equal(await repo.count(ctxA), 1);
  assert.equal((await repo.findMany(ctxA)).length, 1);

  // Cross-tenant update & re-parenting attempt must fail / ignore tenantId.
  assert.equal(
    await repo.updateById(ctxA, docB._id.toString(), { $set: { name: 'HACKED' } }),
    null,
  );
  assert.equal(docB.name, 'Tenant B Granite');

  await repo.updateById(ctxA, docA._id.toString(), {
    $set: { name: 'Tenant A Renamed', tenantId: new Types.ObjectId(tenantBId) },
  });
  assert.equal(docA.tenantId.toString(), tenantAId, 'Update must never re-parent tenantId');

  // Cross-tenant delete must fail and preserve Tenant B's document.
  assert.equal(await repo.deleteById(ctxA, docB._id.toString()), false);
  assert.notEqual(await repo.findById(ctxB, docB._id.toString()), null);
});

test('TenantContextGuard blocks spoofed x-tenant-id and suspended tenants', async () => {
  const tenantAId = new Types.ObjectId();
  const tenantBId = new Types.ObjectId();
  const userAId = new Types.ObjectId();
  const roleAId = new Types.ObjectId();

  const tenantDocs = new Map<string, { _id: Types.ObjectId; status: string }>([
    [tenantAId.toString(), { _id: tenantAId, status: TENANT_STATUSES.ACTIVE }],
    [tenantBId.toString(), { _id: tenantBId, status: TENANT_STATUSES.ACTIVE }],
  ]);

  const tenantModel = {
    findById: (id: string) => ({
      lean: () => ({
        exec: async () => tenantDocs.get(id) ?? null,
      }),
    }),
  };

  const membershipModel = {
    findOne: (filter: { tenantId: Types.ObjectId; userId: Types.ObjectId }) => ({
      lean: () => ({
        exec: async () =>
          filter.tenantId.equals(tenantAId) && filter.userId.equals(userAId)
            ? {
                _id: new Types.ObjectId(),
                tenantId: tenantAId,
                userId: userAId,
                roleId: roleAId,
                status: MEMBERSHIP_STATUSES.ACTIVE,
              }
            : null,
      }),
    }),
  };

  const rbacService = {
    findTenantRoleById: async (tId: string, rId: string) =>
      tId === tenantAId.toString() && rId === roleAId.toString()
        ? {
            _id: roleAId,
            name: 'editor',
            permissions: [...DEFAULT_TENANT_ROLE_PERMISSIONS.editor],
          }
        : null,
  };

  const apiKeysService = {
    resolveContextByKey: async (key: string) =>
      key === 'fg_valid.secret'
        ? makeCtx(tenantAId.toString(), new Types.ObjectId().toString(), ['catalogue:read'], 'api_key')
        : null,
  };

  const guard = new TenantContextGuard(
    tenantModel as never,
    membershipModel as never,
    rbacService as never,
    apiKeysService as never,
    { verifyAccessToken: async () => { throw new Error('unexpected'); } } as never,
  );

  // User A attempting to spoof Tenant B header is rejected.
  const spoofReq: Record<string, unknown> = {
    authUser: { sub: userAId.toString(), tenantId: null },
    header: (name: string) => (name === 'x-tenant-id' ? tenantBId.toString() : undefined),
  };
  await assert.rejects(
    () => guard.canActivate(makeExecutionContext(spoofReq)),
    (err: unknown) =>
      err instanceof AppError && err.code === ERROR_CODES.TENANT_ISOLATION_VIOLATION,
  );

  // User A accessing own Tenant A succeeds and populates tenantContext.
  const validReq: Record<string, unknown> = {
    authUser: { sub: userAId.toString(), tenantId: null },
    header: (name: string) => (name === 'x-tenant-id' ? tenantAId.toString() : undefined),
  };
  assert.equal(await guard.canActivate(makeExecutionContext(validReq)), true);
  assert.equal((validReq.tenantContext as TenantContext).tenantId, tenantAId.toString());

  // Suspended tenant rejected for both session and API key.
  tenantDocs.set(tenantAId.toString(), { _id: tenantAId, status: TENANT_STATUSES.SUSPENDED });
  await assert.rejects(
    () => guard.canActivate(makeExecutionContext(validReq)),
    (err: unknown) => err instanceof AppError && err.code === ERROR_CODES.TENANT_SUSPENDED,
  );

  const apiKeyReq: Record<string, unknown> = {
    header: (name: string) => (name === 'x-api-key' ? 'fg_valid.secret' : undefined),
  };
  await assert.rejects(
    () => guard.canActivate(makeExecutionContext(apiKeyReq)),
    (err: unknown) => err instanceof AppError && err.code === ERROR_CODES.TENANT_SUSPENDED,
  );

  // Invalid API key rejected.
  const badKeyReq: Record<string, unknown> = {
    header: (name: string) => (name === 'x-api-key' ? 'fg_revoked.bad' : undefined),
  };
  await assert.rejects(
    () => guard.canActivate(makeExecutionContext(badKeyReq)),
    (err: unknown) => err instanceof AppError && err.code === ERROR_CODES.API_KEY_INVALID,
  );
});

test('PermissionsGuard fails closed when permission or tenantContext is missing', () => {
  const reflector = {
    getAllAndOverride: () => ['members:manage'],
  } as unknown as Reflector;
  const guard = new PermissionsGuard(reflector);

  assert.throws(
    () => guard.canActivate(makeExecutionContext({})),
    (err: unknown) => err instanceof AppError && err.code === ERROR_CODES.TENANT_CONTEXT_REQUIRED,
  );

  const viewerCtx = makeCtx(
    new Types.ObjectId().toString(),
    new Types.ObjectId().toString(),
    DEFAULT_TENANT_ROLE_PERMISSIONS.viewer,
    'viewer',
  );
  assert.throws(
    () => guard.canActivate(makeExecutionContext({ tenantContext: viewerCtx })),
    (err: unknown) => err instanceof AppError && err.code === ERROR_CODES.FORBIDDEN,
  );

  const ownerCtx = makeCtx(
    new Types.ObjectId().toString(),
    new Types.ObjectId().toString(),
    DEFAULT_TENANT_ROLE_PERMISSIONS.owner,
    'owner',
  );
  assert.equal(guard.canActivate(makeExecutionContext({ tenantContext: ownerCtx })), true);
});

test('MembershipsService blocks cross-tenant role assignment and protects last owner', async () => {
  const tenantAId = new Types.ObjectId().toString();
  const ownerRoleId = new Types.ObjectId();
  const foreignRoleId = new Types.ObjectId();
  const memberId = new Types.ObjectId();
  const ctxA = makeCtx(
    tenantAId,
    new Types.ObjectId().toString(),
    DEFAULT_TENANT_ROLE_PERMISSIONS.owner,
  );

  const membershipsRepo = {
    findById: async () => ({
      _id: memberId,
      tenantId: new Types.ObjectId(tenantAId),
      userId: new Types.ObjectId(),
      roleId: ownerRoleId,
      status: MEMBERSHIP_STATUSES.ACTIVE,
    }),
    count: async () => 1,
    findOne: async () => null,
    create: async () => {
      throw new Error('should not reach create');
    },
    updateById: async () => {
      throw new Error('should not reach update');
    },
  };

  const userModel = {
    findOne: () => ({
      lean: () => ({ exec: async () => ({ _id: new Types.ObjectId() }) }),
    }),
  };

  const rbacService = {
    findTenantRoleById: async (_tenantId: string, roleId: string) =>
      roleId === ownerRoleId.toString()
        ? { _id: ownerRoleId, name: 'owner', permissions: [] }
        : null,
  };

  const auditLogs = { recordTenantAction: async () => undefined };
  const service = new MembershipsService(
    membershipsRepo as never,
    userModel as never,
    rbacService as never,
    auditLogs as never,
  );

  // Rejects role belonging to another tenant.
  await assert.rejects(
    () =>
      service.addMember(ctxA, {
        email: 'user@example.com',
        roleId: foreignRoleId.toString(),
      }),
    (err: unknown) => err instanceof AppError && err.code === ERROR_CODES.FORBIDDEN,
  );

  // Protects last active owner from being disabled.
  await assert.rejects(
    () => service.updateMember(ctxA, memberId.toString(), { status: MEMBERSHIP_STATUSES.DISABLED }),
    (err: unknown) => err instanceof AppError && err.code === ERROR_CODES.LAST_OWNER_PROTECTED,
  );
});

test('ApiKeysService hashes keys, returns plaintext once, and rejects invalid scopes', async () => {
  const tenantAId = new Types.ObjectId().toString();
  const ctxA = makeCtx(
    tenantAId,
    new Types.ObjectId().toString(),
    DEFAULT_TENANT_ROLE_PERMISSIONS.owner,
  );

  let savedHash = '';
  const apiKeysRepo = {
    create: async (_ctx: TenantContext, payload: Record<string, unknown>) => {
      savedHash = String(payload.keyHash);
      return {
        _id: new Types.ObjectId(),
        ...payload,
      };
    },
    findActiveByHash: async (hash: string) =>
      hash === savedHash
        ? {
            _id: new Types.ObjectId(),
            tenantId: new Types.ObjectId(tenantAId),
            scopes: ['catalogue:read'],
            expiresAt: null,
          }
        : null,
  };

  const auditLogs = { recordTenantAction: async () => undefined };
  const service = new ApiKeysService(apiKeysRepo as never, auditLogs as never);

  await assert.rejects(
    () => service.createKey(ctxA, { name: 'Bad', scopes: ['platform:tenants:manage'] }),
    (err: unknown) => err instanceof AppError && err.code === ERROR_CODES.VALIDATION_ERROR,
  );

  const created = await service.createKey(ctxA, {
    name: 'Storefront',
    scopes: ['catalogue:read'],
  });
  assert.ok(created.key.startsWith('fg_'));
  assert.notEqual(savedHash, created.key, 'Plaintext API key must never be stored');

  const resolved = await service.resolveContextByKey(created.key);
  assert.equal(resolved?.tenantId, tenantAId);
  assert.equal(await service.resolveContextByKey('fg_fake.wrong'), null);
});

test('AuditLogsService redacts sensitive metadata before persistence', async () => {
  const captured: Array<Record<string, unknown>> = [];
  const auditModel = {
    create: async (docs: Array<Record<string, unknown>>) => {
      captured.push(...docs);
    },
  };
  const service = new AuditLogsService(auditModel as never);
  const ctx = makeCtx(
    new Types.ObjectId().toString(),
    new Types.ObjectId().toString(),
    DEFAULT_TENANT_ROLE_PERMISSIONS.owner,
  );

  await service.recordTenantAction(ctx, {
    action: 'api_key.created',
    resourceType: 'api_key',
    metadata: {
      password: 'plaintext-password',
      apiKey: 'secret-api-key',
      uri: 'mongodb+srv://admin:pw@cluster.example.net/forge',
      safeField: 'visible',
    },
  });

  const meta = captured[0]?.metadata as Record<string, unknown>;
  assert.equal(meta.password, '[REDACTED]');
  assert.equal(meta.apiKey, '[REDACTED]');
  assert.equal(meta.uri, 'mongodb+srv://[REDACTED]@cluster.example.net/forge');
  assert.equal(meta.safeField, 'visible');
});
