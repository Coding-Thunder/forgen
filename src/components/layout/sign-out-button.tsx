'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { apiRequest, setActiveTenantId } from '@/lib/api-client';
import { getDictionary } from '@/lib/content';

export function SignOutButton({ scope }: { scope: 'tenant' | 'admin' }) {
  const router = useRouter();
  const copy = getDictionary('en');
  const [busy, setBusy] = React.useState(false);

  async function handleSignOut() {
    setBusy(true);
    try {
      await apiRequest(scope === 'admin' ? '/admin/auth/logout' : '/auth/logout', {
        method: 'POST',
        tenantId: null,
        skipRefresh: true,
      });
    } catch {
      // Clear local client state even if session already expired.
    } finally {
      if (scope === 'tenant') {
        setActiveTenantId(null);
      }
      setBusy(false);
      router.push(scope === 'admin' ? '/admin/login' : '/auth/login');
    }
  }

  return (
    <Button
      size="sm"
      variant="outline"
      disabled={busy}
      onClick={() => void handleSignOut()}
      className={
        scope === 'admin'
          ? 'border-slate-700 bg-transparent text-slate-200 hover:bg-slate-800'
          : undefined
      }
    >
      {copy.common.actions.signOut}
    </Button>
  );
}
