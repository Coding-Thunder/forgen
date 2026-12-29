'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { apiRequest, ApiClientError } from '@/lib/api-client';
import { getDictionary } from '@/lib/content';

export default function BusinessLoginPage() {
  const copy = getDictionary('en');
  const router = useRouter();
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);
    try {
      await apiRequest('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      router.push('/dashboard');
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage(copy.errors.network);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="grid min-h-screen bg-background lg:grid-cols-2">
      <div className="flex flex-col justify-between px-6 py-8 sm:px-12 lg:px-16">
        <div className="flex items-center justify-between">
          <Link href="/" className="font-serif text-2xl tracking-tight text-foreground">
            {copy.common.brandName}
          </Link>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
            {copy.common.actions.back}
          </Link>
        </div>

        <div className="mx-auto w-full max-w-sm py-12">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">
            Business Workspace
          </p>
          <h1 className="mt-2 font-serif text-4xl tracking-tight text-foreground">
            {copy.auth.login.heading}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">{copy.auth.login.subtitle}</p>

          <form onSubmit={handleSubmit} className="mt-8 space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="email" className="text-xs font-medium text-foreground">
                {copy.auth.login.emailLabel}
              </label>
              <Input
                id="email"
                type="email"
                required
                autoComplete="email"
                placeholder={copy.auth.login.emailPlaceholder}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="password" className="text-xs font-medium text-foreground">
                {copy.auth.login.passwordLabel}
              </label>
              <Input
                id="password"
                type="password"
                required
                autoComplete="current-password"
                placeholder={copy.auth.login.passwordPlaceholder}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            {errorMessage && (
              <p
                role="alert"
                className="rounded-md border border-destructive/25 bg-destructive/8 px-3 py-2 text-xs text-destructive"
              >
                {errorMessage}
              </p>
            )}
            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? copy.common.status.loading : copy.auth.login.submitLabel}
            </Button>
          </form>

          <p className="mt-6 text-center text-xs text-muted-foreground">
            {copy.auth.login.registerPrompt}{' '}
            <Link href="/auth/register" className="font-medium text-foreground underline">
              {copy.auth.login.registerLink}
            </Link>
          </p>
        </div>

        <p className="text-[11px] text-muted-foreground">
          Each business workspace maintains isolated catalogues, assets, and customer enquiries.
        </p>
      </div>

      <div className="relative hidden overflow-hidden border-l border-border bg-muted lg:block">
        <img
          src="/images/preview-calacatta.jpg"
          alt="Calacatta Viola marble surface preview"
          className="h-full w-full object-cover"
        />
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 via-black/25 to-transparent p-10 text-white">
          <p className="font-serif text-3xl leading-tight">
            Showroom-ready visualization for stone, tile, flooring, and wall finishes.
          </p>
          <p className="mt-2 text-xs text-white/80">
            Calacatta Viola · Perspective surface preview rendered by FORGE
          </p>
        </div>
      </div>
    </div>
  );
}
