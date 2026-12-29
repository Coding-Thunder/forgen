'use client';

import * as React from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { apiRequest, ApiClientError } from '@/lib/api-client';
import { getDictionary } from '@/lib/content';

interface NotificationSummary {
  unreadCount: number;
  items: Array<{
    id: string;
    type: string;
    title: string;
    body: string;
    readAt: string | null;
  }>;
}

export default function NotificationsPage() {
  const copy = getDictionary('en');
  const [data, setData] = React.useState<NotificationSummary | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    try {
      setData(await apiRequest<NotificationSummary>('/notifications'));
      setError(null);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : copy.errors.generic);
    }
  }, [copy.errors.generic]);

  React.useEffect(() => {
    void load();
  }, [load]);

  async function markRead(id: string) {
    try {
      await apiRequest(`/notifications/${id}/read`, { method: 'PATCH' });
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : copy.errors.generic);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-serif text-3xl tracking-tight text-foreground">{copy.business.notificationsPanel.heading}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{copy.business.notificationsPanel.subtitle}</p>
        </div>
        {data && <Badge variant="accent">{copy.business.notificationsPanel.unreadLabel}: {data.unreadCount}</Badge>}
      </div>
      {error && <p role="alert" className="rounded-md bg-destructive/10 px-4 py-2 text-xs text-destructive">{error}</p>}
      {!data || data.items.length === 0 ? (
        <p className="text-sm text-muted-foreground">{copy.business.notificationsPanel.empty}</p>
      ) : (
        <div className="space-y-2">
          {data.items.map((n) => (
            <Card key={n.id} className={n.readAt ? 'opacity-70' : undefined}>
              <CardContent className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p className="text-sm font-medium text-foreground">{n.title}</p>
                  {n.body && <p className="text-xs text-muted-foreground">{n.body}</p>}
                </div>
                {!n.readAt && (
                  <Button size="sm" variant="outline" onClick={() => void markRead(n.id)}>
                    {copy.business.notificationsPanel.markRead}
                  </Button>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
