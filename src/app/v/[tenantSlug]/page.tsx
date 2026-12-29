'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { PIPELINE_TYPES } from '@forge/shared';
import {
  ArrowLeft,
  Check,
  Columns2,
  Link2,
  Loader2,
  SlidersHorizontal,
  Sparkles,
  Upload,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { BeforeAfterSlider } from '@/components/ui/before-after-slider';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { UploadDropzone } from '@/components/ui/upload-dropzone';
import {
  API_BASE_URL,
  apiRequest,
  ApiClientError,
  getOrCreateCustomerSession,
} from '@/lib/api-client';
import { formatCopy, getDictionary } from '@/lib/content';
import { cn } from '@/lib/utils';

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
  pipelineType?: string;
}

interface PublicProduct {
  id: string;
  categoryId: string;
  sku: string;
  name: string;
  description: string;
  primaryAssetId: string | null;
}

const WALL_SLUGS = new Set(['paint', 'wallpaper', 'wall-panels']);

export default function VisualizerPage() {
  const params = useParams<{ tenantSlug: string }>();
  const router = useRouter();
  const tenantSlug = params.tenantSlug;
  const copy = getDictionary('en');

  const [tenant, setTenant] = React.useState<PublicTenant | null>(null);
  const [categories, setCategories] = React.useState<PublicCategory[]>([]);
  const [products, setProducts] = React.useState<PublicProduct[]>([]);
  const [activeCategoryId, setActiveCategoryId] = React.useState<string>('');
  const [selectedProductId, setSelectedProductId] = React.useState<string | null>(null);
  const [targetSurface, setTargetSurface] = React.useState<'floor' | 'wall'>('floor');

  const [roomId, setRoomId] = React.useState<string | null>(null);
  const [roomPreviewUrl, setRoomPreviewUrl] = React.useState<string | null>(null);
  const [uploading, setUploading] = React.useState(false);

  const [generating, setGenerating] = React.useState(false);
  const [jobStatus, setJobStatus] = React.useState<string | null>(null);
  const [visualizationId, setVisualizationId] = React.useState<string | null>(null);
  const [resultImageUrl, setResultImageUrl] = React.useState<string | null>(null);
  const [viewMode, setViewMode] = React.useState<'slider' | 'split'>('slider');
  const [shareCopied, setShareCopied] = React.useState(false);

  const [customerName, setCustomerName] = React.useState('');
  const [customerEmail, setCustomerEmail] = React.useState('');
  const [customerPhone, setCustomerPhone] = React.useState('');
  const [message, setMessage] = React.useState('');
  const [submittingLead, setSubmittingLead] = React.useState(false);
  const [leadSubmitted, setLeadSubmitted] = React.useState(false);

  const [loading, setLoading] = React.useState(true);
  const [notFound, setNotFound] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    (async () => {
      try {
        const tenantData = await apiRequest<PublicTenant>(`/public/tenants/${tenantSlug}`, {
          tenantId: null,
        });
        const [cats, prods] = await Promise.all([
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
        if (prods[0]) {
          setSelectedProductId(prods[0].id);
        }
      } catch (err) {
        if (err instanceof ApiClientError && err.status === 404) {
          if (tenantSlug === 'demo-showroom') {
            router.replace('/studio');
            return;
          }
          setNotFound(true);
        } else {
          setError(err instanceof ApiClientError ? err.message : copy.errors.notFound);
        }
      } finally {
        setLoading(false);
      }
    })();
  }, [copy.errors.notFound, router, tenantSlug]);

  const categoryById = React.useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories],
  );
  const selectedProduct = products.find((p) => p.id === selectedProductId) ?? null;
  const selectedCategory = selectedProduct
    ? categoryById.get(selectedProduct.categoryId) ?? null
    : null;
  const supportsSurfacePreview =
    !selectedCategory?.pipelineType ||
    selectedCategory.pipelineType === PIPELINE_TYPES.SURFACE_COMPOSITE;

  async function handleRoomUpload(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    setError(null);
    setResultImageUrl(null);
    setVisualizationId(null);
    setJobStatus(null);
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

  async function handleUseSampleRoom() {
    setError(null);
    try {
      const res = await fetch('/images/room-living.jpg');
      if (!res.ok) throw new Error('Sample room unavailable');
      const blob = await res.blob();
      const file = new File([blob], 'sample-gallery-room.jpg', { type: 'image/jpeg' });
      await handleRoomUpload(file);
    } catch {
      setError('Could not load the sample room photo. Please upload your own photo.');
    }
  }

  function handleSelectProduct(product: PublicProduct) {
    setSelectedProductId(product.id);
    setShareCopied(false);
    const cat = categoryById.get(product.categoryId);
    if (cat && WALL_SLUGS.has(cat.slug)) {
      setTargetSurface('wall');
    } else if (cat?.pipelineType === PIPELINE_TYPES.SURFACE_COMPOSITE) {
      setTargetSurface('floor');
    }
  }

  async function handleGenerateVisualization() {
    if (!roomId || !selectedProductId || !supportsSurfacePreview) return;
    setGenerating(true);
    setError(null);
    setShareCopied(false);
    setResultImageUrl(null);
    setVisualizationId(null);
    const sessionToken = getOrCreateCustomerSession();
    try {
      const idempotencyKey = `viz_${roomId}_${selectedProductId}_${targetSurface}_${Date.now()}`;
      const job = await apiRequest<{
        id: string;
        status: string;
        visualizationId: string | null;
        errorMessage: string | null;
      }>(`/public/tenants/${tenantSlug}/visualizations`, {
        method: 'POST',
        tenantId: null,
        headers: { 'x-customer-session': sessionToken },
        body: JSON.stringify({
          roomId,
          productId: selectedProductId,
          idempotencyKey,
          targetSurface,
        }),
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

  if (!loading && notFound) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-background px-6 text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">
          Showroom unavailable
        </p>
        <h1 className="mt-3 font-serif text-4xl text-foreground">
          We couldn&apos;t find &ldquo;{tenantSlug}&rdquo;.
        </h1>
        <p className="mt-3 max-w-md text-sm text-muted-foreground">
          This visualizer link may have been renamed, suspended, or not yet created.
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <Link
            href="/studio"
            className="inline-flex h-10 items-center justify-center rounded-md bg-primary px-5 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            Explore sample studio
          </Link>
          <Link
            href="/"
            className="inline-flex h-10 items-center justify-center rounded-md border border-border bg-card px-5 text-sm font-medium text-foreground hover:bg-muted"
          >
            Return home
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Clean showroom header — zero internal/mock badges */}
      <header className="sticky top-0 z-30 border-b border-border/80 bg-background/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Link
              href="/"
              className="truncate font-serif text-xl tracking-tight text-foreground sm:text-2xl"
              style={tenant?.branding?.primaryColor ? { color: tenant.branding.primaryColor } : undefined}
            >
              {tenant?.name ?? copy.common.brandName}
            </Link>
            <span className="hidden h-4 w-px bg-border sm:inline" aria-hidden />
            <span className="hidden truncate text-xs text-muted-foreground sm:inline">
              Room Visualizer
            </span>
          </div>
          <a
            href="#enquiry"
            className="inline-flex h-9 shrink-0 items-center whitespace-nowrap rounded-md border border-border bg-card px-3.5 text-xs font-medium text-foreground transition hover:bg-muted"
          >
            Request quote
          </a>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-12 px-4 py-8 sm:px-6 lg:py-10">
        {error && (
          <p
            role="alert"
            className="rounded-md border border-destructive/25 bg-destructive/8 px-4 py-3 text-xs text-destructive"
          >
            {error}
          </p>
        )}

        {loading ? (
          <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
            <div className="aspect-[16/10] animate-pulse rounded-lg bg-muted" />
            <div className="h-96 animate-pulse rounded-lg bg-muted" />
          </div>
        ) : tenant ? (
          <>
            {/* Hero 2-column Visualizer Studio */}
            <section className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
              {/* Left: Main Room Canvas + Controls */}
              <div className="min-w-0 space-y-4">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <h1 className="font-serif text-3xl tracking-tight text-foreground sm:text-4xl">
                      {copy.customer.meta.title}
                    </h1>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {copy.customer.meta.subtitle}
                    </p>
                  </div>
                  {jobStatus && (
                    <Badge variant={jobStatus === 'COMPLETED' ? 'sage' : 'outline'}>
                      {jobStatus}
                    </Badge>
                  )}
                </div>

                {/* Main Stage */}
                {resultImageUrl && roomPreviewUrl ? (
                  <div className="space-y-3">
                    {viewMode === 'slider' ? (
                      <BeforeAfterSlider
                        beforeSrc={roomPreviewUrl}
                        afterSrc={resultImageUrl}
                        beforeLabel={copy.customer.results.originalLabel}
                        afterLabel={selectedProduct?.name ?? copy.customer.results.previewLabel}
                        alt={copy.customer.results.previewLabel}
                      />
                    ) : (
                      <div className="grid gap-3 sm:grid-cols-2">
                        <figure className="space-y-1.5">
                          <img
                            src={roomPreviewUrl}
                            alt={copy.customer.results.originalLabel}
                            className="aspect-[4/3] w-full rounded-lg border border-border object-cover"
                          />
                          <figcaption className="text-[11px] font-medium text-muted-foreground">
                            {copy.customer.results.originalLabel}
                          </figcaption>
                        </figure>
                        <figure className="space-y-1.5">
                          <img
                            src={resultImageUrl}
                            alt={copy.customer.results.previewLabel}
                            className="aspect-[4/3] w-full rounded-lg border border-border object-cover"
                          />
                          <figcaption className="text-[11px] font-medium text-muted-foreground">
                            {selectedProduct?.name ?? copy.customer.results.previewLabel}
                          </figcaption>
                        </figure>
                      </div>
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="inline-flex rounded-md border border-border bg-card p-0.5">
                        <button
                          type="button"
                          onClick={() => setViewMode('slider')}
                          className={cn(
                            'inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition',
                            viewMode === 'slider'
                              ? 'bg-primary text-primary-foreground'
                              : 'text-muted-foreground hover:text-foreground',
                          )}
                        >
                          <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden />
                          Compare
                        </button>
                        <button
                          type="button"
                          onClick={() => setViewMode('split')}
                          className={cn(
                            'inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition',
                            viewMode === 'split'
                              ? 'bg-primary text-primary-foreground'
                              : 'text-muted-foreground hover:text-foreground',
                          )}
                        >
                          <Columns2 className="h-3.5 w-3.5" aria-hidden />
                          Side by side
                        </button>
                      </div>
                      {visualizationId && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => void handleCopyShareLink()}
                        >
                          {shareCopied ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-sage" aria-hidden />
                              {copy.customer.actions.shareCopied}
                            </>
                          ) : (
                            <>
                              <Link2 className="h-3.5 w-3.5" aria-hidden />
                              {copy.customer.actions.copyShareLink}
                            </>
                          )}
                        </Button>
                      )}
                    </div>
                  </div>
                ) : roomPreviewUrl ? (
                  <div className="relative overflow-hidden rounded-lg border border-border bg-muted">
                    <img
                      src={roomPreviewUrl}
                      alt={copy.customer.workflow.stepUpload}
                      className="aspect-[16/10] w-full object-cover"
                    />
                    {uploading && (
                      <div className="absolute inset-0 flex items-center justify-center bg-black/40 text-xs font-medium text-white backdrop-blur-xs">
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />
                        {copy.customer.actions.uploading}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-3">
                    <UploadDropzone
                      onFileSelect={(file) => void handleRoomUpload(file)}
                      loading={uploading}
                      title={copy.customer.upload.heading}
                      subtitle={copy.customer.upload.description}
                      className="flex aspect-[16/10] items-center justify-center"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                      <span>{formatCopy(copy.customer.upload.helperText, { tenantName: tenant.name })}</span>
                      <button
                        type="button"
                        onClick={() => void handleUseSampleRoom()}
                        className="font-medium text-accent hover:underline"
                      >
                        Try with sample room
                      </button>
                    </div>
                  </div>
                )}

                {/* Control Bar */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card p-3.5">
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="inline-flex rounded-md border border-border bg-muted/40 p-0.5 text-xs">
                      <button
                        type="button"
                        onClick={() => setTargetSurface('floor')}
                        className={cn(
                          'rounded px-3 py-1.5 font-medium transition',
                          targetSurface === 'floor'
                            ? 'bg-card text-foreground shadow-xs'
                            : 'text-muted-foreground hover:text-foreground',
                        )}
                      >
                        Floor
                      </button>
                      <button
                        type="button"
                        onClick={() => setTargetSurface('wall')}
                        className={cn(
                          'rounded px-3 py-1.5 font-medium transition',
                          targetSurface === 'wall'
                            ? 'bg-card text-foreground shadow-xs'
                            : 'text-muted-foreground hover:text-foreground',
                        )}
                      >
                        Wall
                      </button>
                    </div>

                    {roomPreviewUrl && (
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-xs font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground">
                        <Upload className="h-3.5 w-3.5" aria-hidden />
                        Replace photo
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          className="sr-only"
                          onChange={(e) => void handleRoomUpload(e.target.files?.[0])}
                        />
                      </label>
                    )}
                  </div>

                  <Button
                    type="button"
                    variant="accent"
                    disabled={
                      !roomId || !selectedProductId || generating || !supportsSurfacePreview
                    }
                    onClick={() => void handleGenerateVisualization()}
                  >
                    {generating ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                        {copy.customer.actions.generating}
                      </>
                    ) : (
                      copy.customer.actions.generateButton
                    )}
                  </Button>
                </div>

                {!supportsSurfacePreview && (
                  <div className="flex items-start gap-2.5 rounded-lg border border-border bg-muted/50 px-4 py-3 text-xs text-muted-foreground">
                    <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden />
                    <p>
                      Generative AI room redesign for{' '}
                      <strong className="font-medium text-foreground">
                        {selectedCategory?.name}
                      </strong>{' '}
                      is currently unavailable. Select a surface material (tiles, marble,
                      granite, flooring, paint, wallpaper, or wall panels) for a perspective
                      preview.
                    </p>
                  </div>
                )}

                <p className="text-[11px] leading-relaxed text-muted-foreground">
                  Perspective surface previews apply your selected texture to a fixed floor or
                  wall plane without semantic furniture occlusion. Always confirm physical
                  samples before ordering.
                </p>
              </div>

              {/* Right: Sticky Material Catalogue Rail */}
              <aside className="min-w-0 space-y-4 rounded-lg border border-border bg-card p-4 lg:sticky lg:top-24">
                <div className="border-b border-border pb-3">
                  <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                    {copy.customer.products.heading}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {visibleProducts.length} finish{visibleProducts.length === 1 ? '' : 'es'} available
                  </p>
                </div>

                {/* Category Filter Pills */}
                <div className="flex gap-1.5 overflow-x-auto pb-1">
                  <button
                    type="button"
                    onClick={() => setActiveCategoryId('')}
                    className={cn(
                      'shrink-0 whitespace-nowrap rounded-full border px-3 py-1 text-[11px] font-medium transition',
                      activeCategoryId === ''
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {copy.customer.categories.allLabel}
                  </button>
                  {categories.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setActiveCategoryId(cat.id)}
                      className={cn(
                        'shrink-0 whitespace-nowrap rounded-full border px-3 py-1 text-[11px] font-medium transition',
                        activeCategoryId === cat.id
                          ? 'border-primary bg-primary text-primary-foreground'
                          : 'border-border text-muted-foreground hover:text-foreground',
                      )}
                    >
                      {cat.name}
                    </button>
                  ))}
                </div>

                {/* Swatch Grid */}
                {visibleProducts.length === 0 ? (
                  <p className="py-10 text-center text-xs text-muted-foreground">
                    {copy.customer.products.empty}
                  </p>
                ) : (
                  <div className="grid max-h-[540px] grid-cols-2 gap-2.5 overflow-y-auto pr-0.5">
                    {visibleProducts.map((product) => {
                      const selected = product.id === selectedProductId;
                      return (
                        <button
                          key={product.id}
                          type="button"
                          onClick={() => handleSelectProduct(product)}
                          aria-pressed={selected}
                          className={cn(
                            'group flex flex-col overflow-hidden rounded-md border text-left transition',
                            selected
                              ? 'border-foreground ring-1 ring-foreground'
                              : 'border-border hover:border-foreground/40',
                          )}
                        >
                          <div className="relative aspect-square w-full overflow-hidden bg-muted">
                            {product.primaryAssetId ? (
                              <img
                                src={`${API_BASE_URL}/public/tenants/${tenantSlug}/assets/${product.primaryAssetId}/content`}
                                alt={product.name}
                                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                              />
                            ) : (
                              <div className="flex h-full items-center justify-center text-[10px] text-muted-foreground">
                                No image
                              </div>
                            )}
                            {selected && (
                              <span className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-foreground text-background">
                                <Check className="h-3 w-3" aria-hidden />
                              </span>
                            )}
                          </div>
                          <div className="p-2">
                            <p className="truncate text-xs font-medium text-foreground">
                              {product.name}
                            </p>
                            <p className="truncate text-[10px] tabular-nums text-muted-foreground">
                              {product.sku}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </aside>
            </section>

            {/* Clean Customer Enquiry Section */}
            <section
              id="enquiry"
              className="grid gap-8 border-t border-border pt-12 lg:grid-cols-12"
            >
              <div className="lg:col-span-5">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">
                  Showroom Consultation
                </p>
                <h2 className="mt-2 font-serif text-3xl tracking-tight text-foreground">
                  {copy.customer.enquiry.heading}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  {copy.customer.enquiry.description}
                </p>
                {selectedProduct && (
                  <div className="mt-5 inline-flex items-center gap-3 rounded-md border border-border bg-card p-2.5 text-xs">
                    {selectedProduct.primaryAssetId && (
                      <img
                        src={`${API_BASE_URL}/public/tenants/${tenantSlug}/assets/${selectedProduct.primaryAssetId}/content`}
                        alt={selectedProduct.name}
                        className="h-10 w-10 rounded object-cover"
                      />
                    )}
                    <div>
                      <p className="font-medium text-foreground">{selectedProduct.name}</p>
                      <p className="text-[11px] text-muted-foreground">Attached to enquiry</p>
                    </div>
                  </div>
                )}
              </div>

              <form
                onSubmit={handleEnquirySubmit}
                className="grid gap-4 rounded-lg border border-border bg-card p-6 sm:grid-cols-2 lg:col-span-7"
              >
                <div className="space-y-1.5">
                  <label htmlFor="lead-name" className="text-xs font-medium text-foreground">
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
                  <label htmlFor="lead-email" className="text-xs font-medium text-foreground">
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
                  <label htmlFor="lead-phone" className="text-xs font-medium text-foreground">
                    {copy.customer.enquiry.phoneLabel}
                  </label>
                  <Input
                    id="lead-phone"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="lead-msg" className="text-xs font-medium text-foreground">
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
                  <p className="rounded-md bg-sage/12 px-3 py-2.5 text-xs font-medium text-sage sm:col-span-2">
                    {formatCopy(copy.customer.enquiry.successMessage, {
                      tenantName: tenant.name,
                    })}
                  </p>
                )}
                <div className="sm:col-span-2">
                  <Button type="submit" disabled={submittingLead}>
                    {submittingLead
                      ? copy.customer.actions.submitting
                      : copy.customer.actions.submitEnquiry}
                  </Button>
                </div>
              </form>
            </section>
          </>
        ) : null}
      </main>

      <footer className="mt-12 border-t border-border bg-card">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-6 text-xs text-muted-foreground sm:px-6">
          <span>{tenant?.name ?? copy.common.brandName}</span>
          <Link href="/" className="inline-flex items-center gap-1 hover:text-foreground">
            <ArrowLeft className="h-3 w-3" aria-hidden />
            Powered by {copy.common.brandName}
          </Link>
        </div>
      </footer>
    </div>
  );
}
