'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Activity,
  Bell,
  Coins,
  FolderKanban,
  Grid2x2,
  KeyRound,
  LayoutDashboard,
  Menu,
  MessageSquare,
  Palette,
  Tags,
  Users,
  X,
} from 'lucide-react';
import { SignOutButton } from '@/components/layout/sign-out-button';
import { getDictionary } from '@/lib/content';
import { cn } from '@/lib/utils';

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const copy = getDictionary('en');
  const [mobileOpen, setMobileOpen] = React.useState(false);

  const navGroups = [
    {
      label: 'Showroom',
      items: [
        { href: '/dashboard', label: copy.business.navigation.overview, icon: LayoutDashboard },
        { href: '/dashboard/catalogue', label: copy.business.navigation.catalogue, icon: Grid2x2 },
        { href: '/dashboard/categories', label: copy.business.navigation.categories, icon: Tags },
        { href: '/dashboard/projects', label: copy.business.navigation.projects, icon: FolderKanban },
        { href: '/dashboard/leads', label: copy.business.navigation.leads, icon: MessageSquare },
        { href: '/dashboard/notifications', label: copy.business.navigation.notifications, icon: Bell },
      ],
    },
    {
      label: 'Workspace',
      items: [
        { href: '/dashboard/team', label: copy.business.navigation.team, icon: Users },
        { href: '/dashboard/branding', label: copy.business.navigation.branding, icon: Palette },
        { href: '/dashboard/credits', label: copy.business.navigation.credits, icon: Coins },
        { href: '/dashboard/api-keys', label: copy.business.navigation.apiKeys, icon: KeyRound },
        { href: '/dashboard/activity', label: copy.business.navigation.activityLogs, icon: Activity },
      ],
    },
  ];

  const isActive = (href: string) =>
    href === '/dashboard' ? pathname === '/dashboard' : pathname.startsWith(href);

  const sidebarContent = (
    <>
      <div className="flex h-16 items-center justify-between border-b border-border px-5">
        <Link href="/" className="font-serif text-2xl tracking-tight text-foreground">
          {copy.common.brandName}
        </Link>
        <button
          type="button"
          aria-label="Close navigation"
          onClick={() => setMobileOpen(false)}
          className="rounded-md p-1.5 text-muted-foreground hover:bg-muted md:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-5">
        {navGroups.map((group) => (
          <div key={group.label} className="space-y-1">
            <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              {group.label}
            </p>
            {group.items.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={cn(
                    'flex items-center gap-2.5 rounded-md px-3 py-2 text-sm transition-colors',
                    active
                      ? 'bg-primary text-primary-foreground font-medium'
                      : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </div>
        ))}
      </nav>
      <div className="border-t border-border p-3">
        <Link
          href="/studio"
          className="flex items-center justify-center rounded-md border border-border px-3 py-2 text-xs font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground"
        >
          Sample Studio
        </Link>
      </div>
    </>
  );

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {/* Desktop sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-border bg-card md:flex">
        {sidebarContent}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <button
            type="button"
            aria-label="Dismiss menu"
            onClick={() => setMobileOpen(false)}
            className="fixed inset-0 bg-black/40 backdrop-blur-[1px]"
          />
          <aside className="relative z-10 flex w-64 max-w-[82vw] flex-col border-r border-border bg-card shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-border bg-background/95 px-4 backdrop-blur-md sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              aria-label="Open navigation"
              onClick={() => setMobileOpen(true)}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-border bg-card text-foreground md:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-foreground">
                {copy.business.meta.title}
              </p>
              <p className="hidden truncate text-xs text-muted-foreground sm:block">
                {copy.business.meta.subtitle}
              </p>
            </div>
          </div>
          <SignOutButton scope="tenant" />
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
