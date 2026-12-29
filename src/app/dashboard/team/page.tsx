'use client';

import * as React from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { apiRequest, ApiClientError } from '@/lib/api-client';
import { getDictionary } from '@/lib/content';

interface RoleItem {
  _id: string;
  name: string;
  permissions: string[];
}

interface MemberItem {
  id: string;
  userId: string;
  roleId: string;
  status: string;
}

export default function TeamPage() {
  const copy = getDictionary('en');
  const [roles, setRoles] = React.useState<RoleItem[]>([]);
  const [members, setMembers] = React.useState<MemberItem[]>([]);
  const [email, setEmail] = React.useState('');
  const [roleId, setRoleId] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    try {
      const [r, m] = await Promise.all([
        apiRequest<RoleItem[]>('/roles'),
        apiRequest<MemberItem[]>('/members'),
      ]);
      setRoles(r);
      setRoleId((prev) => prev || r[0]?._id || '');
      setMembers(m);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : copy.errors.generic);
    }
  }, [copy.errors.generic]);

  React.useEffect(() => {
    void load();
  }, [load]);

  async function addMember(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiRequest('/members', { method: 'POST', body: JSON.stringify({ email, roleId }) });
      setEmail('');
      setNotice(copy.notifications.saved);
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : copy.errors.generic);
    }
  }

  const roleNameById = new Map(roles.map((r) => [r._id, r.name]));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-foreground">{copy.business.teamPanel.heading}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{copy.business.teamPanel.subtitle}</p>
      </div>
      {error && <p role="alert" className="rounded-md bg-destructive/10 px-4 py-2 text-xs text-destructive">{error}</p>}
      {notice && <p className="rounded-md bg-primary/10 px-4 py-2 text-xs text-primary">{notice}</p>}

      <Card>
        <CardHeader><CardTitle className="text-base">{copy.business.teamPanel.addButton}</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={addMember} className="grid gap-3 md:grid-cols-2">
            <Input required type="email" placeholder={copy.business.teamPanel.emailLabel} value={email} onChange={(e) => setEmail(e.target.value)} />
            <select
              aria-label={copy.business.teamPanel.roleLabel}
              className="h-10 rounded-md border border-border bg-card px-3 text-sm"
              value={roleId}
              onChange={(e) => setRoleId(e.target.value)}
            >
              {roles.map((r) => <option key={r._id} value={r._id}>{r.name}</option>)}
            </select>
            <div className="md:col-span-2">
              <Button type="submit" disabled={!roleId}>{copy.business.teamPanel.addButton}</Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="space-y-2">
        {members.map((m) => (
          <Card key={m.id}>
            <CardContent className="flex items-center justify-between py-3 text-sm">
              <span className="font-mono text-xs text-muted-foreground">{m.userId}</span>
              <div className="flex items-center gap-2">
                <Badge variant="outline">{roleNameById.get(m.roleId) ?? m.roleId}</Badge>
                <Badge>{m.status}</Badge>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
