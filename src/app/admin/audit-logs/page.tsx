'use client';

import * as React from 'react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { apiRequest, ApiClientError } from '@/lib/api-client';
import { getDictionary } from '@/lib/content';

interface AuditItem {
  id: string;
  scope: string;
  action: string;
  resourceType: string;
  actorRole: string;
  createdAt: string;
}

export default function AdminAuditLogsPage() {
  const copy = getDictionary('en');
  const [logs, setLogs] = React.useState<AuditItem[]>([]);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    (async () => {
      try {
        const items = await apiRequest<AuditItem[]>('/admin/audit-logs', { tenantId: null });
        setLogs(items);
      } catch (err) {
        setError(err instanceof ApiClientError ? err.message : copy.errors.adminRequired);
      }
    })();
  }, [copy.errors.adminRequired]);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold text-white">{copy.admin.navigation.auditLogs}</h1>
      {error && (
        <p role="alert" className="rounded-md bg-red-500/15 px-4 py-2 text-xs text-red-300">
          {error}
        </p>
      )}
      <div className="space-y-2">
        {logs.map((log) => (
          <Card key={log.id} className="border-slate-800 bg-slate-900 text-xs">
            <CardContent className="flex flex-wrap items-center justify-between gap-2 py-3">
              <div className="flex items-center gap-2">
                <Badge className="bg-slate-800 text-amber-300">{log.scope}</Badge>
                <span className="font-mono text-white">{log.action}</span>
                <span className="text-slate-400">({log.resourceType})</span>
              </div>
              <span className="text-slate-400">{log.actorRole}</span>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
