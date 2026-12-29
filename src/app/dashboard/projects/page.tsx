'use client';

import * as React from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { apiRequest, ApiClientError } from '@/lib/api-client';
import { getDictionary } from '@/lib/content';

interface ProjectItem {
  id: string;
  name: string;
  status: string;
  notes: string;
  productIds: string[];
}

export default function ProjectsPage() {
  const copy = getDictionary('en');
  const [projects, setProjects] = React.useState<ProjectItem[]>([]);
  const [name, setName] = React.useState('');
  const [notes, setNotes] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    try {
      setProjects(await apiRequest<ProjectItem[]>('/projects'));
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
    try {
      await apiRequest('/projects', { method: 'POST', body: JSON.stringify({ name, notes }) });
      setName('');
      setNotes('');
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : copy.errors.generic);
    }
  }

  async function handleDelete(id: string) {
    try {
      await apiRequest(`/projects/${id}`, { method: 'DELETE' });
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : copy.errors.generic);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-3xl tracking-tight text-foreground">{copy.business.projectsPanel.heading}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{copy.business.projectsPanel.subtitle}</p>
      </div>
      {error && <p role="alert" className="rounded-md bg-destructive/10 px-4 py-2 text-xs text-destructive">{error}</p>}

      <Card>
        <CardHeader><CardTitle className="text-base">{copy.business.projectsPanel.createButton}</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={handleCreate} className="grid gap-3 md:grid-cols-2">
            <Input required placeholder={copy.business.projectsPanel.nameLabel} value={name} onChange={(e) => setName(e.target.value)} />
            <Input placeholder={copy.business.projectsPanel.notesLabel} value={notes} onChange={(e) => setNotes(e.target.value)} />
            <div className="md:col-span-2">
              <Button type="submit">{copy.business.projectsPanel.createButton}</Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {projects.length === 0 ? (
        <EmptyState title={copy.emptyStates.projects.title} description={copy.emptyStates.projects.description} />
      ) : (
        <div className="space-y-3">
          {projects.map((p) => (
            <Card key={p.id}>
              <CardContent className="flex flex-wrap items-center justify-between gap-3 py-4">
                <div>
                  <p className="font-medium text-foreground">{p.name}</p>
                  {p.notes && <p className="text-xs text-muted-foreground">{p.notes}</p>}
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="outline">{p.status}</Badge>
                  <Button size="sm" variant="ghost" className="text-destructive" onClick={() => void handleDelete(p.id)}>
                    {copy.business.projectsPanel.deleteButton}
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
