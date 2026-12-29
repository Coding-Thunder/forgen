import { CanActivate, ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Request } from 'express';
import { Types, type Model } from 'mongoose';
import {
  ERROR_CODES,
  MEMBERSHIP_STATUSES,
  TENANT_STATUSES,
  type TenantPermission,
} from '@forge/shared';
import { AppError } from '../../../common/app.error';
import { ApiKeysService } from '../../api-keys/api-keys.service';
import {
  AuthService,
  TENANT_ACCESS_COOKIE,
} from '../../auth/auth.service';
import { AUTH_SCOPES, type AuthScope } from '@forge/shared';
import {
  Membership,
  type MembershipDocument,
} from '../../memberships/schemas/membership.schema';
import { RbacService } from '../../rbac/rbac.service';
import { Tenant, type TenantDocument } from '../../tenants/schemas/tenant.schema';

export const TENANT_ID_HEADER = 'x-tenant-id';
export const API_KEY_HEADER = 'x-api-key';

function extractTenantToken(req: Request): string | null {
  const cookieToken = req.cookies?.[TENANT_ACCESS_COOKIE];
  if (typeof cookieToken === 'string' && cookieToken.length > 0) {
    return cookieToken;
  }
  const authHeader = req.header('authorization');
  if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
    return authHeader.slice(7).trim();
  }
  return null;
}

/**
 * Resolves and authorizes tenant context on the backend.
 * - Supports tenant-scoped API keys via `x-api-key` (SHA-256 hashed lookup).
 * - Otherwise requires a valid TENANT session JWT and verifies an active
 *   Membership record in MongoDB (never trusts client-supplied `x-tenant-id`).
 * - Rejects suspended tenants.
 */
@Injectable()
export class TenantContextGuard implements CanActivate {
  constructor(
    @InjectModel(Tenant.name) private readonly tenantModel: Model<TenantDocument>,
    @InjectModel(Membership.name)
    private readonly membershipModel: Model<MembershipDocument>,
    private readonly rbacService: RbacService,
    private readonly apiKeysService: ApiKeysService,
    private readonly authService: AuthService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request>();

    const rawApiKey = req.header(API_KEY_HEADER);
    if (rawApiKey) {
      const apiKeyCtx = await this.apiKeysService.resolveContextByKey(rawApiKey.trim());
      if (!apiKeyCtx) {
        throw new AppError(
          ERROR_CODES.API_KEY_INVALID,
          'Invalid or revoked API key',
          HttpStatus.UNAUTHORIZED,
        );
      }

      const tenant = await this.tenantModel.findById(apiKeyCtx.tenantId).lean().exec();
      if (!tenant || tenant.status === TENANT_STATUSES.SUSPENDED) {
        throw new AppError(
          ERROR_CODES.TENANT_SUSPENDED,
          'Tenant workspace is not active',
          HttpStatus.FORBIDDEN,
        );
      }

      req.tenantContext = apiKeyCtx;
      return true;
    }

    if (!req.authUser) {
      const token = extractTenantToken(req);
      if (!token) {
        throw new AppError(
          ERROR_CODES.UNAUTHORIZED,
          'Authentication required before resolving tenant context',
          HttpStatus.UNAUTHORIZED,
        );
      }
      req.authUser = await this.authService.verifyAccessToken(
        token,
        AUTH_SCOPES.TENANT as AuthScope,
      );
    }

    const headerTenantId = req.header(TENANT_ID_HEADER)?.trim();
    const requestedTenantId = headerTenantId || req.authUser.tenantId || null;

    if (!requestedTenantId || !Types.ObjectId.isValid(requestedTenantId)) {
      throw new AppError(
        ERROR_CODES.TENANT_CONTEXT_REQUIRED,
        'A valid active tenant must be selected',
        HttpStatus.BAD_REQUEST,
      );
    }

    const tenant = await this.tenantModel.findById(requestedTenantId).lean().exec();
    if (!tenant) {
      throw new AppError(
        ERROR_CODES.FORBIDDEN,
        'Access to requested tenant is denied',
        HttpStatus.FORBIDDEN,
      );
    }

    if (tenant.status === TENANT_STATUSES.SUSPENDED) {
      throw new AppError(
        ERROR_CODES.TENANT_SUSPENDED,
        'Tenant workspace is suspended',
        HttpStatus.FORBIDDEN,
      );
    }

    const membership = await this.membershipModel
      .findOne({
        tenantId: new Types.ObjectId(requestedTenantId),
        userId: new Types.ObjectId(req.authUser.sub),
        status: MEMBERSHIP_STATUSES.ACTIVE,
      })
      .lean()
      .exec();

    if (!membership) {
      throw new AppError(
        ERROR_CODES.TENANT_ISOLATION_VIOLATION,
        'Access to requested tenant is denied',
        HttpStatus.FORBIDDEN,
      );
    }

    const role = await this.rbacService.findTenantRoleById(
      requestedTenantId,
      membership.roleId.toString(),
    );
    if (!role) {
      throw new AppError(
        ERROR_CODES.FORBIDDEN,
        'Assigned role is invalid for this tenant',
        HttpStatus.FORBIDDEN,
      );
    }

    req.tenantContext = {
      tenantId: requestedTenantId,
      userId: req.authUser.sub,
      membershipId: membership._id.toString(),
      roleId: role._id.toString(),
      roleName: role.name,
      permissions: new Set(role.permissions as TenantPermission[]),
      authSource: 'session',
    };

    return true;
  }
}
