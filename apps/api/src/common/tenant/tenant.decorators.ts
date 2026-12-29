import { createParamDecorator, ExecutionContext, HttpStatus, SetMetadata } from '@nestjs/common';
import type { Request } from 'express';
import { ERROR_CODES, type TenantPermission } from '@forge/shared';
import { AppError } from '../app.error';
import type { TenantContext } from './tenant-context';

export const REQUIRED_PERMISSIONS_KEY = 'forge:required_permissions';

export const RequirePermissions = (...permissions: TenantPermission[]) =>
  SetMetadata(REQUIRED_PERMISSIONS_KEY, permissions);

export const CurrentTenant = createParamDecorator(
  (_data: unknown, context: ExecutionContext): TenantContext => {
    const req = context.switchToHttp().getRequest<Request>();
    if (!req.tenantContext) {
      throw new AppError(
        ERROR_CODES.TENANT_CONTEXT_REQUIRED,
        'Tenant context could not be resolved',
        HttpStatus.FORBIDDEN,
      );
    }
    return req.tenantContext;
  },
);
