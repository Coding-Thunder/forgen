'use client';

import * as React from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { apiRequest, ApiClientError } from '@/lib/api-client';
import { getDictionary } from '@/lib/content';

interface PlanItem {
  _id: string;
  code: string;
  name: string;
  monthlyCredits: number;
  maxUsers: number;
  maxProducts: number;
  maxConcurrentJobs: number;
  priceCents: number;
}

export default function AdminPlansPage() {
  const copy = getDictionary('en');
  const [plans, setPlans] = React.useState<PlanItem[]>([]);
  const [code, setCode] = React.useState('');
  const [name, setName] = React.useState('');
  const [monthlyCredits, setMonthlyCredits] = React.useState('100');
  const [error, setError] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    try {
      setPlans(await apiRequest<PlanItem[]>('/admin/plans', { tenantId: null }));
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : copy.errors.adminRequired);
    }
  }, [copy.errors.adminRequired]);

  React.useEffect(() => {
    void load();
  }, [load]);

  async function createPlan(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    try {
      await apiRequest('/admin/plans', {
        method: 'POST',
        tenantId: null,
        body: JSON.stringify({
          code,
          name,
          monthlyCredits: Number(monthlyCredits),
          maxUsers: 10,
          maxProducts: 500,
          maxConcurrentJobs: 2,
          priceCents: 0,
        }),
      });
      setCode('');
      setName('');
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : copy.errors.generic);
    }
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold text-white">{copy.admin.navigation.plans}</h1>
      {error && <p role="alert" className="rounded-md bg-red-500/15 px-4 py-2 text-xs text-red-300">{error}</p>}
      <Card className="border-slate-800 bg-slate-900">
        <CardHeader><CardTitle className="text-base text-white">{copy.common.actions.save}</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={createPlan} className="grid gap-3 md:grid-cols-3">
            <Input className="border-slate-700 bg-slate-950 text-white" required placeholder="starter" value={code} onChange={(e) => setCode(e.target.value)} />
            <Input className="border-slate-700 bg-slate-950 text-white" required placeholder="Starter Plan" value={name} onChange={(e) => setName(e.target.value)} />
            <Input className="border-slate-700 bg-slate-950 text-white" required type="number" min="0" value={monthlyCredits} onChange={(e) => setMonthlyCredits(e.target.value)} />
            <div className="md:col-span-3"><Button type="submit" variant="accent">{copy.common.actions.save}</Button></div>
          </form>
        </CardContent>
      </Card>
      <div className="space-y-2">
        {plans.map((p) => (
          <Card key={p._id} className="border-slate-800 bg-slate-900 text-xs text-slate-100">
            <CardContent className="flex justify-between py-3">
              <span className="font-medium text-white">{p.name} ({p.code})</span>
              <span className="text-slate-400">{p.monthlyCredits} credits/mo</span>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
