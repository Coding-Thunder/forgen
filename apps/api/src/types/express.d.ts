import type { TenantContext } from '../common/tenant/tenant-context';
import type { AccessTokenPayload } from '../modules/auth/auth.service';

declare global {
  namespace Express {
    interface Request {
      requestId?: string;
      authUser?: AccessTokenPayload;
      tenantContext?: TenantContext;
    }
  }
}

export {};
