'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Shield } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { apiRequest, ApiClientError } from '@/lib/api-client';
import { getDictionary } from '@/lib/content';

export default function AdminLoginPage() {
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
      await apiRequest('/admin/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      router.push('/admin');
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
    <div className="flex min-h-screen flex-col items-center justify-center px-6 py-12">
      <div className="w-full max-w-sm space-y-6">
        <div className="text-center">
          <div className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-full border border-[#26292E] bg-[#15171A] text-[#C97A4A]">
            <Shield className="h-5 w-5" aria-hidden />
          </div>
          <h1 className="font-serif text-3xl text-white">{copy.admin.auth.heading}</h1>
          <p className="mt-2 text-xs text-slate-400">{copy.admin.auth.subtitle}</p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-lg border border-[#26292E] bg-[#15171A] p-6"
        >
          <div className="space-y-1.5">
            <label htmlFor="admin-email" className="text-xs font-medium text-slate-200">
              {copy.auth.login.emailLabel}
            </label>
            <Input
              id="admin-email"
              type="email"
              required
              autoComplete="email"
              className="border-[#2E3238] bg-[#0D0E10] text-white placeholder:text-slate-500"
              placeholder={copy.auth.login.emailPlaceholder}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="admin-password" className="text-xs font-medium text-slate-200">
              {copy.auth.login.passwordLabel}
            </label>
            <Input
              id="admin-password"
              type="password"
              required
              autoComplete="current-password"
              className="border-[#2E3238] bg-[#0D0E10] text-white placeholder:text-slate-500"
              placeholder={copy.auth.login.passwordPlaceholder}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          {errorMessage && (
            <p
              role="alert"
              className="rounded-md border border-red-500/25 bg-red-500/10 px-3 py-2 text-xs text-red-300"
            >
              {errorMessage}
            </p>
          )}
          <Button type="submit" variant="accent" className="w-full" disabled={submitting}>
            {submitting ? copy.common.status.loading : copy.admin.auth.submitLabel}
          </Button>
        </form>

        <p className="text-center text-xs text-slate-500">
          <Link href="/" className="hover:text-slate-300">
            Return to FORGE storefront
          </Link>
        </p>
      </div>
    </div>
  );
}
