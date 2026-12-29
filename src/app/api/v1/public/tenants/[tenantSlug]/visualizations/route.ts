import { jsonOk, parseJsonBody, withApiHandler } from '@/lib/http/handler';
import { createVisualizationSchema } from '@/lib/validation/schemas';
import { resolveActiveTenantIdBySlug } from '@/modules/tenants/service';
import { createAndExecuteVisualization } from '@/modules/visualizations/service';

export const runtime = 'nodejs';

export const POST = withApiHandler<{ tenantSlug: string }>(
  async (req, { requestId }, { tenantSlug }) => {
    const tenantId = await resolveActiveTenantIdBySlug(tenantSlug);
    const dto = await parseJsonBody(req, createVisualizationSchema);
    const sessionToken = req.headers.get('x-customer-session')?.trim();
    const job = await createAndExecuteVisualization({
      tenantId,
      roomId: dto.roomId,
      productId: dto.productId,
      idempotencyKey: dto.idempotencyKey,
      targetSurface: dto.targetSurface,
      customerSessionToken: sessionToken,
      creditCost: 0,
    });
    return jsonOk(job, requestId, 202);
  },
);
