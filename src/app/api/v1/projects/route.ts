import { jsonOk, parseJsonBody, withApiHandler } from '@/lib/http/handler';
import { createProjectSchema } from '@/lib/validation/schemas';
import { createProject, listProjects } from '@/modules/catalogue/service';
import { resolveTenantContext } from '@/server/security/tenant-context';

export const runtime = 'nodejs';

export const GET = withApiHandler(async (req, { requestId }) => {
  const ctx = await resolveTenantContext(req, { requiredPermissions: ['projects:read'], allowApiKey: true });
  return jsonOk(await listProjects(ctx), requestId);
});

export const POST = withApiHandler(async (req, { requestId }) => {
  const ctx = await resolveTenantContext(req, { requiredPermissions: ['projects:write'], allowApiKey: true });
  const dto = await parseJsonBody(req, createProjectSchema);
  return jsonOk(await createProject(ctx, dto, requestId), requestId, 201);
});
