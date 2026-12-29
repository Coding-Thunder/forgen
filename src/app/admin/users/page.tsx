'use client';

import * as React from 'react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { apiRequest, ApiClientError } from '@/lib/api-client';
import { getDictionary } from '@/lib/content';

interface UserItem {
  id: string;
  email: string;
  name: string;
  status: string;
  isPlatformAdmin: boolean;
}

export default function AdminUsersPage() {
  const copy = getDictionary('en');
  const [users, setUsers] = React.useState<UserItem[]>([]);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    (async () => {
      try {
        setUsers(await apiRequest<UserItem[]>('/admin/users', { tenantId: null }));
      } catch (err) {
        setError(err instanceof ApiClientError ? err.message : copy.errors.adminRequired);
      }
    })();
  }, [copy.errors.adminRequired]);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold text-white">{copy.admin.navigation.users}</h1>
      {error && <p role="alert" className="rounded-md bg-red-500/15 px-4 py-2 text-xs text-red-300">{error}</p>}
      <div className="space-y-2">
        {users.map((u) => (
          <Card key={u.id} className="border-slate-800 bg-slate-900 text-xs text-slate-100">
            <CardContent className="flex flex-wrap items-center justify-between gap-2 py-3">
              <div>
                <p className="font-medium text-white">{u.name}</p>
                <p className="text-slate-400">{u.email}</p>
              </div>
              <div className="flex items-center gap-2">
                {u.isPlatformAdmin && <Badge className="bg-amber-500/20 text-amber-300">admin</Badge>}
                <Badge className="bg-slate-800 text-slate-200">{u.status}</Badge>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
