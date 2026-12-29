'use client';

import * as React from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { apiRequest, ApiClientError } from '@/lib/api-client';
import { getDictionary } from '@/lib/content';

interface CmsItem {
  id: string;
  namespace: string;
  key: string;
  locale: string;
  value: string;
}

export default function AdminCmsPage() {
  const copy = getDictionary('en');
  const [items, setItems] = React.useState<CmsItem[]>([]);
  const [namespace, setNamespace] = React.useState('customer');
  const [keyName, setKeyName] = React.useState('');
  const [value, setValue] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    try {
      const data = await apiRequest<CmsItem[]>('/admin/cms', { tenantId: null });
      setItems(data);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : copy.errors.adminRequired);
    }
  }, [copy.errors.adminRequired]);

  React.useEffect(() => {
    void load();
  }, [load]);

  async function saveEntry(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    try {
      await apiRequest('/admin/cms', {
        method: 'PUT',
        tenantId: null,
        body: JSON.stringify({ namespace, key: keyName, value, locale: 'en' }),
      });
      setKeyName('');
      setValue('');
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : copy.errors.generic);
    }
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold text-white">{copy.admin.navigation.cms}</h1>
      {error && (
        <p role="alert" className="rounded-md bg-red-500/15 px-4 py-2 text-xs text-red-300">
          {error}
        </p>
      )}
      <Card className="border-slate-800 bg-slate-900 text-slate-100">
        <CardHeader>
          <CardTitle className="text-base text-white">{copy.common.actions.save}</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={saveEntry} className="grid gap-3 md:grid-cols-3">
            <Input
              className="border-slate-700 bg-slate-950 text-white"
              placeholder="namespace"
              value={namespace}
              onChange={(e) => setNamespace(e.target.value)}
              required
            />
            <Input
              className="border-slate-700 bg-slate-950 text-white"
              placeholder="key"
              value={keyName}
              onChange={(e) => setKeyName(e.target.value)}
              required
            />
            <Input
              className="border-slate-700 bg-slate-950 text-white"
              placeholder="value"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              required
            />
            <div className="md:col-span-3">
              <Button type="submit" variant="accent">
                {copy.common.actions.save}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
      <div className="space-y-2">
        {items.map((item) => (
          <Card key={item.id} className="border-slate-800 bg-slate-900 text-xs">
            <CardContent className="flex justify-between py-3">
              <span className="font-mono text-amber-300">
                {item.namespace}.{item.key}
              </span>
              <span className="text-slate-300">{item.value}</span>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
