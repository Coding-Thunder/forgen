'use client';

import * as React from 'react';
import { Badge } from '@/components/ui/badge';
import { apiRequest, ApiClientError } from '@/lib/api-client';
import { getDictionary } from '@/lib/content';

interface AuditItem {
  _id: string;
  action: string;
  resourceType: string;
  actorRole: string;
  createdAt: string;
}

export default function ActivityLogsPage() {
  const copy = getDictionary('en');
  const [items, setItems] = React.useState<AuditItem[]>([]);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    (async () => {
      try {
        const data = await apiRequest<{ items: AuditItem[] }>('/audit-logs');
        setItems(data.items);
      } catch (err) {
        setError(err instanceof ApiClientError ? err.message : copy.errors.generic);
      }
    })();
  }, [copy.errors.generic]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-3xl tracking-tight text-foreground">
          {copy.business.auditPanel.heading}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">{copy.business.auditPanel.subtitle}</p>
      </div>
      {error && (
        <p
          role="alert"
          className="rounded-md border border-destructive/25 bg-destructive/8 px-4 py-2.5 text-xs text-destructive"
        >
          {error}
        </p>
      )}
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">{copy.business.auditPanel.empty}</p>
      ) : (
        <div className="overflow-hidden rounded-lg border border-border bg-card">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border bg-muted/40 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Resource</th>
                  <th className="px-4 py-3">Actor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {items.map((log) => (
                  <tr key={log._id}>
                    <td className="whitespace-nowrap px-4 py-3 tabular-nums text-muted-foreground">
                      {new Date(log.createdAt).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 font-mono font-medium text-foreground">
                      {log.action}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">{log.resourceType}</td>
                    <td className="px-4 py-3">
                      <Badge variant="outline">{log.actorRole}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
