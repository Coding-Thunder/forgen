'use client';

import * as React from 'react';
import { Plus, Search, X } from 'lucide-react';
import { PRODUCT_STATUSES, type ProductStatus } from '@forge/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { UploadDropzone } from '@/components/ui/upload-dropzone';
import {
  API_BASE_URL,
  apiRequest,
  ApiClientError,
  getActiveTenantId,
} from '@/lib/api-client';
import { getDictionary } from '@/lib/content';

function AuthenticatedAssetImage({ assetId, alt }: { assetId: string; alt: string }) {
  const [src, setSrc] = React.useState<string | null>(null);

  React.useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    const tenantId = getActiveTenantId();
    fetch(`${API_BASE_URL}/assets/${assetId}/content`, {
      credentials: 'include',
      headers: tenantId ? { 'X-Tenant-Id': tenantId } : {},
    })
      .then((res) => (res.ok ? res.blob() : null))
      .then((blob) => {
        if (!active || !blob) return;
        objectUrl = URL.createObjectURL(blob);
        setSrc(objectUrl);
      })
      .catch(() => undefined);
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [assetId]);

  if (!src) {
    return <div className="aspect-[4/3] w-full animate-pulse bg-muted" />;
  }
  return <img src={src} alt={alt} className="aspect-[4/3] w-full object-cover" />;
}

interface CategoryItem {
  id: string;
  slug: string;
  name: string;
}

interface ProductItem {
  id: string;
  categoryId: string;
  sku: string;
  name: string;
  description: string;
  status: ProductStatus;
  primaryAssetId: string | null;
}

