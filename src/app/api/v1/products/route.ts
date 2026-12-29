import type { ProductStatus } from '@forge/shared';
import { jsonOk, parseJsonBody, withApiHandler } from '@/lib/http/handler';
import { createProductSchema } from '@/lib/validation/schemas';
import { createProduct, listProducts } from '@/modules/catalogue/service';
import { resolveTenantContext } from '@/server/security/tenant-context';

export const runtime = 'nodejs';

export const GET = withApiHandler(async (req, { requestId }) => {
  const ctx = await resolveTenantContext(req, { requiredPermissions: ['catalogue:read'], allowApiKey: true });
  const url = new URL(req.url);
  return jsonOk(
    await listProducts(ctx, {
      status: (url.searchParams.get('status') as ProductStatus) || undefined,
      categoryId: url.searchParams.get('categoryId') || undefined,
      limit: url.searchParams.get('limit') ? Number(url.searchParams.get('limit')) : undefined,
      skip: url.searchParams.get('skip') ? Number(url.searchParams.get('skip')) : undefined,
    }),
    requestId,
  );
});

export const POST = withApiHandler(async (req, { requestId }) => {
  const ctx = await resolveTenantContext(req, { requiredPermissions: ['catalogue:write'], allowApiKey: true });
  const dto = await parseJsonBody(req, createProductSchema);
  return jsonOk(
    await createProduct(ctx, { ...dto, status: dto.status as ProductStatus | undefined }, requestId),
    requestId,
    201,
  );
});
