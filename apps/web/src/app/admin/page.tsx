'use client';

import * as React from 'react';
import Link from 'next/link';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { apiRequest, ApiClientError } from '@/lib/api-client';
import { getDictionary } from '@/lib/content';

interface OverviewData {
  tenants: { total: number; active: number };
  users: number;
  products: number;
  leads: number;
}

interface HealthData {
  status: string;
}

export default function AdminOverviewPage() {
  const copy = getDictionary('en');
  const [overview, setOverview] = React.useState<OverviewData | null>(null);
  const [health, setHealth] = React.useState<HealthData | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    (async () => {
      try {
        const [ov, hl] = await Promise.all([
          apiRequest<OverviewData>('/admin/overview', { tenantId: null }),
          apiRequest<HealthData>('/admin/health', { tenantId: null }),
        ]);
        setOverview(ov);
        setHealth(hl);
      } catch (err) {
        setError(err instanceof ApiClientError ? err.message : copy.errors.adminRequired);
      }
    })();
  }, [copy.errors.adminRequired]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-white">
          {copy.admin.overview.heading}
        </h1>
        <p className="mt-1 text-sm text-slate-400">{copy.admin.overview.description}</p>
      </div>

      {error && (
        <p role="alert" className="rounded-md bg-red-500/15 px-4 py-3 text-xs text-red-300">
          {error}{' '}
          <Link href="/admin/login" className="underline">
            {copy.admin.auth.heading}
          </Link>
        </p>
      )}

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="border-slate-800 bg-slate-900 text-slate-100">
          <CardHeader>
            <CardDescription className="text-slate-400">
              {copy.admin.navigation.tenants}
            </CardDescription>
            <CardTitle className="text-2xl text-white">
              {overview ? `${overview.tenants.active} / ${overview.tenants.total}` : '—'}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card className="border-slate-800 bg-slate-900 text-slate-100">
          <CardHeader>
            <CardDescription className="text-slate-400">
              {copy.admin.navigation.users}
            </CardDescription>
            <CardTitle className="text-2xl text-white">{overview?.users ?? '—'}</CardTitle>
          </CardHeader>
        </Card>
        <Card className="border-slate-800 bg-slate-900 text-slate-100">
          <CardHeader>
            <CardDescription className="text-slate-400">
              {copy.business.overview.cards.products}
            </CardDescription>
            <CardTitle className="text-2xl text-white">{overview?.products ?? '—'}</CardTitle>
          </CardHeader>
        </Card>
        <Card className="border-slate-800 bg-slate-900 text-slate-100">
          <CardHeader>
            <CardDescription className="text-slate-400">
              {copy.admin.overview.healthLabel}
            </CardDescription>
            <CardTitle className="text-2xl uppercase text-white">
              {health?.status ?? '—'}
            </CardTitle>
          </CardHeader>
        </Card>
      </section>
    </div>
  );
}
