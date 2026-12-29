'use client';

import * as React from 'react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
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
        <h1 className="text-2xl font-semibold text-foreground">{copy.business.auditPanel.heading}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{copy.business.auditPanel.subtitle}</p>
      </div>
      {error && <p role="alert" className="rounded-md bg-destructive/10 px-4 py-2 text-xs text-destructive">{error}</p>}
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">{copy.business.auditPanel.empty}</p>
      ) : (
        <div className="space-y-2">
          {items.map((log) => (
            <Card key={log._id}>
              <CardContent className="flex flex-wrap items-center justify-between gap-2 py-3 text-xs">
                <div className="flex items-center gap-2">
                  <Badge variant="outline">{log.actorRole}</Badge>
                  <span className="font-mono text-foreground">{log.action}</span>
                  <span className="text-muted-foreground">({log.resourceType})</span>
                </div>
                <span className="text-muted-foreground">{log.createdAt}</span>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
