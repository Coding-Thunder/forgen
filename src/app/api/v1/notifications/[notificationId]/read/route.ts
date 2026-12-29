import { jsonOk, withApiHandler } from '@/lib/http/handler';
import { markNotificationRead } from '@/modules/notifications/service';
import { resolveTenantContext } from '@/server/security/tenant-context';

export const runtime = 'nodejs';

export const PATCH = withApiHandler<{ notificationId: string }>(
  async (req, { requestId }, { notificationId }) => {
    const ctx = await resolveTenantContext(req, { requiredPermissions: ['tenant:read'] });
    return jsonOk(await markNotificationRead(ctx, notificationId), requestId);
  },
);
