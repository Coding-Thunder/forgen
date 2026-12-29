'use client';

import * as React from 'react';
import { Check, Copy } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { apiRequest, ApiClientError } from '@/lib/api-client';
import { getDictionary } from '@/lib/content';

interface ApiKeyItem {
  id: string;
  name: string;
  keyPrefix: string;
  scopes: string[];
  revokedAt: string | null;
}

export default function ApiKeysPage() {
  const copy = getDictionary('en');
  const [keys, setKeys] = React.useState<ApiKeyItem[]>([]);
  const [name, setName] = React.useState('');
  const [newPlaintext, setNewPlaintext] = React.useState<string | null>(null);
  const [copied, setCopied] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    try {
      setKeys(await apiRequest<ApiKeyItem[]>('/api-keys'));
      setError(null);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : copy.errors.generic);
    }
  }, [copy.errors.generic]);

  React.useEffect(() => {
    void load();
  }, [load]);

  async function handleCreate(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setCopied(false);
    try {
      const created = await apiRequest<{ key: string }>('/api-keys', {
        method: 'POST',
        body: JSON.stringify({ name, scopes: ['catalogue:read', 'leads:read'] }),
      });
      setNewPlaintext(created.key);
      setName('');
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : copy.errors.generic);
    }
  }

  async function handleCopy() {
    if (!newPlaintext) return;
    await navigator.clipboard.writeText(newPlaintext);
    setCopied(true);
  }

  async function handleRevoke(id: string) {
    try {
      await apiRequest(`/api-keys/${id}`, { method: 'DELETE' });
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : copy.errors.generic);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-3xl tracking-tight text-foreground">
          {copy.business.apiKeysPanel.heading}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">{copy.business.apiKeysPanel.subtitle}</p>
      </div>
      {error && (
        <p
          role="alert"
          className="rounded-md border border-destructive/25 bg-destructive/8 px-4 py-2.5 text-xs text-destructive"
        >
          {error}
        </p>
      )}
      {newPlaintext && (
        <Card className="border-accent bg-accent/5">
          <CardContent className="space-y-2 py-4 text-xs">
            <p className="font-semibold text-foreground">{copy.business.apiKeysPanel.onceNotice}</p>
            <div className="flex flex-wrap items-center gap-2">
              <code className="flex-1 break-all rounded-md border border-border bg-card px-3 py-2 font-mono">
                {newPlaintext}
              </code>
              <Button type="button" size="sm" variant="outline" onClick={() => void handleCopy()}>
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-sage" aria-hidden />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" aria-hidden />
                    Copy
                  </>
                )}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
      <Card>
        <CardHeader>
          <CardTitle>{copy.business.apiKeysPanel.createButton}</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCreate} className="flex flex-wrap gap-3">
            <Input
              className="max-w-sm"
              required
              placeholder={copy.business.apiKeysPanel.nameLabel}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <Button type="submit">{copy.business.apiKeysPanel.createButton}</Button>
          </form>
        </CardContent>
      </Card>
      {keys.length === 0 ? (
        <p className="text-sm text-muted-foreground">{copy.business.apiKeysPanel.empty}</p>
      ) : (
        <div className="overflow-hidden rounded-lg border border-border bg-card">
          <div className="divide-y divide-border">
            {keys.map((k) => (
              <div
                key={k.id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-xs"
              >
                <div>
                  <p className="font-medium text-foreground">{k.name}</p>
                  <p className="mt-0.5 font-mono text-muted-foreground">{k.keyPrefix}…</p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={k.revokedAt ? 'outline' : 'sage'}>
                    {k.revokedAt ? 'revoked' : 'active'}
                  </Badge>
                  {!k.revokedAt && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-destructive hover:bg-destructive/10"
                      onClick={() => void handleRevoke(k.id)}
                    >
                      {copy.business.apiKeysPanel.revokeButton}
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
