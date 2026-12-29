'use client';

import * as React from 'react';
import { LEAD_STATUSES, type LeadStatus } from '@forge/shared';
import { Mail, Phone } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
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
  createdAt?: string;
}

export default function LeadsPage() {
  const copy = getDictionary('en');
  const [leads, setLeads] = React.useState<LeadItem[]>([]);
  const [statusFilter, setStatusFilter] = React.useState('');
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

  const visible = statusFilter ? leads.filter((l) => l.status === statusFilter) : leads;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl tracking-tight text-foreground">
            {copy.business.leads.heading}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{copy.business.leads.subtitle}</p>
        </div>
        {leads.length > 0 && (
          <select
            aria-label="Filter leads by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-9 rounded-md border border-border bg-card px-3 text-xs"
          >
            <option value="">All statuses ({leads.length})</option>
            {Object.values(LEAD_STATUSES).map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        )}
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-md border border-destructive/25 bg-destructive/8 px-4 py-2.5 text-xs text-destructive"
        >
          {error}
        </p>
      )}

      {loading ? (
        <div className="space-y-2">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-20 animate-pulse rounded-lg bg-muted" />
          ))}
        </div>
      ) : visible.length === 0 ? (
        <EmptyState
          title={leads.length === 0 ? copy.emptyStates.leads.title : 'No leads in this status'}
          description={
            leads.length === 0
              ? copy.emptyStates.leads.description
              : 'Choose another status filter to view other enquiries.'
          }
        />
      ) : (
        <div className="overflow-hidden rounded-lg border border-border bg-card">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted/40 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Contact</th>
                  <th className="px-4 py-3">Notes</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {visible.map((lead) => (
                  <tr key={lead.id} className="align-top transition hover:bg-muted/20">
                    <td className="px-4 py-3.5 font-medium text-foreground">
                      {lead.customerName}
                      {lead.createdAt && (
                        <p className="mt-0.5 text-[11px] font-normal tabular-nums text-muted-foreground">
                          {new Date(lead.createdAt).toLocaleDateString()}
                        </p>
                      )}
                    </td>
                    <td className="space-y-1 px-4 py-3.5 text-xs text-muted-foreground">
                      <a
                        href={`mailto:${lead.customerEmail}`}
                        className="flex items-center gap-1.5 hover:text-foreground"
                      >
                        <Mail className="h-3 w-3 shrink-0" aria-hidden />
                        {lead.customerEmail}
                      </a>
                      {lead.customerPhone && (
                        <a
                          href={`tel:${lead.customerPhone}`}
                          className="flex items-center gap-1.5 hover:text-foreground"
                        >
                          <Phone className="h-3 w-3 shrink-0" aria-hidden />
                          {lead.customerPhone}
                        </a>
                      )}
                    </td>
                    <td className="max-w-sm px-4 py-3.5 text-xs text-muted-foreground">
                      {lead.message || '—'}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-2">
                        <Badge variant={lead.status === LEAD_STATUSES.NEW ? 'accent' : 'outline'}>
                          {lead.status}
                        </Badge>
                        <select
                          aria-label={copy.business.leads.statusLabel}
                          className="h-8 rounded-md border border-border bg-card px-2 text-xs"
                          value={lead.status}
                          onChange={(e) =>
                            void updateStatus(lead.id, e.target.value as LeadStatus)
                          }
                        >
                          {Object.values(LEAD_STATUSES).map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
