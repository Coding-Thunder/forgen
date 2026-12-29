import type { ProjectStatus } from '@forge/shared';
import { jsonOk, parseJsonBody, withApiHandler } from '@/lib/http/handler';
import { updateProjectSchema } from '@/lib/validation/schemas';
import { deleteProject, updateProject } from '@/modules/catalogue/service';
import { resolveTenantContext } from '@/server/security/tenant-context';

export const runtime = 'nodejs';

export const PATCH = withApiHandler<{ projectId: string }>(
  async (req, { requestId }, { projectId }) => {
    const ctx = await resolveTenantContext(req, { requiredPermissions: ['projects:write'], allowApiKey: true });
    const dto = await parseJsonBody(req, updateProjectSchema);
    return jsonOk(
      await updateProject(ctx, projectId, { ...dto, status: dto.status as ProjectStatus | undefined }),
      requestId,
    );
  },
);

export const DELETE = withApiHandler<{ projectId: string }>(
  async (req, { requestId }, { projectId }) => {
    const ctx = await resolveTenantContext(req, { requiredPermissions: ['projects:write'], allowApiKey: true });
    return jsonOk(await deleteProject(ctx, projectId, requestId), requestId);
  },
);
