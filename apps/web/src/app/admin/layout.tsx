import Link from 'next/link';
import { SignOutButton } from '@/components/layout/sign-out-button';
import { Badge } from '@/components/ui/badge';
import { getDictionary } from '@/lib/content';

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const copy = getDictionary('en');
  const navItems = [
    { href: '/admin', label: copy.admin.navigation.overview },
    { href: '/admin/tenants', label: copy.admin.navigation.tenants },
    { href: '/admin/users', label: copy.admin.navigation.users },
    { href: '/admin/plans', label: copy.admin.navigation.plans },
    { href: '/admin/cms', label: copy.admin.navigation.cms },
    { href: '/admin/settings', label: copy.admin.navigation.settings },
    { href: '/admin/audit-logs', label: copy.admin.navigation.auditLogs },
    { href: '/admin/health', label: copy.admin.navigation.health },
  ];

  return (
    <div className="flex min-h-screen bg-slate-950 text-slate-100">
      <aside className="hidden w-64 flex-col border-r border-slate-800 bg-slate-900 md:flex">
        <div className="flex h-16 items-center justify-between border-b border-slate-800 px-5">
          <Link href="/admin" className="font-semibold tracking-tight text-white">
            {copy.common.brandName} {copy.common.navigation.admin}
          </Link>
        </div>
        <nav className="flex-1 space-y-1 p-3">
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="block rounded-md px-3 py-2 text-sm text-slate-300 transition hover:bg-slate-800 hover:text-white"
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </aside>
      <div className="flex flex-1 flex-col">
        <header className="flex h-16 items-center justify-between border-b border-slate-800 bg-slate-900/60 px-6">
          <div className="flex items-center gap-3">
            <p className="text-sm font-medium text-white">{copy.admin.meta.title}</p>
            <Badge className="bg-amber-500/20 text-amber-300">
              {copy.admin.overview.isolationValue}
            </Badge>
          </div>
          <SignOutButton scope="admin" />
        </header>
        <main className="flex-1 p-6">{children}</main>
      </div>
    </div>
  );
}
