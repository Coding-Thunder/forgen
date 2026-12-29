import { CanActivate, ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { AUTH_SCOPES, ERROR_CODES, type AuthScope } from '@forge/shared';
import { AppError } from '../../../common/app.error';
import {
  ADMIN_ACCESS_COOKIE,
  AuthService,
  TENANT_ACCESS_COOKIE,
} from '../auth.service';

function extractToken(req: Request, cookieName: string): string | null {
  const cookieToken = req.cookies?.[cookieName];
  if (typeof cookieToken === 'string' && cookieToken.length > 0) {
    return cookieToken;
  }
  const authHeader = req.header('authorization');
  if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
    return authHeader.slice(7).trim();
  }
  return null;
}

@Injectable()
export class TenantAuthGuard implements CanActivate {
  constructor(private readonly authService: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request>();
    const token = extractToken(req, TENANT_ACCESS_COOKIE);
    if (!token) {
      throw new AppError(
        ERROR_CODES.UNAUTHORIZED,
        'Authentication required',
        HttpStatus.UNAUTHORIZED,
      );
    }
    req.authUser = await this.authService.verifyAccessToken(
      token,
      AUTH_SCOPES.TENANT as AuthScope,
    );
    return true;
  }
}

@Injectable()
export class AdminAuthGuard implements CanActivate {
  constructor(private readonly authService: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request>();
    const token = extractToken(req, ADMIN_ACCESS_COOKIE);
    if (!token) {
      throw new AppError(
        ERROR_CODES.ADMIN_ACCESS_REQUIRED,
        'Super-admin authentication required',
        HttpStatus.UNAUTHORIZED,
      );
    }
    req.authUser = await this.authService.verifyAccessToken(
      token,
      AUTH_SCOPES.ADMIN as AuthScope,
    );
    return true;
  }
}
