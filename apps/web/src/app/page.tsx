import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { getDictionary } from '@/lib/content';

export default function HomePage() {
  const copy = getDictionary('en');

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border bg-card/80 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
          <div className="flex items-center gap-3">
            <span className="text-lg font-semibold tracking-tight text-primary">
              {copy.common.brandName}
            </span>
            <Badge variant="outline">{copy.common.status.mockMode}</Badge>
          </div>
          <nav className="flex items-center gap-4 text-sm">
            <Link
              href="/v/demo-showroom"
              className="text-muted-foreground transition hover:text-foreground"
            >
              {copy.common.navigation.visualizer}
            </Link>
            <Link
              href="/dashboard"
              className="text-muted-foreground transition hover:text-foreground"
            >
              {copy.common.navigation.dashboard}
            </Link>
            <Link
              href="/auth/login"
              className="rounded-md bg-primary px-3.5 py-2 text-xs font-medium text-primary-foreground hover:bg-primary/90"
            >
              {copy.common.actions.signIn}
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-20">
        <div className="max-w-3xl">
          <Badge variant="accent">{copy.onboarding.landing.badge}</Badge>
          <h1 className="mt-5 text-4xl font-semibold tracking-tight text-foreground sm:text-5xl">
            {copy.onboarding.landing.title}
          </h1>
          <p className="mt-5 text-lg leading-relaxed text-muted-foreground">
            {copy.onboarding.landing.subtitle}
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/v/demo-showroom"
              className="inline-flex h-11 items-center justify-center rounded-md bg-primary px-6 text-sm font-medium text-primary-foreground hover:bg-primary/90"
            >
              {copy.common.actions.openVisualizer}
            </Link>
            <Link
              href="/dashboard"
              className="inline-flex h-11 items-center justify-center rounded-md border border-border bg-card px-6 text-sm font-medium text-foreground hover:bg-muted"
            >
              {copy.common.actions.openDashboard}
            </Link>
          </div>
        </div>

        <section className="mt-16 grid gap-6 md:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle>{copy.onboarding.landing.pillars.isolationTitle}</CardTitle>
              <CardDescription>
                {copy.onboarding.landing.pillars.isolationDescription}
              </CardDescription>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{copy.onboarding.landing.pillars.fidelityTitle}</CardTitle>
              <CardDescription>
                {copy.onboarding.landing.pillars.fidelityDescription}
              </CardDescription>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{copy.onboarding.landing.pillars.controlTitle}</CardTitle>
              <CardDescription>
                {copy.onboarding.landing.pillars.controlDescription}
              </CardDescription>
            </CardHeader>
          </Card>
        </section>

        <Card className="mt-10 bg-muted/40">
          <CardContent className="py-4 text-xs text-muted-foreground">
            {copy.common.disclaimers.aiApproximate}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
