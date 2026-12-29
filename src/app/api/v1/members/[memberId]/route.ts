import type { MembershipStatus } from '@forge/shared';
import { jsonOk, parseJsonBody, withApiHandler } from '@/lib/http/handler';
import { updateMemberSchema } from '@/lib/validation/schemas';
import { updateMember } from '@/modules/memberships/service';
import { resolveTenantContext } from '@/server/security/tenant-context';

export const runtime = 'nodejs';

export const PATCH = withApiHandler<{ memberId: string }>(
  async (req, { requestId }, { memberId }) => {
    const ctx = await resolveTenantContext(req, { requiredPermissions: ['members:manage'] });
    const dto = await parseJsonBody(req, updateMemberSchema);
    return jsonOk(
      await updateMember(ctx, memberId, { roleId: dto.roleId, status: dto.status as MembershipStatus | undefined }, requestId),
      requestId,
    );
  },
);
