import type { PipelineType } from '@forge/shared';
import { jsonOk, parseJsonBody, withApiHandler } from '@/lib/http/handler';
import { createCategorySchema } from '@/lib/validation/schemas';
import { createTenantCategory, listCategoriesForTenantId } from '@/modules/catalogue/service';
import { resolveTenantContext } from '@/server/security/tenant-context';

export const runtime = 'nodejs';

export const GET = withApiHandler(async (req, { requestId }) => {
  const ctx = await resolveTenantContext(req, { requiredPermissions: ['catalogue:read'], allowApiKey: true });
  return jsonOk(await listCategoriesForTenantId(ctx.tenantId), requestId);
});

export const POST = withApiHandler(async (req, { requestId }) => {
  const ctx = await resolveTenantContext(req, { requiredPermissions: ['catalogue:write'], allowApiKey: true });
  const dto = await parseJsonBody(req, createCategorySchema);
  return jsonOk(
    await createTenantCategory(ctx, { ...dto, pipelineType: dto.pipelineType as PipelineType }, requestId),
    requestId,
    201,
  );
});
