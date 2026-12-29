'use client';

import * as React from 'react';
import { TENANT_STATUSES, type TenantStatus } from '@forge/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { apiRequest, ApiClientError } from '@/lib/api-client';
import { getDictionary } from '@/lib/content';

interface TenantItem {
  id: string;
  slug: string;
  name: string;
  status: TenantStatus;
}

export default function AdminTenantsPage() {
  const copy = getDictionary('en');
  const [tenants, setTenants] = React.useState<TenantItem[]>([]);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    try {
      const items = await apiRequest<TenantItem[]>('/admin/tenants', { tenantId: null });
      setTenants(items);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : copy.errors.adminRequired);
    }
  }, [copy.errors.adminRequired]);

  React.useEffect(() => {
    void load();
  }, [load]);

  async function setStatus(id: string, status: TenantStatus) {
    try {
      await apiRequest(`/admin/tenants/${id}/status`, {
        method: 'PATCH',
        tenantId: null,
        body: JSON.stringify({ status }),
      });
      setNotice(copy.notifications.saved);
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : copy.errors.generic);
    }
  }

  async function grantSampleCredits(id: string) {
    try {
      await apiRequest(`/admin/tenants/${id}/credits/grant`, {
        method: 'POST',
        tenantId: null,
        body: JSON.stringify({
          amount: 25,
          reason: 'Admin manual grant',
          idempotencyKey: `admin_${id}_${Date.now()}`,
        }),
      });
      setNotice(copy.notifications.saved);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : copy.errors.generic);
    }
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold text-white">{copy.admin.navigation.tenants}</h1>
      {error && (
        <p role="alert" className="rounded-md bg-red-500/15 px-4 py-2 text-xs text-red-300">
          {error}
        </p>
      )}
      {notice && (
        <p className="rounded-md bg-emerald-500/15 px-4 py-2 text-xs text-emerald-300">
          {notice}
        </p>
      )}
      <div className="space-y-3">
        {tenants.length === 0 ? (
          <Card className="border-slate-800 bg-slate-900">
            <CardHeader>
              <CardTitle className="text-sm text-slate-300">
                {copy.emptyStates.tenants.title}
              </CardTitle>
            </CardHeader>
          </Card>
        ) : (
          tenants.map((t) => (
            <Card key={t.id} className="border-slate-800 bg-slate-900 text-slate-100">
              <CardContent className="flex flex-wrap items-center justify-between gap-3 py-4">
                <div>
                  <p className="font-medium text-white">{t.name}</p>
                  <p className="text-xs text-slate-400">{t.slug}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge className="bg-slate-800 text-slate-200">{t.status}</Badge>
                  <Button
                    size="sm"
                    variant="outline"
                    className="border-slate-700 bg-slate-800 text-slate-100 hover:bg-slate-700"
                    onClick={() => void grantSampleCredits(t.id)}
                  >
                    +25 Credits
                  </Button>
                  {t.status === TENANT_STATUSES.SUSPENDED ? (
                    <Button
                      size="sm"
                      variant="accent"
                      onClick={() => void setStatus(t.id, TENANT_STATUSES.ACTIVE)}
                    >
                      Activate
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="outline"
                      className="border-red-500/40 bg-red-500/10 text-red-300 hover:bg-red-500/20"
                      onClick={() => void setStatus(t.id, TENANT_STATUSES.SUSPENDED)}
                    >
                      Suspend
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
