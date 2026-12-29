'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowRight } from 'lucide-react';
import { API_BASE_URL, apiRequest, ApiClientError } from '@/lib/api-client';
import { getDictionary } from '@/lib/content';

interface SharedVizMeta {
  id: string;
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
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="font-serif text-2xl tracking-tight text-foreground">
            {copy.common.brandName}
          </Link>
          <Link
            href="/studio"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-accent hover:underline"
          >
            Sample Studio
            <ArrowRight className="h-3.5 w-3.5" aria-hidden />
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-6 px-4 py-10 sm:px-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">
            Shared Preview
          </p>
          <h1 className="mt-1 font-serif text-3xl tracking-tight text-foreground">
            {copy.customer.results.sharePageHeading}
          </h1>
          {meta && (
            <p className="mt-1 text-xs text-muted-foreground">
              Link expires {new Date(meta.expiresAt).toLocaleDateString()}
            </p>
          )}
        </div>

        <div className="overflow-hidden rounded-lg border border-border bg-card p-3">
          {loading ? (
            <div className="aspect-[16/10] animate-pulse rounded bg-muted" />
          ) : error ? (
            <div className="py-16 text-center">
              <p role="alert" className="text-sm font-medium text-destructive">
                {error}
              </p>
              <Link
                href="/studio"
                className="mt-4 inline-flex h-9 items-center rounded-md border border-border px-4 text-xs font-medium hover:bg-muted"
              >
                Explore sample studio
              </Link>
            </div>
          ) : meta ? (
            <img
              src={`${API_BASE_URL}/public/share/${params.token}/content`}
              alt={copy.customer.results.previewLabel}
              className="w-full rounded-md object-contain"
            />
          ) : null}
        </div>

        <p className="text-xs leading-relaxed text-muted-foreground">
          {copy.common.disclaimers.aiApproximate}
        </p>
      </main>
    </div>
  );
}
