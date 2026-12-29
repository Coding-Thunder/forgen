'use client';

import * as React from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  apiRequest,
  ApiClientError,
  getActiveTenantId,
  setActiveTenantId,
} from '@/lib/api-client';
import { getDictionary } from '@/lib/content';

interface TenantSummary {
  id: string;
  slug: string;
  name: string;
  status: string;
}

export default function DashboardPage() {
  const copy = getDictionary('en');
  const [tenants, setTenants] = React.useState<TenantSummary[]>([]);
  const [activeId, setActiveId] = React.useState<string | null>(null);
  const [productCount, setProductCount] = React.useState<number | null>(null);
  const [leadCount, setLeadCount] = React.useState<number | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [newName, setNewName] = React.useState('');
  const [newSlug, setNewSlug] = React.useState('');
  const [creating, setCreating] = React.useState(false);

  const loadMetrics = React.useCallback(async (tenantId: string) => {
    try {
      const [productsRes, leadsRes] = await Promise.all([
        apiRequest<{ total: number }>('/products?limit=1', { tenantId }),
        apiRequest<unknown[]>('/leads', { tenantId }),
      ]);
      setProductCount(productsRes.total);
      setLeadCount(leadsRes.length);
    } catch {
      setProductCount(null);
      setLeadCount(null);
    }
  }, []);

  React.useEffect(() => {
    (async () => {
      try {
        const list = await apiRequest<TenantSummary[]>('/tenants/mine', { tenantId: null });
        setTenants(list);
        const stored = getActiveTenantId();
        const chosen = list.find((t) => t.id === stored) ?? list[0] ?? null;
        if (chosen) {
          setActiveId(chosen.id);
          setActiveTenantId(chosen.id);
          await loadMetrics(chosen.id);
        }
      } catch (err) {
        setError(err instanceof ApiClientError ? err.message : copy.errors.unauthorized);
      } finally {
        setLoading(false);
      }
    })();
  }, [copy.errors.unauthorized, loadMetrics]);

  async function handleCreateWorkspace(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreating(true);
    setError(null);
    try {
      const created = await apiRequest<TenantSummary>('/tenants', {
        method: 'POST',
        tenantId: null,
        body: JSON.stringify({ name: newName, slug: newSlug }),
      });
      setTenants((prev) => [...prev, created]);
      setActiveId(created.id);
      setActiveTenantId(created.id);
      setNewName('');
      setNewSlug('');
      await loadMetrics(created.id);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : copy.errors.generic);
    } finally {
      setCreating(false);
    }
  }

  const activeTenant = tenants.find((t) => t.id === activeId) ?? null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            {copy.business.overview.heading}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {copy.business.overview.description}
          </p>
        </div>

        {activeTenant && (
          <div className="flex items-center gap-3">
            <select
              aria-label={copy.business.workspace.selectorLabel}
              className="h-9 rounded-md border border-border bg-card px-3 text-xs"
              value={activeTenant.id}
              onChange={(e) => {
                const next = e.target.value;
                setActiveId(next);
                setActiveTenantId(next);
                void loadMetrics(next);
              }}
            >
              {tenants.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
            <Link
              href={`/v/${activeTenant.slug}`}
              className="rounded-md bg-primary px-3 py-2 text-xs font-medium text-primary-foreground hover:bg-primary/90"
            >
              {copy.business.workspace.visualizerLinkLabel}
            </Link>
          </div>
        )}
      </div>

      {error && (
        <p role="alert" className="rounded-md bg-destructive/10 px-4 py-3 text-xs text-destructive">
          {error}{' '}
          <Link href="/auth/login" className="underline">
            {copy.common.actions.signIn}
          </Link>
        </p>
      )}

      {loading ? (
        <p className="text-sm text-muted-foreground">{copy.common.status.loading}</p>
      ) : tenants.length === 0 ? (
        <Card className="max-w-lg">
          <CardHeader>
            <CardTitle>{copy.business.workspace.createHeading}</CardTitle>
            <CardDescription>{copy.business.workspace.createDescription}</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreateWorkspace} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="ws-name" className="text-xs font-medium">
                  {copy.business.workspace.nameLabel}
                </label>
                <Input
                  id="ws-name"
                  required
                  placeholder={copy.business.workspace.namePlaceholder}
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="ws-slug" className="text-xs font-medium">
                  {copy.business.workspace.slugLabel}
                </label>
                <Input
                  id="ws-slug"
                  required
                  placeholder={copy.business.workspace.slugPlaceholder}
                  value={newSlug}
                  onChange={(e) => setNewSlug(e.target.value.toLowerCase())}
                />
              </div>
              <Button type="submit" disabled={creating}>
                {creating ? copy.common.status.loading : copy.business.workspace.createButton}
              </Button>
            </form>
          </CardContent>
        </Card>
      ) : (
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader>
              <CardDescription>{copy.business.overview.cards.products}</CardDescription>
              <CardTitle className="text-2xl">{productCount ?? '—'}</CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader>
              <CardDescription>{copy.business.overview.cards.leads}</CardDescription>
              <CardTitle className="text-2xl">{leadCount ?? '—'}</CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader>
              <CardDescription>{copy.business.overview.cards.visualizations}</CardDescription>
              <CardTitle className="text-2xl">—</CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader>
              <CardDescription>{copy.business.overview.cards.credits}</CardDescription>
              <CardTitle className="text-2xl">—</CardTitle>
            </CardHeader>
          </Card>
        </section>
      )}
    </div>
  );
}
