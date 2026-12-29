'use client';

import * as React from 'react';
import { PIPELINE_TYPES, type PipelineType } from '@forge/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { apiRequest, ApiClientError } from '@/lib/api-client';
import { getDictionary } from '@/lib/content';

interface CategoryItem {
  id: string;
  slug: string;
  name: string;
  pipelineType: PipelineType;
  isGlobal: boolean;
}

export default function CategoriesPage() {
  const copy = getDictionary('en');
  const [items, setItems] = React.useState<CategoryItem[]>([]);
  const [name, setName] = React.useState('');
  const [slug, setSlug] = React.useState('');
  const [pipelineType, setPipelineType] = React.useState<PipelineType>(PIPELINE_TYPES.SURFACE_COMPOSITE);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    try {
      const data = await apiRequest<CategoryItem[]>('/categories');
      setItems(data);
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
    setNotice(null);
    try {
      await apiRequest('/categories', {
        method: 'POST',
        body: JSON.stringify({ name, slug, pipelineType }),
      });
      setName('');
      setSlug('');
      setNotice(copy.notifications.saved);
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : copy.errors.generic);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-3xl tracking-tight text-foreground">{copy.business.categoriesPanel.heading}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{copy.business.categoriesPanel.subtitle}</p>
      </div>
      {error && <p role="alert" className="rounded-md bg-destructive/10 px-4 py-2 text-xs text-destructive">{error}</p>}
      {notice && <p className="rounded-md bg-primary/10 px-4 py-2 text-xs text-primary">{notice}</p>}

      <Card>
        <CardHeader><CardTitle className="text-base">{copy.business.categoriesPanel.createButton}</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={handleCreate} className="grid gap-3 md:grid-cols-3">
            <Input required placeholder={copy.business.categoriesPanel.nameLabel} value={name} onChange={(e) => setName(e.target.value)} />
            <Input required placeholder={copy.business.categoriesPanel.slugLabel} value={slug} onChange={(e) => setSlug(e.target.value.toLowerCase())} />
            <select
              aria-label={copy.business.categoriesPanel.pipelineLabel}
              className="h-10 rounded-md border border-border bg-card px-3 text-sm"
              value={pipelineType}
              onChange={(e) => setPipelineType(e.target.value as PipelineType)}
            >
              {Object.values(PIPELINE_TYPES).map((pt) => <option key={pt} value={pt}>{pt}</option>)}
            </select>
            <div className="md:col-span-3">
              <Button type="submit">{copy.business.categoriesPanel.createButton}</Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((cat) => (
          <Card key={cat.id}>
            <CardContent className="flex items-center justify-between py-4">
              <div>
                <p className="font-medium text-foreground">{cat.name}</p>
                <p className="text-xs text-muted-foreground">{cat.slug} · {cat.pipelineType}</p>
              </div>
              <Badge variant={cat.isGlobal ? 'outline' : 'accent'}>{cat.isGlobal ? 'global' : 'custom'}</Badge>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
