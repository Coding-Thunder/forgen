'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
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
    <div className="flex min-h-[75vh] items-center justify-center">
      <Card className="w-full max-w-md border-slate-800 bg-slate-900 text-slate-100">
        <CardHeader>
          <CardTitle className="text-white">{copy.admin.auth.heading}</CardTitle>
          <CardDescription className="text-slate-400">
            {copy.admin.auth.subtitle}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="admin-email" className="text-xs font-medium text-slate-200">
                {copy.auth.login.emailLabel}
              </label>
              <Input
                id="admin-email"
                type="email"
                required
                autoComplete="email"
                className="border-slate-700 bg-slate-950 text-white placeholder:text-slate-500"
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
                className="border-slate-700 bg-slate-950 text-white placeholder:text-slate-500"
                placeholder={copy.auth.login.passwordPlaceholder}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            {errorMessage && (
              <p role="alert" className="rounded-md bg-red-500/15 px-3 py-2 text-xs text-red-300">
                {errorMessage}
              </p>
            )}
            <Button type="submit" variant="accent" className="w-full" disabled={submitting}>
              {submitting ? copy.common.status.loading : copy.admin.auth.submitLabel}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
