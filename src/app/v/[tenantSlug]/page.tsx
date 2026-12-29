'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  API_BASE_URL,
  apiRequest,
  ApiClientError,
  getOrCreateCustomerSession,
} from '@/lib/api-client';
import { formatCopy, getDictionary } from '@/lib/content';

interface PublicTenant {
  slug: string;
  name: string;
  branding: {
    primaryColor: string;
    accentColor: string;
  };
}

interface PublicCategory {
  id: string;
  slug: string;
  name: string;
}

interface PublicProduct {
  id: string;
  categoryId: string;
  sku: string;
  name: string;
  description: string;
  primaryAssetId: string | null;
}

export default function VisualizerPage() {
  const params = useParams<{ tenantSlug: string }>();
  const tenantSlug = params.tenantSlug;
  const copy = getDictionary('en');

  const [tenant, setTenant] = React.useState<PublicTenant | null>(null);
  const [categories, setCategories] = React.useState<PublicCategory[]>([]);
  const [products, setProducts] = React.useState<PublicProduct[]>([]);
  const [activeCategoryId, setActiveCategoryId] = React.useState<string>('');
  const [selectedProductId, setSelectedProductId] = React.useState<string | null>(null);

  const [roomId, setRoomId] = React.useState<string | null>(null);
  const [roomPreviewUrl, setRoomPreviewUrl] = React.useState<string | null>(null);
  const [uploading, setUploading] = React.useState(false);

  const [generating, setGenerating] = React.useState(false);
  const [jobStatus, setJobStatus] = React.useState<string | null>(null);
  const [visualizationId, setVisualizationId] = React.useState<string | null>(null);
  const [resultImageUrl, setResultImageUrl] = React.useState<string | null>(null);
  const [shareCopied, setShareCopied] = React.useState(false);

  const [customerName, setCustomerName] = React.useState('');
  const [customerEmail, setCustomerEmail] = React.useState('');
  const [customerPhone, setCustomerPhone] = React.useState('');
  const [message, setMessage] = React.useState('');
  const [submittingLead, setSubmittingLead] = React.useState(false);
  const [leadSubmitted, setLeadSubmitted] = React.useState(false);

  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    (async () => {
      try {
        const [tenantData, cats, prods] = await Promise.all([
          apiRequest<PublicTenant>(`/public/tenants/${tenantSlug}`, { tenantId: null }),
          apiRequest<PublicCategory[]>(`/public/tenants/${tenantSlug}/categories`, {
            tenantId: null,
          }),
          apiRequest<PublicProduct[]>(`/public/tenants/${tenantSlug}/products`, {
            tenantId: null,
          }),
        ]);
        setTenant(tenantData);
        setCategories(cats);
        setProducts(prods);
      } catch (err) {
        setError(err instanceof ApiClientError ? err.message : copy.errors.notFound);
      } finally {
        setLoading(false);
      }
    })();
  }, [copy.errors.notFound, tenantSlug]);

  async function handleRoomUpload(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    setError(null);
    const localPreview = URL.createObjectURL(file);
    setRoomPreviewUrl(localPreview);

    const formData = new FormData();
    formData.append('file', file);
    try {
      const sessionToken = getOrCreateCustomerSession();
      const uploaded = await apiRequest<{ id: string }>(
        `/public/tenants/${tenantSlug}/rooms`,
        {
          method: 'POST',
          tenantId: null,
          isFormData: true,
          headers: { 'x-customer-session': sessionToken },
          body: formData,
        },
      );
      setRoomId(uploaded.id);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : copy.errors.generic);
      setRoomPreviewUrl(null);
      setRoomId(null);
    } finally {
      setUploading(false);
    }
  }

  async function handleGenerateVisualization() {
    if (!roomId || !selectedProductId) return;
    setGenerating(true);
    setError(null);
    setShareCopied(false);
    setResultImageUrl(null);
    setVisualizationId(null);
    const sessionToken = getOrCreateCustomerSession();
    try {
      const idempotencyKey = `viz_${roomId}_${selectedProductId}_${Date.now()}`;
      const job = await apiRequest<{
        id: string;
        status: string;
        visualizationId: string | null;
        errorMessage: string | null;
      }>(`/public/tenants/${tenantSlug}/visualizations`, {
        method: 'POST',
        tenantId: null,
        headers: { 'x-customer-session': sessionToken },
        body: JSON.stringify({ roomId, productId: selectedProductId, idempotencyKey }),
      });
      setJobStatus(job.status);

      const loadResultImage = async (vizId: string) => {
        setVisualizationId(vizId);
        const imgRes = await fetch(
          `${API_BASE_URL}/public/tenants/${tenantSlug}/visualizations/${vizId}/content`,
          { headers: { 'x-customer-session': sessionToken } },
        );
        if (imgRes.ok) {
          const blob = await imgRes.blob();
          setResultImageUrl(URL.createObjectURL(blob));
        }
      };

      if (job.status === 'COMPLETED' && job.visualizationId) {
        await loadResultImage(job.visualizationId);
        return;
      }
      if (job.status === 'FAILED' || job.status === 'CANCELLED') {
        setError(job.errorMessage ?? copy.errors.generic);
        return;
      }

      for (let attempt = 0; attempt < 25; attempt += 1) {
        await new Promise((r) => setTimeout(r, 800));
        const polled = await apiRequest<{
          id: string;
          status: string;
          visualizationId: string | null;
          errorMessage: string | null;
        }>(`/public/tenants/${tenantSlug}/visualizations/jobs/${job.id}`, {
          tenantId: null,
          headers: { 'x-customer-session': sessionToken },
        });
        setJobStatus(polled.status);
        if (polled.status === 'COMPLETED' && polled.visualizationId) {
          await loadResultImage(polled.visualizationId);
          break;
        }
        if (polled.status === 'FAILED' || polled.status === 'CANCELLED') {
          setError(polled.errorMessage ?? copy.errors.generic);
          break;
        }
      }
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : copy.errors.generic);
    } finally {
      setGenerating(false);
    }
  }

  async function handleCopyShareLink() {
    if (!visualizationId) return;
    const sessionToken = getOrCreateCustomerSession();
    try {
      const share = await apiRequest<{ token: string }>(
        `/public/tenants/${tenantSlug}/visualizations/${visualizationId}/share`,
        {
          method: 'POST',
          tenantId: null,
          headers: { 'x-customer-session': sessionToken },
        },
      );
      const url = `${window.location.origin}/share/${share.token}`;
      await navigator.clipboard.writeText(url);
      setShareCopied(true);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : copy.errors.generic);
    }
  }

  async function handleEnquirySubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmittingLead(true);
    setError(null);
    setLeadSubmitted(false);
    try {
      const sessionToken = getOrCreateCustomerSession();
      await apiRequest(`/public/tenants/${tenantSlug}/leads`, {
        method: 'POST',
        tenantId: null,
        headers: { 'x-customer-session': sessionToken },
        body: JSON.stringify({
          customerName,
          customerEmail,
          customerPhone: customerPhone || undefined,
          message: message || undefined,
          roomId: roomId ?? undefined,
          productIds: selectedProductId ? [selectedProductId] : [],
        }),
      });
      setLeadSubmitted(true);
      setCustomerName('');
      setCustomerEmail('');
      setCustomerPhone('');
      setMessage('');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : copy.errors.generic);
    } finally {
      setSubmittingLead(false);
    }
  }

  const visibleProducts = activeCategoryId
    ? products.filter((p) => p.categoryId === activeCategoryId)
    : products;

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Link href="/" className="font-semibold tracking-tight text-primary">
              {tenant?.name ?? copy.common.brandName}
            </Link>
            <Badge variant="outline">{tenantSlug}</Badge>
          </div>
          <Badge variant="accent">{copy.common.status.mockMode}</Badge>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            {copy.customer.meta.title}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {copy.customer.meta.subtitle}
          </p>
        </div>

        {error && (
          <p role="alert" className="rounded-md bg-destructive/10 px-4 py-3 text-xs text-destructive">
            {error}
          </p>
        )}

        {loading ? (
          <p className="text-sm text-muted-foreground">{copy.common.status.loading}</p>
        ) : !tenant ? null : (
          <>
            <Card className="border-dashed">
              <CardHeader>
                <CardTitle>{copy.customer.upload.heading}</CardTitle>
                <CardDescription>{copy.customer.upload.description}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => void handleRoomUpload(e.target.files?.[0])}
                />
                {uploading && (
                  <p className="text-xs text-muted-foreground">{copy.customer.actions.uploading}</p>
                )}
                {roomPreviewUrl && (
                  <img
                    src={roomPreviewUrl}
                    alt={copy.customer.workflow.stepUpload}
                    className="max-h-72 rounded-md border border-border object-contain"
                  />
                )}
                <p className="text-xs text-muted-foreground">
                  {formatCopy(copy.customer.upload.helperText, { tenantName: tenant.name })}
                </p>
                <p className="text-xs text-muted-foreground">
                  {copy.customer.actions.visualizationPending}
                </p>
                <div className="flex flex-wrap items-center gap-3">
                  <Button
                    type="button"
                    variant="accent"
                    disabled={!roomId || !selectedProductId || generating}
                    onClick={() => void handleGenerateVisualization()}
                  >
                    {generating
                      ? copy.customer.actions.generating
                      : copy.customer.actions.generateButton}
                  </Button>
                  {jobStatus && (
                    <Badge variant="outline">
                      {copy.customer.results.statusLabel}: {jobStatus}
                    </Badge>
                  )}
                  {visualizationId && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => void handleCopyShareLink()}
                    >
                      {shareCopied
                        ? copy.customer.actions.shareCopied
                        : copy.customer.actions.copyShareLink}
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>

            {resultImageUrl && roomPreviewUrl && (
              <Card>
                <CardHeader>
                  <CardTitle>{copy.customer.results.heading}</CardTitle>
                </CardHeader>
                <CardContent className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-1.5">
                    <p className="text-xs font-medium text-muted-foreground">
                      {copy.customer.results.originalLabel}
                    </p>
                    <img
                      src={roomPreviewUrl}
                      alt={copy.customer.results.originalLabel}
                      className="max-h-72 w-full rounded-md border border-border object-contain"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <p className="text-xs font-medium text-muted-foreground">
                      {copy.customer.results.previewLabel}
                    </p>
                    <img
                      src={resultImageUrl}
                      alt={copy.customer.results.previewLabel}
                      className="max-h-72 w-full rounded-md border border-border object-contain"
                    />
                  </div>
                </CardContent>
              </Card>
            )}

            <section className="space-y-3">
              <h2 className="text-sm font-medium text-foreground">
                {copy.customer.categories.heading}
              </h2>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant={activeCategoryId === '' ? 'default' : 'outline'}
                  onClick={() => setActiveCategoryId('')}
                >
                  {copy.customer.categories.allLabel}
                </Button>
                {categories.map((cat) => (
                  <Button
                    key={cat.id}
                    size="sm"
                    variant={activeCategoryId === cat.id ? 'default' : 'outline'}
                    onClick={() => setActiveCategoryId(cat.id)}
                  >
                    {cat.name}
                  </Button>
                ))}
              </div>
            </section>

            <section className="space-y-3">
              <h2 className="text-sm font-medium text-foreground">
                {copy.customer.products.heading}
              </h2>
              {visibleProducts.length === 0 ? (
                <p className="text-sm text-muted-foreground">{copy.customer.products.empty}</p>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {visibleProducts.map((product) => {
                    const selected = product.id === selectedProductId;
                    return (
                      <Card
                        key={product.id}
                        className={selected ? 'ring-2 ring-accent' : undefined}
                      >
                        <CardHeader className="pb-2">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <CardTitle className="text-base">{product.name}</CardTitle>
                              <CardDescription>{product.sku}</CardDescription>
                            </div>
                            {selected && (
                              <Badge variant="accent">
                                {copy.customer.products.selectedLabel}
                              </Badge>
                            )}
                          </div>
                        </CardHeader>
                        <CardContent className="space-y-3">
                          {product.primaryAssetId && (
                            <img
                              src={`${API_BASE_URL}/public/tenants/${tenantSlug}/assets/${product.primaryAssetId}/content`}
                              alt={product.name}
                              className="h-32 w-full rounded-md border border-border object-cover"
                            />
                          )}
                          <Button
                            size="sm"
                            variant={selected ? 'accent' : 'outline'}
                            className="w-full"
                            onClick={() => setSelectedProductId(product.id)}
                          >
                            {selected
                              ? copy.customer.products.selectedLabel
                              : copy.customer.workflow.stepSelect}
                          </Button>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              )}
            </section>

            <Card>
              <CardHeader>
                <CardTitle>{copy.customer.enquiry.heading}</CardTitle>
                <CardDescription>{copy.customer.enquiry.description}</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleEnquirySubmit} className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-1.5">
                    <label htmlFor="lead-name" className="text-xs font-medium">
                      {copy.customer.enquiry.nameLabel}
                    </label>
                    <Input
                      id="lead-name"
                      required
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="lead-email" className="text-xs font-medium">
                      {copy.customer.enquiry.emailLabel}
                    </label>
                    <Input
                      id="lead-email"
                      type="email"
                      required
                      value={customerEmail}
                      onChange={(e) => setCustomerEmail(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="lead-phone" className="text-xs font-medium">
                      {copy.customer.enquiry.phoneLabel}
                    </label>
                    <Input
                      id="lead-phone"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="lead-msg" className="text-xs font-medium">
                      {copy.customer.enquiry.messageLabel}
                    </label>
                    <Input
                      id="lead-msg"
                      placeholder={copy.customer.enquiry.messagePlaceholder}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                    />
                  </div>
                  {leadSubmitted && (
                    <p className="md:col-span-2 rounded-md bg-primary/10 px-3 py-2 text-xs text-primary">
                      {formatCopy(copy.customer.enquiry.successMessage, {
                        tenantName: tenant.name,
                      })}
                    </p>
                  )}
                  <div className="md:col-span-2">
                    <Button type="submit" disabled={submittingLead}>
                      {submittingLead
                        ? copy.customer.actions.submitting
                        : copy.customer.actions.submitEnquiry}
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>

            <Card className="bg-muted/40">
              <CardContent className="py-4 text-xs text-muted-foreground">
                {copy.common.disclaimers.aiApproximate}
              </CardContent>
            </Card>
          </>
        )}
      </main>
    </div>
  );
}
