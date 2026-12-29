'use client';

import * as React from 'react';
import Link from 'next/link';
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

export default function RegisterPage() {
  const copy = getDictionary('en');
  const router = useRouter();
  const [name, setName] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);
    try {
      await apiRequest('/auth/register', {
        method: 'POST',
        tenantId: null,
        body: JSON.stringify({ name, email, password }),
      });
      router.push('/dashboard');
    } catch (err) {
      setErrorMessage(err instanceof ApiClientError ? err.message : copy.errors.network);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-6 py-12">
      <Card className="w-full max-w-md">
        <CardHeader>
          <Link href="/auth/login" className="text-xs font-medium text-muted-foreground hover:text-foreground">
            {copy.common.actions.back}
          </Link>
          <CardTitle className="pt-2">{copy.auth.register.heading}</CardTitle>
          <CardDescription>{copy.auth.register.subtitle}</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="name" className="text-xs font-medium text-foreground">
                {copy.auth.register.nameLabel}
              </label>
              <Input
                id="name"
                required
                placeholder={copy.auth.register.namePlaceholder}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="email" className="text-xs font-medium text-foreground">
                {copy.auth.login.emailLabel}
              </label>
              <Input
                id="email"
                type="email"
                required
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
                minLength={12}
                placeholder={copy.auth.login.passwordPlaceholder}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <p className="text-[11px] text-muted-foreground">
                {copy.validation.passwordMinLength}
              </p>
            </div>
            {errorMessage && (
              <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">
                {errorMessage}
              </p>
            )}
            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? copy.common.status.loading : copy.auth.register.submitLabel}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
