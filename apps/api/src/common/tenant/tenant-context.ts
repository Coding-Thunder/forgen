import type { TenantPermission } from '@forge/shared';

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
  for (const perm of required) {
    if (!ctx.permissions.has(perm)) {
      return false;
    }
  }
  return true;
}
