import { CanActivate, ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { ERROR_CODES, type TenantPermission } from '@forge/shared';
import { AppError } from '../../../common/app.error';
import { hasAllPermissions } from '../../../common/tenant/tenant-context';
import { REQUIRED_PERMISSIONS_KEY } from '../../../common/tenant/tenant.decorators';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<TenantPermission[] | undefined>(
      REQUIRED_PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!required || required.length === 0) {
      return true;
    }

    const req = context.switchToHttp().getRequest<Request>();
    if (!req.tenantContext) {
      throw new AppError(
        ERROR_CODES.TENANT_CONTEXT_REQUIRED,
        'Tenant context required for authorization',
        HttpStatus.FORBIDDEN,
      );
    }

    if (!hasAllPermissions(req.tenantContext, required)) {
      throw new AppError(
        ERROR_CODES.FORBIDDEN,
        'Insufficient permissions for this action',
        HttpStatus.FORBIDDEN,
      );
    }

    return true;
  }
}
