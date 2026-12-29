'use client';

import * as React from 'react';
import { LEAD_STATUSES, type LeadStatus } from '@forge/shared';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { apiRequest, ApiClientError } from '@/lib/api-client';
import { getDictionary } from '@/lib/content';

interface LeadItem {
  id: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string | null;
  message: string;
  status: LeadStatus;
}

export default function LeadsPage() {
  const copy = getDictionary('en');
  const [leads, setLeads] = React.useState<LeadItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const loadLeads = React.useCallback(async () => {
    setLoading(true);
    try {
      const items = await apiRequest<LeadItem[]>('/leads');
      setLeads(items);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : copy.errors.generic);
    } finally {
      setLoading(false);
    }
  }, [copy.errors.generic]);

  React.useEffect(() => {
    void loadLeads();
  }, [loadLeads]);

  async function updateStatus(leadId: string, status: LeadStatus) {
    try {
      await apiRequest(`/leads/${leadId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await loadLeads();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : copy.errors.generic);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          {copy.business.leads.heading}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">{copy.business.leads.subtitle}</p>
      </div>

      {error && (
        <p role="alert" className="rounded-md bg-destructive/10 px-4 py-2 text-xs text-destructive">
          {error}
        </p>
      )}

      {loading ? (
        <p className="text-sm text-muted-foreground">{copy.common.status.loading}</p>
      ) : leads.length === 0 ? (
        <EmptyState
          title={copy.emptyStates.leads.title}
          description={copy.emptyStates.leads.description}
        />
      ) : (
        <div className="space-y-3">
          {leads.map((lead) => (
            <Card key={lead.id}>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <div>
                  <CardTitle className="text-base">{lead.customerName}</CardTitle>
                  <p className="text-xs text-muted-foreground">
                    {lead.customerEmail}
                    {lead.customerPhone ? ` · ${lead.customerPhone}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="outline">{lead.status}</Badge>
                  <select
                    aria-label={copy.business.leads.statusLabel}
                    className="h-8 rounded-md border border-border bg-card px-2 text-xs"
                    value={lead.status}
                    onChange={(e) => void updateStatus(lead.id, e.target.value as LeadStatus)}
                  >
                    {Object.values(LEAD_STATUSES).map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              </CardHeader>
              {lead.message && (
                <CardContent className="text-sm text-muted-foreground">
                  {lead.message}
                </CardContent>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
