'use client';

import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { apiRequest, ApiClientError } from '@/lib/api-client';
import { getDictionary } from '@/lib/content';

interface HealthPayload {
  status: string;
  checks: Record<string, Record<string, unknown>>;
}

export default function AdminHealthPage() {
  const copy = getDictionary('en');
  const [health, setHealth] = React.useState<HealthPayload | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    (async () => {
      try {
        setHealth(await apiRequest<HealthPayload>('/admin/health', { tenantId: null }));
      } catch (err) {
        setError(err instanceof ApiClientError ? err.message : copy.errors.adminRequired);
      }
    })();
  }, [copy.errors.adminRequired]);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold text-white">{copy.admin.navigation.health}</h1>
      {error && <p role="alert" className="rounded-md bg-red-500/15 px-4 py-2 text-xs text-red-300">{error}</p>}
      {health && (
        <div className="grid gap-4 md:grid-cols-2">
          {Object.entries(health.checks).map(([name, detail]) => (
            <Card key={name} className="border-slate-800 bg-slate-900 text-slate-100">
              <CardHeader><CardTitle className="text-base capitalize text-white">{name}</CardTitle></CardHeader>
              <CardContent>
                <pre className="overflow-auto rounded bg-slate-950 p-3 text-xs text-slate-300">
                  {JSON.stringify(detail, null, 2)}
                </pre>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
