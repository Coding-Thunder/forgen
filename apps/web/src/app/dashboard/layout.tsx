import Link from 'next/link';
import { SignOutButton } from '@/components/layout/sign-out-button';
import { Badge } from '@/components/ui/badge';
import { getDictionary } from '@/lib/content';

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const copy = getDictionary('en');
  const navItems = [
    { href: '/dashboard', label: copy.business.navigation.overview },
    { href: '/dashboard/catalogue', label: copy.business.navigation.catalogue },
    { href: '/dashboard/categories', label: copy.business.navigation.categories },
    { href: '/dashboard/projects', label: copy.business.navigation.projects },
    { href: '/dashboard/leads', label: copy.business.navigation.leads },
    { href: '/dashboard/notifications', label: copy.business.navigation.notifications },
    { href: '/dashboard/team', label: copy.business.navigation.team },
    { href: '/dashboard/api-keys', label: copy.business.navigation.apiKeys },
    { href: '/dashboard/activity', label: copy.business.navigation.activityLogs },
    { href: '/dashboard/credits', label: copy.business.navigation.credits },
    { href: '/dashboard/branding', label: copy.business.navigation.branding },
  ];

  return (
    <div className="flex min-h-screen bg-background">
      <aside className="hidden w-64 flex-col border-r border-border bg-card md:flex">
        <div className="flex h-16 items-center justify-between border-b border-border px-5">
          <Link href="/" className="font-semibold tracking-tight text-primary">
            {copy.common.brandName}
          </Link>
          <Badge variant="outline">{copy.common.status.ready}</Badge>
        </div>
        <nav className="flex-1 space-y-1 p-3">
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="block rounded-md px-3 py-2 text-sm text-muted-foreground transition hover:bg-muted hover:text-foreground"
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </aside>
      <div className="flex flex-1 flex-col">
        <header className="flex h-16 items-center justify-between border-b border-border bg-card px-6">
          <div>
            <p className="text-sm font-medium text-foreground">{copy.business.meta.title}</p>
            <p className="text-xs text-muted-foreground">{copy.business.meta.subtitle}</p>
          </div>
          <div className="flex items-center gap-2">
            <SignOutButton scope="tenant" />
          </div>
        </header>
        <main className="flex-1 p-6">{children}</main>
      </div>
    </div>
  );
}
