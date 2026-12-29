'use client';

import * as React from 'react';
import { PRODUCT_STATUSES, type ProductStatus } from '@forge/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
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
    return <div className="h-36 w-full rounded-md border border-border bg-muted/40" />;
  }
  return (
    <img
      src={src}
      alt={alt}
      className="h-36 w-full rounded-md border border-border object-cover"
    />
  );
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

  const [sku, setSku] = React.useState('');
  const [name, setName] = React.useState('');
  const [categoryId, setCategoryId] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [editName, setEditName] = React.useState('');
  const [editDescription, setEditDescription] = React.useState('');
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
      setNotice(copy.notifications.saved);
      await loadData();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : copy.errors.generic);
    }
  }

  async function handleAssetUpload(productId: string, file: File | undefined) {
    if (!file) return;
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
      setNotice(copy.notifications.saved);
      await loadData();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : copy.errors.generic);
    }
  }

  const categoryNameById = new Map(categories.map((c) => [c.id, c.name]));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          {copy.business.catalogue.heading}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {copy.business.catalogue.subtitle}
        </p>
      </div>

      {error && (
        <p role="alert" className="rounded-md bg-destructive/10 px-4 py-2 text-xs text-destructive">
          {error}
        </p>
      )}
      {notice && (
        <p className="rounded-md bg-primary/10 px-4 py-2 text-xs text-primary">{notice}</p>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{copy.business.catalogue.createButton}</CardTitle>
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

      {loading ? (
        <p className="text-sm text-muted-foreground">{copy.common.status.loading}</p>
      ) : products.length === 0 ? (
        <EmptyState
          title={copy.emptyStates.catalogue.title}
          description={copy.emptyStates.catalogue.description}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {products.map((product) => (
            <Card key={product.id}>
              <CardHeader className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <CardTitle className="text-base">{product.name}</CardTitle>
                    <CardDescription>
                      {product.sku} · {categoryNameById.get(product.categoryId) ?? '—'}
                    </CardDescription>
                  </div>
                  <Badge variant={product.status === PRODUCT_STATUSES.ACTIVE ? 'accent' : 'outline'}>
                    {product.status}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                {product.primaryAssetId && (
                  <AuthenticatedAssetImage
                    assetId={product.primaryAssetId}
                    alt={product.name}
                  />
                )}
                <label className="block text-xs font-medium text-muted-foreground">
                  {copy.business.catalogue.uploadAssetLabel}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="mt-1 block w-full text-xs"
                    onChange={(e) => void handleAssetUpload(product.id, e.target.files?.[0])}
                  />
                </label>
                <div className="flex flex-wrap gap-2">
                  {editingId === product.id ? (
                    <div className="w-full space-y-2 rounded-md border border-border p-2">
                      <Input
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        aria-label={copy.business.catalogue.nameLabel}
                      />
                      <Input
                        value={editDescription}
                        onChange={(e) => setEditDescription(e.target.value)}
                        aria-label={copy.business.catalogue.descriptionLabel}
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
                  ) : (
                    <>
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
                          onClick={() => void handleStatusChange(product.id, PRODUCT_STATUSES.ACTIVE)}
                        >
                          {copy.business.catalogue.publishAction}
                        </Button>
                      )}
                      {product.status !== PRODUCT_STATUSES.ARCHIVED && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => void handleStatusChange(product.id, PRODUCT_STATUSES.ARCHIVED)}
                        >
                          {copy.business.catalogue.archiveAction}
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-destructive hover:bg-destructive/10"
                        onClick={() => void handleDeleteProduct(product.id)}
                      >
                        {copy.business.catalogue.deleteAction}
                      </Button>
                    </>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
