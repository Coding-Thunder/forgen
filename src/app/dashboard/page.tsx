'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Bell,
  Coins,
  ExternalLink,
  Grid2x2,
  Lock,
  MessageSquare,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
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
  const [creditAvailable, setCreditAvailable] = React.useState<number | null>(null);
  const [unreadNotifications, setUnreadNotifications] = React.useState<number | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [authRequired, setAuthRequired] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const [newName, setNewName] = React.useState('');
  const [newSlug, setNewSlug] = React.useState('');
  const [creating, setCreating] = React.useState(false);

  const loadMetrics = React.useCallback(async (tenantId: string) => {
    const [productsRes, leadsRes, creditsRes, notifRes] = await Promise.allSettled([
      apiRequest<{ total: number }>('/products?limit=1', { tenantId }),
      apiRequest<unknown[]>('/leads', { tenantId }),
      apiRequest<{ account: { available: number } }>('/credits', { tenantId }),
      apiRequest<{ unreadCount: number }>('/notifications', { tenantId }),
    ]);
    setProductCount(productsRes.status === 'fulfilled' ? productsRes.value.total : null);
    setLeadCount(leadsRes.status === 'fulfilled' ? leadsRes.value.length : null);
    setCreditAvailable(
      creditsRes.status === 'fulfilled' ? creditsRes.value.account.available : null,
    );
    setUnreadNotifications(
      notifRes.status === 'fulfilled' ? notifRes.value.unreadCount : null,
    );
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
        if (err instanceof ApiClientError && err.status === 401) {
          setAuthRequired(true);
        } else {
          setError(err instanceof ApiClientError ? err.message : copy.errors.unauthorized);
        }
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

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-9 w-56 animate-pulse rounded bg-muted" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-lg bg-muted" />
          ))}
        </div>
      </div>
    );
  }

  // Never display the "Create workspace" form when unauthenticated!
  if (authRequired) {
    return (
      <div className="mx-auto max-w-md py-16 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full border border-border bg-card text-foreground">
          <Lock className="h-5 w-5" aria-hidden />
        </div>
        <h1 className="font-serif text-3xl text-foreground">Sign in to your workspace</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Access your product catalogue, showroom visualizer, customer enquiries, and team
          settings.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Link
            href="/auth/login"
            className="inline-flex h-10 items-center rounded-md bg-primary px-5 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            {copy.common.actions.signIn}
          </Link>
          <Link
            href="/auth/register"
            className="inline-flex h-10 items-center rounded-md border border-border bg-card px-5 text-sm font-medium text-foreground hover:bg-muted"
          >
            Create account
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl tracking-tight text-foreground sm:text-4xl">
            {activeTenant ? activeTenant.name : copy.business.overview.heading}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {copy.business.overview.description}
          </p>
        </div>

        {activeTenant && (
          <div className="flex flex-wrap items-center gap-2.5">
            {tenants.length > 1 && (
              <select
                aria-label={copy.business.workspace.selectorLabel}
                className="h-9 rounded-md border border-border bg-card px-3 text-xs font-medium"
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
            )}
            <Link
              href={`/v/${activeTenant.slug}`}
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-accent px-4 text-xs font-medium text-accent-foreground transition hover:bg-accent/90"
            >
              {copy.business.workspace.visualizerLinkLabel}
              <ExternalLink className="h-3.5 w-3.5" aria-hidden />
            </Link>
          </div>
        )}
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-md border border-destructive/25 bg-destructive/8 px-4 py-3 text-xs text-destructive"
        >
          {error}
        </p>
      )}

      {tenants.length === 0 ? (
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
                <p className="text-[11px] text-muted-foreground">
                  Your public visualizer will live at /v/{newSlug || 'your-showroom'}
                </p>
              </div>
              <Button type="submit" variant="accent" disabled={creating}>
                {creating ? copy.common.status.loading : copy.business.workspace.createButton}
              </Button>
            </form>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Live Metrics Row — all real backend data, zero fake placeholders */}
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Link
              href="/dashboard/catalogue"
              className="rounded-lg border border-border bg-card p-5 transition hover:border-foreground/30"
            >
              <div className="flex items-center justify-between text-muted-foreground">
                <span className="text-xs font-medium">{copy.business.overview.cards.products}</span>
                <Grid2x2 className="h-4 w-4" aria-hidden />
              </div>
              <p className="mt-3 text-3xl font-semibold tabular-nums tracking-tight text-foreground">
                {productCount ?? '—'}
              </p>
            </Link>
            <Link
              href="/dashboard/leads"
              className="rounded-lg border border-border bg-card p-5 transition hover:border-foreground/30"
            >
              <div className="flex items-center justify-between text-muted-foreground">
                <span className="text-xs font-medium">{copy.business.overview.cards.leads}</span>
                <MessageSquare className="h-4 w-4" aria-hidden />
              </div>
              <p className="mt-3 text-3xl font-semibold tabular-nums tracking-tight text-foreground">
                {leadCount ?? '—'}
              </p>
            </Link>
            <Link
              href="/dashboard/notifications"
              className="rounded-lg border border-border bg-card p-5 transition hover:border-foreground/30"
            >
              <div className="flex items-center justify-between text-muted-foreground">
                <span className="text-xs font-medium">Unread alerts</span>
                <Bell className="h-4 w-4" aria-hidden />
              </div>
              <p className="mt-3 text-3xl font-semibold tabular-nums tracking-tight text-foreground">
                {unreadNotifications ?? '—'}
              </p>
            </Link>
            <Link
              href="/dashboard/credits"
              className="rounded-lg border border-border bg-card p-5 transition hover:border-foreground/30"
            >
              <div className="flex items-center justify-between text-muted-foreground">
                <span className="text-xs font-medium">{copy.business.overview.cards.credits}</span>
                <Coins className="h-4 w-4" aria-hidden />
              </div>
              <p className="mt-3 text-3xl font-semibold tabular-nums tracking-tight text-foreground">
                {creditAvailable ?? '—'}
              </p>
            </Link>
          </section>

          {/* Clean Quick Actions */}
          <section className="grid gap-4 md:grid-cols-3">
            <Link
              href="/dashboard/catalogue"
              className="group flex flex-col justify-between rounded-lg border border-border bg-card p-5 transition hover:border-foreground/35"
            >
              <div>
                <p className="text-sm font-semibold text-foreground">Manage catalogue</p>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  Upload product textures, edit descriptions, and publish finishes to your
                  visualizer.
                </p>
              </div>
              <span className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-accent">
                Open catalogue
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </span>
            </Link>
            <Link
              href="/dashboard/branding"
              className="group flex flex-col justify-between rounded-lg border border-border bg-card p-5 transition hover:border-foreground/35"
            >
              <div>
                <p className="text-sm font-semibold text-foreground">Showroom branding</p>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  Update your showroom name and brand colors displayed to visiting customers.
                </p>
              </div>
              <span className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-accent">
                Configure branding
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </span>
            </Link>
            <Link
              href="/dashboard/team"
              className="group flex flex-col justify-between rounded-lg border border-border bg-card p-5 transition hover:border-foreground/35"
            >
              <div>
                <p className="text-sm font-semibold text-foreground">Team &amp; access</p>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  Invite staff members and assign role-based permissions for your workspace.
                </p>
              </div>
              <span className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-accent">
                Manage team
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </span>
            </Link>
          </section>
        </>
      )}
    </div>
  );
}
