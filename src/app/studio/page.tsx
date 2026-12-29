import Link from 'next/link';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { HeroShowcase } from '@/components/studio/hero-showcase';
import { getDictionary } from '@/lib/content';

export default function SampleStudioPage() {
  const copy = getDictionary('en');

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-30 border-b border-border/80 bg-background/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-4">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition hover:text-foreground"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
              <span className="hidden sm:inline">Back</span>
            </Link>
            <span className="h-4 w-px bg-border" aria-hidden />
            <Link href="/" className="font-serif text-xl tracking-tight text-foreground">
              {copy.common.brandName}
            </Link>
            <span className="hidden text-xs text-muted-foreground sm:inline">Sample Studio</span>
          </div>
          <Link
            href="/auth/register"
            className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-primary px-3.5 text-xs font-medium text-primary-foreground transition hover:bg-primary/90"
          >
            Launch your showroom
            <ArrowRight className="h-3.5 w-3.5" aria-hidden />
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-8 px-4 py-10 sm:px-6">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">
            Interactive Sample
          </p>
          <h1 className="mt-2 font-serif text-3xl tracking-tight text-foreground sm:text-5xl">
            Compare finishes in perspective.
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            Every preview below was rendered by FORGE&apos;s perspective surface-compositing
            engine using seamless studio material swatches. Create a workspace to upload your
            own product catalogue and share a branded room visualizer with customers.
          </p>
        </div>

        <HeroShowcase expanded />

        <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-border bg-card px-6 py-5">
          <div className="max-w-xl">
            <p className="text-sm font-semibold text-foreground">
              Ready to upload your own products and room photos?
            </p>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              Full room uploads, branded showroom links, shareable previews, and customer
              enquiry capture run inside your isolated business workspace.
            </p>
          </div>
          <Link
            href="/auth/register"
            className="inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-md bg-accent px-5 text-sm font-medium text-accent-foreground transition hover:bg-accent/90"
          >
            Create workspace
            <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>

        <p className="text-xs leading-relaxed text-muted-foreground">
          Sample previews illustrate fixed-plane floor and wall perspective compositing.
          Generative room redesign and object-aware furniture occlusion are currently disabled.
          Always confirm physical material samples before purchase.
        </p>
      </main>
    </div>
  );
}
