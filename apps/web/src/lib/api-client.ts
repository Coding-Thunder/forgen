import type { ApiErrorResponse, ApiSuccessResponse } from '@forge/shared';

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000/api/v1';

const ACTIVE_TENANT_STORAGE_KEY = 'forge_active_tenant_id';
const CUSTOMER_SESSION_STORAGE_KEY = 'forge_customer_session';

export function getActiveTenantId(): string | null {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem(ACTIVE_TENANT_STORAGE_KEY);
}

export function setActiveTenantId(tenantId: string | null): void {
  if (typeof window === 'undefined') return;
  if (tenantId) {
    window.localStorage.setItem(ACTIVE_TENANT_STORAGE_KEY, tenantId);
  } else {
    window.localStorage.removeItem(ACTIVE_TENANT_STORAGE_KEY);
  }
}

export function getOrCreateCustomerSession(): string {
  if (typeof window === 'undefined') return '';
  const existing = window.localStorage.getItem(CUSTOMER_SESSION_STORAGE_KEY);
  if (existing && existing.length >= 16) return existing;
  const generated =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? `cs_${crypto.randomUUID().replace(/-/g, '')}`
      : `cs_${Date.now()}_${Math.random().toString(36).slice(2, 16)}`;
  window.localStorage.setItem(CUSTOMER_SESSION_STORAGE_KEY, generated);
  return generated;
}

export class ApiClientError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status: number,
  ) {
    super(message);
  }
}

let refreshPromise: Promise<boolean> | null = null;

async function attemptSessionRefresh(isAdminPath: boolean): Promise<boolean> {
  if (refreshPromise) return refreshPromise;
  const endpoint = isAdminPath ? '/admin/auth/refresh' : '/auth/refresh';
  refreshPromise = fetch(`${API_BASE_URL}${endpoint}`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
  })
    .then((r) => r.ok)
    .catch(() => false)
    .finally(() => {
      refreshPromise = null;
    });
  return refreshPromise;
}

export async function apiRequest<T>(
  path: string,
  init: RequestInit & {
    tenantId?: string | null;
    isFormData?: boolean;
    skipRefresh?: boolean;
  } = {},
): Promise<T> {
  const { tenantId, isFormData, skipRefresh, headers: rawHeaders, ...rest } = init;
  const headers = new Headers(rawHeaders);
  if (!isFormData && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const effectiveTenant = tenantId !== undefined ? tenantId : getActiveTenantId();
  if (effectiveTenant && !headers.has('X-Tenant-Id')) {
    headers.set('X-Tenant-Id', effectiveTenant);
  }

  const doFetch = () =>
    fetch(`${API_BASE_URL}${path}`, {
      ...rest,
      credentials: 'include',
      headers,
    });

  let response = await doFetch();

  const isAuthEndpoint =
    path.startsWith('/auth/') ||
    path.startsWith('/admin/auth/') ||
    path.startsWith('/public/');

  if (response.status === 401 && !skipRefresh && !isAuthEndpoint) {
    const refreshed = await attemptSessionRefresh(path.startsWith('/admin'));
    if (refreshed) {
      response = await doFetch();
    }
  }

  const payload = (await response.json()) as
    | ApiSuccessResponse<T>
    | ApiErrorResponse;

  if (!response.ok || !payload.success) {
    const err = !payload.success ? payload.error : null;
    throw new ApiClientError(
      err?.code ?? 'INTERNAL_ERROR',
      err?.message ?? 'Request failed',
      response.status,
    );
  }

  return payload.data;
}
