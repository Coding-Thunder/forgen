import { jsonOk, parseJsonBody, withApiHandler } from '@/lib/http/handler';
import { addMemberSchema } from '@/lib/validation/schemas';
import { addMember, listMembers } from '@/modules/memberships/service';
import { resolveTenantContext } from '@/server/security/tenant-context';

export const runtime = 'nodejs';

export const GET = withApiHandler(async (req, { requestId }) => {
  const ctx = await resolveTenantContext(req, { requiredPermissions: ['members:read'] });
  return jsonOk(await listMembers(ctx), requestId);
});

export const POST = withApiHandler(async (req, { requestId }) => {
  const ctx = await resolveTenantContext(req, { requiredPermissions: ['members:manage'] });
  const dto = await parseJsonBody(req, addMemberSchema);
  return jsonOk(await addMember(ctx, dto, requestId), requestId, 201);
});
