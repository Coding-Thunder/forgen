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
  name: string | null;
  email: string | null;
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
      setNotice('Team member added.');
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : copy.errors.generic);
    }
  }

  const roleNameById = new Map(roles.map((r) => [r._id, r.name]));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-3xl tracking-tight text-foreground">
          {copy.business.teamPanel.heading}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">{copy.business.teamPanel.subtitle}</p>
      </div>
      {error && (
        <p
          role="alert"
          className="rounded-md border border-destructive/25 bg-destructive/8 px-4 py-2.5 text-xs text-destructive"
        >
          {error}
        </p>
      )}
      {notice && (
        <p className="rounded-md bg-sage/12 px-4 py-2.5 text-xs font-medium text-sage">
          {notice}
        </p>
      )}

      <Card>
        <CardHeader>
          <CardTitle>{copy.business.teamPanel.addButton}</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={addMember} className="grid gap-3 md:grid-cols-[1fr_200px_auto]">
            <Input
              required
              type="email"
              placeholder={copy.business.teamPanel.emailLabel}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <select
              aria-label={copy.business.teamPanel.roleLabel}
              className="h-10 rounded-md border border-border bg-card px-3 text-sm"
              value={roleId}
              onChange={(e) => setRoleId(e.target.value)}
            >
              {roles.map((r) => (
                <option key={r._id} value={r._id}>
                  {r.name}
                </option>
              ))}
            </select>
            <Button type="submit" disabled={!roleId}>
              {copy.business.teamPanel.addButton}
            </Button>
          </form>
        </CardContent>
      </Card>

      <div className="overflow-hidden rounded-lg border border-border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border bg-muted/40 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Member</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {members.map((m) => (
                <tr key={m.id}>
                  <td className="px-4 py-3.5">
                    <p className="font-medium text-foreground">{m.name ?? 'Team member'}</p>
                    <p className="text-xs text-muted-foreground">{m.email ?? m.userId}</p>
                  </td>
                  <td className="px-4 py-3.5">
                    <Badge variant="outline">{roleNameById.get(m.roleId) ?? m.roleId}</Badge>
                  </td>
                  <td className="px-4 py-3.5">
                    <Badge variant={m.status === 'ACTIVE' ? 'sage' : 'default'}>{m.status}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
