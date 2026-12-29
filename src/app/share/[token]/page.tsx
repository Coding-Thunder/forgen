'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { API_BASE_URL, apiRequest, ApiClientError } from '@/lib/api-client';
import { getDictionary } from '@/lib/content';

interface SharedVizMeta {
  id: string;
  pipelineUsed: string;
  provider: string;
  model: string;
  expiresAt: string;
}

export default function ShareVisualizationPage() {
  const params = useParams<{ token: string }>();
  const copy = getDictionary('en');
  const [meta, setMeta] = React.useState<SharedVizMeta | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    (async () => {
      try {
        const data = await apiRequest<SharedVizMeta>(`/public/share/${params.token}`, {
          tenantId: null,
        });
        setMeta(data);
      } catch (err) {
        setError(
          err instanceof ApiClientError ? err.message : copy.customer.results.shareExpired,
        );
      } finally {
        setLoading(false);
      }
    })();
  }, [copy.customer.results.shareExpired, params.token]);

  return (
    <div className="min-h-screen bg-background px-4 py-10">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex items-center justify-between">
          <Link href="/" className="font-semibold tracking-tight text-primary">
            {copy.common.brandName}
          </Link>
          <Badge variant="outline">{copy.common.status.mockMode}</Badge>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>{copy.customer.results.sharePageHeading}</CardTitle>
            {meta && (
              <CardDescription>
                {copy.customer.results.pipelineLabel}: {meta.pipelineUsed} ·{' '}
                {copy.customer.results.providerLabel}: {meta.provider}
              </CardDescription>
            )}
          </CardHeader>
          <CardContent className="space-y-4">
            {loading ? (
              <p className="text-sm text-muted-foreground">{copy.common.status.loading}</p>
            ) : error ? (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            ) : meta ? (
              <img
                src={`${API_BASE_URL}/public/share/${params.token}/content`}
                alt={copy.customer.results.previewLabel}
                className="w-full rounded-md border border-border object-contain"
              />
            ) : null}
            <p className="text-xs text-muted-foreground">
              {copy.common.disclaimers.aiApproximate}
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
