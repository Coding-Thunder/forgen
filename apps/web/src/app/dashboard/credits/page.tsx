'use client';

import * as React from 'react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { apiRequest, ApiClientError } from '@/lib/api-client';
import { getDictionary } from '@/lib/content';

interface CreditSummary {
  account: {
    available: number;
    reserved: number;
    lifetimeGranted: number;
    lifetimeConsumed: number;
  };
  transactions: Array<{
    id: string;
    type: string;
    amount: number;
    balanceAfter: number;
    reservedAfter: number;
    reason: string;
    createdAt: string;
  }>;
}

export default function CreditsPage() {
  const copy = getDictionary('en');
  const [summary, setSummary] = React.useState<CreditSummary | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    (async () => {
      try {
        const data = await apiRequest<CreditSummary>('/credits');
        setSummary(data);
      } catch (err) {
        setError(err instanceof ApiClientError ? err.message : copy.errors.generic);
      } finally {
        setLoading(false);
      }
    })();
  }, [copy.errors.generic]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          {copy.business.credits.heading}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">{copy.business.credits.subtitle}</p>
      </div>

      {error && (
        <p role="alert" className="rounded-md bg-destructive/10 px-4 py-2 text-xs text-destructive">
          {error}
        </p>
      )}

      {loading ? (
        <p className="text-sm text-muted-foreground">{copy.common.status.loading}</p>
      ) : summary ? (
        <>
          <section className="grid gap-4 sm:grid-cols-3">
            <Card>
              <CardHeader>
                <CardDescription>{copy.business.credits.availableLabel}</CardDescription>
                <CardTitle className="text-2xl">{summary.account.available}</CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader>
                <CardDescription>{copy.business.credits.reservedLabel}</CardDescription>
                <CardTitle className="text-2xl">{summary.account.reserved}</CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader>
                <CardDescription>{copy.business.credits.consumedLabel}</CardDescription>
                <CardTitle className="text-2xl">{summary.account.lifetimeConsumed}</CardTitle>
              </CardHeader>
            </Card>
          </section>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">{copy.business.credits.ledgerHeading}</CardTitle>
            </CardHeader>
            <CardContent>
              {summary.transactions.length === 0 ? (
                <p className="text-sm text-muted-foreground">{copy.business.credits.emptyLedger}</p>
              ) : (
                <div className="space-y-2">
                  {summary.transactions.map((tx) => (
                    <div
                      key={tx.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border px-3 py-2 text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <Badge variant="outline">{tx.type}</Badge>
                        <span className="font-medium text-foreground">{tx.reason}</span>
                      </div>
                      <span className="text-muted-foreground">
                        {tx.amount} · bal {tx.balanceAfter} (res {tx.reservedAfter})
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </>
      ) : null}
    </div>
  );
}