export default function CataloguePage() {
  const copy = getDictionary('en');
  const [categories, setCategories] = React.useState<CategoryItem[]>([]);
  const [products, setProducts] = React.useState<ProductItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);

  const [query, setQuery] = React.useState('');
  const [filterCat, setFilterCat] = React.useState('');
  const [filterStatus, setFilterStatus] = React.useState('');
  const [showCreateForm, setShowCreateForm] = React.useState(true);

  const [sku, setSku] = React.useState('');
  const [name, setName] = React.useState('');
  const [categoryId, setCategoryId] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [editName, setEditName] = React.useState('');
  const [editDescription, setEditDescription] = React.useState('');
  const [confirmDeleteId, setConfirmDeleteId] = React.useState<string | null>(null);
  const [uploadingId, setUploadingId] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  const loadData = React.useCallback(async () => {
    setLoading(true);
    try {
      const [cats, prods] = await Promise.all([
        apiRequest<CategoryItem[]>('/categories'),
        apiRequest<{ items: ProductItem[] }>('/products'),
      ]);
      setCategories(cats);
      setCategoryId((prev) => prev || cats[0]?.id || '');
      setProducts(prods.items);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : copy.errors.generic);
    } finally {
      setLoading(false);
    }
  }, [copy.errors.generic]);

  React.useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleCreateProduct(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      await apiRequest('/products', {
        method: 'POST',
        body: JSON.stringify({ sku, name, categoryId, description }),
      });
      setSku('');
      setName('');
      setDescription('');
      setNotice(copy.notifications.saved);
      await loadData();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : copy.errors.generic);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStatusChange(productId: string, status: ProductStatus) {
    setError(null);
    try {
      await apiRequest(`/products/${productId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await loadData();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : copy.errors.generic);
    }
  }

  async function handleSaveEdit(productId: string) {
    setError(null);
    setNotice(null);
    try {
      await apiRequest(`/products/${productId}`, {
        method: 'PATCH',
        body: JSON.stringify({ name: editName, description: editDescription }),
      });
      setEditingId(null);
      setNotice(copy.notifications.saved);
      await loadData();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : copy.errors.generic);
    }
  }

  async function handleDeleteProduct(productId: string) {
    setError(null);
    setNotice(null);
    try {
      await apiRequest(`/products/${productId}`, { method: 'DELETE' });
      setConfirmDeleteId(null);
      setNotice('Product removed from catalogue.');
      await loadData();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : copy.errors.generic);
    }
  }

  async function handleAssetUpload(productId: string, file: File) {
    setUploadingId(productId);
    setError(null);
    setNotice(null);
    const formData = new FormData();
    formData.append('file', file);
    try {
      await apiRequest(`/products/${productId}/assets`, {
        method: 'POST',
        body: formData,
        isFormData: true,
      });
      setNotice('Product image uploaded.');
      await loadData();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : copy.errors.generic);
    } finally {
      setUploadingId(null);
    }
  }

  const categoryNameById = new Map(categories.map((c) => [c.id, c.name]));
  const filteredProducts = products.filter((p) => {
    if (filterCat && p.categoryId !== filterCat) return false;
    if (filterStatus && p.status !== filterStatus) return false;
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      return p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q);
    }
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl tracking-tight text-foreground">
            {copy.business.catalogue.heading}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {copy.business.catalogue.subtitle}
          </p>
        </div>
        <Button
          type="button"
          variant={showCreateForm ? 'outline' : 'default'}
          size="sm"
          onClick={() => setShowCreateForm((v) => !v)}
        >
          {showCreateForm ? (
            <>
              <X className="h-3.5 w-3.5" aria-hidden />
              Hide form
            </>
          ) : (
            <>
              <Plus className="h-3.5 w-3.5" aria-hidden />
              {copy.business.catalogue.createButton}
            </>
          )}
        </Button>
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

      {showCreateForm && (
        <Card>
          <CardHeader>
            <CardTitle>{copy.business.catalogue.createButton}</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreateProduct} className="grid gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <label htmlFor="prod-sku" className="text-xs font-medium">
                  {copy.business.catalogue.skuLabel}
                </label>
                <Input
                  id="prod-sku"
                  required
                  placeholder="TILE-600-01"
                  value={sku}
                  onChange={(e) => setSku(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="prod-name" className="text-xs font-medium">
                  {copy.business.catalogue.nameLabel}
                </label>
                <Input
                  id="prod-name"
                  required
                  placeholder="Siena Matte Porcelain"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="prod-cat" className="text-xs font-medium">
                  {copy.business.catalogue.categoryLabel}
                </label>
                <select
                  id="prod-cat"
                  required
                  className="flex h-10 w-full rounded-md border border-border bg-card px-3 text-sm"
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                >
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="prod-desc" className="text-xs font-medium">
                  {copy.business.catalogue.descriptionLabel}
                </label>
                <Input
                  id="prod-desc"
                  placeholder="600×600 mm rectified matte finish"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>
              <div className="md:col-span-2">
                <Button type="submit" disabled={submitting || !categoryId}>
                  {submitting ? copy.common.status.loading : copy.business.catalogue.createButton}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Search & Filters */}
      {products.length > 0 && (
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[200px] flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by name or SKU…"
              className="h-9 pl-9 text-xs"
            />
          </div>
          <select
            aria-label="Filter by category"
            value={filterCat}
            onChange={(e) => setFilterCat(e.target.value)}
            className="h-9 rounded-md border border-border bg-card px-3 text-xs"
          >
            <option value="">All categories</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by status"
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="h-9 rounded-md border border-border bg-card px-3 text-xs"
          >
            <option value="">All statuses</option>
            <option value={PRODUCT_STATUSES.DRAFT}>DRAFT</option>
            <option value={PRODUCT_STATUSES.ACTIVE}>ACTIVE</option>
            <option value={PRODUCT_STATUSES.ARCHIVED}>ARCHIVED</option>
          </select>
        </div>
      )}

      {loading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-72 animate-pulse rounded-lg bg-muted" />
          ))}
        </div>
      ) : filteredProducts.length === 0 ? (
        <EmptyState
          title={
            products.length === 0 ? copy.emptyStates.catalogue.title : 'No matching products'
          }
          description={
            products.length === 0
              ? copy.emptyStates.catalogue.description
              : 'Try adjusting your search or filter selections.'
          }
        />
      ) : (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {filteredProducts.map((product) => (
            <article
              key={product.id}
              className="flex flex-col overflow-hidden rounded-lg border border-border bg-card"
            >
              <div className="relative bg-muted">
                {product.primaryAssetId ? (
                  <AuthenticatedAssetImage assetId={product.primaryAssetId} alt={product.name} />
                ) : (
                  <div className="flex aspect-[4/3] items-center justify-center text-xs text-muted-foreground">
                    No texture uploaded
                  </div>
                )}
                <Badge
                  variant={product.status === PRODUCT_STATUSES.ACTIVE ? 'sage' : 'outline'}
                  className="absolute right-2.5 top-2.5 bg-card/90 backdrop-blur-sm"
                >
                  {product.status}
                </Badge>
              </div>

              <div className="flex flex-1 flex-col gap-3 p-4">
                <div>
                  <h3 className="text-sm font-semibold text-foreground">{product.name}</h3>
                  <p className="mt-0.5 text-[11px] tabular-nums text-muted-foreground">
                    {product.sku} · {categoryNameById.get(product.categoryId) ?? '—'}
                  </p>
                  {product.description && (
                    <p className="mt-1.5 line-clamp-2 text-xs text-muted-foreground">
                      {product.description}
                    </p>
                  )}
                </div>

                <UploadDropzone
                  compact
                  loading={uploadingId === product.id}
                  title={product.primaryAssetId ? 'Replace texture image' : 'Upload texture image'}
                  ariaLabel={`${copy.business.catalogue.uploadAssetLabel} ${product.name}`}
                  onFileSelect={(file) => void handleAssetUpload(product.id, file)}
                />

                {editingId === product.id ? (
                  <div className="space-y-2 rounded-md border border-border bg-muted/30 p-3">
                    <Input
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      aria-label={copy.business.catalogue.nameLabel}
                      className="h-9 text-xs"
                    />
                    <Input
                      value={editDescription}
                      onChange={(e) => setEditDescription(e.target.value)}
                      aria-label={copy.business.catalogue.descriptionLabel}
                      className="h-9 text-xs"
                    />
                    <div className="flex gap-2">
                      <Button size="sm" onClick={() => void handleSaveEdit(product.id)}>
                        {copy.business.catalogue.saveEditAction}
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => setEditingId(null)}>
                        {copy.common.actions.cancel}
                      </Button>
                    </div>
                  </div>
                ) : confirmDeleteId === product.id ? (
                  <div className="flex items-center justify-between gap-2 rounded-md border border-destructive/25 bg-destructive/8 px-3 py-2 text-xs">
                    <span className="text-destructive">Delete product?</span>
                    <div className="flex gap-1.5">
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 border-destructive/30 px-2.5 text-destructive"
                        onClick={() => void handleDeleteProduct(product.id)}
                      >
                        Confirm
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2"
                        onClick={() => setConfirmDeleteId(null)}
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-auto flex flex-wrap gap-1.5 pt-1">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setEditingId(product.id);
                        setEditName(product.name);
                        setEditDescription(product.description);
                      }}
                    >
                      {copy.business.catalogue.editAction}
                    </Button>
                    {product.status !== PRODUCT_STATUSES.ACTIVE && (
                      <Button
                        size="sm"
                        variant="accent"
                        onClick={() =>
                          void handleStatusChange(product.id, PRODUCT_STATUSES.ACTIVE)
                        }
                      >
                        {copy.business.catalogue.publishAction}
                      </Button>
                    )}
                    {product.status !== PRODUCT_STATUSES.ARCHIVED && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          void handleStatusChange(product.id, PRODUCT_STATUSES.ARCHIVED)
                        }
                      >
                        {copy.business.catalogue.archiveAction}
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-destructive hover:bg-destructive/10"
                      onClick={() => setConfirmDeleteId(product.id)}
                    >
                      {copy.business.catalogue.deleteAction}
                    </Button>
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
