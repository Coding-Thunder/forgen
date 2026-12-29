'use client';

import * as React from 'react';
import { Badge } from '@/components/ui/badge';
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
        setSummary(await apiRequest<CreditSummary>('/credits'));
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
        <h1 className="font-serif text-3xl tracking-tight text-foreground">
          {copy.business.credits.heading}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">{copy.business.credits.subtitle}</p>
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-md border border-destructive/25 bg-destructive/8 px-4 py-2.5 text-xs text-destructive"
        >
          {error}
        </p>
      )}

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-lg bg-muted" />
          ))}
        </div>
      ) : summary ? (
        <>
          <section className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-lg border border-border bg-card p-5">
              <p className="text-xs font-medium text-muted-foreground">
                {copy.business.credits.availableLabel}
              </p>
              <p className="mt-2 text-3xl font-semibold tabular-nums text-foreground">
                {summary.account.available}
              </p>
            </div>
            <div className="rounded-lg border border-border bg-card p-5">
              <p className="text-xs font-medium text-muted-foreground">
                {copy.business.credits.reservedLabel}
              </p>
              <p className="mt-2 text-3xl font-semibold tabular-nums text-foreground">
                {summary.account.reserved}
              </p>
            </div>
            <div className="rounded-lg border border-border bg-card p-5">
              <p className="text-xs font-medium text-muted-foreground">
                {copy.business.credits.consumedLabel}
              </p>
              <p className="mt-2 text-3xl font-semibold tabular-nums text-foreground">
                {summary.account.lifetimeConsumed}
              </p>
            </div>
          </section>

          <div className="overflow-hidden rounded-lg border border-border bg-card">
            <div className="border-b border-border px-5 py-3.5">
              <h2 className="text-sm font-semibold text-foreground">
                {copy.business.credits.ledgerHeading}
              </h2>
            </div>
            {summary.transactions.length === 0 ? (
              <p className="px-5 py-10 text-center text-xs text-muted-foreground">
                {copy.business.credits.emptyLedger}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-border bg-muted/40 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    <tr>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3">Type</th>
                      <th className="px-4 py-3">Reason</th>
                      <th className="px-4 py-3 text-right">Amount</th>
                      <th className="px-4 py-3 text-right">Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {summary.transactions.map((tx) => (
                      <tr key={tx.id}>
                        <td className="whitespace-nowrap px-4 py-3 tabular-nums text-muted-foreground">
                          {new Date(tx.createdAt).toLocaleString()}
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant="outline">{tx.type}</Badge>
                        </td>
                        <td className="px-4 py-3 font-medium text-foreground">{tx.reason}</td>
                        <td className="px-4 py-3 text-right font-medium tabular-nums text-foreground">
                          {tx.amount > 0 ? `+${tx.amount}` : tx.amount}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-muted-foreground">
                          {tx.balanceAfter}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}
