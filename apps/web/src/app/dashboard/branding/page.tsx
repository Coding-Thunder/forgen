'use client';

import * as React from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { apiRequest, ApiClientError } from '@/lib/api-client';
import { getDictionary } from '@/lib/content';

interface TenantDetails {
  id: string;
  name: string;
  slug: string;
  branding: {
    primaryColor: string;
    accentColor: string;
  };
}

export default function BrandingPage() {
  const copy = getDictionary('en');
  const [name, setName] = React.useState('');
  const [primaryColor, setPrimaryColor] = React.useState('#1E293B');
  const [accentColor, setAccentColor] = React.useState('#D97706');
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);

  React.useEffect(() => {
    (async () => {
      try {
        const tenant = await apiRequest<TenantDetails>('/tenants/current');
        setName(tenant.name);
        setPrimaryColor(tenant.branding.primaryColor);
        setAccentColor(tenant.branding.accentColor);
      } catch (err) {
        setError(err instanceof ApiClientError ? err.message : copy.errors.generic);
      }
    })();
  }, [copy.errors.generic]);

  async function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await apiRequest('/tenants/current', {
        method: 'PATCH',
        body: JSON.stringify({ name, primaryColor, accentColor }),
      });
      setNotice(copy.business.branding.savedMessage);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : copy.errors.generic);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          {copy.business.branding.heading}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {copy.business.branding.subtitle}
        </p>
      </div>

      <Card className="max-w-lg">
        <CardHeader>
          <CardTitle className="text-base">{copy.business.branding.heading}</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="brand-name" className="text-xs font-medium">
                {copy.business.branding.nameLabel}
              </label>
              <Input
                id="brand-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="brand-primary" className="text-xs font-medium">
                  {copy.business.branding.primaryColorLabel}
                </label>
                <Input
                  id="brand-primary"
                  type="color"
                  value={primaryColor}
                  onChange={(e) => setPrimaryColor(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="brand-accent" className="text-xs font-medium">
                  {copy.business.branding.accentColorLabel}
                </label>
                <Input
                  id="brand-accent"
                  type="color"
                  value={accentColor}
                  onChange={(e) => setAccentColor(e.target.value)}
                />
              </div>
            </div>
            {error && (
              <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">
                {error}
              </p>
            )}
            {notice && (
              <p className="rounded-md bg-primary/10 px-3 py-2 text-xs text-primary">{notice}</p>
            )}
            <Button type="submit" disabled={saving}>
              {saving ? copy.common.status.loading : copy.business.branding.saveButton}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
