import {
  Types,
  type ClientSession,
  type HydratedDocument,
  type Model,
  type ProjectionType,
  type QueryFilter,
  type UpdateQuery,
} from 'mongoose';
import { ERROR_CODES, type TenantPermission } from '@forge/shared';
import { AppError } from '@/server/security/app-error';

export interface TenantContext {
  readonly tenantId: string;
  readonly userId: string | null;
  readonly membershipId: string | null;
  readonly roleId: string | null;
  readonly roleName: string;
  readonly permissions: ReadonlySet<TenantPermission>;
  readonly authSource: 'session' | 'api_key';
  readonly apiKeyId?: string;
}

export function hasAllPermissions(
  ctx: TenantContext,
  required: readonly TenantPermission[],
): boolean {
  return required.every((perm) => ctx.permissions.has(perm));
}

export interface TenantOwnedDocument {
  tenantId: Types.ObjectId;
}

export interface RepositoryQueryOptions {
  session?: ClientSession;
  sort?: Record<string, 1 | -1>;
  limit?: number;
  skip?: number;
  projection?: ProjectionType<unknown>;
}

function toObjectId(id: string, fieldName: string): Types.ObjectId {
  if (!Types.ObjectId.isValid(id)) {
    throw new AppError(ERROR_CODES.BAD_REQUEST, `Invalid ${fieldName} format`, 400);
  }
  return new Types.ObjectId(id);
}

function stripTenantId<T extends Record<string, unknown>>(payload: T): Omit<T, 'tenantId'> {
  const clone = { ...payload };
  delete clone.tenantId;
  return clone;
}

function sanitizeUpdatePayload<T>(update: UpdateQuery<T>): UpdateQuery<T> {
  const safe: Record<string, unknown> = { ...(update as Record<string, unknown>) };
  delete safe.tenantId;
  for (const op of ['$set', '$setOnInsert', '$unset']) {
    if (safe[op] && typeof safe[op] === 'object' && !Array.isArray(safe[op])) {
      const inner = { ...(safe[op] as Record<string, unknown>) };
      delete inner.tenantId;
      safe[op] = inner;
    }
  }
  return safe as UpdateQuery<T>;
}

export class BaseTenantScopedRepository<T extends TenantOwnedDocument> {
  constructor(protected readonly getModel: () => Model<T>) {}

  protected tenantFilter(ctx: TenantContext, filter: QueryFilter<T> = {}): QueryFilter<T> {
    if (!ctx?.tenantId) {
      throw new AppError(
        ERROR_CODES.TENANT_CONTEXT_REQUIRED,
        'Tenant context is required for data access',
        403,
      );
    }
    return {
      ...filter,
      tenantId: toObjectId(ctx.tenantId, 'tenantId'),
    };
  }

  async create(
    ctx: TenantContext,
    payload: Omit<T, 'tenantId'>,
    options?: { session?: ClientSession },
  ): Promise<HydratedDocument<T>> {
    const safePayload = stripTenantId(payload as unknown as Record<string, unknown>);
    const docs = await this.getModel().create(
      [{ ...safePayload, tenantId: toObjectId(ctx.tenantId, 'tenantId') } as never],
      { session: options?.session },
    );
    const created = docs[0];
    if (!created) {
      throw new Error('Failed to create tenant-scoped document');
    }
    return created as HydratedDocument<T>;
  }

  async findById(
    ctx: TenantContext,
    id: string,
    options?: RepositoryQueryOptions,
  ): Promise<HydratedDocument<T> | null> {
    if (!Types.ObjectId.isValid(id)) return null;
    const query = this.getModel().findOne(
      this.tenantFilter(ctx, { _id: new Types.ObjectId(id) } as QueryFilter<T>),
      options?.projection,
    );
    if (options?.session) query.session(options.session);
    return query.exec() as Promise<HydratedDocument<T> | null>;
  }

  async findOne(
    ctx: TenantContext,
    filter: QueryFilter<T>,
    options?: RepositoryQueryOptions,
  ): Promise<HydratedDocument<T> | null> {
    const query = this.getModel().findOne(this.tenantFilter(ctx, filter), options?.projection);
    if (options?.session) query.session(options.session);
    return query.exec() as Promise<HydratedDocument<T> | null>;
  }

  async findMany(
    ctx: TenantContext,
    filter: QueryFilter<T> = {},
    options?: RepositoryQueryOptions,
  ): Promise<HydratedDocument<T>[]> {
    const query = this.getModel().find(this.tenantFilter(ctx, filter), options?.projection);
    if (options?.sort) query.sort(options.sort);
    if (typeof options?.skip === 'number') query.skip(options.skip);
    if (typeof options?.limit === 'number') query.limit(Math.min(Math.max(options.limit, 1), 100));
    if (options?.session) query.session(options.session);
    return query.exec() as Promise<HydratedDocument<T>[]>;
  }

  async count(
    ctx: TenantContext,
    filter: QueryFilter<T> = {},
    options?: { session?: ClientSession },
  ): Promise<number> {
    const query = this.getModel().countDocuments(this.tenantFilter(ctx, filter));
    if (options?.session) query.session(options.session);
    return query.exec();
  }

  async updateById(
    ctx: TenantContext,
    id: string,
    update: UpdateQuery<T>,
    options?: { session?: ClientSession },
  ): Promise<HydratedDocument<T> | null> {
    if (!Types.ObjectId.isValid(id)) return null;
    const query = this.getModel().findOneAndUpdate(
      this.tenantFilter(ctx, { _id: new Types.ObjectId(id) } as QueryFilter<T>),
      sanitizeUpdatePayload(update),
      { returnDocument: 'after', runValidators: true, session: options?.session },
    );
    return query.exec() as Promise<HydratedDocument<T> | null>;
  }

  async deleteById(
    ctx: TenantContext,
    id: string,
    options?: { session?: ClientSession },
  ): Promise<boolean> {
    if (!Types.ObjectId.isValid(id)) return false;
    const res = await this.getModel()
      .deleteOne(
        this.tenantFilter(ctx, { _id: new Types.ObjectId(id) } as QueryFilter<T>),
        { session: options?.session },
      )
      .exec();
    return res.deletedCount === 1;
  }
}
