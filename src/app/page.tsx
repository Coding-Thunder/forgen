import Link from 'next/link';
import { ArrowRight, Layers, ShieldCheck, Upload } from 'lucide-react';
import { HeroShowcase } from '@/components/studio/hero-showcase';
import { SHOWCASE_MATERIALS } from '@/components/studio/materials';
import { getDictionary } from '@/lib/content';

export default function HomePage() {
  const copy = getDictionary('en');

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Clean single-line editorial header — mobile safe, no internal badges */}
      <header className="sticky top-0 z-30 border-b border-border/80 bg-background/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link
            href="/"
            className="shrink-0 whitespace-nowrap font-serif text-2xl tracking-tight text-foreground"
          >
            {copy.common.brandName}
          </Link>
          <nav className="flex items-center gap-3 sm:gap-6">
            <Link
              href="/studio"
              className="hidden whitespace-nowrap text-sm text-muted-foreground transition hover:text-foreground sm:inline"
            >
              Sample Studio
            </Link>
            <Link
              href="/dashboard"
              className="whitespace-nowrap text-xs font-medium text-muted-foreground transition hover:text-foreground sm:text-sm"
            >
              {copy.common.navigation.dashboard}
            </Link>
            <Link
              href="/auth/login"
              className="inline-flex h-9 shrink-0 items-center justify-center whitespace-nowrap rounded-md bg-primary px-3.5 text-xs font-medium text-primary-foreground transition hover:bg-primary/90 sm:px-4"
            >
              {copy.common.actions.signIn}
            </Link>
          </nav>
        </div>
      </header>

      {/* Hero: Editorial typography + live interactive surface visualizer */}
      <main>
        <section className="mx-auto max-w-6xl px-4 pb-16 pt-12 sm:px-6 sm:pt-16 lg:pb-24">
          <div className="grid gap-10 lg:grid-cols-12 lg:items-end">
            <div className="lg:col-span-7">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">
                Visual Commerce for Interiors &amp; Surfaces
              </p>
              <h1 className="mt-4 font-serif text-4xl leading-[1.06] tracking-tight text-foreground sm:text-6xl">
                Let buyers see your finishes in <em className="italic">their</em> own rooms.
              </h1>
            </div>
            <div className="space-y-5 lg:col-span-5 lg:pb-1">
              <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
                Give tile, stone, marble, flooring, and paint showrooms a branded visualizer
                that lets customers compare real textures and send qualified project enquiries.
              </p>
              <div className="flex flex-wrap gap-3">
                <Link
                  href="/studio"
                  className="inline-flex h-11 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-md bg-primary px-5 text-sm font-medium text-primary-foreground transition hover:bg-primary/90"
                >
                  Explore sample studio
                  <ArrowRight className="h-4 w-4" aria-hidden />
                </Link>
                <Link
                  href="/auth/register"
                  className="inline-flex h-11 shrink-0 items-center justify-center whitespace-nowrap rounded-md border border-border bg-card px-5 text-sm font-medium text-foreground transition hover:bg-muted"
                >
                  Create workspace
                </Link>
              </div>
            </div>
          </div>

          <div className="mt-10 sm:mt-12">
            <HeroShowcase />
          </div>
        </section>

        {/* How it works — clean editorial rule-separated grid (no nested card soup) */}
        <section className="border-y border-border bg-card">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-20">
            <div className="max-w-xl">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                Showroom Workflow
              </p>
              <h2 className="mt-2 font-serif text-3xl tracking-tight text-foreground sm:text-4xl">
                From room photograph to showroom enquiry.
              </h2>
            </div>

            <div className="mt-12 grid gap-10 md:grid-cols-3">
              <div className="border-t border-border pt-6">
                <Upload className="h-5 w-5 text-accent" aria-hidden />
                <h3 className="mt-4 text-base font-semibold text-foreground">
                  1. Upload a space
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  Customers upload a well-lit room photo directly from phone or desktop inside
                  your branded showroom link.
                </p>
              </div>
              <div className="border-t border-border pt-6">
                <Layers className="h-5 w-5 text-accent" aria-hidden />
                <h3 className="mt-4 text-base font-semibold text-foreground">
                  2. Compare real materials
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  Apply your catalogue textures to floor or wall planes using perspective
                  surface compositing with side-by-side comparison.
                </p>
              </div>
              <div className="border-t border-border pt-6">
                <ShieldCheck className="h-5 w-5 text-accent" aria-hidden />
                <h3 className="mt-4 text-base font-semibold text-foreground">
                  3. Capture qualified leads
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  Every workspace keeps its own catalogue, uploads, share links, and customer
                  enquiries logically isolated.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Material categories & honest scope note */}
        <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-20">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                Surface Categories
              </p>
              <h2 className="mt-2 font-serif text-3xl tracking-tight text-foreground sm:text-4xl">
                Built around tactile material fidelity.
              </h2>
            </div>
            <Link
              href="/studio"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-accent transition hover:underline"
            >
              Open full material studio
              <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </div>

          <div className="mt-10 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {SHOWCASE_MATERIALS.map((mat) => (
              <div key={mat.id} className="space-y-2">
                <div className="aspect-square overflow-hidden rounded-md border border-border bg-muted">
                  <img
                    src={mat.swatchSrc}
                    alt={mat.name}
                    className="h-full w-full object-cover"
                  />
                </div>
                <div>
                  <p className="text-xs font-medium text-foreground">{mat.name}</p>
                  <p className="text-[11px] text-muted-foreground">{mat.collection}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-12 rounded-lg border border-border bg-muted/45 px-5 py-4 text-xs leading-relaxed text-muted-foreground">
            <strong className="font-medium text-foreground">Preview accuracy note:</strong>{' '}
            Current visualizations use perspective surface compositing over fixed floor and
            wall planes — they do not perform semantic furniture occlusion or full room
            redesign. Lighting, scale, and finish vary from physical materials; always confirm
            physical samples before purchase.
          </div>
        </section>
      </main>

      <footer className="border-t border-border bg-card">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-8 text-xs text-muted-foreground sm:px-6">
          <div className="flex items-center gap-3">
            <span className="font-serif text-lg text-foreground">{copy.common.brandName}</span>
            <span>Visual commerce platform for surface &amp; interior businesses</span>
          </div>
          <div className="flex items-center gap-5">
            <Link href="/studio" className="hover:text-foreground">
              Sample Studio
            </Link>
            <Link href="/dashboard" className="hover:text-foreground">
              Dashboard
            </Link>
            <Link href="/auth/login" className="hover:text-foreground">
              Sign in
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
