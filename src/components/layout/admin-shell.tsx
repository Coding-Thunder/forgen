'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Activity,
  Building2,
  CreditCard,
  FileText,
  LayoutDashboard,
  Menu,
  Server,
  Settings,
  Users,
  X,
} from 'lucide-react';
import { SignOutButton } from '@/components/layout/sign-out-button';
import { getDictionary } from '@/lib/content';
import { cn } from '@/lib/utils';

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const copy = getDictionary('en');
  const [mobileOpen, setMobileOpen] = React.useState(false);

  // Never render the admin sidebar or Sign out button on /admin/login!
  if (pathname === '/admin/login') {
    return (
      <div className="min-h-screen bg-[#0D0E10] text-slate-100">
        {children}
      </div>
    );
  }

  const navItems = [
    { href: '/admin', label: copy.admin.navigation.overview, icon: LayoutDashboard },
    { href: '/admin/tenants', label: copy.admin.navigation.tenants, icon: Building2 },
    { href: '/admin/users', label: copy.admin.navigation.users, icon: Users },
    { href: '/admin/plans', label: copy.admin.navigation.plans, icon: CreditCard },
    { href: '/admin/cms', label: copy.admin.navigation.cms, icon: FileText },
    { href: '/admin/settings', label: copy.admin.navigation.settings, icon: Settings },
    { href: '/admin/audit-logs', label: copy.admin.navigation.auditLogs, icon: Activity },
    { href: '/admin/health', label: copy.admin.navigation.health, icon: Server },
  ];

  const isActive = (href: string) =>
    href === '/admin' ? pathname === '/admin' : pathname.startsWith(href);

  const sidebarContent = (
    <>
      <div className="flex h-16 items-center justify-between border-b border-[#26292E] px-5">
        <Link href="/admin" className="flex items-baseline gap-2 text-white">
          <span className="font-serif text-2xl tracking-tight">{copy.common.brandName}</span>
          <span className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#C97A4A]">
            Admin
          </span>
        </Link>
        <button
          type="button"
          aria-label="Close admin navigation"
          onClick={() => setMobileOpen(false)}
          className="rounded-md p-1.5 text-slate-400 hover:bg-[#1D2024] md:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-5">
        {navItems.map((item) => {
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
                  ? 'bg-[#C97A4A]/18 font-medium text-[#F4C4A3]'
                  : 'text-slate-400 hover:bg-[#1D2024] hover:text-white',
              )}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
      <div className="border-t border-[#26292E] p-3">
        <Link
          href="/"
          className="flex items-center justify-center rounded-md border border-[#26292E] px-3 py-2 text-xs font-medium text-slate-400 transition hover:bg-[#1D2024] hover:text-white"
        >
          Back to storefront
        </Link>
      </div>
    </>
  );

  return (
    <div className="flex min-h-screen bg-[#0D0E10] text-slate-100">
      <aside className="hidden w-64 shrink-0 flex-col border-r border-[#26292E] bg-[#15171A] md:flex">
        {sidebarContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <button
            type="button"
            aria-label="Dismiss admin menu"
            onClick={() => setMobileOpen(false)}
            className="fixed inset-0 bg-black/60 backdrop-blur-[1px]"
          />
          <aside className="relative z-10 flex w-64 max-w-[82vw] flex-col border-r border-[#26292E] bg-[#15171A] shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-[#26292E] bg-[#0D0E10]/95 px-4 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label="Open admin navigation"
              onClick={() => setMobileOpen(true)}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-[#26292E] bg-[#15171A] text-slate-200 md:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <p className="text-sm font-medium text-white">{copy.admin.meta.title}</p>
            <span className="hidden rounded-sm bg-[#C97A4A]/15 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-[#F4C4A3] sm:inline">
              {copy.admin.overview.isolationValue}
            </span>
          </div>
          <SignOutButton scope="admin" />
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
