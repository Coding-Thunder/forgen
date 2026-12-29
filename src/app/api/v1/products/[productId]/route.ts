import type { ProductStatus } from '@forge/shared';
import { jsonOk, parseJsonBody, withApiHandler } from '@/lib/http/handler';
import { updateProductSchema } from '@/lib/validation/schemas';
import { deleteProduct, getProduct, updateProduct } from '@/modules/catalogue/service';
import { resolveTenantContext } from '@/server/security/tenant-context';

export const runtime = 'nodejs';

export const GET = withApiHandler<{ productId: string }>(
  async (req, { requestId }, { productId }) => {
    const ctx = await resolveTenantContext(req, { requiredPermissions: ['catalogue:read'], allowApiKey: true });
    return jsonOk(await getProduct(ctx, productId), requestId);
  },
);

export const PATCH = withApiHandler<{ productId: string }>(
  async (req, { requestId }, { productId }) => {
    const ctx = await resolveTenantContext(req, { requiredPermissions: ['catalogue:write'], allowApiKey: true });
    const dto = await parseJsonBody(req, updateProductSchema);
    return jsonOk(
      await updateProduct(ctx, productId, { ...dto, status: dto.status as ProductStatus | undefined }, requestId),
      requestId,
    );
  },
);

export const DELETE = withApiHandler<{ productId: string }>(
  async (req, { requestId }, { productId }) => {
    const ctx = await resolveTenantContext(req, { requiredPermissions: ['catalogue:write'], allowApiKey: true });
    return jsonOk(await deleteProduct(ctx, productId, requestId), requestId);
  },
);
